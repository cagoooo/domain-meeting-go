'use client';

import * as React from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { ExternalLink, Heart } from 'lucide-react';
import { cn } from '@/lib/utils';

/** 阿凱老師的 BobaMe 贊助頁（AnyoneLab 平台，新台幣、可匯回台灣銀行帳戶） */
export const BOBAME_SUPPORT_URL = 'https://cagoo.bobaboba.me';

export type BobaSource =
  | 'boba-masthead'
  | 'boba-quota'
  | 'boba-summary'
  | 'boba-footer'
  | 'boba-float';

/**
 * 手繪微笑珍珠奶茶小插圖 SVG
 * 配色呼應領域共備GO「酒紅 × 焦糖牛皮 × 奶油暖紙」編輯部期刊風格
 */
export function BobaCupIcon({
  size = 24,
  withHeart = false,
  className,
}: {
  size?: number;
  withHeart?: boolean;
  className?: string;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 52 52"
      fill="none"
      aria-hidden="true"
      className={cn('shrink-0', className)}
    >
      {/* 俏皮小愛心（僅用於大圖示） */}
      {withHeart && (
        <path
          d="M42.5 11.5 C42.5 9.7 44.8 9.1 45.9 10.6 C47 9.1 49.3 9.7 49.3 11.5 C49.3 13.7 45.9 15.8 45.9 15.8 C45.9 15.8 42.5 13.7 42.5 11.5 Z"
          fill="#E57A84"
          stroke="#4A1F24"
          strokeWidth="1.6"
          strokeLinejoin="round"
        />
      )}
      {/* 粗吸管 */}
      <path
        d="M29.2 15.5 L33.5 5.2 L38.6 7 L33.8 15.5"
        fill="#D27362"
        stroke="#4A1F24"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* 吸管反光 */}
      <path
        d="M32.1 12.2 L34.4 7.4"
        stroke="#FBE6DC"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
      {/* 圓頂透明蓋 */}
      <path
        d="M12.5 17.5 C12.5 11.6 18.2 9 26 9 C33.8 9 39.5 11.6 39.5 17.5 Z"
        fill="#FFFBF2"
        stroke="#4A1F24"
        strokeWidth="2.4"
        strokeLinejoin="round"
      />
      {/* 杯蓋彎月高光 */}
      <path
        d="M17.5 14.2 C19.1 12.2 21.8 11.4 24.2 11.4"
        stroke="#E9C79B"
        strokeWidth="1.7"
        strokeLinecap="round"
      />
      {/* 杯身奶茶 */}
      <path
        d="M14 20 L17.4 43.2 C17.7 45.1 19.3 46.5 21.2 46.5 L30.8 46.5 C32.7 46.5 34.3 45.1 34.6 43.2 L38 20 Z"
        fill="#EFC293"
        stroke="#4A1F24"
        strokeWidth="2.4"
        strokeLinejoin="round"
      />
      {/* 綿密奶蓋波浪 */}
      <path
        d="M14.6 20.5 L37.4 20.5 L36.6 26.2 C33.8 28.2 30.8 24.8 26.6 26.7 C22.8 28.4 19.2 25.2 15.3 26.6 Z"
        fill="#FFFBF3"
      />
      {/* 焦糖奶油杯緣環 */}
      <rect
        x="10.8"
        y="16.5"
        width="30.4"
        height="4.4"
        rx="2.2"
        fill="#ECC574"
        stroke="#4A1F24"
        strokeWidth="2.4"
      />
      {/* 閃亮笑臉 */}
      <circle cx="22" cy="30.6" r="1.7" fill="#4A1F24" />
      <circle cx="21.4" cy="30" r="0.55" fill="#FFFDF8" />
      <circle cx="30" cy="30.6" r="1.7" fill="#4A1F24" />
      <circle cx="29.4" cy="30" r="0.55" fill="#FFFDF8" />
      <path
        d="M24 32.3 Q26 34.3 28 32.3"
        stroke="#4A1F24"
        strokeWidth="2"
        strokeLinecap="round"
        fill="none"
      />
      {/* 粉嫩腮紅 */}
      <ellipse cx="19" cy="32.4" rx="2.1" ry="1.25" fill="#EC96A0" />
      <ellipse cx="33" cy="32.4" rx="2.1" ry="1.25" fill="#EC96A0" />
      {/* 杯底黑糖珍珠 */}
      <circle cx="21" cy="40.8" r="2.35" fill="#4A1F24" />
      <circle cx="20.3" cy="40.1" r="0.6" fill="#C79A85" />
      <circle cx="26" cy="42" r="2.35" fill="#4A1F24" />
      <circle cx="25.3" cy="41.3" r="0.6" fill="#C79A85" />
      <circle cx="31" cy="40.8" r="2.35" fill="#4A1F24" />
      <circle cx="30.3" cy="40.1" r="0.6" fill="#C79A85" />
      <circle cx="23.5" cy="37.7" r="2.05" fill="#633134" />
      <circle cx="28.6" cy="37.7" r="2.05" fill="#633134" />
    </svg>
  );
}

/**
 * 「請阿凱老師喝杯珍珠奶茶」說明彈窗
 *
 * 合規守則：
 * - 先開啟說明窗讓老師決定，不直接跳付款頁、絕不自動彈窗
 * - 寫明永久免費、自費支撐每日 3 次 AI 共用額度、款項用途、無交換條件、同學不用贊助
 * - 絕不出現學校名稱與校徽（贊助屬個人名義）
 * - 使用 Radix DialogDescription（asChild），避免 Missing Description 警告
 */
export function BobaSupportDialog({
  open,
  onOpenChange,
  source = 'boba-quota',
  onSupportClick,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  source?: BobaSource;
  onSupportClick?: (source: BobaSource) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className={cn(
          'max-w-[500px] w-[calc(100vw-2rem)] p-0 overflow-hidden',
          'rounded-[24px] border-2 border-[#4A1F24] bg-[#FCF7EE] text-[#2F211B]',
          'shadow-[0_20px_50px_-14px_rgba(74,31,36,0.35)]',
          '[&>button]:right-3.5 [&>button]:top-3.5 [&>button]:rounded-full [&>button]:p-1.5 [&>button]:text-[#5E232B] [&>button]:hover:bg-[#F1DFC7] [&>button]:focus:ring-[#8C3640]/50'
        )}
      >
        <div className="relative max-h-[88vh] overflow-y-auto p-6 sm:p-7">
        {/* 柔和奶油／玫瑰背景光暈 */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-12 -left-12 w-36 h-36 rounded-full bg-[#F3D89D]/45 blur-[2px]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-12 -right-12 w-36 h-36 rounded-full bg-[#EBB8A0]/40 blur-[2px]"
        />

        <div className="relative z-10">
          <DialogHeader className="items-center text-center sm:text-center space-y-2.5">
            <div className="w-20 h-20 rounded-[22px] bg-gradient-to-br from-[#FFF4D6] via-[#F7DF9E] to-[#F1C597] border-2 border-[#4A1F24] shadow-[0_6px_0_#4A1F24] flex items-center justify-center dmg-boba-bob">
              <BobaCupIcon size={58} withHeart />
            </div>
            <div className="inline-flex items-center gap-1.5 rounded-full bg-[#F7E0D3] border border-[#4A1F24]/70 px-3.5 py-0.5 text-xs sm:text-sm font-bold text-[#5E232B]">
              <Heart className="h-3.5 w-3.5 fill-[#D25E6B] text-[#4A1F24]" />
              <span>自由心意贊助</span>
            </div>
            <DialogTitle className="font-serif text-2xl sm:text-[1.6rem] font-black tracking-tight text-[#4A1F24]">
              請阿凱老師喝杯珍珠奶茶
            </DialogTitle>
          </DialogHeader>

          {/* 務必以 Radix DialogDescription 包覆說明區塊，避免 console / Sentry 警告 */}
          <DialogDescription asChild className="mt-4 text-[15px] leading-[1.8] text-[#352620]">
            <div className="space-y-3.5">
              <p>
                這套工具
                <strong className="mx-1 inline-block whitespace-nowrap px-1.5 py-0.5 rounded bg-[#F7E2A6] text-[#4A1F24] font-bold">
                  免費使用，以後也一直免費
                </strong>
                ！為了讓大家免申請金鑰就能直接用，網站每天提供每個帳號{' '}
                <strong className="text-[#6E2630] font-bold">3 次免費 AI 產出額度</strong>
                ，費用都是阿凱老師自費維持的。如果工具幫你省下了寫紀錄與排版的時間，歡迎請我喝杯珍奶補血 😊
              </p>

              <div className="rounded-[16px] border border-dashed border-[#A67B5B] bg-[#F6EDDE] px-4 py-3.5">
                <p className="text-sm sm:text-[15px] font-bold text-[#4A1F24] mb-1.5 flex items-center gap-1.5">
                  <span aria-hidden="true">💡</span>
                  <span>珍奶錢會用在這些地方</span>
                </p>
                <ul className="list-disc pl-5 space-y-1 text-sm sm:text-[14.5px] text-[#4A352C] leading-relaxed">
                  <li>支撐每個帳號每天 3 次的共用 AI（Gemini）照片觀察與摘要額度</li>
                  <li>雲端主機、驗證防護與系統維運費用</li>
                  <li>持續開發與維護更多好用的免費教學工具</li>
                </ul>
              </div>

              <div className="space-y-1.5 text-[13.5px] text-[#564137] leading-relaxed">
                <p>
                  ✨ 贊助純屬個人心意，
                  <strong className="text-[#4A1F24] font-bold">沒有任何交換條件</strong>
                  ，不贊助也能照常使用全部功能！
                </p>
                <p>
                  🎒 同學們不用贊助喔，把課堂學習做好就是最好的支持！
                </p>
              </div>
            </div>
          </DialogDescription>

          {/* 前往 BobaMe 主按鈕 */}
          <div className="mt-5 space-y-2.5">
            <a
              href={BOBAME_SUPPORT_URL}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => onSupportClick?.(source)}
              className={cn(
                'group w-full min-h-[3.35rem] px-5 py-3 rounded-full border-2 border-[#4A1F24]',
                'flex items-center justify-center gap-2 text-base sm:text-[17px] font-extrabold text-[#4A1F24] no-underline whitespace-nowrap',
                'shadow-[0_4px_0_#4A1F24] hover:-translate-y-0.5 hover:shadow-[0_6px_0_#4A1F24] active:translate-y-0.5 active:shadow-[0_2px_0_#4A1F24] transition-all'
              )}
              style={{
                background: 'linear-gradient(180deg, #F9E5A3 0%, #F1C495 100%)',
              }}
            >
              <span className="inline-flex transition-transform duration-200 group-hover:-rotate-12 group-hover:scale-110">
                <BobaCupIcon size={26} />
              </span>
              <span>前往 BobaMe 請喝珍奶</span>
              <ExternalLink className="h-4 w-4 shrink-0" />
            </a>

            <p className="text-center">
              <span className="inline-flex items-center rounded-full bg-[#F3E5D5] border border-[#C6A78C]/60 px-3.5 py-1 text-xs font-semibold text-[#664F43]">
                BobaMe 平台・信用卡付款・一杯 NT$100 起
              </span>
            </p>
          </div>
        </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/**
 * 可愛手繪珍奶膠囊按鈕（用於報頭下方、登入額度列、Step 3 摘要工具列）
 */
export function BobaPillButton({
  onClick,
  label = '請阿凱老師喝珍奶',
  size = 'md',
  variant = 'warm',
  className,
}: {
  onClick: () => void;
  label?: string;
  size?: 'sm' | 'md';
  variant?: 'warm' | 'soft';
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label="請阿凱老師喝杯珍珠奶茶（查看贊助說明）"
      className={cn(
        'group no-print inline-flex items-center justify-center gap-1.5 rounded-full font-bold whitespace-nowrap transition-all duration-200 cursor-pointer',
        'border border-[#4A1F24]/75 text-[#4A1F24]',
        'hover:-translate-y-0.5 active:translate-y-0',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8C3640] focus-visible:ring-offset-2',
        variant === 'warm'
          ? 'bg-gradient-to-b from-[#FCF0C4] via-[#F7DF9E] to-[#F1C597] shadow-[0_3px_0_rgba(74,31,36,0.78)] hover:shadow-[0_4px_0_rgba(74,31,36,0.88)]'
          : 'bg-[#FBF3E4] hover:bg-[#F8E7C2] shadow-[0_2px_0_rgba(74,31,36,0.45)]',
        size === 'sm' ? 'px-3.5 py-1.5 text-[0.88rem]' : 'px-4 py-2 text-[0.94rem] min-h-[44px]',
        className
      )}
    >
      <span className="inline-flex items-center justify-center transition-transform duration-200 group-hover:-rotate-12 group-hover:scale-110">
        <BobaCupIcon size={size === 'sm' ? 20 : 23} />
      </span>
      <span>{label}</span>
    </button>
  );
}

/**
 * 頁尾溫馨紙質便利貼風「請阿凱老師喝珍奶」小卡（不含校名與校徽）
 */
export function BobaFooterNote({
  onClick,
  className,
}: {
  onClick: () => void;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'dmg-boba-note no-print relative flex flex-col sm:flex-row items-center justify-between gap-4',
        'rounded-[16px] border border-[#C9A882] bg-gradient-to-r from-[#FDF6E4] via-[#FAF0D7] to-[#F7E7CA]',
        'px-5 py-4 shadow-[0_2px_10px_rgba(74,31,36,0.06)]',
        className
      )}
    >
      {/* 紙膠帶裝飾 */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -top-2.5 left-8 w-14 h-4 -rotate-2 rounded-[2px] bg-[#E8C57B]/75 border border-[#B89048]/35"
      />
      <div className="flex flex-col sm:flex-row items-center gap-3 sm:gap-3.5 text-center sm:text-left">
        <div className="w-12 h-12 shrink-0 rounded-[14px] bg-[#FFF9EC] border border-[#4A1F24]/60 shadow-[0_3px_0_rgba(74,31,36,0.5)] flex items-center justify-center">
          <BobaCupIcon size={36} withHeart />
        </div>
        <div>
          <div className="font-serif text-[1.06rem] font-bold text-[#4A1F24] text-balance">
            幫你省下寫會議紀錄的時間了嗎？
          </div>
          <p className="mt-1 text-[0.9rem] text-[#564137] leading-relaxed">
            工具永久免費，每天每個帳號 3 次共用 AI 額度由阿凱老師自費維持，喜歡的話歡迎請喝杯珍奶補血～
          </p>
        </div>
      </div>
      <BobaPillButton
        onClick={onClick}
        label="請喝一杯珍奶"
        size="md"
        variant="warm"
        className="shrink-0 w-full sm:w-auto"
      />
    </div>
  );
}

/**
 * 整合於右下角浮動按鈕列的可愛珍奶按鈕
 * 桌機顯示完整可愛膠囊、手機縮成與其他浮動鈕對齊的 56×56 圓形珍奶徽章
 */
export const BobaFloatButton = React.forwardRef<
  HTMLButtonElement,
  React.ButtonHTMLAttributes<HTMLButtonElement>
>(({ className, style, ...props }, ref) => {
  return (
    <button
      ref={ref}
      type="button"
      aria-label="請阿凱老師喝杯珍珠奶茶（查看贊助說明）"
      title="請阿凱老師喝杯珍珠奶茶"
      className={cn(
        'group flex items-center justify-center gap-0 md:gap-2 rounded-full cursor-pointer',
        'w-14 h-14 md:w-auto md:h-auto md:px-5 md:py-3',
        'border-2 border-[#4A1F24] text-[#4A1F24] font-extrabold',
        'shadow-[0_6px_16px_rgba(74,31,36,0.22),0_3px_0_#4A1F24]',
        'hover:scale-105 hover:-translate-y-0.5 active:scale-95 transition-all duration-300 ease-out',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8C3640] focus-visible:ring-offset-2',
        className
      )}
      style={{
        background: 'linear-gradient(135deg, #FFF5D1 0%, #F6DC92 55%, #F0BC8E 100%)',
        ...style,
      }}
      {...props}
    >
      <span className="inline-flex items-center justify-center transition-transform duration-200 group-hover:-rotate-12 group-hover:scale-110">
        <BobaCupIcon size={30} />
      </span>
      <span className="hidden md:inline text-[0.94rem] font-extrabold tracking-wide whitespace-nowrap">
        請阿凱老師喝珍奶
      </span>
    </button>
  );
});
BobaFloatButton.displayName = 'BobaFloatButton';
