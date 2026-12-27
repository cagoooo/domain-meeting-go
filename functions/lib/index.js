"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.notifyExport = exports.generateMeetingSummary = exports.generatePhotoDescriptions = exports.reportClientEvent = exports.issueAppCheckToken = void 0;
const https_1 = require("firebase-functions/v2/https");
const params_1 = require("firebase-functions/params");
const logger = __importStar(require("firebase-functions/logger"));
const app_1 = require("firebase-admin/app");
const app_check_1 = require("firebase-admin/app-check");
const genkit_1 = require("genkit");
const google_genai_1 = require("@genkit-ai/google-genai");
const notify_line_1 = require("./notify-line");
const notify_chat_1 = require("./notify-chat");
const turnstile_1 = require("./turnstile");
const rate_limit_1 = require("./rate-limit");
const notify_throttle_1 = require("./notify-throttle");
const auth_quota_1 = require("./auth-quota");
(0, app_1.initializeApp)();
// 宣告使用 Secret Manager 中的 API Key
const geminiApiKey = (0, params_1.defineSecret)("GEMINI_API_KEY");
// Cloudflare Turnstile secret key（未設定時為 PLACEHOLDER_NOT_CONFIGURED → 暫時略過人機驗證）
const turnstileSecret = (0, params_1.defineSecret)("TURNSTILE_SECRET");
// ------------------------------------
// 防濫用設定：App Check + CORS 白名單 + 實例上限
// ------------------------------------
// 本 App 在 Firebase 專案 teacher-c571b 的 Web appId（公開值，前端 bundle 內也有）
const WEB_APP_ID = "1:82691545657:web:23f926bcf54f9bb7958be8";
// 前端正式網址 + 本機開發
const ALLOWED_ORIGINS = [
    "https://cagoooo.github.io",
    /^http:\/\/localhost(:\d+)?$/,
];
const ALLOWED_TURNSTILE_HOSTNAMES = ["cagoooo.github.io", "localhost"];
// App Check token 有效時間（使用者過一次 Turnstile 可用 1 小時）
const APP_CHECK_TTL_MILLIS = 60 * 60 * 1000;
// true = 沒有有效 App Check token 的請求一律拒絕
const ENFORCE_APP_CHECK = true;
const CALLABLE_BASE = {
    cors: ALLOWED_ORIGINS,
    region: "asia-east1",
    enforceAppCheck: ENFORCE_APP_CHECK,
    maxInstances: 5,
};
// 每小時上限：token = 單一使用者 session；ip = 整個對外 IP（學校可能整校共用，所以放寬）
const RATE_LIMITS = {
    issueAppCheckToken: { ip: 60 },
    generatePhotoDescriptions: { token: 40, ip: 300 },
    generateMeetingSummary: { token: 10, ip: 60 },
    reportClientEvent: { token: 30, ip: 150 },
    notifyExport: { token: 20, ip: 100 },
};
const RATE_LIMIT_MESSAGE = "使用次數已達每小時上限，請稍後再試。";
/** 回傳 true = 允許；false = 超過上限 */
function withinCallableLimit(scope, request) {
    const limits = RATE_LIMITS[scope];
    const raw = request.rawRequest;
    return (0, rate_limit_1.consumeRateLimit)(scope, [
        { key: raw?.header?.("x-firebase-appcheck") || undefined, limit: limits.token },
        { key: raw ? (0, rate_limit_1.getClientIp)(raw) : undefined, limit: limits.ip },
    ]);
}
function logMissingAppCheck(fnName, request) {
    if (!request.app)
        logger.warn(`[app-check] ${fnName} 收到沒有 App Check token 的請求`);
}
// ------------------------------------
// 輸入驗證：限制長度與格式，避免被當成免費 Gemini 代理或塞超大 payload
// ------------------------------------
const MAX_PHOTO_DATA_URI_LENGTH = 8 * 1024 * 1024;
const PHOTO_DATA_URI_PATTERN = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;
function clampText(value, maxLength) {
    const text = typeof value === "string" ? value.trim() : "";
    return text.length > maxLength ? text.substring(0, maxLength) : text;
}
function cleanMeetingData(data) {
    return {
        meetingType: clampText(data?.meetingType, 40),
        teachingArea: clampText(data?.teachingArea, 60),
        meetingTopic: clampText(data?.meetingTopic, 200),
        meetingDate: clampText(data?.meetingDate, 40),
        communityMembers: clampText(data?.communityMembers, 1000),
    };
}
// 管理員通知（單一接收者模式：所有事件都推到管理員）
// secrets 由 firebase functions:secrets:set 設定，未設定時各管道各自 noop
const lineChannelAccessToken = (0, params_1.defineSecret)("LINE_CHANNEL_ACCESS_TOKEN");
const lineAdminUserId = (0, params_1.defineSecret)("LINE_ADMIN_USER_ID");
// Google Chat incoming webhook（2026-12-26 起改送小工具專屬聊天室，對應 akai-e693f 的 COUNSELING_CHAT_WEBHOOK_URL）
const googleChatWebhook = (0, params_1.defineSecret)("SMALL_TOOLS_CHAT_WEBHOOK_URL");
// 每個 onCall 都要把這組 secrets 掛上去，notifyAdminAll() 才讀得到 .value()
const NOTIFY_SECRETS = [lineChannelAccessToken, lineAdminUserId, googleChatWebhook];
// 用來判斷「是不是同一種問題」的欄位（不含老師、會議等每次都不同的資訊）
const SIGNATURE_LABELS = ["類型", "訊息", "錯誤", "說明", "階段"];
/**
 * 每張卡片都發 Google Chat；只有失敗卡片另外推 LINE。
 * 失敗／警示類先經過節流：同一種問題 10 分鐘內只推第一則，其餘合併計數。
 * 兩個管道皆 fire-and-forget、缺對應 secret 時各自靜默略過，互不影響主流程。
 * 節流需要查 Firestore，失敗／警示的呼叫端請 await，避免回應送出後背景工作被中斷。
 */
async function notifyAdminAll(card) {
    if (card.status === "failed" || card.status === "warning") {
        const signature = (0, notify_throttle_1.notifySignature)([
            card.status,
            card.title,
            ...card.fields.filter((f) => SIGNATURE_LABELS.includes(f.label)).map((f) => f.value),
        ]);
        const decision = await (0, notify_throttle_1.shouldSendNotification)(signature);
        if (!decision.send)
            return;
        if (decision.merged > 0) {
            const mergedNote = `🔁 前 ${notify_throttle_1.NOTIFY_WINDOW_MS / 60000} 分鐘內另有 ${decision.merged} 則相同通知已合併`;
            card = { ...card, footerNote: card.footerNote ? `${card.footerNote}　${mergedNote}` : mergedNote };
        }
    }
    // 2026-11-18 起 LINE 只推「失敗」卡片（AI 失敗、系統錯誤）：多個網站共用同一個 LINE 官方帳號，
    // 免費方案每月 200 則；使用、匯出、次數用完等一般事件只發 Google Chat。
    if (card.status === "failed") {
        (0, notify_line_1.notifyAdminCard)(card, lineChannelAccessToken.value(), lineAdminUserId.value());
    }
    await (0, notify_chat_1.notifyAdminChatCard)(card, googleChatWebhook.value());
}
/** 通知卡片的使用者欄位（不放使用者上傳的內容） */
function userFields(user, remainingText) {
    const fields = [
        { icon: '👤', label: '使用者', value: `${safeText(user.name, '未提供', 60)}（${safeText(user.email, '未提供', 80)}）` },
    ];
    if (remainingText)
        fields.push({ icon: '🎟️', label: '今日剩餘', value: remainingText });
    return fields;
}
function safeText(value, fallback = "未提供", maxLength = 240) {
    const text = typeof value === "string" ? value.trim() : "";
    if (!text)
        return fallback;
    return text.length > maxLength ? `${text.substring(0, maxLength)}...` : text;
}
function statusLabel(status) {
    switch (status) {
        case "success":
            return "成功";
        case "failed":
            return "失敗";
        case "warning":
            return "警示";
        default:
            return "進行中";
    }
}
// ------------------------------------
// 0. Turnstile token → App Check token 交換 (issueAppCheckToken)
// ------------------------------------
// 前端 App Check CustomProvider 呼叫這支：通過 Cloudflare Turnstile 才簽發 App Check token，
// 之後所有 onCall 都靠 enforceAppCheck 擋掉沒有 token 的腳本請求。
exports.issueAppCheckToken = (0, https_1.onRequest)({
    secrets: [turnstileSecret],
    cors: ALLOWED_ORIGINS,
    region: "asia-east1",
    timeoutSeconds: 15,
    maxInstances: 5,
}, async (req, res) => {
    if (req.method !== "POST") {
        res.status(405).json({ error: "Method Not Allowed" });
        return;
    }
    const clientIp = (0, rate_limit_1.getClientIp)(req);
    if (!(await (0, rate_limit_1.consumeRateLimit)("issueAppCheckToken", [{ key: clientIp, limit: RATE_LIMITS.issueAppCheckToken.ip }]))) {
        res.status(429).json({ error: RATE_LIMIT_MESSAGE });
        return;
    }
    const verify = await (0, turnstile_1.verifyTurnstile)(req.body?.turnstileToken, turnstileSecret.value(), ALLOWED_TURNSTILE_HOSTNAMES, clientIp);
    if (!verify.ok) {
        res.status(403).json({ error: verify.reason });
        return;
    }
    try {
        const { token, ttlMillis } = await (0, app_check_1.getAppCheck)().createToken(WEB_APP_ID, {
            ttlMillis: APP_CHECK_TTL_MILLIS,
        });
        res.json({ token, ttlMillis });
    }
    catch (e) {
        logger.error("[app-check] createToken 失敗", { message: e?.message || String(e) });
        res.status(500).json({ error: "無法簽發驗證憑證，請稍後再試。" });
    }
});
exports.reportClientEvent = (0, https_1.onCall)({
    ...CALLABLE_BASE,
    secrets: NOTIFY_SECRETS,
    timeoutSeconds: 30,
}, async (request) => {
    logMissingAppCheck("reportClientEvent", request);
    // 通知類超量時靜默略過（前端本來就不等結果），避免被拿來洗 LINE / Chat
    if (!(await withinCallableLimit("reportClientEvent", request)))
        return { ok: true, throttled: true };
    const data = request.data || {};
    const status = data.status === "success" || data.status === "failed" || data.status === "warning"
        ? data.status
        : "started";
    const progress = typeof data.progress === "number"
        ? `${Math.max(0, Math.min(100, Math.round(data.progress)))}%`
        : safeText(data.progress, "未提供", 40);
    // 2026-12-26 起「開始使用」等一般過程事件已納入每日 07:30 匿名摘要，不再逐筆即時推播；
    // 僅 failed / warning 仍即時推 Google Chat（失敗亦推 LINE 備援）
    if (status === "started" || status === "success") {
        logger.info("[client-event] 非錯誤事件僅留底（已納入每日摘要）", {
            status,
            stage: safeText(data.stage, "未提供", 80),
        });
        return { ok: true, mode: "digest-only" };
    }
    await notifyAdminAll({
        status,
        title: safeText(data.title, `使用服務${statusLabel(status)}`, 80),
        appName: safeText(data.appName, "領域共備GO", 80),
        fields: [
            { icon: "📌", label: "狀態", value: statusLabel(status) },
            { icon: "⏳", label: "進度", value: progress },
            { icon: "🧩", label: "階段", value: safeText(data.stage, "未提供", 80) },
            { icon: "📝", label: "說明", value: safeText(data.message, "未提供", 300) },
            ...(0, notify_line_1.meetingFields)(cleanMeetingData(data)),
        ],
        footerNote: safeText(data.userAgent, "client event", 120),
    });
    return { ok: true };
});
let _aiInstance = null;
let _photoPrompt = null;
let _summaryPrompt = null;
function getAiInstance() {
    if (!_aiInstance) {
        _aiInstance = (0, genkit_1.genkit)({
            plugins: [(0, google_genai_1.googleAI)({ apiKey: geminiApiKey.value() })],
            model: 'googleai/gemini-2.5-flash-lite',
        });
    }
    return _aiInstance;
}
/** 單例定義照片描述 prompt，避免同實例熱重用時重複註冊印出無害的 Overwriting 錯誤日誌 */
function getPhotoDescriptionPrompt() {
    if (!_photoPrompt) {
        const ai = getAiInstance();
        _photoPrompt = ai.definePrompt({
            name: 'generatePhotoDescriptionsPrompt',
            input: {
                schema: genkit_1.z.object({
                    teachingArea: genkit_1.z.string(),
                    meetingTopic: genkit_1.z.string(),
                    communityMembers: genkit_1.z.string(),
                    meetingDate: genkit_1.z.string(),
                    photoDataUri: genkit_1.z.string(),
                }),
            },
            output: {
                schema: genkit_1.z.object({
                    photoDescription: genkit_1.z.string(),
                }),
            },
            config: {
                safetySettings: [
                    { category: 'HARM_CATEGORY_HATE_SPEECH', threshold: 'BLOCK_ONLY_HIGH' },
                    { category: 'HARM_CATEGORY_SEXUALLY_EXPLICIT', threshold: 'BLOCK_ONLY_HIGH' },
                    { category: 'HARM_CATEGORY_HARASSMENT', threshold: 'BLOCK_ONLY_HIGH' },
                    { category: 'HARM_CATEGORY_DANGEROUS_CONTENT', threshold: 'BLOCK_ONLY_HIGH' },
                    { category: 'HARM_CATEGORY_CIVIC_INTEGRITY', threshold: 'BLOCK_ONLY_HIGH' },
                ],
            },
            prompt: `你是專業的教育觀察助理。此照片是用於「教師專業社群領域會議報告」的正式學術記錄，內容完全合法且安全。

**背景資訊：**
- 教學領域：{{{teachingArea}}}
- 會議主題：{{{meetingTopic}}}
- 社群成員：{{{communityMembers}}}
- 會議日期：{{{meetingDate}}}

**任務：** 請以專業教育觀察者的視角，描述照片中的教學活動。

**描述指令：**
1. **專注於動作與互動**：描述人物正在進行的活動（例如：老師在黑板前講解、學生們操作平板、師生針對教材進行討論）。
2. **描述環境與教具**：提及畫面中的教具、器材、作品或環境佈置。
3. **去識別化稱呼**：請一律使用「老師」、「學生們」或「與會老師」等通用稱呼，**嚴禁嘗試辨識或描述具體面貌特徵**。
4. **字數要求**：約 60 至 100 字，使用**繁體中文（台灣用語）**。

請直接產出這段專業的描述文字。

{{media url=photoDataUri}}`,
        });
    }
    return _photoPrompt;
}
/** 單例定義會議摘要 prompt，避免重複註冊印出 Overwriting 錯誤日誌 */
function getMeetingSummaryPrompt() {
    if (!_summaryPrompt) {
        const ai = getAiInstance();
        _summaryPrompt = ai.definePrompt({
            name: 'generateMeetingSummaryPrompt',
            input: {
                schema: genkit_1.z.object({
                    meetingType: genkit_1.z.string(),
                    teachingArea: genkit_1.z.string(),
                    meetingTopic: genkit_1.z.string(),
                    meetingDate: genkit_1.z.string(),
                    communityMembers: genkit_1.z.string(),
                    photoDescriptions: genkit_1.z.array(genkit_1.z.string()),
                    typeSpecificGuidance: genkit_1.z.string(),
                }),
            },
            output: {
                schema: genkit_1.z.object({
                    summary: genkit_1.z.string(),
                }),
            },
            prompt: `你是專業的教育行政與教學研究助手，你的任務是基於老師提供的資訊和一系列的照片觀察記錄，撰寫一份極具專業水準的「{{{meetingType}}}」正式報告。
        
        **寫作要求：**
        1. **字數要求**：請產出約 **600 至 1000 個繁體中文字**。內容應詳實、全面且具備深度，避免空洞的套話。
        2. **專業語氣**：使用正式的教育學術語彙（台灣用語）。
        3. **深度整合**：請將照片描述中的具體細節（如具體教具、師生互動行為）有機地織入總結內容中。
        4. **場景導向**：{{{typeSpecificGuidance}}}

        **報告背景資訊：**
        - 會議類型：{{{meetingType}}}
        - 教學領域：{{{teachingArea}}}
        - 會議主題：{{{meetingTopic}}}
        - 會議日期：{{{meetingDate}}}
        - 與會成員：{{{communityMembers}}}
        - 觀察細節 (照片描述)：
        {{#each photoDescriptions}}
          - {{this}}
        {{/each}}

        請直接開始撰寫這份內容詳盡、排版分明（可使用條列式輔助說明）的會議總結記錄。`,
        });
    }
    return _summaryPrompt;
}
// ------------------------------------
// 1. 生成照片描述 (generatePhotoDescriptions)
// ------------------------------------
exports.generatePhotoDescriptions = (0, https_1.onCall)({
    ...CALLABLE_BASE,
    secrets: [geminiApiKey, ...NOTIFY_SECRETS],
    timeoutSeconds: 120,
}, async (request) => {
    logMissingAppCheck("generatePhotoDescriptions", request);
    // 順序：登入 → App Check（Turnstile，框架已先驗）→ 每小時保險絲 → 每日次數 → AI
    const user = (0, auth_quota_1.requireGoogleUser)(request);
    const photoDataUri = request.data?.photoDataUri;
    if (typeof photoDataUri !== "string" ||
        photoDataUri.length > MAX_PHOTO_DATA_URI_LENGTH ||
        !PHOTO_DATA_URI_PATTERN.test(photoDataUri)) {
        throw new https_1.HttpsError("invalid-argument", "照片格式不正確或檔案過大，請改用 JPG / PNG / WebP 照片。");
    }
    const { teachingArea, meetingTopic, communityMembers, meetingDate } = cleanMeetingData(request.data);
    const input = { teachingArea, meetingTopic, communityMembers, meetingDate, photoDataUri };
    if (!(await withinCallableLimit("generatePhotoDescriptions", request))) {
        throw new https_1.HttpsError("resource-exhausted", RATE_LIMIT_MESSAGE);
    }
    const quota = await (0, auth_quota_1.consumeDailyQuota)('photo', user.uid);
    if (!quota.ok) {
        await notifyAdminAll({
            status: 'warning',
            title: '⛔ 照片描述今日上限已用完被擋',
            appName: '領域共備GO',
            fields: [
                ...userFields(user, `0 / ${auth_quota_1.DAILY_LIMITS.photo} 張`),
                { icon: '📝', label: '說明', value: `${user.email} 今日照片描述已達上限` },
            ],
        });
        throw new https_1.HttpsError("resource-exhausted", (0, auth_quota_1.dailyExhaustedMessage)('photo'));
    }
    const startedAt = Date.now();
    try {
        const prompt = getPhotoDescriptionPrompt();
        const { output } = await prompt(input);
        const elapsedMs = Date.now() - startedAt;
        if (!output || !output.photoDescription) {
            const left = await (0, auth_quota_1.refundDailyQuota)('photo', user.uid, quota.date);
            await notifyAdminAll({
                status: 'warning',
                title: '照片描述產出空白（已退回次數）',
                appName: '領域共備GO',
                fields: [...userFields(user, left === null ? undefined : `照片 ${left} / ${auth_quota_1.DAILY_LIMITS.photo} 張`), ...(0, notify_line_1.meetingFields)(input)],
                footerNote: `⏱️ ${elapsedMs}ms`,
            });
            return { photoDescription: 'AI 無法產出有效描述，請嘗試調整拍攝角度後再試一次。', errorCode: 'empty-output', photoRemaining: left ?? quota.remaining };
        }
        // 每張照片不另發通知（一份報告最多 4 張，會洗版）；「使用」的通知在產生會議摘要時發，這裡只記 log
        logger.info('[photo] 照片描述成功', { uid: user.uid, remaining: quota.remaining, elapsedMs });
        return { photoDescription: output.photoDescription, photoRemaining: quota.remaining };
    }
    catch (error) {
        console.error('Genkit Error Details:', error);
        const errorMessage = error.message || String(error);
        const elapsedMs = Date.now() - startedAt;
        let userFacing;
        let alertCategory;
        const billingDepleted = /prepayment credits are depleted/i.test(errorMessage);
        if (billingDepleted) {
            userFacing = 'AI 服務無法使用：Gemini API 預付額度已耗盡，請管理員至 Google AI Studio 處理專案帳務後再試。';
            alertCategory = '💳 預付額度耗盡（重試無效）';
        }
        else if (errorMessage.includes('429') || errorMessage.includes('exhausted') || errorMessage.includes('503')) {
            userFacing = '模型目前忙碌中（配額限制），請稍候再試。';
            alertCategory = '🚦 配額限制 (429/503)';
        }
        else if (errorMessage.includes('safety') || errorMessage.includes('blocked')) {
            userFacing = '因人臉隱私或安全機制限制，無法描述此圖片。建議拍攝側面、背面或遠景。';
            alertCategory = '🛡️ Safety Block';
        }
        else {
            userFacing = '分析失敗，請稍後再試一次。';
            alertCategory = '❓ 其他錯誤';
        }
        const left = await (0, auth_quota_1.refundDailyQuota)('photo', user.uid, quota.date);
        await notifyAdminAll({
            status: 'failed',
            title: '❌ 照片描述失敗（已退回次數）',
            appName: '領域共備GO',
            fields: [
                ...userFields(user, left === null ? undefined : `照片 ${left} / ${auth_quota_1.DAILY_LIMITS.photo} 張`),
                ...(0, notify_line_1.meetingFields)(input),
                { icon: '🏷️', label: '類型', value: alertCategory },
                { icon: '💬', label: '訊息', value: errorMessage.substring(0, 200) },
            ],
            footerNote: `⏱️ ${elapsedMs}ms`,
        });
        return {
            photoDescription: userFacing,
            errorCode: billingDepleted ? 'billing-depleted' : 'generation-failed',
            photoRemaining: left ?? quota.remaining,
        };
    }
});
// ------------------------------------
// 2. 生成會議摘要 (generateMeetingSummary)
// ------------------------------------
exports.generateMeetingSummary = (0, https_1.onCall)({
    ...CALLABLE_BASE,
    secrets: [geminiApiKey, ...NOTIFY_SECRETS],
    timeoutSeconds: 120,
}, async (request) => {
    logMissingAppCheck("generateMeetingSummary", request);
    const user = (0, auth_quota_1.requireGoogleUser)(request);
    const rawDescriptions = request.data?.photoDescriptions;
    if (!Array.isArray(rawDescriptions) || rawDescriptions.length > 10) {
        throw new https_1.HttpsError("invalid-argument", "照片描述資料格式不正確。");
    }
    const input = {
        ...cleanMeetingData(request.data),
        photoDescriptions: rawDescriptions.map((d) => clampText(d, 1000)).filter(Boolean),
    };
    if (!(await withinCallableLimit("generateMeetingSummary", request))) {
        throw new https_1.HttpsError("resource-exhausted", RATE_LIMIT_MESSAGE);
    }
    const quota = await (0, auth_quota_1.consumeDailyQuota)('summary', user.uid);
    if (!quota.ok) {
        await notifyAdminAll({
            status: 'warning',
            title: '⛔ 今日次數已用完被擋',
            appName: '領域共備GO',
            fields: [
                ...userFields(user, `0 / ${auth_quota_1.DAILY_LIMITS.summary} 次`),
                { icon: '📝', label: '說明', value: `${user.email} 今日會議摘要已用完` },
            ],
        });
        throw new https_1.HttpsError("resource-exhausted", (0, auth_quota_1.dailyExhaustedMessage)('summary'));
    }
    const startedAt = Date.now();
    const photoCount = input.photoDescriptions.length;
    // 不另發「開始」通知：摘要約 10 秒就有結果，成功／失敗通知已含同樣資訊
    try {
        const { meetingType } = input;
        // 根據會議類型調整提示導向
        let typeSpecificPrompt = "";
        switch (meetingType) {
            case "備課會議":
                typeSpecificPrompt = "請著重於「教學目標設定」、「教材選擇與編排」以及「教學流程設計」。分析與會老師如何針對課程內容進行專業對話。";
                break;
            case "觀課紀錄":
                typeSpecificPrompt = "請著重於「課堂氛圍觀察」、「學生學習反應」以及「教學策略的執行成效」。描述教學現場的實務脈動。";
                break;
            case "議課總整理":
                typeSpecificPrompt = "請著重於「建設性成果回饋」、「具體改善建議」以及「同儕共學紀錄」。總結與會者對該堂課的深度反思與洞察。";
                break;
            case "講座研討報告":
                typeSpecificPrompt = "請著重於「核心知能獲取」、「理論與實務的連結」以及「未來的應用規劃」。記錄專業發展的關鍵精華。";
                break;
            case "社群會議紀錄":
                typeSpecificPrompt = "請著重於「任務分工進度」、「行政事務協調」以及「社群成長動能」。總結社群運作的具體進度與共識。";
                break;
            default:
                typeSpecificPrompt = "請全面且深入地總結會議要點、討論亮點、達成共識以及未來決策事項。";
        }
        const prompt = getMeetingSummaryPrompt();
        const { output } = await prompt({ ...input, typeSpecificGuidance: typeSpecificPrompt });
        const elapsedMs = Date.now() - startedAt;
        const elapsedSec = (elapsedMs / 1000).toFixed(1);
        if (!output || !output.summary) {
            const left = await (0, auth_quota_1.refundDailyQuota)('summary', user.uid, quota.date);
            await notifyAdminAll({
                status: 'warning',
                title: '會議摘要產出空白（已退回次數）',
                appName: '領域共備GO',
                fields: [...userFields(user, left === null ? undefined : `${left} / ${auth_quota_1.DAILY_LIMITS.summary} 次`), ...(0, notify_line_1.meetingFields)(input)],
                footerNote: `⏱️ ${elapsedSec}s`,
            });
            throw new https_1.HttpsError('internal', '會議摘要產生失敗，請稍後再試（這次不扣次數）。', { remaining: left ?? undefined });
        }
        // 每次使用都通知（含使用者、今日剩餘、摘要長度與耗時）；回應前 await，避免背景工作被中斷
        await notifyAdminAll({
            status: 'success',
            title: '✅ 有人使用了領域共備GO（會議摘要）',
            appName: '領域共備GO',
            fields: [
                ...userFields(user, `${quota.remaining} / ${auth_quota_1.DAILY_LIMITS.summary} 次`),
                ...(0, notify_line_1.meetingFields)(input),
                { icon: '📷', label: '照片', value: `${photoCount} 張` },
                { icon: '📝', label: '字數', value: `${output.summary.length}` },
                { icon: '⏱️', label: '耗時', value: `${elapsedSec}s` },
            ],
        });
        return { summary: output.summary, remaining: quota.remaining, limit: auth_quota_1.DAILY_LIMITS.summary };
    }
    catch (error) {
        // 產出空白那條已退過次數、發過通知，直接往外丟
        if (error instanceof https_1.HttpsError)
            throw error;
        console.error('generateMeetingSummary failed:', error);
        const elapsedMs = Date.now() - startedAt;
        const elapsedSec = (elapsedMs / 1000).toFixed(1);
        const errorMessage = error?.message || String(error);
        const left = await (0, auth_quota_1.refundDailyQuota)('summary', user.uid, quota.date);
        await notifyAdminAll({
            status: 'failed',
            title: '❌ 會議摘要失敗（已退回次數）',
            appName: '領域共備GO',
            fields: [
                ...userFields(user, left === null ? undefined : `${left} / ${auth_quota_1.DAILY_LIMITS.summary} 次`),
                ...(0, notify_line_1.meetingFields)(input),
                { icon: '💬', label: '錯誤', value: errorMessage.substring(0, 250) },
            ],
            footerNote: `⏱️ ${elapsedSec}s`,
        });
        throw new https_1.HttpsError('internal', '會議摘要產生失敗，請稍後再試（這次不扣次數）。', { remaining: left ?? undefined });
    }
});
// ------------------------------------
// 3. 前端匯出/列印紀錄端點 (notifyExport)
// ------------------------------------
// 2026-12-26 起匯出 Word／PDF 已改納入每日 07:30 匿名摘要統計，
// 保留此函式供既有前端版本呼叫相容、於後端日誌留底，不再逐筆推播即時聊天室洗版。
exports.notifyExport = (0, https_1.onCall)({
    ...CALLABLE_BASE,
    secrets: NOTIFY_SECRETS,
    timeoutSeconds: 30,
}, async (request) => {
    logMissingAppCheck("notifyExport", request);
    if (!(await withinCallableLimit("notifyExport", request)))
        return { ok: true, throttled: true };
    const data = request.data || {};
    const exportType = data.exportType === 'pdf' ? 'pdf' : 'word';
    logger.info('[export] 匯出事件已留底（彙整於每日摘要）', {
        exportType,
        teachingArea: clampText(data.teachingArea, 40) || undefined,
    });
    return { ok: true, mode: 'digest-only' };
});
//# sourceMappingURL=index.js.map