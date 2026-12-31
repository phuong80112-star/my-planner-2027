import React, { useMemo } from 'react';
import type { StoreState } from '../types';
import { T0 } from '../utils/date';
import { getItemYear } from '../utils/storage';
import type { YearlyGoalsExtrasStore } from '../utils/planningExtras';
import type { CrossTierJumpTarget } from '../utils/navigation';
import { AreaDot } from './UiShared';

interface CountdownItem {
  key: string;
  goalId: string;
  year: number;
  areaId: string;
  title: string;
  dueDate: string;
  daysLeft: number;
  isMilestone: boolean;
  parentTitle?: string;
}

interface GoalCountdownStripProps {
  store: StoreState;
  yearlyExtras?: YearlyGoalsExtrasStore;
  onSelectGoal?: (target: Omit<CrossTierJumpTarget, 'nonce'>) => void;
  className?: string;
}

const MS_PER_DAY = 86_400_000;

const parseLocalDateMs = (iso: string | undefined): number | null => {
  if (!iso || typeof iso !== 'string') return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
  if (!m) return null;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  const dt = new Date(y, mo - 1, d);
  if (dt.getFullYear() !== y || dt.getMonth() !== mo - 1 || dt.getDate() !== d) {
    return null;
  }
  return dt.getTime();
};

export const GoalCountdownStrip: React.FC<GoalCountdownStripProps> = ({
  store,
  yearlyExtras,
  onSelectGoal,
  className = '',
}) => {
  const todayStr = T0();

  const items = useMemo<CountdownItem[]>(() => {
    if (!yearlyExtras) return [];
    const todayMs = parseLocalDateMs(todayStr);
    if (todayMs === null) return [];

    const out: CountdownItem[] = [];
    for (const y of store.years) {
      const yr = getItemYear(y);
      const meta = yearlyExtras[String(yr)]?.byGoalId?.[y.id];
      if (!meta || meta.status === 'done') continue;

      const goalDueMs = parseLocalDateMs(meta.deadline);
      if (goalDueMs !== null && meta.deadline) {
        const diff = Math.round((goalDueMs - todayMs) / MS_PER_DAY);
        if (diff >= 0) {
          out.push({
            key: `goal-${y.id}`,
            goalId: y.id,
            year: yr,
            areaId: y.area,
            title: y.t,
            dueDate: meta.deadline,
            daysLeft: diff,
            isMilestone: false,
          });
        }
      }

      if (Array.isArray(meta.milestones)) {
        for (const ms of meta.milestones) {
          if (ms.done || !ms.dueDate) continue;
          const msDueMs = parseLocalDateMs(ms.dueDate);
          if (msDueMs === null) continue;
          const diff = Math.round((msDueMs - todayMs) / MS_PER_DAY);
          if (diff >= 0) {
            out.push({
              key: `ms-${y.id}-${ms.id}`,
              goalId: y.id,
              year: yr,
              areaId: y.area,
              title: ms.text,
              dueDate: ms.dueDate,
              daysLeft: diff,
              isMilestone: true,
              parentTitle: y.t,
            });
          }
        }
      }
    }

    out.sort((a, b) => {
      if (a.daysLeft !== b.daysLeft) return a.daysLeft - b.daysLeft;
      if (a.isMilestone !== b.isMilestone) return a.isMilestone ? 1 : -1;
      return a.title.localeCompare(b.title, 'vi');
    });

    return out.slice(0, 3);
  }, [store.years, yearlyExtras, todayStr]);

  if (items.length === 0) return null;

  return (
    <div
      className={`flex flex-wrap items-center gap-2 max-w-full min-w-0 ${className}`}
      aria-label="Mốc thời hạn mục tiêu sắp tới"
    >
      {items.map((item) => {
        const dayLabel = item.daysLeft === 0 ? 'Hôm nay' : `Còn ${item.daysLeft} ngày`;
        const tooltipParts = [
          `${dayLabel} (${item.dueDate.slice(8)}/${item.dueDate.slice(5, 7)}/${item.dueDate.slice(0, 4)})`,
          item.title,
        ];
        if (item.isMilestone && item.parentTitle) {
          tooltipParts.push(`Thuộc: ${item.parentTitle}`);
        }
        return (
          <button
            key={item.key}
            type="button"
            onClick={() =>
              onSelectGoal?.({
                kind: 'year_goal',
                id: item.goalId,
                year: item.year,
              })
            }
            title={tooltipParts.join(' · ')}
            className="min-h-[34px] py-1.5 px-3 rounded-full inline-flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[13px] leading-snug text-left bg-[#EEF2F6] dark:bg-[#2A323D] border border-[#E2E5EA] dark:border-[#333B47] text-[#526071] dark:text-[#CBD5E1] hover:border-[#6488B4] hover:text-[#1F2937] dark:hover:text-[#F3F4F6] tabular-nums whitespace-normal break-words max-w-full cursor-pointer transition-colors"
          >
            <AreaDot areas={store.areas} areaId={item.areaId} />
            <span className="font-medium shrink-0">{dayLabel}</span>
            <span aria-hidden="true" className="opacity-55 shrink-0">
              ·
            </span>
            <span className="min-w-0 break-words">{item.title}</span>
          </button>
        );
      })}
    </div>
  );
};
