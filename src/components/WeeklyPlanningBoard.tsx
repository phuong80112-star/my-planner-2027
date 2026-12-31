import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, ChevronDown, ChevronRight, Clock, GripVertical, Plus, X } from 'lucide-react';
import type { ActiveFocusTask, AreaItem, MonthGoal, MonthGoalSubtask, RibbonBookmark, StoreState } from '../types';
import { T0, addDays, dm, parseStepContent, parseTask, uid, wStart } from '../utils/date';
import {
  QUADRANT_STYLES,
  emptyWeeklyPlanningNote,
  getAssignedDates,
  getBaseWeeklySyncId,
  getFlexibleCompletedDates,
  getWeeklyTarget,
  isoWeekKey,
  matchesWeeklySyncId,
  sortDayTasksByTime,
  type MatrixBucket,
  type MatrixQuadrant,
  type WeeklyPlanTask,
  type WeeklyPlanningNote,
  type WeeklyPlanningNotesStore,
} from '../utils/weeklyPlanning';
import {
  normalizeTitle,
  type MonthlyPlanningExtrasStore,
  type YearlyGoalsExtrasStore,
} from '../utils/planningExtras';
import { cleanDisplayTitle, getMonthItems } from '../utils/monthItems';
import { inferAreaForTask, lookupFamiliarTaskSchedule } from '../utils/smartAutomation';
import { getArea, getItemYear } from '../utils/storage';
import type { CrossTierJumpTarget } from '../utils/navigation';
import { clearDraft, readDraft, writeDraft } from '../utils/drafts';
import { getSeriesMatches, type TaskSeriesScope } from '../utils/taskSeries';
import { getDomainBlockStyle } from '../utils/domainStyle';
import { RecurringScopeBar } from './RecurringScopeBar';
import { RepeatTaskPopover, expandRepeatDates, type RepeatTaskConfig } from './RepeatTaskPopover';
import { AreaDot } from './UiShared';

export type WeeklyTaskSyncAction =
  | { type: 'toggle'; syncId: string; done: boolean }
  | {
      type: 'rename';
      syncId: string;
      title: string;
      startTime?: string;
      endTime?: string;
      durationMinutes?: number;
    }
  | { type: 'delete'; syncId: string }
  | { type: 'quadrant'; syncId: string; quadrant?: MatrixQuadrant; autoMit?: boolean }
  | { type: 'area'; syncId: string; areaId: string }
  | { type: 'removeDate'; syncId: string; date: string }
  | { type: 'moveDate'; syncId: string; fromDate: string; toDate: string };

interface WeeklyPlanningBoardProps {
  store: StoreState;
  activeYear: number;
  wm: number;
  weekNum: number;
  totalWeeks: number;
  monthGoals: MonthGoal[];
  selectedGoalId: string | null;
  onClearSelectedGoal: () => void;
  onChangeWeekNum: (w: number) => void;
  noteData: WeeklyPlanningNote | undefined;
  allPlanningNotes?: WeeklyPlanningNotesStore;
  monthlyExtras?: MonthlyPlanningExtrasStore;
  yearlyExtras?: YearlyGoalsExtrasStore;
  onUpdateNote: (
    weekKey: string,
    updater: (prev: WeeklyPlanningNote) => WeeklyPlanningNote
  ) => void;
  onPushToDaily: (
    title: string,
    date: string,
    autoMit: boolean,
    matrixTag?: MatrixQuadrant,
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
    quadrant?: MatrixQuadrant;
  }) => void;
  onRenameLinkedActionStep?: (stepId: string, title: string) => void;
  activeFocusTask?: ActiveFocusTask | null;
  onPinFocusTask?: (task: ActiveFocusTask) => void;
  jumpTarget?: CrossTierJumpTarget | null;
  highlightedTaskId?: string | null;
  onJumpToParent?: (target: Omit<CrossTierJumpTarget, 'nonce'>) => void;
  onOpenDailyDate?: (dateStr: string) => void;
  ribbonBookmark?: RibbonBookmark | null;
  onToggleRibbonBookmark?: (next: RibbonBookmark) => void;
  onWeek7DaysStatsChange?: (stats: { total: number; done: number }) => void;
  onToast?: (msg: string) => void;
}

const DN = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
const WP_DND_MIME = 'application/x-plos-wp-planner';
const PRIORITIES: MatrixQuadrant[] = ['A', 'B', 'C', 'D'];
const PRIORITY_CYCLE: Array<MatrixQuadrant | undefined> = [undefined, 'A', 'B', 'C', 'D'];

interface FlatTaskEntry {
  bucket: MatrixBucket;
  item: WeeklyPlanTask;
  dailyId?: string; // Set when sourced directly from store.daily (Single Source of Truth)
}

interface DragPayload {
  bucket: MatrixBucket;
  id: string;
  fromDate: string | null;
  dailyId?: string;
  altKey?: boolean;
}

const getBucketList = (note: WeeklyPlanningNote, bucket: MatrixBucket): WeeklyPlanTask[] =>
  bucket === 'inbox' ? note.inbox : note.matrix[bucket];

const setBucketList = (
  note: WeeklyPlanningNote,
  bucket: MatrixBucket,
  list: WeeklyPlanTask[]
): WeeklyPlanningNote => {
  if (bucket === 'inbox') return { ...note, inbox: list };
  return {
    ...note,
    matrix: {
      ...note.matrix,
      [bucket]: list,
    },
  };
};

interface AreaAccent {
  label: string;
  borderHex: string;
  dotHex: string;
  labelColor: string;
}

type AreaKind = 'work' | 'learn' | 'self';

const getAreaKind = (area: AreaItem | undefined, fallbackId: string): AreaKind => {
  const idLower = (area?.id || fallbackId || '').toLowerCase();
  const nameLower = (area?.n || '').toLowerCase();
  const colorLower = (area?.c || '').toLowerCase();

  if (
    idLower.includes('self') ||
    idLower.includes('health') ||
    idLower.includes('personal') ||
    nameLower.includes('bản thân') ||
    nameLower.includes('sức khỏe') ||
    nameLower.includes('lối sống') ||
    colorLower === 'sage' ||
    colorLower === 'green' ||
    colorLower === 'emerald' ||
    colorLower === 'mint'
  ) {
    return 'self';
  }

  if (
    idLower.includes('learn') ||
    idLower.includes('study') ||
    nameLower.includes('học tập') ||
    nameLower.includes('nghiên cứu') ||
    colorLower === 'sand' ||
    colorLower === 'amber' ||
    colorLower === 'gold' ||
    colorLower === 'violet' ||
    colorLower === 'yellow' ||
    colorLower === 'orange'
  ) {
    return 'learn';
  }

  return 'work';
};

const getAreaAccent = (areas: AreaItem[], areaId: string): AreaAccent => {
  const area = areas.find((a) => a.id === areaId);
  const kind = getAreaKind(area, areaId);

  if (kind === 'self') {
    return {
      label: 'Bản thân',
      borderHex: '#7B9E87',
      dotHex: '#7B9E87',
      labelColor: '#4A6F57',
    };
  }

  if (kind === 'learn') {
    return {
      label: 'Học tập',
      borderHex: '#C29B61',
      dotHex: '#C29B61',
      labelColor: '#8C6830',
    };
  }

  return {
    label: 'Công việc',
    borderHex: '#6488B4',
    dotHex: '#6488B4',
    labelColor: '#3B6291',
  };
};

const formatCleanTimeLabel = (startTime?: string, endTime?: string): string => {
  const clean = (s?: string) => (s || '').trim().replace(/^[^\d]+/, '').trim();
  const st = clean(startTime);
  if (!st) return '';
  const en = clean(endTime);
  return en ? `${st}–${en}` : st;
};

const resolveAreaCycleIds = (areas: AreaItem[]): string[] => {
  const pick = (kind: AreaKind): string | undefined =>
    areas.find((a) => getAreaKind(a, a.id) === kind)?.id;
  const ordered = [pick('work'), pick('learn'), pick('self')].filter(
    (id): id is string => Boolean(id)
  );
  const unique = Array.from(new Set(ordered));
  return unique.length > 0 ? unique : areas.map((a) => a.id);
};

const MONTHLY_GOAL_TEXT_RE = /^Tháng\s+\d{1,2}(\s*\/\s*\d{4})?\s*[—–\-:]/i;

const isMonthlyGoalItem = (
  item: WeeklyPlanTask,
  monthGoalTitlesNorm?: Set<string>
): boolean => {
  if (item.linkedActionStepId) return false;
  if (item.createdFromActionPlan === true || Boolean(item.sourceActionId)) return true;
  if (MONTHLY_GOAL_TEXT_RE.test((item.text || '').trim())) return true;
  if (item.linkedMonthGoalId && monthGoalTitlesNorm) {
    return monthGoalTitlesNorm.has(normalizeTitle(item.text));
  }
  return false;
};

const getMonthlyGoalChipLabel = (text: string): string => {
  const clean = (text || '').trim();
  const parsed = parseStepContent(clean);
  return (parsed.shortTitle || clean).replace(/\s*\(\s*\)\s*/g, ' ').trim();
};

export const WeeklyPlanningBoard: React.FC<WeeklyPlanningBoardProps> = ({
  store,
  activeYear,
  wm,
  weekNum,
  totalWeeks,
  monthGoals,
  selectedGoalId,
  noteData,
  allPlanningNotes,
  monthlyExtras,
  yearlyExtras,
  onUpdateNote,
  onPushToDaily,
  onSyncWeeklyTaskToDaily,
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
  onOpenDailyDate,
  ribbonBookmark,
  onToggleRibbonBookmark,
  onWeek7DaysStatsChange,
  onToast,
}) => {
  const notify = onToast || ((_m: string) => {});
  const safeWeek = Math.min(Math.max(1, weekNum), Math.max(1, totalWeeks));
  const monStr = useMemo(() => wStart(wm, safeWeek, activeYear), [wm, safeWeek, activeYear]);
  const weekKey = useMemo(() => isoWeekKey(monStr), [monStr]);
  const weekDates = useMemo(
    () => Array.from({ length: 7 }, (_, i) => addDays(monStr, i)),
    [monStr]
  );
  const today = T0();
  const note = noteData ?? emptyWeeklyPlanningNote();

  // Quick-add form state
  const [newText, setNewText] = useState<string>(() => readDraft(`draft:weeklyPool:${weekKey}`));
  const [newPriority, setNewPriority] = useState<MatrixQuadrant | undefined>(undefined);
  const [newAreaId, setNewAreaId] = useState<string>(() => store.areas[0]?.id || 'work');
  const [hasManualArea, setHasManualArea] = useState<boolean>(false);
  const [poolRepeat, setPoolRepeat] = useState<RepeatTaskConfig>({ days: [], count: 1 });
  const [dayRepeat, setDayRepeat] = useState<RepeatTaskConfig>({ days: [], count: 1 });
  const [dayRepeatOpen, setDayRepeatOpen] = useState<boolean>(false);
  const dayRepeatOpenRef = useRef<boolean>(false);
  dayRepeatOpenRef.current = dayRepeatOpen;

  // Drag & drop state
  const [dragOverZone, setDragOverZone] = useState<string | null>(null); // 'pool' | dateStr
  const dragPayloadRef = useRef<DragPayload | null>(null);

  // Inline rename
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingVal, setEditingVal] = useState<string>('');
  const [pendingScope, setPendingScope] = useState<{
    dailyId: string;
    dateStr: string;
    kind: 'edit' | 'area' | 'delete';
    actionLabel: string;
    tone?: 'default' | 'danger';
    rawText?: string;
    areaId?: string;
    futureCount: number;
    totalCount: number;
  } | null>(null);

  const requestDailyEdit = (dailyId: string, dateStr: string, rawText: string) => {
    const dt = store.daily.find((x) => x.id === dailyId);
    if (!dt) {
      onUpdateDailyTask?.(dailyId, rawText, 'single');
      return;
    }
    const matches = getSeriesMatches(store.daily, dt);
    if (matches.count >= 2) {
      setPendingScope({
        dailyId,
        dateStr,
        kind: 'edit',
        actionLabel: 'Áp dụng thay đổi',
        rawText,
        futureCount: matches.future.length,
        totalCount: matches.count,
      });
    } else {
      onUpdateDailyTask?.(dailyId, rawText, 'single');
    }
  };

  const requestDailyArea = (dailyId: string, dateStr: string, nextAreaId: string) => {
    const dt = store.daily.find((x) => x.id === dailyId);
    if (!dt) {
      onUpdateDailyTaskArea?.(dailyId, nextAreaId, 'single');
      return;
    }
    const matches = getSeriesMatches(store.daily, dt);
    if (matches.count >= 2) {
      const areaName = store.areas.find((a) => a.id === nextAreaId)?.n || 'lĩnh vực mới';
      setPendingScope({
        dailyId,
        dateStr,
        kind: 'area',
        actionLabel: `Đổi → ${areaName}`,
        areaId: nextAreaId,
        futureCount: matches.future.length,
        totalCount: matches.count,
      });
    } else {
      onUpdateDailyTaskArea?.(dailyId, nextAreaId, 'single');
    }
  };

  const requestDailyDelete = (dailyId: string, dateStr: string) => {
    const dt = store.daily.find((x) => x.id === dailyId);
    if (!dt) {
      onDeleteDailyTask?.(dailyId, 'single');
      return;
    }
    const matches = getSeriesMatches(store.daily, dt);
    if (matches.count >= 2) {
      setPendingScope({
        dailyId,
        dateStr,
        kind: 'delete',
        actionLabel: 'Xóa buổi lặp lại',
        tone: 'danger',
        futureCount: matches.future.length,
        totalCount: matches.count,
      });
    } else {
      onDeleteDailyTask?.(dailyId, 'single');
    }
  };

  const confirmPendingScope = (scope: TaskSeriesScope) => {
    if (!pendingScope) return;
    const act = pendingScope;
    setPendingScope(null);
    if (act.kind === 'edit' && act.rawText !== undefined) {
      onUpdateDailyTask?.(act.dailyId, act.rawText, scope);
    } else if (act.kind === 'area' && act.areaId) {
      onUpdateDailyTaskArea?.(act.dailyId, act.areaId, scope);
    } else if (act.kind === 'delete') {
      onDeleteDailyTask?.(act.dailyId, scope);
    }
  };

  // Quick-add directly inside each T2-CN day column (restored from sessionStorage drafts)
  const [quickAddDate, setQuickAddDate] = useState<string | null>(() => {
    const active = readDraft('draft:weeklyDayActive');
    if (active && weekDates.includes(active) && readDraft(`draft:weeklyDay:${active}`).trim()) {
      return active;
    }
    return null;
  });
  const [quickAddText, setQuickAddText] = useState<string>(() => {
    const active = readDraft('draft:weeklyDayActive');
    if (active && weekDates.includes(active)) {
      return readDraft(`draft:weeklyDay:${active}`);
    }
    return '';
  });
  const quickAddInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setNewText(readDraft(`draft:weeklyPool:${weekKey}`));
    const active = readDraft('draft:weeklyDayActive');
    if (active && weekDates.includes(active)) {
      const savedDraft = readDraft(`draft:weeklyDay:${active}`);
      if (savedDraft.trim()) {
        setQuickAddDate(active);
        setQuickAddText(savedDraft);
      } else {
        setQuickAddDate(null);
        setQuickAddText('');
      }
    } else {
      setQuickAddDate(null);
      setQuickAddText('');
    }
  }, [weekKey, activeYear, weekDates]);

  // 1200ms delayed strikethrough state before moving task into "Đã xong (N)"
  const [pendingDoneIds, setPendingDoneIds] = useState<Record<string, number>>({});
  const [expandedDoneDates, setExpandedDoneDates] = useState<Record<string, boolean>>({});
  const [pastDayExpandedMap, setPastDayExpandedMap] = useState<Record<string, boolean>>({});
  const [isNarrowViewport, setIsNarrowViewport] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth < 900 : false
  );
  const completingTimersRef = useRef<Record<string, number>>({});
  const [flashedChipTaskId, setFlashedChipTaskId] = useState<{
    taskId: string;
    color: string;
  } | null>(null);
  const flashChipTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(max-width: 899px)');
    const update = () => setIsNarrowViewport(mq.matches);
    update();
    if (typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', update);
      return () => mq.removeEventListener('change', update);
    }
    mq.addListener(update);
    return () => mq.removeListener(update);
  }, []);

  useEffect(() => {
    const timers = completingTimersRef.current;
    return () => {
      Object.values(timers).forEach((tid) => window.clearTimeout(tid));
      if (flashChipTimerRef.current !== null) {
        window.clearTimeout(flashChipTimerRef.current);
      }
    };
  }, []);

  const makeDoneKey = (item: WeeklyPlanTask, dateCtx?: string) =>
    dateCtx ? `${item.id}__${dateCtx}` : item.id;

  const scheduleDoneAnim = (key: string, willDone: boolean) => {
    const prevTimer = completingTimersRef.current[key];
    if (prevTimer) {
      window.clearTimeout(prevTimer);
      delete completingTimersRef.current[key];
    }
    if (willDone) {
      const tid = window.setTimeout(() => {
        delete completingTimersRef.current[key];
        setPendingDoneIds((prev) => {
          if (prev[key] === undefined) return prev;
          const next = { ...prev };
          delete next[key];
          return next;
        });
      }, 1200);
      completingTimersRef.current[key] = tid;
      setPendingDoneIds((prev) => ({ ...prev, [key]: tid }));
    } else {
      setPendingDoneIds((prev) => {
        if (prev[key] === undefined) return prev;
        const next = { ...prev };
        delete next[key];
        return next;
      });
    }
  };

  useEffect(() => {
    if (jumpTarget?.kind !== 'weekly_task' || !jumpTarget.id) return;
    const timer = window.setTimeout(() => {
      const el = document.querySelector(`[data-weekly-task-id="${jumpTarget.id}"]`);
      el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 80);
    return () => window.clearTimeout(timer);
  }, [jumpTarget]);

  const activeAreaId = store.areas.some((a) => a.id === newAreaId)
    ? newAreaId
    : store.areas[0]?.id || 'work';

  const patchNote = (updater: (prev: WeeklyPlanningNote) => WeeklyPlanningNote) => {
    onUpdateNote(weekKey, updater);
  };


  // Flatten all weekly plan tasks across inbox + A/B/C/D (preserving all saved data)
  const allEntries: FlatTaskEntry[] = useMemo(() => {
    const out: FlatTaskEntry[] = [];
    note.inbox.forEach((item) => out.push({ bucket: 'inbox', item }));
    PRIORITIES.forEach((q) => {
      note.matrix[q].forEach((item) => out.push({ bucket: q, item }));
    });
    if (selectedGoalId) {
      return out.filter((e) => e.item.linkedMonthGoalId === selectedGoalId);
    }
    return out;
  }, [note, selectedGoalId]);

  const goalById = useMemo(() => new Map(monthGoals.map((g) => [g.id, g])), [monthGoals]);

  const safeYearlyExtras = useMemo<YearlyGoalsExtrasStore>(
    () => yearlyExtras || {},
    [yearlyExtras]
  );

  const getTaskAreaId = (item: WeeklyPlanTask): string => {
    if (item.manualArea && item.areaId) return item.areaId;
    return inferAreaForTask({
      title: item.text,
      linkedMonthGoalId: item.linkedMonthGoalId,
      linkedGoalId: item.linkedGoalId,
      store,
      yearlyExtras: safeYearlyExtras,
      fallbackAreaId: item.areaId || store.areas[0]?.id || 'work',
    });
  };

  // Top pool: unassigned tasks + flexible tasks that still have open slots to hit N/week
  const poolEntries = useMemo(() => {
    return allEntries.filter(({ item }) => {
      const assigned = getAssignedDates(item).filter((d) => weekDates.includes(d));
      if (item.scheduleMode === 'flexible') {
        return assigned.length < getWeeklyTarget(item);
      }
      return assigned.length === 0;
    });
  }, [allEntries, weekDates]);

  // Single Source of Truth: shared getMonthItems(activeYear, wm) selector
  const monthItemsForWeek = useMemo(
    () =>
      getMonthItems({
        store,
        year: activeYear,
        month: wm,
        yearlyExtras: safeYearlyExtras,
        monthlyExtras,
        areaFilter: 'all',
      }),
    [store, activeYear, wm, safeYearlyExtras, monthlyExtras]
  );

  const yearGoalAccentMap = useMemo(() => {
    const palette = ['#6488B4', '#C29B61', '#7B9E87', '#C48B9F', '#8E86B8', '#CF9572'];
    const map = new Map<string, string>();
    let order = 0;
    const byGoal = safeYearlyExtras[String(activeYear)]?.byGoalId;
    const yearsForYear = store.years.filter((y) => getItemYear(y) === activeYear);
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
  }, [store.areas, store.years, activeYear, safeYearlyExtras]);

  // Separate user-created draggable tasks (TASKS OF THE WEEK) from guiding chips ("Trọng tâm tuần").
  // Guiding chips derive DIRECTLY from subtasks in column "Tuần k" of Monthly Goals for (activeYear, wm).
  const { userPoolEntries, guidingChips } = useMemo(() => {
    const monthGoalTitlesNorm = new Set<string>(
      monthItemsForWeek.map((it) => normalizeTitle(cleanDisplayTitle(it.title))).filter(Boolean)
    );
    const user: FlatTaskEntry[] = [];
    const chips: Array<{
      key: string;
      id: string;
      label: string;
      goalTitle: string;
      accentColor: string;
    }> = [];

    // Keep legacy monthly-goal chip items out of TASKS OF THE WEEK without hiding concrete user child tasks
    poolEntries.forEach((entry) => {
      if (!isMonthlyGoalItem(entry.item, monthGoalTitlesNorm)) {
        user.push(entry);
      }
    });

    const seenSubIds = new Set<string>();
    const maxWeeks = Math.max(1, totalWeeks);
    const getSubtaskWeek = (st: MonthGoalSubtask): number => {
      if (typeof st.weekIndex === 'number' && Number.isFinite(st.weekIndex) && st.weekIndex >= 1) {
        return Math.max(1, Math.min(maxWeeks, Math.floor(st.weekIndex)));
      }
      return 1;
    };

    monthItemsForWeek.forEach((it) => {
      if (it.kind !== 'action' && it.kind !== 'month') return;
      const subtasks = it.raw.subtasks || [];
      if (subtasks.length === 0) return;

      const parentGoalTitle = cleanDisplayTitle(getMonthlyGoalChipLabel(it.title));
      const accentColor =
        (it.yearGoalId ? yearGoalAccentMap.get(it.yearGoalId) : undefined) ||
        (it.yearGoalId ? safeYearlyExtras[String(activeYear)]?.byGoalId?.[it.yearGoalId]?.accentColor : undefined) ||
        getAreaAccent(store.areas, it.areaId).dotHex ||
        '#6488B4';

      subtasks.forEach((st) => {
        if (!st || !st.t?.trim()) return;
        const matchesWeek = st.weekKey
          ? st.weekKey === weekKey || (typeof st.weekIndex === 'number' && getSubtaskWeek(st) === safeWeek)
          : getSubtaskWeek(st) === safeWeek;
        if (!matchesWeek) return;
        if (seenSubIds.has(st.id)) return;
        seenSubIds.add(st.id);
        chips.push({
          key: `${it.id}__${st.id}`,
          id: st.id,
          label: cleanDisplayTitle(st.t),
          goalTitle: parentGoalTitle,
          accentColor,
        });
      });
    });

    return { userPoolEntries: user, guidingChips: chips };
  }, [
    poolEntries,
    monthItemsForWeek,
    totalWeeks,
    safeWeek,
    weekKey,
    yearGoalAccentMap,
    safeYearlyExtras,
    activeYear,
    store.areas,
  ]);

  // Day columns map — TRUE 2-way Single Source of Truth with store.daily
  const tasksByDate = useMemo(() => {
    const map: Record<string, FlatTaskEntry[]> = {};
    const linkedBaseIdsByDate: Record<string, Set<string>> = {};
    weekDates.forEach((d) => {
      map[d] = [];
      linkedBaseIdsByDate[d] = new Set<string>();
    });

    // Helper lookup for live Daily done/title/area state on synced WeeklyPlanTasks
    const dailyByDateAndBase = new Map<string, (typeof store.daily)[number]>();
    store.daily.forEach((dt) => {
      const base = getBaseWeeklySyncId(dt.syncId);
      if (base && map[dt.date]) {
        dailyByDateAndBase.set(`${dt.date}__${base}`, dt);
      }
    });

    allEntries.forEach((entry) => {
      const assigned = getAssignedDates(entry.item);
      assigned.forEach((d) => {
        if (!map[d]) return;
        const base = entry.item.syncId ? getBaseWeeklySyncId(entry.item.syncId) : '';
        if (base) linkedBaseIdsByDate[d].add(base);
        const liveDaily = base ? dailyByDateAndBase.get(`${d}__${base}`) : undefined;
        // Reflect live Daily task done/text/area when synced
        const mergedItem: WeeklyPlanTask = liveDaily
          ? {
              ...entry.item,
              text: liveDaily.t || entry.item.text,
              areaId: liveDaily.area || entry.item.areaId,
              manualArea: liveDaily.manualArea ?? entry.item.manualArea,
              startTime: liveDaily.startTime || liveDaily.start || undefined,
              endTime: liveDaily.end || undefined,
              durationMinutes: liveDaily.durationMinutes ?? entry.item.durationMinutes,
              createdAt: liveDaily.createdAt ?? entry.item.createdAt,
              updatedAt: liveDaily.updatedAt ?? entry.item.updatedAt,
              done:
                entry.item.scheduleMode === 'flexible'
                  ? entry.item.done
                  : Boolean(liveDaily.done),
            }
          : entry.item;
        map[d].push({
          bucket: entry.bucket,
          item: mergedItem,
          dailyId: liveDaily?.id,
        });
      });
    });

    // Include ALL concrete tasks created directly on Daily (Task of the day / timeline)
    if (!selectedGoalId) {
      store.daily.forEach((dt) => {
        if (!map[dt.date]) return;
        const base = getBaseWeeklySyncId(dt.syncId);
        if (base && linkedBaseIdsByDate[dt.date].has(base)) return;
        map[dt.date].push({
          bucket: dt.matrixTag || dt.quadrant || 'inbox',
          dailyId: dt.id,
          item: {
            id: `daily_${dt.id}`,
            text: dt.t,
            done: Boolean(dt.done),
            areaId: dt.area || store.areas[0]?.id || 'work',
            manualArea: dt.manualArea,
            syncId: dt.syncId,
            assignedDates: [dt.date],
            pushedDate: dt.date,
            quadrant: dt.matrixTag || dt.quadrant,
            linkedActionStepId: dt.linkedActionStepId,
            startTime: dt.startTime || dt.start || undefined,
            endTime: dt.end || undefined,
            durationMinutes: dt.durationMinutes,
            createdAt: dt.createdAt,
            updatedAt: dt.updatedAt,
          },
        });
      });
    }

    weekDates.forEach((d) => {
      map[d] = sortDayTasksByTime(map[d]);
    });

    return map;
  }, [allEntries, weekDates, store.daily, store.areas, selectedGoalId]);

  const week7DaysStats = useMemo(() => {
    let total = 0;
    let done = 0;
    weekDates.forEach((dateStr) => {
      const entries = tasksByDate[dateStr] || [];
      entries.forEach(({ item }) => {
        total += 1;
        const isEntryDone =
          item.scheduleMode === 'flexible'
            ? getFlexibleCompletedDates(item).includes(dateStr)
            : item.done;
        const key = `${item.id}__${dateStr}`;
        if (isEntryDone && pendingDoneIds[key] === undefined) {
          done += 1;
        }
      });
    });
    return { total, done };
  }, [weekDates, tasksByDate, pendingDoneIds]);

  const lastEmittedWeekStatsRef = useRef<{ total: number; done: number } | null>(null);
  useEffect(() => {
    const prev = lastEmittedWeekStatsRef.current;
    if (prev && prev.total === week7DaysStats.total && prev.done === week7DaysStats.done) {
      return;
    }
    lastEmittedWeekStatsRef.current = week7DaysStats;
    onWeek7DaysStatsChange?.(week7DaysStats);
  }, [week7DaysStats, onWeek7DaysStatsChange]);

  const notesStoreForLookup: WeeklyPlanningNotesStore = useMemo(
    () => allPlanningNotes ?? { [weekKey]: note },
    [allPlanningNotes, weekKey, note]
  );

  const handleAddPoolTask = () => {
    const clean = newText.trim();
    if (!clean) return;
    const pr = parseTask(clean);
    if (pr.err) return;
    const finalTitle = pr.title || clean;
    const hasExplicitSchedule = pr.hasExplicitRange || pr.hasExplicitDuration || Boolean(pr.start);
    const familiar = !hasExplicitSchedule
      ? lookupFamiliarTaskSchedule({
          title: finalTitle,
          targetDate: '',
          daily: store.daily,
          weeklyNotes: notesStoreForLookup,
        })
      : {};
    const resolvedAreaId = hasManualArea
      ? activeAreaId
      : inferAreaForTask({
          title: finalTitle,
          linkedMonthGoalId: selectedGoalId || undefined,
          store,
          yearlyExtras: safeYearlyExtras,
          fallbackAreaId: activeAreaId,
        });
    const bucket: MatrixBucket = newPriority ?? 'inbox';
    const resolvedStart = pr.start || undefined;
    const resolvedEnd = pr.start ? pr.end : undefined;
    const resolvedDur = hasExplicitSchedule ? pr.durationMinutes : familiar.durationMinutes;

    if (poolRepeat.days.length > 0 && onBatchCreateRepeatTasks) {
      const targetDates = expandRepeatDates(monStr, poolRepeat);
      onBatchCreateRepeatTasks({
        title: finalTitle,
        targetDates,
        areaId: resolvedAreaId,
        startTime: resolvedStart,
        endTime: resolvedEnd,
        durationMinutes: resolvedDur,
        linkedMonthGoalId: selectedGoalId || undefined,
        quadrant: newPriority,
      });
      setNewText('');
      clearDraft(`draft:weeklyPool:${weekKey}`);
      setHasManualArea(false);
      setPoolRepeat({ days: [], count: 1 });
      return;
    }

    const nowTs = Date.now();
    const newItem: WeeklyPlanTask = {
      id: `wpt_${uid()}`,
      text: finalTitle,
      done: false,
      areaId: resolvedAreaId,
      createdAt: nowTs,
      updatedAt: nowTs,
      ...(newPriority ? { quadrant: newPriority } : {}),
      ...(selectedGoalId ? { linkedMonthGoalId: selectedGoalId } : {}),
      ...(resolvedStart ? { startTime: resolvedStart } : {}),
      ...(resolvedStart && resolvedEnd ? { endTime: resolvedEnd } : {}),
      ...(resolvedDur ? { durationMinutes: resolvedDur } : {}),
    };
    patchNote((prev) => setBucketList(prev, bucket, [...getBucketList(prev, bucket), newItem]));
    setNewText('');
    clearDraft(`draft:weeklyPool:${weekKey}`);
    setHasManualArea(false);
  };

  const handleQuickAddDayTask = (dateStr: string) => {
    const clean = quickAddText.trim();
    if (!clean) {
      setQuickAddDate(null);
      return;
    }
    const pr = parseTask(clean);
    if (pr.err) return;
    const finalTitle = pr.title || clean;
    const hasExplicitSchedule = pr.hasExplicitRange || pr.hasExplicitDuration || Boolean(pr.start);
    const familiar = !hasExplicitSchedule
      ? lookupFamiliarTaskSchedule({
          title: finalTitle,
          targetDate: dateStr,
          daily: store.daily,
          weeklyNotes: notesStoreForLookup,
        })
      : {};
    const resolvedAreaId = hasManualArea
      ? activeAreaId
      : inferAreaForTask({
          title: finalTitle,
          linkedMonthGoalId: selectedGoalId || undefined,
          store,
          yearlyExtras: safeYearlyExtras,
          fallbackAreaId: activeAreaId,
        });
    const resolvedStart = pr.start || undefined;
    const resolvedEnd = pr.start ? pr.end : undefined;
    const resolvedDur = hasExplicitSchedule ? pr.durationMinutes : familiar.durationMinutes;

    if (dayRepeat.days.length > 0 && onBatchCreateRepeatTasks) {
      const targetDates = expandRepeatDates(dateStr, dayRepeat);
      onBatchCreateRepeatTasks({
        title: finalTitle,
        targetDates,
        areaId: resolvedAreaId,
        startTime: resolvedStart,
        endTime: resolvedEnd,
        durationMinutes: resolvedDur,
        linkedMonthGoalId: selectedGoalId || undefined,
      });
      setQuickAddText('');
      clearDraft(`draft:weeklyDay:${dateStr}`);
      clearDraft('draft:weeklyDayActive');
      setHasManualArea(false);
      setDayRepeat({ days: [], count: 1 });
      setDayRepeatOpen(false);
      window.requestAnimationFrame(() => quickAddInputRef.current?.focus());
      return;
    }

    const id = `wpt_${uid()}`;
    const syncId = `wp_${weekKey}_${id}`;
    const nowTs = Date.now();
    const newItem: WeeklyPlanTask = {
      id,
      text: finalTitle,
      done: false,
      areaId: resolvedAreaId,
      syncId,
      assignedDates: [dateStr],
      pushedDate: dateStr,
      createdAt: nowTs,
      updatedAt: nowTs,
      ...(selectedGoalId ? { linkedMonthGoalId: selectedGoalId } : {}),
      ...(resolvedStart ? { startTime: resolvedStart } : {}),
      ...(resolvedStart && resolvedEnd ? { endTime: resolvedEnd } : {}),
      ...(resolvedDur ? { durationMinutes: resolvedDur } : {}),
    };
    patchNote((prev) => setBucketList(prev, 'inbox', [...prev.inbox, newItem]));
    onPushToDaily(
      finalTitle,
      dateStr,
      false,
      undefined,
      `${syncId}__${dateStr}`,
      false,
      {
        ...(resolvedStart ? { startTime: resolvedStart, endTime: resolvedEnd } : {}),
        ...(resolvedDur ? { durationMinutes: resolvedDur } : {}),
        areaId: resolvedAreaId,
        ...(selectedGoalId ? { linkedMonthGoalId: selectedGoalId } : {}),
      }
    );
    setQuickAddText('');
    clearDraft(`draft:weeklyDay:${dateStr}`);
    clearDraft('draft:weeklyDayActive');
    setHasManualArea(false);
    window.requestAnimationFrame(() => quickAddInputRef.current?.focus());
  };

  const handleDeleteTask = (bucket: MatrixBucket, item: WeeklyPlanTask) => {
    if (onDeleteWeeklyPlanTask) {
      onDeleteWeeklyPlanTask(weekKey, bucket, item);
      return;
    }
    if (item.syncId) {
      onSyncWeeklyTaskToDaily?.({ type: 'delete', syncId: item.syncId });
    }
    patchNote((prev) =>
      setBucketList(
        prev,
        bucket,
        getBucketList(prev, bucket).filter((x) => x.id !== item.id)
      )
    );
  };

  const handleToggleDone = (bucket: MatrixBucket, item: WeeklyPlanTask, dateCtx?: string) => {
    const isFlex = item.scheduleMode === 'flexible';
    const animKey = makeDoneKey(item, dateCtx);
    if (isFlex && dateCtx) {
      const curSet = new Set(getFlexibleCompletedDates(item));
      const willDone = !curSet.has(dateCtx);
      scheduleDoneAnim(animKey, willDone);
      if (willDone) curSet.add(dateCtx);
      else curSet.delete(dateCtx);
      const nextFlex = Array.from(curSet).sort();
      const target = getWeeklyTarget(item);
      const overallDone = nextFlex.length >= target;
      patchNote((prev) =>
        setBucketList(
          prev,
          bucket,
          getBucketList(prev, bucket).map((x) =>
            x.id === item.id
              ? {
                  ...x,
                  flexibleCompletedDates: nextFlex.length > 0 ? nextFlex : undefined,
                  done: overallDone,
                }
              : x
          )
        )
      );
      if (item.syncId) {
        onSyncWeeklyTaskToDaily?.({ type: 'toggle', syncId: `${item.syncId}__${dateCtx}`, done: willDone });
      }
      return;
    }

    const nextDone = !item.done;
    scheduleDoneAnim(animKey, nextDone);
    patchNote((prev) =>
      setBucketList(
        prev,
        bucket,
        getBucketList(prev, bucket).map((x) => (x.id === item.id ? { ...x, done: nextDone } : x))
      )
    );
    if (item.syncId) {
      onSyncWeeklyTaskToDaily?.({ type: 'toggle', syncId: item.syncId, done: nextDone });
    }
  };

  const handleCyclePriority = (bucket: MatrixBucket, item: WeeklyPlanTask) => {
    const curQ = bucket === 'inbox' ? undefined : bucket;
    const idx = PRIORITY_CYCLE.indexOf(curQ);
    const nextQ = PRIORITY_CYCLE[(idx + 1) % PRIORITY_CYCLE.length];
    const nextBucket: MatrixBucket = nextQ ?? 'inbox';
    const updatedItem: WeeklyPlanTask = { ...item, quadrant: nextQ };
    patchNote((prev) => {
      const withoutOld = setBucketList(
        prev,
        bucket,
        getBucketList(prev, bucket).filter((x) => x.id !== item.id)
      );
      return setBucketList(withoutOld, nextBucket, [...getBucketList(withoutOld, nextBucket), updatedItem]);
    });
    if (item.syncId) {
      onSyncWeeklyTaskToDaily?.({
        type: 'quadrant',
        syncId: item.syncId,
        quadrant: nextQ,
        autoMit: nextQ === 'A',
      });
    }
  };

  const handleCycleArea = (bucket: MatrixBucket, item: WeeklyPlanTask) => {
    const cycleIds = resolveAreaCycleIds(store.areas);
    if (cycleIds.length < 2) return;
    const curId = getTaskAreaId(item);
    const curIdx = cycleIds.indexOf(curId);
    const nextAreaId = cycleIds[(curIdx >= 0 ? curIdx + 1 : 0) % cycleIds.length];
    patchNote((prev) =>
      setBucketList(
        prev,
        bucket,
        getBucketList(prev, bucket).map((x) =>
          x.id === item.id ? { ...x, areaId: nextAreaId, manualArea: true } : x
        )
      )
    );
    if (item.syncId) {
      onSyncWeeklyTaskToDaily?.({
        type: 'area',
        syncId: item.syncId,
        areaId: nextAreaId,
      });
    }
  };

  const formatEditPrefill = (item: WeeklyPlanTask): string =>
    item.startTime
      ? `${item.startTime}${item.endTime ? `-${item.endTime}` : ''} ${item.text}`
      : item.text;

  const commitRename = (bucket: MatrixBucket, item: WeeklyPlanTask) => {
    const clean = editingVal.trim();
    setEditingId(null);
    if (!clean || clean === formatEditPrefill(item)) return;
    const pr = parseTask(clean);
    if (pr.err) return;
    const hasDur = pr.hasExplicitRange || pr.hasExplicitDuration || Boolean(pr.start);
    const nextTitle = pr.title || clean;
    const nextAreaId = item.manualArea && item.areaId
      ? item.areaId
      : inferAreaForTask({
          title: nextTitle,
          linkedMonthGoalId: item.linkedMonthGoalId,
          linkedGoalId: item.linkedGoalId,
          store,
          yearlyExtras: safeYearlyExtras,
          fallbackAreaId: item.areaId || store.areas[0]?.id || 'work',
        });
    patchNote((prev) =>
      setBucketList(
        prev,
        bucket,
        getBucketList(prev, bucket).map((x) =>
          x.id === item.id
            ? {
                ...x,
                text: nextTitle,
                areaId: nextAreaId,
                updatedAt: Date.now(),
                startTime: pr.start || undefined,
                endTime: pr.start ? pr.end : undefined,
                durationMinutes: hasDur ? pr.durationMinutes : undefined,
              }
            : x
        )
      )
    );
    if (item.syncId) {
      onSyncWeeklyTaskToDaily?.({
        type: 'rename',
        syncId: item.syncId,
        title: nextTitle,
        startTime: pr.start || undefined,
        endTime: pr.start ? pr.end : undefined,
        durationMinutes: hasDur ? pr.durationMinutes : undefined,
      });
      if (nextAreaId && nextAreaId !== item.areaId) {
        onSyncWeeklyTaskToDaily?.({
          type: 'area',
          syncId: item.syncId,
          areaId: nextAreaId,
        });
      }
    }
    if (item.linkedActionStepId) {
      onRenameLinkedActionStep?.(item.linkedActionStepId, nextTitle);
    }
  };

  const handleDayCardCommit = (
    bucket: MatrixBucket,
    item: WeeklyPlanTask,
    dateStr: string,
    dailyId?: string
  ) => {
    const clean = editingVal.trim();
    setEditingId(null);
    if (!clean || clean === formatEditPrefill(item)) return;
    if (dailyId && item.id.startsWith('daily_')) {
      requestDailyEdit(dailyId, dateStr, clean);
    } else {
      const pr = parseTask(clean);
      if (pr.err) return;
      const hasDur = pr.hasExplicitRange || pr.hasExplicitDuration || Boolean(pr.start);
      const nextTitle = pr.title || clean;
      const nextAreaId = item.manualArea && item.areaId
        ? item.areaId
        : inferAreaForTask({
            title: nextTitle,
            linkedMonthGoalId: item.linkedMonthGoalId,
            linkedGoalId: item.linkedGoalId,
            store,
            yearlyExtras: safeYearlyExtras,
            fallbackAreaId: item.areaId || store.areas[0]?.id || 'work',
          });
      patchNote((prev) =>
        setBucketList(
          prev,
          bucket,
          getBucketList(prev, bucket).map((x) =>
            x.id === item.id
              ? {
                  ...x,
                  text: nextTitle,
                  areaId: nextAreaId,
                  updatedAt: Date.now(),
                  startTime: pr.start || undefined,
                  endTime: pr.start ? pr.end : undefined,
                  durationMinutes: hasDur ? pr.durationMinutes : undefined,
                }
              : x
          )
        )
      );
      if (item.syncId) {
        onSyncWeeklyTaskToDaily?.({
          type: 'rename',
          syncId: item.syncId,
          title: nextTitle,
          startTime: pr.start || undefined,
          endTime: pr.start ? pr.end : undefined,
          durationMinutes: hasDur ? pr.durationMinutes : undefined,
        });
        if (nextAreaId && nextAreaId !== item.areaId) {
          onSyncWeeklyTaskToDaily?.({
            type: 'area',
            syncId: item.syncId,
            areaId: nextAreaId,
          });
        }
      }
      if (item.linkedActionStepId) {
        onRenameLinkedActionStep?.(item.linkedActionStepId, nextTitle);
      }
    }
  };

  const handleAssignToDate = (payload: DragPayload, targetDate: string) => {
    if (payload.fromDate === targetDate && !payload.altKey) return;

    if (payload.altKey) {
      if (payload.dailyId && payload.id.startsWith('daily_')) {
        const dt = store.daily.find((d) => d.id === payload.dailyId);
        if (dt) {
          onPushToDaily(
            dt.t,
            targetDate,
            Boolean(dt.mit),
            dt.matrixTag || dt.quadrant,
            undefined,
            false,
            {
              startTime: dt.startTime || dt.start,
              endTime: dt.end,
              durationMinutes: dt.durationMinutes,
              areaId: dt.area,
              linkedMonthGoalId: dt.mid || undefined,
              linkedGoalId: dt.linkedGoalId,
              linkedActionStepId: dt.linkedActionStepId,
            }
          );
          notify(`Đã sao chép sang ${targetDate.slice(8)}/${targetDate.slice(5, 7)}`);
        }
        return;
      }

      const list = getBucketList(note, payload.bucket);
      const item = list.find((x) => x.id === payload.id);
      if (!item) return;

      if (!payload.fromDate) {
        const newId = `wpt_${uid()}`;
        const syncId = `wp_${weekKey}_${newId}`;
        const matrixTag = payload.bucket === 'inbox' ? item.quadrant : payload.bucket;
        const newItem: WeeklyPlanTask = {
          ...item,
          id: newId,
          syncId,
          assignedDates: [targetDate],
          pushedDate: targetDate,
          done: false,
          updatedAt: Date.now(),
        };
        patchNote((prev) =>
          setBucketList(prev, payload.bucket, [...getBucketList(prev, payload.bucket), newItem])
        );
        onPushToDaily(
          item.text,
          targetDate,
          matrixTag === 'A',
          matrixTag,
          syncId,
          false,
          {
            startTime: item.startTime,
            endTime: item.endTime,
            durationMinutes: item.durationMinutes,
            areaId: getTaskAreaId(item),
            linkedMonthGoalId: item.linkedMonthGoalId,
            linkedGoalId: item.linkedGoalId,
            linkedActionStepId: item.linkedActionStepId,
          }
        );
        notify(`Đã sao chép sang ${targetDate.slice(8)}/${targetDate.slice(5, 7)}`);
        return;
      } else {
        const curDates = new Set(getAssignedDates(item));
        curDates.add(targetDate);
        const nextDates = Array.from(curDates).sort();
        const matrixTag = payload.bucket === 'inbox' ? item.quadrant : payload.bucket;
        const syncId = item.syncId || `wp_${weekKey}_${item.id}`;
        patchNote((prev) =>
          setBucketList(
            prev,
            payload.bucket,
            getBucketList(prev, payload.bucket).map((x) =>
              x.id === item.id
                ? { ...x, syncId, assignedDates: nextDates, pushedDate: nextDates[0] }
                : x
            )
          )
        );
        onPushToDaily(
          item.text,
          targetDate,
          matrixTag === 'A',
          matrixTag,
          `${syncId}__${targetDate}`,
          item.done,
          {
            startTime: item.startTime,
            endTime: item.endTime,
            durationMinutes: item.durationMinutes,
            areaId: getTaskAreaId(item),
          }
        );
        notify(`Đã sao chép sang ${targetDate.slice(8)}/${targetDate.slice(5, 7)}`);
        return;
      }
    }

    // Daily-only task dragged between T2-CN day columns
    if (payload.dailyId && payload.id.startsWith('daily_')) {
      onMoveDailyTaskDate?.(payload.dailyId, targetDate);
      return;
    }

    const list = getBucketList(note, payload.bucket);
    const item = list.find((x) => x.id === payload.id);
    if (!item) return;

    const syncId = item.syncId || `wp_${weekKey}_${item.id}`;
    const isFlex = item.scheduleMode === 'flexible';
    const curDates = new Set(getAssignedDates(item));
    const isMoveBetweenDays = Boolean(payload.fromDate);

    if (payload.fromDate) {
      curDates.delete(payload.fromDate);
    } else if (!isFlex) {
      // Fixed task dragged from pool gets assigned cleanly to targetDate
      curDates.clear();
    }
    curDates.add(targetDate);
    const nextDates = Array.from(curDates).sort();
    const matrixTag = payload.bucket === 'inbox' ? item.quadrant : payload.bucket;

    patchNote((prev) =>
      setBucketList(
        prev,
        payload.bucket,
        getBucketList(prev, payload.bucket).map((x) =>
          x.id === item.id
            ? {
                ...x,
                syncId,
                assignedDates: nextDates,
                pushedDate: nextDates[0],
                ...(isMoveBetweenDays && payload.fromDate !== targetDate
                  ? { rescheduleCount: (x.rescheduleCount || 0) + 1 }
                  : {}),
              }
            : x
        )
      )
    );

    if (isMoveBetweenDays && payload.fromDate && item.syncId) {
      const itemSyncId = item.syncId;
      const existsInDaily = store.daily.some(
        (d) => d.date === payload.fromDate && matchesWeeklySyncId(d.syncId, itemSyncId)
      );
      if (existsInDaily) {
        onSyncWeeklyTaskToDaily?.({
          type: 'moveDate',
          syncId: itemSyncId,
          fromDate: payload.fromDate,
          toDate: targetDate,
        });
        return;
      }
    }

    const flexDoneOnTarget = isFlex
      ? getFlexibleCompletedDates(item).includes(targetDate)
      : item.done;
    const familiar = !item.startTime
      ? lookupFamiliarTaskSchedule({
          title: item.text,
          targetDate,
          daily: store.daily,
          weeklyNotes: notesStoreForLookup,
        })
      : {};
    const pushStart = item.startTime;
    const pushEnd = item.startTime ? item.endTime : undefined;
    const pushDur = item.durationMinutes || familiar.durationMinutes;
    onPushToDaily(
      item.text,
      targetDate,
      matrixTag === 'A',
      matrixTag,
      syncId,
      flexDoneOnTarget,
      {
        ...(pushStart ? { startTime: pushStart, endTime: pushEnd } : {}),
        ...(pushDur ? { durationMinutes: pushDur } : {}),
        areaId: getTaskAreaId(item),
        ...(item.linkedMonthGoalId ? { linkedMonthGoalId: item.linkedMonthGoalId } : {}),
        ...(item.linkedGoalId ? { linkedGoalId: item.linkedGoalId } : {}),
        ...(item.linkedActionStepId ? { linkedActionStepId: item.linkedActionStepId } : {}),
      }
    );
  };

  const handleUnassignFromDate = (bucket: MatrixBucket, item: WeeklyPlanTask, dateStr: string) => {
    const nextDates = getAssignedDates(item).filter((d) => d !== dateStr);
    patchNote((prev) =>
      setBucketList(
        prev,
        bucket,
        getBucketList(prev, bucket).map((x) =>
          x.id === item.id
            ? {
                ...x,
                assignedDates: nextDates.length > 0 ? nextDates : undefined,
                pushedDate: nextDates[0],
              }
            : x
        )
      )
    );
    if (item.syncId) {
      onSyncWeeklyTaskToDaily?.({ type: 'removeDate', syncId: item.syncId, date: dateStr });
    }
  };

  const readDragPayload = (e: React.DragEvent): DragPayload | null => {
    const raw = e.dataTransfer.getData(WP_DND_MIME);
    if (raw) {
      try {
        return JSON.parse(raw) as DragPayload;
      } catch {
        // fallback to ref
      }
    }
    return dragPayloadRef.current;
  };

  const startDrag = (e: React.DragEvent, payload: DragPayload) => {
    const fullPayload = { ...payload, altKey: e.altKey || e.getModifierState('Alt') };
    dragPayloadRef.current = fullPayload;
    e.dataTransfer.setData(WP_DND_MIME, JSON.stringify(fullPayload));
    e.dataTransfer.effectAllowed = 'move';
  };

  const endDrag = () => {
    dragPayloadRef.current = null;
    setDragOverZone(null);
  };

  return (
    <div className="space-y-3.5">
      {/* ZONE 1 (TOP): "Trọng tâm tuần" bar (flat open editorial section with indented hairline divider) */}
      <div className="flat-editorial-section relative min-h-[38px] space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[13.5px] font-semibold text-[#566170] dark:text-[#A0AEC0] whitespace-nowrap shrink-0 mr-1 inline-flex items-center">
            Trọng tâm tuần:
          </span>
          {(note.biggestGoal || '').trim().length > 0 && (
            <span
              title={(note.biggestGoal || '').trim()}
              className="inline-flex items-center px-3 py-1.5 rounded-full border border-[#E2E5EA] dark:border-[#333B47] bg-[#FBF9F4] dark:bg-[#1B2027] text-[13.5px] font-medium text-[#182230] dark:text-[#E5E7EB] max-w-full"
            >
              <span className="whitespace-normal break-words">{(note.biggestGoal || '').trim()}</span>
            </span>
          )}
          {guidingChips.map((chip) => (
            <button
              key={chip.key}
              type="button"
              onClick={() => {
                let matchedTaskId: string | null = null;
                let matchedDate: string | null = null;

                const poolMatch = userPoolEntries.find(
                  ({ item }) => item.linkedActionStepId === chip.id || item.id === chip.id
                );
                if (poolMatch) {
                  matchedTaskId = poolMatch.item.id;
                } else {
                  for (const d of weekDates) {
                    const dayMatch = (tasksByDate[d] || []).find(
                      ({ item }) => item.linkedActionStepId === chip.id || item.id === chip.id
                    );
                    if (dayMatch) {
                      matchedTaskId = dayMatch.item.id;
                      matchedDate = d;
                      break;
                    }
                  }
                }

                if (!matchedTaskId) {
                  notify('Chưa có thẻ việc tương ứng trong tuần này');
                  return;
                }

                if (matchedDate) {
                  setExpandedDoneDates((prev) =>
                    prev[matchedDate!] ? prev : { ...prev, [matchedDate!]: true }
                  );
                  setPastDayExpandedMap((prev) =>
                    prev[matchedDate!] ? prev : { ...prev, [matchedDate!]: true }
                  );
                }

                if (flashChipTimerRef.current !== null) {
                  window.clearTimeout(flashChipTimerRef.current);
                }
                setFlashedChipTaskId({ taskId: matchedTaskId, color: chip.accentColor });
                flashChipTimerRef.current = window.setTimeout(() => {
                  flashChipTimerRef.current = null;
                  setFlashedChipTaskId(null);
                }, 1200);

                const targetId = matchedTaskId;
                window.requestAnimationFrame(() => {
                  window.requestAnimationFrame(() => {
                    const el =
                      document.querySelector(`[data-weekly-task-id="${targetId}"]`) ||
                      document.querySelector(`[data-action-step-id="${chip.id}"]`);
                    el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                  });
                });
              }}
              title={
                chip.goalTitle
                  ? `${chip.goalTitle} — ${chip.label} (bấm để tìm thẻ việc)`
                  : `${chip.label} (bấm để tìm thẻ việc)`
              }
              style={{
                borderRadius: '2px 8px 8px 2px',
                borderLeft: `3px solid ${chip.accentColor}`,
                boxShadow: 'inset 1px 0 0 rgba(255, 255, 255, 0.65)',
              }}
              className="weekly-guiding-chip inline-flex items-center px-3 py-1.5 border border-[#E2E5EA] dark:border-[#333B47] bg-[#F7F5F0] dark:bg-[#1B2027] max-w-full text-left cursor-pointer hover:brightness-[0.98] transition"
            >
              <span className="text-[13.5px] font-medium text-[#182230] dark:text-[#E5E7EB] whitespace-normal break-words leading-snug">
                {chip.label}
              </span>
            </button>
          ))}
          {guidingChips.length === 0 && (
            <span className="text-[12.5px] text-[#526071]/75 dark:text-[#A0AEC0]/75">
              Chưa có action plan cho Tuần {safeWeek}
            </span>
          )}
        </div>
      </div>

      {/* ZONE 2: TASKS OF THE WEEK (Kho việc tuần) */}
      <section
        onDragOver={(e) => {
          if (dragPayloadRef.current?.fromDate) {
            e.preventDefault();
            if (dragOverZone !== 'pool') setDragOverZone('pool');
          }
        }}
        onDragLeave={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node)) setDragOverZone(null);
        }}
        onDrop={(e) => {
          e.preventDefault();
          const payload = readDragPayload(e);
          endDrag();
          if (payload?.fromDate) {
            if (payload.dailyId && payload.id.startsWith('daily_')) {
              const dt = store.daily.find((d) => d.id === payload.dailyId);
              if (dt) {
                const newId = `wpt_${uid()}`;
                const syncId = `wp_${weekKey}_${newId}`;
                patchNote((prev) =>
                  setBucketList(prev, 'inbox', [
                    ...prev.inbox,
                    {
                      id: newId,
                      text: dt.t,
                      done: Boolean(dt.done),
                      areaId: dt.area || store.areas[0]?.id || 'work',
                      syncId,
                      quadrant: dt.matrixTag || dt.quadrant,
                      ...(dt.startTime || dt.start ? { startTime: dt.startTime || dt.start } : {}),
                      ...(dt.end ? { endTime: dt.end } : {}),
                      ...(dt.durationMinutes ? { durationMinutes: dt.durationMinutes } : {}),
                    },
                  ])
                );
                onDeleteDailyTask?.(dt.id);
              }
              return;
            }
            const item = getBucketList(note, payload.bucket).find((x) => x.id === payload.id);
            if (item) handleUnassignFromDate(payload.bucket, item, payload.fromDate);
          }
        }}
        style={{
          ...(userPoolEntries.length === 0
            ? {
                backgroundColor: '#FAF8F3',
                backgroundImage:
                  'linear-gradient(to right, rgba(199, 188, 174, 0.16) 1px, transparent 1px), linear-gradient(to bottom, rgba(199, 188, 174, 0.16) 1px, transparent 1px)',
                backgroundSize: '12px 12px',
              }
            : {
                backgroundImage:
                  'linear-gradient(180deg, rgba(255, 255, 255, 0.68) 0%, rgba(251, 249, 244, 0.25) 55%, transparent 100%)',
              }),
        }}
        className={`rounded-[14px] p-4 shadow-[var(--shadow-soft)] space-y-3 transition ${
          dragOverZone === 'pool'
            ? 'border-2 border-dashed border-[#6488B4] bg-[#EEF2F6]'
            : 'border-2 border-dashed border-[#D8CEBC] dark:border-[#3E4654] notebook-dot-grid'
        }`}
      >
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2.5 flex-wrap">
            <h2
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                background: '#F5F0E6',
                color: '#5C554C',
                padding: '4px 16px 4px 10px',
                clipPath: 'polygon(0 0, 100% 0, calc(100% - 6px) 50%, 100% 100%, 0 100%)',
              }}
              className="text-[13px] font-bold tracking-wider dark:!bg-[#2E3540] dark:!text-[#E2E8F0]"
            >
              TASKS OF THE WEEK
            </h2>
            <span className="text-[13px] font-medium text-[#6488B4] tabular-nums">
              {userPoolEntries.length} việc chờ chia ngày
            </span>
          </div>
          <span className="text-[12.5px] text-[#526071]/80">
            Kéo thả thẻ việc xuống các cột T2–CN bên dưới
          </span>
        </div>

        {/* Quick-add bar */}
        <div className="flex items-center gap-2 flex-wrap rounded-[12px] bg-[#FFFFFF] dark:bg-[#1A1F26] border border-[#E2E5EA] dark:border-[#333B47] px-3.5 py-2">
          <input
            type="text"
            className="flex-1 min-w-[200px] bg-transparent border-0 focus:outline-none text-[13.5px] text-[#1F2937] dark:text-[#F3F4F6] placeholder:text-[#526071]/65 py-1"
            placeholder="+ Vạch việc trong tuần, nhấn Enter..."
            value={newText}
            onChange={(e) => {
              const val = e.target.value;
              setNewText(val);
              writeDraft(`draft:weeklyPool:${weekKey}`, val);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                e.preventDefault();
                handleAddPoolTask();
              }
            }}
          />

          <RepeatTaskPopover value={poolRepeat} onChange={setPoolRepeat} />

          {/* Area dot quick picker */}
          <div className="inline-flex items-center gap-1.5 shrink-0" title="Chọn lĩnh vực">
            {store.areas.map((a) => {
              const active = activeAreaId === a.id;
              return (
                <button
                  key={a.id}
                  type="button"
                  onClick={() => {
                    setNewAreaId(a.id);
                    setHasManualArea(true);
                  }}
                  title={a.n}
                  className={`w-6 h-6 rounded-full flex items-center justify-center cursor-pointer transition ${
                    active
                      ? 'ring-2 ring-[#6488B4] bg-[#FFFFFF]'
                      : 'opacity-55 hover:opacity-100'
                  }`}
                >
                  <AreaDot areas={store.areas} areaId={a.id} />
                </button>
              );
            })}
          </div>
        </div>

        {/* Pool Cards (only concrete user tasks for dragging to T2–CN, 1 card = 1 task) */}
        {userPoolEntries.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {userPoolEntries.map(({ bucket, item }) => {
              const areaId = getTaskAreaId(item);
              const q = bucket === 'inbox' ? item.quadrant : bucket;
              const isHighlighted = highlightedTaskId === item.id;
              const isChipFlashed = flashedChipTaskId?.taskId === item.id;
              const isPinned =
                activeFocusTask?.sourceType === 'weekly' && activeFocusTask?.id === item.id;
              const isEditing = editingId === item.id;

              return (
                <div
                  key={`${bucket}-${item.id}`}
                  data-weekly-task-id={item.id}
                  data-action-step-id={item.linkedActionStepId || undefined}
                  draggable={!isEditing}
                  onDragStart={(e) => startDrag(e, { bucket, id: item.id, fromDate: null })}
                  onDragEnd={endDrag}
                  style={
                    isChipFlashed && flashedChipTaskId
                      ? {
                          border: `2px solid ${flashedChipTaskId.color}`,
                          boxShadow: `0 0 0 3px color-mix(in srgb, ${flashedChipTaskId.color} 20%, transparent)`,
                        }
                      : undefined
                  }
                  className={`group inline-flex items-center gap-2 px-3 py-2 rounded-[10px] border text-[13.5px] bg-[#FFFFFF] dark:bg-[#21262E] transition select-none max-w-full ${
                    isChipFlashed
                      ? ''
                      : isHighlighted
                        ? 'border-[#6488B4] ring-2 ring-[#6488B4]/30'
                        : 'border-[#E2E5EA] dark:border-[#333B47] hover:border-[#6488B4]/65'
                  } ${isEditing ? 'cursor-default' : 'cursor-grab'}`}
                >
                  <GripVertical className="w-3.5 h-3.5 text-[#526071]/45 shrink-0" />
                  <input
                    type="checkbox"
                    checked={item.done}
                    onChange={() => handleToggleDone(bucket, item)}
                    className="accent-[#6488B4] shrink-0 cursor-pointer w-4 h-4"
                  />
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleCycleArea(bucket, item);
                    }}
                    aria-label="Đổi lĩnh vực"
                    className="inline-flex items-center justify-center rounded-full p-0.5 hover:ring-2 hover:ring-[#6488B4]/40 cursor-pointer transition bg-transparent border-0 shrink-0"
                  >
                    <AreaDot areas={store.areas} areaId={areaId} />
                  </button>

                  <button
                    type="button"
                    onClick={() => handleCyclePriority(bucket, item)}
                    aria-label="Đổi mức ưu tiên"
                    className={`shrink-0 rounded text-[11.5px] font-bold cursor-pointer transition ${
                      q
                        ? `px-1.5 h-5 inline-flex items-center justify-center ${QUADRANT_STYLES[q].badgeCls}`
                        : 'px-1.5 h-5 inline-flex items-center justify-center bg-[#EEF2F6] text-[#526071]/70 opacity-60 hover:opacity-100'
                    }`}
                  >
                    {q || '·'}
                  </button>

                  {isEditing ? (
                    <input
                      autoFocus
                      onFocus={(e) => e.target.select()}
                      className="min-w-[120px] bg-transparent border-0 border-b border-[#6488B4] focus:outline-none text-[13.5px]"
                      value={editingVal}
                      onChange={(e) => setEditingVal(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && !e.nativeEvent.isComposing) commitRename(bucket, item);
                        else if (e.key === 'Backspace' && editingVal.trim() === '') {
                          e.preventDefault();
                          setEditingId(null);
                          setEditingVal('');
                          handleDeleteTask(bucket, item);
                        } else if (e.key === 'Escape') setEditingId(null);
                      }}
                      onBlur={() => commitRename(bucket, item)}
                    />
                  ) : (
                      <span
                      onClick={(e) => {
                        e.stopPropagation();
                        setEditingId(item.id);
                        setEditingVal(formatEditPrefill(item));
                      }}
                      style={{
                        ...(pendingDoneIds[makeDoneKey(item)] !== undefined
                          ? ({
                              '--strike-color': (() => {
                                const mg = item.linkedMonthGoalId
                                  ? goalById.get(item.linkedMonthGoalId)
                                  : undefined;
                                const ygId = item.linkedGoalId || mg?.yid || mg?.linkedGoalId;
                                return (
                                  (ygId
                                    ? safeYearlyExtras[activeYear]?.byGoalId?.[ygId]?.accentColor
                                    : undefined) ||
                                  getAreaAccent(store.areas, areaId).borderHex ||
                                  '#6488B4'
                                );
                              })(),
                              opacity: 0.72,
                            } as React.CSSProperties)
                          : undefined),
                      }}
                      className={`whitespace-normal break-words leading-snug task-strike cursor-text ${
                        pendingDoneIds[makeDoneKey(item)] !== undefined
                          ? 'task-strike-anim font-medium'
                          : item.done
                            ? 'task-strike-done'
                            : 'text-[#1F2937] dark:text-[#F3F4F6] font-medium'
                      }`}
                      title={item.text}
                    >
                      {formatCleanTimeLabel(item.startTime, item.endTime) && (
                        <span className="mr-1.5 text-[12px] font-semibold text-[#6488B4] tabular-nums">
                          <span style={{ color: '#B9B0A2' }} className="font-normal mr-0.5">—</span>
                          {formatCleanTimeLabel(item.startTime, item.endTime)}
                        </span>
                      )}
                      {item.text}
                    </span>
                  )}

                  {onPinFocusTask && !isEditing && (
                    <button
                      type="button"
                      onClick={() =>
                        onPinFocusTask({
                          sourceType: 'weekly',
                          id: item.id,
                          title: item.text,
                          weekKey,
                        })
                      }
                      title="Ghim vào bộ đếm 25:00"
                      className={`p-0.5 rounded cursor-pointer shrink-0 transition ${
                        isPinned
                          ? 'text-[#6488B4] opacity-100'
                          : 'text-zinc-400 hover:text-[#6488B4] opacity-0 group-hover:opacity-100'
                      }`}
                    >
                      <Clock className="w-3 h-3" />
                    </button>
                  )}

                  {!isEditing && (
                    <button
                      type="button"
                      onClick={() => handleDeleteTask(bucket, item)}
                      title="Xóa việc"
                      className="text-zinc-400 hover:text-rose-500 cursor-pointer opacity-0 group-hover:opacity-100 shrink-0"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* ZONE 3 (BOTTOM): Spacious 2-row notebook grid (Row 1: T2–T5, Row 2: T6–CN) */}
      {(() => {
        const renderDayCardBox = (dateStr: string, idx: number) => {
          const isToday = dateStr === today;
          const isPast = dateStr < today;
          const isWeekend = idx === 5 || idx === 6;
          const isDropTarget = dragOverZone === dateStr;
          const entries = tasksByDate[dateStr] || [];
          const doneCount = entries.filter(({ item }) =>
            item.scheduleMode === 'flexible'
              ? getFlexibleCompletedDates(item).includes(dateStr)
              : item.done
          ).length;
          const scheduledMinutes = store.daily.reduce((sum, dt) => {
            if (dt.date !== dateStr) return sum;
            const sStr = dt.startTime || dt.start;
            if (!sStr) return sum;
            if (typeof dt.durationMinutes === 'number' && dt.durationMinutes > 0) {
              return sum + dt.durationMinutes;
            }
            if (dt.end && /^\d{1,2}:\d{2}$/.test(sStr) && /^\d{1,2}:\d{2}$/.test(dt.end)) {
              const [sh, sm] = sStr.split(':').map(Number);
              const [eh, em] = dt.end.split(':').map(Number);
              const diff = eh * 60 + em - (sh * 60 + sm);
              if (diff > 0) return sum + diff;
            }
            return sum + 45;
          }, 0);
          const isCollapsedPast = isNarrowViewport && isPast && !pastDayExpandedMap[dateStr];
          const loadBarPct = Math.min(100, (scheduledMinutes / 360) * 100);
          const loadBarColor = scheduledMinutes > 360 ? '#C29B61' : '#6488B4';

          if (isCollapsedPast) {
            return (
              <div
                key={dateStr}
                onDragOver={(e) => {
                  e.preventDefault();
                  e.dataTransfer.dropEffect = 'move';
                  if (dragOverZone !== dateStr) setDragOverZone(dateStr);
                }}
                onDragLeave={(e) => {
                  if (!e.currentTarget.contains(e.relatedTarget as Node)) setDragOverZone(null);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  const payload = readDragPayload(e);
                  endDrag();
                  if (payload) handleAssignToDate(payload, dateStr);
                }}
                className={`rounded-[12px] px-3.5 py-2 transition shadow-[var(--shadow-soft)] opacity-[0.78] hover:opacity-100 ${
                  isWeekend
                    ? 'bg-[#FBF9F4] dark:bg-[#1B1F26]'
                    : 'bg-[#FFFFFF] dark:bg-[#21262E]'
                } ${
                  isDropTarget
                    ? 'border-[1.5px] border-dashed border-[#6488B4] bg-[#EEF2F6]/80 dark:bg-[#2A323D]'
                    : 'border border-[#E2E5EA] dark:border-[#333B47]'
                }`}
              >
                <button
                  type="button"
                  onClick={() =>
                    setPastDayExpandedMap((prev) => ({ ...prev, [dateStr]: true }))
                  }
                  aria-expanded={false}
                  className="w-full flex items-center justify-between gap-2 text-left cursor-pointer"
                >
                  <span className="text-[12.5px] font-medium text-[#526071] dark:text-[#A0AEC0] tabular-nums whitespace-normal break-words">
                    {DN[idx]} {dm(dateStr)} · {doneCount}/{entries.length} xong
                  </span>
                  <ChevronRight className="w-4 h-4 text-[#8A94A3] shrink-0" />
                </button>
              </div>
            );
          }

          return (
            <div
              key={dateStr}
              onDragOver={(e) => {
                e.preventDefault();
                e.dataTransfer.dropEffect = 'move';
                if (dragOverZone !== dateStr) setDragOverZone(dateStr);
              }}
              onDragLeave={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget as Node)) setDragOverZone(null);
              }}
              onDrop={(e) => {
                e.preventDefault();
                const payload = readDragPayload(e);
                endDrag();
                if (payload) handleAssignToDate(payload, dateStr);
              }}
              style={{
                minHeight: '150px',
                borderRadius: isWeekend ? '2px 12px 12px 12px' : '14px',
                padding: '16px 18px',
                backgroundImage:
                  'linear-gradient(180deg, rgba(255, 255, 255, 0.45) 0%, transparent 42%)',
                boxShadow:
                  'inset 1px 0 0 rgba(255, 253, 248, 0.9), var(--shadow-soft)',
                ...(idx === 5 ? { borderRight: '1px dotted #E7E0D3' } : {}),
              }}
              className={`weekly-day-card relative flex flex-col transition shadow-[var(--shadow-soft)] ${
                isPast ? 'opacity-[0.78] hover:opacity-100 transition-opacity' : ''
              } ${
                isDropTarget
                  ? 'border-[1.5px] border-dashed border-[#6488B4] bg-[#EEF2F6]/80 dark:bg-[#2A323D]'
                  : isToday
                    ? 'weekly-today-card'
                    : isWeekend
                      ? 'weekend-tea-paper border'
                      : 'weekly-weekday-card'
              }`}
            >
              {/* 2px live scheduled-hour load bar along bottom edge (6h = 360m reference) */}
              <div
                aria-hidden="true"
                style={{
                  position: 'absolute',
                  left: '10px',
                  right: '10px',
                  bottom: 0,
                  height: '2px',
                  borderRadius: '999px',
                  backgroundColor: 'transparent',
                  overflow: 'hidden',
                  pointerEvents: 'none',
                }}
              >
                {scheduledMinutes > 0 && (
                  <div
                    style={{
                      width: `${loadBarPct}%`,
                      height: '100%',
                      borderRadius: '999px',
                      backgroundColor: loadBarColor,
                      transition: 'width 0.25s ease, background-color 0.25s ease',
                    }}
                  />
                )}
              </div>

              {/* Faint notebook ink stamp in empty bottom-right corner (hidden when >= 4 incomplete tasks) */}
              {entries.length - doneCount < 4 && (
                <div
                  aria-hidden="true"
                  style={{
                    position: 'absolute',
                    right: '12px',
                    bottom: '10px',
                    pointerEvents: 'none',
                    opacity: 0.08,
                    color: '#334155',
                  }}
                  className="weekly-day-stamp dark:!text-[#CBD5E1] z-0"
                >
                  {idx === 0 ? (
                    /* Mầm lá cho T2 */
                    <svg
                      width="34"
                      height="34"
                      viewBox="0 0 34 34"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.4"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d="M17 29V15" />
                      <path d="M17 19C12 19 8.5 15.5 8.5 10.5C13.5 10.5 17 13.5 17 19Z" />
                      <path d="M17 15.5C21.5 15.5 25.5 12 25.5 7C20.5 7 17 10 17 15.5Z" />
                      <path d="M11.5 29H22.5" />
                    </svg>
                  ) : idx <= 3 ? (
                    /* Đường sóng đôi cho T3–T5 */
                    <svg
                      width="34"
                      height="34"
                      viewBox="0 0 34 34"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.4"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d="M4 13.5C7 9.5 11 9.5 14 13.5C17 17.5 21 17.5 24 13.5C26 10.8 28 10.2 30 11.8" />
                      <path d="M4 21.5C7 17.5 11 17.5 14 21.5C17 25.5 21 25.5 24 21.5C26 18.8 28 18.2 30 19.8" />
                    </svg>
                  ) : (
                    /* Tách trà ấm cho T6–CN */
                    <svg
                      width="34"
                      height="34"
                      viewBox="0 0 34 34"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.4"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d="M7.5 15H23V21.5C23 25.1 20.1 28 16.5 28H14C10.4 28 7.5 25.1 7.5 21.5V15Z" />
                      <path d="M23 16.5H25.2C27.1 16.5 28.5 17.9 28.5 19.8C28.5 21.7 27.1 23.1 25.2 23.1H22.8" />
                      <path d="M12 11.5C11.2 9.8 12.8 8.6 12 7" />
                      <path d="M17.5 11.5C16.7 9.8 18.3 8.6 17.5 7" />
                    </svg>
                  )}
                </div>
              )}

              {/* Column header: left clicks open Daily on this date, right shows pending count + inline "+" quick-add */}
              {(() => {
                const pendingCount = Math.max(0, entries.length - doneCount);
                const isOverloaded = pendingCount >= 5;
                const isQuickOpen = quickAddDate === dateStr;
                return (
                  <div className="relative z-[1]">
                    <div
                      style={{
                        borderBottom: '1px dotted #E2DAD0',
                        backgroundColor: isToday
                          ? '#D8E6F5'
                          : isWeekend
                            ? '#F3E7D2'
                            : '#F6F2EA',
                      }}
                      className="weekly-day-hdr-band flex items-center justify-between gap-1.5 transition-colors dark:!bg-[#262C36]"
                    >
                      <div className="flex items-center min-w-0">
                        <button
                          type="button"
                          onClick={() => onOpenDailyDate?.(dateStr)}
                          className="flex items-center gap-1.5 min-w-0 cursor-pointer group/hdr text-left"
                        >
                          <span
                            className={`text-[13.5px] font-semibold tabular-nums whitespace-nowrap group-hover/hdr:text-[#3B6291] transition ${
                              isToday
                                ? 'text-[#3B6291] dark:text-[#9EC0E2]'
                                : 'text-[#111827] dark:text-[#F3F4F6]'
                            }`}
                          >
                            {DN[idx]}{' '}
                            <span
                              style={
                                isToday
                                  ? {
                                      position: 'relative',
                                      display: 'inline-flex',
                                      alignItems: 'center',
                                      justifyContent: 'center',
                                    }
                                  : undefined
                              }
                            >
                              {(() => {
                                const rawDm = dm(dateStr);
                                const parts = rawDm.split('/');
                                if (parts.length !== 2) return rawDm;
                                return (
                                  <>
                                    {parts[0]}
                                    <span style={{ color: '#B2A89B' }}>·</span>
                                    {parts[1]}
                                  </>
                                );
                              })()}
                              {isToday && (
                                <svg
                                  aria-hidden="true"
                                  viewBox="0 0 40 22"
                                  preserveAspectRatio="none"
                                  style={{
                                    position: 'absolute',
                                    inset: '-4px -10px',
                                    width: 'calc(100% + 20px)',
                                    height: 'calc(100% + 8px)',
                                    pointerEvents: 'none',
                                    overflow: 'visible',
                                  }}
                                >
                                  <path
                                    d="M4,11 C3,4 28,2 34,9 C39,16 14,21 6,16 C2,13 3,8 9,6"
                                    fill="none"
                                    stroke="#6488B4"
                                    strokeWidth="1.35"
                                    strokeLinecap="round"
                                    opacity="0.85"
                                  />
                                </svg>
                              )}
                            </span>
                          </span>
                          {isToday && (
                            <span className="w-1.5 h-1.5 rounded-full bg-[#3B6291] ml-1 shrink-0" />
                          )}
                        </button>
                        {entries.length > 0 && (
                          <span
                            aria-hidden="true"
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '3px',
                              marginLeft: '6px',
                              flexShrink: 0,
                            }}
                          >
                            {entries.slice(0, 5).map(({ item }) => {
                              const isEntryDone =
                                item.scheduleMode === 'flexible'
                                  ? getFlexibleCompletedDates(item).includes(dateStr)
                                  : item.done;
                              const mg = item.linkedMonthGoalId
                                ? goalById.get(item.linkedMonthGoalId)
                                : undefined;
                              const ygId = item.linkedGoalId || mg?.yid || mg?.linkedGoalId;
                              const dotColor = isEntryDone
                                ? (ygId
                                    ? safeYearlyExtras[activeYear]?.byGoalId?.[ygId]?.accentColor
                                    : undefined) || '#6488B4'
                                : '#C8D0DA';
                              return (
                                <span
                                  key={item.id}
                                  style={{
                                    width: '3.5px',
                                    height: '3.5px',
                                    borderRadius: '999px',
                                    backgroundColor: dotColor,
                                  }}
                                />
                              );
                            })}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span
                          title={
                            isOverloaded
                              ? `${pendingCount} việc chưa xong (ngày đang dày việc)`
                              : `${pendingCount} việc chưa xong`
                          }
                          style={{
                            background: '#FAF6EE',
                            padding: '0 6px',
                            borderRadius: '4px',
                          }}
                          className={`text-[13px] tabular-nums dark:!bg-[#1D222A] ${
                            isOverloaded
                              ? 'font-semibold text-[#9A743B] dark:text-[#DFB974]'
                              : 'font-semibold text-[#526071] dark:text-[#A0AEC0]'
                          }`}
                        >
                          {pendingCount}
                        </span>
                        <button
                          type="button"
                          onMouseDown={(e) => {
                            if (isQuickOpen) e.preventDefault();
                          }}
                          onClick={(e) => {
                            e.stopPropagation();
                            if (isQuickOpen) {
                              setQuickAddDate(null);
                              setQuickAddText('');
                              clearDraft('draft:weeklyDayActive');
                            } else {
                              setQuickAddDate(dateStr);
                              setQuickAddText(readDraft(`draft:weeklyDay:${dateStr}`));
                              if (readDraft(`draft:weeklyDay:${dateStr}`).trim()) {
                                writeDraft('draft:weeklyDayActive', dateStr);
                              }
                            }
                          }}
                          title={`Thêm nhanh việc vào ${DN[idx]} ${dm(dateStr)}`}
                          aria-label={`Thêm nhanh việc vào ${DN[idx]}`}
                          className={`w-6 h-6 rounded-full inline-flex items-center justify-center cursor-pointer transition ${
                            isQuickOpen
                              ? 'bg-[#DCE7F3] text-[#284A70] font-semibold dark:bg-[#7CA0CC]/25 dark:text-[#DCE8F5]'
                              : 'bg-[#EEF2F6] dark:bg-[#2A323D] text-[#526071] dark:text-[#A0AEC0] hover:bg-[#E2E5EA] hover:text-[#1F2937]'
                          }`}
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                        {isNarrowViewport && isPast && (
                          <button
                            type="button"
                            onClick={() =>
                              setPastDayExpandedMap((prev) => ({ ...prev, [dateStr]: false }))
                            }
                            aria-label={`Thu gọn ${DN[idx]} ${dm(dateStr)}`}
                            className="w-6 h-6 rounded-full inline-flex items-center justify-center text-[#8A94A3] hover:bg-[#EEF2F6] dark:hover:bg-[#2A323D] cursor-pointer transition"
                          >
                            <ChevronDown className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>

                    {isQuickOpen && (
                      <div className="mb-2 flex items-center gap-1.5">
                        <input
                          ref={quickAddInputRef}
                          autoFocus
                          type="text"
                          value={quickAddText}
                          onChange={(e) => {
                            const val = e.target.value;
                            setQuickAddText(val);
                            writeDraft(`draft:weeklyDay:${dateStr}`, val);
                            if (val.trim()) {
                              writeDraft('draft:weeklyDayActive', dateStr);
                            } else {
                              clearDraft('draft:weeklyDayActive');
                            }
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                              e.preventDefault();
                              handleQuickAddDayTask(dateStr);
                            } else if (e.key === 'Escape') {
                              setQuickAddDate(null);
                              setQuickAddText('');
                              setDayRepeat({ days: [], count: 1 });
                              setDayRepeatOpen(false);
                              clearDraft(`draft:weeklyDay:${dateStr}`);
                              clearDraft('draft:weeklyDayActive');
                            }
                          }}
                          onBlur={() => {
                            window.setTimeout(() => {
                              if (dayRepeatOpenRef.current) return;
                              if (document.activeElement === quickAddInputRef.current) return;
                              setQuickAddDate(null);
                              setQuickAddText('');
                              clearDraft('draft:weeklyDayActive');
                            }, 120);
                          }}
                          placeholder={`+ Thêm việc ${DN[idx]}, Enter...`}
                          className="weekly-day-quick-input flex-1 min-w-0 px-2.5 py-1.5 rounded-[8px] border border-[#6488B4]/70 bg-[#FFFFFF] dark:bg-[#21262E] text-[12.5px] text-[#1F2937] dark:text-[#F3F4F6] focus:outline-none focus:ring-1 focus:ring-[#6488B4]/40"
                        />
                        <RepeatTaskPopover
                          compact
                          value={dayRepeat}
                          onChange={setDayRepeat}
                          onOpenChange={(isOpen) => {
                            setDayRepeatOpen(isOpen);
                            if (!isOpen) {
                              window.requestAnimationFrame(() => quickAddInputRef.current?.focus());
                            }
                          }}
                        />
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* Clean 1-row Day Cards: active tasks above, collapsible Đã xong (N) at bottom */}
              {(() => {
                const isEntryDone = (item: WeeklyPlanTask) =>
                  item.scheduleMode === 'flexible'
                    ? getFlexibleCompletedDates(item).includes(dateStr)
                    : item.done;
                const activeEntries = sortDayTasksByTime(
                  entries.filter(({ item }) => {
                    const key = makeDoneKey(item, dateStr);
                    return !isEntryDone(item) || pendingDoneIds[key] !== undefined;
                  })
                );
                const settledDoneEntries = sortDayTasksByTime(
                  entries.filter(({ item }) => {
                    const key = makeDoneKey(item, dateStr);
                    return isEntryDone(item) && pendingDoneIds[key] === undefined;
                  })
                );
                const isDoneExpanded = !!expandedDoneDates[dateStr];

                const renderDayCard = ({ bucket, item, dailyId }: FlatTaskEntry) => {
                  const isDailyOnly = Boolean(dailyId && item.id.startsWith('daily_'));
                  const areaId = getTaskAreaId(item);
                  const accent = getAreaAccent(store.areas, areaId);
                  const linkedMg = item.linkedMonthGoalId ? goalById.get(item.linkedMonthGoalId) : undefined;
                  const linkedYgId = item.linkedGoalId || linkedMg?.yid || linkedMg?.linkedGoalId;
                  const strikeAccentColor =
                    (linkedYgId
                      ? safeYearlyExtras[activeYear]?.byGoalId?.[linkedYgId]?.accentColor
                      : undefined) ||
                    accent.borderHex ||
                    '#6488B4';
                  const isDone = isEntryDone(item);
                  const animKey = makeDoneKey(item, dateStr);
                  const isAnimating = pendingDoneIds[animKey] !== undefined;
                  const isEditingCard = editingId === `${dateStr}__${item.id}`;
                  const cleanTime = formatCleanTimeLabel(item.startTime, item.endTime);
                  const resolvedDailyTaskId =
                    dailyId ||
                    store.daily.find(
                      (dt) =>
                        dt.date === dateStr &&
                        item.syncId &&
                        matchesWeeklySyncId(dt.syncId, item.syncId)
                    )?.id;
                  const ribbonTargetId = resolvedDailyTaskId || item.syncId || item.id;
                  const isRibbonBookmarked = Boolean(
                    ribbonBookmark &&
                      ribbonBookmark.type === 'task' &&
                      ribbonBookmark.dateKey === dateStr &&
                      (ribbonBookmark.targetId === ribbonTargetId ||
                        (resolvedDailyTaskId && ribbonBookmark.targetId === resolvedDailyTaskId) ||
                        (item.syncId && ribbonBookmark.targetId === item.syncId))
                  );

                  const cycleTaskArea = (e: React.MouseEvent) => {
                    e.stopPropagation();
                    if (isDailyOnly && dailyId) {
                      const cycleIds = resolveAreaCycleIds(store.areas);
                      if (cycleIds.length < 2) return;
                      const curIdx = cycleIds.indexOf(areaId);
                      const nextAreaId = cycleIds[(curIdx >= 0 ? curIdx + 1 : 0) % cycleIds.length];
                      requestDailyArea(dailyId, dateStr, nextAreaId);
                    } else {
                      handleCycleArea(bucket, item);
                    }
                  };

                  const isRepeatedlyRescheduled = !isDone && (item.rescheduleCount || 0) >= 3;

                  const areaNameStr = store.areas.find((a) => a.id === areaId)?.n || '';
                  const goalAccentHex = linkedYgId
                    ? safeYearlyExtras[activeYear]?.byGoalId?.[linkedYgId]?.accentColor
                    : undefined;
                  const blockStyle = getDomainBlockStyle({
                    areaName: areaNameStr,
                    areaId,
                    accentColor: goalAccentHex,
                  });

                  const showScopeBar = Boolean(
                    isDailyOnly &&
                      dailyId &&
                      pendingScope &&
                      pendingScope.dailyId === dailyId &&
                      pendingScope.dateStr === dateStr
                  );

                  const isChipFlashed = flashedChipTaskId?.taskId === item.id;

                  return (
                    <div key={`${bucket}-${item.id}-${dateStr}`} className="space-y-1.5 min-w-0">
                    <div
                      data-weekly-task-id={item.id}
                      data-action-step-id={item.linkedActionStepId || undefined}
                      draggable={!isEditingCard}
                      onDragStart={(e) =>
                        startDrag(e, {
                          bucket,
                          id: item.id,
                          fromDate: dateStr,
                          dailyId: isDailyOnly ? dailyId : undefined,
                        })
                      }
                      onDragEnd={endDrag}
                      style={{
                        display: 'flex',
                        flexWrap: 'wrap',
                        alignItems: 'center',
                        rowGap: '4px',
                        columnGap: '8px',
                        padding: '8px 10px 8px 12px',
                        borderRadius: '9px',
                        backgroundColor: blockStyle.bg,
                        border:
                          isChipFlashed && flashedChipTaskId
                            ? `2px solid ${flashedChipTaskId.color}`
                            : `1px solid ${blockStyle.border}`,
                        borderLeft: isRepeatedlyRescheduled
                          ? `4px dashed ${blockStyle.accent}`
                          : `4px solid ${blockStyle.accent}`,
                        boxShadow:
                          isChipFlashed && flashedChipTaskId
                            ? `0 0 0 3px color-mix(in srgb, ${flashedChipTaskId.color} 20%, transparent), inset 0 1px 0 rgba(255, 253, 248, 0.9)`
                            : 'inset 0 1px 0 rgba(255, 253, 248, 0.9)',
                        ...(isAnimating ? { opacity: 0.72 } : {}),
                      }}
                      className="weekly-task-card group/card relative dark:!bg-[#21262E] hover:brightness-[0.985] cursor-grab transition min-w-0"
                    >
                      <button
                        type="button"
                        onClick={cycleTaskArea}
                        aria-label="Đổi lĩnh vực"
                        style={{
                          width: '7px',
                          height: '7px',
                          borderRadius: '9999px',
                          backgroundColor: accent.dotHex,
                          flexShrink: 0,
                        }}
                        className="border-0 p-0 cursor-pointer hover:scale-125 transition-transform"
                      />
                      <input
                        type="checkbox"
                        checked={isDone}
                        onChange={() => {
                          if (isDailyOnly && dailyId) {
                            scheduleDoneAnim(animKey, !isDone);
                            onToggleDailyTask?.(dailyId);
                          } else {
                            handleToggleDone(bucket, item, dateStr);
                          }
                        }}
                        onClick={(e) => e.stopPropagation()}
                        style={{
                          width: '15px',
                          height: '15px',
                          flexShrink: 0,
                        }}
                        className="accent-[#6488B4] cursor-pointer"
                      />
                      {isEditingCard ? (
                        <input
                          autoFocus
                          onFocus={(e) => e.target.select()}
                          type="text"
                          value={editingVal}
                          onChange={(e) => setEditingVal(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                              handleDayCardCommit(bucket, item, dateStr, dailyId);
                            } else if (e.key === 'Backspace' && editingVal.trim() === '') {
                              e.preventDefault();
                              setEditingId(null);
                              setEditingVal('');
                              if (isDailyOnly && dailyId) {
                                requestDailyDelete(dailyId, dateStr);
                              } else {
                                handleDeleteTask(bucket, item);
                              }
                            } else if (e.key === 'Escape') {
                              setEditingId(null);
                            }
                          }}
                          onBlur={() => handleDayCardCommit(bucket, item, dateStr, dailyId)}
                          className="flex-1 min-w-0 bg-transparent border-0 border-b border-[#6488B4] focus:outline-none text-[13.5px] font-medium text-[#182230] dark:text-[#F3F4F6]"
                        />
                      ) : (
                        <span
                          onClick={(e) => {
                            e.stopPropagation();
                            setEditingId(`${dateStr}__${item.id}`);
                            setEditingVal(formatEditPrefill(item));
                          }}
                          title={item.text}
                          style={{
                            flex: '1 1 160px',
                            minWidth: 'min(100%, 160px)',
                            fontSize: '13.5px',
                            lineHeight: 1.4,
                            whiteSpace: 'normal',
                            overflowWrap: 'break-word',
                            cursor: 'text',
                            ...(isAnimating
                              ? ({ '--strike-color': strikeAccentColor } as React.CSSProperties)
                              : {}),
                          }}
                          className={`weekly-task-title task-strike font-medium ${
                            isAnimating
                              ? 'task-strike-anim text-[#182230] dark:text-[#F3F4F6]'
                              : isDone
                                ? 'task-strike-done'
                                : 'text-[#182230] dark:text-[#F3F4F6]'
                          }`}
                        >
                          {item.text}
                        </span>
                      )}

                      {cleanTime && !isEditingCard && (
                        <span
                          style={{
                            fontSize: '12px',
                            fontVariantNumeric: 'tabular-nums',
                            flexShrink: 0,
                            marginLeft: 'auto',
                          }}
                          className="text-[#526071] dark:text-[#A0AEC0] whitespace-nowrap group-hover/card:hidden"
                        >
                          <span
                            style={
                              isDone
                                ? { color: '#9B9285' }
                                : { color: '#B9B0A2' }
                            }
                            className="font-normal mr-0.5"
                          >
                            —
                          </span>
                          {cleanTime}
                        </span>
                      )}

                      {!isEditingCard && (
                        <div
                          className={`${
                            isRibbonBookmarked ? 'inline-flex' : 'hidden group-hover/card:inline-flex'
                          } items-center gap-0.5 shrink-0`}
                        >
                          {onToggleRibbonBookmark && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onToggleRibbonBookmark({
                                  type: 'task',
                                  targetId: ribbonTargetId,
                                  dateKey: dateStr,
                                  label: item.text,
                                });
                              }}
                              title={isRibbonBookmarked ? 'Gỡ dấu trang ruy-băng' : 'Kẹp dấu trang ruy-băng'}
                              aria-label={isRibbonBookmarked ? 'Gỡ dấu trang ruy-băng' : 'Kẹp dấu trang ruy-băng'}
                              style={{
                                color: isRibbonBookmarked ? '#6488B4' : undefined,
                              }}
                              className={`p-0.5 rounded cursor-pointer transition ${
                                isRibbonBookmarked
                                  ? 'text-[#6488B4]'
                                  : 'text-[#526071] hover:text-[#6488B4] hover:bg-[#EEF2F6] dark:hover:bg-[#2A323D]'
                              }`}
                            >
                              <svg
                                width="12"
                                height="12"
                                viewBox="0 0 12 12"
                                fill={isRibbonBookmarked ? 'rgba(100, 136, 180, 0.22)' : 'none'}
                                stroke="currentColor"
                                strokeWidth="1.4"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                              >
                                <path d="M3 1.5h6v9l-3-2-3 2v-9Z" />
                              </svg>
                            </button>
                          )}
                          {idx < 6 && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleAssignToDate(
                                  {
                                    bucket,
                                    id: item.id,
                                    fromDate: dateStr,
                                    dailyId: isDailyOnly ? dailyId : undefined,
                                  },
                                  weekDates[idx + 1]
                                );
                              }}
                              title={`Dời sang ${DN[idx + 1]} ${dm(weekDates[idx + 1])}`}
                              aria-label={`Dời sang ${DN[idx + 1]}`}
                              className={`${
                                isRibbonBookmarked ? 'hidden group-hover/card:inline-flex' : 'inline-flex'
                              } p-0.5 rounded text-[#526071] hover:text-[#6488B4] hover:bg-[#EEF2F6] dark:hover:bg-[#2A323D] cursor-pointer transition`}
                            >
                              <ArrowRight className="w-3 h-3" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              if (isDailyOnly && dailyId) {
                                requestDailyDelete(dailyId, dateStr);
                              } else {
                                handleDeleteTask(bucket, item);
                              }
                            }}
                            title="Xóa việc"
                            aria-label="Xóa việc"
                            className={`${
                              isRibbonBookmarked ? 'hidden group-hover/card:inline-flex' : 'inline-flex'
                            } p-0.5 rounded text-[#526071] hover:text-rose-500 hover:bg-[#EEF2F6] dark:hover:bg-[#2A323D] cursor-pointer transition`}
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      )}
                    </div>
                    {showScopeBar && pendingScope && (
                      <RecurringScopeBar
                        compact
                        actionLabel={pendingScope.actionLabel}
                        futureCount={pendingScope.futureCount}
                        totalCount={pendingScope.totalCount}
                        tone={pendingScope.tone}
                        onSelect={confirmPendingScope}
                        onCancel={() => setPendingScope(null)}
                      />
                    )}
                    </div>
                  );
                };

                return (
                  <div className="relative z-[1] flex-1 flex flex-col">
                    <div className="flex-1 flex flex-col gap-[10px]">
                      {activeEntries.map(renderDayCard)}

                      {entries.length === 0 && !isDropTarget && (
                        <div
                          aria-hidden="true"
                          style={{
                            textAlign: 'center',
                            fontSize: '11px',
                            letterSpacing: '0.35em',
                            color: '#CFC7B9',
                            marginTop: '18px',
                            userSelect: 'none',
                            pointerEvents: 'none',
                          }}
                        >
                          <span style={{ fontSize: '9px', color: '#CFC7B9', opacity: 0.7, marginRight: '4px' }}>
                            ·
                          </span>
                          ···
                          <span style={{ fontSize: '9px', color: '#CFC7B9', opacity: 0.7, marginLeft: '4px' }}>
                            ·
                          </span>
                        </div>
                      )}

                      {isDropTarget && (
                        <div className="py-3 rounded-[10px] border border-dashed border-[#6488B4] text-center text-[12px] font-medium text-[#6488B4]">
                          Thả vào {DN[idx]}
                        </div>
                      )}
                    </div>

                    {settledDoneEntries.length > 0 && (
                      <div className="pt-2 mt-2 border-t border-[#E2E5EA]/70 dark:border-[#333B47]/70">
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedDoneDates((prev) => ({
                              ...prev,
                              [dateStr]: !prev[dateStr],
                            }))
                          }
                          aria-expanded={isDoneExpanded}
                          className="w-full flex items-center gap-1.5 px-2 py-1 rounded-[8px] text-[12px] font-medium text-[#526071] dark:text-[#A0AEC0] hover:bg-[#EEF2F6]/80 dark:hover:bg-[#2A323D] cursor-pointer transition"
                        >
                          {isDoneExpanded ? (
                            <ChevronDown className="w-3.5 h-3.5 shrink-0 text-[#8A94A3]" />
                          ) : (
                            <ChevronRight className="w-3.5 h-3.5 shrink-0 text-[#8A94A3]" />
                          )}
                          <span className="tabular-nums">
                            Đã xong ({settledDoneEntries.length})
                          </span>
                        </button>
                        {isDoneExpanded && (
                          <div className="pt-2 flex flex-col gap-[10px]">
                            {settledDoneEntries.map(renderDayCard)}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })()}
            </div>
          );
        };

        return (
          <div>
            {/* Row 1: T2, T3, T4, T5 */}
            <div
              className="grid grid-cols-1 min-[600px]:grid-cols-2 min-[960px]:grid-cols-4 items-stretch"
              style={{ gap: '12px' }}
            >
              {weekDates.slice(0, 4).map((dateStr, i) => renderDayCardBox(dateStr, i))}
            </div>

            {/* Row 2: T6, T7, CN */}
            <div
              className="grid grid-cols-1 min-[600px]:grid-cols-3 items-stretch"
              style={{ gap: '12px', marginTop: '12px' }}
            >
              {weekDates.slice(4, 7).map((dateStr, i) => renderDayCardBox(dateStr, i + 4))}
            </div>
          </div>
        );
      })()}
    </div>
  );
};
