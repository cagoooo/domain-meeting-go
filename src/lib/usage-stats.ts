/**
 * 領域共備GO 匿名使用次數統計
 *
 * 隱私底線：
 * - 只送「匿名次數、錯誤短碼、裝置類型、來源類型、版本號」
 * - 絕不送姓名、Email、照片、會議主題、成員或任何使用者文字
 * - 老師可於頁尾隨時關閉（localStorage: dmg.noStats = '1'）
 * - 本機開發不送出，僅在正式站 cagoooo.github.io 運作
 */

const STATS_URL =
  typeof window !== 'undefined' && window.location.hostname === 'cagoooo.github.io'
    ? 'https://asia-east1-akai-e693f.cloudfunctions.net/recordByokUsage'
    : '';

export const APP_VERSION_TAG = 'v0.12.0';

const KEY_NO_STATS = 'dmg.noStats';
const KEY_DAY_STATE = 'dmg.statsDay';

export type StatCountKey =
  | 'open'
  | 'dayOpen'
  | 'firstOpen'
  | 'demo'
  | 'loginClick'
  | 'loginOk'
  | 'loginFail'
  | 'photoAdd'
  | 'photoReject'
  | 'photoOk'
  | 'photoFail'
  | 'summaryOk'
  | 'summaryFail'
  | 'exportWord'
  | 'exportPdf'
  | 'quotaOut'
  | 'skillClick'
  | 'stuck'
  | 'jsError';

type DayState = { date: string; fail: number; ok: boolean; stuck: boolean };

let pendingCounts: Record<string, number> = {};
let pendingCodes: Record<string, number> = {};
let flushTimer: ReturnType<typeof setTimeout> | null = null;
let started = false;
let jsErrorCount = 0;

function todayKey(): string {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Taipei',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

function readStorage(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStorage(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    /* 無痕模式或儲存空間受限時忽略 */
  }
}

function removeStorage(key: string): void {
  try {
    window.localStorage.removeItem(key);
  } catch {
    /* ignore */
  }
}

function readDayState(): DayState {
  const today = todayKey();
  try {
    const raw = readStorage(KEY_DAY_STATE);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<DayState>;
      if (parsed.date === today) {
        return {
          date: today,
          fail: Number(parsed.fail) || 0,
          ok: Boolean(parsed.ok),
          stuck: Boolean(parsed.stuck),
        };
      }
    }
  } catch {
    /* ignore */
  }
  return { date: today, fail: 0, ok: false, stuck: false };
}

function writeDayState(state: DayState): void {
  writeStorage(KEY_DAY_STATE, JSON.stringify(state));
}

export function isStatsEnabled(): boolean {
  if (typeof window === 'undefined') return false;
  return readStorage(KEY_NO_STATS) !== '1';
}

export function setStatsEnabled(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  if (enabled) {
    removeStorage(KEY_NO_STATS);
  } else {
    writeStorage(KEY_NO_STATS, '1');
    pendingCounts = {};
    pendingCodes = {};
    if (flushTimer) {
      clearTimeout(flushTimer);
      flushTimer = null;
    }
  }
}

function detectDevice(): 'mobile' | 'tablet' | 'desktop' {
  if (typeof navigator === 'undefined') return 'desktop';
  const ua = navigator.userAgent || '';
  if (
    /iPad|Tablet/i.test(ua) ||
    (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1) ||
    (/Android/i.test(ua) && !/Mobile/i.test(ua))
  ) {
    return 'tablet';
  }
  return /Mobi|iPhone|Android/i.test(ua) ? 'mobile' : 'desktop';
}

function detectSource(): string {
  if (typeof navigator === 'undefined' || typeof document === 'undefined') return 'direct';
  const ua = navigator.userAgent || '';
  if (/\bLine\//i.test(ua)) return 'line';
  if (/Barcelona|\bThreads\//i.test(ua)) return 'threads';
  if (/FBAN|FBAV|FB_IAB|Messenger/i.test(ua)) return 'facebook';
  if (/Instagram/i.test(ua)) return 'instagram';
  let host = '';
  try {
    if (!document.referrer) return 'direct';
    host = new URL(document.referrer).hostname.toLowerCase();
  } catch {
    return 'direct';
  }
  if (host === window.location.hostname.toLowerCase()) return 'akai';
  if (/threads\.(net|com)$/.test(host)) return 'threads';
  if (/facebook\.com$|fb\.com$/.test(host)) return 'facebook';
  if (/instagram\.com$/.test(host)) return 'instagram';
  if (/line\.me$/.test(host)) return 'line';
  if (/(^|\.)google\./.test(host)) return 'google';
  if (/\.edu\.tw$/.test(host)) return 'school';
  return 'other';
}

export function trackStat(key: StatCountKey, n = 1): void {
  if (!STATS_URL || !isStatsEnabled() || n <= 0) return;
  pendingCounts[key] = (pendingCounts[key] || 0) + n;
  if (key === 'photoOk' || key === 'summaryOk') {
    const day = readDayState();
    if (!day.ok) {
      day.ok = true;
      writeDayState(day);
    }
  }
  if (!flushTimer) {
    flushTimer = setTimeout(flushStats, 4000);
  }
}

export function trackStatFail(key: StatCountKey, code: string, countsTowardStuck = true): void {
  if (!STATS_URL || !isStatsEnabled()) return;
  const cleanCode = code || 'other';
  pendingCodes[cleanCode] = (pendingCodes[cleanCode] || 0) + 1;
  trackStat(key, 1);
  if (countsTowardStuck) {
    const day = readDayState();
    day.fail += 1;
    if (day.fail >= 3 && !day.ok && !day.stuck) {
      day.stuck = true;
      trackStat('stuck', 1);
    }
    writeDayState(day);
  }
}

/** 把 Firebase Callable / Error 物件安全轉成白名單短碼（絕不含個資或全文） */
export function classifyCallableError(error: unknown, fallbackErrorCode?: string): string {
  if (fallbackErrorCode === 'billing-depleted') return 'billing-depleted';
  if (fallbackErrorCode === 'empty-output') return 'empty-output';
  const code = String((error as { code?: string })?.code || '');
  const message = String((error as { message?: string })?.message || '');
  if (code === 'auth/popup-blocked') return 'popup-blocked';
  if (code === 'functions/unauthenticated') {
    return /app\s*check|驗證|turnstile/i.test(message) ? 'appcheck' : 'unauthenticated';
  }
  if (code === 'functions/resource-exhausted') {
    return message.includes('今天') ? 'quota-daily' : 'quota-hourly';
  }
  if (code === 'functions/internal') return 'internal';
  if (code === 'functions/deadline-exceeded') return 'timeout';
  if (code === 'functions/unavailable') return 'network';
  if (/prepayment credits are depleted/i.test(message)) return 'billing-depleted';
  if (/429|配額|忙碌|exhausted/i.test(message)) return '429:RESOURCE_EXHAUSTED';
  if (/safety|安全機制|隱私|blocked/i.test(message)) return 'safety-blocked';
  if (/app\s*check|turnstile|人機驗證/i.test(message)) return 'appcheck';
  if (/network|failed to fetch|load failed/i.test(message)) return 'network';
  return 'other';
}

export function trackScriptError(kind: string | undefined, line: number): void {
  if (!STATS_URL || !isStatsEnabled()) return;
  jsErrorCount += 1;
  if (jsErrorCount > 3) return;
  const safeKind = /^(TypeError|ReferenceError|RangeError|SyntaxError|QuotaExceededError|InvalidStateError|NotAllowedError)$/.test(
    kind || ''
  )
    ? kind!
    : 'Error';
  const safeLine = Math.max(0, Math.min(99999, Math.round(Number(line) || 0)));
  pendingCodes[`js:${safeKind}:app:${safeLine}`] = (pendingCodes[`js:${safeKind}:app:${safeLine}`] || 0) + 1;
  trackStat('jsError', 1);
}

export function flushStats(): void {
  if (flushTimer) {
    clearTimeout(flushTimer);
    flushTimer = null;
  }
  const counts = pendingCounts;
  const codes = pendingCodes;
  pendingCounts = {};
  pendingCodes = {};
  if (!STATS_URL || !isStatsEnabled() || Object.keys(counts).length === 0) return;

  const body = JSON.stringify({
    tool: 'report',
    version: APP_VERSION_TAG,
    device: detectDevice(),
    source: detectSource(),
    counts,
    codes,
  });

  try {
    if (!(navigator.sendBeacon && navigator.sendBeacon(STATS_URL, body))) {
      fetch(STATS_URL, { method: 'POST', body, keepalive: true }).catch(() => {
        /* 匿名統計失敗靜默忽略 */
      });
    }
  } catch {
    /* ignore */
  }
}

export function startUsageStats(): () => void {
  if (typeof window === 'undefined' || started) return () => {};
  started = true;

  const onVis = () => {
    if (document.visibilityState === 'hidden') flushStats();
  };
  document.addEventListener('visibilitychange', onVis);

  if (STATS_URL && isStatsEnabled()) {
    const raw = readStorage(KEY_DAY_STATE);
    const today = todayKey();
    if (!raw) {
      trackStat('firstOpen', 1);
    }
    const prevDate = (() => {
      try {
        return raw ? (JSON.parse(raw) as { date?: string }).date : '';
      } catch {
        return '';
      }
    })();
    if (prevDate !== today) {
      trackStat('dayOpen', 1);
      writeDayState({ date: today, fail: 0, ok: false, stuck: false });
    }
    trackStat('open', 1);
  }

  return () => {
    document.removeEventListener('visibilitychange', onVis);
    started = false;
  };
}
