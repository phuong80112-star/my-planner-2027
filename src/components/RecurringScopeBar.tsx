import React, { useEffect } from 'react';
import { Repeat, X } from 'lucide-react';
import type { TaskSeriesScope } from '../utils/taskSeries';

interface RecurringScopeBarProps {
  actionLabel: string;
  futureCount: number;
  totalCount: number;
  tone?: 'default' | 'danger';
  compact?: boolean;
  onSelect: (scope: TaskSeriesScope) => void;
  onCancel: () => void;
}

/**
 * Slim, flat inline scope selector for recurring task edits/deletes.
 * Appears right beneath the affected row/card without a blocking modal.
 */
export const RecurringScopeBar: React.FC<RecurringScopeBarProps> = ({
  actionLabel,
  futureCount,
  totalCount,
  tone = 'default',
  compact = false,
  onSelect,
  onCancel,
}) => {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onCancel();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [onCancel]);

  const isDanger = tone === 'danger';
  const primaryBtnCls = isDanger
    ? 'bg-rose-50 hover:bg-rose-100 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:hover:bg-rose-900/60 dark:text-rose-200 dark:border-rose-800/60'
    : 'bg-[#EEF2F6] hover:bg-[#E1E9F2] text-[#2F4B70] border-[#6488B4]/30 dark:bg-[#2A323D] dark:hover:bg-[#354050] dark:text-[#C5D8EE] dark:border-[#7CA0CC]/30';

  const neutralBtnCls = isDanger
    ? 'bg-[#FFFDF8] hover:bg-rose-50/70 text-[#1E2530] border-[#E2DDD2] hover:border-rose-200 dark:bg-[#21262E] dark:hover:bg-rose-950/40 dark:text-[#F3F4F6] dark:border-[#333B47]'
    : 'bg-[#FFFDF8] hover:bg-[#EEF2F6] text-[#1E2530] border-[#E2DDD2] hover:border-[#6488B4]/40 dark:bg-[#21262E] dark:hover:bg-[#2A323D] dark:text-[#F3F4F6] dark:border-[#333B47]';

  return (
    <div
      role="group"
      aria-label={actionLabel}
      onClick={(e) => e.stopPropagation()}
      onMouseDown={(e) => e.stopPropagation()}
      onPointerDown={(e) => e.stopPropagation()}
      onKeyDown={(e) => e.stopPropagation()}
      className={`w-full rounded-[10px] border border-[#6488B4]/35 dark:border-[#7CA0CC]/35 bg-[#FBF9F4] dark:bg-[#1E232B] shadow-xs flex flex-wrap items-center gap-1.5 ${
        compact ? 'px-2 py-1.5 text-[11.5px]' : 'px-2.5 py-2 text-[11.5px]'
      }`}
      style={{ fontVariantNumeric: 'tabular-nums' }}
    >
      <span className="inline-flex items-center gap-1 text-[#566170] dark:text-[#A0AEC0] font-medium mr-0.5 min-w-0">
        <Repeat className="w-3.5 h-3.5 shrink-0 text-[#6488B4]" />
        <span className="truncate">{actionLabel}:</span>
      </span>

      <div className="flex flex-wrap items-center gap-1.5 flex-1 min-w-0">
        <button
          type="button"
          onClick={() => onSelect('single')}
          className={`px-2 py-1 rounded-[7px] border font-medium leading-tight transition cursor-pointer whitespace-nowrap ${neutralBtnCls}`}
        >
          Chỉ ngày này
        </button>
        <button
          type="button"
          onClick={() => onSelect('future')}
          className={`px-2 py-1 rounded-[7px] border font-medium leading-tight transition cursor-pointer whitespace-nowrap ${neutralBtnCls}`}
          title={`Áp dụng cho ${futureCount} buổi từ ngày này trở đi`}
        >
          Từ ngày này trở đi
        </button>
        <button
          type="button"
          onClick={() => onSelect('all')}
          className={`px-2 py-1 rounded-[7px] border font-semibold leading-tight transition cursor-pointer whitespace-nowrap ${primaryBtnCls}`}
        >
          Tất cả ({totalCount} buổi)
        </button>
      </div>

      <button
        type="button"
        onClick={onCancel}
        aria-label="Hủy"
        title="Hủy (Esc)"
        className="p-1 rounded-[6px] text-[#8E8579] hover:text-[#1E2530] hover:bg-[#EEF2F6] dark:hover:bg-[#2A323D] dark:hover:text-[#F3F4F6] cursor-pointer transition shrink-0"
      >
        <X className="w-3.5 h-3.5" />
      </button>
    </div>
  );
};
