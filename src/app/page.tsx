
'use client';

import type { ChangeEvent, DragEvent, ReactNode } from 'react';
import React, { useState, useRef, useCallback, useEffect, useMemo } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { Form, FormControl, FormField, FormItem, FormMessage } from '@/components/ui/form';
import { Calendar } from '@/components/ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { format } from 'date-fns';
import {
  Calendar as CalendarIcon,
  Loader2,
  UploadCloud,
  X,
  Printer,
  Info,
  Image as ImageIcon,
  FileText,
  Download,
  RefreshCw,
  Sparkles,
  ChevronDown,
  ChevronRight,
  LogIn,
  LogOut,
  ShieldCheck,
  Wand2,
  Pencil,
  Eye,
  RotateCcw,
  Copy,
  Check,
  Trash2,
  Users,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import NextImage from 'next/image';
import { functions, auth, signInWithGoogle, signOutGoogle, migrateLegacySharedAuth } from '@/lib/firebase';
import { httpsCallable } from 'firebase/functions';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { useToast } from '@/hooks/use-toast';
import confetti from 'canvas-confetti';
import {
  startUsageStats,
  trackStat,
  trackStatFail,
  trackScriptError,
  classifyCallableError,
  isStatsEnabled,
  setStatsEnabled,
} from '@/lib/usage-stats';
import { buildSampleMeetingPack } from '@/lib/sample-meeting';
import {
  QUICK_TEACHING_AREAS,
  DRAFT_STORAGE_KEY,
  PRESETS_STORAGE_KEY,
  hasMeaningfulDraft,
  formatLocalIsoDate,
  parseLocalIsoDate,
  parseMeetingDraft,
  upsertMemberPreset,
  parseMemberPresets,
  markdownToPlainText,
  isHeicFile,
  sanitizeFilenamePart,
  type MemberPreset,
} from '@/lib/report-helpers';
import {
  BobaSupportDialog,
  BobaPillButton,
  BobaFooterNote,
  BobaFloatButton,
  type BobaSource,
} from '@/components/BobaSupport';
import {
  GEMINI_SKILL_SHARE_URL,
  GEMINI_SKILL_COMPOSER_URL,
  GEMINI_SKILL_CLICK_TOAST,
  safeSkillUrl,
} from '@/lib/gemini-skill';

// 匯出套件
import {
  Document,
  Packer,
  Paragraph,
  TextRun,
  ImageRun,
  AlignmentType,
  HeadingLevel,
  Table,
  TableRow,
  TableCell,
  WidthType,
  VerticalAlign,
} from 'docx';
import { saveAs } from 'file-saver';

const MAX_PHOTOS = 4;
const DAILY_SUMMARY_LIMIT = 3; // 與後端 functions/src/auth-quota.ts DAILY_LIMITS.summary 一致
const MAX_FILE_SIZE = 20 * 1024 * 1024; // 20MB
const ACCEPTED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

const formSchema = z.object({
  teachingArea: z.string().min(1, '教學領域不能為空'),
  meetingType: z.string().min(1, '請選擇會議類別'),
  meetingTopic: z.string().min(1, '會議主題不能為空'),
  meetingDate: z.date({ error: '請選擇會議日期' }),
  communityMembers: z.string().min(1, '社群成員不能為空'),
});

type Photo = {
  id: string;
  file?: File;
  previewUrl: string;
  description: string;
  isGenerating: boolean;
  dataUrl?: string;
  width?: number;
  height?: number;
  isSample?: boolean;
};

/** 依原圖長寬比等比縮放進 Word 欄位框線，避免手機直拍照片被壓扁變形 */
function fitBox(w: number, h: number, maxW = 280, maxH = 180) {
  if (!w || !h) return { width: maxW, height: maxH };
  const scale = Math.min(maxW / w, maxH / h);
  return { width: Math.round(w * scale), height: Math.round(h * scale) };
}

const fireMassiveConfetti = () => {
  const colors = ['#a855f7', '#ec4899', '#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#06b6d4'];

  confetti({ particleCount: 200, spread: 100, origin: { x: 0.5, y: 0.5 }, colors, startVelocity: 50, scalar: 1.5, ticks: 250 });

  setTimeout(() => {
    confetti({ particleCount: 150, angle: 60, spread: 70, origin: { x: 0, y: 0.65 }, colors, startVelocity: 60, scalar: 1.2 });
    confetti({ particleCount: 150, angle: 120, spread: 70, origin: { x: 1, y: 0.65 }, colors, startVelocity: 60, scalar: 1.2 });
  }, 250);

  setTimeout(() => {
    confetti({ particleCount: 100, angle: 270, spread: 180, origin: { x: 0.5, y: 0 }, colors, startVelocity: 40, scalar: 1.3, gravity: 0.8, ticks: 300 });
  }, 500);

  const end = Date.now() + 3000;
  const flutter = setInterval(() => {
    if (Date.now() > end) { clearInterval(flutter); return; }
    confetti({ particleCount: 30, startVelocity: 30, spread: 360, ticks: 150, origin: { x: Math.random(), y: Math.random() * 0.5 }, colors, scalar: 0.8 + Math.random() * 0.6 });
  }, 200);
};

/* ==========================================================================
   Editorial layout primitives
   ========================================================================== */

const EditorialHeader = () => {
  const [today, setToday] = useState('');
  useEffect(() => {
    const d = new Date();
    setToday(`${d.getFullYear()} · ${String(d.getMonth() + 1).padStart(2, '0')} · ${String(d.getDate()).padStart(2, '0')}`);
  }, []);

  return (
    <header className="dmg-header">
      <div className="dmg-masthead">
        <div className="dmg-masthead__rule" />
        <div className="dmg-masthead__row">
          <div className="dmg-masthead__date">
            <div>VOL. 04</div>
            <div suppressHydrationWarning>{today || ' '}</div>
          </div>
          <div className="dmg-masthead__title">
            <div className="dmg-masthead__cn">領域共備GO</div>
            <div className="dmg-masthead__en">DOMAIN · MEETING · GO</div>
          </div>
          <div className="dmg-masthead__price">
            <div>教師社群</div>
            <div>協力誌</div>
          </div>
        </div>
        <div className="dmg-masthead__rule dmg-masthead__rule--double" />
        <div className="dmg-masthead__tag">
          <span>A NOTEBOOK FOR</span>
          <strong>共備 · 觀課 · 議課 · 講座 · 會議紀錄</strong>
          <span>BUILT WITH GEMINI</span>
        </div>
      </div>
    </header>
  );
};

type StepCardProps = {
  index: number;
  accent: 'ink' | 'accent';
  icon: ReactNode;
  kicker: string;
  title: string;
  status?: ReactNode;
  children: ReactNode;
  id?: string;
};

const StepCard = ({ index, accent, icon, kicker, title, status, children, id }: StepCardProps) => (
  <section id={id} className={`dmg-step dmg-step--${accent}`}>
    <div className="dmg-step__rail" aria-hidden="true">
      <div className="dmg-step__num">{String(index).padStart(2, '0')}</div>
      <div className="dmg-step__line" />
      <div className="dmg-step__icon">{icon}</div>
    </div>
    <div className="dmg-step__body">
      <header className="dmg-step__head">
        <div>
          <div className="dmg-step__kicker">{kicker}</div>
          <h2 className="dmg-step__title">{title}</h2>
        </div>
        {status}
      </header>
      <div>{children}</div>
    </div>
  </section>
);

type FieldLabelProps = { label: string; hint?: string; htmlFor?: string; action?: ReactNode };
const FieldLabel = ({ label, hint, htmlFor, action }: FieldLabelProps) => (
  <label className="dmg-field__label" htmlFor={htmlFor}>
    <span>{label}</span>
    {action ? action : hint && <span className="dmg-field__hint">{hint}</span>}
  </label>
);

/* ==========================================================================
   Editorial Summary (journal layout)
   ========================================================================== */

type Block =
  | { kind: 'h2'; text: string }
  | { kind: 'h3'; text: string }
  | { kind: 'li'; text: string }
  | { kind: 'li-num'; text: string }
  | { kind: 'p'; text: string };

const parseSummary = (markdown: string): Block[] => {
  const out: Block[] = [];
  let buf: string[] = [];
  const flush = () => { if (buf.length) { out.push({ kind: 'p', text: buf.join(' ') }); buf = []; } };
  for (const raw of markdown.split('\n')) {
    const line = raw.trim();
    if (!line) { flush(); continue; }
    if (line.startsWith('## ')) { flush(); out.push({ kind: 'h2', text: line.slice(3) }); }
    else if (line.startsWith('### ')) { flush(); out.push({ kind: 'h3', text: line.slice(4) }); }
    else if (/^\d+\.\s/.test(line)) { flush(); out.push({ kind: 'li-num', text: line.replace(/^\d+\.\s/, '') }); }
    else if (/^[*-]\s/.test(line)) { flush(); out.push({ kind: 'li', text: line.replace(/^[*-]\s/, '') }); }
    else buf.push(line);
  }
  flush();
  return out;
};

const renderInline = (t: string) => {
  const parts = t.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((p, i) =>
    p.startsWith('**') && p.endsWith('**')
      ? <strong key={i}>{p.slice(2, -2)}</strong>
      : <React.Fragment key={i}>{p}</React.Fragment>
  );
};

type SummaryInfo = {
  area: string;
  type: string;
  topic: string;
  date: string;
  members: string;
};

const EditorialSummary = ({ markdown, info }: { markdown: string; info: SummaryInfo }) => {
  const blocks = useMemo(() => parseSummary(markdown), [markdown]);
  const ledeArea = info.area || '本領域';
  const ledeTopic = info.topic || '本次會議主題';

  return (
    <article className="dmg-journal">
      <div className="dmg-journal__masthead">
        <div className="dmg-journal__row">
          <div>{info.date || ''}</div>
          <div className="dmg-journal__brand">領域共備 GO · 期刊版</div>
          <div>AI Synopsis</div>
        </div>
        <h1 className="dmg-journal__h1">{ledeTopic}</h1>
        <div className="dmg-journal__byline">
          <span>領域 / <strong>{ledeArea}</strong></span>
          <span>類別 / <strong>{info.type || '—'}</strong></span>
          <span>協作 / <strong>{info.members || '—'}</strong></span>
        </div>
      </div>
      <div className="dmg-journal__lede">
        <span className="dmg-journal__dropcap">本</span>
        次社群會議以「{ledeTopic}」為核心主題，由 {ledeArea} 領域教師共同備課，討論面向涵蓋課程設計、教學策略與後續評量規劃；以下為由 AI 整理之專業會議紀錄。
      </div>
      <div className="dmg-journal__cols">
        {blocks.map((b, i) => {
          if (b.kind === 'h2') return <h2 key={i} className="dmg-journal__h2">{b.text}</h2>;
          if (b.kind === 'h3') return <h3 key={i} className="dmg-journal__h3">{b.text}</h3>;
          if (b.kind === 'li') return <li key={i} className="dmg-journal__li">{renderInline(b.text)}</li>;
          if (b.kind === 'li-num') return <li key={i} className="dmg-journal__li dmg-journal__li--num">{renderInline(b.text)}</li>;
          return <p key={i} className="dmg-journal__p">{renderInline(b.text)}</p>;
        })}
      </div>
      <div className="dmg-journal__foot">
        <span>— END —</span>
        <span>由 Gemini 2.5 Flash Lite 整理 · 教師複校</span>
      </div>
    </article>
  );
};

/* ==========================================================================
   Main page
   ========================================================================== */

export default function Home() {
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [summary, setSummary] = useState<string>('');
  const [isGeneratingSummary, setIsGeneratingSummary] = useState(false);
  const [summaryGenerationProgress, setSummaryGenerationProgress] = useState<number | null>(null);
  const [descriptionProgress, setDescriptionProgress] = useState<number | null>(null);
  const [isGeneratingAllDescriptions, setIsGeneratingAllDescriptions] = useState(false);
  const [isDatePickerOpen, setIsDatePickerOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const photoRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const generateDescriptionsButtonRef = useRef<HTMLButtonElement>(null);
  const summaryPreviewRef = useRef<HTMLDivElement>(null);
  const summaryProgressRef = useRef<HTMLDivElement>(null);
  const loginPanelRef = useRef<HTMLDivElement>(null);
  const { toast } = useToast();

  // ── Google 登入（AI 功能必須登入；每個帳號每天 3 份會議摘要，台北時間午夜重置）──
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [summaryRemaining, setSummaryRemaining] = useState<number | null>(null);
  const [photoRemaining, setPhotoRemaining] = useState<number | null>(null);
  // 今日次數（摘要或照片）用完 → 顯示「改用 Gemini 技能」提醒卡
  const [dailyQuotaOut, setDailyQuotaOut] = useState(false);
  const [copiedSkillLink, setCopiedSkillLink] = useState(false);
  const skillCardRef = useRef<HTMLElement>(null);
  // 拖曳上傳懸停、範例體驗模式、摘要手動微調、匿名統計開關
  const [isDragging, setIsDragging] = useState(false);
  const [isSampleMode, setIsSampleMode] = useState(false);
  const [isEditingSummary, setIsEditingSummary] = useState(false);
  const [statsEnabled, setStatsEnabledState] = useState(true);
  // 草稿還原提示、本機常用社群成員記憶、一鍵複製狀態、HEIC 轉檔與 Word 匯出狀態
  const [draftRestored, setDraftRestored] = useState(false);
  const [draftReady, setDraftReady] = useState(false);
  const [memberPresets, setMemberPresets] = useState<MemberPreset[]>([]);
  const [copiedSummary, setCopiedSummary] = useState(false);
  const [isConvertingHeic, setIsConvertingHeic] = useState(false);
  const [isExportingWord, setIsExportingWord] = useState(false);
  // 請阿凱老師喝珍奶說明彈窗（一律先開說明窗，絕不自動彈出）
  const [bobaDialogOpen, setBobaDialogOpen] = useState(false);
  const [bobaSource, setBobaSource] = useState<BobaSource>('boba-float');
  // 畫面內已有其他珍奶入口可見時，自動隱藏右下角浮動鈕，確保同屏最多只出現 1 處不煩躁
  const [inlineBobaVisible, setInlineBobaVisible] = useState(false);
  const summaryBobaRef = useRef<HTMLDivElement>(null);
  const footerBobaRef = useRef<HTMLDivElement>(null);

  const openBobaDialog = useCallback((source: BobaSource) => {
    setBobaSource(source);
    setBobaDialogOpen(true);
  }, []);

  const handleOpenGeminiSkill = useCallback(() => {
    trackStat('skillClick');
    toast({
      title: GEMINI_SKILL_CLICK_TOAST.title,
      description: GEMINI_SKILL_CLICK_TOAST.description,
    });
  }, [toast]);

  const handleCopySkillLink = useCallback(async () => {
    trackStat('skillClick');
    let ok = false;
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(GEMINI_SKILL_SHARE_URL);
        ok = true;
      } catch {
        ok = false;
      }
    }
    if (!ok && typeof document !== 'undefined') {
      try {
        const ta = document.createElement('textarea');
        ta.value = GEMINI_SKILL_SHARE_URL;
        ta.setAttribute('readonly', '');
        ta.style.cssText = 'position:fixed;opacity:0;pointer-events:none;';
        document.body.appendChild(ta);
        ta.select();
        ok = document.execCommand('copy');
        ta.remove();
      } catch {
        ok = false;
      }
    }
    if (ok) {
      setCopiedSkillLink(true);
      toast({
        title: '已複製 Gemini 技能分享連結',
        description: '可貼到想使用的 Google 帳號分頁開啟，或直接轉傳給同事老師！',
      });
      setTimeout(() => setCopiedSkillLink(false), 2500);
    } else {
      toast({
        title: '無法自動複製連結',
        description: `請手動複製：${GEMINI_SKILL_SHARE_URL}`,
        variant: 'destructive',
      });
    }
  }, [toast]);

  useEffect(() => {
    if (typeof window === 'undefined' || !('IntersectionObserver' in window)) return;
    const targets = [summaryBobaRef.current, footerBobaRef.current].filter(
      (el): el is HTMLDivElement => Boolean(el)
    );
    if (!targets.length) {
      setInlineBobaVisible(false);
      return;
    }
    const visibleSet = new Set<Element>();
    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) visibleSet.add(entry.target);
          else visibleSet.delete(entry.target);
        }
        setInlineBobaVisible(visibleSet.size > 0);
      },
      { threshold: 0.1 }
    );
    targets.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [summary]);

  useEffect(() => {
    setStatsEnabledState(isStatsEnabled());
    return startUsageStats();
  }, []);

  useEffect(() => {
    let active = true;
    let unsubscribe = () => {};
    void migrateLegacySharedAuth().finally(() => {
      if (!active) return;
      unsubscribe = onAuthStateChanged(auth, (u) => {
        if (u?.isAnonymous) {
          // 匿名身分不能用 AI，清掉殘留
          signOutGoogle().catch(() => { /* ignore */ });
          setUser(null);
        } else {
          setUser(u);
        }
        setSummaryRemaining(null);
        setPhotoRemaining(null);
        setAuthLoading(false);
      });
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  const handleSignIn = useCallback(async () => {
    trackStat('loginClick');
    setIsSigningIn(true);
    try {
      const signedUser = await signInWithGoogle();
      if (signedUser) trackStat('loginOk');
    } catch (e) {
      const code = (e as { code?: string })?.code;
      trackStatFail('loginFail', classifyCallableError(e), false);
      toast({
        title: '登入失敗',
        description: code === 'auth/popup-blocked' ? '瀏覽器擋下了登入視窗，請允許彈出視窗後再按一次。' : '請稍後再試一次。',
        variant: 'destructive',
      });
    } finally {
      setIsSigningIn(false);
    }
  }, [toast]);

  /** 未登入就不送出 AI 請求：提示並捲到登入區 */
  const requireLogin = useCallback((): boolean => {
    if (user && !user.isAnonymous) return true;
    loginPanelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    toast({
      title: '請先用 Google 帳號登入',
      description: authLoading ? '登入狀態確認中，請稍候再按一次。' : 'AI 功能需要登入才能使用，請按上方「用 Google 帳號登入」。',
      variant: 'destructive',
    });
    return false;
  }, [user, authLoading, toast]);

  const reportClientEvent = useCallback((payload: {
    status: 'started' | 'success' | 'failed' | 'warning';
    title: string;
    stage: string;
    message: string;
    progress?: number | string;
    teachingArea?: string;
    meetingTopic?: string;
    meetingDate?: string;
    communityMembers?: string;
  }) => {
    const callable = httpsCallable(functions, 'reportClientEvent');
    callable({
      appName: 'Domain Meeting GO',
      userAgent: typeof navigator === 'undefined' ? '' : navigator.userAgent,
      ...payload,
    }).catch(() => { /* best-effort notification */ });
  }, []);

  const form = useForm<z.infer<typeof formSchema>>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      teachingArea: '',
      meetingType: '社群會議紀錄',
      meetingTopic: '',
      communityMembers: '',
    },
  });

  // ── 載入本機草稿與常用社群成員記憶（純存老師瀏覽器，絕不傳後端）──
  useEffect(() => {
    try {
      const savedPresets = parseMemberPresets(window.localStorage.getItem(PRESETS_STORAGE_KEY));
      setMemberPresets(savedPresets);

      const savedDraft = parseMeetingDraft(window.localStorage.getItem(DRAFT_STORAGE_KEY));
      if (savedDraft) {
        form.reset({
          teachingArea: savedDraft.teachingArea,
          meetingType: savedDraft.meetingType,
          meetingTopic: savedDraft.meetingTopic,
          meetingDate: parseLocalIsoDate(savedDraft.meetingDateIso),
          communityMembers: savedDraft.communityMembers,
        });
        if (savedDraft.summary) setSummary(savedDraft.summary);
        setDraftRestored(true);
      }
    } catch {
      /* 無痕模式或儲存受限時略過 */
    } finally {
      setDraftReady(true);
    }
  }, [form]);

  const watchedArea = form.watch('teachingArea');
  const watchedType = form.watch('meetingType');
  const watchedTopic = form.watch('meetingTopic');
  const watchedDate = form.watch('meetingDate');
  const watchedMembers = form.watch('communityMembers');

  // ── 自動暫存草稿（防抖 400ms；示範模式絕不覆蓋真實草稿）──
  useEffect(() => {
    if (!draftReady || isSampleMode) return;
    const timer = setTimeout(() => {
      try {
        const draft = {
          teachingArea: watchedArea || '',
          meetingType: watchedType || '社群會議紀錄',
          meetingTopic: watchedTopic || '',
          meetingDateIso: watchedDate ? formatLocalIsoDate(watchedDate) : '',
          communityMembers: watchedMembers || '',
          summary: summary || '',
          savedAt: Date.now(),
        };
        if (hasMeaningfulDraft(draft)) {
          window.localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(draft));
        } else {
          window.localStorage.removeItem(DRAFT_STORAGE_KEY);
        }
      } catch {
        /* 空間受限時靜默略過 */
      }
    }, 400);
    return () => clearTimeout(timer);
  }, [draftReady, isSampleMode, watchedArea, watchedType, watchedTopic, watchedDate, watchedMembers, summary]);

  const rememberCurrentPreset = useCallback((area: string, members: string) => {
    if (!members.trim() || members.trim().length < 2) return;
    setMemberPresets((prev) => {
      const next = upsertMemberPreset(prev, area, members);
      try {
        window.localStorage.setItem(PRESETS_STORAGE_KEY, JSON.stringify(next));
      } catch {
        /* ignore */
      }
      return next;
    });
  }, []);

  // 填完社群成員 1.2 秒後自動記進本機常用名單（示範模式不記錄）
  useEffect(() => {
    if (!draftReady || isSampleMode) return;
    if (!watchedMembers || watchedMembers.trim().length < 2) return;
    const timer = setTimeout(() => {
      rememberCurrentPreset(watchedArea || '', watchedMembers);
    }, 1200);
    return () => clearTimeout(timer);
  }, [draftReady, isSampleMode, watchedArea, watchedMembers, rememberCurrentPreset]);

  const handleDeletePreset = useCallback((id: string) => {
    setMemberPresets((prev) => {
      const next = prev.filter((p) => p.id !== id);
      try {
        window.localStorage.setItem(PRESETS_STORAGE_KEY, JSON.stringify(next));
      } catch {
        /* ignore */
      }
      return next;
    });
  }, []);

  const handleClearDraft = useCallback(() => {
    try {
      window.localStorage.removeItem(DRAFT_STORAGE_KEY);
    } catch {
      /* ignore */
    }
    photos.forEach((p) => {
      if (!p.isSample && p.previewUrl.startsWith('blob:')) URL.revokeObjectURL(p.previewUrl);
    });
    form.reset({
      teachingArea: '',
      meetingType: '社群會議紀錄',
      meetingTopic: '',
      communityMembers: '',
    });
    setPhotos([]);
    setSummary('');
    setIsEditingSummary(false);
    setDraftRestored(false);
    setDescriptionProgress(null);
    toast({ title: '已清除本機草稿', description: '可以重新填寫一份全新會議紀錄（常用成員記憶仍保留）。' });
  }, [form, photos, toast]);

  const handleCopySummary = useCallback(async () => {
    if (!summary) return;
    const { teachingArea, meetingType, meetingTopic, meetingDate, communityMembers } = form.getValues();
    const plain = markdownToPlainText(summary, {
      teachingArea,
      meetingType,
      meetingTopic,
      meetingDateText: meetingDate ? format(meetingDate, 'yyyy-MM-dd') : '',
      communityMembers,
    });
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(plain);
      } else {
        const ta = document.createElement('textarea');
        ta.value = plain;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
      setCopiedSummary(true);
      setTimeout(() => setCopiedSummary(false), 2200);
      toast({
        title: '📋 已複製純文字摘要',
        description: '已自動清除 Markdown 星號，可直接貼到 LINE 群組、校網公告或公文。',
      });
    } catch {
      toast({
        title: '複製失敗',
        description: '請點「微調摘要文字」手動全選複製。',
        variant: 'destructive',
      });
    }
  }, [summary, form, toast]);

  useEffect(() => {
    const reportedMessages = new Set<string>();
    const MAX_REPORTS_PER_SESSION = 5;
    let reportCount = 0;

    const reportRuntimeError = (stage: string, message: string) => {
      if (reportedMessages.has(message) || reportCount >= MAX_REPORTS_PER_SESSION) {
        return;
      }
      reportedMessages.add(message);
      reportCount += 1;
      reportClientEvent({
        status: 'failed',
        title: 'Client runtime error',
        stage,
        message,
        progress: 'client-runtime',
      });
    };

    const isInAppWebViewNoise = (filename: string | undefined, message: string) => {
      // App 內建瀏覽器或外掛注入的非 http(s) 腳本（如臉書 iabjs://、chrome-extension://）
      if (filename && !/^https?:\/\//i.test(filename)) return true;
      // 臉書／Threads Android WebView 關閉時或 iOS WebView 離線快取受限的系統雜訊
      if (/Error invoking postMessage:\s*Java object is gone/i.test(message)) return true;
      if (/IndexedDB transaction ['"]?createOrUpgrade['"]? failed/i.test(message)) return true;
      return false;
    };

    const onError = (event: ErrorEvent) => {
      // 跨網域腳本（無 CORS 標頭）會被瀏覽器遮蔽成 "Script error."，無檔名無行號，
      // 通常來自第三方腳本或瀏覽器擴充功能，不是本站程式碼問題，直接忽略避免噪音。
      if ((event.message === 'Script error.' || event.message === 'Script error') && !event.filename) {
        return;
      }
      if (isInAppWebViewNoise(event.filename, event.message || '')) {
        return;
      }
      const stack = event.error instanceof Error ? event.error.stack : undefined;
      const location = event.filename ? ` @ ${event.filename}:${event.lineno}:${event.colno}` : '';
      const detail = `${event.message || 'Unknown window error'}${location}${stack ? `\n${stack.slice(0, 500)}` : ''}`;
      trackScriptError(event.error instanceof Error ? event.error.name : 'Error', event.lineno || 0);
      reportRuntimeError('window-error', detail);
    };

    const onUnhandledRejection = (event: PromiseRejectionEvent) => {
      const reason = event.reason;
      const rawMessage = reason instanceof Error ? reason.message : String(reason || 'Unknown promise rejection');
      if (isInAppWebViewNoise(undefined, rawMessage)) {
        return;
      }
      const message =
        reason instanceof Error
          ? `${reason.message}${reason.stack ? `\n${reason.stack.slice(0, 500)}` : ''}`
          : String(reason || 'Unknown promise rejection');
      trackScriptError(reason instanceof Error ? reason.name : 'Error', 0);
      reportRuntimeError('unhandled-rejection', message);
    };

    window.addEventListener('error', onError);
    window.addEventListener('unhandledrejection', onUnhandledRejection);
    return () => {
      window.removeEventListener('error', onError);
      window.removeEventListener('unhandledrejection', onUnhandledRejection);
    };
  }, [reportClientEvent]);

  const readFileAsDataURL = (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  };

  const readImageDimensions = (dataUrl: string): Promise<{ width: number; height: number }> => {
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => resolve({ width: img.naturalWidth || 280, height: img.naturalHeight || 180 });
      img.onerror = () => resolve({ width: 280, height: 180 });
      img.src = dataUrl;
    });
  };

  // 圖片等比壓縮（長邊 maxSide px JPEG）：用於 AI 分析省 token，也用於 Word 匯出瘦身防超大檔
  const downscaleImage = (
    dataUrl: string,
    maxSide = 1600,
    quality = 0.85
  ): Promise<{ dataUrl: string; width: number; height: number }> => {
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) return resolve({ dataUrl, width: img.width || 280, height: img.height || 180 });
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);
        resolve({ dataUrl: canvas.toDataURL('image/jpeg', quality), width, height });
      };
      img.onerror = () => resolve({ dataUrl, width: 280, height: 180 });
      img.src = dataUrl;
    });
  };

  const downscaleForAi = async (dataUrl: string, maxSide = 1600): Promise<string> => {
    const res = await downscaleImage(dataUrl, maxSide, 0.85);
    return res.dataUrl;
  };

  const addPhotoFiles = useCallback(
    async (fileList: FileList | File[]) => {
      const files = Array.from(fileList);
      if (!files.length) return;

      const remainingSlots = Math.max(0, MAX_PHOTOS - photos.length);
      if (remainingSlots === 0) {
        toast({
          title: `最多上傳 ${MAX_PHOTOS} 張照片`,
          description: '請先移除一張舊照片，再加入新的照片。',
          variant: 'destructive',
        });
        return;
      }

      const candidateFiles: File[] = [];
      let overflowCount = 0;
      let tooLargeCount = 0;
      let unsupportedCount = 0;
      let heicConvertedCount = 0;
      let heicFailedCount = 0;

      for (const file of files) {
        const isHeic = isHeicFile(file);
        if (!isHeic && !ACCEPTED_IMAGE_TYPES.includes(file.type)) {
          unsupportedCount += 1;
          trackStatFail('photoReject', 'file-unsupported', false);
          continue;
        }
        if (file.size > MAX_FILE_SIZE) {
          tooLargeCount += 1;
          trackStatFail('photoReject', 'file-too-large', false);
          continue;
        }
        if (candidateFiles.length >= remainingSlots) {
          overflowCount += 1;
          continue;
        }
        candidateFiles.push(file);
      }

      const hasHeicInBatch = candidateFiles.some((f) => isHeicFile(f));
      let heicConverter: ((args: { blob: Blob; type: 'image/jpeg'; quality?: number }) => Promise<Blob>) | null = null;
      if (hasHeicInBatch) {
        setIsConvertingHeic(true);
        toast({
          title: '📱 偵測到 iPhone HEIC 照片',
          description: '正在瀏覽器本機自動轉成 JPG，請稍候幾秒（照片不經外部伺服器）…',
        });
        try {
          const mod = await import('heic-to/csp');
          heicConverter = mod.heicTo;
        } catch {
          heicConverter = null;
        }
      }

      const newPhotos: Photo[] = [];
      try {
        for (const rawFile of candidateFiles) {
          let fileToUse = rawFile;
          if (isHeicFile(rawFile)) {
            if (!heicConverter) {
              heicFailedCount += 1;
              trackStatFail('photoReject', 'file-unsupported', false);
              continue;
            }
            try {
              const jpegBlob = await heicConverter({
                blob: rawFile,
                type: 'image/jpeg',
                quality: 0.88,
              });
              const jpegName = rawFile.name.replace(/\.(heic|heif)$/i, '.jpg');
              fileToUse = new File([jpegBlob], jpegName, { type: 'image/jpeg' });
              heicConvertedCount += 1;
            } catch {
              heicFailedCount += 1;
              trackStatFail('photoReject', 'file-unsupported', false);
              continue;
            }
          }

          const photoId = `${fileToUse.name}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
          const previewUrl = URL.createObjectURL(fileToUse);
          const dataUrl = await readFileAsDataURL(fileToUse);
          const dims = await readImageDimensions(dataUrl);
          newPhotos.push({
            id: photoId,
            file: fileToUse,
            previewUrl,
            description: '',
            isGenerating: false,
            dataUrl,
            width: dims.width,
            height: dims.height,
          });
        }
      } finally {
        if (hasHeicInBatch) setIsConvertingHeic(false);
      }

      if (heicConvertedCount > 0) {
        toast({
          title: `📱 已自動轉換 ${heicConvertedCount} 張 iPhone HEIC 照片`,
          description: '轉成 JPG 成功，現在可以直接按「產生照片描述」囉！',
        });
      }
      if (heicFailedCount > 0) {
        toast({
          title: `有 ${heicFailedCount} 張 HEIC 照片無法轉檔`,
          description: '檔案可能損毀或格式特殊，建議先在手機相簿轉存 JPG 後再傳。',
          variant: 'destructive',
        });
      }
      if (unsupportedCount > 0) {
        toast({
          title: `有 ${unsupportedCount} 個檔案格式不支援`,
          description: '請上傳 JPG、PNG、WebP 或 iPhone HEIC 照片。',
          variant: 'destructive',
        });
      }
      if (tooLargeCount > 0) {
        toast({
          title: `有 ${tooLargeCount} 張照片超過 20MB 上限`,
          description: '請縮小檔案後再重新上傳。',
          variant: 'destructive',
        });
      }
      if (overflowCount > 0) {
        toast({
          title: `最多上傳 ${MAX_PHOTOS} 張照片`,
          description: `已保留前 ${remainingSlots} 張，略過多出的 ${overflowCount} 張。`,
        });
      }

      if (newPhotos.length > 0) {
        setIsSampleMode(false);
        trackStat('photoAdd', newPhotos.length);
        setPhotos((prev) => [...prev, ...newPhotos].slice(0, MAX_PHOTOS));
        setTimeout(() => {
          generateDescriptionsButtonRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }, 300);
      }
    },
    [photos.length, toast]
  );

  const handleFileChange = useCallback(
    async (event: ChangeEvent<HTMLInputElement>) => {
      if (event.target.files) {
        await addPhotoFiles(event.target.files);
      }
      if (event.target) event.target.value = '';
    },
    [addPhotoFiles]
  );

  const handleUploadDragEnter = useCallback((event: DragEvent<HTMLLabelElement>) => {
    event.preventDefault();
    event.stopPropagation();
    setIsDragging(true);
  }, []);

  const handleUploadDragOver = useCallback((event: DragEvent<HTMLLabelElement>) => {
    event.preventDefault();
    event.stopPropagation();
    if (!isDragging) setIsDragging(true);
  }, [isDragging]);

  const handleUploadDragLeave = useCallback((event: DragEvent<HTMLLabelElement>) => {
    event.preventDefault();
    event.stopPropagation();
    if (event.currentTarget.contains(event.relatedTarget as Node | null)) return;
    setIsDragging(false);
  }, []);

  const handleUploadDrop = useCallback(
    async (event: DragEvent<HTMLLabelElement>) => {
      event.preventDefault();
      event.stopPropagation();
      setIsDragging(false);
      if (event.dataTransfer?.files?.length) {
        await addPhotoFiles(event.dataTransfer.files);
      }
    },
    [addPhotoFiles]
  );

  const handlePhotoRemove = useCallback((id: string) => {
    setPhotos(prev => {
      const photoToRemove = prev.find(p => p.id === id);
      if (photoToRemove && !photoToRemove.isSample && photoToRemove.previewUrl.startsWith('blob:')) {
        URL.revokeObjectURL(photoToRemove.previewUrl);
      }
      return prev.filter(p => p.id !== id);
    });
  }, []);

  const handlePhotoDescriptionChange = useCallback((id: string, value: string) => {
    setPhotos((prev) => prev.map((p) => (p.id === id ? { ...p, description: value } : p)));
  }, []);

  const handleLoadSample = useCallback(() => {
    const sample = buildSampleMeetingPack();
    photos.forEach((p) => {
      if (!p.isSample && p.previewUrl.startsWith('blob:')) URL.revokeObjectURL(p.previewUrl);
    });
    form.reset({
      teachingArea: sample.teachingArea,
      meetingType: sample.meetingType,
      meetingTopic: sample.meetingTopic,
      meetingDate: sample.meetingDate,
      communityMembers: sample.communityMembers,
    });
    setPhotos(
      sample.photos.map((p) => ({
        ...p,
        isGenerating: false,
        isSample: true,
      }))
    );
    setSummary(sample.summary);
    setIsEditingSummary(false);
    setIsSampleMode(true);
    setDescriptionProgress(100);
    trackStat('demo');
    toast({
      title: '✨ 已載入示範會議（免登入體驗）',
      description: '你可以直接微調文字、看期刊預覽，或按下方試匯出 Word／PDF。',
    });
    setTimeout(() => {
      summaryPreviewRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 250);
  }, [form, photos, toast]);

  const handleClearSample = useCallback(() => {
    photos.forEach((p) => {
      if (!p.isSample && p.previewUrl.startsWith('blob:')) URL.revokeObjectURL(p.previewUrl);
    });
    let restored: ReturnType<typeof parseMeetingDraft> = null;
    try {
      restored = parseMeetingDraft(window.localStorage.getItem(DRAFT_STORAGE_KEY));
    } catch {
      restored = null;
    }
    if (restored) {
      form.reset({
        teachingArea: restored.teachingArea,
        meetingType: restored.meetingType,
        meetingTopic: restored.meetingTopic,
        meetingDate: parseLocalIsoDate(restored.meetingDateIso),
        communityMembers: restored.communityMembers,
      });
      setSummary(restored.summary);
      setDraftRestored(true);
    } else {
      form.reset({
        teachingArea: '',
        meetingType: '社群會議紀錄',
        meetingTopic: '',
        communityMembers: '',
      });
      setSummary('');
      setDraftRestored(false);
    }
    setPhotos([]);
    setIsEditingSummary(false);
    setIsSampleMode(false);
    setDescriptionProgress(null);
    toast({
      title: restored ? '已離開範例並還原原本草稿' : '已清空範例內容',
      description: restored ? '你原本填到一半的會議草稿已幫你保留回來囉。' : '現在可以填入你自己的會議資料囉。',
    });
  }, [form, photos, toast]);

  const handleToggleStats = useCallback((checked: boolean) => {
    setStatsEnabled(checked);
    setStatsEnabledState(checked);
    toast({
      title: checked ? '已開啟匿名使用統計' : '已關閉匿名使用統計',
      description: checked
        ? '只會送出匿名次數與錯誤代碼，不含任何個資或會議內容。'
        : '之後本裝置不會再送出任何匿名統計資料。',
    });
  }, [toast]);

  const isNonRetryableError = (error: unknown) => {
    const code = (error as { code?: string })?.code;
    return code === 'functions/unauthenticated' || code === 'functions/invalid-argument' || code === 'functions/resource-exhausted';
  };

  /** 每日次數用完（後端訊息含「今天」）→ 顯示技能提醒卡並捲過去 */
  const noteDailyQuotaOut = (error: unknown) => {
    const code = (error as { code?: string })?.code;
    if (code !== 'functions/resource-exhausted' || !((error as Error)?.message || '').includes('今天')) return false;
    setDailyQuotaOut(true);
    trackStat('quotaOut');
    setTimeout(() => skillCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 400);
    return true;
  };

  const describeCallError = (error: unknown): string => {
    const code = (error as { code?: string })?.code;
    const message = (error as Error)?.message || '';
    if (code === 'functions/unauthenticated') {
      // 後端的中文訊息（沒登入）直接顯示；框架回的英文 Unauthenticated 可能是人機驗證或登入過期
      if (message.includes('登入')) return message;
      return '驗證未完成：請按「再試一次」並完成畫面上的人機驗證；若仍失敗請登出後重新登入';
    }
    if (code === 'functions/invalid-argument') return message || '照片格式不正確';
    if (code === 'functions/resource-exhausted') return message || '使用次數已達上限，請稍後再試';
    return '產出失敗';
  };

  const callWithRetry = async (fnName: string, data: unknown, maxRetries = 2) => {
    let lastError: unknown;
    const callableFn = httpsCallable<unknown, { photoDescription: string; errorCode?: string; photoRemaining?: number }>(functions, fnName);

    for (let i = 0; i <= maxRetries; i++) {
      try {
        const result = await callableFn(data);
        return result;
      } catch (error) {
        lastError = error;
        // 人機驗證沒過、輸入格式錯誤：重試也不會成功，直接交給呼叫端顯示原因
        if (isNonRetryableError(error)) break;
        console.warn(`Function ${fnName} failed (attempt ${i + 1}/${maxRetries + 1}). Retrying...`, error);
        if (i < maxRetries) {
          await new Promise(resolve => setTimeout(resolve, 1500 * (i + 1)));
        }
      }
    }
    throw lastError;
  };

  const validateAndFocusFirstMissing = useCallback((): boolean => {
    const values = form.getValues();
    let target: { id: string; name?: 'teachingArea' | 'meetingType' | 'meetingTopic' | 'meetingDate' | 'communityMembers'; label: string } | null = null;

    if (!values.teachingArea) target = { id: 'field-teachingArea', name: 'teachingArea', label: '教學領域' };
    else if (!values.meetingType) target = { id: 'field-meetingType', name: 'meetingType', label: '會議類別' };
    else if (!values.meetingTopic) target = { id: 'field-meetingTopic', name: 'meetingTopic', label: '會議主題' };
    else if (!values.meetingDate) target = { id: 'field-meetingDate', name: 'meetingDate', label: '會議日期' };
    else if (!values.communityMembers) target = { id: 'field-communityMembers', name: 'communityMembers', label: '社群成員' };
    else if (photos.length === 0) target = { id: 'field-photos', label: '會議照片' };

    if (!target) return true;

    const el = document.getElementById(target.id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      el.classList.add('animate-field-highlight');
      setTimeout(() => el.classList.remove('animate-field-highlight'), 2500);
      if (target.name) {
        form.setError(target.name, { type: 'manual', message: `請輸入${target.label}` });
        setTimeout(() => {
          const focusable = el.querySelector('input, textarea, select, button[role="combobox"], button[type="button"]') as HTMLElement | null;
          focusable?.focus();
        }, 600);
      }
    }

    toast({
      title: `尚未填寫：${target.label}`,
      description: '已自動捲動到該欄位，請補齊後再試。',
      variant: 'destructive',
    });
    return false;
  }, [form, photos, toast]);

  const handleGenerateDescriptions = useCallback(async () => {
    if (!requireLogin()) return;
    if (!validateAndFocusFirstMissing()) return;
    const { teachingArea, meetingTopic, meetingDate, communityMembers } = form.getValues();
    const meetingDateText = format(meetingDate, 'yyyy-MM-dd');

    setIsGeneratingAllDescriptions(true);
    setDescriptionProgress(0);

    if (photos.length > 0) {
      setTimeout(() => {
        const firstPhotoId = photos[0].id;
        const element = photoRefs.current[firstPhotoId];
        if (element) {
          element.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
      }, 100);
    }

    let index = 0;
    for (const photo of photos) {
      index++;
      setPhotos(prev => prev.map(p => p.id === photo.id ? { ...p, isGenerating: true } : p));
      photoRefs.current[photo.id]?.scrollIntoView({ behavior: 'smooth', block: 'center' });

      try {
        const response = await callWithRetry('generatePhotoDescriptions', {
          teachingArea,
          meetingTopic,
          communityMembers,
          meetingDate: meetingDateText,
          photoDataUri: await downscaleForAi(photo.dataUrl!),
        });
        const result = response.data;
        if (typeof result.photoRemaining === 'number') setPhotoRemaining(result.photoRemaining);

        const isError = !!result.errorCode || result.photoDescription.includes('忙碌') || result.photoDescription.includes('錯誤') || result.photoDescription.includes('機制') || result.photoDescription.includes('無法描述');

        setPhotos(prev => prev.map(p => p.id === photo.id ? { ...p, description: result.photoDescription, isGenerating: false } : p));

        if (!isError) {
          trackStat('photoOk');
          const element = photoRefs.current[photo.id];
          if (element) {
            const rect = element.getBoundingClientRect();
            confetti({
              particleCount: 100,
              spread: 70,
              origin: {
                x: (rect.left + rect.width / 2) / window.innerWidth,
                y: (rect.top + rect.height / 2) / window.innerHeight,
              },
            });
          }
        }

        if (isError) {
          trackStatFail('photoFail', classifyCallableError({ message: result.photoDescription }, result.errorCode));
          toast({ title: '處理異常', description: `照片 ${index}：${result.photoDescription}`, variant: 'destructive' });
        }
        if (result.errorCode === 'billing-depleted') {
          setDescriptionProgress(Math.round(((index - 1) / photos.length) * 100));
          setIsGeneratingAllDescriptions(false);
          return;
        }
      } catch (error) {
        const message = describeCallError(error);
        noteDailyQuotaOut(error);
        trackStatFail('photoFail', classifyCallableError(error));
        setPhotos(prev => prev.map(p => p.id === photo.id ? { ...p, description: message, isGenerating: false } : p));
        if (isNonRetryableError(error)) {
          toast({ title: '處理異常', description: `照片 ${index}：${message}`, variant: 'destructive' });
        }
        // 人機驗證沒過或達到上限，後面的照片也一定會失敗，先停下來讓使用者稍後重試
        const code = (error as { code?: string })?.code;
        if (code === 'functions/unauthenticated' || code === 'functions/resource-exhausted') {
          setDescriptionProgress(Math.round(((index - 1) / photos.length) * 100));
          setIsGeneratingAllDescriptions(false);
          return;
        }
      }

      setDescriptionProgress(Math.round((index / photos.length) * 100));

      if (index < photos.length) {
        await new Promise(resolve => setTimeout(resolve, 2000));
      }
    }

    setIsGeneratingAllDescriptions(false);
    toast({ title: '照片描述處理完畢', description: '所有圖片已處理完成。' });
  }, [form, photos, requireLogin, toast, validateAndFocusFirstMissing]);

  const handleGenerateSingleDescription = useCallback(async (photoId: string) => {
    const photo = photos.find(p => p.id === photoId);
    if (!photo || photo.isGenerating) return;
    if (!requireLogin()) return;

    if (!validateAndFocusFirstMissing()) return;
    const { teachingArea, meetingTopic, meetingDate, communityMembers } = form.getValues();
    const meetingDateText = format(meetingDate, 'yyyy-MM-dd');

    setPhotos(prev => prev.map(p => p.id === photoId ? { ...p, isGenerating: true } : p));

    try {
      const response = await callWithRetry('generatePhotoDescriptions', {
        teachingArea,
        meetingTopic,
        communityMembers,
        meetingDate: meetingDateText,
        photoDataUri: await downscaleForAi(photo.dataUrl!),
      });
      const result = response.data;
      if (typeof result.photoRemaining === 'number') setPhotoRemaining(result.photoRemaining);

      const isError = !!result.errorCode || result.photoDescription.includes('忙碌') || result.photoDescription.includes('錯誤') || result.photoDescription.includes('機制') || result.photoDescription.includes('無法描述');

      setPhotos(prev => prev.map(p => p.id === photoId ? { ...p, description: result.photoDescription, isGenerating: false } : p));

      if (!isError) {
        trackStat('photoOk');
        const element = photoRefs.current[photoId];
        if (element) {
          const rect = element.getBoundingClientRect();
          confetti({
            particleCount: 100,
            spread: 70,
            origin: {
              x: (rect.left + rect.width / 2) / window.innerWidth,
              y: (rect.top + rect.height / 2) / window.innerHeight,
            },
          });
        }
      } else {
        trackStatFail('photoFail', classifyCallableError({ message: result.photoDescription }, result.errorCode));
        toast({ title: '處理異常', description: result.photoDescription, variant: 'destructive' });
      }
    } catch (error) {
      const message = describeCallError(error);
      noteDailyQuotaOut(error);
      trackStatFail('photoFail', classifyCallableError(error));
      setPhotos(prev => prev.map(p => p.id === photoId ? { ...p, description: message, isGenerating: false } : p));
      toast({ title: '系統錯誤', description: message === '產出失敗' ? '呼叫分析函式時發生錯誤。' : message, variant: 'destructive' });
    }
  }, [form, photos, requireLogin, toast, validateAndFocusFirstMissing]);

  const handleGenerateSummary = useCallback(async () => {
    if (!requireLogin()) return;
    if (!validateAndFocusFirstMissing()) return;
    const { teachingArea, meetingType, meetingTopic, meetingDate, communityMembers } = form.getValues();
    const meetingDateText = format(meetingDate, 'yyyy-MM-dd');
    const photoDescriptions = photos.map(p => p.description).filter(d => d && !d.includes('失敗') && !d.includes('忙碌') && !d.includes('無法描述') && !d.includes('AI 服務無法使用'));

    setIsGeneratingSummary(true);
    setSummaryGenerationProgress(0);

    setTimeout(() => {
      summaryProgressRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 100);

    try {
      const generateSummaryFn = httpsCallable<unknown, { summary: string; remaining?: number }>(functions, 'generateMeetingSummary');
      const response = await generateSummaryFn({
        meetingType,
        teachingArea,
        meetingTopic,
        meetingDate: format(meetingDate, 'yyyy-MM-dd'),
        communityMembers,
        photoDescriptions,
      });
      setSummary(response.data.summary);
      setIsEditingSummary(false);
      setIsSampleMode(false);
      trackStat('summaryOk');
      if (typeof response.data.remaining === 'number') setSummaryRemaining(response.data.remaining);
      setSummaryGenerationProgress(100);
      // 成功通知由後端 generateMeetingSummary 發送（含照片數、字數、耗時），前端不重複發

      fireMassiveConfetti();

      setTimeout(() => {
        summaryPreviewRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        setIsGeneratingSummary(false);
        setSummaryGenerationProgress(null);
      }, 600);
    } catch (error) {
      setIsGeneratingSummary(false);
      setSummaryGenerationProgress(null);
      trackStatFail('summaryFail', classifyCallableError(error));
      const errCode = (error as { code?: string })?.code;
      // 僅針對未預期系統錯誤（如逾時、前端異常）即時通報；
      // internal 後端已報，額度上限／未登入／格式不符／網路斷線屬非系統錯誤，進每日摘要即可不洗版
      const skipImmediateAlert =
        errCode === 'functions/internal' ||
        errCode === 'functions/resource-exhausted' ||
        errCode === 'functions/invalid-argument' ||
        errCode === 'functions/unauthenticated' ||
        errCode === 'functions/unavailable';
      if (!skipImmediateAlert) reportClientEvent({
        status: 'failed',
        title: 'Summary generation failed',
        stage: 'summary-generation',
        message: error instanceof Error ? error.message : String(error),
        progress: summaryGenerationProgress ?? 'summary-running',
        teachingArea,
        meetingTopic,
        meetingDate: meetingDateText,
        communityMembers,
      });
      const errRemaining = (error as { details?: { remaining?: number } })?.details?.remaining;
      if (typeof errRemaining === 'number') setSummaryRemaining(errRemaining);
      else if (errCode === 'functions/resource-exhausted' && ((error as Error)?.message || '').includes('今天')) setSummaryRemaining(0);
      const quotaOut = noteDailyQuotaOut(error);
      const reason = describeCallError(error);
      toast({ title: '產生摘要失敗', description: (reason === '產出失敗' ? '請稍後再試。' : reason) + (quotaOut ? ' 可點下方「一鍵加入 Gemini 技能」，免下載免上傳直接用自己的 Gemini 額度繼續產生。' : ''), variant: 'destructive' });
    }
  }, [form, photos, reportClientEvent, requireLogin, summaryGenerationProgress, toast, validateAndFocusFirstMissing]);

  useEffect(() => {
    if (isGeneratingSummary && summaryGenerationProgress !== null && summaryGenerationProgress < 90) {
      const timer = setInterval(() => {
        setSummaryGenerationProgress(prev => (prev !== null && prev < 90 ? prev + 5 : prev));
      }, 500);
      return () => clearInterval(timer);
    }
  }, [isGeneratingSummary, summaryGenerationProgress]);

  const exportToWord = useCallback(async () => {
    if (!summary || isExportingWord) return;
    setIsExportingWord(true);
    try {
    const { teachingArea, meetingType, meetingTopic, meetingDate, communityMembers } = form.getValues();
    if (!isSampleMode) rememberCurrentPreset(teachingArea, communityMembers);

    const dynamicTitle = meetingType === '其他' ? '教師會議研究報告' : `${meetingType}成果報告`;
    const displayTopic = meetingType === '其他' ? meetingTopic : `${meetingType} - ${meetingTopic}`;
    const memberList = communityMembers.split(/[，,、\s]+/).filter(m => m.trim() !== '');
    const DOCX_FONT = {
      ascii: 'Calibri',
      eastAsia: '微軟正黑體',
      hAnsi: '微軟正黑體',
      cs: '微軟正黑體',
    };

    const dataUrlToUint8Array = (dataUrl: string) => {
      const base64 = dataUrl.split(',')[1];
      const binaryString = window.atob(base64);
      const len = binaryString.length;
      const bytes = new Uint8Array(len);
      for (let i = 0; i < len; i++) bytes[i] = binaryString.charCodeAt(i);
      return bytes;
    };

    // 匯出前將照片等比縮圖為 1600px 高品質 JPEG，大幅瘦身避免校務系統擋超大附件
    const compressedPhotos = await Promise.all(
      photos.map(async (photo) => {
        if (!photo.dataUrl) return { photo, jpegDataUrl: '', width: 280, height: 180 };
        const res = await downscaleImage(photo.dataUrl, 1600, 0.86);
        return { photo, jpegDataUrl: res.dataUrl, width: res.width, height: res.height };
      })
    );

    const parseMarkdownToDocx = (text: string) => {
      const lines = text.split('\n');
      const elements: Paragraph[] = [];
      lines.forEach(line => {
        const trimmed = line.trim();
        if (!trimmed) { elements.push(new Paragraph({ children: [new TextRun({ text: '', font: DOCX_FONT })] })); return; }
        if (trimmed.startsWith('### ')) {
          elements.push(new Paragraph({ children: [new TextRun({ text: trimmed.replace('### ', ''), bold: true, size: 26, color: '2c3e50', font: DOCX_FONT })], heading: HeadingLevel.HEADING_3, spacing: { before: 280, after: 140 } }));
          return;
        }
        if (trimmed.startsWith('## ')) {
          elements.push(new Paragraph({ children: [new TextRun({ text: trimmed.replace('## ', ''), bold: true, size: 30, color: '1a252f', font: DOCX_FONT })], heading: HeadingLevel.HEADING_2, spacing: { before: 360, after: 180 } }));
          return;
        }
        const isOrderedList = /^\d+\.\s/.test(trimmed);
        const isUnorderedList = /^[*+-]\s/.test(trimmed);
        if (isOrderedList || isUnorderedList) {
          const content = trimmed.replace(/^(\d+\.|[*+-])\s/, '');
          const prefix = isOrderedList ? `${trimmed.match(/^\d+\./)![0]} ` : '';
          const parts = content.split(/(\*\*.*?\*\*)/);
          const children = [
            ...(prefix ? [new TextRun({ text: prefix, font: DOCX_FONT })] : []),
            ...parts.map(part => part.startsWith('**') && part.endsWith('**') ? new TextRun({ text: part.slice(2, -2), bold: true, font: DOCX_FONT }) : new TextRun({ text: part, font: DOCX_FONT })),
          ];
          elements.push(new Paragraph({ children, bullet: isUnorderedList ? { level: 0 } : undefined, indent: { left: 720 }, spacing: { before: 80, after: 80, line: 320 } }));
          return;
        }
        const parts = trimmed.split(/(\*\*.*?\*\*)/);
        const children = parts.map(part => part.startsWith('**') && part.endsWith('**') ? new TextRun({ text: part.slice(2, -2), bold: true, font: DOCX_FONT }) : new TextRun({ text: part, font: DOCX_FONT }));
        elements.push(new Paragraph({ children, spacing: { before: 120, after: 120, line: 320 } }));
      });
      return elements;
    };

    const makePhotoCell = (item: (typeof compressedPhotos)[number] | undefined) => {
      if (item?.jpegDataUrl) {
        return new TableCell({
          width: { size: 50, type: WidthType.PERCENTAGE },
          verticalAlign: VerticalAlign.CENTER,
          margins: { top: 100, bottom: 100, left: 100, right: 100 },
          children: [new Paragraph({
            children: [new ImageRun({
              type: 'jpg',
              data: dataUrlToUint8Array(item.jpegDataUrl),
              transformation: fitBox(item.width, item.height, 280, 180),
            })],
            alignment: AlignmentType.CENTER,
          })],
        });
      }
      return new TableCell({
        width: { size: 50, type: WidthType.PERCENTAGE },
        children: [new Paragraph({ children: [new TextRun({ text: '', font: DOCX_FONT })] })],
      });
    };

    const makeDescCell = (item: (typeof compressedPhotos)[number] | undefined) => new TableCell({
      width: { size: 50, type: WidthType.PERCENTAGE },
      shading: { fill: 'f8f9fa' },
      margins: { top: 120, bottom: 120, left: 140, right: 140 },
      children: [new Paragraph({
        children: [
          new TextRun({ text: '說明：', bold: true, color: '495057', font: DOCX_FONT }),
          new TextRun({ text: item?.photo.description || '', font: DOCX_FONT }),
        ],
        spacing: { before: 60, after: 60, line: 300 },
      })],
    });

    const photoTableRows: TableRow[] = [];
    for (let i = 0; i < compressedPhotos.length; i += 2) {
      const photoA = compressedPhotos[i];
      const photoB = compressedPhotos[i + 1];
      photoTableRows.push(new TableRow({
        children: [makePhotoCell(photoA), makePhotoCell(photoB)],
      }));
      photoTableRows.push(new TableRow({
        children: [makeDescCell(photoA), makeDescCell(photoB)],
      }));
    }

    const doc = new Document({
      styles: {
        default: {
          document: {
            run: { font: DOCX_FONT, size: 22 },
            paragraph: { spacing: { line: 320 } },
          },
          title: {
            run: { font: DOCX_FONT, bold: true, size: 36, color: '1a252f' },
          },
          heading2: {
            run: { font: DOCX_FONT, bold: true, size: 30, color: '1a252f' },
          },
          heading3: {
            run: { font: DOCX_FONT, bold: true, size: 26, color: '2c3e50' },
          },
        },
      },
      sections: [{
        properties: { page: { margin: { top: 1440, bottom: 1440, left: 1440, right: 1440 } } },
        children: [
          new Paragraph({
            children: [new TextRun({ text: `領域共備GO - ${dynamicTitle}`, bold: true, size: 36, color: '1a252f', font: DOCX_FONT })],
            heading: HeadingLevel.TITLE,
            alignment: AlignmentType.CENTER,
            spacing: { after: 480 },
          }),
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            margins: { top: 100, bottom: 100, left: 100, right: 100 },
            rows: [
              new TableRow({ children: [
                new TableCell({ width: { size: 25, type: WidthType.PERCENTAGE }, shading: { fill: 'f8f9fa' }, children: [new Paragraph({ children: [new TextRun({ text: '教學領域', bold: true, color: '495057', font: DOCX_FONT })], alignment: AlignmentType.CENTER })] }),
                new TableCell({ width: { size: 75, type: WidthType.PERCENTAGE }, children: [new Paragraph({ children: [new TextRun({ text: teachingArea || '未填寫', font: DOCX_FONT })], alignment: AlignmentType.LEFT })] }),
              ] }),
              new TableRow({ children: [
                new TableCell({ shading: { fill: 'f8f9fa' }, children: [new Paragraph({ children: [new TextRun({ text: '會議主題', bold: true, color: '495057', font: DOCX_FONT })], alignment: AlignmentType.CENTER })] }),
                new TableCell({ children: [new Paragraph({ children: [new TextRun({ text: displayTopic || '未填寫', font: DOCX_FONT })], alignment: AlignmentType.LEFT })] }),
              ] }),
              new TableRow({ children: [
                new TableCell({ shading: { fill: 'f8f9fa' }, children: [new Paragraph({ children: [new TextRun({ text: '會議日期', bold: true, color: '495057', font: DOCX_FONT })], alignment: AlignmentType.CENTER })] }),
                new TableCell({ children: [new Paragraph({ children: [new TextRun({ text: meetingDate ? format(meetingDate, 'yyyy年MM月dd日') : '未填寫', font: DOCX_FONT })], alignment: AlignmentType.LEFT })] }),
              ] }),
              new TableRow({ children: [
                new TableCell({ shading: { fill: 'f8f9fa' }, children: [new Paragraph({ children: [new TextRun({ text: '社群成員', bold: true, color: '495057', font: DOCX_FONT })], alignment: AlignmentType.CENTER })] }),
                new TableCell({ children: [new Paragraph({ children: [new TextRun({ text: communityMembers || '未填寫', font: DOCX_FONT })], alignment: AlignmentType.LEFT })] }),
              ] }),
            ],
          }),
          new Paragraph({ children: [new TextRun({ text: '與會人員簽到表', bold: true, size: 30, color: '1a252f', font: DOCX_FONT })], heading: HeadingLevel.HEADING_2, spacing: { before: 560, after: 280 } }),
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            rows: [
              new TableRow({ children: [
                new TableCell({ width: { size: 30, type: WidthType.PERCENTAGE }, shading: { fill: 'e9ecef' }, children: [new Paragraph({ children: [new TextRun({ text: '姓名', bold: true, size: 26, font: DOCX_FONT })], alignment: AlignmentType.CENTER })] }),
                new TableCell({ width: { size: 35, type: WidthType.PERCENTAGE }, shading: { fill: 'e9ecef' }, children: [new Paragraph({ children: [new TextRun({ text: '簽到', bold: true, size: 26, font: DOCX_FONT })], alignment: AlignmentType.CENTER })] }),
                new TableCell({ width: { size: 35, type: WidthType.PERCENTAGE }, shading: { fill: 'e9ecef' }, children: [new Paragraph({ children: [new TextRun({ text: '簽退', bold: true, size: 26, font: DOCX_FONT })], alignment: AlignmentType.CENTER })] }),
              ] }),
              ...memberList.map(member => new TableRow({ children: [
                new TableCell({
                  verticalAlign: VerticalAlign.CENTER,
                  children: [new Paragraph({ children: [new TextRun({ text: member, size: 30, bold: true, font: DOCX_FONT })], alignment: AlignmentType.CENTER, spacing: { before: 200, after: 200 } })],
                }),
                new TableCell({ children: [new Paragraph({ spacing: { before: 600, after: 600 } })] }),
                new TableCell({ children: [new Paragraph({ spacing: { before: 600, after: 600 } })] }),
              ] })),
            ],
          }),
          new Paragraph({ children: [new TextRun({ text: '照片紀錄', bold: true, size: 30, color: '1a252f', font: DOCX_FONT })], heading: HeadingLevel.HEADING_2, spacing: { before: 400, after: 200 } }),
          ...(photoTableRows.length > 0 ? [new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            rows: photoTableRows,
          })] : []),
          new Paragraph({ children: [new TextRun({ text: '會議總結', bold: true, size: 30, color: '1a252f', font: DOCX_FONT })], heading: HeadingLevel.HEADING_2, spacing: { before: 400, after: 200 } }),
          ...parseMarkdownToDocx(summary),
        ],
      }],
    });

    const blob = await Packer.toBlob(doc);
    const safeTopic = sanitizeFilenamePart(displayTopic, '會議紀錄');
    const datePart = meetingDate ? format(meetingDate, 'yyyyMMdd') : format(new Date(), 'yyyyMMdd');
    saveAs(blob, `會議報告_${safeTopic}_${datePart}.docx`);
    trackStat('exportWord');
    const sizeLabel = blob.size >= 1024 * 1024
      ? `${(blob.size / (1024 * 1024)).toFixed(1)} MB`
      : `${Math.max(1, Math.round(blob.size / 1024))} KB`;
    toast({
      title: '匯出成功',
      description: `已下載瘦身版 Word 報告（${sizeLabel}・微軟正黑體排版）。`,
    });
    } finally {
      setIsExportingWord(false);
    }
  }, [summary, isExportingWord, photos, form, isSampleMode, rememberCurrentPreset, toast]);

  const exportToPDF = useCallback(() => {
    if (!summary) return;
    trackStat('exportPdf');
    toast({
      title: '🖨️ 即將開啟列印對話框',
      description: '請在對話框中選擇「另存為 PDF」並按下儲存即可下載報告。',
    });

    const { teachingArea, meetingTopic, meetingDate } = form.getValues();

    // 瀏覽器「另存為 PDF」以頁面標題作為預設檔名。
    const pdfTitle = [
      meetingDate ? format(meetingDate, 'yyyy-MM-dd') : '未填日期',
      teachingArea || '未填領域',
      meetingTopic || '會議紀錄',
    ].map(part => part.replace(/[<>:"/\\|?*\u0000-\u001f]/g, '＿').trim().replace(/[. ]+$/g, '')).join('_');
    setTimeout(() => {
      const originalTitle = document.title;
      const restoreTitle = () => {
        document.title = originalTitle;
        window.removeEventListener('afterprint', restoreTitle);
      };
      window.addEventListener('afterprint', restoreTitle, { once: true });
      document.title = pdfTitle;
      try {
        window.print();
      } catch (error) {
        restoreTitle();
        throw error;
      }
    }, 400);
  }, [summary, form, toast]);

  const allDescribed = photos.length > 0 && photos.every(p => !!p.description && !p.isGenerating);
  const canSummarize = allDescribed;
  const doneCount = photos.filter(p => !!p.description && !p.isGenerating).length;

  return (
    <TooltipProvider>
      <div className="dmg-shell" id="report-content">
        <EditorialHeader />

        <Form {...form}>
          <main className="dmg-main">
            {/* 頂部雙欄工具列（電腦寬螢幕並排呈現：左 Google 登入額度、右免登入快速體驗） */}
            <div className="dmg-top-strip">
              {/* Google 登入：AI 功能必須登入，每個帳號每天 3 份會議摘要 */}
              <section ref={loginPanelRef} className={cn('dmg-login', user && 'is-in')} aria-live="polite">
                <div className="dmg-login__icon"><ShieldCheck size={24} /></div>
                <div className="dmg-login__body">
                  {authLoading ? (
                    <>
                      <div className="dmg-login__title">確認登入狀態中…</div>
                      <div className="dmg-login__sub">請稍候</div>
                    </>
                  ) : user ? (
                    <>
                      <div className="dmg-login__title">已登入：{user.displayName || user.email}</div>
                      <div className="dmg-login__sub">
                        {summaryRemaining === null
                          ? `每個帳號每天可免費使用阿凱老師共用額度產生 ${DAILY_SUMMARY_LIMIT} 份會議摘要（台北時間午夜重新計算）`
                          : `今日剩餘 ${summaryRemaining} / ${DAILY_SUMMARY_LIMIT} 份免費共用 AI 會議摘要（台北時間午夜重新計算）`}
                        {photoRemaining !== null && photoRemaining <= 8 && `・照片描述今日還可 ${photoRemaining} 張`}
                        {'・'}<a className="dmg-login__link" href={safeSkillUrl(GEMINI_SKILL_SHARE_URL)} target="_blank" rel="noopener noreferrer" onClick={handleOpenGeminiSkill}>次數不夠用？一鍵加入 Gemini 技能</a>
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="dmg-login__title">請先用 Google 帳號登入，才能使用 AI 功能</div>
                      <div className="dmg-login__sub">
                        登入後每個帳號每天可免費使用阿凱老師自費共用額度產生 {DAILY_SUMMARY_LIMIT} 份會議摘要（台北時間午夜重新計算）。照片與會議內容不會因登入而另外保存。
                        {' '}習慣用自己的 Gemini？<a className="dmg-login__link" href={safeSkillUrl(GEMINI_SKILL_SHARE_URL)} target="_blank" rel="noopener noreferrer" onClick={handleOpenGeminiSkill}>點此一鍵加入技能</a>
                      </div>
                    </>
                  )}
                </div>
                <div className="dmg-login__action">
                  {user ? (
                    <button type="button" className="dmg-btn dmg-btn--ghost" onClick={() => signOutGoogle()}>
                      <LogOut size={17} /> <span>登出</span>
                    </button>
                  ) : (
                    <button type="button" className="dmg-btn dmg-btn--ink" onClick={handleSignIn} disabled={authLoading || isSigningIn}>
                      {isSigningIn ? <Loader2 size={17} className="animate-spin" /> : <LogIn size={17} />}
                      <span>{isSigningIn ? '登入中…' : '用 Google 帳號登入'}</span>
                    </button>
                  )}
                </div>
              </section>

              {/* 免登入快速試玩範例條：手邊沒有照片也能 3 秒看期刊版型並試匯出 Word／PDF */}
              <section className={cn('dmg-demo-bar no-print', isSampleMode && 'is-active')}>
                <div className="dmg-demo-bar__text">
                  {isSampleMode ? (
                    <>
                      <strong>✨ 目前為示範會議模式</strong>
                      <span>可以直接微調照片描述或會議摘要，並試試匯出 Word／PDF 效果（不耗用每日額度）</span>
                    </>
                  ) : (
                    <>
                      <strong>手邊還沒有會議照片？</strong>
                      <span>免登入、不扣額度，一鍵載入範例看看期刊版摘要與 Word／PDF 匯出成品</span>
                    </>
                  )}
                </div>
                <div className="dmg-demo-bar__actions">
                  {isSampleMode ? (
                    <button type="button" className="dmg-btn dmg-btn--ghost" onClick={handleClearSample}>
                      <RotateCcw size={16} /> <span>清空範例，改填自己的會議</span>
                    </button>
                  ) : (
                    <button type="button" className="dmg-btn dmg-btn--ghost" onClick={handleLoadSample}>
                      <Sparkles size={16} /> <span>一鍵體驗範例會議</span>
                    </button>
                  )}
                </div>
              </section>
            </div>

            {/* 本機自動暫存草稿還原提示條（僅存老師瀏覽器，不傳後端） */}
            {draftRestored && !isSampleMode && (
              <section className="dmg-draft-bar no-print" aria-live="polite">
                <div className="dmg-draft-bar__text">
                  <strong>📝 已自動還原上次編輯中的草稿</strong>
                  <span>文字與摘要只暫存在本機瀏覽器（不傳伺服器）；若需匯出含照片報告，重新選取照片即可</span>
                </div>
                <div className="dmg-draft-bar__actions">
                  <button type="button" className="dmg-btn dmg-btn--ghost dmg-btn--sm" onClick={handleClearDraft}>
                    <Trash2 size={15} /> <span>清除草稿</span>
                  </button>
                </div>
              </section>
            )}

            {/* 今日次數用完：一鍵加入 Gemini 技能（免下載免上傳，匯出格式和本站一模一樣） */}
            {user && (dailyQuotaOut || summaryRemaining === 0) && (
              <section ref={skillCardRef} className="dmg-skill-card" aria-live="polite">
                <div className="dmg-skill-card__icon"><Wand2 size={22} /></div>
                <div className="dmg-skill-card__body">
                  <div className="dmg-skill-card__title">今天的次數用完了？一鍵加入「領域共備GO Gemini 技能」</div>
                  <div className="dmg-skill-card__sub">
                    點一下分享連結 10 秒加入你自己的 Gemini（<strong>免下載、免上傳、免申請金鑰</strong>，不受每天 {DAILY_SUMMARY_LIMIT} 份限制）。照片描述＋會議總結一次完成，再到免費排版頁匯出和本站<strong>一模一樣</strong>的 Word／PDF。
                  </div>
                  <ol className="dmg-skill-card__steps">
                    <li>點「一鍵加入 Gemini 技能」自動跳轉，確認右上角 Google 帳號</li>
                    <li>按「加入／複製到我的技能」（電腦、手機、平板皆可直接加入）</li>
                    <li>開新對話（勿開 Canvas）輸入 <code>@</code> 呼叫技能，附上會議照片即可產出</li>
                  </ol>
                </div>
                <div className="dmg-skill-card__action">
                  <a className="dmg-btn dmg-btn--ink whitespace-nowrap" href={safeSkillUrl(GEMINI_SKILL_SHARE_URL)} target="_blank" rel="noopener noreferrer" onClick={handleOpenGeminiSkill}>
                    <Sparkles size={16} /> <span>一鍵加入 Gemini 技能</span>
                  </a>
                  <button type="button" className="dmg-btn dmg-btn--ghost whitespace-nowrap" onClick={handleCopySkillLink}>
                    {copiedSkillLink ? <Check size={16} /> : <Copy size={16} />}
                    <span>{copiedSkillLink ? '已複製分享連結' : '複製分享連結'}</span>
                  </button>
                  <a className="dmg-skill-card__guide-link" href={GEMINI_SKILL_COMPOSER_URL} target="_blank" rel="noopener noreferrer" onClick={() => trackStat('skillClick')}>
                    開啟免費 Word／PDF 排版工具與教學 ↗
                  </a>
                </div>
              </section>
            )}

            <form className="contents" onSubmit={(e) => e.preventDefault()}>
              {/* 桌機寬螢幕左右雙欄工作台：左 Step 1 會議資訊、右 Step 2 上傳照片 */}
              <div className="dmg-work-grid">
              {/* Step 1 — 會議資訊 */}
              <StepCard
                index={1}
                accent="ink"
                icon={<Info size={22} />}
                kicker="STEP 01 · BASIC INFO"
                title="輸入會議資訊"
                status={<span className="dmg-pill dmg-pill--ink">5 個欄位</span>}
              >
                <div className="dmg-grid--info">
                  <FormField control={form.control} name="teachingArea" render={({ field }) => (
                    <FormItem id="field-teachingArea" className="dmg-field">
                      <FieldLabel label="教學領域" hint="REQUIRED" htmlFor="teaching-area" />
                      <FormControl>
                        <input id="teaching-area" className="dmg-input" placeholder="國語、數學、社會…" {...field} />
                      </FormControl>
                      <div className="dmg-quick-chips no-print" role="group" aria-label="常用教學領域快速選擇">
                        {QUICK_TEACHING_AREAS.map((area) => (
                          <button
                            key={area}
                            type="button"
                            className={cn('dmg-chip', field.value === area && 'is-active')}
                            onClick={() => {
                              field.onChange(area);
                              form.clearErrors('teachingArea');
                            }}
                          >
                            {area}
                          </button>
                        ))}
                      </div>
                      <FormMessage />
                    </FormItem>
                  )} />

                  <FormField control={form.control} name="meetingType" render={({ field }) => (
                    <FormItem id="field-meetingType" className="dmg-field">
                      <FieldLabel label="會議類別" htmlFor="meeting-type" />
                      <FormControl>
                        <div className="dmg-select">
                          <select id="meeting-type" {...field}>
                            <option value="備課會議">備課會議</option>
                            <option value="觀課紀錄">觀課紀錄</option>
                            <option value="議課總整理">議課總整理</option>
                            <option value="講座研討報告">講座研討報告</option>
                            <option value="社群會議紀錄">社群會議紀錄</option>
                            <option value="其他">其他 (自定義)</option>
                          </select>
                          <ChevronDown size={14} className="dmg-select__chev" />
                        </div>
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )} />

                  <FormField control={form.control} name="meetingTopic" render={({ field }) => (
                    <FormItem id="field-meetingTopic" className="dmg-field dmg-field--full">
                      <FieldLabel
                        label={form.watch('meetingType') === '其他' ? '自定義會議主題' : '會議詳細主題'}
                        hint="REQUIRED"
                        htmlFor="meeting-topic"
                      />
                      <FormControl>
                        <input id="meeting-topic" className="dmg-input" placeholder="例如：公開觀課教學現場紀錄…" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )} />

                  <FormField control={form.control} name="meetingDate" render={({ field }) => (
                    <FormItem id="field-meetingDate" className="dmg-field">
                      <FieldLabel
                        label="會議日期"
                        htmlFor="meeting-date"
                        action={
                          <button
                            type="button"
                            className="dmg-field__action no-print"
                            onClick={() => {
                              field.onChange(new Date());
                              form.clearErrors('meetingDate');
                            }}
                          >
                            一鍵填今天
                          </button>
                        }
                      />
                      <Popover open={isDatePickerOpen} onOpenChange={setIsDatePickerOpen}>
                        <PopoverTrigger asChild>
                          <button
                            id="meeting-date"
                            type="button"
                            className={cn('dmg-date__btn', !field.value && 'dmg-date__btn--placeholder')}
                          >
                            {field.value ? format(field.value, 'yyyy 年 MM 月 dd 日') : '選擇日期'}
                            <CalendarIcon size={16} className="dmg-date__icon" />
                          </button>
                        </PopoverTrigger>
                        <PopoverContent className="w-auto p-0" align="start">
                          <Calendar mode="single" selected={field.value} onSelect={(date) => { field.onChange(date); setIsDatePickerOpen(false); }} initialFocus />
                        </PopoverContent>
                      </Popover>
                      <FormMessage />
                    </FormItem>
                  )} />

                  <FormField control={form.control} name="communityMembers" render={({ field }) => (
                    <FormItem id="field-communityMembers" className="dmg-field">
                      <FieldLabel label="社群成員" hint="以、或，分隔" htmlFor="community-members" />
                      <FormControl>
                        <input id="community-members" className="dmg-input" placeholder="王老師、李老師…" {...field} />
                      </FormControl>
                      {memberPresets.length > 0 && (
                        <div className="dmg-preset-list no-print" aria-label="上次常用社群成員（僅存本機）">
                          <span className="dmg-preset-label"><Users size={12} /> 帶入上次成員：</span>
                          {memberPresets.map((preset) => (
                            <span key={preset.id} className="dmg-preset-chip">
                              <button
                                type="button"
                                className="dmg-preset-chip__btn"
                                title={`${preset.area}：${preset.members}`}
                                onClick={() => {
                                  field.onChange(preset.members);
                                  form.clearErrors('communityMembers');
                                  if (!form.getValues('teachingArea')?.trim() && preset.area !== '常用社群') {
                                    form.setValue('teachingArea', preset.area);
                                    form.clearErrors('teachingArea');
                                  }
                                }}
                              >
                                <strong>{preset.area}</strong>
                                {preset.members}
                              </button>
                              <button
                                type="button"
                                className="dmg-preset-chip__del"
                                aria-label={`移除 ${preset.area} 常用成員記憶`}
                                onClick={() => handleDeletePreset(preset.id)}
                              >
                                <X size={12} />
                              </button>
                            </span>
                          ))}
                        </div>
                      )}
                      <FormMessage />
                    </FormItem>
                  )} />
                </div>
              </StepCard>

              {/* Step 2 — 上傳會議照片 */}
              <StepCard
                index={2}
                accent="accent"
                icon={<ImageIcon size={22} />}
                kicker="STEP 02 · GALLERY"
                title="上傳會議照片"
                status={<span className="dmg-pill dmg-pill--accent">{photos.length} / {MAX_PHOTOS}</span>}
              >
                <label
                  id="field-photos"
                  htmlFor="photo-upload"
                  className={cn('dmg-upload', isDragging && 'is-dragging')}
                  onDragEnter={handleUploadDragEnter}
                  onDragOver={handleUploadDragOver}
                  onDragLeave={handleUploadDragLeave}
                  onDrop={handleUploadDrop}
                >
                  <div className="dmg-upload__icon"><UploadCloud size={28} /></div>
                  <div>
                    <div className="dmg-upload__title">{isDragging ? '放開滑鼠即可加入照片' : '點擊或拖曳上傳照片'}</div>
                    <div className="dmg-upload__sub">JPG / PNG / WEBP / iPhone HEIC（自動轉檔）· 單檔 ≤ 20 MB · 最多 {MAX_PHOTOS} 張</div>
                  </div>
                  <div className="dmg-upload__cta">{isConvertingHeic ? '轉檔中…' : '選擇檔案'}</div>
                  <input
                    id="photo-upload"
                    ref={fileInputRef}
                    type="file"
                    multiple
                    accept="image/jpeg,image/png,image/webp,.heic,.heif,image/heic,image/heif"
                    className="hidden"
                    onChange={handleFileChange}
                  />
                </label>

                {isConvertingHeic && (
                  <div className="dmg-heic-note no-print" role="status" aria-live="polite">
                    <Loader2 size={16} className="animate-spin shrink-0" />
                    <span>正在瀏覽器本機將 iPhone HEIC 照片自動轉成 JPG（不經外部伺服器）…</span>
                  </div>
                )}

                {photos.length > 0 && (
                  <div className="dmg-gallery">
                    {photos.map((photo) => {
                      const isFailed = !!photo.description && /失敗|忙碌|錯誤|機制|無法描述|配額|安全/.test(photo.description);
                      const hasDescription = !!photo.description;
                      const isPending = !photo.isGenerating && !hasDescription;

                      return (
                        <div
                          key={photo.id}
                          ref={el => { photoRefs.current[photo.id] = el; }}
                          className={cn(
                            'dmg-photo',
                            photo.isGenerating && 'is-processing',
                            isPending && 'is-pending',
                            isFailed && 'is-failed animate-card-shake',
                          )}
                        >
                          <div className="dmg-photo__frame">
                            <NextImage
                              src={photo.previewUrl}
                              alt=""
                              fill
                              sizes="(max-width: 720px) 50vw, 25vw"
                              style={{ objectFit: 'cover' }}
                              unoptimized
                            />
                            <button type="button" className="dmg-photo__x" onClick={() => handlePhotoRemove(photo.id)} aria-label="移除">
                              <X size={14} />
                            </button>
                            {!photo.isGenerating && hasDescription && !isFailed && (
                              <button
                                type="button"
                                className="dmg-photo__regen"
                                onClick={() => handleGenerateSingleDescription(photo.id)}
                                title="重新產生描述"
                              >
                                <RefreshCw size={13} />
                              </button>
                            )}
                            {photo.isGenerating && (
                              <div className="dmg-photo__veil">
                                <div className="dmg-photo__spinner" />
                                <div className="dmg-photo__veiltxt">AI 觀察中…</div>
                              </div>
                            )}
                            {isFailed && (
                              <button
                                type="button"
                                className="dmg-photo__retry"
                                onClick={() => handleGenerateSingleDescription(photo.id)}
                              >
                                <RefreshCw size={14} className="animate-spin-slow" />
                                再試一次
                              </button>
                            )}
                          </div>
                          <div className="dmg-photo__caption">
                            <div className="dmg-photo__caplabel">
                              <span>{isFailed ? '⚠ 處理異常' : '觀察描述'}</span>
                              {!photo.isGenerating && <span className="dmg-photo__edithint">點擊可微調</span>}
                            </div>
                            {photo.isGenerating ? (
                              <p className="dmg-photo__captext">AI 正在仔細觀察教學互動…</p>
                            ) : (
                              <textarea
                                className="dmg-photo__textarea"
                                rows={3}
                                value={photo.description}
                                placeholder="尚未產生描述 — 可按下方『產生照片描述』，或直接在此手動輸入"
                                onChange={(e) => handlePhotoDescriptionChange(photo.id, e.target.value)}
                                aria-label="照片觀察描述"
                              />
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                <div className="dmg-actionbar">
                  <button
                    type="button"
                    ref={generateDescriptionsButtonRef}
                    onClick={handleGenerateDescriptions}
                    disabled={isGeneratingAllDescriptions || photos.length === 0}
                    className="dmg-btn dmg-btn--primary"
                  >
                    {isGeneratingAllDescriptions
                      ? <><Loader2 size={16} className="animate-spin" /> <span>描述產生中…</span></>
                      : <><Sparkles size={16} /> <span>產生照片描述</span></>}
                  </button>
                  <div className={cn('dmg-progress', descriptionProgress !== null && 'is-on')}>
                    <div className="dmg-progress__bar" style={{ width: `${descriptionProgress ?? 0}%` }} />
                    <div className="dmg-progress__txt">
                      {descriptionProgress !== null ? `${descriptionProgress}%` : '尚未開始'}
                    </div>
                  </div>
                </div>
              </StepCard>
              </div>

              {/* Step 3 — 產生會議摘要 */}
              <StepCard
                index={3}
                accent="ink"
                icon={<FileText size={22} />}
                kicker="STEP 03 · AI SYNTHESIS"
                title="產生會議摘要"
                status={
                  <span className={cn('dmg-pill', canSummarize ? 'dmg-pill--ink' : 'dmg-pill--mute')}>
                    {canSummarize ? '可開始產出' : '請先完成描述'}
                  </span>
                }
              >
                <div className="dmg-summary-meta">
                  <div>
                    <div className="dmg-summary-meta__k">資料來源</div>
                    <div className="dmg-summary-meta__v">基本資訊 · {doneCount} 張照片描述</div>
                  </div>
                  <div>
                    <div className="dmg-summary-meta__k">產出長度</div>
                    <div className="dmg-summary-meta__v">600 – 1000 字 · 期刊版型</div>
                  </div>
                  <div>
                    <div className="dmg-summary-meta__k">使用模型</div>
                    <div className="dmg-summary-meta__v">Gemini 2.5 Flash Lite</div>
                  </div>
                </div>

                <div className="dmg-actionbar" ref={summaryProgressRef}>
                  <button
                    type="button"
                    onClick={handleGenerateSummary}
                    disabled={isGeneratingSummary || photos.length === 0}
                    className="dmg-btn dmg-btn--ink"
                  >
                    {isGeneratingSummary
                      ? <><Loader2 size={16} className="animate-spin" /> <span>正在編輯…</span></>
                      : <><Sparkles size={16} /> <span>產生會議摘要</span></>}
                  </button>
                  {summaryGenerationProgress !== null && (
                    <div className="dmg-progress is-on">
                      <div className="dmg-progress__bar" style={{ width: `${summaryGenerationProgress}%` }} />
                      <div className="dmg-progress__txt">{summaryGenerationProgress}%</div>
                    </div>
                  )}
                </div>

                {summary && (
                  <div ref={summaryPreviewRef} className="dmg-summary-wrap">
                    <div className="dmg-summary-toolbar no-print">
                      <span className="dmg-summary-toolbar__meta">
                        共 {summary.replace(/\s+/g, '').length} 字 · 修改後匯出 Word／PDF 會直接套用
                      </span>
                      <div className="dmg-summary-toolbar__actions">
                        <div ref={summaryBobaRef}>
                          <BobaPillButton
                            onClick={() => openBobaDialog('boba-summary')}
                            label="省下時間了嗎？請喝珍奶"
                            size="sm"
                            variant="warm"
                          />
                        </div>
                        <button
                          type="button"
                          className="dmg-btn dmg-btn--ghost dmg-btn--sm"
                          onClick={handleCopySummary}
                        >
                          {copiedSummary ? (
                            <><Check size={14} /> <span>已複製摘要</span></>
                          ) : (
                            <><Copy size={14} /> <span>複製純文字摘要</span></>
                          )}
                        </button>
                        <button
                          type="button"
                          className="dmg-btn dmg-btn--ghost dmg-btn--sm"
                          onClick={() => setIsEditingSummary((prev) => !prev)}
                        >
                          {isEditingSummary ? (
                            <><Eye size={14} /> <span>切回期刊預覽</span></>
                          ) : (
                            <><Pencil size={14} /> <span>微調摘要文字</span></>
                          )}
                        </button>
                      </div>
                    </div>
                    {isEditingSummary ? (
                      <div className="dmg-summary-editor-wrap no-print">
                        <textarea
                          className="dmg-summary-editor"
                          rows={14}
                          value={summary}
                          onChange={(e) => setSummary(e.target.value)}
                          aria-label="編輯會議摘要內容"
                        />
                        <p className="dmg-summary-editor__hint">
                          支援 Markdown 語法（## 標題、**粗體**、1. 編號、- 項目符號），切回預覽即可確認期刊排版
                        </p>
                      </div>
                    ) : (
                      <EditorialSummary
                        markdown={summary}
                        info={{
                          area: form.getValues().teachingArea,
                          type: form.getValues().meetingType,
                          topic: form.getValues().meetingTopic,
                          date: form.getValues().meetingDate ? format(form.getValues().meetingDate, 'yyyy-MM-dd') : '',
                          members: form.getValues().communityMembers,
                        }}
                      />
                    )}
                  </div>
                )}
              </StepCard>

              {/* Step 4 — 匯出報告 */}
              <StepCard
                index={4}
                accent="accent"
                icon={<Download size={22} />}
                kicker="STEP 04 · EXPORT"
                title="匯出報告"
                status={
                  <span className={cn('dmg-pill', summary ? 'dmg-pill--accent' : 'dmg-pill--mute')}>
                    {summary ? '可匯出' : '尚未產出摘要'}
                  </span>
                }
              >
                <div className="dmg-export no-print">
                  <button
                    type="button"
                    className="dmg-export-card"
                    disabled={!summary || isExportingWord}
                    onClick={exportToWord}
                  >
                    <div className="dmg-export-card__icon">
                      {isExportingWord ? <Loader2 size={22} className="animate-spin" /> : <Download size={22} />}
                    </div>
                    <div>
                      <div className="dmg-export-card__t">{isExportingWord ? '正在瘦身壓縮並產生 Word…' : 'Word 文件'}</div>
                      <div className="dmg-export-card__s">.docx · 微軟正黑體 · 圖片自動瘦身 · {photos.length} 張照片</div>
                    </div>
                    <div className="dmg-export-card__chev"><ChevronRight size={16} /></div>
                  </button>
                  <button
                    type="button"
                    className="dmg-export-card dmg-export-card--accent"
                    disabled={!summary}
                    onClick={exportToPDF}
                  >
                    <div className="dmg-export-card__icon"><Printer size={22} /></div>
                    <div>
                      <div className="dmg-export-card__t">列印 / 儲存為 PDF</div>
                      <div className="dmg-export-card__s">A4 · 期刊版型 · 中文字型完美</div>
                    </div>
                    <div className="dmg-export-card__chev"><ChevronRight size={16} /></div>
                  </button>
                </div>
              </StepCard>
            </form>

            <footer className="dmg-foot no-print">
              <div ref={footerBobaRef}>
                <BobaFooterNote onClick={() => openBobaDialog('boba-footer')} />
              </div>
              <div className="dmg-foot__rule" />
              <div className="dmg-foot__privacy">
                <label className="dmg-foot__toggle">
                  <input
                    type="checkbox"
                    checked={statsEnabled}
                    onChange={(e) => handleToggleStats(e.target.checked)}
                  />
                  <span>協助改善工具：傳送匿名使用次數與錯誤代碼</span>
                </label>
                <span className="dmg-foot__privacy-note">
                  僅記錄匿名次數、裝置類型與錯誤短碼，絕不收集姓名、Email、照片或會議內容，隨時可關閉
                </span>
              </div>
              <div className="dmg-foot__row">
                <span>領域共備GO · 教師專業社群協力誌</span>
                <span>由 Gemini 提供 AI 能力</span>
                <span>
                  Made with <span aria-label="愛心" className="dmg-foot__heart">❤️</span> by{' '}
                  <a
                    href="https://cagoooo.github.io/Akai/"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="dmg-foot__author"
                  >
                    阿凱老師
                  </a>
                </span>
              </div>
            </footer>
          </main>
        </Form>
      </div>

      {/* Floating Button：右下角僅保留可愛請喝珍奶鈕；畫面已有摘要區或頁尾珍奶入口時自動淡出，同屏絕不重複 */}
      <div
        className={cn(
          'fixed bottom-6 right-6 z-40 flex flex-col items-end gap-3 no-print transition-all duration-300',
          inlineBobaVisible && 'opacity-0 pointer-events-none translate-y-2'
        )}
        aria-hidden={inlineBobaVisible || undefined}
      >
        <TooltipProvider delayDuration={100}>
          <Tooltip>
            <TooltipTrigger asChild>
              <BobaFloatButton
                tabIndex={inlineBobaVisible ? -1 : 0}
                onClick={() => openBobaDialog('boba-float')}
              />
            </TooltipTrigger>
            <TooltipContent side="left" className="md:hidden"><p>請阿凱老師喝杯珍奶</p></TooltipContent>
          </Tooltip>
        </TooltipProvider>
      </div>

      {/* 請阿凱老師喝杯珍奶說明彈窗（點按鈕開啟，絕不自動彈窗） */}
      <BobaSupportDialog
        open={bobaDialogOpen}
        onOpenChange={setBobaDialogOpen}
        source={bobaSource}
      />

      {/* --- 列印專用隱藏範本 (專業文書白底版) --- */}
      <div id="printable-report" style={{
        display: 'none',
        width: '900px',
        backgroundColor: 'white',
        color: 'black',
        padding: '60px 80px',
        fontFamily: '"Noto Sans TC", "Microsoft JhengHei", sans-serif',
        lineHeight: '1.6',
      }}>
        <div style={{ textAlign: 'center', marginBottom: '40px', borderBottom: '3px solid #3b82f6', paddingBottom: '20px' }}>
          <h1 style={{ fontSize: '32px', fontWeight: 900, marginBottom: '8px', color: '#1e3a8a', letterSpacing: '2px' }}>領 域 共 備 G O</h1>
          <div style={{ fontSize: '18px', color: '#64748b', fontWeight: 500 }}>教師專業社群協力發展成果報告</div>
        </div>

        <div style={{ textAlign: 'center', marginBottom: '40px' }}>
          <h2 style={{ fontSize: '24px', fontWeight: 'bold', color: '#1e293b', marginBottom: '5px' }}>
            {form.getValues().meetingType === '其他' ? '教師會議研究報告' : `${form.getValues().meetingType}成果報告`}
          </h2>
          <div style={{ width: '60px', height: '4px', backgroundColor: '#3b82f6', margin: '15px auto' }}></div>
        </div>

        <div className="pdf-section" style={{ backgroundColor: '#f8fafc', borderRadius: '12px', border: '1px solid #e2e8f0', padding: '25px', marginBottom: '40px', boxShadow: '0 2px 4px rgba(0,0,0,0.02)', pageBreakInside: 'avoid', breakInside: 'avoid' }}>
          <h3 style={{ fontSize: '18px', fontWeight: 'bold', color: '#334155', marginBottom: '20px', borderLeft: '5px solid #3b82f6', paddingLeft: '15px' }}>基本資訊 Basic Information</h3>
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <tbody>
              {[
                { label: '教學領域', value: form.getValues().teachingArea },
                { label: '會議主題', value: form.getValues().meetingTopic },
                { label: '會議日期', value: form.getValues().meetingDate ? format(form.getValues().meetingDate, 'yyyy 年 MM 月 dd 日') : '' },
                { label: '社群成員', value: form.getValues().communityMembers },
              ].map((item, idx) => (
                <tr key={idx}>
                  <td style={{ padding: '12px 10px', fontWeight: 'bold', width: '25%', color: '#475569', fontSize: '15px', verticalAlign: 'top' }}>{item.label}：</td>
                  <td style={{ padding: '12px 10px', color: '#1e293b', fontSize: '15px', lineHeight: '1.6' }}>{item.value}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="pdf-section" style={{ backgroundColor: 'white', borderRadius: '12px', border: '1px solid #e2e8f0', padding: '25px', marginBottom: '40px', pageBreakInside: 'avoid', breakInside: 'avoid' }}>
          <h3 style={{ fontSize: '18px', fontWeight: 'bold', color: '#334155', marginBottom: '20px', borderLeft: '5px solid #10b981', paddingLeft: '15px' }}>與會人員簽到表 Attendance</h3>
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr style={{ backgroundColor: '#f1f5f9' }}>
                <th style={{ border: '1px solid #cbd5e1', padding: '12px', width: '30%', textAlign: 'center', color: '#475569' }}>姓名</th>
                <th style={{ border: '1px solid #cbd5e1', padding: '12px', width: '35%', textAlign: 'center', color: '#475569' }}>簽到 Sign In</th>
                <th style={{ border: '1px solid #cbd5e1', padding: '12px', width: '35%', textAlign: 'center', color: '#475569' }}>簽退 Sign Out</th>
              </tr>
            </thead>
            <tbody>
              {(() => {
                const members = form.getValues().communityMembers.split(/[，,、\s]+/).filter(m => m.trim() !== '');
                return members.map((member, i) => (
                  <tr key={i}>
                    <td style={{ border: '1px solid #cbd5e1', padding: '20px 10px', textAlign: 'center', fontSize: '18px', fontWeight: 'bold', color: '#1e293b' }}>{member}</td>
                    <td style={{ border: '1px solid #cbd5e1', padding: '35px' }}></td>
                    <td style={{ border: '1px solid #cbd5e1', padding: '35px' }}></td>
                  </tr>
                ));
              })()}
            </tbody>
          </table>
        </div>

        {photos.length > 0 && (
          <div style={{ marginBottom: '40px' }}>
            <h3 style={{ fontSize: '18px', fontWeight: 'bold', color: '#334155', marginBottom: '15px', borderLeft: '5px solid #f59e0b', paddingLeft: '15px', pageBreakAfter: 'avoid', breakAfter: 'avoid' }}>
              活動照片記錄 Field Gallery
            </h3>
            <table className="photo-grid-table" style={{ width: '100%', borderCollapse: 'collapse', tableLayout: 'fixed' }}>
              <tbody>
                {Array.from({ length: Math.ceil(photos.length / 2) }).map((_, rowIdx) => {
                  const photoA = photos[rowIdx * 2];
                  const photoB = photos[rowIdx * 2 + 1];
                  return (
                    <React.Fragment key={rowIdx}>
                      <tr className="photo-row" style={{ pageBreakInside: 'avoid', breakInside: 'avoid' }}>
                        <td style={{ width: '50%', border: '1px solid #cbd5e1', padding: '12px', textAlign: 'center', verticalAlign: 'middle', height: '230px', backgroundColor: 'white' }}>
                          {photoA?.dataUrl && <img src={photoA.dataUrl} style={{ maxWidth: '100%', maxHeight: '210px', display: 'block', margin: '0 auto', objectFit: 'contain' }} />}
                        </td>
                        <td style={{ width: '50%', border: '1px solid #cbd5e1', padding: '12px', textAlign: 'center', verticalAlign: 'middle', height: '230px', backgroundColor: 'white' }}>
                          {photoB?.dataUrl && <img src={photoB.dataUrl} style={{ maxWidth: '100%', maxHeight: '210px', display: 'block', margin: '0 auto', objectFit: 'contain' }} />}
                        </td>
                      </tr>
                      <tr className="desc-row" style={{ pageBreakInside: 'avoid', breakInside: 'avoid' }}>
                        <td style={{ border: '1px solid #cbd5e1', padding: '10px 14px', verticalAlign: 'top', backgroundColor: '#f8fafc', fontSize: '13px', lineHeight: 1.6, color: '#334155' }}>
                          {photoA && (<><strong style={{ color: '#475569', marginRight: '4px' }}>說明：</strong>{photoA.description || ''}</>)}
                        </td>
                        <td style={{ border: '1px solid #cbd5e1', padding: '10px 14px', verticalAlign: 'top', backgroundColor: '#f8fafc', fontSize: '13px', lineHeight: 1.6, color: '#334155' }}>
                          {photoB && (<><strong style={{ color: '#475569', marginRight: '4px' }}>說明：</strong>{photoB.description || ''}</>)}
                        </td>
                      </tr>
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {summary && (
          <section className="pdf-summary-wrapper">
            <EditorialSummary
              markdown={summary}
              info={{
                area: form.getValues().teachingArea,
                type: form.getValues().meetingType,
                topic: form.getValues().meetingTopic,
                date: form.getValues().meetingDate ? format(form.getValues().meetingDate, 'yyyy-MM-dd') : '',
                members: form.getValues().communityMembers,
              }}
            />
          </section>
        )}

        <div style={{ textAlign: 'center', marginTop: '50px', borderTop: '1px solid #e2e8f0', paddingTop: '20px', fontFamily: '"Noto Sans TC", "Microsoft JhengHei", sans-serif' }}>
          {/* 主署名 — 教師個人品牌（professional designer credit）*/}
          <div style={{ fontSize: '14px', color: '#1e293b', marginBottom: '8px', letterSpacing: '0.02em' }}>
            Made with{' '}
            <span style={{ color: '#dc2626', fontSize: '16px', display: 'inline-block', transform: 'translateY(2px)', margin: '0 1px' }}>♥</span>{' '}
            by{' '}
            <a
              href="https://cagoooo.github.io/Akai/"
              target="_blank"
              rel="noopener noreferrer"
              style={{ color: '#1e293b', fontWeight: 700, textDecoration: 'none', borderBottom: '1px dotted #64748b', paddingBottom: '1px' }}
            >
              阿凱老師
            </a>
          </div>
          {/* 副標 — domain + 原本的免責聲明 */}
          <div style={{ fontSize: '10px', color: '#94a3b8', letterSpacing: '0.08em', marginBottom: '4px' }}>
            CAGOOOO.GITHUB.IO / DOMAIN-MEETING-GO
          </div>
          <div style={{ fontSize: '10px', color: '#94a3b8', letterSpacing: '0.02em' }}>
            本報告由「領域共備GO」AI 助手自動生成 · 僅供教育研究與內部紀錄使用
          </div>
        </div>
      </div>
    </TooltipProvider>
  );
}
