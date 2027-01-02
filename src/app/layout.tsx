import type {Metadata} from 'next';
import { Inter } from 'next/font/google'; // Using Inter as a fallback/alternative to Geist
import './globals.css';
import { Toaster } from "@/components/ui/toaster"; // Import Toaster
import { cn } from '@/lib/utils'; // Import cn utility
import { ServiceWorkerRegister } from '@/components/sw-register';
import { GEMINI_SKILL_GUIDE_URL, GEMINI_SKILL_SHARE_URL } from '@/lib/gemini-skill';

const inter = Inter({ subsets: ['latin'], variable: '--font-inter' }); // Define Inter font

const STRUCTURED_DATA = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'WebApplication',
      '@id': 'https://cagoooo.github.io/domain-meeting-go/#app',
      name: '領域共備 GO｜教師社群 AI 會議紀錄與觀課報告自動產出平台｜阿凱老師',
      description:
        '專為台灣國中小教師領域會議與專業學習社群打造的 AI 會議紀錄平台，協助整理觀察描述、會議摘要並一鍵產出精美 Word／PDF 共備報告。',
      url: 'https://cagoooo.github.io/domain-meeting-go/',
      image: 'https://cagoooo.github.io/domain-meeting-go/og_preview.png',
      inLanguage: 'zh-Hant-TW',
      isAccessibleForFree: true,
      author: {
        '@type': 'Person',
        name: '阿凱老師',
        url: 'https://cagoooo.github.io/Akai/',
        affiliation: {
          '@type': 'EducationalOrganization',
          name: '桃園市龍潭區石門國民小學',
          alternateName: 'Shih Men Elementary School',
          url: 'https://www.smes.tyc.edu.tw/',
        },
      },
      audience: { '@type': 'EducationalAudience', educationalRole: 'teacher' },
      applicationCategory: 'EducationalApplication',
      operatingSystem: 'Web',
      offers: { '@type': 'Offer', price: '0', priceCurrency: 'TWD' },
      codeRepository: 'https://github.com/cagoooo/domain-meeting-go',
      subjectOf: [
        { '@type': 'Article', url: 'https://cagoooo.github.io/Akai/blog/meeting-84-domain-go-pro/' },
        { '@type': 'WebPage', url: 'https://cagoooo.github.io/Akai/tool/84/' },
      ],
    },
    {
      '@type': 'FAQPage',
      '@id': 'https://cagoooo.github.io/domain-meeting-go/#faq',
      mainEntity: [
        {
          '@type': 'Question',
          name: '領域共備 GO 可以幫老師省下哪些會議紀錄時間？',
          acceptedAnswer: {
            '@type': 'Answer',
            text: '老師只要貼上共備筆記、討論重點或觀課照片，就能協助整理專業觀察描述、會議摘要與待辦決議，並一鍵匯出精美排版報告與 Word／PDF 檔。',
          },
        },
        {
          '@type': 'Question',
          name: '支援哪種格式的會議成果匯出？',
          acceptedAnswer: {
            '@type': 'Answer',
            text: '內建報紙頭版／期刊風格排版預覽，支援匯出列印 PDF 與可編輯檔案，方便直接繳交教務處或納入教師專業學習社群成果冊。',
          },
        },
        {
          '@type': 'Question',
          name: '如果老師習慣直接用自己的 Gemini 帳號整理會議紀錄，有替代方案嗎？',
          acceptedAnswer: {
            '@type': 'Answer',
            text: `有的，點一下阿凱老師提供的 Gemini 技能一鍵分享連結（${GEMINI_SKILL_SHARE_URL}）即可 10 秒加入成自己的技能（免下載免上傳），再搭配 #151 免費排版工具與教學頁（${GEMINI_SKILL_GUIDE_URL}）匯出 Word／PDF。`,
          },
        },
        {
          '@type': 'Question',
          name: '使用 AI 整理會議紀錄時有哪些個資注意事項？',
          acceptedAnswer: {
            '@type': 'Answer',
            text: '上傳照片或討論內容前，建議先移除學生全名與敏感個資，正式核章存檔前務必由記錄老師逐項核對決議與負責人員。',
          },
        },
      ],
    },
    {
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: '阿凱老師教育科技創新專區', item: 'https://cagoooo.github.io/Akai/' },
        {
          '@type': 'ListItem',
          position: 2,
          name: '領域共備 GO｜教師社群 AI 會議紀錄與觀課報告自動產出平台｜阿凱老師',
          item: 'https://cagoooo.github.io/domain-meeting-go/',
        },
      ],
    },
  ],
};

// 必須設 metadataBase（避開 Next.js localhost:3000 fallback 警告）。
// 但 og:image / twitter:image 用「絕對 URL」直接寫死，繞過 Next.js
// metadataBase + basePath 的 URL 拼接 bug（會把 /domain-meeting-go/ 重複）。
const SITE_URL = 'https://cagoooo.github.io/domain-meeting-go/';
const FAVICON_URL = `${SITE_URL}favicon.png`;
const OG_IMAGE_URL = `${SITE_URL}og_preview.png`;

export const metadata: Metadata = {
  metadataBase: new URL('https://cagoooo.github.io/'),
  title: '領域共備GO - 教師社群 AI 觀察紀錄助手',
  description: '專業國小教師社群會議紀錄助手，自動生成觀察描述、會議摘要與精美 Word/PDF 報告，提升協作與研究效率。',
  alternates: { canonical: SITE_URL, languages: { 'zh-TW': SITE_URL } },
  authors: [{ name: '阿凱老師（桃園市龍潭區石門國民小學）', url: 'https://cagoooo.github.io/Akai/' }],
  keywords: ['領域會議紀錄', '教師共備', '專業學習社群', '公開觀課', 'AI 會議摘要', '國小行政減量'],
  icons: {
    icon: FAVICON_URL,
    apple: FAVICON_URL,
  },
  openGraph: {
    title: '領域共備GO - 教師社群 AI 觀察紀錄助手',
    description: '報紙頭版風教師社群會議報告自動產出助手 — 用 AI 為每一次共備留下溫度與紀錄',
    url: SITE_URL,
    siteName: '領域共備GO',
    images: [
      {
        url: OG_IMAGE_URL,
        width: 1200,
        height: 630,
        alt: '領域共備GO — 教師社群會議報告自動產出助手（編輯部期刊風）',
      },
    ],
    locale: 'zh_TW',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: '領域共備GO - 教師社群 AI 觀察紀錄助手',
    description: '報紙頭版風教師社群會議報告自動產出助手 — 用 AI 為每一次共備留下溫度與紀錄',
    images: [OG_IMAGE_URL],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-TW" className={inter.variable}>
      <head>
        {/* 🛡️ App 內建瀏覽器防護（變體 B＋第二層登入前攔截）：Google OAuth 禁止在 WebView 登入（403 disallowed_useragent）
            LINE → 自動帶 openExternalBrowser=1 跳系統預設瀏覽器
            Threads(Barcelona)/FB/IG/Messenger/微信/Kakao → Android 先畫引導、300ms 後用 intent:// 自動叫出 Chrome（只試一次，帶 iabEscape=1 防循環），附「用 Chrome 開啟」與「複製網址」按鈕；iPhone 顯示引導與「複製網址」按鈕 */}
        <script
          dangerouslySetInnerHTML={{
            __html: String.raw`
                (function () {
                    var ua = navigator.userAgent || "";
                    var isLine = /\bLine\//i.test(ua);
                    var isThreads = /Barcelona|\bThreads\//i.test(ua);
                    var isOtherInApp = /FBAN|FBAV|FB_IAB|Instagram|Barcelona|\bThreads\/|Messenger|MicroMessenger|KAKAOTALK/i.test(ua);
                    var isAndroid = /Android/i.test(ua);

                    if (isLine && location.search.indexOf("openExternalBrowser=1") === -1) {
                        // LINE 官方參數：自動改用外部瀏覽器重開本頁（保留原有 query 與 hash）
                        var sep = location.search ? "&" : "?";
                        location.replace(location.href.split("#")[0] + sep + "openExternalBrowser=1" + location.hash);
                        return;
                    }
                    if (!isOtherInApp && !isLine) return;

                    var appLabel = isLine ? "LINE"
                        : isThreads ? "Threads"
                        : /Instagram/i.test(ua) ? "Instagram"
                        : /Messenger/i.test(ua) ? "Messenger"
                        : /FBAN|FBAV|FB_IAB/i.test(ua) ? "Facebook"
                        : /MicroMessenger/i.test(ua) ? "微信"
                        : /KAKAOTALK/i.test(ua) ? "KakaoTalk"
                        : "App";

                    // Android：用 intent:// 指定 Chrome 開啟本頁（保留 query 與 hash）。
                    // 沒裝 Chrome 時改回內建瀏覽器開「帶 iabEscape=1 的本頁」，不再重試，避免無限跳轉。
                    var chromeIntent = "";
                    if (isAndroid) {
                        var fallback = location.href.split("#")[0]
                            + (location.search ? "&" : "?") + "iabEscape=1" + location.hash;
                        chromeIntent = "intent://" + location.host + location.pathname + location.search + location.hash
                            + "#Intent;scheme=" + location.protocol.replace(":", "")
                            + ";package=com.android.chrome"
                            + ";S.browser_fallback_url=" + encodeURIComponent(fallback) + ";end";
                    }
                    var autoJump = false;
                    if (chromeIntent) {
                        autoJump = location.search.indexOf("iabEscape=1") === -1;
                        try { autoJump = autoJump && sessionStorage.getItem("iabEscapeTried") !== "1"; } catch (e) { /* ignore */ }
                    }

                    var cleanUrl = location.href.split("#")[0]
                        .replace(/([?&])(iabEscape|openExternalBrowser)=1(&?)/g, function (_m, p1, _p2, p3) {
                            return p3 ? p1 : "";
                        })
                        .replace(/[?&]$/, "") + location.hash;

                    function mountGuide(allowAutoJump) {
                        if (document.getElementById && document.getElementById("inapp-browser-guide")) return;
                        var d = document.createElement("div");
                        d.id = "inapp-browser-guide";
                        d.style.cssText = "position:fixed;inset:0;z-index:99999;background:rgba(15,23,42,0.96);color:#fff;display:flex;align-items:center;justify-content:center;padding:24px;overflow-y:auto;font-family:system-ui,'Microsoft JhengHei',sans-serif;";
                        var chromeBtn = chromeIntent
                            ? '<a id="inapp-open-chrome" href="' + chromeIntent.replace(/"/g, "&quot;") + '" style="display:block;margin:20px 0 4px;padding:14px 18px;border-radius:999px;background:#22c55e;color:#052e16;font-size:17px;font-weight:800;text-decoration:none;">用 Chrome 開啟</a>'
                                + '<p style="font-size:13px;color:#94a3b8;margin:8px 0 14px;">按了沒反應，再照下面的方法</p>'
                            : "";
                        var copyBtn = '<button type="button" id="inapp-copy-url" style="display:block;width:100%;margin:' + (chromeIntent ? "0 0 14px" : "18px 0 14px") + ';padding:12px 16px;border-radius:999px;background:#334155;border:1px solid #64748b;color:#f8fafc;font-size:15px;font-weight:700;cursor:pointer;">📋 複製本頁網址（貼到瀏覽器開啟）</button>';
                        d.innerHTML = '<div style="max-width:420px;width:100%;box-sizing:border-box;text-align:center;background:#1e293b;border-radius:18px;padding:30px 24px;margin:auto;box-shadow:0 20px 50px rgba(0,0,0,0.45);">'
                            + '<div style="font-size:50px;">🌐</div>'
                            + '<h4 style="font-size:21px;font-weight:800;margin:12px 0 10px;">請改用瀏覽器開啟</h4>'
                            + '<p style="font-size:15px;line-height:1.8;color:#cbd5e1;margin:0;">您目前在 <b style="color:#fbbf24;">' + appLabel + ' 內建瀏覽器</b>中開啟本頁，Google 基於安全政策<b>禁止在此環境登入</b>。</p>'
                            + chromeBtn
                            + copyBtn
                            + '<p style="font-size:15px;line-height:1.8;color:#cbd5e1;margin:0;">請點右上／右下角「<b>⋯</b>」→ 選「<b style="color:#4ade80;">用預設瀏覽器開啟</b>」（或「在瀏覽器中開啟」）。<br><br>💡 也可以把本站「加入主畫面」，之後從桌面圖示開啟最穩定。</p>'
                            + '<button type="button" id="inapp-guide-dismiss" onclick="this.parentNode.parentNode.remove()" style="margin-top:18px;background:transparent;border:1px solid #475569;color:#cbd5e1;border-radius:999px;padding:10px 18px;font-size:14px;cursor:pointer;">先不登入，體驗範例看看</button>'
                            + '</div>';
                        (document.body || document.documentElement).appendChild(d);

                        var copyEl = d.querySelector ? d.querySelector("#inapp-copy-url") : null;
                        if (copyEl && copyEl.addEventListener) {
                            copyEl.addEventListener("click", function () {
                                var done = function () {
                                    copyEl.textContent = "✓ 已複製網址，請貼到 Safari / Chrome 開啟";
                                    copyEl.style.background = "#15803d";
                                    copyEl.style.borderColor = "#4ade80";
                                };
                                if (navigator.clipboard && navigator.clipboard.writeText) {
                                    navigator.clipboard.writeText(cleanUrl).then(done).catch(function () {
                                        try {
                                            var ta = document.createElement("textarea");
                                            ta.value = cleanUrl;
                                            ta.style.cssText = "position:fixed;opacity:0;";
                                            document.body.appendChild(ta);
                                            ta.select();
                                            document.execCommand("copy");
                                            ta.remove();
                                            done();
                                        } catch (e) { /* ignore */ }
                                    });
                                } else {
                                    try {
                                        var ta = document.createElement("textarea");
                                        ta.value = cleanUrl;
                                        ta.style.cssText = "position:fixed;opacity:0;";
                                        document.body.appendChild(ta);
                                        ta.select();
                                        document.execCommand("copy");
                                        ta.remove();
                                        done();
                                    } catch (e) { /* ignore */ }
                                }
                            });
                        }

                        // 先把引導畫出來再自動叫 Chrome：就算跳轉被 App 擋下，畫面也不會停在空白
                        if (allowAutoJump && autoJump) {
                            try { sessionStorage.setItem("iabEscapeTried", "1"); } catch (e) { /* ignore */ }
                            setTimeout(function () { location.href = chromeIntent; }, 300);
                        }
                    }

                    window.__showInAppGuide = function () { mountGuide(false); };

                    // 自動跳轉沒生效（舊版 App、沒裝 Chrome、iPhone）→ 顯示全版引導，避免使用者白撞 Google 封鎖
                    if (document.readyState === "loading") {
                        document.addEventListener("DOMContentLoaded", function () { mountGuide(true); });
                    } else {
                        mountGuide(true);
                    }
                })();
            `,
          }}
        />
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(STRUCTURED_DATA) }} />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link
          href="https://fonts.googleapis.com/css2?family=Noto+Sans+TC:wght@400;500;600;700&family=Noto+Serif+TC:wght@400;500;600;700;900&family=JetBrains+Mono:wght@400;500&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className={cn("dmg-body antialiased")}>
        {children}
        <section aria-labelledby="dmg-faq-title" className="mx-auto max-w-5xl px-4 pb-10 pt-2">
          <div className="rounded-2xl border border-stone-300/80 bg-white/95 p-6 shadow-sm">
            <h2 id="dmg-faq-title" className="text-lg font-extrabold text-stone-900">💬 領域共備與會議紀錄常見問題</h2>
            <div className="mt-3 divide-y divide-stone-200">
              <details open className="py-3"><summary className="cursor-pointer text-base font-bold text-stone-900">領域共備 GO 可以幫老師省下哪些會議紀錄時間？</summary><p className="mt-1.5 text-sm leading-relaxed text-stone-700">老師只要貼上共備筆記、討論重點或觀課照片，就能協助整理專業觀察描述、會議摘要與待辦決議，並一鍵匯出精美排版報告與 Word／PDF 檔。</p></details>
              <details open className="py-3"><summary className="cursor-pointer text-base font-bold text-stone-900">支援哪種格式的會議成果匯出？</summary><p className="mt-1.5 text-sm leading-relaxed text-stone-700">內建報紙頭版／期刊風格排版預覽，支援匯出列印 PDF 與可編輯檔案，方便直接繳交教務處或納入教師專業學習社群成果冊。</p></details>
              <details open className="py-3"><summary className="cursor-pointer text-base font-bold text-stone-900">如果老師習慣直接用自己的 Gemini 帳號整理會議紀錄，有替代方案嗎？</summary><p className="mt-1.5 text-sm leading-relaxed text-stone-700">有的！點一下<a href={GEMINI_SKILL_SHARE_URL} target="_blank" rel="noopener noreferrer" className="mx-1 font-semibold text-rose-900 underline underline-offset-4">Gemini 技能一鍵分享連結</a>即可 10 秒加入成自己的技能（免下載、免上傳、免申請金鑰）；產出報告資料包後，再搭配<a href={GEMINI_SKILL_GUIDE_URL} target="_blank" rel="noopener noreferrer" className="mx-1 underline underline-offset-4">#151 免費排版工具與教學頁</a>即可匯出和本站一模一樣的 Word／PDF。</p></details>
              <details open className="py-3"><summary className="cursor-pointer text-base font-bold text-stone-900">使用 AI 整理會議紀錄時有哪些個資注意事項？</summary><p className="mt-1.5 text-sm leading-relaxed text-stone-700">上傳照片或討論內容前，建議先移除學生全名與敏感個資，正式核章存檔前務必由記錄老師逐項核對決議與負責人員。</p></details>
            </div>
            <p className="mt-4 text-sm font-semibold text-stone-700">延伸資源：<a href={GEMINI_SKILL_SHARE_URL} target="_blank" rel="noopener noreferrer" className="text-rose-900 underline underline-offset-4">🚀 一鍵加入 Gemini 技能</a> · <a href={GEMINI_SKILL_GUIDE_URL} target="_blank" rel="noopener noreferrer" className="underline underline-offset-4">#151 免費排版與教學頁</a> · <a href="https://cagoooo.github.io/Akai/blog/meeting-84-domain-go-pro/" target="_blank" rel="noopener noreferrer" className="underline underline-offset-4">#84 完整教學文章</a> · <a href="https://cagoooo.github.io/Akai/" target="_blank" rel="noopener noreferrer" className="underline underline-offset-4">阿凱老師教育科技創新專區</a></p>
          </div>
        </section>
        <Toaster />
        <ServiceWorkerRegister />
      </body>
    </html>
  );
}
