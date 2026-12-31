import React, { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import type { AreaItem } from '../types';
import { T0, dmFull } from '../utils/date';
import { inferAreaFromTitleKeywords } from '../utils/smartAutomation';
import { AreaDot } from './UiShared';

export type QuickAddDestination = 'daily' | 'weekly_inbox' | 'monthly';
export type QuickAddScheduleMode = 'fixed' | 'flexible';

export interface QuickAddTaskPayload {
  title: string;
  destination: QuickAddDestination;
  areaId: string;
  manualArea?: boolean;
  scheduleMode: QuickAddScheduleMode;
  weeklyTarget: number;
  targetDate?: string;
  targetYear?: number;
  targetMonth?: number;
  targetWeek?: number;
}

interface QuickAddTaskModalProps {
  open: boolean;
  areas: AreaItem[];
  activeTab: number;
  activeYear: number;
  activeMonth: number;
  activeWeek: number;
  dailyDate: string;
  onClose: () => void;
  onSubmit: (payload: QuickAddTaskPayload) => void;
}

const TARGET_OPTIONS = [1, 2, 3, 4, 5, 6, 7];

function resolveContextTarget(props: {
  activeTab: number;
  activeYear: number;
  activeMonth: number;
  activeWeek: number;
  dailyDate: string;
}): {
  destination: QuickAddDestination;
  targetDate: string;
  targetYear: number;
  targetMonth: number;
  targetWeek: number;
  label: string;
} {
  const today = T0();
  if (props.activeTab === 3) {
    const d = props.dailyDate || today;
    return {
      destination: 'daily',
      targetDate: d,
      targetYear: props.activeYear,
      targetMonth: props.activeMonth,
      targetWeek: props.activeWeek,
      label: d === today ? `Daily · Hôm nay (${dmFull(d)})` : `Daily · ${dmFull(d)}`,
    };
  }
  if (props.activeTab === 2) {
    return {
      destination: 'weekly_inbox',
      targetDate: today,
      targetYear: props.activeYear,
      targetMonth: props.activeMonth,
      targetWeek: props.activeWeek,
      label: `Weekly · Tuần ${props.activeWeek} (T${props.activeMonth}/${props.activeYear})`,
    };
  }
  if (props.activeTab === 1) {
    return {
      destination: 'monthly',
      targetDate: today,
      targetYear: props.activeYear,
      targetMonth: props.activeMonth,
      targetWeek: props.activeWeek,
      label: `Monthly Goals · Tháng ${props.activeMonth}/${props.activeYear}`,
    };
  }
  return {
    destination: 'daily',
    targetDate: today,
    targetYear: props.activeYear,
    targetMonth: props.activeMonth,
    targetWeek: props.activeWeek,
    label: `Hôm nay (${dmFull(today)})`,
  };
}

export const QuickAddTaskModal: React.FC<QuickAddTaskModalProps> = ({
  open,
  areas,
  activeTab,
  activeYear,
  activeMonth,
  activeWeek,
  dailyDate,
  onClose,
  onSubmit,
}) => {
  const [title, setTitle] = useState('');
  const [areaId, setAreaId] = useState<string>(() => areas[0]?.id || 'work');
  const [hasManualArea, setHasManualArea] = useState<boolean>(false);
  const [scheduleMode, setScheduleMode] = useState<QuickAddScheduleMode>('fixed');
  const [weeklyTarget, setWeeklyTarget] = useState<number>(3);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const contextTarget = resolveContextTarget({
    activeTab,
    activeYear,
    activeMonth,
    activeWeek,
    dailyDate,
  });

  useEffect(() => {
    if (!open) return;
    setTitle('');
    setAreaId(areas[0]?.id || 'work');
    setHasManualArea(false);
    setScheduleMode('fixed');
    setWeeklyTarget(3);
    const raf = window.requestAnimationFrame(() => {
      inputRef.current?.focus();
    });
    return () => window.cancelAnimationFrame(raf);
  }, [open, areas]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const isMonthly = contextTarget.destination === 'monthly';

  const effectiveAreaId = hasManualArea
    ? areaId || areas[0]?.id || 'work'
    : inferAreaFromTitleKeywords(title, areas, areas[0]?.id || 'work');

  const handleSave = (e?: React.FormEvent) => {
    e?.preventDefault();
    const clean = title.trim();
    if (!clean) return;
    onSubmit({
      title: clean,
      destination: contextTarget.destination,
      areaId: effectiveAreaId,
      manualArea: hasManualArea,
      scheduleMode: isMonthly ? 'fixed' : scheduleMode,
      weeklyTarget,
      targetDate: contextTarget.targetDate,
      targetYear: contextTarget.targetYear,
      targetMonth: contextTarget.targetMonth,
      targetWeek: contextTarget.targetWeek,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-[2px] p-4"
      onClick={onClose}
    >
      <form
        onSubmit={handleSave}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-2xl border border-[#E2E5EA] dark:border-[#333B47] bg-[#FFFFFF] dark:bg-[#21262E] p-5 shadow-2xl space-y-4"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <h3 className="text-lg font-semibold font-serif italic text-[#1F2937] dark:text-[#F3F4F6] whitespace-nowrap">
              {isMonthly ? 'Thêm mục tiêu nhanh' : 'Thêm việc nhanh'}
            </h3>
            <span className="px-2 py-0.5 rounded-full bg-[#EEF2F6] dark:bg-[#2A323D] text-[11px] font-medium text-[#3E5A7E] dark:text-[#9EC0E2] truncate tabular-nums">
              {contextTarget.label}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="w-7 h-7 rounded-full flex items-center justify-center text-[#526071] dark:text-[#A0AEC0] hover:bg-[#EEF2F6] dark:hover:bg-[#2A323D] cursor-pointer transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tên việc / mục tiêu */}
        <div className="space-y-1.5">
          <input
            ref={inputRef}
            type="text"
            autoFocus
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={
              isMonthly
                ? `Mục tiêu tháng ${contextTarget.targetMonth}, nhấn Enter để lưu...`
                : 'Gõ tên việc (vd: 9:00 Họp nhóm), nhấn Enter để lưu...'
            }
            className="inp w-full !py-2 !px-3 !text-sm bg-[#F7F5F0]/60 dark:bg-[#181C22]/60 border-[#E2E5EA] dark:border-[#333B47] focus:border-[#6488B4]"
          />
        </div>

        {/* Lĩnh vực */}
        <div className="space-y-1.5">
          <label className="text-xs font-medium text-[#526071] dark:text-[#A0AEC0]">
            Lĩnh vực
          </label>
          <div className="flex flex-wrap gap-1.5">
            {areas.map((a) => {
              const active = effectiveAreaId === a.id;
              return (
                <button
                  key={a.id}
                  type="button"
                  onClick={() => {
                    setAreaId(a.id);
                    setHasManualArea(true);
                  }}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium border cursor-pointer transition-colors ${
                    active
                      ? 'bg-[#E6EEF7] dark:bg-[#7CA0CC]/20 border-[#6488B4] text-[#3E5A7E] dark:text-[#9EC0E2]'
                      : 'bg-[#F7F5F0] dark:bg-[#181C22] border-[#E2E5EA] dark:border-[#333B47] text-[#526071] dark:text-[#A0AEC0] hover:border-[#6488B4]/50'
                  }`}
                >
                  <AreaDot areas={areas} areaId={a.id} />
                  <span>{a.n}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Chế độ tần suất (chỉ hiện cho Daily / Weekly) */}
        {!isMonthly && (
          <div className="space-y-2">
            <label className="text-xs font-medium text-[#526071] dark:text-[#A0AEC0]">
              Chế độ
            </label>
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  { key: 'fixed', label: 'Cố định' },
                  { key: 'flexible', label: 'Linh hoạt (N lần/tuần)' },
                ] as const
              ).map((opt) => {
                const active = scheduleMode === opt.key;
                return (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => setScheduleMode(opt.key)}
                    className={`px-3 py-1.5 rounded-xl text-xs border text-center cursor-pointer transition-colors ${
                      active
                        ? 'bg-[#DCE7F3] border-[#B8CCE3] text-[#284A70] font-semibold dark:bg-[#7CA0CC]/25 dark:border-[#7CA0CC]/45 dark:text-[#DCE8F5]'
                        : 'bg-[#EEF2F6] dark:bg-[#2A323D] border-[#E2E5EA] dark:border-[#333B47] font-medium text-[#526071] dark:text-[#A0AEC0] hover:border-[#6488B4]/60'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>

            {scheduleMode === 'flexible' && (
              <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#EEF2F6] dark:bg-[#2A323D] border border-[#E2E5EA] dark:border-[#333B47]">
                <span className="text-[11px] font-medium text-[#526071] dark:text-[#A0AEC0]">
                  Số lần mỗi tuần
                </span>
                <div className="flex items-center gap-1">
                  {TARGET_OPTIONS.map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setWeeklyTarget(n)}
                      className={`w-6 h-6 rounded-full text-[11px] font-semibold tabular-nums cursor-pointer transition-colors ${
                        weeklyTarget === n
                          ? 'bg-[#DCE7F3] text-[#284A70] dark:bg-[#7CA0CC]/25 dark:text-[#DCE8F5]'
                          : 'bg-[#FFFFFF] dark:bg-[#21262E] text-[#526071] dark:text-[#A0AEC0] hover:text-[#284A70]'
                      }`}
                    >
                      {n}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        <div className="flex items-center justify-between gap-2 pt-1">
          <span className="text-[11px] text-[#526071]/75 dark:text-[#A0AEC0]/75">
            Nhấn Enter để lưu ngay
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 rounded-full border border-[#E2E5EA] dark:border-[#333B47] bg-[#F7F5F0] dark:bg-[#181C22] text-xs font-medium text-[#526071] dark:text-[#A0AEC0] hover:text-[#1F2937] cursor-pointer transition-colors"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={!title.trim()}
              className="px-4 py-2 rounded-full bg-[#6488B4] hover:bg-[#52739C] disabled:opacity-45 text-white text-xs font-medium cursor-pointer transition-colors shadow-xs"
            >
              {isMonthly ? 'Lưu mục tiêu' : 'Lưu việc'}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
};
