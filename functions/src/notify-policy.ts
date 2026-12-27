/**
 * 領域共備GO 管理員通知降噪規則（純函式，方便單元測試）
 *
 * 原則：
 * - 一般使用流程（開始使用、成功產出、匯出、每日次數用完等）不發即時 Google Chat，
 *   統一由每日 07:30 的匿名摘要（byokDailyDigest）一次彙整。
 * - 真正需要持續改良優化的「系統錯誤、AI 失敗／空白、前端執行期例外」一律即時通知（10 分鐘同類合併節流）。
 */
import type { CardStatus } from './notify-line';

export type PhotoErrorKind = 'billing-depleted' | 'rate-limited' | 'safety-blocked' | 'other';

const CLIENT_EVENT_NOISE_PATTERNS: RegExp[] = [
  /今天.*(用完|上限)/,
  /每小時上限/,
  /已達上限/,
  /resource-exhausted/i,
  /請先用\s*Google\s*帳號登入/,
  /\bunauthenticated\b/i,
  /invalid-argument/i,
  /照片格式不正確|檔案過大/,
  /failed to fetch|load failed|networkerror|network request failed/i,
  /functions\/unavailable|\bunavailable\b/i,
];

/**
 * 判斷前端透過 reportClientEvent 送上來的事件是否要即時推給管理員。
 * 同時可攔截尚未重整網頁的舊版前端快取送來的非系統錯誤噪音。
 */
export function shouldNotifyClientEvent(input: {
  status: CardStatus;
  stage?: string;
  message?: string;
}): boolean {
  if (input.status !== 'failed' && input.status !== 'warning') {
    return false;
  }
  const stage = (input.stage || '').trim();
  const message = (input.message || '').trim();
  // 前端 runtime 錯誤（window-error / unhandled-rejection）一律保留即時通知，幫助抓真 bug
  if (stage === 'window-error' || stage === 'unhandled-rejection') {
    return true;
  }
  if (CLIENT_EVENT_NOISE_PATTERNS.some((rx) => rx.test(message))) {
    return false;
  }
  return true;
}

/**
 * 照片描述失敗的通知嚴重層級：
 * - safety-blocked（照片人臉觸發安全過濾）降為 warning：推 Google Chat 方便觀察提示詞，不佔 LINE 免費額度
 * - 其餘服務故障（預付額度耗盡、429/503、其他錯誤）維持 failed：Google Chat + LINE 雙推
 */
export function photoErrorNotifyStatus(kind: PhotoErrorKind): 'warning' | 'failed' {
  return kind === 'safety-blocked' ? 'warning' : 'failed';
}
