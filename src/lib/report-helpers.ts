/**
 * 領域共備GO 前端純邏輯輔助工具（純存本機瀏覽器，絕不傳後端）
 *
 * 包含：
 * 1. 常用教學領域快速標籤清單
 * 2. 草稿自動暫存／還原（localStorage: dmg.draft.v1）
 * 3. 常用領域＋社群成員記憶（最多 3 組，localStorage: dmg.memberPresets.v1）
 * 4. Markdown 會議摘要轉乾淨純文字（一鍵複製貼進校網／LINE／公文不留星號）
 * 5. iPhone HEIC/HEIF 檔案偵測與安全檔名處理
 */

export const QUICK_TEACHING_AREAS = [
  '國語',
  '數學',
  '自然',
  '社會',
  '英語',
  '資訊',
  '藝術',
  '健體',
  '綜合',
] as const;

export const DRAFT_STORAGE_KEY = 'dmg.draft.v1';
export const PRESETS_STORAGE_KEY = 'dmg.memberPresets.v1';
export const MAX_MEMBER_PRESETS = 3;

export interface MeetingDraft {
  teachingArea: string;
  meetingType: string;
  meetingTopic: string;
  /** YYYY-MM-DD 格式，空字串代表未選日期 */
  meetingDateIso: string;
  communityMembers: string;
  summary: string;
  savedAt: number;
}

export interface MemberPreset {
  id: string;
  area: string;
  members: string;
  updatedAt: number;
}

/** 判斷草稿是否有實質內容（預設 meetingType 不算使用者已填寫） */
export function hasMeaningfulDraft(draft: Partial<MeetingDraft> | null | undefined): boolean {
  if (!draft) return false;
  return Boolean(
    draft.teachingArea?.trim() ||
      draft.meetingTopic?.trim() ||
      draft.communityMembers?.trim() ||
      draft.summary?.trim() ||
      draft.meetingDateIso?.trim()
  );
}

/** 將 Date 轉為本機 YYYY-MM-DD（避免 UTC 時區差一天） */
export function formatLocalIsoDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** 安全解析 YYYY-MM-DD 回本機 Date；無效回 undefined */
export function parseLocalIsoDate(iso: string | undefined): Date | undefined {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return undefined;
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  if (Number.isNaN(dt.getTime()) || dt.getFullYear() !== y || dt.getMonth() !== m - 1 || dt.getDate() !== d) {
    return undefined;
  }
  return dt;
}

/** 解析草稿 JSON（壞掉或空內容回 null） */
export function parseMeetingDraft(raw: string | null): MeetingDraft | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<MeetingDraft>;
    if (!parsed || typeof parsed !== 'object') return null;
    const draft: MeetingDraft = {
      teachingArea: typeof parsed.teachingArea === 'string' ? parsed.teachingArea : '',
      meetingType: typeof parsed.meetingType === 'string' && parsed.meetingType ? parsed.meetingType : '社群會議紀錄',
      meetingTopic: typeof parsed.meetingTopic === 'string' ? parsed.meetingTopic : '',
      meetingDateIso: typeof parsed.meetingDateIso === 'string' ? parsed.meetingDateIso : '',
      communityMembers: typeof parsed.communityMembers === 'string' ? parsed.communityMembers : '',
      summary: typeof parsed.summary === 'string' ? parsed.summary : '',
      savedAt: typeof parsed.savedAt === 'number' ? parsed.savedAt : Date.now(),
    };
    return hasMeaningfulDraft(draft) ? draft : null;
  } catch {
    return null;
  }
}

/** 更新常用社群成員記憶清單（同領域更新覆蓋、依最新排前、最多保留 3 組） */
export function upsertMemberPreset(
  existing: MemberPreset[],
  area: string,
  members: string,
  now = Date.now()
): MemberPreset[] {
  const cleanMembers = members.trim();
  if (!cleanMembers) return existing;
  const cleanArea = area.trim() || '常用社群';
  const id = `${cleanArea}::${cleanMembers}`;
  const filtered = existing.filter(
    (p) => p.area.trim() !== cleanArea && p.members.trim() !== cleanMembers
  );
  return [{ id, area: cleanArea, members: cleanMembers, updatedAt: now }, ...filtered].slice(
    0,
    MAX_MEMBER_PRESETS
  );
}

/** 解析常用社群成員清單 JSON */
export function parseMemberPresets(raw: string | null): MemberPreset[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is MemberPreset =>
          item &&
          typeof item === 'object' &&
          typeof item.area === 'string' &&
          typeof item.members === 'string' &&
          item.members.trim().length > 0
      )
      .slice(0, MAX_MEMBER_PRESETS);
  } catch {
    return [];
  }
}

/**
 * 將 Markdown 會議摘要轉為乾淨易讀的純文字（適合貼進 LINE 群組、校網公告、電子公文）
 * - 移除 ## / ### 與 **粗體** / *斜體* / `程式碼` 符號
 * - 保留標題段落分隔、編號清單與「• 」項目符號
 * - 可選附上會議基本標頭（領域、日期、主題、成員）
 */
export function markdownToPlainText(
  markdown: string,
  meta?: {
    teachingArea?: string;
    meetingType?: string;
    meetingTopic?: string;
    meetingDateText?: string;
    communityMembers?: string;
  }
): string {
  const cleanInline = (s: string) =>
    s
      .replace(/\*\*([^*]+)\*\*/g, '$1')
      .replace(/__([^_]+)__/g, '$1')
      .replace(/\*([^*]+)\*/g, '$1')
      .replace(/`([^`]+)`/g, '$1')
      .trim();

  const bodyLines: string[] = [];
  for (const rawLine of markdown.replace(/\r\n/g, '\n').split('\n')) {
    const line = rawLine.trim();
    if (!line) {
      if (bodyLines.length > 0 && bodyLines[bodyLines.length - 1] !== '') {
        bodyLines.push('');
      }
      continue;
    }
    if (/^#{1,6}\s+/.test(line)) {
      const heading = cleanInline(line.replace(/^#{1,6}\s+/, ''));
      if (bodyLines.length > 0 && bodyLines[bodyLines.length - 1] !== '') {
        bodyLines.push('');
      }
      bodyLines.push(`【${heading}】`);
      continue;
    }
    if (/^[*+-]\s+/.test(line)) {
      bodyLines.push(`• ${cleanInline(line.replace(/^[*+-]\s+/, ''))}`);
      continue;
    }
    if (/^\d+\.\s+/.test(line)) {
      const match = line.match(/^(\d+\.)\s+(.*)$/);
      if (match) {
        bodyLines.push(`${match[1]} ${cleanInline(match[2])}`);
        continue;
      }
    }
    bodyLines.push(cleanInline(line));
  }

  while (bodyLines.length > 0 && bodyLines[bodyLines.length - 1] === '') {
    bodyLines.pop();
  }

  const headerLines: string[] = [];
  if (meta) {
    const titlePart = [meta.meetingType, meta.meetingTopic].filter(Boolean).join(' — ');
    if (titlePart) headerLines.push(titlePart);
    const metaParts: string[] = [];
    if (meta.teachingArea) metaParts.push(`領域：${meta.teachingArea}`);
    if (meta.meetingDateText) metaParts.push(`日期：${meta.meetingDateText}`);
    if (meta.communityMembers) metaParts.push(`成員：${meta.communityMembers}`);
    if (metaParts.length > 0) headerLines.push(metaParts.join('｜'));
  }

  if (headerLines.length > 0 && bodyLines.length > 0) {
    return `${headerLines.join('\n')}\n\n${bodyLines.join('\n')}`;
  }
  return bodyLines.join('\n');
}

/** 偵測是否為 iPhone HEIC / HEIF 照片 */
export function isHeicFile(file: { name: string; type?: string }): boolean {
  return /\.(heic|heif)$/i.test(file.name) || /image\/(heic|heif)/i.test(file.type || '');
}

/** 清理 Windows / macOS 檔名不允許字元，避免匯出 Word/PDF 檔名異常 */
export function sanitizeFilenamePart(text: string, fallback = '會議紀錄'): string {
  const cleaned = text
    .normalize('NFC')
    .replace(/[<>:"/\\|?*\u0000-\u001f]/g, '＿')
    .replace(/\s+/g, '_')
    .replace(/^[._\s]+|[._\s]+$/g, '')
    .slice(0, 60);
  return cleaned || fallback;
}
