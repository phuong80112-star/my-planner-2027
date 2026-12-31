import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { addDays, mon } from '../utils/date';

const WEEKDAY_LABELS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'] as const;

export interface RepeatTaskConfig {
  days: number[]; // 0=T2 .. 6=CN
  count: number; // 1..52 (number of weekly cycles)
}

export const expandRepeatDates = (
  anchorDate: string,
  config: RepeatTaskConfig
): string[] => {
  const uniqueDays = Array.from(
    new Set(config.days.filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))
  ).sort((a, b) => a - b);
  if (uniqueDays.length === 0) return [anchorDate];
  const cycles = Math.max(1, Math.min(52, Math.floor(config.count || 1)));
  const weekMon = mon(anchorDate);
  const out = new Set<string>();
  for (let c = 0; c < cycles; c++) {
    for (const dayOffset of uniqueDays) {
      out.add(addDays(weekMon, dayOffset + c * 7));
    }
  }
  return Array.from(out).sort();
};

interface RepeatTaskPopoverProps {
  value: RepeatTaskConfig;
  onChange: (next: RepeatTaskConfig) => void;
  compact?: boolean;
  onOpenChange?: (open: boolean) => void;
}

export const RepeatTaskPopover: React.FC<RepeatTaskPopoverProps> = ({
  value,
  onChange,
  compact = false,
  onOpenChange,
}) => {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const setOpenState = (next: boolean) => {
    setOpen(next);
    onOpenChange?.(next);
  };

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (!containerRef.current?.contains(e.target as Node)) {
        setOpenState(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setOpenState(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKey);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const toggleDay = (dayIdx: number) => {
    const exists = value.days.includes(dayIdx);
    const nextDays = exists
      ? value.days.filter((d) => d !== dayIdx)
      : [...value.days, dayIdx].sort((a, b) => a - b);
    onChange({ ...value, days: nextDays });
  };

  const hasRepeat = value.days.length > 0;
  const summaryLabel = hasRepeat
    ? value.count > 1
      ? `Lặp ${value.days.length} ngày · ${value.count}×`
      : `Lặp ${value.days.length} ngày`
    : 'Lặp';

  return (
    <div
      ref={containerRef}
      className="relative inline-flex items-center shrink-0"
      onMouseDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
    >
      <button
        type="button"
        onClick={() => setOpenState(!open)}
        aria-expanded={open}
        title="Chọn các thứ lặp lại và số lần lặp"
        className={`inline-flex items-center gap-0.5 rounded-[7px] font-medium whitespace-nowrap cursor-pointer transition tabular-nums ${
          compact ? 'px-1.5 py-0.5 text-[12.5px]' : 'px-2 py-1 text-[13.5px]'
        } ${
          hasRepeat
            ? 'bg-[#EEF2F6] text-[#3E5A7E] dark:bg-[#6488B4]/25 dark:text-[#9EC0E2] border border-[#6488B4]/45'
            : 'text-[#526071] dark:text-[#A0AEC0] hover:bg-[#EEF2F6] dark:hover:bg-[#2A323D] border border-transparent'
        }`}
      >
        <span>{summaryLabel}</span>
        <ChevronDown className="w-3.5 h-3.5 opacity-80" />
      </button>

      {open && (
        <div
          className="absolute right-0 top-full mt-1.5 z-50 w-[238px] rounded-[11px] border border-[#E2D9C8] dark:border-[#3E4654] bg-[#FFFDF8] dark:bg-[#1D222A] shadow-lg p-2.5 space-y-2.5"
          onMouseDown={(e) => e.stopPropagation()}
        >
          <div className="space-y-1">
            <div className="text-[12px] font-semibold text-[#526071] dark:text-[#A0AEC0]">
              Lặp vào các thứ
            </div>
            <div className="grid grid-cols-7 gap-1">
              {WEEKDAY_LABELS.map((lbl, idx) => {
                const active = value.days.includes(idx);
                return (
                  <button
                    key={lbl}
                    type="button"
                    onClick={() => toggleDay(idx)}
                    aria-pressed={active}
                    className={`h-7 rounded-[6px] text-[12px] font-semibold cursor-pointer transition border ${
                      active
                        ? 'bg-[#6488B4] text-white border-[#6488B4]'
                        : 'bg-[#FBF9F4] dark:bg-[#252B35] text-[#526071] dark:text-[#CBD5E1] border-[#E2E5EA] dark:border-[#333B47] hover:border-[#6488B4]/60'
                    }`}
                  >
                    {lbl}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-center justify-between gap-2 pt-1 border-t border-[#ECE6DA] dark:border-[#2E3642]">
            <label className="text-[12.5px] font-medium text-[#526071] dark:text-[#CBD5E1] whitespace-nowrap">
              Số lần lặp
            </label>
            <input
              type="number"
              min={1}
              max={52}
              value={value.count}
              onChange={(e) => {
                const raw = parseInt(e.target.value, 10);
                const nextCount = Number.isFinite(raw) ? Math.max(1, Math.min(52, raw)) : 1;
                onChange({ ...value, count: nextCount });
              }}
              className="w-16 px-2 py-0.5 rounded-[6px] border border-[#E2E5EA] dark:border-[#333B47] bg-white dark:bg-[#21262E] text-[13px] font-medium text-[#1F2937] dark:text-[#F3F4F6] text-right tabular-nums focus:outline-none focus:border-[#6488B4]"
            />
          </div>

          {hasRepeat && (
            <div className="flex items-center justify-between gap-2 pt-0.5">
              <span className="text-[11.5px] text-[#6488B4] tabular-nums">
                Tạo {value.days.length * value.count} buổi
              </span>
              <button
                type="button"
                onClick={() => onChange({ days: [], count: 1 })}
                className="text-[11.5px] text-[#7A8494] hover:text-rose-500 cursor-pointer"
              >
                Bỏ lặp
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
