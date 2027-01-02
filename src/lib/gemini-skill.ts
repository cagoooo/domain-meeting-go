export const GEMINI_SKILL_SHARE_URL =
  'https://gemini.google.com/customize/skills/d/1beXe1gDOwFzQVwGt4nx9jDYjpQWHrpWJ?usp=sharing';

export const GEMINI_SKILL_GUIDE_URL =
  'https://cagoooo.github.io/domain-meeting-go-skill/';

export const GEMINI_SKILL_COMPOSER_URL =
  'https://cagoooo.github.io/domain-meeting-go-skill/#composer';

export const GEMINI_SKILL_URL_PREFIX = 'https://gemini.google.com/customize/skills/';

export function safeSkillUrl(url: string | null | undefined): string {
  if (typeof url === 'string' && url.startsWith(GEMINI_SKILL_URL_PREFIX)) {
    return url;
  }
  return GEMINI_SKILL_SHARE_URL;
}

export const GEMINI_SKILL_CLICK_TOAST = {
  title: '已開啟 Gemini 技能分享頁',
  description:
    '確認右上角 Google 帳號 → 按「加入／複製到我的技能」→ 開新對話（勿開 Canvas）輸入 @ 呼叫即可，免下載免上傳！',
} as const;
