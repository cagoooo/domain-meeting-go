/**
 * 免登入、不消耗 AI 額度的「一鍵範例會議」示範資料。
 * 圖片透過瀏覽器 Canvas 即時生成，無外部連結依賴，離線亦可預覽期刊版並匯出 Word／PDF。
 */

export interface SamplePhotoSpec {
  id: string;
  previewUrl: string;
  dataUrl: string;
  width: number;
  height: number;
  description: string;
}

export interface SampleMeetingPack {
  teachingArea: string;
  meetingType: string;
  meetingTopic: string;
  meetingDate: Date;
  communityMembers: string;
  photos: SamplePhotoSpec[];
  summary: string;
}

function renderIllustrationDataUrl(opts: {
  width: number;
  height: number;
  bgTop: string;
  bgBottom: string;
  accent: string;
  badge: string;
  title: string;
  lines: string[];
}): string {
  const { width, height, bgTop, bgBottom, accent, badge, title, lines } = opts;
  if (typeof document === 'undefined') return '';
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  // 背景漸層
  const grad = ctx.createLinearGradient(0, 0, width, height);
  grad.addColorStop(0, bgTop);
  grad.addColorStop(1, bgBottom);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // 紙感裝飾線框
  ctx.strokeStyle = 'rgba(255,255,255,0.45)';
  ctx.lineWidth = 4;
  ctx.strokeRect(24, 24, width - 48, height - 48);

  // 左上角標籤膠囊
  ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.roundRect(52, 56, 210, 44, 22);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 20px "Noto Sans TC", "Microsoft JhengHei", sans-serif';
  ctx.fillText(badge, 74, 85);

  // 標題
  ctx.fillStyle = '#1f2937';
  ctx.font = 'bold 34px "Noto Serif TC", "Microsoft JhengHei", serif';
  ctx.fillText(title, 52, 160);

  // 分隔線
  ctx.fillStyle = accent;
  ctx.fillRect(52, 182, 96, 5);

  // 說明條列
  ctx.fillStyle = '#374151';
  ctx.font = '24px "Noto Sans TC", "Microsoft JhengHei", sans-serif';
  lines.forEach((line, idx) => {
    ctx.fillText(line, 52, 240 + idx * 48);
  });

  // 頁底註記
  ctx.fillStyle = 'rgba(31,41,55,0.55)';
  ctx.font = '18px "Noto Sans TC", "Microsoft JhengHei", sans-serif';
  ctx.fillText('領域共備GO 示範圖卡（免登入體驗範例）', 52, height - 48);

  return canvas.toDataURL('image/jpeg', 0.9);
}

export function buildSampleMeetingPack(): SampleMeetingPack {
  const photo1Url = renderIllustrationDataUrl({
    width: 960,
    height: 640,
    bgTop: '#fdf6ec',
    bgBottom: '#f2e4cf',
    accent: '#7f1d1d',
    badge: '範例照片 01 · 橫式',
    title: '課文結構與提問單共備討論',
    lines: [
      '• 老師們圍坐討論桌，使用數位教材標註段落核心句',
      '• 比較「提取訊息」與「推論訊息」兩層次提問設計',
      '• 以便利貼整理學生常見迷思與鷹架提示語',
    ],
  });

  const photo2Url = renderIllustrationDataUrl({
    width: 720,
    height: 900,
    bgTop: '#f4f7f2',
    bgBottom: '#dfe9db',
    accent: '#9a6b2f',
    badge: '範例照片 02 · 直式',
    title: '小組實作與評量規準對焦',
    lines: [
      '• 展示高年級閱讀學習單初稿',
      '• 確認分組討論時間配比（15 分鐘）',
      '• 討論平板共編摘要的回饋方式',
      '• 同步測試 Word 直拍照片等比縮放',
    ],
  });

  return {
    teachingArea: '國語文',
    meetingType: '備課會議',
    meetingTopic: '高年級閱讀理解提問策略與學習單共備',
    meetingDate: new Date(),
    communityMembers: '陳老師、林老師、張老師、王老師',
    photos: [
      {
        id: 'sample-photo-1',
        previewUrl: photo1Url,
        dataUrl: photo1Url,
        width: 960,
        height: 640,
        description:
          '與會老師們圍坐於討論桌前，運用投影教材與課本共同標註文章關鍵段落，針對「提取訊息」與「推論訊息」兩層次的提問設計展開深入對話，並以便利貼整理學生可能出現的理解斷點與引導語句。',
      },
      {
        id: 'sample-photo-2',
        previewUrl: photo2Url,
        dataUrl: photo2Url,
        width: 720,
        height: 900,
        description:
          '老師檢視高年級閱讀理解學習單初稿與分組評量規準，逐項確認課堂小組共學的時間配比，並規劃結合平板共編功能讓學生即時分享文本證據，提升課堂討論的聚焦度與參與感。',
      },
    ],
    summary: `## 一、教學目標與共備焦點

本次國語文領域備課會議以「高年級閱讀理解提問策略與學習單共備」為核心，與會老師先從學生平日閱讀測驗的作答情形切入，發現多數學生能順利找到文章中的字面資訊，但在整合跨段線索與推論作者觀點時仍需系統性鷹架支持。因此社群決定以本單元記敘文為示範文本，建立「由淺入深、具文本證據」的課堂提問架構。

## 二、教材編排與教學流程設計

1. **暖身導入與關鍵句標記**：運用投影教材帶領學生快速瀏覽段落結構，請學生先以螢光筆畫出每段核心句，降低長文閱讀的認知負荷。
2. **雙層次提問引導**：由與會老師共同設計「提取訊息」與「推論訊息」對照提問單，將高難度推論題拆解為兩至三個小步階提示語，協助中等程度以下學生順利切入。
3. **小組討論與平板共編**：課堂中安排 15 分鐘分組合作，讓各組於平板上彙整支持觀點的文本句段，教師透過大螢幕即時巡覽各組進度並給予回饋。

## 三、評量規準與後續分工

- **學習單修訂**：由陳老師與林老師於本週五前完成最終版學習單排版與示例句調整。
- **公開觀課準備**：下週二第三節進行班級實作觀課，張老師與王老師協助紀錄各組討論互動與提問鷹架成效，作為議課修正依據。
- **資源共享**：會後將提問單與評量檢核表彙整至領域雲端資料夾，提供同年段班級彈性調整運用。`,
  };
}
