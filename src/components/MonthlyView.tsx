import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Camera,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  MoreHorizontal,
  Pencil,
  SkipForward,
  Trash2,
} from 'lucide-react';
import type {
  ActiveFocusTask,
  GoalMoment,
  MonthGoal,
  MonthGoalSubtask,
  StoreState,
  TrackingMode,
} from '../types';
import {
  P2,
  T0,
  addDays,
  countDoneInYear,
  dayDiff,
  daysInMonth,
  dm,
  extractDetectedDueDate,
  extractMonthFromDueDate,
  parseStepContent,
  toIsoDateValue,
  uid,
  wCount,
  wStart,
  weekOf,
} from '../utils/date';
import { getArea, getItemYear, getVisionForYear, yPct } from '../utils/storage';
import {
  buildMoodColorBackground,
  getEffectiveMoodForDate,
  type MoodStore,
} from '../utils/mood';
import {
  TRACKING_MODE_LABELS,
  calcMonthGoalProgress,
  getMonthTrackingMode,
  type GoalProgressResult,
} from '../utils/tracking';
import { isoWeekKey, type WeeklyPlanningNotesStore } from '../utils/weeklyPlanning';
import {
  fixGoalTitleTypo,
  formatAssignedWeekKey,
  monthKeyOf,
  type MonthlyFocusItem,
  type MonthlyPlanningExtra,
  type MonthlyPlanningExtrasStore,
  type QuarterKey,
  type YearMilestone,
  type YearlyGoalsExtra,
  type YearlyGoalsExtrasStore,
} from '../utils/planningExtras';
import {
  cleanDisplayTitle,
  getMonthItems,
  isBulletAlreadyInSubtasks,
  shiftDueDateToMonth,
  type UnifiedMonthItem,
} from '../utils/monthItems';
import type { CrossTierJumpTarget } from '../utils/navigation';
import { collectActionStepTaskStats } from '../utils/smartAutomation';
import {
  AreaDot,
  ParentBreadcrumb,
  SHARED_CARD_SURFACE,
  SegmentedProgressBar,
  sharedCardBorderClass,
} from './UiShared';
import {
  clearDraft,
  readDraft,
  readDraftsByPrefix,
  writeDraft,
} from '../utils/drafts';
import { MomentPinModal } from './MomentPinModal';
import { InlineDueDateChip } from './InlineDueDateChip';

interface MonthlyViewProps {
  store: StoreState;
  activeYear: number;
  onChangeActiveYear: (y: number) => void;
  onAddMonthGoal: (data: {
    m: number;
    t: string;
    area: string;
    yid: string;
    linkedGoalId?: string;
    due: string;
    coverImage?: string;
    sourceActionId?: string;
    createdFromActionPlan?: boolean;
  }) => void;
  onTickMonthGoal: (id: string) => void;
  onEditMonthGoal: (id: string) => void;
  onDupMonthGoal: (id: string) => void;
  onNextMonthGoal: (id: string) => void;
  onDelMonthGoal: (id: string) => void;
  onPushToWeek: (id: string, taskTitle: string) => void;
  onPushFocusGoalToWeek: (month: number, taskTitle: string, area: string, yid: string) => void;
  onDropMonthGoal: (id: string, targetMonth: number) => void;
  onUpdateMonthGoalDue?: (id: string, due: string | undefined) => void;
  onUpdateMonthGoalNextStep: (id: string, nextStep: string) => void;
  onUpdateMonthGoalTracking?: (
    id: string,
    patch: Partial<Pick<MonthGoal, 'trackingMode' | 'metricCurrent' | 'metricTarget' | 'metricUnit' | 'linkedHabitIds' | 'lastTouchedAt'>>,
    counterDelta?: number
  ) => void;
  onUpdateMonthGoalAssignedWeeks?: (id: string, assignedWeeks: string[]) => void;
  onUpdateFocusAssignedWeeks?: (monthKey: string, fgId: string, assignedWeeks: string[]) => void;
  onUpdateYearMilestone?: (
    goalId: string,
    stepId: string,
    updater: (prev: YearMilestone) => YearMilestone
  ) => void;
  onDeleteYearMilestone?: (goalId: string, stepId: string) => void;
  onUpdateMonthGoalSubtasks?: (id: string, subtasks: MonthGoalSubtask[]) => void;
  onUpdateMonthGoalCover?: (id: string, coverImage: string) => void;
  onUpdateMonthGoalMoments?: (id: string, moments: GoalMoment[]) => void;
  onPushNextStepToWeeklyInbox?: (
    month: number,
    text: string,
    monthGoalId: string,
    actionStepId?: string
  ) => void;
  onPushOverdueToCurrentWeek: (targetMonth: number) => void;
  activeMonth: number;
  onChangeActiveMonth: (m: number) => void;
  monthlyExtras: MonthlyPlanningExtrasStore;
  yearlyExtra?: YearlyGoalsExtra;
  yearlyExtras?: YearlyGoalsExtrasStore;
  weeklyPlanningNotes: WeeklyPlanningNotesStore;
  onUpdateMonthlyExtra: (
    monthKey: string,
    updater: (prev: MonthlyPlanningExtra) => MonthlyPlanningExtra
  ) => void;
  activeFocusTask?: ActiveFocusTask | null;
  onPinFocusTask?: (task: ActiveFocusTask) => void;
  jumpTarget?: CrossTierJumpTarget | null;
  highlightedGoalId?: string | null;
  onJumpToParent?: (target: Omit<CrossTierJumpTarget, 'nonce'>) => void;
  monthlyMoodColors?: Record<number, string | null>;
  moodStore?: MoodStore;
  onOpenDailyDate?: (dateStr: string) => void;
}

const hexToRgba = (hex: string, alpha: number): string => {
  const clean = hex.replace('#', '').trim();
  if (clean.length !== 6) return `rgba(255, 255, 255, ${alpha})`;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) {
    return `rgba(255, 255, 255, ${alpha})`;
  }
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
};

type UnifiedGoalItem = UnifiedMonthItem;

const ProgressRing: React.FC<{ pct: number; color: string }> = ({ pct, color }) => {
  const safePct = Math.max(0, Math.min(100, Math.round(pct)));
  const gradId = React.useId();
  const r = 14;
  const c = 2 * Math.PI * r;
  const offset = c * (1 - safePct / 100);
  const ringColor = color || '#6488B4';
  return (
    <div
      className="relative inline-flex items-center justify-center shrink-0"
      style={{
        width: '34px',
        height: '34px',
        borderRadius: '999px',
        background:
          'radial-gradient(circle at 75% 22%, rgba(255, 255, 255, 0.55), transparent 60%)',
        ...(safePct === 100
          ? {
              boxShadow: `0 0 0 4px color-mix(in srgb, ${ringColor} 12%, transparent)`,
            }
          : {}),
      }}
      aria-label={`${safePct}% hoàn thành`}
    >
      <svg width="34" height="34" viewBox="0 0 34 34" className="block -rotate-90">
        <defs>
          <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={ringColor} />
            <stop
              offset="100%"
              stopColor={ringColor}
              style={{ stopColor: `color-mix(in srgb, ${ringColor} 86%, #FFFFFF)` }}
            />
          </linearGradient>
        </defs>
        <circle
          cx="17"
          cy="17"
          r={r}
          fill="none"
          strokeWidth="2.8"
          className="stroke-[#E6EBF1] dark:stroke-[#333B47]"
        />
        <circle
          cx="17"
          cy="17"
          r={r}
          fill="none"
          stroke={`url(#${gradId})`}
          strokeWidth="2.8"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={offset}
          style={{ transition: 'stroke-dashoffset 0.35s ease' }}
        />
      </svg>
      <span
        style={{
          fontSize: '10.5px',
          fontVariantNumeric: 'tabular-nums',
        }}
        className="absolute inset-0 flex items-center justify-center font-semibold text-[#334155] dark:text-[#CBD5E1] leading-none pointer-events-none"
      >
        {safePct}
      </span>
    </div>
  );
};

export const MonthlyView: React.FC<MonthlyViewProps> = ({
  store,
  activeYear,
  onChangeActiveYear,
  onAddMonthGoal,
  onTickMonthGoal,
  onEditMonthGoal,
  onDupMonthGoal,
  onNextMonthGoal,
  onDelMonthGoal,
  onPushToWeek,
  onPushFocusGoalToWeek,
  onDropMonthGoal,
  onUpdateMonthGoalDue,
  onUpdateMonthGoalNextStep,
  onUpdateMonthGoalTracking,
  onUpdateYearMilestone,
  onDeleteYearMilestone,
  onUpdateMonthGoalSubtasks,
  onUpdateMonthGoalCover,
  onUpdateMonthGoalMoments,
  onPushNextStepToWeeklyInbox,
  onPushOverdueToCurrentWeek,
  activeMonth,
  onChangeActiveMonth,
  monthlyExtras,
  yearlyExtra,
  yearlyExtras,
  weeklyPlanningNotes,
  onUpdateMonthlyExtra,
  activeFocusTask,
  onPinFocusTask,
  jumpTarget,
  highlightedGoalId,
  onJumpToParent,
  monthlyMoodColors,
  moodStore,
  onOpenDailyDate,
}) => {
  const [filterArea, setFilterArea] = useState<string>('all');
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [stepInputs, setStepInputs] = useState<Record<string, string>>(() =>
    readDraftsByPrefix('draft:actionStep:')
  );
  const [suggestionsExpanded, setSuggestionsExpanded] = useState<boolean>(true);
  const [othersOpen, setOthersOpen] = useState<boolean>(false);
  const [yearOverviewOpen, setYearOverviewOpen] = useState<boolean>(true);
  const [showAllReflections, setShowAllReflections] = useState<boolean>(false);
  const [dragOverMonth, setDragOverMonth] = useState<number | null>(null);
  const [momentTarget, setMomentTarget] = useState<{
    kind: 'month' | 'focus' | 'action';
    id: string;
    goalId?: string;
  } | null>(null);
  const [monthlySearchQuery, setMonthlySearchQuery] = useState<string>('');
  const [editingActionId, setEditingActionId] = useState<string | null>(null);
  const [editingActionText, setEditingActionText] = useState<string>('');
  const actionCancelEditRef = useRef<boolean>(false);
  const [editingSubtaskKey, setEditingSubtaskKey] = useState<string | null>(null);
  const [editingSubtaskText, setEditingSubtaskText] = useState<string>('');
  const subtaskCancelEditRef = useRef<boolean>(false);
  const draggingSubtaskRef = useRef<{
    itemId: string;
    subtaskId: string;
    fromWeek: number;
  } | null>(null);
  const [dragOverWeekCol, setDragOverWeekCol] = useState<string | null>(null);

  // Quick-add single-line state (restored from sessionStorage draft)
  const monthlyGoalDraftKey = `draft:monthlyGoal:${activeYear}:${activeMonth}`;
  const [addTitle, setAddTitle] = useState<string>(() =>
    readDraft(`draft:monthlyGoal:${activeYear}:${activeMonth}`)
  );
  const [inkStampedIds, setInkStampedIds] = useState<Record<string, number>>({});
  const prevItemDoneRef = useRef<Record<string, boolean> | null>(null);

  useEffect(() => {
    setMonthlySearchQuery('');
  }, []);

  useEffect(() => {
    setAddTitle(readDraft(`draft:monthlyGoal:${activeYear}:${activeMonth}`));
    setShowAllReflections(false);
  }, [activeYear, activeMonth]);

  const monthReflections = useMemo(() => {
    const prefix = `${activeYear}-${P2(activeMonth)}-`;
    const list: Array<{
      dateKey: string;
      ddmm: string;
      text: string;
      moodBg?: string;
      moodLabel?: string;
    }> = [];
    for (const [dateKey, rawText] of Object.entries(store.refl || {})) {
      if (!dateKey.startsWith(prefix) || !/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) continue;
      const trimmed = typeof rawText === 'string' ? rawText.trim() : '';
      if (!trimmed) continue;
      const dayPart = dateKey.slice(8, 10);
      const monthPart = dateKey.slice(5, 7);
      const mood = moodStore
        ? getEffectiveMoodForDate(dateKey, moodStore, store.habits)
        : null;
      const moodBg =
        mood?.selectedItems && mood.selectedItems.length > 0
          ? buildMoodColorBackground(mood.selectedItems)
          : mood?.color || undefined;
      list.push({
        dateKey,
        ddmm: `${dayPart}/${monthPart}`,
        text: rawText,
        moodBg,
        moodLabel: mood?.label || undefined,
      });
    }
    list.sort((a, b) => b.dateKey.localeCompare(a.dateKey));
    return list;
  }, [activeMonth, activeYear, moodStore, store.habits, store.refl]);

  const menuContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (openMenuId && menuContainerRef.current && !menuContainerRef.current.contains(target)) {
        setOpenMenuId(null);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpenMenuId(null);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [openMenuId]);

  const activeArea =
    filterArea !== 'all' && !store.areas.some((a) => a.id === filterArea) ? 'all' : filterArea;
  const monthKey = monthKeyOf(activeYear, activeMonth);
  const today = T0();

  const monthsForYear = useMemo(
    () => store.months.filter((m) => getItemYear(m) === activeYear),
    [store.months, activeYear]
  );

  const yearsForYear = useMemo(
    () => store.years.filter((y) => getItemYear(y) === activeYear),
    [store.years, activeYear]
  );

  const yearGoalMap = useMemo(() => {
    const map = new Map<string, (typeof store.years)[number]>();
    store.years.forEach((y) => map.set(y.id, y));
    return map;
  }, [store.years]);

  const effectiveYearlyExtras = useMemo<YearlyGoalsExtrasStore>(() => {
    if (yearlyExtras) return yearlyExtras;
    return yearlyExtra ? { [String(activeYear)]: yearlyExtra } : {};
  }, [yearlyExtras, yearlyExtra, activeYear]);

  // Single Source of Truth shared with 12-month overview & Weekly Planner
  const buildUnifiedForMonth = (mNum: number, ignoreAreaFilter = false): UnifiedGoalItem[] =>
    getMonthItems({
      store,
      year: activeYear,
      month: mNum,
      yearlyExtras: effectiveYearlyExtras,
      monthlyExtras,
      weeklyPlanningNotes,
      areaFilter: ignoreAreaFilter ? 'all' : activeArea,
    });

  // Compute all 12 months once using the EXACT same getMonthItems selector
  const allYearItemsByMonth = useMemo(() => {
    const byMonth: Record<number, UnifiedGoalItem[]> = {};
    let total = 0;
    let done = 0;
    for (let n = 1; n <= 12; n++) {
      const items = getMonthItems({
        store,
        year: activeYear,
        month: n,
        yearlyExtras: effectiveYearlyExtras,
        monthlyExtras,
        weeklyPlanningNotes,
        areaFilter: 'all',
      });
      byMonth[n] = items;
      total += items.length;
      done += items.filter((it) => it.done || it.pct === 100).length;
    }
    return { byMonth, total, done };
  }, [activeYear, effectiveYearlyExtras, monthlyExtras, store, weeklyPlanningNotes]);

  useEffect(() => {
    const nextMap: Record<string, boolean> = {};
    const newlyCompleted: string[] = [];
    for (let n = 1; n <= 12; n++) {
      for (const it of allYearItemsByMonth.byMonth[n] || []) {
        const isComp = Boolean(it.done || it.pct === 100);
        nextMap[it.id] = isComp;
        if (prevItemDoneRef.current && !prevItemDoneRef.current[it.id] && isComp) {
          newlyCompleted.push(it.id);
        }
      }
    }
    prevItemDoneRef.current = nextMap;
    if (newlyCompleted.length > 0) {
      const stamp = Date.now();
      setInkStampedIds((prev) => {
        const updated = { ...prev };
        newlyCompleted.forEach((id) => {
          updated[id] = stamp;
        });
        return updated;
      });
    }
  }, [allYearItemsByMonth]);

  const yearGoalAccentMap = useMemo(() => {
    const palette = ['#6488B4', '#C29B61', '#7B9E87', '#C48B9F', '#8E86B8', '#CF9572'];
    const map = new Map<string, string>();
    let order = 0;
    const byGoal = yearlyExtra?.byGoalId;
    store.areas.forEach((areaItem) => {
      const inArea = yearsForYear.filter((g) => getArea(store.areas, g.area).id === areaItem.id);
      const activeG = inArea.filter((g) => byGoal?.[g.id]?.status !== 'paused');
      const pausedG = inArea.filter((g) => byGoal?.[g.id]?.status === 'paused');
      [...activeG, ...pausedG].forEach((g) => {
        const custom = byGoal?.[g.id]?.accentColor;
        map.set(g.id, custom || palette[order % palette.length]);
        order++;
      });
    });
    return map;
  }, [store.areas, yearsForYear, yearlyExtra]);

  const totalMonthItemsCount = (allYearItemsByMonth.byMonth[activeMonth] || []).length;
  const showAreaFilterChips = totalMonthItemsCount >= 5;

  useEffect(() => {
    if (!showAreaFilterChips && activeArea !== 'all') {
      setFilterArea('all');
    }
  }, [showAreaFilterChips, activeArea]);

  const activeItems = useMemo(() => {
    const base = allYearItemsByMonth.byMonth[activeMonth] || [];
    if (!showAreaFilterChips || activeArea === 'all') return base;
    return base.filter((it) => getArea(store.areas, it.areaId).id === activeArea);
  }, [allYearItemsByMonth, activeMonth, activeArea, showAreaFilterChips, store.areas]);

  const actionStepStats = useMemo(
    () => collectActionStepTaskStats(store.daily, weeklyPlanningNotes),
    [store.daily, weeklyPlanningNotes]
  );

  // Header summary stats (concise 1 line)
  const filteredYearGoals = useMemo(
    () => yearsForYear.filter((y) => activeArea === 'all' || getArea(store.areas, y.area).id === activeArea),
    [activeArea, store.areas, yearsForYear]
  );
  const yearProg = filteredYearGoals.length
    ? Math.round(
        filteredYearGoals.reduce((sum, y) => sum + yPct(store, y.id), 0) / filteredYearGoals.length
      )
    : 0;

  const activeDoneCount = activeItems.filter((item) => item.pct === 100 || item.done).length;
  const activeTotalCount = activeItems.length;

  const soonCount = useMemo(() => {
    return monthsForYear.filter((m) => {
      if (activeArea !== 'all' && getArea(store.areas, m.area).id !== activeArea) return false;
      const prog = calcMonthGoalProgress(store, m, weeklyPlanningNotes);
      if (!m.due || prog.pct >= 100) return false;
      const d = dayDiff(today, m.due);
      return d >= 0 && d <= 7;
    }).length;
  }, [activeArea, monthsForYear, store, today, weeklyPlanningNotes]);

  // Gentle overdue detection for the active month (goals past due or unfinished tasks from earlier weeks)
  const curWeekNum = weekOf(activeMonth, activeYear);
  const overdueStats = useMemo(() => {
    const overdueGoals = monthsForYear.filter(
      (m) => m.m === activeMonth && !m.done && m.due && dayDiff(today, m.due) < 0
    ).length;
    const overdueWeeks = store.weeks.filter(
      (w) => getItemYear(w) === activeYear && w.m === activeMonth && !w.done && w.w < curWeekNum
    ).length;
    return {
      overdueGoals,
      overdueWeeks,
      total: overdueGoals + overdueWeeks,
    };
  }, [activeMonth, activeYear, curWeekNum, monthsForYear, store.weeks, today]);

  const activeQuarter: QuarterKey =
    activeMonth <= 3 ? 'Q1' : activeMonth <= 6 ? 'Q2' : activeMonth <= 9 ? 'Q3' : 'Q4';

  const visionForYear = useMemo(
    () => getVisionForYear(store, activeYear),
    [store, activeYear]
  );

  const quarterSuggestions = useMemo(() => {
    const existingActionIds = new Set(
      monthsForYear
        .filter((m) => m.m === activeMonth && m.sourceActionId)
        .map((m) => m.sourceActionId as string)
    );
    const out: Array<{
      stepId: string;
      stepText: string;
      dueDate?: string;
      yearGoalId: string;
      yearGoalTitle: string;
      areaId: string;
      coverImage?: string;
    }> = [];

    for (const y of yearsForYear) {
      const meta = yearlyExtra?.byGoalId?.[y.id];
      if (!meta || meta.status === 'done') continue;
      if (!Array.isArray(meta.quarters) || !meta.quarters.includes(activeQuarter)) continue;
      const linkedVisionImg =
        visionForYear.find((v) => v.linkedGoalId === y.id && v.img && v.img.trim())?.img || '';
      const coverImage = meta.coverImage || linkedVisionImg || undefined;

      for (const ms of meta.milestones || []) {
        if (ms.done) continue;
        if (existingActionIds.has(ms.id)) continue;
        // Skip steps that already have a dueDate (they appear automatically in their due month)
        if (ms.dueDate && extractMonthFromDueDate(ms.dueDate, 1, activeYear).hasDueDate) continue;
        out.push({
          stepId: ms.id,
          stepText: ms.text,
          dueDate: ms.dueDate,
          yearGoalId: y.id,
          yearGoalTitle: y.t,
          areaId: y.area,
          coverImage,
        });
      }
    }
    return out;
  }, [activeMonth, activeQuarter, activeYear, monthsForYear, visionForYear, yearlyExtra, yearsForYear]);

  const filteredActiveItems = monthlySearchQuery ? activeItems : activeItems;
  const topThreeGoals = filteredActiveItems.slice(0, 3);
  const otherGoals = filteredActiveItems.slice(3);

  useEffect(() => {
    if (jumpTarget?.kind !== 'month_goal' || !jumpTarget.id) return;
    setMonthlySearchQuery('');
    if (activeArea !== 'all') {
      const targetGoal = store.months.find((m) => m.id === jumpTarget.id);
      if (targetGoal && getArea(store.areas, targetGoal.area).id !== activeArea) {
        setFilterArea('all');
      }
    }
    if (otherGoals.some((g) => g.id === jumpTarget.id)) {
      setOthersOpen(true);
    }
    const timer = window.setTimeout(() => {
      document.getElementById(`month-goal-${jumpTarget.id}`)?.scrollIntoView({
        behavior: 'smooth',
        block: 'center',
      });
    }, 80);
    return () => window.clearTimeout(timer);
  }, [jumpTarget, activeArea, otherGoals, store.areas, store.months]);

  const handleSelectMonth = (m: number) => {
    onChangeActiveMonth(m);
    setOpenMenuId(null);
    setOthersOpen(false);
  };

  const handleAddSubmit = () => {
    const t = addTitle.trim();
    if (!t) return;
    const { cleanedText, detectedDueDate } = extractDetectedDueDate(t, today);
    const resolvedArea = activeArea !== 'all' ? activeArea : store.areas[0]?.id || 'work';
    onAddMonthGoal({
      m: activeMonth,
      t: cleanedText || t,
      area: resolvedArea,
      yid: '',
      due: detectedDueDate || '',
    });
    setAddTitle('');
    clearDraft(monthlyGoalDraftKey);
  };

  const handleTickItem = (item: UnifiedGoalItem) => {
    if (item.kind === 'action') {
      onUpdateYearMilestone?.(item.goalId, item.id, (prev) => {
        const nextDone = !prev.done;
        return {
          ...prev,
          done: nextDone,
          doneMonth: nextDone ? item.month : undefined,
          ...(Array.isArray(prev.subtasks) && prev.subtasks.length > 0
            ? { subtasks: prev.subtasks.map((st) => ({ ...st, done: nextDone })) }
            : {}),
        };
      });
    } else if (item.kind === 'month') {
      onTickMonthGoal(item.id);
    } else {
      const itemMk = monthKeyOf(activeYear, item.month);
      onUpdateMonthlyExtra(itemMk, (prev) => ({
        ...prev,
        focusGoals: prev.focusGoals.map((x) =>
          x.id === item.id ? { ...x, done: !x.done } : x
        ),
      }));
    }
  };

  const handleUpdateSubtasksForItem = (item: UnifiedGoalItem, nextSubtasks: MonthGoalSubtask[]) => {
    if (item.kind === 'action') {
      onUpdateYearMilestone?.(item.goalId, item.id, (prev) => {
        const cleaned = nextSubtasks.length > 0 ? nextSubtasks : undefined;
        if (!cleaned || cleaned.length === 0) {
          return { ...prev, subtasks: undefined };
        }
        const allDone = cleaned.every((s) => Boolean(s.done));
        return {
          ...prev,
          subtasks: cleaned,
          done: allDone,
          doneMonth: allDone ? prev.doneMonth ?? item.month : undefined,
        };
      });
    } else if (item.kind === 'month') {
      onUpdateMonthGoalSubtasks?.(item.id, nextSubtasks);
    }
  };

  const handleMoveFocusToMonth = (
    fg: MonthlyFocusItem,
    sourceMonth: number,
    targetMonth: number
  ) => {
    if (sourceMonth === targetMonth || targetMonth < 1 || targetMonth > 12) return;
    const srcMk = monthKeyOf(activeYear, sourceMonth);
    const nextMk = monthKeyOf(activeYear, targetMonth);
    onUpdateMonthlyExtra(srcMk, (prev) => ({
      ...prev,
      focusGoals: prev.focusGoals.filter((x) => x.id !== fg.id),
    }));
    onUpdateMonthlyExtra(nextMk, (prev) => ({
      ...prev,
      focusGoals: [...prev.focusGoals, { ...fg, id: fg.id }],
    }));
  };

  const handleMoveFocusNextMonth = (fg: MonthlyFocusItem, sourceMonth = activeMonth) => {
    if (sourceMonth >= 12) return;
    handleMoveFocusToMonth(fg, sourceMonth, sourceMonth + 1);
  };

  const handleDeleteFocus = (fgId: string, sourceMonth = activeMonth) => {
    const srcMk = monthKeyOf(activeYear, sourceMonth);
    onUpdateMonthlyExtra(srcMk, (prev) => ({
      ...prev,
      focusGoals: prev.focusGoals.filter((x) => x.id !== fgId),
    }));
  };

  const renderGoalCard = (item: UnifiedGoalItem, showMonthTag = false, idPrefix = '') => {
    const areaObj = getArea(store.areas, item.areaId);
    const linkedYear = item.yearGoalId ? yearGoalMap.get(item.yearGoalId) : undefined;
    const linkedYearMeta = linkedYear ? yearlyExtra?.byGoalId?.[linkedYear.id] : undefined;
    const linkedVisionImg = linkedYear
      ? visionForYear.find((v) => v.linkedGoalId === linkedYear.id && v.img?.trim())?.img || ''
      : '';
    const displayCoverImg =
      (item.kind === 'month' || item.kind === 'action' ? item.raw.coverImage : undefined) ||
      linkedYearMeta?.coverImage ||
      linkedVisionImg ||
      '';
    const isMenuOpen = openMenuId === item.id;
    const dueIso = item.due ? toIsoDateValue(item.due, activeYear) : '';
    const dueDaysLeft = dueIso && !item.done ? dayDiff(today, dueIso) : null;
    const goalPomoCount = item.raw.pomodoroCount || 0;
    const subtasks: MonthGoalSubtask[] =
      item.kind === 'month' || item.kind === 'action' ? item.raw.subtasks || [] : [];
    const subDone = subtasks.filter((s) => s.done).length;
    const isHighlighted = highlightedGoalId === item.id;
    const accentColor =
      (linkedYear ? yearGoalAccentMap.get(linkedYear.id) : undefined) ||
      linkedYearMeta?.accentColor ||
      '#6488B4';
    const isCompleted = Boolean(item.done || item.pct === 100);
    const stampNonce = inkStampedIds[item.id];
    const hasAssignedWeekInViewedMonth =
      item.month === activeMonth &&
      (subtasks.length > 0 ||
        Array.from({ length: 5 }, (_, idx) =>
          formatAssignedWeekKey(activeYear, item.month, idx + 1)
        ).some((wkKey) => (item.raw.assignedWeeks || []).includes(wkKey)));

    const isDirectMonthGoal =
      (item.kind === 'month' || item.kind === 'focus') && !item.raw.sourceActionId;

    return (
      <div
        id={`${idPrefix}month-goal-${item.id}`}
        key={`${idPrefix}${item.kind}-${item.id}`}
        style={
          {
            '--goal-accent': accentColor,
            ...(isDirectMonthGoal
              ? {
                  backgroundImage:
                    'linear-gradient(45deg, #D5CCC0 0 4px, transparent 4px)',
                }
              : {}),
          } as React.CSSProperties
        }
        className={`goal-paper-tint rounded-[14px] transition-all duration-300 notebook-goal-lift p-4 shadow-[var(--shadow-soft)] group relative ${
          isHighlighted ? 'ring-2 ring-[#6488B4]/45 dark:ring-[#7CA0CC]/45' : ''
        }`}
      >
        {hasAssignedWeekInViewedMonth && (
          <svg
            aria-hidden="true"
            width="14"
            height="24"
            viewBox="0 0 14 24"
            fill="none"
            style={{
              position: 'absolute',
              top: '-8px',
              right: '18px',
              pointerEvents: 'none',
              zIndex: 2,
            }}
          >
            <path
              d="M10 6V17.5C10 20 8 22 5.5 22C3 22 1 20 1 17.5V5C1 2.8 2.8 1 5 1C7.2 1 9 2.8 9 5V16.5C9 17.9 7.9 19 6.5 19C5.1 19 4 17.9 4 16.5V6.5"
              stroke="#9BA3AE"
              strokeWidth="1.25"
              strokeLinecap="round"
            />
          </svg>
        )}
        <div className="flex items-start gap-3">
          {/* Head zone: checkbox + 10px cover image (if any) or 8px area color dot */}
          <div className="flex items-start gap-2.5 shrink-0 pt-0.5">
            <input
              type="checkbox"
              checked={item.done || item.pct === 100}
              onChange={() => handleTickItem(item)}
              className="mt-1 w-4 h-4 accent-[#6488B4] cursor-pointer shrink-0"
              aria-label={`Đánh dấu hoàn thành: ${item.title}`}
            />
            {displayCoverImg ? (
              <div className="relative w-11 h-11 rounded-[10px] overflow-hidden border border-[#E2E5EA] dark:border-[#333B47] bg-[#EEF2F6] dark:bg-[#2A323D] shrink-0">
                <img
                  src={displayCoverImg}
                  alt={item.title}
                  loading="lazy"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
                <span className="absolute top-1 left-1 rounded-full ring-1 ring-white/95 dark:ring-[#21262E]/95">
                  <AreaDot areas={store.areas} areaId={areaObj.id} />
                </span>
              </div>
            ) : (
              <AreaDot areas={store.areas} areaId={areaObj.id} className="mt-2" />
            )}
          </div>

          {/* Body zone */}
          <div className="flex-1 min-w-0">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0 flex-1">
                {linkedYear && (
                  <div className="flex items-center mb-1 min-w-0">
                    <span
                      aria-hidden="true"
                      style={{
                        width: '2.5px',
                        height: '2.5px',
                        borderRadius: '999px',
                        background: '#C9C0B2',
                        marginRight: '5px',
                        display: 'inline-block',
                        verticalAlign: 'middle',
                        flexShrink: 0,
                      }}
                    />
                    <ParentBreadcrumb
                      items={[
                        {
                          label: fixGoalTitleTypo(linkedYear.t),
                          title: `Đi tới mục tiêu năm: ${fixGoalTitleTypo(linkedYear.t)}`,
                          target: {
                            kind: 'year_goal',
                            id: linkedYear.id,
                            year: getItemYear(linkedYear),
                          },
                        },
                      ]}
                      onJump={onJumpToParent}
                    />
                  </div>
                )}

                {(() => {
                  const parsed = parseStepContent(cleanDisplayTitle(item.title));
                  const currentSubtasks =
                    item.kind === 'month' || item.kind === 'action' ? item.raw.subtasks || [] : [];
                  // Hide any bullet line already present inside ACTION STEPS (avoid duplicate description)
                  const unmatchedBullets = parsed.bullets.filter(
                    (b) => !isBulletAlreadyInSubtasks(b, currentSubtasks)
                  );
                  const showBulletsBox = unmatchedBullets.length > 0;
                  const isEditingThisAction =
                    item.kind === 'action' && editingActionId === item.id;

                  return (
                    <div className="space-y-1.5">
                      <div className="flex items-baseline gap-2 flex-wrap">
                        {showMonthTag && (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-[6px] bg-[#EEF2F6] dark:bg-[#2A323D] text-[#526071] dark:text-[#A0AEC0] text-[11.5px] font-semibold tabular-nums whitespace-nowrap shrink-0">
                            T{item.month}
                          </span>
                        )}
                        {isEditingThisAction && onUpdateYearMilestone ? (
                          <input
                            autoFocus
                            type="text"
                            value={editingActionText}
                            onChange={(e) => setEditingActionText(e.target.value)}
                            onClick={(e) => e.stopPropagation()}
                            onKeyDown={(e) => {
                              e.stopPropagation();
                              if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                                e.preventDefault();
                                const clean = editingActionText.trim();
                                if (clean) {
                                  const { cleanedText, detectedDueDate } = extractDetectedDueDate(clean, today);
                                  onUpdateYearMilestone(item.goalId, item.id, (prev) => ({
                                    ...prev,
                                    text: cleanedText || clean,
                                    ...(detectedDueDate ? { dueDate: detectedDueDate } : {}),
                                  }));
                                }
                                setEditingActionId(null);
                              } else if (e.key === 'Backspace' && editingActionText.trim() === '') {
                                e.preventDefault();
                                actionCancelEditRef.current = true;
                                setEditingActionId(null);
                                setEditingActionText('');
                                onDeleteYearMilestone?.(item.goalId, item.id);
                              } else if (e.key === 'Escape') {
                                e.preventDefault();
                                actionCancelEditRef.current = true;
                                setEditingActionId(null);
                              }
                            }}
                            onBlur={() => {
                              if (actionCancelEditRef.current) {
                                actionCancelEditRef.current = false;
                                return;
                              }
                              const clean = editingActionText.trim();
                              if (clean && clean !== item.title) {
                                const { cleanedText, detectedDueDate } = extractDetectedDueDate(clean, today);
                                onUpdateYearMilestone(item.goalId, item.id, (prev) => ({
                                  ...prev,
                                  text: cleanedText || clean,
                                  ...(detectedDueDate ? { dueDate: detectedDueDate } : {}),
                                }));
                              }
                              setEditingActionId(null);
                            }}
                            className="flex-1 min-w-[160px] bg-transparent border-0 border-b border-[#6488B4] focus:outline-none monthly-goal-card-title text-[#1E2530] dark:text-[#F3F4F6] py-0.5"
                          />
                        ) : (
                          <span
                            onDoubleClick={() => {
                              if (item.kind === 'action' && onUpdateYearMilestone) {
                                actionCancelEditRef.current = false;
                                setEditingActionId(item.id);
                                setEditingActionText(item.title);
                              }
                            }}
                            className={`monthly-goal-card-title ${
                              isCompleted
                                ? 'line-through text-[#8E8579]'
                                : 'text-[#1E2530] dark:text-[#F3F4F6]'
                            }`}
                          >
                            {cleanDisplayTitle(parsed.shortTitle)}
                          </span>
                        )}
                        {isCompleted && (
                          <span
                            key={stampNonce ? `stamp-${stampNonce}` : 'done'}
                            style={{ borderColor: accentColor, color: accentColor }}
                            className={`inline-flex items-center px-2 py-0.5 rounded-full border text-[11.5px] font-semibold leading-none whitespace-nowrap shrink-0 bg-white dark:bg-[#21262E] ${
                              stampNonce ? 'ink-stamp' : ''
                            }`}
                          >
                            ✓ Xong
                          </span>
                        )}
                        {goalPomoCount > 0 && (
                          <span
                            className="inline-flex items-center px-2 py-0.5 rounded-[6px] bg-[#EEF2F6] dark:bg-[#2A323D] text-[#526071] dark:text-[#A0AEC0] text-[11.5px] font-medium tabular-nums whitespace-nowrap shrink-0"
                          >
                            {goalPomoCount} phiên
                          </span>
                        )}
                      </div>

                      {showBulletsBox && (
                        <div className="rounded-[8px] bg-[#F7F5F0] dark:bg-[#181C22]/80 border border-[#E2E5EA]/80 dark:border-[#333B47] p-2.5 space-y-1.5">
                          <ul className="list-disc list-inside space-y-1 text-[13.5px] text-[#526071] dark:text-[#A0AEC0] leading-relaxed">
                            {unmatchedBullets.map((b, bi) => (
                              <li key={bi} className="break-words">
                                {cleanDisplayTitle(b)}
                              </li>
                            ))}
                          </ul>
                          {(item.kind === 'month' || item.kind === 'action') &&
                            (item.kind === 'month'
                              ? Boolean(onUpdateMonthGoalSubtasks)
                              : Boolean(onUpdateYearMilestone)) && (
                            <div className="pt-1 flex justify-end">
                              <button
                                type="button"
                                onClick={() => {
                                  const newSubtasks: MonthGoalSubtask[] = unmatchedBullets.map((bt) => ({
                                    id: `st_${uid()}`,
                                    t: bt,
                                    done: false,
                                  }));
                                  handleUpdateSubtasksForItem(item, [...currentSubtasks, ...newSubtasks]);
                                }}
                                className="px-2.5 py-1 rounded bg-[#6488B4] text-white text-[11.5px] font-medium hover:opacity-90 transition cursor-pointer inline-flex items-center gap-1"
                              >
                                Tách thành ACTION STEPS
                              </button>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })()}

                {/* Compact 28x28 circular progress SVG + optional tracking readout */}
                <div className="flex items-center gap-2 mt-2 flex-wrap">
                  <ProgressRing pct={item.pct} color={accentColor} />
                  {item.kind === 'month' && (
                    <span
                      className="text-[12px] text-[#566170] dark:text-[#A0AEC0] tabular-nums shrink-0"
                      title={`Kiểu đo: ${TRACKING_MODE_LABELS[item.progress.mode]}`}
                    >
                      {item.progress.label}
                    </span>
                  )}
                  {item.kind === 'action' && (
                    <span className="text-[12px] text-[#566170] dark:text-[#A0AEC0] tabular-nums shrink-0">
                      {subtasks.length > 0
                        ? `${subDone}/${subtasks.length} việc`
                        : item.done
                          ? 'Xong'
                          : '0/0 việc'}
                    </span>
                  )}
                  {item.kind === 'month' &&
                    item.progress.mode === 'counter' &&
                    onUpdateMonthGoalTracking && (
                      <button
                        type="button"
                        onClick={() => {
                          const cur =
                            typeof item.raw.metricCurrent === 'number' &&
                            Number.isFinite(item.raw.metricCurrent)
                              ? item.raw.metricCurrent
                              : 0;
                          onUpdateMonthGoalTracking(
                            item.id,
                            {
                              trackingMode: 'counter',
                              metricCurrent: cur + 1,
                              lastTouchedAt: today,
                            },
                            1
                          );
                        }}
                        className="px-2 py-0.5 rounded border border-[#E2E5EA] dark:border-[#333B47] bg-[#EEF2F6] dark:bg-[#2A323D] text-[11.5px] font-medium text-[#1F2937] dark:text-[#E5E7EB] hover:border-[#6488B4] hover:text-[#6488B4] cursor-pointer tabular-nums leading-none"
                      >
                        +1
                      </button>
                    )}
                </div>
              </div>

              {/* Tail zone: due-date chip + compact quick actions */}
              <div
                className="flex items-center gap-1 shrink-0"
                ref={isMenuOpen ? menuContainerRef : undefined}
              >
                {(item.kind === 'action' || item.kind === 'month') && (
                  <InlineDueDateChip
                    value={(item.kind === 'action' ? item.raw.dueDate : item.due) || undefined}
                    activeYear={activeYear}
                    displayPrefix="Hạn "
                    placeholderLabel="+ Hạn"
                    title="Chọn hoặc đổi hạn ngày"
                    buttonStyle={{
                      clipPath:
                        'polygon(0 0, 100% 0, 100% calc(100% - 4px), calc(100% - 4px) 100%, 0 100%)',
                    }}
                    buttonClassName={`monthly-due-chip px-2 py-0.5 rounded-md text-[12px] tabular-nums whitespace-nowrap cursor-pointer transition ${
                      item.due && dueDaysLeft !== null && dueDaysLeft <= 7 && dueDaysLeft >= 0
                        ? 'bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300 font-medium hover:brightness-95'
                        : item.due
                          ? 'bg-[#EEF2F6] dark:bg-[#2A323D] text-[#566170] dark:text-[#A0AEC0]'
                          : 'opacity-0 group-hover:opacity-100 focus:opacity-100 bg-[#EEF2F6] dark:bg-[#2A323D] text-[#566170] dark:text-[#A0AEC0]'
                    }`}
                    onChange={(nextDate) => {
                      if (item.kind === 'action') {
                        onUpdateYearMilestone?.(item.goalId, item.id, (prev) => ({
                          ...prev,
                          dueDate: nextDate,
                        }));
                      } else if (item.kind === 'month') {
                        onUpdateMonthGoalDue?.(item.id, nextDate);
                      }
                    }}
                  />
                )}

                <div className="relative">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setOpenMenuId(isMenuOpen ? null : item.id);
                    }}
                    className={`w-7 h-7 rounded-lg flex items-center justify-center text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-opacity cursor-pointer ${
                      isMenuOpen
                        ? 'opacity-100 bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200'
                        : 'md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100'
                    }`}
                    aria-label="Thao tác khác"
                    title="Thao tác khác"
                  >
                    <MoreHorizontal className="w-4 h-4" />
                  </button>

                  {isMenuOpen && (
                    <div className="absolute right-0 top-8 z-30 w-64 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 shadow-[var(--shadow-lift)] py-1.5 text-[12px]">
                      {item.kind === 'month' ? (
                        <>
                          {onUpdateMonthGoalTracking && (
                            <div className="px-3 py-2 space-y-2 border-b border-zinc-100 dark:border-zinc-800 mb-1">
                              <div className="text-[11.5px] font-semibold uppercase tracking-wide text-zinc-400">
                                Kiểu đo tiến độ
                              </div>
                              <div className="inline-flex w-full rounded-md border border-zinc-200 dark:border-zinc-700 overflow-hidden bg-zinc-50 dark:bg-zinc-800">
                                {(['checklist', 'counter', 'habit'] as TrackingMode[]).map((modeOpt) => {
                                  const active = getMonthTrackingMode(item.raw) === modeOpt;
                                  return (
                                    <button
                                      key={modeOpt}
                                      type="button"
                                      onClick={() =>
                                        onUpdateMonthGoalTracking(item.id, {
                                          trackingMode: modeOpt,
                                        })
                                      }
                                      className={`flex-1 py-1.5 text-[11.5px] cursor-pointer transition ${
                                        active
                                          ? 'bg-[#DCE7F3] text-[#284A70] font-semibold dark:bg-[#7CA0CC]/25 dark:text-[#DCE8F5]'
                                          : 'text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-100'
                                      }`}
                                    >
                                      {TRACKING_MODE_LABELS[modeOpt]}
                                    </button>
                                  );
                                })}
                              </div>

                              {getMonthTrackingMode(item.raw) === 'counter' && (
                                <div className="flex items-center gap-1">
                                  <input
                                    type="number"
                                    step="any"
                                    placeholder="Hiện tại"
                                    className="inp !py-1 !px-2 !text-[11.5px] w-16 tabular-nums"
                                    value={item.raw.metricCurrent ?? ''}
                                    onChange={(e) => {
                                      const prevVal =
                                        typeof item.raw.metricCurrent === 'number' &&
                                        Number.isFinite(item.raw.metricCurrent)
                                          ? item.raw.metricCurrent
                                          : 0;
                                      const nextVal =
                                        e.target.value === '' ? 0 : Number(e.target.value);
                                      if (!Number.isFinite(nextVal)) return;
                                      onUpdateMonthGoalTracking(
                                        item.id,
                                        {
                                          trackingMode: 'counter',
                                          metricCurrent: nextVal,
                                          lastTouchedAt: today,
                                        },
                                        nextVal - prevVal
                                      );
                                    }}
                                  />
                                  <span className="text-zinc-400">/</span>
                                  <input
                                    type="number"
                                    step="any"
                                    placeholder="Đích"
                                    className="inp !py-1 !px-2 !text-[11.5px] w-16 tabular-nums"
                                    value={item.raw.metricTarget ?? ''}
                                    onChange={(e) => {
                                      const val =
                                        e.target.value === '' ? undefined : Number(e.target.value);
                                      onUpdateMonthGoalTracking(item.id, {
                                        trackingMode: 'counter',
                                        metricTarget:
                                          val !== undefined && Number.isFinite(val) && val > 0
                                            ? val
                                            : undefined,
                                      });
                                    }}
                                  />
                                  <input
                                    type="text"
                                    placeholder="đơn vị"
                                    className="inp !py-1 !px-2 !text-[11.5px] flex-1 min-w-0"
                                    value={item.raw.metricUnit ?? ''}
                                    onChange={(e) =>
                                      onUpdateMonthGoalTracking(item.id, {
                                        metricUnit: e.target.value,
                                      })
                                    }
                                  />
                                </div>
                              )}

                              {getMonthTrackingMode(item.raw) === 'habit' && (
                                <div className="max-h-32 overflow-y-auto space-y-0.5">
                                  {store.habits.map((h) => {
                                    const curIds = item.raw.linkedHabitIds || [];
                                    const checked = curIds.includes(h.id);
                                    return (
                                      <label
                                        key={h.id}
                                        className="flex items-center gap-1.5 px-1 py-0.5 rounded hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer text-[11.5px]"
                                      >
                                        <input
                                          type="checkbox"
                                          checked={checked}
                                          onChange={() => {
                                            const nextIds = checked
                                              ? curIds.filter((id) => id !== h.id)
                                              : [...curIds, h.id];
                                            onUpdateMonthGoalTracking(item.id, {
                                              trackingMode: 'habit',
                                              linkedHabitIds: nextIds,
                                            });
                                          }}
                                          className="accent-indigo-600 cursor-pointer"
                                        />
                                        <span className="truncate flex-1">{h.n}</span>
                                        <span className="text-[11.5px] text-zinc-400 tabular-nums shrink-0">
                                          {countDoneInYear(h, activeYear)}d
                                        </span>
                                      </label>
                                    );
                                  })}
                                </div>
                              )}
                            </div>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setOpenMenuId(null);
                              onEditMonthGoal(item.id);
                            }}
                            className="w-full px-3 py-1.5 text-left flex items-center gap-2 hover:bg-zinc-50 dark:hover:bg-zinc-800 cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5 text-zinc-400" />
                            <span>Sửa</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setOpenMenuId(null);
                              onDupMonthGoal(item.id);
                            }}
                            className="w-full px-3 py-1.5 text-left flex items-center gap-2 hover:bg-zinc-50 dark:hover:bg-zinc-800 cursor-pointer"
                          >
                            <Copy className="w-3.5 h-3.5 text-zinc-400" />
                            <span>Nhân bản</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setOpenMenuId(null);
                              onNextMonthGoal(item.id);
                            }}
                            className="w-full px-3 py-1.5 text-left flex items-center gap-2 hover:bg-zinc-50 dark:hover:bg-zinc-800 cursor-pointer"
                          >
                            <SkipForward className="w-3.5 h-3.5 text-zinc-400" />
                            <span>Tháng sau</span>
                          </button>
                          <div className="my-1 border-t border-zinc-100 dark:border-zinc-800" />
                          <button
                            type="button"
                            onClick={() => {
                              setOpenMenuId(null);
                              onDelMonthGoal(item.id);
                            }}
                            className="w-full px-3 py-1.5 text-left flex items-center gap-2 text-rose-600 dark:text-rose-400 hover:bg-rose-50/70 dark:hover:bg-rose-950/30 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Xóa</span>
                          </button>
                        </>
                      ) : item.kind === 'action' ? (
                        <>
                          {onUpdateYearMilestone && (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  setOpenMenuId(null);
                                  setEditingActionId(item.id);
                                  setEditingActionText(item.title);
                                }}
                                className="w-full px-3 py-1.5 text-left flex items-center gap-2 hover:bg-zinc-50 dark:hover:bg-zinc-800 cursor-pointer"
                              >
                                <Pencil className="w-3.5 h-3.5 text-zinc-400" />
                                <span>Sửa tiêu đề</span>
                              </button>
                              <div className="px-3 py-2 space-y-1 border-b border-zinc-100 dark:border-zinc-800 mb-1">
                                <div className="text-[11.5px] font-semibold uppercase tracking-wide text-zinc-400">
                                  Đổi hạn ngày (dời tháng)
                                </div>
                                <input
                                  type="date"
                                  value={toIsoDateValue(item.raw.dueDate, activeYear)}
                                  onChange={(e) => {
                                    const nextDue = e.target.value || undefined;
                                    onUpdateYearMilestone(item.goalId, item.id, (prev) => ({
                                      ...prev,
                                      dueDate: nextDue,
                                    }));
                                    setOpenMenuId(null);
                                  }}
                                  className="inp w-full !py-1.5 !px-2 !text-[12px] tabular-nums"
                                />
                              </div>
                            </>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setOpenMenuId(null);
                              onDeleteYearMilestone?.(item.goalId, item.id);
                            }}
                            className="w-full px-3 py-1.5 text-left flex items-center gap-2 text-rose-600 dark:text-rose-400 hover:bg-rose-50/70 dark:hover:bg-rose-950/30 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Xóa bước ACTION PLAN</span>
                          </button>
                        </>
                      ) : (
                        <>
                          {item.month < 12 && (
                            <button
                              type="button"
                              onClick={() => {
                                setOpenMenuId(null);
                                handleMoveFocusNextMonth(item.raw, item.month);
                              }}
                              className="w-full px-3 py-1.5 text-left flex items-center gap-2 hover:bg-zinc-50 dark:hover:bg-zinc-800 cursor-pointer"
                            >
                              <SkipForward className="w-3.5 h-3.5 text-zinc-400" />
                              <span>Tháng sau</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setOpenMenuId(null);
                              handleDeleteFocus(item.id, item.month);
                            }}
                            className="w-full px-3 py-1.5 text-left flex items-center gap-2 text-rose-600 dark:text-rose-400 hover:bg-rose-50/70 dark:hover:bg-rose-950/30 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Xóa</span>
                          </button>
                        </>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* ACTION STEPS — 4–5 horizontal week columns (Tuần 1 → Tuần 4/5) */}
            {(item.kind === 'month' || item.kind === 'action') &&
              (item.kind === 'month' ? Boolean(onUpdateMonthGoalSubtasks) : Boolean(onUpdateYearMilestone)) && (() => {
                const colCount = Math.max(1, wCount(item.month, activeYear));
                const getSubtaskWeek = (st: MonthGoalSubtask): number => {
                  if (typeof st.weekIndex === 'number' && Number.isFinite(st.weekIndex) && st.weekIndex >= 1) {
                    return Math.max(1, Math.min(colCount, Math.floor(st.weekIndex)));
                  }
                  return 1;
                };
                const weekCols = Array.from({ length: colCount }, (_, idx) => {
                  const wkNum = idx + 1;
                  const monStr = wStart(item.month, wkNum, activeYear);
                  const sunStr = addDays(monStr, 6);
                  const colSubtasks = subtasks.filter((st) => getSubtaskWeek(st) === wkNum);
                  return { wkNum, monStr, sunStr, colSubtasks };
                });

                return (
                  <div className="mt-2.5 pt-2.5 border-t border-zinc-200/70 dark:border-zinc-800 space-y-2 relative">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11.5px] font-bold uppercase tracking-wider text-[#526071] dark:text-[#A0AEC0]">
                        ACTION STEPS
                      </span>
                    </div>

                    <div
                      style={{
                        display: 'grid',
                        gridTemplateColumns: 'repeat(auto-fit, minmax(175px, 1fr))',
                        gap: '12px',
                      }}
                    >
                      {weekCols.map(({ wkNum, monStr, sunStr, colSubtasks }) => {
                        const inputKey = `${item.id}:w${wkNum}`;
                        const colDone = colSubtasks.filter((x) => x.done).length;
                        const isCurrentWeek = today >= monStr && today <= sunStr;
                        const isDropTargetWeek = dragOverWeekCol === inputKey;
                        const colStateClass = isCurrentWeek
                          ? 'monthly-week-col--current'
                          : colSubtasks.length > 0
                            ? 'monthly-week-col--filled'
                            : 'monthly-week-col--empty';

                        return (
                          <div
                            key={wkNum}
                            onDragOver={(e) => {
                              const drag = draggingSubtaskRef.current;
                              if (drag && drag.itemId === item.id && drag.fromWeek !== wkNum) {
                                e.preventDefault();
                                e.dataTransfer.dropEffect = 'move';
                                if (dragOverWeekCol !== inputKey) setDragOverWeekCol(inputKey);
                              }
                            }}
                            onDragLeave={(e) => {
                              if (
                                !e.currentTarget.contains(e.relatedTarget as Node) &&
                                dragOverWeekCol === inputKey
                              ) {
                                setDragOverWeekCol(null);
                              }
                            }}
                            onDrop={(e) => {
                              e.preventDefault();
                              let payload = draggingSubtaskRef.current;
                              if (!payload) {
                                const raw = e.dataTransfer.getData('text/plain');
                                if (raw) {
                                  try {
                                    payload = JSON.parse(raw) as {
                                      itemId: string;
                                      subtaskId: string;
                                      fromWeek: number;
                                    };
                                  } catch {
                                    payload = null;
                                  }
                                }
                              }
                              draggingSubtaskRef.current = null;
                              setDragOverWeekCol(null);
                              if (!payload || payload.itemId !== item.id || payload.fromWeek === wkNum) {
                                return;
                              }
                              const nextWkKey = isoWeekKey(monStr);
                              const nextSubtasks = subtasks.map((x) =>
                                x.id === payload.subtaskId
                                  ? { ...x, weekIndex: wkNum, weekKey: nextWkKey }
                                  : x
                              );
                              handleUpdateSubtasksForItem(item, nextSubtasks);
                            }}
                            style={
                              isDropTargetWeek
                                ? {
                                    borderColor: accentColor,
                                    borderStyle: 'solid',
                                    boxShadow: `0 0 0 2px color-mix(in srgb, ${accentColor} 26%, transparent)`,
                                  }
                                : undefined
                            }
                            className={`monthly-week-col ${colStateClass} transition-[border-color,box-shadow]`}
                          >
                            <div className="monthly-week-col-header">
                              <div className="flex items-baseline gap-1.5 min-w-0">
                                <span
                                  style={isCurrentWeek ? { color: accentColor } : undefined}
                                  className={`text-[11.5px] font-bold whitespace-nowrap ${
                                    isCurrentWeek
                                      ? ''
                                      : colSubtasks.length > 0
                                        ? 'text-[#1E2530] dark:text-[#E5E7EB]'
                                        : 'text-[#6B7280] dark:text-[#94A3B8]'
                                  }`}
                                >
                                  Tuần {wkNum}
                                </span>
                                <span className="text-[11px] text-[#7A8494] dark:text-[#94A3B8] tabular-nums whitespace-nowrap">
                                  {dm(monStr)}–{dm(sunStr)}
                                </span>
                              </div>
                              {colSubtasks.length > 0 && (
                                <span className="text-[11px] text-[#7A8494] dark:text-[#94A3B8] tabular-nums shrink-0">
                                  {colDone}/{colSubtasks.length}
                                </span>
                              )}
                            </div>

                            <div className="px-2.5 flex-1 flex flex-col gap-1.5 min-w-0">
                              {colSubtasks.length > 0 && (
                                <div className="space-y-1 flex-1 min-w-0">
                                {colSubtasks.map((st) => {
                                  const stepPomoCount = st.pomodoroCount || 0;
                                  const stepStat = actionStepStats.get(st.id);
                                  const stKey = `${item.id}:${st.id}`;
                                  const isEditingSt = editingSubtaskKey === stKey;
                                  const commitSubtaskEdit = (rawInput: string) => {
                                    if (subtaskCancelEditRef.current) {
                                      subtaskCancelEditRef.current = false;
                                      return;
                                    }
                                    const clean = rawInput.trim();
                                    if (clean) {
                                      const { cleanedText, detectedDueDate } = extractDetectedDueDate(clean, today);
                                      const finalT = cleanedText || clean;
                                      if (finalT !== st.t || detectedDueDate) {
                                        const next = subtasks.map((x) =>
                                          x.id === st.id
                                            ? {
                                                ...x,
                                                t: finalT,
                                                ...(detectedDueDate ? { due: detectedDueDate } : {}),
                                              }
                                            : x
                                        );
                                        handleUpdateSubtasksForItem(item, next);
                                      }
                                    }
                                    setEditingSubtaskKey(null);
                                    setEditingSubtaskText('');
                                  };

                                  return (
                                    <div
                                      key={st.id}
                                      draggable={!isEditingSt}
                                      onDragStart={(e) => {
                                        if (isEditingSt) return;
                                        const dragData = {
                                          itemId: item.id,
                                          subtaskId: st.id,
                                          fromWeek: wkNum,
                                        };
                                        draggingSubtaskRef.current = dragData;
                                        e.dataTransfer.setData('text/plain', JSON.stringify(dragData));
                                        e.dataTransfer.effectAllowed = 'move';
                                      }}
                                      onDragEnd={() => {
                                        draggingSubtaskRef.current = null;
                                        setDragOverWeekCol(null);
                                      }}
                                      className={`group/step relative flex items-start gap-1.5 px-1.5 py-1 rounded-[7px] border border-[#E2E5EA]/85 dark:border-[#333B47] bg-[#FFFFFF]/85 dark:bg-[#21262E]/70 min-w-0 ${
                                        !st.done ? 'monthly-action-step-pending' : ''
                                      } ${!isEditingSt ? 'cursor-grab active:cursor-grabbing' : ''}`}
                                    >
                                      <button
                                        type="button"
                                        onClick={() => {
                                          const next = subtasks.map((x) =>
                                            x.id === st.id ? { ...x, done: !x.done } : x
                                          );
                                          handleUpdateSubtasksForItem(item, next);
                                        }}
                                        title={st.done ? 'Bỏ hoàn thành bước' : 'Đánh dấu hoàn thành bước'}
                                        aria-label={st.done ? 'Bỏ hoàn thành bước' : 'Đánh dấu hoàn thành bước'}
                                        style={{ position: 'relative', zIndex: 1, marginTop: '3px' }}
                                        className={`w-3.5 h-3.5 rounded-full border flex items-center justify-center shrink-0 cursor-pointer transition ${
                                          st.done
                                            ? 'bg-[#6488B4] border-[#6488B4] text-white'
                                            : 'bg-white dark:bg-[#21262E] border-[#CBD5E1] dark:border-[#475569] hover:border-[#6488B4]'
                                        }`}
                                      >
                                        {st.done && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                                      </button>

                                      <div className="flex-1 min-w-0 space-y-0.5">
                                        {isEditingSt ? (
                                          <input
                                            autoFocus
                                            type="text"
                                            value={editingSubtaskText}
                                            onChange={(e) => setEditingSubtaskText(e.target.value)}
                                            onClick={(e) => e.stopPropagation()}
                                            onFocus={(e) => e.currentTarget.select()}
                                            onBlur={() => commitSubtaskEdit(editingSubtaskText)}
                                            onKeyDown={(e) => {
                                              e.stopPropagation();
                                              if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                                                e.preventDefault();
                                                commitSubtaskEdit(editingSubtaskText);
                                              } else if (e.key === 'Backspace' && editingSubtaskText.trim() === '') {
                                                e.preventDefault();
                                                subtaskCancelEditRef.current = true;
                                                setEditingSubtaskKey(null);
                                                setEditingSubtaskText('');
                                                handleUpdateSubtasksForItem(
                                                  item,
                                                  subtasks.filter((x) => x.id !== st.id)
                                                );
                                              } else if (e.key === 'Escape') {
                                                e.preventDefault();
                                                subtaskCancelEditRef.current = true;
                                                setEditingSubtaskKey(null);
                                                setEditingSubtaskText('');
                                              }
                                            }}
                                            className="w-full min-w-0 bg-white dark:bg-[#21262E] border border-[#6488B4] rounded px-1 py-0.5 text-[12.5px] leading-[1.35] text-[#1E2530] dark:text-[#F3F4F6] focus:outline-none"
                                          />
                                        ) : (
                                          <button
                                            type="button"
                                            onClick={() => {
                                              subtaskCancelEditRef.current = false;
                                              setEditingSubtaskKey(stKey);
                                              setEditingSubtaskText(st.t);
                                            }}
                                            title="Bấm để sửa bước hành động"
                                            style={
                                              st.done
                                                ? { color: '#8A8175', fontStyle: 'italic' }
                                                : undefined
                                            }
                                            className={`block w-full text-left text-[13px] leading-[1.4] break-words cursor-pointer hover:opacity-80 ${
                                              st.done
                                                ? 'line-through dark:!text-[#A0AEC0]'
                                                : 'text-[#1E2530] dark:text-[#E5E7EB]'
                                            }`}
                                          >
                                            {st.t}
                                          </button>
                                        )}

                                        {(st.due || (stepStat && stepStat.total > 1) || stepPomoCount > 0) && (
                                          <div className="flex items-center gap-1 flex-wrap">
                                            {st.due && (
                                              <InlineDueDateChip
                                                value={st.due}
                                                activeYear={activeYear}
                                                placeholderLabel="+ Hạn"
                                                title="Chọn hoặc nhập hạn ngày cho bước này"
                                                buttonClassName="px-1 py-0 rounded text-[10.5px] tabular-nums shrink-0 cursor-pointer bg-[#E6EEF7] text-[#3E5A7E] dark:bg-[#7CA0CC]/20 dark:text-[#9EC0E2] font-medium"
                                                onChange={(nextDue) => {
                                                  const next = subtasks.map((x) =>
                                                    x.id === st.id ? { ...x, due: nextDue } : x
                                                  );
                                                  handleUpdateSubtasksForItem(item, next);
                                                }}
                                              />
                                            )}
                                            {stepStat && stepStat.total > 1 && (
                                              <span
                                                style={{ fontSize: '10.5px', fontVariantNumeric: 'tabular-nums' }}
                                                className="text-[#566170] dark:text-[#A0AEC0] whitespace-nowrap"
                                              >
                                                {stepStat.done}/{stepStat.total} task
                                              </span>
                                            )}
                                            {stepPomoCount > 0 && (
                                              <span className="text-[10.5px] text-[#526071] dark:text-[#A0AEC0] tabular-nums whitespace-nowrap">
                                                {stepPomoCount} phiên
                                              </span>
                                            )}
                                          </div>
                                        )}
                                      </div>

                                      <div className="flex items-center shrink-0 opacity-0 group-hover/step:opacity-100 focus-within:opacity-100 transition-opacity">
                                        {onPushNextStepToWeeklyInbox && (
                                          <button
                                            type="button"
                                            onClick={() =>
                                              onPushNextStepToWeeklyInbox(activeMonth, st.t, item.id, st.id)
                                            }
                                            title="Đẩy thêm bản sao vào hộp thư tuần đang chạy"
                                            className="p-0.5 rounded text-[#526071] dark:text-[#A0AEC0] hover:text-[#6488B4] cursor-pointer"
                                          >
                                            <ArrowRight className="w-3 h-3" />
                                          </button>
                                        )}
                                        <button
                                          type="button"
                                          onClick={() => {
                                            const next = subtasks.filter((x) => x.id !== st.id);
                                            handleUpdateSubtasksForItem(item, next);
                                          }}
                                          title="Xóa việc"
                                          aria-label="Xóa việc"
                                          className="text-[#526071] hover:text-rose-500 px-0.5 cursor-pointer font-bold text-[12px] leading-none"
                                        >
                                          ×
                                        </button>
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            )}

                            <input
                              type="text"
                              className="mt-auto inp w-full !py-1 !px-2 !text-[12px] bg-white dark:bg-[#21262E] border-[#E2E5EA] dark:border-[#333B47] placeholder:text-[#7A8494]/80"
                              placeholder="+ Thêm việc, Enter..."
                              value={stepInputs[inputKey] || ''}
                              onChange={(e) => {
                                const val = e.target.value;
                                writeDraft(`draft:actionStep:${inputKey}`, val);
                                setStepInputs((prev) => ({
                                  ...prev,
                                  [inputKey]: val,
                                }));
                              }}
                              onClick={(e) => e.stopPropagation()}
                              onKeyDown={(e) => {
                                e.stopPropagation();
                                if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                                  e.preventDefault();
                                  const txt = (stepInputs[inputKey] || '').trim();
                                  if (!txt) return;
                                  const { cleanedText, detectedDueDate } = extractDetectedDueDate(txt, today);
                                  handleUpdateSubtasksForItem(item, [
                                    ...subtasks,
                                    {
                                      id: `st_${uid()}`,
                                      t: cleanedText || txt,
                                      done: false,
                                      weekIndex: wkNum,
                                      weekKey: isoWeekKey(monStr),
                                      ...(detectedDueDate ? { due: detectedDueDate } : {}),
                                    },
                                  ]);
                                  clearDraft(`draft:actionStep:${inputKey}`);
                                  setStepInputs((prev) => ({ ...prev, [inputKey]: '' }));
                                }
                              }}
                            />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })()}

          </div>
        </div>
        {isCompleted && (
          <div
            style={{
              background: '#F8F1E4',
              padding: '5px 12px',
              marginTop: '8px',
              marginLeft: '-16px',
              marginRight: '-16px',
              marginBottom: '-16px',
              borderRadius: '0 0 13px 13px',
              fontFamily: '"Playfair Display", Georgia, serif',
              fontStyle: 'italic',
              fontSize: '12px',
              color: '#7D6A52',
            }}
            className="text-center dark:!bg-[#2C261E] dark:!text-[#C7B398]"
          >
            hoàn tất tháng
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-5">
      {/* 1. Compact single-row header */}
      <header
        style={{
          borderBottom: '3px double #E5DDD0',
          paddingBottom: '10px',
        }}
        className="relative flex flex-col xl:flex-row xl:items-center xl:justify-between gap-3 dark:!border-b-[#333B47]"
      >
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
          style={{
            position: 'absolute',
            right: '68px',
            top: '0px',
            opacity: 0.34,
            pointerEvents: 'none',
            zIndex: 0,
          }}
          className="hidden sm:block"
        >
          <path d="M31 9 A13 13 0 1 0 43 32 A10.5 10.5 0 1 1 31 9 Z" />
          <path d="M51 11 L52.4 14.6 L56 16 L52.4 17.4 L51 21 L49.6 17.4 L46 16 L49.6 14.6 Z" />
          <path d="M18 14 L19 16.5 L21.5 17.5 L19 18.5 L18 21 L17 18.5 L14.5 17.5 L17 16.5 Z" />
        </svg>
        <span
          aria-hidden="true"
          style={{
            position: 'absolute',
            left: '50%',
            bottom: '-6px',
            transform: 'translateX(-50%)',
            width: '2px',
            height: '2px',
            borderRadius: '999px',
            background: '#C9C0B2',
            margin: '0 auto',
            pointerEvents: 'none',
          }}
        />
        <div className="relative z-[1] flex flex-wrap items-center gap-3 min-w-0">
          <div className="monthly-cover-badge" aria-hidden="true">
            <span
              style={{
                fontFamily: '"Playfair Display", Georgia, serif',
                fontStyle: 'italic',
                fontSize: '20px',
                lineHeight: 1,
                color: '#4A353D',
                fontVariantNumeric: 'tabular-nums',
              }}
              className="dark:!text-[#F0D5DF]"
            >
              {String(activeMonth).padStart(2, '0')}
            </span>
            <span
              style={{
                fontSize: '11.5px',
                letterSpacing: '0.08em',
                color: '#6E505B',
                marginTop: '2px',
              }}
              className="uppercase font-medium dark:!text-[#D8B5C2]"
            >
              {['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'][
                ((activeMonth - 1) % 12 + 12) % 12
              ]}
            </span>
          </div>
          <div className="relative">
            <div
              aria-hidden="true"
              className="watercolor-wash"
              style={{ background: '#EEDCE2' }}
            />
            <h1 className="relative z-[1] page-title editorial-masthead text-zinc-900 dark:text-zinc-100 whitespace-normal break-words">
              Monthly Goals
            </h1>
          </div>

          <span className="text-[12.5px] font-semibold text-[#526071] dark:text-[#A0AEC0] tabular-nums shrink-0">
            {activeYear}
          </span>
        </div>

        {/* Right concise 1-line summary */}
        <div className="relative z-[1] text-[12.5px] text-zinc-500 tabular-nums flex flex-wrap items-center gap-2 shrink-0">
          <span>
            Tiến độ năm <b className="text-zinc-800 dark:text-zinc-100">{yearProg}%</b>
          </span>
          <span aria-hidden="true">·</span>
          <span>
            Tháng {activeMonth}{' '}
            <b className="text-zinc-800 dark:text-zinc-100">
              {activeDoneCount}/{activeTotalCount}
            </b>
          </span>
          <span aria-hidden="true">·</span>
          <span className={soonCount > 0 ? 'text-amber-600 dark:text-amber-400 font-medium' : ''}>
            {soonCount} sắp đến hạn
          </span>
        </div>
      </header>

      {/* 2. Single full-width workspace */}
      <div className="w-full min-w-0">
        {/* Active Month Focus (single source of truth) */}
        <section className="min-w-0 space-y-4">
          {/* Area filter chips (only rendered when >= 5 goals; quick search removed) */}
          {showAreaFilterChips && (
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setFilterArea('all')}
                className={`px-3.5 py-1 rounded-full text-[12.5px] whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  activeArea === 'all'
                    ? 'bg-[#DCE7F3] text-[#284A70] font-semibold dark:bg-[#7CA0CC]/25 dark:text-[#DCE8F5]'
                    : 'font-medium text-[#526071] dark:text-[#A0AEC0] bg-[#EEF2F6] dark:bg-[#2A323D] hover:bg-[#E2E8F0] dark:hover:bg-[#364152]'
                }`}
              >
                Tất cả
              </button>
              {store.areas.map((a) => {
                const isSelected = activeArea === a.id;
                return (
                  <button
                    key={a.id}
                    type="button"
                    onClick={() => setFilterArea(a.id)}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full text-[12.5px] whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-[#DCE7F3] text-[#284A70] font-semibold dark:bg-[#7CA0CC]/25 dark:text-[#DCE8F5]'
                        : 'font-medium text-[#526071] dark:text-[#A0AEC0] bg-[#EEF2F6] dark:bg-[#2A323D] hover:bg-[#E2E8F0] dark:hover:bg-[#364152]'
                    }`}
                  >
                    <AreaDot areas={store.areas} areaId={a.id} />
                    <span>{a.n}</span>
                  </button>
                );
              })}
            </div>
          )}

          {/* Gentle overdue action strip (no stressful red warning) */}
          {overdueStats.total > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl border border-zinc-200/80 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900/50 text-[12.5px] text-zinc-600 dark:text-zinc-300">
              <span>
                Còn <b className="tabular-nums text-zinc-800 dark:text-zinc-100">{overdueStats.total}</b> việc dở dang cần tiếp tục trong tháng {activeMonth}.
              </span>
              <button
                type="button"
                onClick={() => onPushOverdueToCurrentWeek(activeMonth)}
                className="px-3 py-1 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-[12px] font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                Đẩy sang tuần này
              </button>
            </div>
          )}

          {/* Slim Quarter Suggestion Strip (auto-hides when 0 pending quarter action steps) */}
          {quarterSuggestions.length > 0 && (
            <div className="rounded-[12px] border border-[#E2E5EA] dark:border-[#333B47] bg-[#EEF2F6] dark:bg-[#2A323D] px-3.5 py-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-baseline gap-2 min-w-0 flex-wrap">
                  <span className="text-[13px] font-semibold text-[#1F2937] dark:text-[#F3F4F6]">
                    Gợi ý {activeQuarter} từ ACTION PLAN
                  </span>
                  <span className="text-[12px] text-[#526071] dark:text-[#A0AEC0] tabular-nums">
                    {quarterSuggestions.length} bước chưa thêm vào Tháng {activeMonth}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setSuggestionsExpanded((prev) => !prev)}
                  className="inline-flex items-center gap-1 text-[11.5px] font-medium text-[#526071] dark:text-[#A0AEC0] hover:text-[#6488B4] cursor-pointer shrink-0 whitespace-nowrap"
                >
                  <span>{suggestionsExpanded ? 'Thu gọn' : 'Mở rộng'}</span>
                  {suggestionsExpanded ? (
                    <ChevronUp className="w-4 h-4" />
                  ) : (
                    <ChevronDown className="w-4 h-4" />
                  )}
                </button>
              </div>

              {suggestionsExpanded && (
                <div className="mt-2 space-y-1.5">
                  {quarterSuggestions.map((sg) => (
                    <div
                      key={sg.stepId}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-3 py-2 rounded-[10px] border border-[#E2E5EA]/90 dark:border-[#333B47] bg-[#FFFFFF] dark:bg-[#21262E]"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="text-[13px] font-medium text-[#1F2937] dark:text-[#F3F4F6] break-words leading-snug">
                          {sg.stepText}
                        </div>
                        <div className="text-[11.5px] text-[#526071] dark:text-[#A0AEC0] whitespace-normal break-words mt-0.5">
                          ↳ {fixGoalTitleTypo(sg.yearGoalTitle)}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          if (onUpdateYearMilestone) {
                            const lastDay = daysInMonth(activeYear, activeMonth - 1);
                            const isoDue = `${activeYear}-${String(activeMonth).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
                            onUpdateYearMilestone(sg.yearGoalId, sg.stepId, (prev) => ({
                              ...prev,
                              dueDate: isoDue,
                            }));
                          } else {
                            onAddMonthGoal({
                              m: activeMonth,
                              t: sg.stepText,
                              area: sg.areaId,
                              yid: sg.yearGoalId,
                              linkedGoalId: sg.yearGoalId,
                              due: sg.dueDate || '',
                              coverImage: sg.coverImage,
                              sourceActionId: sg.stepId,
                              createdFromActionPlan: true,
                            });
                          }
                        }}
                        className="shrink-0 px-3 py-1.5 rounded-lg bg-[#6488B4] hover:bg-[#5375A0] text-white text-[11.5px] font-medium cursor-pointer transition whitespace-nowrap self-start sm:self-center"
                      >
                        Thêm vào tháng
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          <>
              {/* Top 3 Focus Goals */}
              <div className="space-y-2.5">
                <div className="flex items-baseline justify-between gap-2">
                  <h2 className="text-[14.5px] font-semibold text-zinc-800 dark:text-zinc-100">
                    Trọng tâm tháng {activeMonth}
                  </h2>
                  {filteredActiveItems.length > 0 && (
                    <span className="text-[12px] text-zinc-400 tabular-nums">
                      {Math.min(filteredActiveItems.length, 3)} nổi bật
                      {otherGoals.length > 0 ? ` · ${otherGoals.length} khác` : ''}
                    </span>
                  )}
                </div>

                {topThreeGoals.length > 0 ? (
                  <div className="space-y-2.5">
                    {topThreeGoals.map((it) => renderGoalCard(it))}
                  </div>
                ) : (
                  <div className="card !p-6 text-center text-[13px] text-zinc-400">
                    {`Chưa có mục tiêu nào cho tháng ${activeMonth}${
                      activeArea !== 'all' ? ' trong danh mục này' : ''
                    }. Hãy thêm mục tiêu đầu tiên bên dưới.`}
                  </div>
                )}
              </div>

              {/* Collapsible "Mục tiêu khác" */}
              {otherGoals.length > 0 && (
                <div className="space-y-2">
                  <button
                    type="button"
                    onClick={() => setOthersOpen((prev) => !prev)}
                    className="w-full flex items-center justify-between px-3 py-2.5 rounded-xl border border-zinc-200/70 dark:border-zinc-800 bg-white/70 dark:bg-zinc-900/50 text-[12.5px] font-medium text-zinc-600 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800/70 transition-colors cursor-pointer"
                  >
                    <span>Mục tiêu khác ({otherGoals.length})</span>
                    {othersOpen ? (
                      <ChevronUp className="w-4 h-4 text-zinc-400" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-zinc-400" />
                    )}
                  </button>
                  {othersOpen && (
                    <div className="space-y-2.5">
                      {otherGoals.map((it) => renderGoalCard(it))}
                    </div>
                  )}
                </div>
              )}
            </>

          {/* Flat dashed quick-add line at bottom of list */}
          <div className="pt-1">
            <div
              aria-hidden="true"
              style={{
                width: '8px',
                height: '1px',
                background: '#DDD5C7',
                margin: '12px 0 4px',
                pointerEvents: 'none',
              }}
            />
            <input
              type="text"
              className="monthly-quick-add-input w-full text-[13.5px] text-[#526071] dark:text-[#A0AEC0] placeholder:text-[#8A94A3] focus:text-[#1F2937] dark:focus:text-[#F3F4F6] outline-none transition-colors border-0 border-b border-dashed border-[#D6DCE4] dark:border-[#3A4352] focus:border-[#6488B4] dark:focus:border-[#7CA0CC] bg-transparent rounded-none"
              style={{
                background: 'transparent',
                borderRadius: 0,
                padding: '8px 4px',
              }}
              placeholder={`+ Thêm mục tiêu tháng ${activeMonth}, nhấn Enter...`}
              value={addTitle}
              onChange={(e) => {
                const val = e.target.value;
                setAddTitle(val);
                writeDraft(monthlyGoalDraftKey, val);
              }}
              onClick={(e) => e.stopPropagation()}
              onKeyDown={(e) => {
                e.stopPropagation();
                if (e.key === 'Enter' && !e.nativeEvent.isComposing) handleAddSubmit();
              }}
            />
          </div>
        </section>
      </div>

      {/* 3. Bottom area: slim collapsed year overview bar */}
      <div className="space-y-2.5 pt-2">
        <div className="card !p-3.5">
          <button
            type="button"
            onClick={() => setYearOverviewOpen((prev) => !prev)}
            className="w-full flex items-center justify-between gap-3 text-left cursor-pointer"
          >
            <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5 min-w-0">
              <span className="text-[13.5px] font-semibold text-zinc-800 dark:text-zinc-100">
                Xem toàn cảnh 12 tháng
              </span>
              <span className="text-[12px] text-zinc-400 tabular-nums">
                Năm {activeYear} · {allYearItemsByMonth.done}/{allYearItemsByMonth.total} mục tiêu xong
              </span>
            </div>
            <span className="text-[12px] text-zinc-500 inline-flex items-center gap-1 shrink-0 whitespace-nowrap">
              <span>{yearOverviewOpen ? 'Thu gọn' : 'Mở rộng'}</span>
              {yearOverviewOpen ? (
                <ChevronUp className="w-4 h-4" />
              ) : (
                <ChevronDown className="w-4 h-4" />
              )}
            </span>
          </button>

          {yearOverviewOpen && (
            <div className="mt-3.5 pt-3.5 border-t border-[#EEF2F6] dark:border-[#333B47]">
              <div className="monthly-overview-grid-12">
                {Array.from({ length: 12 }, (_, idx) => {
                  const n = idx + 1;
                  const monthItemsAll = allYearItemsByMonth.byMonth[n] || [];
                  const ms =
                    activeArea === 'all'
                      ? monthItemsAll
                      : monthItemsAll.filter(
                          (it) => getArea(store.areas, it.areaId).id === activeArea
                        );
                  const doneInM = ms.filter((it) => it.done || it.pct === 100).length;
                  const isOver = dragOverMonth === n;
                  const isCurrentSelected = activeMonth === n;
                  const moodHex = monthlyMoodColors?.[n] || null;

                  const seasonBg = [12, 1, 2].includes(n)
                    ? '#F1F6FB'
                    : [3, 4, 5].includes(n)
                      ? '#FBF2F4'
                      : [6, 7, 8].includes(n)
                        ? '#FCF7EC'
                        : '#F1F7F3';

                  return (
                    <div
                      key={n}
                      onClick={() => handleSelectMonth(n)}
                      style={{
                        backgroundColor: moodHex
                          ? `color-mix(in srgb, ${moodHex} 10%, ${seasonBg})`
                          : seasonBg,
                        border: isOver
                          ? '1.5px dashed #6488B4'
                          : isCurrentSelected
                            ? '1.5px solid #6488B4'
                            : undefined,
                        ...(!isOver && !isCurrentSelected
                          ? {
                              borderLeft:
                                n <= 6
                                  ? '2px solid rgba(100, 136, 180, 0.22)'
                                  : '2px solid rgba(194, 155, 97, 0.22)',
                            }
                          : {}),
                      }}
                      className={`month-overview-card relative rounded-[12px] p-3 transition-colors cursor-pointer min-h-[92px] flex flex-col dark:!bg-[#21262E] ${
                        !isOver && !isCurrentSelected
                          ? 'border border-[#E2E5EA] dark:border-[#333B47] hover:border-[#B9C8DB] dark:hover:border-[#4B5A70]'
                          : ''
                      }`}
                      onDragOver={(e) => {
                        e.preventDefault();
                        if (dragOverMonth !== n) setDragOverMonth(n);
                      }}
                      onDragLeave={(e) => {
                        if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                          setDragOverMonth(null);
                        }
                      }}
                      onDrop={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        setDragOverMonth(null);
                        const rawPayload = e.dataTransfer.getData('application/x-plos-month-item');
                        if (rawPayload) {
                          try {
                            const payload = JSON.parse(rawPayload) as {
                              kind: 'action' | 'month' | 'focus';
                              id: string;
                              goalId?: string;
                              fromMonth: number;
                            };
                            if (payload.fromMonth === n) return;
                            if (payload.kind === 'action' && payload.goalId) {
                              onUpdateYearMilestone?.(payload.goalId, payload.id, (prev) => ({
                                ...prev,
                                dueDate: shiftDueDateToMonth(prev.dueDate, activeYear, n),
                              }));
                            } else if (payload.kind === 'month') {
                              onDropMonthGoal(payload.id, n);
                            } else if (payload.kind === 'focus') {
                              const srcItems = allYearItemsByMonth.byMonth[payload.fromMonth] || [];
                              const found = srcItems.find(
                                (it) => it.kind === 'focus' && it.id === payload.id
                              );
                              if (found && found.kind === 'focus') {
                                handleMoveFocusToMonth(found.raw, payload.fromMonth, n);
                              }
                            }
                            return;
                          } catch {
                            // fall through to text/plain
                          }
                        }
                        const id = e.dataTransfer.getData('text/plain');
                        if (id) onDropMonthGoal(id, n);
                      }}
                    >
                      {isCurrentSelected && (
                        <div aria-hidden="true" className="monthly-honey-tape" />
                      )}
                      <div
                        style={{
                          borderBottom: '1px solid #EAE3D7',
                          paddingBottom: '4px',
                          marginBottom: '5px',
                        }}
                        className="flex items-center justify-between gap-2 dark:!border-b-[#333B47]"
                      >
                        <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
                          <span
                            className={`text-[13px] font-semibold tabular-nums ${
                              isCurrentSelected
                                ? 'text-[#3B6291] dark:text-[#9EC0E2]'
                                : 'text-[#1F2937] dark:text-[#F3F4F6]'
                            }`}
                          >
                            T{n}
                          </span>
                          <span
                            className="month-abbr-label text-[11.5px] text-[#9A9082] dark:text-[#8E96A4] leading-none"
                          >
                            {
                              [
                                'Jan',
                                'Feb',
                                'Mar',
                                'Apr',
                                'May',
                                'Jun',
                                'Jul',
                                'Aug',
                                'Sep',
                                'Oct',
                                'Nov',
                                'Dec',
                              ][n - 1]
                            }
                          </span>
                          <span
                            style={{
                              background: '#FAF7F0',
                              padding: '1px 6px',
                              clipPath:
                                'polygon(3px 0, calc(100% - 3px) 0, 100% 3px, 100% calc(100% - 3px), calc(100% - 3px) 100%, 3px 100%, 0 calc(100% - 3px), 0 3px)',
                              ...(doneInM === 0 && ms.length === 0
                                ? { fontStyle: 'italic', opacity: 0.75 }
                                : {}),
                            }}
                            className="text-[11.5px] text-[#526071] dark:text-[#A0AEC0] dark:!bg-[#1D222A] tabular-nums"
                          >
                            {doneInM}/{ms.length}
                          </span>
                        </div>
                        <ProgressRing
                          pct={ms.length > 0 ? Math.round((doneInM / ms.length) * 100) : 0}
                          color={
                            (ms[0]?.yearGoalId
                              ? yearGoalAccentMap.get(ms[0].yearGoalId) ||
                                effectiveYearlyExtras[String(activeYear)]?.byGoalId?.[
                                  ms[0].yearGoalId
                                ]?.accentColor
                              : undefined) || '#6488B4'
                          }
                        />
                      </div>

                      {ms.length > 0 ? (
                        <div className="flex flex-col gap-1.5 min-w-0">
                          {ms.map((it, mIdx) => {
                            const cleanedFull = cleanDisplayTitle(it.title);
                            const shortTitle = cleanDisplayTitle(
                              parseStepContent(cleanedFull).shortTitle || cleanedFull
                            );
                            const isItemDone = Boolean(it.done || it.pct === 100);
                            const itemAccent =
                              (it.yearGoalId ? yearGoalAccentMap.get(it.yearGoalId) : undefined) ||
                              (it.yearGoalId
                                ? effectiveYearlyExtras[String(activeYear)]?.byGoalId?.[
                                    it.yearGoalId
                                  ]?.accentColor
                                : undefined) ||
                              '#6488B4';
                            const showSeparator = ms.length >= 2 && mIdx < ms.length - 1;
                            return (
                              <div
                                key={`${it.kind}-${it.id}`}
                                draggable
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleSelectMonth(n);
                                }}
                                onDragStart={(e) => {
                                  const payload = JSON.stringify({
                                    kind: it.kind,
                                    id: it.id,
                                    goalId: it.kind === 'action' ? it.goalId : undefined,
                                    fromMonth: n,
                                  });
                                  e.dataTransfer.setData('application/x-plos-month-item', payload);
                                  e.dataTransfer.setData('text/plain', it.id);
                                  e.dataTransfer.effectAllowed = 'move';
                                }}
                                title={shortTitle}
                                style={{
                                  display: 'flex',
                                  alignItems: 'flex-start',
                                  gap: '6px',
                                  padding: '4px 6px',
                                  borderRadius: '6px',
                                  borderLeft: `3px solid ${itemAccent}`,
                                  ...(showSeparator
                                    ? {
                                        borderBottom: '1px solid rgba(229, 221, 208, 0.55)',
                                        paddingBottom: '5px',
                                        marginBottom: '4px',
                                      }
                                    : {}),
                                }}
                                className="min-w-0 bg-[rgba(255,255,255,0.72)] dark:bg-[#2A323D]/70 hover:bg-white dark:hover:bg-[#313B48] cursor-grab active:cursor-grabbing transition-colors"
                              >
                                <input
                                  type="checkbox"
                                  checked={isItemDone}
                                  onClick={(e) => e.stopPropagation()}
                                  onChange={() => handleTickItem(it)}
                                  aria-label={`Đánh dấu hoàn thành: ${shortTitle}`}
                                  style={{
                                    width: '14px',
                                    height: '14px',
                                    accentColor: itemAccent,
                                  }}
                                  className="shrink-0 cursor-pointer self-start mt-1"
                                />
                                <span
                                  style={{
                                    fontSize: '12.5px',
                                    lineHeight: 1.4,
                                    whiteSpace: 'normal',
                                    overflowWrap: 'break-word',
                                  }}
                                  className={`flex-1 min-w-0 break-words ${
                                    isItemDone
                                      ? 'line-through text-[#8A94A3] dark:text-[#7B8798]'
                                      : 'text-[#182230] dark:text-[#F3F4F6]'
                                  }`}
                                >
                                  {shortTitle}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      ) : (
                        <div className="text-[11.5px] text-[#8A94A3] dark:text-[#6B7787]">
                          Chưa có mục tiêu
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* 4. Flat monthly Reflection summary */}
      <section className="mt-[28px] pt-[20px] pb-[20px] border-t border-b border-[#EAE2D4] dark:border-[#333B47]">
        <div className="flex flex-wrap items-baseline justify-between gap-2 mb-3.5">
          <div className="flex flex-wrap items-baseline gap-2.5">
            <h3 className="font-serif italic text-[16px] font-semibold text-[#1E2530] dark:text-[#F3F4F6] tracking-[-0.01em] m-0">
              Reflection tháng {activeMonth}
            </h3>
            <span
              style={{ fontVariantNumeric: 'tabular-nums' }}
              className="text-[12px] text-[#566170] dark:text-[#A0AEC0]"
            >
              {monthReflections.length} ngày
            </span>
          </div>
          {monthReflections.length > 5 && (
            <button
              type="button"
              onClick={() => setShowAllReflections((prev) => !prev)}
              className="text-[11.5px] font-medium text-[#566170] dark:text-[#A0AEC0] hover:text-[#284A70] dark:hover:text-[#93B4DC] bg-transparent border-0 p-0 cursor-pointer transition-colors"
            >
              {showAllReflections ? 'Thu gọn' : `Xem tất cả (${monthReflections.length})`}
            </button>
          )}
        </div>

        {monthReflections.length === 0 ? (
          <p className="text-[12.5px] text-[#8E8579] dark:text-[#8E9AA9] italic m-0">
            Chưa có ghi chép Reflection trong tháng này.
          </p>
        ) : (
          <div className="divide-y divide-[#EAE2D4]/65 dark:divide-[#333B47]/65">
            {(showAllReflections ? monthReflections : monthReflections.slice(0, 5)).map(
              (entry) => (
                <div
                  key={entry.dateKey}
                  className="py-3 first:pt-1 last:pb-1 flex flex-col sm:flex-row sm:items-baseline gap-1.5 sm:gap-5"
                >
                  <button
                    type="button"
                    onClick={() => onOpenDailyDate?.(entry.dateKey)}
                    title={`Mở Daily ngày ${entry.ddmm}/${activeYear} để chỉnh sửa`}
                    className="inline-flex items-center gap-2 shrink-0 self-start bg-transparent border-0 p-0 cursor-pointer group text-left"
                  >
                    {entry.moodBg && (
                      <span
                        aria-label={entry.moodLabel ? `Mood: ${entry.moodLabel}` : 'Mood'}
                        title={entry.moodLabel || undefined}
                        className="w-2.5 h-2.5 rounded-full shrink-0 ring-1 ring-black/10 dark:ring-white/15"
                        style={{ background: entry.moodBg }}
                      />
                    )}
                    <span
                      style={{ fontVariantNumeric: 'tabular-nums' }}
                      className="text-[12.5px] font-semibold text-[#566170] dark:text-[#A0AEC0] group-hover:text-[#284A70] dark:group-hover:text-[#93B4DC] group-hover:underline underline-offset-4 transition-colors"
                    >
                      {entry.ddmm}
                    </span>
                  </button>
                  <p
                    style={{
                      fontSize: '13px',
                      lineHeight: 1.6,
                      maxWidth: '68ch',
                      whiteSpace: 'pre-wrap',
                    }}
                    className="m-0 flex-1 min-w-0 break-words text-[#1E2530] dark:text-[#F3F4F6]"
                  >
                    {entry.text}
                  </p>
                </div>
              )
            )}
          </div>
        )}
      </section>

      {(() => {
        const targetItem = momentTarget
          ? activeItems.find((it) => it.kind === momentTarget.kind && it.id === momentTarget.id) ||
            buildUnifiedForMonth(activeMonth, true).find(
              (it) => it.kind === momentTarget.kind && it.id === momentTarget.id
            )
          : undefined;
        const rawMonthGoal =
          !targetItem && momentTarget?.kind === 'month'
            ? monthsForYear.find((m) => m.id === momentTarget.id)
            : undefined;
        const targetTitle = targetItem?.title || rawMonthGoal?.t || '';
        const targetMoments: GoalMoment[] =
          targetItem?.raw.moments || rawMonthGoal?.moments || [];
        const targetMonth =
          targetItem?.kind === 'month'
            ? targetItem.raw.m
            : rawMonthGoal?.m || activeMonth;

        return (
          <MomentPinModal
            open={Boolean(momentTarget && (targetItem || rawMonthGoal))}
            goalTitle={targetTitle}
            defaultMonth={targetMonth}
            activeYear={activeYear}
            visionItems={visionForYear}
            moments={targetMoments}
            onAddMoment={(moment) => {
              if (!momentTarget) return;
              if (momentTarget.kind === 'action' && targetItem?.kind === 'action') {
                onUpdateYearMilestone?.(targetItem.goalId, targetItem.id, (prev) => ({
                  ...prev,
                  moments: [moment, ...(prev.moments || [])],
                }));
              } else if (momentTarget.kind === 'month') {
                onUpdateMonthGoalMoments?.(momentTarget.id, [moment, ...targetMoments]);
              } else {
                onUpdateMonthlyExtra(monthKey, (prev) => ({
                  ...prev,
                  focusGoals: prev.focusGoals.map((fg) =>
                    fg.id === momentTarget.id
                      ? { ...fg, moments: [moment, ...(fg.moments || [])] }
                      : fg
                  ),
                }));
              }
            }}
            onDeleteMoment={(mId) => {
              if (!momentTarget) return;
              if (momentTarget.kind === 'action' && targetItem?.kind === 'action') {
                onUpdateYearMilestone?.(targetItem.goalId, targetItem.id, (prev) => {
                  const next = (prev.moments || []).filter((x) => x.id !== mId);
                  return { ...prev, moments: next.length > 0 ? next : undefined };
                });
              } else if (momentTarget.kind === 'month') {
                onUpdateMonthGoalMoments?.(
                  momentTarget.id,
                  targetMoments.filter((x) => x.id !== mId)
                );
              } else {
                onUpdateMonthlyExtra(monthKey, (prev) => ({
                  ...prev,
                  focusGoals: prev.focusGoals.map((fg) => {
                    if (fg.id !== momentTarget.id) return fg;
                    const next = (fg.moments || []).filter((x) => x.id !== mId);
                    return { ...fg, moments: next.length > 0 ? next : undefined };
                  }),
                }));
              }
            }}
            onClose={() => setMomentTarget(null)}
          />
        );
      })()}
    </div>
  );
};
