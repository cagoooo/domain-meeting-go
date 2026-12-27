"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.shouldNotifyClientEvent = shouldNotifyClientEvent;
exports.photoErrorNotifyStatus = photoErrorNotifyStatus;
const CLIENT_EVENT_NOISE_PATTERNS = [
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
function shouldNotifyClientEvent(input) {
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
function photoErrorNotifyStatus(kind) {
    return kind === 'safety-blocked' ? 'warning' : 'failed';
}
//# sourceMappingURL=notify-policy.js.map