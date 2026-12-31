import React, { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Calendar, X } from 'lucide-react';
import { P2, T0, addDays, daysInMonth } from '../utils/date';

interface DueDatePopoverProps {
  open: boolean;
  anchorRect: { top: number; bottom: number; left: number; right: number } | null;
  value?: string;
  onSelect: (nextDate: string | undefined) => void;
  onClose: () => void;
}

export function getEndOfThisMonthLocal(): string {
  const today = T0();
  const y = Number(today.slice(0, 4)) || 2027;
  const m = Number(today.slice(5, 7)) || 1;
  const lastDay = daysInMonth(y, m - 1);
  return `${y}-${P2(m)}-${P2(lastDay)}`;
}

export function getEndOfNextMonthLocal(): string {
  const today = T0();
  const y = Number(today.slice(0, 4)) || 2027;
  const m = Number(today.slice(5, 7)) || 1;
  const ny = m === 12 ? y + 1 : y;
  const nm = m === 12 ? 1 : m + 1;
  const lastDay = daysInMonth(ny, nm - 1);
  return `${ny}-${P2(nm)}-${P2(lastDay)}`;
}

export function getPlusSevenDaysLocal(): string {
  return addDays(T0(), 7);
}

const formatShortDM = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;

export const DueDatePopover: React.FC<DueDatePopoverProps> = ({
  open,
  anchorRect,
  value,
  onSelect,
  onClose,
}) => {
  const popRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (popRef.current && target && !popRef.current.contains(target)) {
        if (!target.closest('[data-due-popover-trigger]')) {
          onClose();
        }
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    const handleScrollOrResize = () => {
      onClose();
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('resize', handleScrollOrResize);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('resize', handleScrollOrResize);
    };
  }, [open, onClose]);

  if (!open || !anchorRect || typeof document === 'undefined') return null;

  const endThisMonth = getEndOfThisMonthLocal();
  const endNextMonth = getEndOfNextMonthLocal();
  const plus7Days = getPlusSevenDaysLocal();

  const popW = 272;
  const popH = 210;
  const left = Math.max(8, Math.min(window.innerWidth - popW - 8, anchorRect.left));
  const openUp = anchorRect.bottom + popH > window.innerHeight && anchorRect.top > popH;
  const top = openUp ? undefined : anchorRect.bottom + 6;
  const bottom = openUp ? window.innerHeight - anchorRect.top + 6 : undefined;

  const presets = [
    { label: 'Cuối tháng này', date: endThisMonth },
    { label: 'Cuối tháng sau', date: endNextMonth },
    { label: '+7 ngày', date: plus7Days },
  ];

  return createPortal(
    <div
      ref={popRef}
      data-due-popover="1"
      onClick={(e) => e.stopPropagation()}
      style={{ position: 'fixed', top, bottom, left, width: `${popW}px`, zIndex: 80 }}
      className="rounded-[12px] border border-[#E2E5EA] dark:border-[#333B47] bg-[#FFFFFF] dark:bg-[#21262E] shadow-xl p-3 space-y-2.5 text-[14.5px]"
    >
      <div className="flex items-center justify-between gap-2 px-0.5">
        <span className="inline-flex items-center gap-1.5 font-semibold text-[#1F2937] dark:text-[#F3F4F6]">
          <Calendar className="w-4 h-4 text-[#6488B4]" />
          <span>Chọn hạn ngày</span>
        </span>
        {value && (
          <button
            type="button"
            onClick={() => {
              onSelect(undefined);
              onClose();
            }}
            className="inline-flex items-center gap-1 text-[13.5px] text-[#526071] dark:text-[#A0AEC0] hover:text-rose-500 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
            <span>Xóa hạn</span>
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 gap-1.5">
        {presets.map((p) => {
          const active = value === p.date;
          return (
            <button
              key={p.label}
              type="button"
              onClick={() => {
                onSelect(p.date);
                onClose();
              }}
              className={`w-full flex items-center justify-between px-3 py-2 rounded-[8px] text-left cursor-pointer transition ${
                active
                  ? 'bg-[#E6EEF7] dark:bg-[#7CA0CC]/20 text-[#3E5A7E] dark:text-[#9EC0E2] font-semibold'
                  : 'bg-[#F7F5F0] dark:bg-[#181C22] text-[#1F2937] dark:text-[#F3F4F6] hover:bg-[#EEF2F6] dark:hover:bg-[#2A323D]'
              }`}
            >
              <span>{p.label}</span>
              <span className="text-[13.5px] text-[#526071] dark:text-[#A0AEC0] tabular-nums">
                {formatShortDM(p.date)}
              </span>
            </button>
          );
        })}
      </div>

      <div className="pt-1.5 border-t border-[#E2E5EA]/70 dark:border-[#333B47]">
        <input
          type="date"
          value={value || ''}
          onChange={(e) => {
            const nextVal = e.target.value || undefined;
            onSelect(nextVal);
            onClose();
          }}
          className="inp w-full !py-1.5 !px-2.5 !text-[14px] tabular-nums cursor-pointer"
          aria-label="Chọn ngày tùy chỉnh"
        />
      </div>
    </div>,
    document.body
  );
};
