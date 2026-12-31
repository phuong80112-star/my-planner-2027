import React, { useEffect, useMemo, useState } from 'react';
import type { ActiveFocusTask, RibbonBookmark, StoreState } from '../types';
import { wCount, wStart, weekOf } from '../utils/date';
import { getItemYear } from '../utils/storage';
import {
  emptyWeeklyPlanningNote,
  isoWeekKey,
  type MatrixBucket,
  type WeeklyPlanTask,
  type WeeklyPlanningNote,
  type WeeklyPlanningNotesStore,
} from '../utils/weeklyPlanning';
import type { CrossTierJumpTarget } from '../utils/navigation';
import type { WeeklyReviewData } from '../utils/extras';
import type { MonthlyPlanningExtrasStore, YearlyGoalsExtrasStore } from '../utils/planningExtras';
import type { TaskSeriesScope } from '../utils/taskSeries';
import { WeeklyPlanningBoard, type WeeklyTaskSyncAction } from './WeeklyPlanningBoard';

interface WeeklyViewProps {
  store: StoreState;
  activeYear: number;
  onChangeActiveYear?: (year: number) => void;
  wm: number;
  onChangeWm: (m: number) => void;
  onAddWeekTask: (data: { w: number; m: number; t: string; area: string; mid: string }) => void;
  onTickWeekTask: (id: string) => void;
  onDelWeekTask: (id: string) => void;
  onPushToDaily: (id: string, date: string) => void;
  onDropWeekTask: (id: string, targetWeek: number) => void;
  planningNotes: WeeklyPlanningNotesStore;
  monthlyExtras?: MonthlyPlanningExtrasStore;
  yearlyExtras?: YearlyGoalsExtrasStore;
  onUpdatePlanningNote: (
    weekKey: string,
    updater: (prev: WeeklyPlanningNote) => WeeklyPlanningNote
  ) => void;
  onPushPlanTaskToDaily: (
    title: string,
    date: string,
    autoMit: boolean,
    matrixTag?: 'A' | 'B' | 'C' | 'D',
    syncId?: string,
    initialDone?: boolean,
    schedule?: {
      startTime?: string;
      endTime?: string;
      durationMinutes?: number;
      areaId?: string;
      linkedMonthGoalId?: string;
      linkedGoalId?: string;
      linkedActionStepId?: string;
    }
  ) => void;
  onSyncWeeklyTaskToDaily?: (action: WeeklyTaskSyncAction) => void;
  onMovePendingBetweenDates: (fromDate: string, toDate: string) => void;
  onToggleDailyTask?: (dailyId: string) => void;
  onUpdateDailyTask?: (dailyId: string, rawText: string, scope?: TaskSeriesScope) => void;
  onUpdateDailyTaskArea?: (dailyId: string, areaId: string, scope?: TaskSeriesScope) => void;
  onMoveDailyTaskDate?: (dailyId: string, targetDate: string) => void;
  onDeleteDailyTask?: (dailyId: string, scope?: TaskSeriesScope) => void;
  onDeleteWeeklyPlanTask?: (weekKey: string, bucket: MatrixBucket, item: WeeklyPlanTask) => void;
  onBatchCreateRepeatTasks?: (payload: {
    title: string;
    targetDates: string[];
    areaId?: string;
    startTime?: string;
    endTime?: string;
    durationMinutes?: number;
    linkedMonthGoalId?: string;
    linkedGoalId?: string;
    linkedActionStepId?: string;
    quadrant?: 'A' | 'B' | 'C' | 'D';
  }) => void;
  onRenameLinkedActionStep?: (stepId: string, title: string) => void;
  activeFocusTask?: ActiveFocusTask | null;
  onPinFocusTask?: (task: ActiveFocusTask) => void;
  jumpTarget?: CrossTierJumpTarget | null;
  highlightedTaskId?: string | null;
  onJumpToParent?: (target: Omit<CrossTierJumpTarget, 'nonce'>) => void;
  weeklyReviews?: Record<string, WeeklyReviewData>;
  onOpenWeeklyReview?: (weekStart: string) => void;
  onCarryOverIncomplete?: (weekStart: string) => void;
  onOpenDailyDate?: (dateStr: string) => void;
  onActiveWeekChange?: (w: number) => void;
  ribbonBookmark?: RibbonBookmark | null;
  onToggleRibbonBookmark?: (next: RibbonBookmark) => void;
  onToast?: (msg: string) => void;
}

export const WeeklyView: React.FC<WeeklyViewProps> = ({
  store,
  activeYear,
  onChangeActiveYear,
  wm,
  onChangeWm,
  planningNotes,
  monthlyExtras,
  yearlyExtras,
  onUpdatePlanningNote,
  onPushPlanTaskToDaily,
  onSyncWeeklyTaskToDaily,
  onMovePendingBetweenDates,
  onToggleDailyTask,
  onUpdateDailyTask,
  onUpdateDailyTaskArea,
  onMoveDailyTaskDate,
  onDeleteDailyTask,
  onDeleteWeeklyPlanTask,
  onBatchCreateRepeatTasks,
  onRenameLinkedActionStep,
  activeFocusTask,
  onPinFocusTask,
  jumpTarget,
  highlightedTaskId,
  onJumpToParent,
  onCarryOverIncomplete,
  onOpenDailyDate,
  onActiveWeekChange,
  ribbonBookmark,
  onToggleRibbonBookmark,
  onToast,
}) => {
  const [planWeek, setPlanWeek] = useState<number>(() => weekOf(wm, activeYear));
  const [selectedGoalId, setSelectedGoalId] = useState<string | null>(null);
  const [week7DaysStats, setWeek7DaysStats] = useState<{ total: number; done: number }>({
    total: 0,
    done: 0,
  });

  useEffect(() => {
    if (
      jumpTarget?.kind === 'weekly_task' &&
      jumpTarget.weekNum &&
      (jumpTarget.month === undefined || jumpTarget.month === wm)
    ) {
      setPlanWeek(jumpTarget.weekNum);
      setSelectedGoalId(null);
      return;
    }
    setPlanWeek(weekOf(wm, activeYear));
    setSelectedGoalId(null);
  }, [wm, activeYear, jumpTarget]);

  const monthGoals = useMemo(
    () => store.months.filter((m) => getItemYear(m) === activeYear && m.m === wm),
    [store.months, activeYear, wm]
  );

  const weeksInYear = useMemo(
    () => store.weeks.filter((w) => getItemYear(w) === activeYear),
    [store.weeks, activeYear]
  );

  const totalWeeks = Math.max(
    wCount(wm, activeYear),
    ...weeksInYear.filter((w) => w.m === wm).map((w) => w.w)
  );
  const safeWeek = Math.min(Math.max(1, planWeek), Math.max(1, totalWeeks));
  useEffect(() => {
    onActiveWeekChange?.(safeWeek);
  }, [safeWeek, onActiveWeekChange]);
  const monStr = useMemo(() => wStart(wm, safeWeek, activeYear), [wm, safeWeek, activeYear]);
  const weekKey = useMemo(() => isoWeekKey(monStr), [monStr]);
  const currentNote = planningNotes[weekKey] ?? emptyWeeklyPlanningNote();
  const isWeekSealed = week7DaysStats.total > 0 && week7DaysStats.done === week7DaysStats.total;

  const weekTransitionRef = React.useRef<HTMLDivElement | null>(null);
  const didMountWeekRef = React.useRef(false);
  useEffect(() => {
    if (!didMountWeekRef.current) {
      didMountWeekRef.current = true;
      return;
    }
    const el = weekTransitionRef.current;
    if (!el) return;
    el.classList.remove('notebook-page-transition');
    void el.offsetWidth;
    el.classList.add('notebook-page-transition');
  }, [safeWeek]);

  return (
    <div ref={weekTransitionRef} className="space-y-3">
      {/* 1. Single-row header: Weekly Planner + Month/Year + Tuần 1–5 | Wax Seal when week complete */}
      <header className="editorial-masthead-row pb-2.5 border-b border-[#E2E5EA] dark:border-[#333B47]">
        <div className="flex items-baseline gap-2.5 flex-wrap min-w-0">
          <div className="relative mr-1">
            <div
              aria-hidden="true"
              className="watercolor-wash"
              style={{ background: '#F3E6D0' }}
            />
            <h1 className="relative z-[1] editorial-masthead text-[#1E2530] dark:text-[#F3F4F6] whitespace-normal break-words">
              Weekly Planner
            </h1>
          </div>

          <select
            className="inp !w-auto !py-1.5 !px-2.5 !text-[12.5px] font-medium cursor-pointer shrink-0"
            value={wm}
            onChange={(e) => onChangeWm(+e.target.value)}
            aria-label="Chọn tháng"
          >
            {Array.from({ length: 12 }, (_, i) => (
              <option key={i + 1} value={i + 1}>
                Tháng {i + 1}
              </option>
            ))}
          </select>

          <span className="text-[12.5px] font-semibold text-[#526071] dark:text-[#A0AEC0] tabular-nums shrink-0">
            {activeYear}
          </span>

          <span
            style={{
              fontFamily: '"Playfair Display", Georgia, serif',
              fontStyle: 'italic',
              fontSize: '17px',
              lineHeight: 1,
              color: '#6488B4',
              fontVariantNumeric: 'tabular-nums',
              marginLeft: '4px',
            }}
            className="shrink-0"
          >
            W{safeWeek}
          </span>
          <nav
            className="inline-flex flex-wrap items-center gap-1.5"
            aria-label="Chọn tuần"
            style={{
              borderBottom: '3px double #EAE3D7',
              paddingBottom: '6px',
            }}
          >
            {Array.from({ length: totalWeeks }, (_, idx) => {
              const wNum = idx + 1;
              const isActive = safeWeek === wNum;
              return (
                <button
                  key={wNum}
                  type="button"
                  onClick={() => setPlanWeek(wNum)}
                  className={`px-3 py-1 rounded-full text-[12.5px] tabular-nums whitespace-nowrap shrink-0 transition cursor-pointer ${
                    isActive
                      ? 'bg-[#DCE7F3] text-[#284A70] font-semibold dark:bg-[#7CA0CC]/25 dark:text-[#DCE8F5]'
                      : 'bg-[#EEF2F6] dark:bg-[#2A323D] text-[#526071] dark:text-[#A0AEC0] font-medium hover:bg-[#E2E5EA]'
                  }`}
                >
                  Tuần {wNum}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="flex items-center gap-2 shrink-0">
        {isWeekSealed && (
          <span
            title={`Hoàn thành trọn Tuần ${safeWeek}`}
            aria-label={`Hoàn thành trọn Tuần ${safeWeek}`}
            style={{
              width: '36px',
              height: '36px',
              transform: 'rotate(-8deg)',
              borderRadius: '999px',
              border: '2px solid #B86B62',
              background: 'rgba(184, 107, 98, 0.08)',
              color: '#B86B62',
              fontSize: '11.5px',
              fontWeight: 700,
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontVariantNumeric: 'tabular-nums',
              flexShrink: 0,
            }}
          >
            W{safeWeek}
          </span>
        )}
          <svg
            aria-hidden="true"
            width="72"
            height="44"
            viewBox="0 0 72 44"
            fill="none"
            stroke="#7D6F5D"
            strokeWidth="1.35"
            strokeLinecap="round"
            strokeLinejoin="round"
            style={{ opacity: 0.34, pointerEvents: 'none', flexShrink: 0 }}
            className="hidden sm:block"
          >
            <path d="M21 22 H47 V28 A11 11 0 0 1 36 39 H32 A11 11 0 0 1 21 28 Z" />
            <path d="M47 24 H51 A4 4 0 0 1 51 32 H46.5" />
            <path d="M15 40 H53" />
            <path d="M29 18 C27 14, 31 11, 29 7" />
            <path d="M39 18 C37 14, 41 11, 39 7" />
          </svg>
        </div>
      </header>

      <WeeklyPlanningBoard
        store={store}
        activeYear={activeYear}
        wm={wm}
        weekNum={safeWeek}
        totalWeeks={totalWeeks}
        monthGoals={monthGoals}
        selectedGoalId={selectedGoalId}
        onClearSelectedGoal={() => setSelectedGoalId(null)}
        onChangeWeekNum={setPlanWeek}
        noteData={currentNote}
        allPlanningNotes={planningNotes}
        monthlyExtras={monthlyExtras}
        yearlyExtras={yearlyExtras}
        onUpdateNote={onUpdatePlanningNote}
        onPushToDaily={onPushPlanTaskToDaily}
        onSyncWeeklyTaskToDaily={onSyncWeeklyTaskToDaily}
        onMovePendingBetweenDates={onMovePendingBetweenDates}
        onToggleDailyTask={onToggleDailyTask}
        onUpdateDailyTask={onUpdateDailyTask}
        onUpdateDailyTaskArea={onUpdateDailyTaskArea}
        onMoveDailyTaskDate={onMoveDailyTaskDate}
        onDeleteDailyTask={onDeleteDailyTask}
        onDeleteWeeklyPlanTask={onDeleteWeeklyPlanTask}
        onBatchCreateRepeatTasks={onBatchCreateRepeatTasks}
        onRenameLinkedActionStep={onRenameLinkedActionStep}
        activeFocusTask={activeFocusTask}
        onPinFocusTask={onPinFocusTask}
        jumpTarget={jumpTarget}
        highlightedTaskId={highlightedTaskId}
        onJumpToParent={onJumpToParent}
        onOpenDailyDate={onOpenDailyDate}
        ribbonBookmark={ribbonBookmark}
        onToggleRibbonBookmark={onToggleRibbonBookmark}
        onWeek7DaysStatsChange={setWeek7DaysStats}
        onToast={onToast}
      />
    </div>
  );
};
