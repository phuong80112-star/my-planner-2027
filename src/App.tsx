import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Clock, X } from 'lucide-react';
import type { ActiveFocusTask, DailyTask, HabitItem, HabitLegendItem, HabitLogValue, MonthGoal, MonthGoalSubtask, RibbonBookmark, RibbonHighlightTarget, StoreState, TabId, WishlistItem } from './types';
import {
  P2,
  T0,
  addDays,
  dayDiff,
  daysInMonth,
  extractMonthFromDueDate,
  getLogEffect,
  isCompletionLike,
  mon,
  parseTask,
  parseStepContent,
  uid,
  wCount,
  wStart,
  weekOf,
} from './utils/date';
import {
  loadPrefs,
  loadRecurringTasks,
  loadRewardsData,
  loadRoutineTemplates,
  loadWeeklyFocusStore,
  loadWeeklyReviews,
  loadWishlistItems,
  makeWeeklyGoal,
  normalizeWishlistItems,
  playTickSound,
  savePrefs,
  saveRecurringTasks,
  saveRewardsData,
  saveRoutineTemplates,
  saveWeeklyFocusStore,
  saveWeeklyReviews,
  saveWishlistItems,
  isRecurringTaskDueOn,
  type CustomRewardsData,
  type RecurringTaskItem,
  type RoutineTemplate,
  type UserPrefs,
  type WeeklyFocusStore,
  type WeeklyReviewData,
} from './utils/extras';
import {
  buildDailySyncKey,
  emptyWeeklyPlanningNote,
  getAssignedDates,
  getBaseWeeklySyncId,
  getFlexibleCompletedDates,
  getWeekdayLabelFromDate,
  getWeeklyTarget,
  isoWeekKey,
  loadWeeklyPlanningNotes,
  matchesWeeklySyncId,
  normalizeWeeklyPlanningNote,
  saveWeeklyPlanningNotes,
  type MatrixBucket,
  type MatrixQuadrant,
  type WeeklyPlanTask,
  type WeeklyPlanningNote,
  type WeeklyPlanningNotesStore,
} from './utils/weeklyPlanning';
import {
  AUTO_MONTH_FROM_DUE_DATE_V1_KEY,
  CLEANUP_ORPHAN_MONTHLY_V2_KEY,
  MONTHLY_CHIP_PREFIX_RE,
  MONTHLY_WEEK_COLUMNS_V1_KEY,
  QUARTER_MONTHS,
  WEEK_KEY_TO_MONTH_STAGE,
  applyMonthlyWeekColumnsV1,
  cleanupOrphansAcrossStores,
  emptyMonthlyExtra,
  emptyYearGoalMeta,
  emptyYearlyExtra,
  formatAssignedWeekKey,
  getMilestoneQuarters,
  loadMonthlyPlanningExtras,
  loadYearlyGoalsExtras,
  makeMilestoneMonthSyncId,
  migrateToAutoMonthFromDueDateV1,
  monthKeyOf,
  normalizeMonthlyExtra,
  normalizeTitle,
  normalizeYearlyExtra,
  parseAssignedWeekKey,
  parseMilestoneSyncId,
  reconcileMonthWeeklyStages,
  reconcileYearMonthlySync,
  runCleanupOrphanMonthlyV2,
  saveMonthlyPlanningExtras,
  saveYearlyGoalsExtras,
  stripMonthChipPrefix,
  type MonthlyPlanningExtra,
  type MonthlyPlanningExtrasStore,
  type YearGoalMeta,
  type YearMilestone,
  type YearlyGoalsExtrasStore,
} from './utils/planningExtras';
import {
  getSeriesMatches,
  makeSeriesId,
  type TaskSeriesScope,
} from './utils/taskSeries';
import {
  DEFAULT_YEAR,
  emptyVisionBoard,
  fresh,
  getItemYear,
  loadStore,
  refreshMonthsState,
  rolloverState,
  safeMergeStore,
  saveStore,
  setVisionSlotForYear,
} from './utils/storage';
import {
  GAUTH_CHANGE_EVENT,
  gAuth,
  gCid,
  gConnected,
  gCreateEvent,
  gDeleteEvent,
  gDisconnectClient,
  gPatchEventColor,
  gPatchEventDate,
  gSaveCidValue,
  gValid,
} from './utils/googleCalendar';
import {
  getOverrideColorId,
  loadCalendarEventColors,
  saveCalendarEventColors,
} from './utils/calendarColors';
import {
  getEffectiveMoodForDate,
  loadMoodStore,
  loadRitualAvatar,
  saveMoodStore,
  saveRitualAvatar,
  type MoodStore,
} from './utils/mood';
import {
  APP_LOCAL_STORAGE_KEYS,
  BACKUP_SCHEMA_VERSION,
  buildBackupFilename,
  loadLastBackupAt,
  parseAndValidateBackupJson,
  readAppLocalStorageSnapshot,
  saveLastBackupAt,
  type FullBackupPayload,
  type ParsedBackupPreview,
} from './utils/backup';
import type { CrossTierJumpTarget } from './utils/navigation';
import {
  collectActionStepTaskStats,
  computeEndHMFromDuration,
  inferAreaForTask,
  lookupFamiliarTaskSchedule,
  syncSubtasksWithActionStepStats,
} from './utils/smartAutomation';
import { GoalsView } from './components/GoalsView';
import { MonthlyView } from './components/MonthlyView';
import { WeeklyView } from './components/WeeklyView';
import type { WeeklyTaskSyncAction } from './components/WeeklyPlanningBoard';
import { DailyView } from './components/DailyView';
import { HabitTrackerView } from './components/HabitTrackerView';
import { CalendarView } from './components/CalendarView';
import { Modals, type ActiveModal } from './components/Modals';
import { RewardsDrawerModal } from './components/RewardsDrawerModal';
import { RecurringTasksModal } from './components/RecurringTasksModal';
import { WeeklyReviewModal } from './components/WeeklyReviewModal';
import { MorningPlanModal } from './components/MorningPlanModal';
import { QuickAddTaskModal, type QuickAddTaskPayload } from './components/QuickAddTaskModal';
import { calcYearGoalProgress } from './utils/tracking';

interface TabDef {
  id: TabId;
  label: string;
  icon: React.ReactNode;
}

const TABS: TabDef[] = [
  {
    id: 'goals',
    label: "2027's Goals",
    icon: (
      <svg className="w-[18px] h-[18px] shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="12" cy="12" r="9" />
        <circle cx="12" cy="12" r="5" />
        <circle cx="12" cy="12" r="1" />
      </svg>
    ),
  },
  {
    id: 'monthly',
    label: 'Monthly',
    icon: (
      <svg className="w-[18px] h-[18px] shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <rect x="3" y="4" width="18" height="17" rx="3" />
        <path d="M3 9h18M8 2v4M16 2v4M7 14h4" />
      </svg>
    ),
  },
  {
    id: 'weekly',
    label: 'Weekly',
    icon: (
      <svg className="w-[18px] h-[18px] shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <rect x="3" y="3" width="18" height="18" rx="3" />
        <path d="M9 3v18M15 3v18" />
      </svg>
    ),
  },
  {
    id: 'daily',
    label: 'Daily',
    icon: (
      <svg className="w-[18px] h-[18px] shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="12" cy="12" r="9" />
        <path d="M8 12.5l3 3 5-6" />
      </svg>
    ),
  },
  {
    id: 'habits',
    label: 'Habit Tracker',
    icon: (
      <svg className="w-[18px] h-[18px] shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <rect x="3" y="3" width="5" height="5" rx="1.2" />
        <rect x="10" y="3" width="5" height="5" rx="1.2" />
        <rect x="17" y="3" width="4" height="5" rx="1.2" />
        <rect x="3" y="10" width="5" height="5" rx="1.2" />
        <rect x="10" y="10" width="5" height="5" rx="1.2" fill="currentColor" />
        <rect x="17" y="10" width="4" height="5" rx="1.2" />
        <rect x="3" y="17" width="5" height="4" rx="1.2" fill="currentColor" />
        <rect x="10" y="17" width="5" height="4" rx="1.2" />
        <rect x="17" y="17" width="4" height="4" rx="1.2" fill="currentColor" />
      </svg>
    ),
  },
  {
    id: 'calendar',
    label: 'Calendar',
    icon: (
      <svg className="w-[18px] h-[18px] shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <rect x="3" y="4" width="18" height="17" rx="3" />
        <path d="M3 9h18M8 2v4M16 2v4" />
        <circle cx="8" cy="14" r=".9" fill="currentColor" />
        <circle cx="12" cy="14" r=".9" fill="currentColor" />
        <circle cx="16" cy="14" r=".9" fill="currentColor" />
        <circle cx="8" cy="17.5" r=".9" fill="currentColor" />
        <circle cx="12" cy="17.5" r=".9" fill="currentColor" />
      </svg>
    ),
  },
];

function parseHM(val?: string): number | null {
  if (!val || typeof val !== 'string') return null;
  const m = val.trim().match(/^(\d{1,2})\s*[:hH]\s*(\d{1,2})?$/);
  if (!m) return null;
  const hh = parseInt(m[1], 10);
  const mm = m[2] !== undefined ? parseInt(m[2], 10) : 0;
  if (!Number.isFinite(hh) || !Number.isFinite(mm) || hh < 0 || hh > 23 || mm < 0 || mm > 59) {
    return null;
  }
  return hh * 60 + mm;
}

const TAB_SCROLL_STORAGE_KEY = 'lifeos_tab_scroll_positions_v1';

const loadSavedTabScrollPositions = (): Record<number, number> => {
  try {
    const raw = sessionStorage.getItem(TAB_SCROLL_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object') return {};
    const out: Record<number, number> = {};
    for (const [k, v] of Object.entries(parsed)) {
      const idx = Number(k);
      if (Number.isInteger(idx) && typeof v === 'number' && Number.isFinite(v) && v >= 0) {
        out[idx] = v;
      }
    }
    return out;
  } catch {
    return {};
  }
};

const RIBBON_BOOKMARK_KEY = 'ribbonBookmark';

const loadRibbonBookmark = (): RibbonBookmark | null => {
  try {
    const raw = localStorage.getItem(RIBBON_BOOKMARK_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<RibbonBookmark> | null;
    if (
      !parsed ||
      (parsed.type !== 'task' && parsed.type !== 'reflection') ||
      typeof parsed.targetId !== 'string' ||
      !parsed.targetId ||
      typeof parsed.dateKey !== 'string' ||
      !/^\d{4}-\d{2}-\d{2}$/.test(parsed.dateKey)
    ) {
      return null;
    }
    return {
      type: parsed.type,
      targetId: parsed.targetId,
      dateKey: parsed.dateKey,
      label: typeof parsed.label === 'string' && parsed.label.trim() ? parsed.label : 'Dấu trang',
    };
  } catch {
    return null;
  }
};

const saveRibbonBookmark = (bookmark: RibbonBookmark | null) => {
  try {
    if (!bookmark) {
      localStorage.removeItem(RIBBON_BOOKMARK_KEY);
    } else {
      localStorage.setItem(RIBBON_BOOKMARK_KEY, JSON.stringify(bookmark));
    }
  } catch {
    // ignore storage errors
  }
};

export default function App() {
  const [store, setStore] = useState<StoreState>(() => loadStore());
  const [tab, setTab] = useState<number>(0);
  const tabRef = useRef<number>(0);
  tabRef.current = tab;
  const tabScrollPositionsRef = useRef<Record<number, number>>(loadSavedTabScrollPositions());
  const isFirstTabScrollMountRef = useRef<boolean>(true);
  const [activeYear, setActiveYear] = useState<number>(DEFAULT_YEAR);
  const activeYearRef = useRef(activeYear);
  activeYearRef.current = activeYear;
  const [wm, setWm] = useState<number>(() => {
    const now = new Date();
    return now.getFullYear() === DEFAULT_YEAR ? now.getMonth() + 1 : 1;
  });
  const [modal, setModal] = useState<ActiveModal>(null);
  const [toastMsg, setToastMsg] = useState<string>('');
  const [undoAction, setUndoAction] = useState<{ label: string; onUndo: () => void } | null>(null);
  const undoActionRef = useRef<{ label: string; onUndo: () => void } | null>(null);
  undoActionRef.current = undoAction;
  const [gStatusTick, setGStatusTick] = useState<number>(0);
  const [busySyncIds, setBusySyncIds] = useState<Set<string>>(() => new Set());
  const [pendingTaskDoneIds, setPendingTaskDoneIds] = useState<Record<string, number>>({});
  const pendingTaskDoneTimersRef = useRef<Record<string, number>>({});

  useEffect(() => {
    const timers = pendingTaskDoneTimersRef.current;
    return () => {
      Object.values(timers).forEach((tid) => window.clearTimeout(tid));
    };
  }, []);

  const schedulePendingTaskDone = useCallback((ids: string[], isDone: boolean) => {
    if (!ids.length) return;
    ids.forEach((id) => {
      const prevTid = pendingTaskDoneTimersRef.current[id];
      if (prevTid) {
        window.clearTimeout(prevTid);
        delete pendingTaskDoneTimersRef.current[id];
      }
    });
    if (!isDone) {
      setPendingTaskDoneIds((prev) => {
        let changed = false;
        const next = { ...prev };
        ids.forEach((id) => {
          if (next[id] !== undefined) {
            delete next[id];
            changed = true;
          }
        });
        return changed ? next : prev;
      });
      return;
    }
    setPendingTaskDoneIds((prev) => {
      const next = { ...prev };
      ids.forEach((id) => {
        const tid = window.setTimeout(() => {
          delete pendingTaskDoneTimersRef.current[id];
          setPendingTaskDoneIds((cur) => {
            if (cur[id] === undefined) return cur;
            const copy = { ...cur };
            delete copy[id];
            return copy;
          });
        }, 1200);
        pendingTaskDoneTimersRef.current[id] = tid;
        next[id] = tid;
      });
      return next;
    });
  }, []);

  // Pomodoro state
  const [pomoSec, setPomoSec] = useState<number>(1500);
  const [pomoRunning, setPomoRunning] = useState<boolean>(false);

  // Additive motivational utilities state (stored in separate localStorage keys)
  const [rewards, setRewards] = useState<CustomRewardsData>(() => loadRewardsData());
  const [weeklyFocus, setWeeklyFocus] = useState<WeeklyFocusStore>(() => loadWeeklyFocusStore());
  const [prefs, setPrefs] = useState<UserPrefs>(() => loadPrefs());
  const activeFocusTask = prefs.activeFocusTask ?? null;
  const activeFocusTaskRef = useRef<ActiveFocusTask | null>(activeFocusTask);
  activeFocusTaskRef.current = activeFocusTask;
  const [nowMinuteTick, setNowMinuteTick] = useState<number>(() => {
    const d = new Date();
    return d.getHours() * 60 + d.getMinutes();
  });
  const [dismissedAutoFocusKeys, setDismissedAutoFocusKeys] = useState<Record<string, true>>({});
  const [rewardsOpen, setRewardsOpen] = useState<boolean>(false);

  // Recurring tasks & routines state
  const [recurringTasks, setRecurringTasks] = useState<RecurringTaskItem[]>(() =>
    loadRecurringTasks()
  );
  const [routineTemplates, setRoutineTemplates] = useState<RoutineTemplate[]>(() =>
    loadRoutineTemplates()
  );
  const [weeklyReviews, setWeeklyReviews] = useState<Record<string, WeeklyReviewData>>(() =>
    loadWeeklyReviews()
  );
  const [wishlistItems, setWishlistItems] = useState<WishlistItem[]>(() =>
    loadWishlistItems()
  );
  const [recurringModalOpen, setRecurringModalOpen] = useState<boolean>(false);
  const [weeklyReviewModalOpen, setWeeklyReviewModalOpen] = useState<boolean>(false);
  const [weeklyReviewWeekStart, setWeeklyReviewWeekStart] = useState<string>(() => mon(T0()));
  const [dailyDateTarget, setDailyDateTarget] = useState<{ date: string; nonce: number } | null>(null);
  const [currentDailyDate, setCurrentDailyDate] = useState<string>(() => T0());
  const [currentWeeklyWeek, setCurrentWeeklyWeek] = useState<number>(() => weekOf(wm, activeYear));
  const currentWeeklyWeekRef = useRef<number>(currentWeeklyWeek);
  currentWeeklyWeekRef.current = currentWeeklyWeek;
  const [morningPlanOpen, setMorningPlanOpen] = useState<boolean>(false);
  const [weeklyPlanningNotes, setWeeklyPlanningNotes] = useState<WeeklyPlanningNotesStore>(() =>
    loadWeeklyPlanningNotes()
  );
  const [monthlyExtras, setMonthlyExtras] = useState<MonthlyPlanningExtrasStore>(() =>
    loadMonthlyPlanningExtras()
  );
  const [yearlyExtras, setYearlyExtras] = useState<YearlyGoalsExtrasStore>(() =>
    loadYearlyGoalsExtras()
  );
  const [eventColors, setEventColors] = useState<Record<string, string>>(() =>
    loadCalendarEventColors()
  );
  const [moodStore, setMoodStore] = useState<MoodStore>(() => loadMoodStore());
  const [ritualAvatar, setRitualAvatar] = useState<string>(() => loadRitualAvatar());
  const [quickAddOpen, setQuickAddOpen] = useState<boolean>(false);
  useEffect(() => {
    const updateDeskTone = () => {
      try {
        const parts = new Intl.DateTimeFormat('en-GB', {
          timeZone: 'Asia/Ho_Chi_Minh',
          hour: '2-digit',
          minute: '2-digit',
          hour12: false,
        }).formatToParts(new Date());
        const hh = Number(parts.find((p) => p.type === 'hour')?.value ?? '12');
        const mm = Number(parts.find((p) => p.type === 'minute')?.value ?? '0');
        const total = (hh === 24 ? 0 : hh) * 60 + mm;
        const bg =
          total >= 300 && total <= 689
            ? '#F1EADF'
            : total >= 690 && total <= 1079
              ? '#E9E1D3'
              : '#E2DDD5';
        document.documentElement.style.setProperty('--desk-bg', bg);
      } catch {
        const now = new Date();
        const total = now.getHours() * 60 + now.getMinutes();
        const bg =
          total >= 300 && total <= 689
            ? '#F1EADF'
            : total >= 690 && total <= 1079
              ? '#E9E1D3'
              : '#E2DDD5';
        document.documentElement.style.setProperty('--desk-bg', bg);
      }
    };
    updateDeskTone();
    const id = window.setInterval(updateDeskTone, 60000);
    return () => window.clearInterval(id);
  }, []);
  const pageTransitionRef = useRef<HTMLDivElement | null>(null);
  const didMountTransitionRef = useRef<boolean>(false);
  useEffect(() => {
    if (!didMountTransitionRef.current) {
      didMountTransitionRef.current = true;
      return;
    }
    const el = pageTransitionRef.current;
    if (!el) return;
    el.classList.remove('notebook-page-transition');
    void el.offsetWidth;
    el.classList.add('notebook-page-transition');
  }, [tab, currentDailyDate, wm]);
  const [lastBackupAt, setLastBackupAt] = useState<string | null>(() =>
    loadLastBackupAt(store.lastBackup)
  );
  const [pendingRestore, setPendingRestore] = useState<{
    preview: ParsedBackupPreview;
    closeModal?: () => void;
  } | null>(null);
  const [jumpTarget, setJumpTarget] = useState<CrossTierJumpTarget | null>(null);
  const [highlightedTargetId, setHighlightedTargetId] = useState<string | null>(null);
  const highlightTimerRef = useRef<number | null>(null);
  const [ribbonBookmark, setRibbonBookmark] = useState<RibbonBookmark | null>(() => loadRibbonBookmark());
  const ribbonBookmarkRef = useRef<RibbonBookmark | null>(ribbonBookmark);
  ribbonBookmarkRef.current = ribbonBookmark;
  const [ribbonHighlightTarget, setRibbonHighlightTarget] = useState<RibbonHighlightTarget | null>(null);
  const ribbonHighlightTimerRef = useRef<number | null>(null);

  const handleToggleRibbonBookmark = useCallback((next: RibbonBookmark) => {
    setRibbonBookmark((prev) => {
      const isSame =
        prev !== null &&
        prev.type === next.type &&
        prev.targetId === next.targetId &&
        prev.dateKey === next.dateKey;
      const updated = isSame ? null : next;
      saveRibbonBookmark(updated);
      return updated;
    });
  }, []);

  const handleJumpToParent = useCallback((target: Omit<CrossTierJumpTarget, 'nonce'>) => {
    if (target.year !== undefined) {
      setActiveYear(target.year);
    }
    if (target.kind === 'year_goal') {
      setTab(0);
    } else if (target.kind === 'month_goal') {
      if (target.month !== undefined) setWm(target.month);
      setTab(1);
    } else if (target.kind === 'weekly_task') {
      if (target.month !== undefined) setWm(target.month);
      setTab(2);
    }
    setJumpTarget({ ...target, nonce: Date.now() });
    setHighlightedTargetId(target.id);
    if (highlightTimerRef.current !== null) {
      window.clearTimeout(highlightTimerRef.current);
    }
    highlightTimerRef.current = window.setTimeout(() => {
      setHighlightedTargetId(null);
      highlightTimerRef.current = null;
    }, 1500);
  }, []);

  useEffect(() => {
    return () => {
      if (highlightTimerRef.current !== null) {
        window.clearTimeout(highlightTimerRef.current);
      }
      if (ribbonHighlightTimerRef.current !== null) {
        window.clearTimeout(ribbonHighlightTimerRef.current);
      }
    };
  }, []);

  const eventColorsRef = useRef(eventColors);
  eventColorsRef.current = eventColors;
  const moodStoreRef = useRef(moodStore);
  moodStoreRef.current = moodStore;
  const monthlyExtrasRef = useRef(monthlyExtras);
  monthlyExtrasRef.current = monthlyExtras;
  const yearlyExtrasRef = useRef(yearlyExtras);
  yearlyExtrasRef.current = yearlyExtras;
  const weeklyPlanningNotesRef = useRef(weeklyPlanningNotes);
  weeklyPlanningNotesRef.current = weeklyPlanningNotes;

  const toastTimer = useRef<number | null>(null);
  const pendingGDeleteTimers = useRef<Record<string, number>>({});
  const storeRef = useRef(store);
  storeRef.current = store;

  useEffect(() => {
    const res = reconcileYearMonthlySync(yearlyExtrasRef.current, monthlyExtrasRef.current, wm);
    const mw = reconcileMonthWeeklyStages(res.monthly, weeklyPlanningNotesRef.current);
    let monthsCur = storeRef.current.months;
    let monthlyCur = mw.monthly;
    let weeklyCur = mw.weekly;
    let monthsChanged = false;
    let monthlyChanged = res.changed || mw.monthlyChanged;
    let weeklyChanged = mw.weeklyChanged;

    const alreadyRanV2 = (() => {
      try {
        return localStorage.getItem(CLEANUP_ORPHAN_MONTHLY_V2_KEY) === 'true';
      } catch {
        return false;
      }
    })();

    if (!alreadyRanV2) {
      const v2 = runCleanupOrphanMonthlyV2({
        years: storeRef.current.years,
        months: monthsCur,
        monthlyExtras: monthlyCur,
        yearlyExtras: res.yearly,
        weeklyNotes: weeklyCur,
      });
      monthsCur = v2.nextMonths;
      monthlyCur = v2.nextMonthlyExtras;
      weeklyCur = v2.nextWeeklyNotes;
      monthsChanged = monthsChanged || v2.monthsChanged;
      monthlyChanged = monthlyChanged || v2.monthlyExtrasChanged;
      weeklyChanged = weeklyChanged || v2.weeklyNotesChanged;
      try {
        localStorage.setItem(CLEANUP_ORPHAN_MONTHLY_V2_KEY, 'true');
      } catch {
        // ignore storage errors
      }
    }

    let yearlyCur = res.yearly;
    let yearlyChanged = res.changed;

    const alreadyRanAutoV1 = (() => {
      try {
        return localStorage.getItem(AUTO_MONTH_FROM_DUE_DATE_V1_KEY) === 'true';
      } catch {
        return false;
      }
    })();

    if (!alreadyRanAutoV1) {
      const migrated = migrateToAutoMonthFromDueDateV1({
        months: monthsCur,
        monthlyExtras: monthlyCur,
        yearlyExtras: yearlyCur,
        weeklyNotes: weeklyCur,
      });
      monthsCur = migrated.nextMonths;
      monthlyCur = migrated.nextMonthlyExtras;
      yearlyCur = migrated.nextYearlyExtras;
      monthsChanged = monthsChanged || migrated.monthsChanged;
      monthlyChanged = monthlyChanged || migrated.monthlyExtrasChanged;
      yearlyChanged = yearlyChanged || migrated.yearlyExtrasChanged;
      try {
        localStorage.setItem(AUTO_MONTH_FROM_DUE_DATE_V1_KEY, 'true');
      } catch {
        // ignore storage errors
      }
    }

    const alreadyRanWeeklyColsV1 = (() => {
      try {
        return localStorage.getItem(MONTHLY_WEEK_COLUMNS_V1_KEY) === 'true';
      } catch {
        return false;
      }
    })();
    if (!alreadyRanWeeklyColsV1) {
      const colMig = applyMonthlyWeekColumnsV1({
        months: monthsCur,
        yearlyExtras: yearlyCur,
        weeklyNotes: weeklyCur,
        daily: storeRef.current.daily,
        defaultYear: activeYearRef.current,
        years: storeRef.current.years,
        fallbackAreaId: storeRef.current.areas[0]?.id || 'work',
      });
      monthsCur = colMig.nextMonths;
      yearlyCur = colMig.nextYearlyExtras;
      weeklyCur = colMig.nextWeeklyNotes;
      monthsChanged = monthsChanged || colMig.monthsChanged;
      yearlyChanged = yearlyChanged || colMig.yearlyChanged;
      weeklyChanged = weeklyChanged || colMig.weeklyChanged;
      try {
        localStorage.setItem(MONTHLY_WEEK_COLUMNS_V1_KEY, 'true');
      } catch {
        // ignore storage errors
      }
    }

    const cleaned = cleanupOrphansAcrossStores({
      months: monthsCur,
      monthlyExtras: monthlyCur,
      yearlyExtras: yearlyCur,
      weeklyNotes: weeklyCur,
    });
    if (yearlyChanged) {
      yearlyExtrasRef.current = yearlyCur;
      saveYearlyGoalsExtras(yearlyCur);
      setYearlyExtras(yearlyCur);
    }
    if (monthsChanged || cleaned.monthsChanged) {
      const finalMonths = cleaned.nextMonths;
      updateStore((s) => {
        s.months = finalMonths;
      });
    }
    if (monthlyChanged || cleaned.monthlyExtrasChanged) {
      monthlyExtrasRef.current = cleaned.nextMonthlyExtras;
      saveMonthlyPlanningExtras(cleaned.nextMonthlyExtras);
      setMonthlyExtras(cleaned.nextMonthlyExtras);
    }
    if (weeklyChanged || cleaned.weeklyNotesChanged) {
      weeklyPlanningNotesRef.current = cleaned.nextWeeklyNotes;
      saveWeeklyPlanningNotes(cleaned.nextWeeklyNotes);
      setWeeklyPlanningNotes(cleaned.nextWeeklyNotes);
    }
    // Run once on mount for idempotent legacy milestone backfill & orphan cleanup
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const toast = useCallback((msg: string) => {
    setToastMsg(msg);
    setUndoAction(null);
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToastMsg(''), 2400);
  }, []);

  const toastWithUndo = useCallback((msg: string, onUndo: () => void, label = 'Hoàn tác') => {
    setToastMsg(msg);
    setUndoAction({ label, onUndo });
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => {
      setToastMsg('');
      setUndoAction(null);
    }, 5000);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.shiftKey || e.altKey) return;
      if (e.key.toLowerCase() !== 'z') return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toUpperCase();
      if (
        tag === 'INPUT' ||
        tag === 'TEXTAREA' ||
        tag === 'SELECT' ||
        target?.isContentEditable
      ) {
        return;
      }
      const pending = undoActionRef.current;
      if (!pending) return;
      e.preventDefault();
      setUndoAction(null);
      setToastMsg('');
      if (toastTimer.current) window.clearTimeout(toastTimer.current);
      pending.onUndo();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const updateStore = useCallback(
    (updater: (draft: StoreState) => void) => {
      setStore((prev) => {
        const next: StoreState = structuredClone(prev);
        updater(next);
        refreshMonthsState(next);
        saveStore(next, toast);
        return next;
      });
    },
    [toast]
  );

  const updateRewards = useCallback((updater: (prev: CustomRewardsData) => CustomRewardsData) => {
    setRewards((prev) => {
      const next = updater(prev);
      saveRewardsData(next);
      return next;
    });
  }, []);

  const updateWeeklyFocus = useCallback((updater: (prev: WeeklyFocusStore) => WeeklyFocusStore) => {
    setWeeklyFocus((prev) => {
      const next = updater(prev);
      saveWeeklyFocusStore(next);
      return next;
    });
  }, []);

  const updatePrefs = useCallback((updater: (prev: UserPrefs) => UserPrefs) => {
    setPrefs((prev) => {
      const next = updater(prev);
      savePrefs(next);
      return next;
    });
  }, []);

  const autoDetectedTodayFocus = useMemo((): {
    task: ActiveFocusTask;
    dismissKey: string;
  } | null => {
    if (activeFocusTask) return null;
    const todayKey = T0();

    const candidates: Array<{
      task: ActiveFocusTask;
      dismissKey: string;
      rank: number;
      mit: boolean;
      startMins: number;
    }> = [];

    for (const d of store.daily) {
      if (d.date !== todayKey || d.done) continue;
      const startStr = d.startTime || d.start || '';
      const startMins = parseHM(startStr);
      if (startMins === null) continue;
      const endFromField = parseHM(d.end);
      const dur =
        typeof d.durationMinutes === 'number' && d.durationMinutes > 0
          ? d.durationMinutes
          : endFromField !== null && endFromField > startMins
            ? endFromField - startMins
            : 45;
      const endMins = Math.min(24 * 60, startMins + dur);
      const dismissKey = `${todayKey}|${d.id}|${startStr}`;
      if (dismissedAutoFocusKeys[dismissKey]) continue;

      if (nowMinuteTick >= startMins && nowMinuteTick < endMins) {
        candidates.push({
          task: { sourceType: 'daily', id: d.id, title: d.t },
          dismissKey,
          rank: 0,
          mit: Boolean(d.mit),
          startMins,
        });
      } else if (startMins > nowMinuteTick && startMins - nowMinuteTick <= 5) {
        candidates.push({
          task: { sourceType: 'daily', id: d.id, title: d.t },
          dismissKey,
          rank: 1,
          mit: Boolean(d.mit),
          startMins,
        });
      }
    }

    if (candidates.length === 0) return null;
    candidates.sort((a, b) => {
      if (a.rank !== b.rank) return a.rank - b.rank;
      if (a.mit !== b.mit) return a.mit ? -1 : 1;
      return a.rank === 0 ? b.startMins - a.startMins : a.startMins - b.startMins;
    });
    return { task: candidates[0].task, dismissKey: candidates[0].dismissKey };
  }, [activeFocusTask, dismissedAutoFocusKeys, nowMinuteTick, store.daily]);

  const effectiveFocusTask: ActiveFocusTask | null =
    activeFocusTask ?? autoDetectedTodayFocus?.task ?? null;
  const effectiveFocusTaskRef = useRef<ActiveFocusTask | null>(effectiveFocusTask);
  effectiveFocusTaskRef.current = effectiveFocusTask;
  const [nextFocusSuggestion, setNextFocusSuggestion] = useState<ActiveFocusTask | null>(null);

  const handlePinFocusTask = useCallback(
    (task: ActiveFocusTask) => {
      updatePrefs((prev) => ({ ...prev, activeFocusTask: task }));
    },
    [updatePrefs]
  );

  const handleUnpinFocusTask = useCallback(() => {
    if (activeFocusTaskRef.current) {
      updatePrefs((prev) => ({ ...prev, activeFocusTask: null }));
    } else if (autoDetectedTodayFocus?.dismissKey) {
      const key = autoDetectedTodayFocus.dismissKey;
      setDismissedAutoFocusKeys((prev) => ({ ...prev, [key]: true }));
    }
  }, [autoDetectedTodayFocus, updatePrefs]);

  const incrementFocusTaskPomodoro = useCallback(
    (task: ActiveFocusTask) => {
      if (task.sourceType === 'daily') {
        updateStore((s) => {
          const d = s.daily.find((x) => x.id === task.id);
          if (d) d.pomodoroCount = (d.pomodoroCount || 0) + 1;
        });
        return;
      }

      if (task.sourceType === 'monthly_step') {
        updateStore((s) => {
          const m = task.parentId
            ? s.months.find((x) => x.id === task.parentId)
            : s.months.find((x) => x.subtasks?.some((st) => st.id === task.id));
          const st = m?.subtasks?.find((x) => x.id === task.id);
          if (st) st.pomodoroCount = (st.pomodoroCount || 0) + 1;
        });
        return;
      }

      if (task.sourceType === 'monthly_goal') {
        updateStore((s) => {
          const m = s.months.find((x) => x.id === task.id);
          if (m) m.pomodoroCount = (m.pomodoroCount || 0) + 1;
        });
        return;
      }

      if (task.sourceType === 'weekly') {
        const prevNotes = weeklyPlanningNotesRef.current;
        const candidateKeys = task.weekKey && prevNotes[task.weekKey]
          ? [task.weekKey, ...Object.keys(prevNotes).filter((k) => k !== task.weekKey)]
          : Object.keys(prevNotes);
        for (const wk of candidateKeys) {
          const note = prevNotes[wk];
          if (!note) continue;
          let found = false;
          const bump = (arr: WeeklyPlanTask[]) =>
            arr.map((t) => {
              if (t.id === task.id) {
                found = true;
                return { ...t, pomodoroCount: (t.pomodoroCount || 0) + 1 };
              }
              return t;
            });
          const nextInbox = bump(note.inbox);
          const nextMatrix = {
            A: bump(note.matrix.A),
            B: bump(note.matrix.B),
            C: bump(note.matrix.C),
            D: bump(note.matrix.D),
          };
          if (found) {
            const nextNotes: WeeklyPlanningNotesStore = {
              ...prevNotes,
              [wk]: { ...note, inbox: nextInbox, matrix: nextMatrix },
            };
            weeklyPlanningNotesRef.current = nextNotes;
            saveWeeklyPlanningNotes(nextNotes);
            setWeeklyPlanningNotes(nextNotes);
            break;
          }
        }
        return;
      }

      if (task.sourceType === 'goal_step') {
        const prevYearly = yearlyExtrasRef.current;
        const candidateYearKeys = task.yearKey && prevYearly[task.yearKey]
          ? [task.yearKey, ...Object.keys(prevYearly).filter((k) => k !== task.yearKey)]
          : [String(activeYearRef.current), ...Object.keys(prevYearly).filter((k) => k !== String(activeYearRef.current))];
        for (const yk of candidateYearKeys) {
          const yr = prevYearly[yk];
          if (!yr?.byGoalId) continue;
          const candidateGids = task.parentId && yr.byGoalId[task.parentId]
            ? [task.parentId, ...Object.keys(yr.byGoalId).filter((g) => g !== task.parentId)]
            : Object.keys(yr.byGoalId);
          let updatedGoalId: string | null = null;
          let updatedMeta: YearGoalMeta | null = null;
          for (const gid of candidateGids) {
            const meta = yr.byGoalId[gid];
            if (!meta?.milestones?.length) continue;
            if (meta.milestones.some((ms) => ms.id === task.id)) {
              updatedGoalId = gid;
              updatedMeta = {
                ...meta,
                milestones: meta.milestones.map((ms) =>
                  ms.id === task.id ? { ...ms, pomodoroCount: (ms.pomodoroCount || 0) + 1 } : ms
                ),
              };
              break;
            }
          }
          if (updatedGoalId && updatedMeta) {
            const nextYearly: YearlyGoalsExtrasStore = {
              ...prevYearly,
              [yk]: {
                ...yr,
                byGoalId: { ...yr.byGoalId, [updatedGoalId]: updatedMeta },
              },
            };
            yearlyExtrasRef.current = nextYearly;
            saveYearlyGoalsExtras(nextYearly);
            setYearlyExtras(nextYearly);
            break;
          }
        }
        return;
      }

      if (task.sourceType === 'monthly_focus') {
        const prevMonthly = monthlyExtrasRef.current;
        const candidateMonthKeys = task.monthKey && prevMonthly[task.monthKey]
          ? [task.monthKey, ...Object.keys(prevMonthly).filter((k) => k !== task.monthKey)]
          : Object.keys(prevMonthly);
        for (const mk of candidateMonthKeys) {
          const extra = prevMonthly[mk];
          if (!extra?.focusGoals?.some((fg) => fg.id === task.id)) continue;
          const nextMonthly: MonthlyPlanningExtrasStore = {
            ...prevMonthly,
            [mk]: {
              ...extra,
              focusGoals: extra.focusGoals.map((fg) =>
                fg.id === task.id ? { ...fg, pomodoroCount: (fg.pomodoroCount || 0) + 1 } : fg
              ),
            },
          };
          monthlyExtrasRef.current = nextMonthly;
          saveMonthlyPlanningExtras(nextMonthly);
          setMonthlyExtras(nextMonthly);
          break;
        }
      }
    },
    [updateStore]
  );

  const handleUpdateMoodNote = useCallback((date: string, note: string) => {
    setMoodStore((prev) => {
      const existing =
        prev.byDate[date] ||
        getEffectiveMoodForDate(date, prev, storeRef.current.habits);
      const next: MoodStore = {
        byDate: {
          ...prev.byDate,
          [date]: {
            moodId: existing?.moodId || '',
            color: existing?.color || '',
            label: existing?.label || '',
            note,
          },
        },
      };
      moodStoreRef.current = next;
      saveMoodStore(next);
      return next;
    });
  }, []);

  const handleCreateMoodHabit = useCallback(
    (firstOption: HabitLegendItem) => {
      updateStore((s) => {
        const existing = s.habits.find(
          (h) =>
            h.n.trim().toLowerCase() === 'mood' ||
            h.n.trim().toLowerCase().includes('tâm trạng')
        );
        if (existing) {
          const curLegend = existing.legend || [];
          existing.legend = [...curLegend, firstOption];
          return;
        }
        s.habits.push({
          id: uid(),
          n: 'Mood',
          restLimitPerWeek: 7,
          hiddenBuiltins: ['done', 'min', 'rest'],
          legend: [firstOption],
          log: {},
        });
      });
      toast(`Đã thêm mục Mood "${firstOption.label}"`);
    },
    [updateStore, toast]
  );

  const handleChangeRitualAvatar = useCallback((img: string) => {
    setRitualAvatar(img);
    saveRitualAvatar(img);
  }, []);

  const reconcileTaskReward = useCallback(
    (taskId: string, isDone: boolean) => {
      updateRewards((prev) => {
        const prevAmt = prev.awardedTasks[taskId] || 0;
        if (isDone) {
          if (prevAmt > 0) return prev;
          return {
            ...prev,
            points: prev.points + 5,
            totalEarned: prev.totalEarned + 5,
            awardedTasks: { ...prev.awardedTasks, [taskId]: 5 },
          };
        } else {
          if (!prevAmt) return prev;
          const nextAwarded = { ...prev.awardedTasks };
          delete nextAwarded[taskId];
          return {
            ...prev,
            points: Math.max(0, prev.points - prevAmt),
            totalEarned: Math.max(0, prev.totalEarned - prevAmt),
            awardedTasks: nextAwarded,
          };
        }
      });
    },
    [updateRewards]
  );

  const reconcileHabitReward = useCallback(
    (habit: HabitItem, date: string, nextVal: HabitLogValue | undefined) => {
      const eff = nextVal === undefined ? 'none' : getLogEffect(habit, nextVal);
      const targetPts = eff === 'add' ? 10 : eff === 'half' ? 5 : 0;
      const key = `${habit.id}|${date}`;
      updateRewards((prev) => {
        const prevAmt = prev.awardedHabits[key] || 0;
        const delta = targetPts - prevAmt;
        if (delta === 0) return prev;
        const nextAwarded = { ...prev.awardedHabits };
        if (targetPts > 0) {
          nextAwarded[key] = targetPts;
        } else {
          delete nextAwarded[key];
        }
        return {
          ...prev,
          points: Math.max(0, prev.points + delta),
          totalEarned: Math.max(0, prev.totalEarned + delta),
          awardedHabits: nextAwarded,
        };
      });
    },
    [updateRewards]
  );

  // Theme application
  useEffect(() => {
    const applyTheme = () => {
      const dark = store.theme
        ? store.theme === 'dark'
        : window.matchMedia('(prefers-color-scheme: dark)').matches;
      document.documentElement.classList.toggle('dark', dark);
    };
    applyTheme();
  }, [store.theme]);

  // Listen for Google auth changes (e.g., 401 invalidation, manual reconnect, disconnect)
  useEffect(() => {
    const onAuthChange = () => setGStatusTick((x) => x + 1);
    window.addEventListener(GAUTH_CHANGE_EVENT, onAuthChange);
    return () => window.removeEventListener(GAUTH_CHANGE_EVENT, onAuthChange);
  }, []);

  // Rollover & live clock check every 15s for today's scheduled tasks + passive token expiry check
  useEffect(() => {
    let lastGoogleValid = gValid();
    const iv = window.setInterval(() => {
      const now = new Date();
      const mins = now.getHours() * 60 + now.getMinutes();
      setNowMinuteTick((prev) => (prev === mins ? prev : mins));
      const curGoogleValid = gValid();
      if (curGoogleValid !== lastGoogleValid) {
        lastGoogleValid = curGoogleValid;
        setGStatusTick((x) => x + 1);
      }
      const t = T0();
      if (storeRef.current.daily.some((d) => !d.done && !d.start && d.date < t)) {
        updateStore((s) => {
          rolloverState(s);
        });
      }
    }, 15000);
    return () => window.clearInterval(iv);
  }, [updateStore]);

  // Pomodoro countdown
  useEffect(() => {
    if (!pomoRunning) return;
    const iv = window.setInterval(() => {
      setPomoSec((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(iv);
  }, [pomoRunning]);

  useEffect(() => {
    if (!pomoRunning || pomoSec > 0) return;
    setPomoRunning(false);
    setPomoSec(1500);

    const todayKey = T0();
    const mk = /^\d{4}-\d{2}-\d{2}$/.test(todayKey)
      ? todayKey.slice(0, 7)
      : monthKeyOf(activeYearRef.current, wm);
    const prevMonthly = monthlyExtrasRef.current;
    const cur = prevMonthly[mk] ?? emptyMonthlyExtra();
    const nextMonthly: MonthlyPlanningExtrasStore = {
      ...prevMonthly,
      [mk]: { ...cur, pomoSessions: (cur.pomoSessions || 0) + 1 },
    };
    monthlyExtrasRef.current = nextMonthly;
    saveMonthlyPlanningExtras(nextMonthly);
    setMonthlyExtras(nextMonthly);

    const pinned = effectiveFocusTaskRef.current;
    if (pinned) {
      incrementFocusTaskPomodoro(pinned);
      toast(`Hết 25 phút! Đã cộng +1 phiên cho "${pinned.title}".`);
    } else {
      toast('Hết 25 phút! Đã cộng +1 phiên tập trung.');
    }

    // Suggest next incomplete task today closest to current local time
    const now = new Date();
    const nowMins = now.getHours() * 60 + now.getMinutes();
    const incompleteToday = storeRef.current.daily.filter(
      (d) =>
        d.date === todayKey &&
        !d.done &&
        !(pinned?.sourceType === 'daily' && d.id === pinned.id)
    );
    const upcomingTimed = incompleteToday
      .map((d) => ({ task: d, startMins: parseHM(d.startTime || d.start) }))
      .filter((x): x is { task: (typeof incompleteToday)[number]; startMins: number } =>
        x.startMins !== null && x.startMins >= nowMins
      )
      .sort((a, b) => a.startMins - b.startMins);
    const nextCandidate = upcomingTimed[0]?.task ?? incompleteToday[0] ?? null;
    setNextFocusSuggestion(
      nextCandidate
        ? { sourceType: 'daily', id: nextCandidate.id, title: nextCandidate.t }
        : null
    );
  }, [incrementFocusTaskPomodoro, pomoRunning, pomoSec, toast, wm]);

  // Mechanism 3: Sync Weekly/Daily child task progress back to Monthly ACTION STEPS & YearMilestones
  useEffect(() => {
    const stats = collectActionStepTaskStats(store.daily, weeklyPlanningNotes);
    if (stats.size === 0) return;

    const curMonths = storeRef.current.months;
    let monthsChanged = false;
    for (const m of curMonths) {
      if (!Array.isArray(m.subtasks) || m.subtasks.length === 0) continue;
      const res = syncSubtasksWithActionStepStats(m.subtasks, stats);
      if (res.changed) {
        monthsChanged = true;
        break;
      }
      const hasLinkedStep = m.subtasks.some((st) => (stats.get(st.id)?.total ?? 0) > 0);
      if (hasLinkedStep) {
        const allDone = m.subtasks.every((st) => Boolean(st.done));
        if (Boolean(m.done) !== allDone) {
          monthsChanged = true;
          break;
        }
      }
    }

    if (monthsChanged) {
      updateStore((s) => {
        s.months.forEach((m) => {
          if (!Array.isArray(m.subtasks) || m.subtasks.length === 0) return;
          const res = syncSubtasksWithActionStepStats(m.subtasks, stats);
          const hasLinkedStep = m.subtasks.some((st) => (stats.get(st.id)?.total ?? 0) > 0);
          if (!res.changed && !hasLinkedStep) return;
          if (res.changed && res.nextSubtasks) {
            m.subtasks = res.nextSubtasks;
          }
          const allDone = m.subtasks.every((st) => Boolean(st.done));
          if (Boolean(m.done) !== allDone) {
            m.done = allDone;
            s.weeks.forEach((w) => {
              if (w.mid === m.id) {
                w.done = allDone;
                s.daily.forEach((d) => {
                  if (d.wid === w.id) d.done = allDone;
                });
              }
            });
          }
        });
      });
    }

    const prevYearly = yearlyExtrasRef.current;
    let yearlyChanged = false;
    const nextYearly: YearlyGoalsExtrasStore = { ...prevYearly };
    for (const [yk, yr] of Object.entries(prevYearly)) {
      if (!yr?.byGoalId) continue;
      let yrChanged = false;
      const nextByGoalId = { ...yr.byGoalId };
      for (const [gid, meta] of Object.entries(yr.byGoalId)) {
        if (!Array.isArray(meta.milestones) || meta.milestones.length === 0) continue;
        let metaChanged = false;
        const nextMilestones = meta.milestones.map((ms) => {
          if (!Array.isArray(ms.subtasks) || ms.subtasks.length === 0) return ms;
          const res = syncSubtasksWithActionStepStats(ms.subtasks, stats);
          const hasLinkedStep = ms.subtasks.some((st) => (stats.get(st.id)?.total ?? 0) > 0);
          if (!res.changed && !hasLinkedStep) return ms;
          const nextSubs = res.nextSubtasks || ms.subtasks;
          const allDone = nextSubs.every((st) => Boolean(st.done));
          const parsedDue = ms.dueDate
            ? extractMonthFromDueDate(ms.dueDate, 1, Number(yk) || activeYearRef.current)
            : null;
          const nextDoneMonth = allDone
            ? ms.doneMonth ?? (parsedDue?.hasDueDate ? parsedDue.month : wm)
            : undefined;
          if (res.changed || Boolean(ms.done) !== allDone || ms.doneMonth !== nextDoneMonth) {
            metaChanged = true;
            return {
              ...ms,
              subtasks: nextSubs,
              done: allDone,
              doneMonth: nextDoneMonth,
            };
          }
          return ms;
        });
        if (metaChanged) {
          yrChanged = true;
          nextByGoalId[gid] = { ...meta, milestones: nextMilestones };
        }
      }
      if (yrChanged) {
        yearlyChanged = true;
        nextYearly[yk] = { ...yr, byGoalId: nextByGoalId };
      }
    }

    if (yearlyChanged) {
      yearlyExtrasRef.current = nextYearly;
      saveYearlyGoalsExtras(nextYearly);
      setYearlyExtras(nextYearly);
    }
  }, [store.daily, weeklyPlanningNotes, updateStore, wm]);

  // Keyboard shortcuts (Escape & Alt + 1..5 to switch tabs cleanly)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setModal(null);
        setRewardsOpen(false);
        setRecurringModalOpen(false);
        setWeeklyReviewModalOpen(false);
        setMorningPlanOpen(false);
        setPendingRestore(null);
        return;
      }
      const target = e.target as HTMLElement | null;
      const tag = (target?.tagName || document.activeElement?.tagName || '').toUpperCase();
      if (
        tag === 'INPUT' ||
        tag === 'TEXTAREA' ||
        tag === 'SELECT' ||
        target?.isContentEditable
      ) {
        return;
      }
      if (e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey && /^[1-5]$/.test(e.key)) {
        e.preventDefault();
        switchTabRef.current(Number(e.key) - 1);
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, []);

  const switchTab = useCallback((idx: number) => {
    const curTab = tabRef.current;
    if (curTab !== idx) {
      const nextMap = {
        ...tabScrollPositionsRef.current,
        [curTab]: Math.max(0, window.scrollY || document.documentElement.scrollTop || 0),
      };
      tabScrollPositionsRef.current = nextMap;
      try {
        sessionStorage.setItem(TAB_SCROLL_STORAGE_KEY, JSON.stringify(nextMap));
      } catch {
        // ignore storage errors
      }
    }
    setTab(idx);
  }, []);
  const switchTabRef = useRef(switchTab);
  switchTabRef.current = switchTab;

  const handleJumpToRibbonBookmark = useCallback(() => {
    const bm = ribbonBookmarkRef.current;
    if (!bm) return;

    let resolvedDate = bm.dateKey;
    let resolvedTargetId = bm.targetId;

    if (bm.type === 'task') {
      const foundTask =
        storeRef.current.daily.find((d) => d.id === bm.targetId) ||
        storeRef.current.daily.find(
          (d) =>
            d.date === bm.dateKey &&
            d.syncId &&
            matchesWeeklySyncId(d.syncId, bm.targetId)
        );
      if (!foundTask) {
        setRibbonBookmark(null);
        saveRibbonBookmark(null);
        return;
      }
      resolvedDate = foundTask.date;
      resolvedTargetId = foundTask.id;
    }

    const parsedYear = Number(resolvedDate.slice(0, 4));
    const parsedMonth = Number(resolvedDate.slice(5, 7));
    if (Number.isFinite(parsedYear) && parsedYear >= 2000) {
      setActiveYear(parsedYear);
    }
    if (Number.isFinite(parsedMonth) && parsedMonth >= 1 && parsedMonth <= 12) {
      setWm(parsedMonth);
    }
    const nonce = Date.now();
    setCurrentDailyDate(resolvedDate);
    setDailyDateTarget({ date: resolvedDate, nonce });
    switchTabRef.current(3);
    setRibbonHighlightTarget({
      type: bm.type,
      targetId: resolvedTargetId,
      dateKey: resolvedDate,
      nonce,
    });
    if (ribbonHighlightTimerRef.current !== null) {
      window.clearTimeout(ribbonHighlightTimerRef.current);
    }
    ribbonHighlightTimerRef.current = window.setTimeout(() => {
      setRibbonHighlightTarget(null);
      ribbonHighlightTimerRef.current = null;
    }, 1200);
  }, []);

  useLayoutEffect(() => {
    if (isFirstTabScrollMountRef.current) {
      isFirstTabScrollMountRef.current = false;
      return;
    }
    const savedY = tabScrollPositionsRef.current[tab] ?? 0;
    const rafId = window.requestAnimationFrame(() => {
      window.scrollTo({ top: savedY, behavior: 'auto' });
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [tab]);

  const toggleSidebar = () => {
    const next = !store.sbc;
    updateStore((s) => {
      s.sbc = next;
    });
  };

  const toggleTheme = () => {
    const isDark = document.documentElement.classList.contains('dark');
    updateStore((s) => {
      s.theme = isDark ? 'light' : 'dark';
    });
  };

  const isSidebarCollapsed = !!store.sbc;

  const handleSetEventColor = useCallback(
    (
      keys: { taskId?: string; gid?: string },
      colorId: string | null,
      isGoogleSynced: boolean
    ) => {
      setEventColors((prev) => {
        const next = { ...prev };
        if (colorId) {
          if (keys.taskId) next[keys.taskId] = colorId;
          if (keys.gid) next[keys.gid] = colorId;
        } else {
          if (keys.taskId) delete next[keys.taskId];
          if (keys.gid) delete next[keys.gid];
        }
        saveCalendarEventColors(next);
        return next;
      });
      if (isGoogleSynced && keys.gid && gValid()) {
        void gPatchEventColor(keys.gid, colorId).then((res) => {
          if (res.ok) setGStatusTick((x) => x + 1);
        });
      }
    },
    []
  );

  // Google Calendar Sync Helpers
  const syncDailyTask = useCallback(
    async (taskId: string, colorIdOverride?: string | null): Promise<boolean> => {
      const target = storeRef.current.daily.find((d) => d.id === taskId);
      if (!target || !target.start || target.googleEventId || busySyncIds.has(taskId)) {
        return false;
      }
      // Never auto-open Google popup when token is missing or expired
      if (!gValid()) {
        return false;
      }
      setBusySyncIds((prev) => new Set(prev).add(taskId));
      try {
        const chosenColor =
          colorIdOverride ?? getOverrideColorId(eventColorsRef.current, target.id, undefined);
        const eventId = await gCreateEvent(target, chosenColor || undefined);
        if (chosenColor) {
          setEventColors((prev) => {
            const next = { ...prev, [target.id]: chosenColor, [eventId]: chosenColor };
            saveCalendarEventColors(next);
            return next;
          });
        }
        const stillExists = storeRef.current.daily.some((d) => d.id === taskId);
        if (!stillExists) {
          void gDeleteEvent(eventId).catch(() => {});
          return false;
        }
        updateStore((s) => {
          const item = s.daily.find((d) => d.id === taskId);
          if (item) item.googleEventId = eventId;
        });
        setGStatusTick((x) => x + 1);
        toast('Đã đồng bộ lên Google Calendar');
        return true;
      } catch (e) {
        if ((e as { code?: string })?.code !== 'AUTH_REQUIRED') {
          toast(`⚠️ Không đồng bộ được: ${(e as Error).message}`);
        }
        return false;
      } finally {
        setBusySyncIds((prev) => {
          const next = new Set(prev);
          next.delete(taskId);
          return next;
        });
      }
    },
    [busySyncIds, toast, updateStore]
  );

  const handleConnectGoogle = (cid: string) => {
    gSaveCidValue(cid);
    gAuth('')
      .then(() => {
        setGStatusTick((x) => x + 1);
        toast('Đã kết nối Google Calendar');
      })
      .catch((e) => toast(`⚠️ ${(e as Error).message}`));
  };

  const handleReconnectGoogle = () => {
    if (!gCid()) {
      setModal({ type: 'settings' });
      return;
    }
    gAuth('')
      .then(() => {
        setGStatusTick((x) => x + 1);
        toast('Đã kết nối lại Google Calendar');
      })
      .catch((e) => toast(`⚠️ ${(e as Error).message}`));
  };

  const handleDisconnectGoogle = () => {
    gDisconnectClient();
    setGStatusTick((x) => x + 1);
    toast('Đã ngắt kết nối Google Calendar');
  };

  const handleSaveGoogleCid = (cid: string) => {
    gSaveCidValue(cid);
    setGStatusTick((x) => x + 1);
    toast(cid.trim() ? 'Đã lưu Client ID' : 'Đã xóa Client ID');
  };

  const handleSyncAllPending = async () => {
    const pend = storeRef.current.daily.filter((d) => d.start && !d.googleEventId);
    if (!pend.length) return { pushed: 0, total: 0 };
    const results = await Promise.all(pend.map((d) => syncDailyTask(d.id)));
    return { pushed: results.filter(Boolean).length, total: pend.length };
  };

  const moveMonthGoal = (m: MonthGoal, targetMonth: number) => {
    const yr = getItemYear(m);
    if (m.due && +m.due.slice(5, 7) === m.m) {
      const nd = new Date(yr, targetMonth - 1, 1);
      nd.setDate(Math.min(+m.due.slice(8), new Date(yr, targetMonth, 0).getDate()));
      m.due = `${nd.getFullYear()}-${P2(nd.getMonth() + 1)}-${P2(nd.getDate())}`;
    }
    m.m = targetMonth;
  };

  // Recurring tasks & routines handlers
  const updateRecurringTasks = useCallback(
    (updater: (prev: RecurringTaskItem[]) => RecurringTaskItem[]) => {
      setRecurringTasks((prev) => {
        const next = updater(prev);
        saveRecurringTasks(next);
        return next;
      });
    },
    []
  );

  const updateRoutineTemplates = useCallback(
    (updater: (prev: RoutineTemplate[]) => RoutineTemplate[]) => {
      setRoutineTemplates((prev) => {
        const next = updater(prev);
        saveRoutineTemplates(next);
        return next;
      });
    },
    []
  );

  const updateWeeklyReviews = useCallback(
    (updater: (prev: Record<string, WeeklyReviewData>) => Record<string, WeeklyReviewData>) => {
      setWeeklyReviews((prev) => {
        const next = updater(prev);
        saveWeeklyReviews(next);
        return next;
      });
    },
    []
  );

  const updateWishlistItems = useCallback(
    (updater: (prev: WishlistItem[]) => WishlistItem[]) => {
      setWishlistItems((prev) => {
        const next = updater(prev);
        saveWishlistItems(next);
        return next;
      });
    },
    []
  );

  const handleAddWishlistItem = useCallback(
    (title: string, note?: string) => {
      const clean = title.trim();
      if (!clean) return;
      const newItem: WishlistItem = {
        id: `wl_${uid()}`,
        title: clean,
        ...(note && note.trim() ? { note: note.trim() } : {}),
        createdDateKey: T0(),
        bought: false,
      };
      updateWishlistItems((prev) => [newItem, ...prev]);
    },
    [updateWishlistItems]
  );

  const handleToggleWishlistItem = useCallback(
    (id: string) => {
      updateWishlistItems((prev) =>
        prev.map((item) => (item.id === id ? { ...item, bought: !item.bought } : item))
      );
    },
    [updateWishlistItems]
  );

  const handleUpdateWishlistItem = useCallback(
    (id: string, title: string, note?: string) => {
      const clean = title.trim();
      if (!clean) return;
      updateWishlistItems((prev) =>
        prev.map((item) => {
          if (item.id !== id) return item;
          const nextNote = note !== undefined ? note.trim() : item.note;
          return {
            ...item,
            title: clean,
            ...(nextNote ? { note: nextNote } : { note: undefined }),
          };
        })
      );
    },
    [updateWishlistItems]
  );

  const handleDeleteWishlistItem = useCallback(
    (id: string) => {
      updateWishlistItems((prev) => prev.filter((item) => item.id !== id));
    },
    [updateWishlistItems]
  );

  const handleUpdateWeeklyPlanningNote = useCallback(
    (weekKey: string, updater: (prev: WeeklyPlanningNote) => WeeklyPlanningNote) => {
      const prevNotes = weeklyPlanningNotesRef.current;
      const current = prevNotes[weekKey] ?? emptyWeeklyPlanningNote();
      const nextNote = updater(current);
      const nextNotes: WeeklyPlanningNotesStore = {
        ...prevNotes,
        [weekKey]: nextNote,
      };
      weeklyPlanningNotesRef.current = nextNotes;
      saveWeeklyPlanningNotes(nextNotes);
      setWeeklyPlanningNotes(nextNotes);

      if (nextNote.biggestGoal !== current.biggestGoal) {
        const ref = WEEK_KEY_TO_MONTH_STAGE[weekKey];
        if (ref) {
          const prevMonthly = monthlyExtrasRef.current;
          const mCur = prevMonthly[ref.monthKey] ?? emptyMonthlyExtra();
          const curStageText = mCur.weekStages[ref.stageIdx]?.text ?? '';
          if (curStageText !== nextNote.biggestGoal) {
            const nextStages = [...mCur.weekStages];
            while (nextStages.length <= ref.stageIdx) nextStages.push({ text: '' });
            nextStages[ref.stageIdx] = {
              ...nextStages[ref.stageIdx],
              text: nextNote.biggestGoal,
            };
            const nextMonthly: MonthlyPlanningExtrasStore = {
              ...prevMonthly,
              [ref.monthKey]: { ...mCur, weekStages: nextStages },
            };
            monthlyExtrasRef.current = nextMonthly;
            saveMonthlyPlanningExtras(nextMonthly);
            setMonthlyExtras(nextMonthly);
          }
        }
      }
    },
    []
  );

  const handleUpdateMonthlyExtra = useCallback(
    (monthKey: string, updater: (prev: MonthlyPlanningExtra) => MonthlyPlanningExtra) => {
      const prevMonthly = monthlyExtrasRef.current;
      const cur = prevMonthly[monthKey] ?? emptyMonthlyExtra();
      const nextExtra = updater(cur);
      const nextMonthly: MonthlyPlanningExtrasStore = {
        ...prevMonthly,
        [monthKey]: nextExtra,
      };

      // 2-way syncId group propagation across 2027's Goals & sibling Monthly months
      const nextIdsInCurMonth = new Set(nextExtra.focusGoals.map((f) => f.id));
      const removedSubGoalIds = new Set<string>();
      cur.focusGoals.forEach((f) => {
        if (!nextIdsInCurMonth.has(f.id)) {
          const parsed = parseMilestoneSyncId(f.syncId);
          if (parsed) removedSubGoalIds.add(parsed.subGoalId);
        }
      });

      const changedBySubGoalId = new Map<string, { text: string; done: boolean }>();
      nextExtra.focusGoals.forEach((f) => {
        const parsed = parseMilestoneSyncId(f.syncId);
        if (!parsed) return;
        const old = cur.focusGoals.find((o) => o.id === f.id);
        if (!old || old.done !== f.done || old.text !== f.text) {
          changedBySubGoalId.set(parsed.subGoalId, { text: f.text, done: f.done });
        }
      });

      if (removedSubGoalIds.size > 0 || changedBySubGoalId.size > 0) {
        const targetYearPrefix = `${monthKey.slice(0, 4)}-`;
        // Propagate to sibling months of the same year in Monthly
        for (const [mk, mExtra] of Object.entries(nextMonthly)) {
          if (mk === monthKey || !mk.startsWith(targetYearPrefix)) continue;
          let mChanged = false;
          const updatedFocus = mExtra.focusGoals
            .filter((fg) => {
              const p = parseMilestoneSyncId(fg.syncId);
              if (p && removedSubGoalIds.has(p.subGoalId)) {
                mChanged = true;
                return false;
              }
              return true;
            })
            .map((fg) => {
              const p = parseMilestoneSyncId(fg.syncId);
              if (!p) return fg;
              const upd = changedBySubGoalId.get(p.subGoalId);
              if (!upd) return fg;
              if (fg.text === upd.text && fg.done === upd.done) return fg;
              mChanged = true;
              return { ...fg, text: upd.text, done: upd.done };
            });
          if (mChanged) {
            nextMonthly[mk] = { ...mExtra, focusGoals: updatedFocus };
          }
        }

        // Propagate to matching year's Goals milestones
        const yrKey = monthKey.slice(0, 4);
        const yr = yearlyExtrasRef.current[yrKey];
        if (yr?.byGoalId) {
          const moNum = Number(monthKey.slice(5, 7));
          const validMo = Number.isFinite(moNum) && moNum >= 1 && moNum <= 12 ? moNum : undefined;
          let yChanged = false;
          const nextByGoalId: Record<string, YearGoalMeta> = { ...yr.byGoalId };
          for (const [gid, meta] of Object.entries(yr.byGoalId)) {
            if (!meta.milestones.length) continue;
            let gChanged = false;
            const nextMs = meta.milestones
              .filter((ms) => {
                if (removedSubGoalIds.has(ms.id)) {
                  gChanged = true;
                  return false;
                }
                return true;
              })
              .map((ms) => {
                const upd = changedBySubGoalId.get(ms.id);
                if (!upd) return ms;
                if (ms.done === upd.done && ms.text === upd.text) return ms;
                gChanged = true;
                return {
                  ...ms,
                  text: upd.text,
                  done: upd.done,
                  doneMonth: upd.done ? ms.doneMonth ?? validMo : undefined,
                };
              });
            if (gChanged) {
              yChanged = true;
              nextByGoalId[gid] = { ...meta, milestones: nextMs };
            }
          }
          if (yChanged) {
            const nextYearly: YearlyGoalsExtrasStore = {
              ...yearlyExtrasRef.current,
              [yrKey]: { ...yr, byGoalId: nextByGoalId },
            };
            yearlyExtrasRef.current = nextYearly;
            saveYearlyGoalsExtras(nextYearly);
            setYearlyExtras(nextYearly);
          }
        }
      }

      monthlyExtrasRef.current = nextMonthly;
      saveMonthlyPlanningExtras(nextMonthly);
      setMonthlyExtras(nextMonthly);

      // 2-way instant sync between Monthly weekStages (all real weeks of month) and Weekly biggestGoal
      const yNum = Number(monthKey.slice(0, 4));
      const mNum = Number(monthKey.slice(5, 7));
      if (Number.isFinite(yNum) && Number.isFinite(mNum) && mNum >= 1 && mNum <= 12) {
        let weeklyChanged = false;
        const nextWeekly: WeeklyPlanningNotesStore = { ...weeklyPlanningNotesRef.current };
        const maxStageLen = Math.max(nextExtra.weekStages.length, cur.weekStages.length);
        for (let idx = 0; idx < maxStageLen; idx++) {
          const newText = nextExtra.weekStages[idx]?.text ?? '';
          const oldText = cur.weekStages[idx]?.text ?? '';
          if (newText !== oldText) {
            const wkKey = isoWeekKey(wStart(mNum, idx + 1, yNum));
            const wCur = nextWeekly[wkKey] ?? emptyWeeklyPlanningNote();
            if (wCur.biggestGoal !== newText) {
              nextWeekly[wkKey] = { ...wCur, biggestGoal: newText };
              weeklyChanged = true;
            }
          }
        }
        if (weeklyChanged) {
          weeklyPlanningNotesRef.current = nextWeekly;
          saveWeeklyPlanningNotes(nextWeekly);
          setWeeklyPlanningNotes(nextWeekly);
        }
      }
    },
    []
  );

  const handleUpdateYearlyKeyword = useCallback((keyword: string) => {
    const yKey = String(activeYearRef.current);
    const curYear = yearlyExtrasRef.current[yKey] ?? emptyYearlyExtra();
    const next: YearlyGoalsExtrasStore = {
      ...yearlyExtrasRef.current,
      [yKey]: {
        ...curYear,
        keyword,
      },
    };
    yearlyExtrasRef.current = next;
    saveYearlyGoalsExtras(next);
    setYearlyExtras(next);
  }, []);

  const handleUpdateYearlyNotes = useCallback((notes: string) => {
    const yKey = String(activeYearRef.current);
    const curYear = yearlyExtrasRef.current[yKey] ?? emptyYearlyExtra();
    const next: YearlyGoalsExtrasStore = {
      ...yearlyExtrasRef.current,
      [yKey]: {
        ...curYear,
        notes,
      },
    };
    yearlyExtrasRef.current = next;
    saveYearlyGoalsExtras(next);
    setYearlyExtras(next);
  }, []);

  const handleUpdateYearGoalMeta = useCallback(
    (goalId: string, updater: (prev: YearGoalMeta) => YearGoalMeta) => {
      const yNum = activeYearRef.current;
      const yKey = String(yNum);
      const prevYearly = yearlyExtrasRef.current;
      const curYear = prevYearly[yKey] ?? emptyYearlyExtra();
      const curMeta = curYear.byGoalId[goalId] ?? emptyYearGoalMeta();
      const rawNextMeta = updater(curMeta);

      const prevById = new Map(curMeta.milestones.map((m) => [m.id, m]));
      const nextMonthly: MonthlyPlanningExtrasStore = { ...monthlyExtrasRef.current };
      let monthlyChanged = false;

      const normalizedMilestones = rawNextMeta.milestones.map((ms) => {
        const prevMs = prevById.get(ms.id);
        const quarters = getMilestoneQuarters(ms);
        const prevQuarters = prevMs ? getMilestoneQuarters(prevMs) : [];
        const nextMonths = new Set<number>();
        quarters.forEach((q) => QUARTER_MONTHS[q].forEach((m) => nextMonths.add(m)));
        const prevMonths = new Set<number>();
        prevQuarters.forEach((q) => QUARTER_MONTHS[q].forEach((m) => prevMonths.add(m)));

        // Added months (newly enabled quarters) -> create in Monthly (deduped)
        nextMonths.forEach((mo) => {
          if (!prevMonths.has(mo)) {
            const mk = monthKeyOf(yNum, mo);
            const sid = makeMilestoneMonthSyncId(ms.id, mo);
            const mExtra = nextMonthly[mk] ?? emptyMonthlyExtra();
            if (!mExtra.focusGoals.some((fg) => fg.syncId === sid)) {
              nextMonthly[mk] = {
                ...mExtra,
                focusGoals: [
                  ...mExtra.focusGoals,
                  {
                    id: `fg_${ms.id}_M${String(mo).padStart(2, '0')}`,
                    syncId: sid,
                    text: ms.text,
                    done: ms.done,
                    fromYearGoalId: goalId,
                  },
                ],
              };
              monthlyChanged = true;
            }
          }
        });

        // Removed months (disabled quarters) -> delete from Monthly
        prevMonths.forEach((mo) => {
          if (!nextMonths.has(mo)) {
            const mk = monthKeyOf(yNum, mo);
            const sid = makeMilestoneMonthSyncId(ms.id, mo);
            const legacySid = `ms_${ms.id}`;
            const mExtra = nextMonthly[mk];
            if (mExtra) {
              const filtered = mExtra.focusGoals.filter(
                (fg) => fg.syncId !== sid && fg.syncId !== legacySid
              );
              if (filtered.length !== mExtra.focusGoals.length) {
                nextMonthly[mk] = { ...mExtra, focusGoals: filtered };
                monthlyChanged = true;
              }
            }
          }
        });

        // Text or done toggled -> update across all linked months in activeYear
        if (prevMs && (prevMs.text !== ms.text || prevMs.done !== ms.done)) {
          for (const [mk, mExtra] of Object.entries(nextMonthly)) {
            if (!mk.startsWith(`${yKey}-`)) continue;
            let mCh = false;
            const upd = mExtra.focusGoals.map((fg) => {
              const p = parseMilestoneSyncId(fg.syncId);
              if (p && p.subGoalId === ms.id) {
                mCh = true;
                return { ...fg, text: ms.text, done: ms.done };
              }
              return fg;
            });
            if (mCh) {
              nextMonthly[mk] = { ...mExtra, focusGoals: upd };
              monthlyChanged = true;
            }
          }
        }

        return {
          ...ms,
          quarters,
          quarter: quarters[0] ?? ms.quarter ?? 'Q1',
          syncId: ms.id,
        };
      });

      // Deleted subgoals -> delete all linked entries across Monthly Goals & Weekly Planner (all weeks 1-5)
      const nextIds = new Set(normalizedMilestones.map((m) => m.id));
      const removedSubIds = new Set<string>();
      const removedSubTitles = new Set<string>();
      curMeta.milestones.forEach((m) => {
        if (!nextIds.has(m.id)) {
          removedSubIds.add(m.id);
          const nRaw = normalizeTitle(m.text);
          const nShort = normalizeTitle(parseStepContent(m.text).shortTitle);
          const nStripRaw = normalizeTitle(stripMonthChipPrefix(m.text));
          const nStripShort = normalizeTitle(stripMonthChipPrefix(parseStepContent(m.text).shortTitle));
          if (nRaw) removedSubTitles.add(nRaw);
          if (nShort) removedSubTitles.add(nShort);
          if (nStripRaw) removedSubTitles.add(nStripRaw);
          if (nStripShort) removedSubTitles.add(nStripShort);
        }
      });
      if (removedSubIds.size > 0) {
        for (const [mk, mExtra] of Object.entries(nextMonthly)) {
          if (!mk.startsWith(`${yKey}-`)) continue;
          const filtered = mExtra.focusGoals.filter((fg) => {
            const p = parseMilestoneSyncId(fg.syncId);
            return !p || !removedSubIds.has(p.subGoalId);
          });
          if (filtered.length !== mExtra.focusGoals.length) {
            nextMonthly[mk] = { ...mExtra, focusGoals: filtered };
            monthlyChanged = true;
          }
        }
      }

      const nextYearly: YearlyGoalsExtrasStore = {
        ...prevYearly,
        [yKey]: {
          ...curYear,
          byGoalId: {
            ...curYear.byGoalId,
            [goalId]: {
              ...rawNextMeta,
              milestones: normalizedMilestones,
            },
          },
        },
      };
      yearlyExtrasRef.current = nextYearly;
      saveYearlyGoalsExtras(nextYearly);
      setYearlyExtras(nextYearly);

      if (removedSubIds.size > 0) {
        const cleaned = cleanupOrphansAcrossStores({
          months: storeRef.current.months,
          monthlyExtras: nextMonthly,
          yearlyExtras: nextYearly,
          weeklyNotes: weeklyPlanningNotesRef.current,
          targetYear: yNum,
          deletedStepIds: removedSubIds,
          deletedStepTitles: removedSubTitles,
        });
        if (cleaned.monthsChanged) {
          updateStore((s) => {
            s.months = cleaned.nextMonths;
          });
        }
        if (monthlyChanged || cleaned.monthlyExtrasChanged) {
          monthlyExtrasRef.current = cleaned.nextMonthlyExtras;
          saveMonthlyPlanningExtras(cleaned.nextMonthlyExtras);
          setMonthlyExtras(cleaned.nextMonthlyExtras);
        }
        if (cleaned.weeklyNotesChanged) {
          weeklyPlanningNotesRef.current = cleaned.nextWeeklyNotes;
          saveWeeklyPlanningNotes(cleaned.nextWeeklyNotes);
          setWeeklyPlanningNotes(cleaned.nextWeeklyNotes);
        }
      } else if (monthlyChanged) {
        monthlyExtrasRef.current = nextMonthly;
        saveMonthlyPlanningExtras(nextMonthly);
        setMonthlyExtras(nextMonthly);
      }
    },
    [updateStore]
  );

  const syncSubtaskChangesToWeeklyAndDaily = useCallback(
    (opts: {
      prevSubs: MonthGoalSubtask[];
      nextSubs: MonthGoalSubtask[];
      parentId: string;
      yearGoalId?: string;
      month: number;
      year: number;
      areaId: string;
    }) => {
      const prevMap = new Map(opts.prevSubs.map((s) => [s.id, s]));
      const nextMap = new Map(opts.nextSubs.map((s) => [s.id, s]));
      const added: MonthGoalSubtask[] = [];
      const updated: MonthGoalSubtask[] = [];
      const removedIds = new Set<string>();

      opts.nextSubs.forEach((st) => {
        const old = prevMap.get(st.id);
        if (!old) {
          added.push(st);
        } else if (
          old.t !== st.t ||
          Boolean(old.done) !== Boolean(st.done) ||
          old.due !== st.due ||
          old.weekIndex !== st.weekIndex ||
          old.weekKey !== st.weekKey
        ) {
          updated.push(st);
        }
      });
      opts.prevSubs.forEach((st) => {
        if (!nextMap.has(st.id)) removedIds.add(st.id);
      });
      if (added.length === 0 && updated.length === 0 && removedIds.size === 0) return;

      const prevNotes = weeklyPlanningNotesRef.current;
      const nextNotes: WeeklyPlanningNotesStore = { ...prevNotes };
      let notesChanged = false;
      const maxW = Math.max(1, wCount(opts.month, opts.year));
      const resolveStepWeekKey = (st: MonthGoalSubtask): string => {
        if (st.weekKey && /^\d{4}-W\d{2}$/.test(st.weekKey)) return st.weekKey;
        const wkNum = Math.max(1, Math.min(maxW, Math.floor(st.weekIndex || 1)));
        return isoWeekKey(wStart(opts.month, wkNum, opts.year));
      };
      const updatedMap = new Map(updated.map((s) => [s.id, s]));
      const foundStepIdsInNotes = new Set<string>();
      const movedBetweenWeeks: Array<{
        targetWkKey: string;
        bucket: MatrixBucket;
        item: WeeklyPlanTask;
      }> = [];

      // 1. Update / Move / Delete existing linked tasks in weeklyPlanningNotes
      for (const [wk, note] of Object.entries(prevNotes)) {
        let noteChanged = false;
        const transform = (bucket: MatrixBucket, list: WeeklyPlanTask[]) => {
          const out: WeeklyPlanTask[] = [];
          for (const item of list) {
            const sid = item.linkedActionStepId;
            if (!sid) {
              out.push(item);
              continue;
            }
            if (removedIds.has(sid)) {
              noteChanged = true;
              continue;
            }
            foundStepIdsInNotes.add(sid);
            const up = updatedMap.get(sid);
            if (up) {
              const pr = parseTask(up.t);
              const nextTitle = pr.err ? up.t : pr.title || up.t;
              const nextDone = Boolean(up.done);
              const nextStart = pr.err ? item.startTime : pr.start || item.startTime;
              const nextEnd = pr.err ? item.endTime : pr.start ? pr.end : item.endTime;
              const nextDur = pr.err
                ? item.durationMinutes
                : pr.start || pr.hasExplicitDuration
                  ? pr.durationMinutes
                  : item.durationMinutes;
              const targetWkKey = resolveStepWeekKey(up);
              const oldSub = prevMap.get(sid);
              const weekMoved =
                Boolean(oldSub && (oldSub.weekIndex !== up.weekIndex || oldSub.weekKey !== up.weekKey)) &&
                targetWkKey !== wk;

              if (weekMoved) {
                noteChanged = true;
                movedBetweenWeeks.push({
                  targetWkKey,
                  bucket,
                  item: {
                    ...item,
                    text: nextTitle,
                    done: nextDone,
                    syncId: `wp_${targetWkKey}_${item.id}`,
                    assignedDates: undefined,
                    pushedDate: undefined,
                    updatedAt: Date.now(),
                    ...(nextStart ? { startTime: nextStart } : {}),
                    ...(nextEnd ? { endTime: nextEnd } : {}),
                    ...(nextDur ? { durationMinutes: nextDur } : {}),
                  },
                });
                continue;
              }

              if (
                item.text !== nextTitle ||
                Boolean(item.done) !== nextDone ||
                item.startTime !== nextStart ||
                item.endTime !== nextEnd ||
                item.durationMinutes !== nextDur
              ) {
                noteChanged = true;
                out.push({
                  ...item,
                  text: nextTitle,
                  done: nextDone,
                  updatedAt: Date.now(),
                  ...(nextStart ? { startTime: nextStart } : {}),
                  ...(nextEnd ? { endTime: nextEnd } : {}),
                  ...(nextDur ? { durationMinutes: nextDur } : {}),
                });
              } else {
                out.push(item);
              }
            } else {
              out.push(item);
            }
          }
          return out;
        };
        const nextInbox = transform('inbox', note.inbox);
        const nextA = transform('A', note.matrix.A);
        const nextB = transform('B', note.matrix.B);
        const nextC = transform('C', note.matrix.C);
        const nextD = transform('D', note.matrix.D);
        if (noteChanged) {
          notesChanged = true;
          nextNotes[wk] = {
            ...note,
            inbox: nextInbox,
            matrix: { A: nextA, B: nextB, C: nextC, D: nextD },
          };
        }
      }

      // Place tasks moved from Tuần a into Tuần b
      movedBetweenWeeks.forEach(({ targetWkKey, bucket, item }) => {
        const curNote = nextNotes[targetWkKey] ?? emptyWeeklyPlanningNote();
        if (bucket === 'inbox') {
          nextNotes[targetWkKey] = {
            ...curNote,
            inbox: [...curNote.inbox, item],
          };
        } else {
          nextNotes[targetWkKey] = {
            ...curNote,
            matrix: {
              ...curNote.matrix,
              [bucket]: [...curNote.matrix[bucket], item],
            },
          };
        }
        notesChanged = true;
      });

      // 2. Create real WeeklyPlanTask records for newly added subtasks (or moved subtasks not yet in notes)
      const dailyStepIds = new Set(
        storeRef.current.daily.map((d) => d.linkedActionStepId).filter(Boolean) as string[]
      );
      const toCreate = [
        ...added,
        ...updated.filter((st) => {
          const old = prevMap.get(st.id);
          return Boolean(
            old &&
              (old.weekIndex !== st.weekIndex || old.weekKey !== st.weekKey) &&
              !foundStepIdsInNotes.has(st.id)
          );
        }),
      ];
      toCreate.forEach((st) => {
        if (!st.t.trim() || foundStepIdsInNotes.has(st.id) || dailyStepIds.has(st.id)) return;
        const wk = resolveStepWeekKey(st);
        const pr = parseTask(st.t.trim());
        const title = pr.err ? st.t.trim() : pr.title || st.t.trim();
        const resolvedAreaId = inferAreaForTask({
          title,
          linkedMonthGoalId: opts.parentId,
          linkedGoalId: opts.yearGoalId,
          store: storeRef.current,
          yearlyExtras: yearlyExtrasRef.current,
          fallbackAreaId: opts.areaId || storeRef.current.areas[0]?.id || 'work',
        });
        const newId = `wpt_${uid()}`;
        const newItem: WeeklyPlanTask = {
          id: newId,
          text: title,
          done: Boolean(st.done),
          areaId: resolvedAreaId,
          syncId: `wp_${wk}_${newId}`,
          updatedAt: Date.now(),
          linkedMonthGoalId: opts.parentId,
          linkedActionStepId: st.id,
          ...(opts.yearGoalId ? { linkedGoalId: opts.yearGoalId } : {}),
          ...(pr.start ? { startTime: pr.start, endTime: pr.end } : {}),
          ...(pr.start || pr.hasExplicitDuration ? { durationMinutes: pr.durationMinutes } : {}),
        };
        const curNote = nextNotes[wk] ?? emptyWeeklyPlanningNote();
        nextNotes[wk] = {
          ...curNote,
          inbox: [...curNote.inbox, newItem],
        };
        notesChanged = true;
      });

      if (notesChanged) {
        weeklyPlanningNotesRef.current = nextNotes;
        saveWeeklyPlanningNotes(nextNotes);
        setWeeklyPlanningNotes(nextNotes);
      }

      // 3. Mirror updates & deletions to store.daily tasks carrying linkedActionStepId
      if (updated.length > 0 || removedIds.size > 0) {
        const dailyTouches = storeRef.current.daily.some(
          (d) => d.linkedActionStepId && (removedIds.has(d.linkedActionStepId) || updatedMap.has(d.linkedActionStepId))
        );
        if (dailyTouches) {
          updateStore((s) => {
            if (removedIds.size > 0) {
              s.daily = s.daily.filter(
                (d) => !d.linkedActionStepId || !removedIds.has(d.linkedActionStepId)
              );
            }
            if (updatedMap.size > 0) {
              s.daily.forEach((d) => {
                if (!d.linkedActionStepId) return;
                const up = updatedMap.get(d.linkedActionStepId);
                if (!up) return;
                const pr = parseTask(up.t);
                d.t = pr.err ? up.t : pr.title || up.t;
                d.done = Boolean(up.done);
                d.updatedAt = Date.now();
              });
            }
          });
        }
      }
    },
    [updateStore]
  );

  const syncLinkedActionStepFromTask = useCallback(
    (actionStepId: string, patch: { title?: string; deleted?: boolean }) => {
      if (!actionStepId) return;
      const hasInMonths = storeRef.current.months.some((m) =>
        m.subtasks?.some((st) => st.id === actionStepId)
      );
      if (hasInMonths) {
        updateStore((s) => {
          s.months.forEach((m) => {
            if (!Array.isArray(m.subtasks) || !m.subtasks.some((st) => st.id === actionStepId)) return;
            if (patch.deleted) {
              const nextSubs = m.subtasks.filter((st) => st.id !== actionStepId);
              m.subtasks = nextSubs.length > 0 ? nextSubs : undefined;
              if (nextSubs.length > 0) {
                m.done = nextSubs.every((st) => Boolean(st.done));
              }
            } else if (patch.title !== undefined) {
              m.subtasks = m.subtasks.map((st) =>
                st.id === actionStepId ? { ...st, t: patch.title! } : st
              );
            }
          });
        });
      }

      const prevYearly = yearlyExtrasRef.current;
      let yearlyChanged = false;
      const nextYearly: YearlyGoalsExtrasStore = { ...prevYearly };
      for (const [yk, yr] of Object.entries(prevYearly)) {
        if (!yr?.byGoalId) continue;
        let yrChanged = false;
        const nextByGoalId = { ...yr.byGoalId };
        for (const [gid, meta] of Object.entries(yr.byGoalId)) {
          if (!Array.isArray(meta.milestones)) continue;
          let metaChanged = false;
          const nextMs = meta.milestones.map((ms) => {
            if (!Array.isArray(ms.subtasks) || !ms.subtasks.some((st) => st.id === actionStepId)) {
              return ms;
            }
            metaChanged = true;
            if (patch.deleted) {
              const nextSubs = ms.subtasks.filter((st) => st.id !== actionStepId);
              return {
                ...ms,
                subtasks: nextSubs.length > 0 ? nextSubs : undefined,
                ...(nextSubs.length > 0 ? { done: nextSubs.every((st) => Boolean(st.done)) } : {}),
              };
            }
            if (patch.title !== undefined) {
              return {
                ...ms,
                subtasks: ms.subtasks.map((st) =>
                  st.id === actionStepId ? { ...st, t: patch.title! } : st
                ),
              };
            }
            return ms;
          });
          if (metaChanged) {
            yrChanged = true;
            nextByGoalId[gid] = { ...meta, milestones: nextMs };
          }
        }
        if (yrChanged) {
          yearlyChanged = true;
          nextYearly[yk] = { ...yr, byGoalId: nextByGoalId };
        }
      }
      if (yearlyChanged) {
        yearlyExtrasRef.current = nextYearly;
        saveYearlyGoalsExtras(nextYearly);
        setYearlyExtras(nextYearly);
      }
    },
    [updateStore]
  );

  const handleUpdateMonthGoalSubtasks = useCallback(
    (id: string, subtasks: MonthGoalSubtask[]) => {
      const target = storeRef.current.months.find((x) => x.id === id);
      const prevSubs = target?.subtasks || [];
      const yr = target ? getItemYear(target) : activeYearRef.current;
      const month = target?.m ?? wm;
      const areaId = target?.area || storeRef.current.areas[0]?.id || 'work';
      const derivedWeeks = Array.from(
        new Set(
          subtasks
            .filter((st) => typeof st.weekIndex === 'number' && st.weekIndex >= 1)
            .map((st) => formatAssignedWeekKey(yr, month, Math.floor(st.weekIndex!)))
        )
      ).sort();

      updateStore((s) => {
        const m = s.months.find((x) => x.id === id);
        if (!m) return;
        m.subtasks = subtasks.length > 0 ? subtasks : undefined;
        m.assignedWeeks = derivedWeeks.length > 0 ? derivedWeeks : undefined;
        if (subtasks.length > 0) {
          const allDone = subtasks.every((st) => Boolean(st.done));
          m.done = allDone;
          s.weeks.forEach((w) => {
            if (w.mid === id) {
              w.done = allDone;
              s.daily.forEach((d) => {
                if (d.wid === w.id) d.done = allDone;
              });
            }
          });
        }
      });

      if (target) {
        syncSubtaskChangesToWeeklyAndDaily({
          prevSubs,
          nextSubs: subtasks,
          parentId: id,
          yearGoalId: target.yid || target.linkedGoalId,
          month,
          year: yr,
          areaId,
        });
      }
    },
    [syncSubtaskChangesToWeeklyAndDaily, updateStore, wm]
  );

  const handleUpdateYearMilestone = useCallback(
    (goalId: string, stepId: string, updater: (prev: YearMilestone) => YearMilestone) => {
      const yrKey = String(activeYearRef.current);
      const prevMeta = yearlyExtrasRef.current[yrKey]?.byGoalId?.[goalId];
      const prevMs = prevMeta?.milestones?.find((ms) => ms.id === stepId);
      let computedNextMs: YearMilestone | null = null;

      handleUpdateYearGoalMeta(goalId, (prev) => ({
        ...prev,
        lastTouchedAt: T0(),
        milestones: prev.milestones.map((ms) => {
          if (ms.id !== stepId) return ms;
          const nextMs = updater(ms);
          const subs = nextMs.subtasks;
          let finalMs = nextMs;
          if (Array.isArray(subs) && subs.length > 0) {
            const prevSubsLen = ms.subtasks?.length ?? 0;
            const prevSubsDone = (ms.subtasks || []).filter((s) => s.done).length;
            const nextSubsDone = subs.filter((s) => s.done).length;
            const subsChanged =
              prevSubsLen !== subs.length ||
              prevSubsDone !== nextSubsDone ||
              subs.some((s, idx) => ms.subtasks?.[idx]?.done !== s.done);
            if (subsChanged) {
              const allDone = subs.every((s) => Boolean(s.done));
              const parsedDue = nextMs.dueDate
                ? extractMonthFromDueDate(nextMs.dueDate, 1, activeYearRef.current)
                : null;
              finalMs = {
                ...nextMs,
                done: allDone,
                doneMonth: allDone
                  ? nextMs.doneMonth ??
                    ms.doneMonth ??
                    (parsedDue?.hasDueDate ? parsedDue.month : wm)
                  : undefined,
              };
            } else if (ms.done !== nextMs.done) {
              finalMs = {
                ...nextMs,
                subtasks: subs.map((s) => ({ ...s, done: nextMs.done })),
              };
            }
          }
          const prevSubsForWeeks = ms.subtasks || [];
          const nextSubsForWeeks = finalMs.subtasks || [];
          const weekAssignmentChanged =
            prevSubsForWeeks.length !== nextSubsForWeeks.length ||
            nextSubsForWeeks.some((s, idx) => prevSubsForWeeks[idx]?.weekIndex !== s.weekIndex);
          if (weekAssignmentChanged) {
            const parsedDue = finalMs.dueDate
              ? extractMonthFromDueDate(finalMs.dueDate, 1, activeYearRef.current)
              : null;
            const msMonth = parsedDue?.hasDueDate ? parsedDue.month : wm;
            const derivedWeekKeys = Array.from(
              new Set(
                nextSubsForWeeks
                  .filter((s) => typeof s.weekIndex === 'number' && s.weekIndex >= 1)
                  .map((s) => formatAssignedWeekKey(activeYearRef.current, msMonth, Math.floor(s.weekIndex!)))
              )
            ).sort();
            finalMs = {
              ...finalMs,
              assignedWeeks: derivedWeekKeys.length > 0 ? derivedWeekKeys : undefined,
            };
          }
          computedNextMs = finalMs;
          return finalMs;
        }),
      }));

      if (prevMs && computedNextMs) {
        const nextMsObj: YearMilestone = computedNextMs;
        const prevSubs = prevMs.subtasks || [];
        const nextSubs = nextMsObj.subtasks || [];
        const subsDiff =
          prevSubs.length !== nextSubs.length ||
          nextSubs.some((st, i) => {
            const old = prevSubs[i];
            return (
              !old ||
              old.id !== st.id ||
              old.t !== st.t ||
              Boolean(old.done) !== Boolean(st.done) ||
              old.due !== st.due ||
              old.weekIndex !== st.weekIndex ||
              old.weekKey !== st.weekKey
            );
          });
        if (subsDiff) {
          const parsedDue = nextMsObj.dueDate
            ? extractMonthFromDueDate(nextMsObj.dueDate, 1, activeYearRef.current)
            : null;
          const msMonth = parsedDue?.hasDueDate ? parsedDue.month : wm;
          const areaId =
            storeRef.current.years.find((y) => y.id === goalId)?.area ||
            storeRef.current.areas[0]?.id ||
            'work';
          syncSubtaskChangesToWeeklyAndDaily({
            prevSubs,
            nextSubs,
            parentId: stepId,
            yearGoalId: goalId,
            month: msMonth,
            year: activeYearRef.current,
            areaId,
          });
        }
      }
    },
    [handleUpdateYearGoalMeta, syncSubtaskChangesToWeeklyAndDaily, wm]
  );

  const handleDeleteYearMilestone = useCallback(
    (goalId: string, stepId: string) => {
      handleUpdateYearGoalMeta(goalId, (prev) => ({
        ...prev,
        lastTouchedAt: T0(),
        milestones: prev.milestones.filter((ms) => ms.id !== stepId),
      }));
    },
    [handleUpdateYearGoalMeta]
  );

  const removeUnassignedChipFromWeekKeys = useCallback(
    (removedKeys: string[], goalId: string, titleText: string) => {
      if (removedKeys.length === 0) return;
      const targetNorms = new Set<string>();
      const nRaw = normalizeTitle(titleText);
      const nShort = normalizeTitle(parseStepContent(titleText).shortTitle);
      const nStrip = normalizeTitle(stripMonthChipPrefix(titleText));
      if (nRaw) targetNorms.add(nRaw);
      if (nShort) targetNorms.add(nShort);
      if (nStrip) targetNorms.add(nStrip);

      const prevWeekly = weeklyPlanningNotesRef.current;
      const nextWeekly: WeeklyPlanningNotesStore = { ...prevWeekly };
      let changed = false;

      removedKeys.forEach((assignedKey) => {
        const parsed = parseAssignedWeekKey(assignedKey);
        if (!parsed) return;
        const wk = isoWeekKey(wStart(parsed.month, parsed.weekNum, parsed.year));
        const note = nextWeekly[wk];
        if (!note) return;

        const keepItem = (item: WeeklyPlanTask): boolean => {
          if (Array.isArray(item.assignedDates) && item.assignedDates.length > 0) return true;
          if (item.pushedDate) return true;
          const isChip =
            Boolean(item.sourceActionId) ||
            item.createdFromActionPlan === true ||
            Boolean(item.linkedGoalId) ||
            MONTHLY_CHIP_PREFIX_RE.test((item.text || '').trim());
          if (!isChip) return true;
          if (item.linkedMonthGoalId === goalId) return false;
          const tNorm = normalizeTitle(item.text);
          const tStrip = normalizeTitle(stripMonthChipPrefix(item.text));
          if ((tNorm && targetNorms.has(tNorm)) || (tStrip && targetNorms.has(tStrip))) return false;
          return true;
        };

        let here = false;
        const nextInbox = note.inbox.filter(keepItem);
        if (nextInbox.length !== note.inbox.length) here = true;
        const nextMatrix = { ...note.matrix };
        (['A', 'B', 'C', 'D'] as const).forEach((q) => {
          const nb = note.matrix[q].filter(keepItem);
          if (nb.length !== note.matrix[q].length) {
            nextMatrix[q] = nb;
            here = true;
          }
        });
        if (here) {
          nextWeekly[wk] = { ...note, inbox: nextInbox, matrix: nextMatrix };
          changed = true;
        }
      });

      if (changed) {
        weeklyPlanningNotesRef.current = nextWeekly;
        saveWeeklyPlanningNotes(nextWeekly);
        setWeeklyPlanningNotes(nextWeekly);
      }
    },
    []
  );

  const handleUpdateMonthGoalAssignedWeeks = useCallback(
    (id: string, nextAssignedWeeks: string[]) => {
      const normalized = Array.from(
        new Set(nextAssignedWeeks.filter((k) => /^\d{4}-M\d{2}-W\d+$/.test(k)))
      ).sort();
      const target = storeRef.current.months.find((m) => m.id === id);
      if (!target) return;
      const prevWeeks = target.assignedWeeks || [];
      const removedKeys = prevWeeks.filter((k) => !normalized.includes(k));
      updateStore((s) => {
        const cur = s.months.find((m) => m.id === id);
        if (!cur) return;
        cur.assignedWeeks = normalized.length > 0 ? normalized : undefined;
      });
      if (removedKeys.length > 0) {
        removeUnassignedChipFromWeekKeys(removedKeys, id, target.t);
      }
    },
    [removeUnassignedChipFromWeekKeys, updateStore]
  );

  const handleUpdateFocusAssignedWeeks = useCallback(
    (monthKeyStr: string, fgId: string, nextAssignedWeeks: string[]) => {
      const normalized = Array.from(
        new Set(nextAssignedWeeks.filter((k) => /^\d{4}-M\d{2}-W\d+$/.test(k)))
      ).sort();
      const curExtra = monthlyExtrasRef.current[monthKeyStr];
      const targetFg = curExtra?.focusGoals.find((x) => x.id === fgId);
      const prevWeeks = targetFg?.assignedWeeks || [];
      const removedKeys = prevWeeks.filter((k) => !normalized.includes(k));
      handleUpdateMonthlyExtra(monthKeyStr, (prev) => ({
        ...prev,
        focusGoals: prev.focusGoals.map((x) =>
          x.id === fgId
            ? { ...x, assignedWeeks: normalized.length > 0 ? normalized : undefined }
            : x
        ),
      }));
      if (removedKeys.length > 0 && targetFg) {
        removeUnassignedChipFromWeekKeys(removedKeys, fgId, targetFg.text);
      }
    },
    [handleUpdateMonthlyExtra, removeUnassignedChipFromWeekKeys]
  );

  const handlePushMilestoneToMonthly = useCallback(
    (
      text: string,
      yearGoalId: string,
      targetMonth?: number,
      targetYear?: number,
      sourceActionId?: string
    ) => {
      const monthToUse =
        typeof targetMonth === 'number' && targetMonth >= 1 && targetMonth <= 12
          ? Math.floor(targetMonth)
          : wm;
      const yearToUse =
        typeof targetYear === 'number' && !Number.isNaN(targetYear)
          ? Math.floor(targetYear)
          : activeYearRef.current;
      const mk = monthKeyOf(yearToUse, monthToUse);
      const parsed = parseStepContent(text);
      const titleToUse = parsed.shortTitle || text;
      const normTitle = normalizeTitle(titleToUse);
      const subtasks = parsed.bullets.map((b) => ({
        id: `st_${uid()}`,
        t: b,
        done: false,
      }));

      updateStore((s) => {
        const exists = s.months.some(
          (m) =>
            getItemYear(m) === yearToUse &&
            m.m === monthToUse &&
            ((sourceActionId && m.sourceActionId === sourceActionId) ||
              (m.linkedGoalId === yearGoalId && normalizeTitle(m.t) === normTitle))
        );
        if (exists) return;
        const areaId = s.years.find((y) => y.id === yearGoalId)?.area || s.areas[0]?.id || 'work';
        s.months.push({
          id: uid(),
          m: monthToUse,
          t: titleToUse,
          area: areaId,
          yid: yearGoalId,
          linkedGoalId: yearGoalId,
          ...(sourceActionId ? { sourceActionId } : {}),
          createdFromActionPlan: true,
          done: false,
          year: yearToUse,
          subtasks: subtasks.length > 0 ? subtasks : undefined,
        });
      });

      handleUpdateMonthlyExtra(mk, (prev) => {
        const exists = prev.focusGoals.some(
          (fg) =>
            (sourceActionId && fg.sourceActionId === sourceActionId) ||
            (fg.fromYearGoalId === yearGoalId && normalizeTitle(fg.text) === normTitle)
        );
        if (exists) return prev;
        return {
          ...prev,
          focusGoals: [
            ...prev.focusGoals,
            {
              id: uid(),
              text: titleToUse,
              done: false,
              fromYearGoalId: yearGoalId,
              linkedGoalId: yearGoalId,
              ...(sourceActionId ? { sourceActionId } : {}),
              createdFromActionPlan: true,
            },
          ],
        };
      });
      toast(`↓ Đã đẩy xuống trọng tâm Tháng ${monthToUse}`);
    },
    [handleUpdateMonthlyExtra, toast, wm, updateStore]
  );

  const handleUpdateMonthGoalTracking = useCallback(
    (
      id: string,
      patch: Partial<
        Pick<
          MonthGoal,
          | 'trackingMode'
          | 'metricCurrent'
          | 'metricTarget'
          | 'metricUnit'
          | 'linkedHabitIds'
          | 'lastTouchedAt'
        >
      >,
      counterDelta?: number
    ) => {
      const curGoal = storeRef.current.months.find((x) => x.id === id);
      if (!curGoal) return;
      const nowStr = T0();
      updateStore((s) => {
        const m = s.months.find((x) => x.id === id);
        if (!m) return;
        if (patch.trackingMode !== undefined) m.trackingMode = patch.trackingMode;
        if (patch.metricCurrent !== undefined) m.metricCurrent = patch.metricCurrent;
        if (patch.metricTarget !== undefined) m.metricTarget = patch.metricTarget;
        if (patch.metricUnit !== undefined) m.metricUnit = patch.metricUnit;
        if (patch.linkedHabitIds !== undefined) m.linkedHabitIds = patch.linkedHabitIds;
        m.lastTouchedAt = patch.lastTouchedAt ?? nowStr;
      });
      // Roll counter delta up to linked YearGoal in yearlyExtras
      if (counterDelta && counterDelta !== 0 && curGoal.yid) {
        const yrKey = String(getItemYear(curGoal));
        const prevYearly = yearlyExtrasRef.current;
        const curYr = prevYearly[yrKey] ?? emptyYearlyExtra();
        const curMeta = curYr.byGoalId[curGoal.yid] ?? emptyYearGoalMeta();
        const nextVal = Math.max(0, Math.round(((curMeta.metricCurrent ?? 0) + counterDelta) * 100) / 100);
        const nextYearly: YearlyGoalsExtrasStore = {
          ...prevYearly,
          [yrKey]: {
            ...curYr,
            byGoalId: {
              ...curYr.byGoalId,
              [curGoal.yid]: {
                ...curMeta,
                metricCurrent: nextVal,
                lastTouchedAt: nowStr,
              },
            },
          },
        };
        yearlyExtrasRef.current = nextYearly;
        saveYearlyGoalsExtras(nextYearly);
        setYearlyExtras(nextYearly);
      }
    },
    [updateStore]
  );

  const handlePushNextStepToWeeklyInbox = useCallback(
    (month: number, text: string, monthGoalId: string, actionStepId?: string) => {
      const clean = text.trim();
      if (!clean) return;
      const y = activeYearRef.current;
      const w = weekOf(month, y);
      const weekKey = isoWeekKey(wStart(month, w, y));
      const pr = parseTask(clean);
      const title = pr.err ? clean : pr.title || clean;
      const hasExplicit = !pr.err && (pr.hasExplicitRange || pr.hasExplicitDuration || Boolean(pr.start));
      const familiar = !hasExplicit
        ? lookupFamiliarTaskSchedule({
            title,
            targetDate: '',
            daily: storeRef.current.daily,
            weeklyNotes: weeklyPlanningNotesRef.current,
          })
        : {};
      const resolvedAreaId = inferAreaForTask({
        title,
        linkedMonthGoalId: monthGoalId || undefined,
        store: storeRef.current,
        yearlyExtras: yearlyExtrasRef.current,
      });
      const resolvedDur = hasExplicit ? pr.durationMinutes : familiar.durationMinutes;
      const newItem: WeeklyPlanTask = {
        id: uid(),
        text: title,
        done: false,
        areaId: resolvedAreaId,
        updatedAt: Date.now(),
        linkedMonthGoalId: monthGoalId || undefined,
        linkedActionStepId: actionStepId || undefined,
        ...(pr.start ? { startTime: pr.start, endTime: pr.end } : {}),
        ...(resolvedDur ? { durationMinutes: resolvedDur } : {}),
      };
      handleUpdateWeeklyPlanningNote(weekKey, (prev) => ({
        ...prev,
        inbox: [...(prev.inbox || []), newItem],
      }));
      toast(`📥 Đã đẩy vào hộp thư tuần (${weekKey})`);
    },
    [handleUpdateWeeklyPlanningNote, toast]
  );

  const handleRolloverNewYear = useCallback(
    (targetYear: number, selectedGoalIds: string[]) => {
      const fromYear = activeYearRef.current;
      const fromKey = String(fromYear);
      const targetKey = String(targetYear);
      const prevStore = storeRef.current;

      // Record archive metadata without deleting ANY old-year records
      const selectedSet = new Set(selectedGoalIds);
      const goalsToCarry = prevStore.years.filter(
        (g) => getItemYear(g) === fromYear && selectedSet.has(g.id)
      );
      const oldNewGoalMap = new Map<string, string>();
      goalsToCarry.forEach((g) => oldNewGoalMap.set(g.id, uid()));

      updateStore((s) => {
        if (!s.archiveYears) s.archiveYears = {};
        s.archiveYears[fromKey] = {
          archivedAt: Date.now(),
          rolledOverTo: targetYear,
        };

        // Copy Vision Board slots to targetYear if target board is currently empty
        if (!s.visionByYear) s.visionByYear = {};
        const srcBoard = s.visionByYear[fromKey] || s.vision || emptyVisionBoard();
        const dstBoard = s.visionByYear[targetKey];
        const dstEmpty = !dstBoard || dstBoard.every((slot) => !slot?.img && !slot?.cap);
        if (dstEmpty && srcBoard) {
          s.visionByYear[targetKey] = structuredClone(srcBoard);
        }

        // Copy selected unfinished goals into targetYear
        goalsToCarry.forEach((g) => {
          const newId = oldNewGoalMap.get(g.id)!;
          s.years.push({
            id: newId,
            t: g.t,
            area: g.area,
            year: targetYear,
          });
        });
      });

      // Copy goal metadata (trackingMode, quarters, target, habits) with fresh counter progress
      if (goalsToCarry.length > 0) {
        const prevYearly = yearlyExtrasRef.current;
        const srcYr = prevYearly[fromKey] ?? emptyYearlyExtra();
        const dstYr = prevYearly[targetKey] ?? emptyYearlyExtra();
        const nextByGoalId: Record<string, YearGoalMeta> = { ...dstYr.byGoalId };
        goalsToCarry.forEach((g) => {
          const newId = oldNewGoalMap.get(g.id)!;
          const meta = srcYr.byGoalId[g.id];
          if (meta) {
            nextByGoalId[newId] = {
              ...structuredClone(meta),
              status: 'active',
              metricCurrent: 0,
              milestones: [],
              parentGoalId: undefined,
              lastTouchedAt: T0(),
            };
          }
        });
        const nextYearly: YearlyGoalsExtrasStore = {
          ...prevYearly,
          [targetKey]: { ...dstYr, byGoalId: nextByGoalId },
        };
        yearlyExtrasRef.current = nextYearly;
        saveYearlyGoalsExtras(nextYearly);
        setYearlyExtras(nextYearly);
      }

      // Habits (including Mood) are date-keyed by YYYY-MM-DD so they carry over cleanly with empty new-year logs
      setActiveYear(targetYear);
      toast(
        `✨ Đã mở năm ${targetYear}${goalsToCarry.length > 0 ? ` và mang sang ${goalsToCarry.length} mục tiêu` : ''} (năm ${fromYear} được lưu trữ nguyên vẹn)`
      );
    },
    [toast, updateStore]
  );

  const handleExportFullJson = useCallback(() => {
    const exportedAt = new Date().toISOString();
    const nowMs = Date.now();
    const next = structuredClone(storeRef.current);
    next.lastBackup = nowMs;

    // Persist lastBackup & lastBackupAt before capturing localStorage snapshot
    updateStore((s) => {
      s.lastBackup = nowMs;
    });
    saveLastBackupAt(exportedAt);
    setLastBackupAt(exportedAt);

    const rawSnapshot = readAppLocalStorageSnapshot();
    const fullBackup: FullBackupPayload = {
      ...next,
      schemaVersion: BACKUP_SCHEMA_VERSION,
      exportedAt,
      selectedYear: activeYearRef.current,
      lastBackupAt: exportedAt,
      _extras: {
        rewards,
        weeklyFocus,
        prefs,
        recurringTasks,
        routineTemplates,
        weeklyReviews,
        monthlyExtras: monthlyExtrasRef.current,
        yearlyExtras: yearlyExtrasRef.current,
        weeklyPlanningNotes: weeklyPlanningNotesRef.current,
        calendarEventColors: eventColorsRef.current,
        moodStore: moodStoreRef.current,
        ritualAvatar,
        ritualsCoverImage: ritualAvatar,
        wishlistItems,
      },
      localStorage: rawSnapshot,
    };
    const blobUrl = URL.createObjectURL(
      new Blob([JSON.stringify(fullBackup, null, 2)], { type: 'application/json' })
    );
    const a = document.createElement('a');
    a.href = blobUrl;
    a.download = buildBackupFilename();
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);
    toast('Đã xuất file sao lưu JSON đầy đủ');
  }, [
    prefs,
    recurringTasks,
    rewards,
    ritualAvatar,
    routineTemplates,
    toast,
    updateStore,
    weeklyFocus,
    weeklyReviews,
    wishlistItems,
  ]);

  const applyBackupRestore = useCallback(
    (preview: ParsedBackupPreview, closeModal?: () => void) => {
      const d = preview.payload;

      // 1. Restore raw app localStorage keys if snapshot exists
      if (d.localStorage && typeof d.localStorage === 'object') {
        for (const key of APP_LOCAL_STORAGE_KEYS) {
          const rawVal = d.localStorage[key];
          if (typeof rawVal === 'string') {
            try {
              localStorage.setItem(key, rawVal);
            } catch {
              // ignore storage write error
            }
          }
        }
      }

      // 2. Restore core StoreState (years, 12 Vision Board slots + visionByYear, months, weeks, daily, habits incl. Mood)
      const {
        schemaVersion: _sv,
        exportedAt: _ea,
        selectedYear: _sy,
        lastBackupAt: _lba,
        _extras,
        localStorage: _ls,
        ...storeFields
      } = d;
      const coreStore: StoreState = structuredClone(storeFields as StoreState);
      if (!Array.isArray(coreStore.vision)) coreStore.vision = emptyVisionBoard();
      if (!coreStore.visionByYear || typeof coreStore.visionByYear !== 'object') {
        coreStore.visionByYear = {
          '2027': Array.from({ length: 12 }, (_, i) => coreStore.vision[i] || { img: '', cap: '' }),
        };
      }
      if (!Array.isArray(coreStore.weeks)) coreStore.weeks = [];
      if (!Array.isArray(coreStore.daily)) coreStore.daily = [];
      if (!Array.isArray(coreStore.habits)) coreStore.habits = [];
      if (!coreStore.refl || typeof coreStore.refl !== 'object') coreStore.refl = {};

      rolloverState(coreStore);
      refreshMonthsState(coreStore);
      saveStore(coreStore, toast);
      setStore(coreStore);

      // 3. Restore all auxiliary stores & sync React state immediately
      if (_extras?.rewards) {
        updateRewards(() => _extras.rewards!);
      } else {
        setRewards(loadRewardsData());
      }

      if (_extras?.weeklyFocus) {
        updateWeeklyFocus(() => _extras.weeklyFocus!);
      } else {
        setWeeklyFocus(loadWeeklyFocusStore());
      }

      if (_extras?.prefs) {
        updatePrefs(() => _extras.prefs!);
      } else {
        setPrefs(loadPrefs());
      }

      if (_extras?.recurringTasks) {
        updateRecurringTasks(() => _extras.recurringTasks!);
      } else {
        setRecurringTasks(loadRecurringTasks());
      }

      if (_extras?.routineTemplates) {
        updateRoutineTemplates(() => _extras.routineTemplates!);
      } else {
        setRoutineTemplates(loadRoutineTemplates());
      }

      if (_extras?.weeklyReviews) {
        updateWeeklyReviews(() => _extras.weeklyReviews!);
      } else {
        setWeeklyReviews(loadWeeklyReviews());
      }

      if (Array.isArray(_extras?.wishlistItems)) {
        const normalizedWL = normalizeWishlistItems(_extras.wishlistItems);
        updateWishlistItems(() => normalizedWL);
      } else {
        setWishlistItems(loadWishlistItems());
      }

      if (_extras?.monthlyExtras && typeof _extras.monthlyExtras === 'object') {
        const normalizedMX: MonthlyPlanningExtrasStore = {};
        for (const [k, v] of Object.entries(_extras.monthlyExtras)) {
          if (/^\d{4}-\d{2}$/.test(k)) normalizedMX[k] = normalizeMonthlyExtra(v);
        }
        monthlyExtrasRef.current = normalizedMX;
        saveMonthlyPlanningExtras(normalizedMX);
        setMonthlyExtras(normalizedMX);
      } else {
        const mx = loadMonthlyPlanningExtras();
        monthlyExtrasRef.current = mx;
        setMonthlyExtras(mx);
      }

      if (_extras?.yearlyExtras && typeof _extras.yearlyExtras === 'object') {
        const normalizedYX: YearlyGoalsExtrasStore = {};
        for (const [k, v] of Object.entries(_extras.yearlyExtras)) {
          if (/^\d{4}$/.test(k)) normalizedYX[k] = normalizeYearlyExtra(v);
        }
        yearlyExtrasRef.current = normalizedYX;
        saveYearlyGoalsExtras(normalizedYX);
        setYearlyExtras(normalizedYX);
      } else {
        const yx = loadYearlyGoalsExtras();
        yearlyExtrasRef.current = yx;
        setYearlyExtras(yx);
      }

      if (_extras?.weeklyPlanningNotes && typeof _extras.weeklyPlanningNotes === 'object') {
        const normalizedWP: WeeklyPlanningNotesStore = {};
        for (const [k, v] of Object.entries(_extras.weeklyPlanningNotes)) {
          normalizedWP[k] = normalizeWeeklyPlanningNote(v);
        }
        weeklyPlanningNotesRef.current = normalizedWP;
        saveWeeklyPlanningNotes(normalizedWP);
        setWeeklyPlanningNotes(normalizedWP);
      } else {
        const wp = loadWeeklyPlanningNotes();
        weeklyPlanningNotesRef.current = wp;
        setWeeklyPlanningNotes(wp);
      }

      if (_extras?.calendarEventColors && typeof _extras.calendarEventColors === 'object') {
        const ec = _extras.calendarEventColors;
        eventColorsRef.current = ec;
        saveCalendarEventColors(ec);
        setEventColors(ec);
      } else {
        const ec = loadCalendarEventColors();
        eventColorsRef.current = ec;
        setEventColors(ec);
      }

      if (_extras?.moodStore && typeof _extras.moodStore === 'object') {
        const ms = _extras.moodStore;
        moodStoreRef.current = ms;
        saveMoodStore(ms);
        setMoodStore(ms);
      } else {
        const ms = loadMoodStore();
        moodStoreRef.current = ms;
        setMoodStore(ms);
      }

      if (typeof _extras?.ritualsCoverImage === 'string') {
        saveRitualAvatar(_extras.ritualsCoverImage);
        setRitualAvatar(_extras.ritualsCoverImage);
      } else if (typeof _extras?.ritualAvatar === 'string') {
        saveRitualAvatar(_extras.ritualAvatar);
        setRitualAvatar(_extras.ritualAvatar);
      } else {
        setRitualAvatar(loadRitualAvatar());
      }

      if (preview.selectedYear) {
        setActiveYear(preview.selectedYear);
      }

      const restoredLastBackup =
        (typeof d.lastBackupAt === 'string' && d.lastBackupAt) ||
        (typeof d.exportedAt === 'string' && d.exportedAt) ||
        loadLastBackupAt(coreStore.lastBackup);
      if (restoredLastBackup) {
        saveLastBackupAt(restoredLastBackup);
        setLastBackupAt(restoredLastBackup);
      }

      closeModal?.();
      setPendingRestore(null);
      toast('Đã khôi phục toàn bộ dữ liệu từ file .json');
    },
    [
      toast,
      updatePrefs,
      updateRecurringTasks,
      updateRewards,
      updateRoutineTemplates,
      updateWeeklyFocus,
      updateWeeklyReviews,
      updateWishlistItems,
    ]
  );

  const handleImportFullJson = useCallback(
    (file: File, closeModal?: () => void) => {
      const r = new FileReader();
      r.onload = () => {
        try {
          const preview = parseAndValidateBackupJson(String(r.result || ''));
          setPendingRestore({ preview, closeModal });
        } catch {
          toast('⚠️ File JSON không hợp lệ hoặc sai cấu trúc dữ liệu');
        }
      };
      r.onerror = () => {
        toast('⚠️ Không thể đọc file JSON đã chọn');
      };
      r.readAsText(file);
    },
    [toast]
  );

  const syncDailyChangeToWeeklyNotes = useCallback(
    (syncId: string, updater: (item: WeeklyPlanTask) => WeeklyPlanTask | null) => {
      const baseId = getBaseWeeklySyncId(syncId);
      if (!baseId) return;
      const prevNotes = weeklyPlanningNotesRef.current;
      let changed = false;
      const nextNotes: WeeklyPlanningNotesStore = {};
      for (const [wk, note] of Object.entries(prevNotes)) {
        let noteChanged = false;
        const applyList = (list: WeeklyPlanTask[]) => {
          const out: WeeklyPlanTask[] = [];
          for (const item of list) {
            if (item.syncId === baseId) {
              const res = updater(item);
              if (res === null) {
                noteChanged = true;
              } else {
                const prevAssigned = JSON.stringify(item.assignedDates || []);
                const nextAssigned = JSON.stringify(res.assignedDates || []);
                if (
                  res.text !== item.text ||
                  res.done !== item.done ||
                  res.pushedDate !== item.pushedDate ||
                  res.quadrant !== item.quadrant ||
                  res.startTime !== item.startTime ||
                  res.endTime !== item.endTime ||
                  res.durationMinutes !== item.durationMinutes ||
                  prevAssigned !== nextAssigned
                ) {
                  noteChanged = true;
                }
                out.push(res);
              }
            } else {
              out.push(item);
            }
          }
          return out;
        };
        const nextInbox = applyList(note.inbox);
        const nextA = applyList(note.matrix.A);
        const nextB = applyList(note.matrix.B);
        const nextC = applyList(note.matrix.C);
        const nextD = applyList(note.matrix.D);
        if (noteChanged) {
          changed = true;
          nextNotes[wk] = {
            ...note,
            inbox: nextInbox,
            matrix: { A: nextA, B: nextB, C: nextC, D: nextD },
          };
        } else {
          nextNotes[wk] = note;
        }
      }
      if (changed) {
        weeklyPlanningNotesRef.current = nextNotes;
        saveWeeklyPlanningNotes(nextNotes);
        setWeeklyPlanningNotes(nextNotes);
      }
    },
    []
  );

  const handleSyncWeeklyTaskToDaily = useCallback(
    (action: WeeklyTaskSyncAction) => {
      const targets = storeRef.current.daily.filter((d) =>
        matchesWeeklySyncId(d.syncId, action.syncId)
      );
      if (action.type === 'toggle') {
        if (targets.length === 0) return;
        schedulePendingTaskDone(
          targets.map((t) => t.id),
          action.done
        );
        updateStore((s) => {
          s.daily.forEach((d) => {
            if (matchesWeeklySyncId(d.syncId, action.syncId)) {
              d.done = action.done;
            }
          });
        });
        targets.forEach((t) => reconcileTaskReward(t.id, action.done));
        return;
      }
      if (action.type === 'rename') {
        if (targets.length === 0) return;
        const parsed = parseTask(action.title);
        const nextTitle = parsed.err ? action.title : parsed.title || action.title;
        const resolvedStart =
          action.startTime !== undefined ? action.startTime : parsed.err ? undefined : parsed.start;
        const resolvedEnd =
          action.endTime !== undefined
            ? action.endTime
            : parsed.err
              ? undefined
              : parsed.start
                ? parsed.end
                : '';
        const resolvedDuration =
          action.durationMinutes !== undefined
            ? action.durationMinutes
            : parsed.hasExplicitRange || parsed.hasExplicitDuration || parsed.start
              ? parsed.durationMinutes
              : undefined;
        updateStore((s) => {
          s.daily.forEach((d) => {
            if (!matchesWeeklySyncId(d.syncId, action.syncId)) return;
            d.t = nextTitle;
            d.updatedAt = Date.now();
            if (resolvedStart) {
              const dur = Math.max(15, resolvedDuration || d.durationMinutes || 45);
              let finalEnd = resolvedEnd;
              if (!finalEnd) {
                const [hh, mm] = resolvedStart.split(':').map((n) => parseInt(n, 10) || 0);
                const total = Math.min(23 * 60 + 59, hh * 60 + mm + dur);
                finalEnd = `${P2(Math.floor(total / 60))}:${P2(total % 60)}`;
              }
              d.start = resolvedStart;
              d.startTime = resolvedStart;
              d.end = finalEnd;
              d.durationMinutes = dur;
            } else if (!parsed.err) {
              d.start = '';
              d.end = '';
              d.startTime = undefined;
              d.durationMinutes = resolvedDuration;
            }
          });
        });
        if (gValid()) {
          targets.forEach((t) => {
            if (t.googleEventId && resolvedStart) {
              const dur = Math.max(15, resolvedDuration || t.durationMinutes || 45);
              let finalEnd = resolvedEnd;
              if (!finalEnd) {
                const [hh, mm] = resolvedStart.split(':').map((n) => parseInt(n, 10) || 0);
                const total = Math.min(23 * 60 + 59, hh * 60 + mm + dur);
                finalEnd = `${P2(Math.floor(total / 60))}:${P2(total % 60)}`;
              }
              void gPatchEventDate({
                ...t,
                t: nextTitle,
                start: resolvedStart,
                end: finalEnd,
                startTime: resolvedStart,
                durationMinutes: dur,
              })
                .then(() => setGStatusTick((x) => x + 1))
                .catch(() => {});
            } else if (!t.googleEventId && resolvedStart) {
              void syncDailyTask(t.id);
            }
          });
        }
        return;
      }
      if (action.type === 'delete') {
        if (targets.length === 0) return;
        const targetIds = new Set(targets.map((t) => t.id));
        updateStore((s) => {
          s.daily = s.daily.filter((x) => !targetIds.has(x.id));
        });
        const hasLinked = targets.some((t) => weeklyFocus.taskLinks[t.id]);
        if (hasLinked) {
          updateWeeklyFocus((prev) => {
            const nextLinks = { ...prev.taskLinks };
            targets.forEach((t) => delete nextLinks[t.id]);
            return { ...prev, taskLinks: nextLinks };
          });
        }
        if (gValid()) {
          targets.forEach((t) => {
            if (t.googleEventId) {
              void gDeleteEvent(t.googleEventId)
                .then(() => setGStatusTick((x) => x + 1))
                .catch(() => {});
            }
          });
        }
        return;
      }
      if (action.type === 'quadrant') {
        if (targets.length === 0) return;
        updateStore((s) => {
          s.daily.forEach((d) => {
            if (!matchesWeeklySyncId(d.syncId, action.syncId)) return;
            d.matrixTag = action.quadrant;
            d.quadrant = action.quadrant;
            if (action.autoMit && action.quadrant === 'A' && !d.mit) {
              const mitCount = s.daily.filter((x) => x.date === d.date && x.mit).length;
              if (mitCount < 3) d.mit = true;
            }
          });
        });
        return;
      }
      if (action.type === 'area') {
        if (targets.length === 0) return;
        updateStore((s) => {
          s.daily.forEach((d) => {
            if (!matchesWeeklySyncId(d.syncId, action.syncId)) return;
            d.area = action.areaId;
          });
        });
        return;
      }
      if (action.type === 'removeDate') {
        const toRemove = targets.filter((t) => t.date === action.date);
        if (toRemove.length === 0) return;
        const removeIds = new Set(toRemove.map((t) => t.id));
        updateStore((s) => {
          s.daily = s.daily.filter((x) => !removeIds.has(x.id));
        });
        const hasLinked = toRemove.some((t) => weeklyFocus.taskLinks[t.id]);
        if (hasLinked) {
          updateWeeklyFocus((prev) => {
            const nextLinks = { ...prev.taskLinks };
            toRemove.forEach((t) => delete nextLinks[t.id]);
            return { ...prev, taskLinks: nextLinks };
          });
        }
        if (gValid()) {
          toRemove.forEach((t) => {
            if (t.googleEventId) {
              void gDeleteEvent(t.googleEventId)
                .then(() => setGStatusTick((x) => x + 1))
                .catch(() => {});
            }
          });
        }
        const dayLbl = getWeekdayLabelFromDate(action.date);
        const ddmm = `${action.date.slice(8)}/${action.date.slice(5, 7)}`;
        toast(`Đã bỏ khỏi Daily ${dayLbl ? `${dayLbl} (${ddmm})` : ddmm}`);
        return;
      }
      if (action.type === 'moveDate') {
        const toMove = targets.filter((t) => t.date === action.fromDate);
        if (toMove.length === 0 || action.fromDate === action.toDate) return;
        const moveIds = new Set(toMove.map((t) => t.id));
        const baseId = getBaseWeeklySyncId(action.syncId);
        updateStore((s) => {
          s.daily.forEach((d) => {
            if (!moveIds.has(d.id)) return;
            d.date = action.toDate;
            d.rescheduleCount = (d.rescheduleCount || 0) + 1;
            if (baseId) d.syncId = buildDailySyncKey(baseId, action.toDate);
          });
        });
        if (gValid()) {
          toMove.forEach((t) => {
            if (t.googleEventId) {
              void gPatchEventDate({ ...t, date: action.toDate })
                .then(() => setGStatusTick((x) => x + 1))
                .catch(() => {});
            }
          });
        }
        const ddmm = `${action.toDate.slice(8)}/${action.toDate.slice(5, 7)}`;
        toast(`Đã dời sang ${ddmm}`);
      }
    },
    [reconcileTaskReward, toast, updateStore, updateWeeklyFocus, weeklyFocus.taskLinks]
  );

  const handleBatchCreateRepeatTasks = useCallback(
    (payload: {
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
    }) => {
      const cleanTitle = payload.title.trim();
      const uniqueDates = Array.from(
        new Set(payload.targetDates.filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)))
      ).sort();
      if (!cleanTitle || uniqueDates.length === 0) return;

      const seriesId = uniqueDates.length > 1 ? makeSeriesId() : undefined;
      const nowTs = Date.now();
      const resolvedAreaId =
        payload.areaId ||
        inferAreaForTask({
          title: cleanTitle,
          linkedMonthGoalId: payload.linkedMonthGoalId,
          linkedGoalId: payload.linkedGoalId,
          store: storeRef.current,
          yearlyExtras: yearlyExtrasRef.current,
        });
      const finalStart = payload.startTime || '';
      let finalEnd = '';
      if (finalStart) {
        if (payload.endTime) {
          finalEnd = payload.endTime;
        } else {
          const dur = payload.durationMinutes || 45;
          const [hh, mm] = finalStart.split(':').map((n) => parseInt(n, 10) || 0);
          const total = Math.min(23 * 60 + 59, hh * 60 + mm + dur);
          finalEnd = `${P2(Math.floor(total / 60))}:${P2(total % 60)}`;
        }
      }

      const created: DailyTask[] = uniqueDates.map((dateStr) => ({
        id: uid(),
        t: cleanTitle,
        area: resolvedAreaId,
        wid: '',
        mid: payload.linkedMonthGoalId || '',
        done: false,
        mit: payload.quadrant === 'A',
        date: dateStr,
        createdAt: nowTs,
        updatedAt: nowTs,
        ...(seriesId ? { seriesId } : {}),
        ...(payload.quadrant ? { matrixTag: payload.quadrant, quadrant: payload.quadrant } : {}),
        ...(finalStart ? { start: finalStart, end: finalEnd, startTime: finalStart } : {}),
        ...(payload.durationMinutes ? { durationMinutes: payload.durationMinutes } : {}),
        ...(payload.linkedGoalId ? { linkedGoalId: payload.linkedGoalId } : {}),
        ...(payload.linkedActionStepId ? { linkedActionStepId: payload.linkedActionStepId } : {}),
      }));
      const createdIds = new Set(created.map((t) => t.id));

      updateStore((s) => {
        s.daily.push(...created);
      });

      toastWithUndo(
        created.length === 1
          ? `Đã thêm "${cleanTitle}" (${uniqueDates[0].slice(8)}/${uniqueDates[0].slice(5, 7)})`
          : `Đã tạo ${created.length} buổi lặp "${cleanTitle}"`,
        () => {
          updateStore((s) => {
            s.daily = s.daily.filter((x) => !createdIds.has(x.id));
          });
          toast(`Đã hoàn tác tạo ${created.length} buổi`);
        }
      );
    },
    [toast, toastWithUndo, updateStore]
  );

  const handleDeleteWeeklyPlanTaskWithUndo = useCallback(
    (weekKey: string, bucket: MatrixBucket, item: WeeklyPlanTask) => {
      const weeklySnapshot = structuredClone(weeklyPlanningNotesRef.current);
      const baseSyncId = getBaseWeeklySyncId(item.syncId);
      const linkedDaily = baseSyncId
        ? storeRef.current.daily.filter((d) => matchesWeeklySyncId(d.syncId, baseSyncId))
        : [];
      const dailySnapshot = linkedDaily.map((d) => ({
        index: storeRef.current.daily.findIndex((x) => x.id === d.id),
        task: structuredClone(d),
      }));
      const actionStepId = item.linkedActionStepId;
      let prevMonthsSubtaskSnapshot: MonthGoal[] | null = null;
      let prevYearlySnapshot: YearlyGoalsExtrasStore | null = null;
      if (actionStepId) {
        prevMonthsSubtaskSnapshot = structuredClone(storeRef.current.months);
        prevYearlySnapshot = structuredClone(yearlyExtrasRef.current);
      }

      // 1. Delete from weeklyPlanningNotes
      const prevNotes = weeklyPlanningNotesRef.current;
      const curNote = prevNotes[weekKey];
      if (curNote) {
        const nextList = (bucket === 'inbox' ? curNote.inbox : curNote.matrix[bucket]).filter(
          (x) => x.id !== item.id
        );
        const nextNote: WeeklyPlanningNote =
          bucket === 'inbox'
            ? { ...curNote, inbox: nextList }
            : { ...curNote, matrix: { ...curNote.matrix, [bucket]: nextList } };
        const nextNotes: WeeklyPlanningNotesStore = { ...prevNotes, [weekKey]: nextNote };
        weeklyPlanningNotesRef.current = nextNotes;
        saveWeeklyPlanningNotes(nextNotes);
        setWeeklyPlanningNotes(nextNotes);
      }

      // 2. Permanently delete linked DailyTask records
      if (linkedDaily.length > 0) {
        const delIds = new Set(linkedDaily.map((d) => d.id));
        updateStore((s) => {
          s.daily = s.daily.filter((x) => !delIds.has(x.id));
        });
        if (gValid()) {
          linkedDaily.forEach((d) => {
            if (d.googleEventId) {
              const gid = d.googleEventId;
              const tmr = window.setTimeout(() => {
                delete pendingGDeleteTimers.current[d.id];
                if (!gValid()) return;
                void gDeleteEvent(gid)
                  .then(() => setGStatusTick((x) => x + 1))
                  .catch(() => {});
              }, 5600);
              pendingGDeleteTimers.current[d.id] = tmr;
            }
          });
        }
      }

      // 3. Remove linked Monthly action step if no other weekly/daily task references it
      if (actionStepId) {
        syncLinkedActionStepFromTask(actionStepId, { deleted: true });
      }

      toastWithUndo(`Đã xóa "${item.text}"`, () => {
        linkedDaily.forEach((d) => {
          if (pendingGDeleteTimers.current[d.id]) {
            window.clearTimeout(pendingGDeleteTimers.current[d.id]);
            delete pendingGDeleteTimers.current[d.id];
          }
        });
        weeklyPlanningNotesRef.current = weeklySnapshot;
        saveWeeklyPlanningNotes(weeklySnapshot);
        setWeeklyPlanningNotes(weeklySnapshot);
        if (dailySnapshot.length > 0 || prevMonthsSubtaskSnapshot) {
          updateStore((s) => {
            if (prevMonthsSubtaskSnapshot) {
              s.months = prevMonthsSubtaskSnapshot;
            }
            const sorted = [...dailySnapshot].sort((a, b) => a.index - b.index);
            sorted.forEach(({ index, task }) => {
              if (!s.daily.some((x) => x.id === task.id)) {
                s.daily.splice(Math.min(index, s.daily.length), 0, task);
              }
            });
          });
        }
        if (prevYearlySnapshot) {
          yearlyExtrasRef.current = prevYearlySnapshot;
          saveYearlyGoalsExtras(prevYearlySnapshot);
          setYearlyExtras(prevYearlySnapshot);
        }
        toast(`Đã hoàn tác xóa "${item.text}"`);
      });
    },
    [syncLinkedActionStepFromTask, toast, toastWithUndo, updateStore]
  );

  const handlePushWeeklyPlanTaskToDaily = useCallback(
    (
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
    ) => {
      const cleanTitle = title.trim();
      if (!cleanTitle) return;

      const parsed = parseTask(cleanTitle);
      const finalTitle = parsed.err ? cleanTitle : parsed.title || cleanTitle;
      const finalStart = schedule?.startTime || (parsed.err ? '' : parsed.start);
      const hasDur =
        Boolean(schedule?.durationMinutes) ||
        Boolean(finalStart) ||
        parsed.hasExplicitRange ||
        parsed.hasExplicitDuration;
      const finalDuration =
        typeof schedule?.durationMinutes === 'number' && schedule.durationMinutes > 0
          ? schedule.durationMinutes
          : parsed.start
            ? parsed.durationMinutes
            : parsed.hasExplicitDuration
              ? parsed.durationMinutes
              : finalStart
                ? 45
                : undefined;
      let finalEnd = '';
      if (finalStart) {
        if (schedule?.endTime) {
          finalEnd = schedule.endTime;
        } else if (parsed.start && parsed.end && !schedule?.startTime) {
          finalEnd = parsed.end;
        } else {
          const dur = finalDuration || 45;
          const [hh, mm] = finalStart.split(':').map((n) => parseInt(n, 10) || 0);
          const total = Math.min(23 * 60 + 59, hh * 60 + mm + dur);
          finalEnd = `${P2(Math.floor(total / 60))}:${P2(total % 60)}`;
        }
      }
      const dailySyncKey = syncId ? buildDailySyncKey(syncId, date) : undefined;
      const resolvedAreaId =
        schedule?.areaId ||
        inferAreaForTask({
          title: finalTitle,
          linkedMonthGoalId: schedule?.linkedMonthGoalId,
          linkedGoalId: schedule?.linkedGoalId,
          store: storeRef.current,
          yearlyExtras: yearlyExtrasRef.current,
        });

      const existingBySync = syncId
        ? storeRef.current.daily.find(
            (d) =>
              (dailySyncKey && d.syncId === dailySyncKey) ||
              (d.syncId === syncId && d.date === date)
          )
        : undefined;
      const mitCount = storeRef.current.daily.filter((d) => d.date === date && d.mit).length;
      const willMit = autoMit && mitCount < 3;
      const newId = uid();
      const nowTs = Date.now();

      updateStore((s) => {
        if (syncId) {
          const ex = s.daily.find(
            (d) =>
              (dailySyncKey && d.syncId === dailySyncKey) ||
              (d.syncId === syncId && d.date === date)
          );
          if (ex) {
            ex.date = date;
            ex.t = finalTitle;
            ex.area = resolvedAreaId || ex.area;
            if (schedule?.linkedMonthGoalId) ex.mid = schedule.linkedMonthGoalId;
            if (schedule?.linkedGoalId) ex.linkedGoalId = schedule.linkedGoalId;
            if (schedule?.linkedActionStepId) ex.linkedActionStepId = schedule.linkedActionStepId;
            ex.start = finalStart;
            ex.end = finalEnd;
            ex.startTime = finalStart || undefined;
            if (hasDur && finalDuration) ex.durationMinutes = finalDuration;
            ex.matrixTag = matrixTag;
            ex.quadrant = matrixTag;
            ex.updatedAt = nowTs;
            if (dailySyncKey) ex.syncId = dailySyncKey;
            if (initialDone !== undefined) ex.done = initialDone;
            if (autoMit && !ex.mit) {
              const curMitCount = s.daily.filter((d) => d.date === date && d.mit).length;
              if (curMitCount < 3) ex.mit = true;
            }
            return;
          }
        }
        s.daily.push({
          id: newId,
          t: finalTitle,
          area: resolvedAreaId || s.areas[0]?.id || 'work',
          wid: '',
          mid: schedule?.linkedMonthGoalId || '',
          ...(schedule?.linkedGoalId ? { linkedGoalId: schedule.linkedGoalId } : {}),
          ...(schedule?.linkedActionStepId ? { linkedActionStepId: schedule.linkedActionStepId } : {}),
          done: Boolean(initialDone),
          mit: willMit,
          date,
          start: finalStart,
          end: finalEnd,
          ...(finalStart ? { startTime: finalStart } : {}),
          ...(hasDur && finalDuration ? { durationMinutes: finalDuration } : {}),
          createdAt: nowTs,
          updatedAt: nowTs,
          googleEventId: '',
          matrixTag,
          quadrant: matrixTag,
          syncId: dailySyncKey ?? syncId,
        });
      });

      if (finalStart && gValid()) {
        const targetId = existingBySync?.id || newId;
        void syncDailyTask(targetId);
      }

      const dayLbl = getWeekdayLabelFromDate(date);
      const ddmm = `${date.slice(8)}/${date.slice(5, 7)}`;
      const dayText = dayLbl ? `${dayLbl} (${ddmm})` : ddmm;
      if (existingBySync) {
        toast(`📅 Đã cập nhật Daily ${dayText}`);
      } else if (willMit) {
        toast(`★ Đã đẩy sang Daily ${dayText} (tự gắn MIT)`);
      } else if (autoMit && mitCount >= 3) {
        toast(`➡️ Đã đẩy sang Daily ${dayText} (ngày đã đủ 3 MIT)`);
      } else {
        toast(`➡️ Đã đẩy sang Daily ${dayText}`);
      }
    },
    [syncDailyTask, toast, updateStore]
  );

  const handleMovePendingBetweenDates = useCallback(
    (fromDate: string, toDate: string) => {
      if (!fromDate || !toDate || fromDate === toDate) return;
      const toMove = storeRef.current.daily.filter((d) => !d.done && d.date === fromDate);
      if (!toMove.length) {
        toast(`Không có việc chưa xong ở ngày ${fromDate.slice(8)}/${fromDate.slice(5, 7)}`);
        return;
      }
      updateStore((s) => {
        s.daily.forEach((d) => {
          if (!d.done && d.date === fromDate) {
            d.date = toDate;
            const baseId = getBaseWeeklySyncId(d.syncId);
            if (baseId) d.syncId = buildDailySyncKey(baseId, toDate);
          }
        });
      });
      toMove.forEach((t) => {
        const baseId = getBaseWeeklySyncId(t.syncId);
        if (baseId) {
          syncDailyChangeToWeeklyNotes(baseId, (item) => {
            const nextDates = Array.from(
              new Set(getAssignedDates(item).filter((x) => x !== fromDate).concat(toDate))
            ).sort();
            return {
              ...item,
              assignedDates: nextDates.length > 0 ? nextDates : undefined,
              pushedDate: nextDates[0],
            };
          });
        }
      });
      if (gValid()) {
        toMove.forEach((t) => {
          if (t.googleEventId) {
            void gPatchEventDate({ ...t, date: toDate });
          }
        });
      }
      toast(
        `📦 Đã dời ${toMove.length} việc chưa xong từ ${fromDate.slice(8)}/${fromDate.slice(5, 7)} sang ${toDate.slice(8)}/${toDate.slice(5, 7)}`
      );
    },
    [syncDailyChangeToWeeklyNotes, toast, updateStore]
  );

  const handleSpawnRecurringTasksForDates = useCallback(
    (dates: string[]) => {
      let createdCount = 0;
      const spawnedMap = new Map<string, string[]>();
      updateStore((s) => {
        dates.forEach((dStr) => {
          recurringTasks.forEach((rec) => {
            if (!rec.enabled) return;
            if (!isRecurringTaskDueOn(rec, dStr)) return;
            const exists = s.daily.some(
              (item) =>
                item.date === dStr &&
                item.t.trim().toLowerCase() === rec.title.trim().toLowerCase()
            );
            if (!exists) {
              const nid = uid();
              s.daily.push({
                id: nid,
                t: rec.title,
                area: rec.area || s.areas[0]?.id || '',
                wid: '',
                mid: '',
                done: false,
                mit: !!rec.mit,
                date: dStr,
                start: rec.start || '',
                end: rec.start ? rec.end || '' : '',
                googleEventId: '',
              });
              createdCount++;
              const list = spawnedMap.get(rec.id) || [];
              list.push(dStr);
              spawnedMap.set(rec.id, list);
            }
          });
        });
      });
      if (spawnedMap.size > 0) {
        updateRecurringTasks((prev) =>
          prev.map((rec) => {
            const addedDates = spawnedMap.get(rec.id);
            if (!addedDates) return rec;
            const nextSpawned = { ...rec.spawnedDates };
            addedDates.forEach((d) => {
              nextSpawned[d] = true;
            });
            return { ...rec, spawnedDates: nextSpawned };
          })
        );
      }
      if (createdCount > 0) {
        toast(`Đã tạo ${createdCount} việc định kỳ`);
      } else {
        toast('Các việc định kỳ của ngày này đã có đủ trong danh sách');
      }
    },
    [recurringTasks, toast, updateRecurringTasks, updateStore]
  );

  const handleApplyRoutineToToday = useCallback(
    (routine: RoutineTemplate) => {
      const today = T0();
      let added = 0;
      updateStore((s) => {
        routine.items.forEach((item) => {
          const exists = s.daily.some(
            (d) =>
              d.date === today &&
              d.t.trim().toLowerCase() === item.title.trim().toLowerCase()
          );
          if (!exists) {
            let start = '';
            let end = '';
            if (item.time?.trim()) {
              const parts = item.time.trim().split(/[-–—]/);
              start = parts[0]?.trim() || '';
              end = parts[1]?.trim() || '';
            }
            s.daily.push({
              id: uid(),
              t: item.title,
              area: item.area || s.areas[0]?.id || '',
              wid: '',
              mid: '',
              done: false,
              mit: !!item.mit,
              date: today,
              start,
              end: start ? end : '',
              googleEventId: '',
            });
            added++;
          }
        });
      });
      toast(`Đã áp dụng mẫu "${routine.name}" (${added} việc) vào hôm nay`);
    },
    [toast, updateStore]
  );

  const handleSaveWeeklyReview = useCallback(
    (data: WeeklyReviewData) => {
      updateWeeklyReviews((prev) => ({
        ...prev,
        [data.weekStart]: data,
      }));
    },
    [updateWeeklyReviews]
  );

  const handleDeleteHabitWithUndo = useCallback(
    (habitId: string) => {
      const idx = storeRef.current.habits.findIndex((x) => x.id === habitId);
      if (idx < 0) return;
      const snapshot: HabitItem = structuredClone(storeRef.current.habits[idx]);
      const wasPinned = prefs.pinnedHabitIds.includes(habitId);

      updateStore((s) => {
        s.habits = s.habits.filter((x) => x.id !== habitId);
      });
      if (wasPinned) {
        updatePrefs((prev) => ({
          ...prev,
          pinnedHabitIds: prev.pinnedHabitIds.filter((pid) => pid !== habitId),
        }));
      }

      toastWithUndo(`Đã xóa thói quen "${snapshot.n}"`, () => {
        updateStore((s) => {
          if (s.habits.some((x) => x.id === snapshot.id)) return;
          const nextIdx = Math.min(idx, s.habits.length);
          s.habits.splice(nextIdx, 0, snapshot);
        });
        if (wasPinned) {
          updatePrefs((prev) =>
            prev.pinnedHabitIds.includes(snapshot.id)
              ? prev
              : { ...prev, pinnedHabitIds: [...prev.pinnedHabitIds, snapshot.id] }
          );
        }
        toast(`Đã hoàn tác xóa "${snapshot.n}"`);
      });
    },
    [prefs.pinnedHabitIds, toast, toastWithUndo, updatePrefs, updateStore]
  );

  const handlePushPrioritiesToNextWeek = useCallback(
    (nextWeekStart: string, items: string[], target: 'weeklyFocus' | 'mondayTasks') => {
      const clean = items.map((s) => s.trim()).filter(Boolean);
      if (!clean.length) return;
      if (target === 'weeklyFocus') {
        const existing = weeklyFocus.byWeek[nextWeekStart] || [];
        const remaining = Math.max(0, 3 - existing.length);
        if (remaining === 0) {
          toast('Tuần tới đã có đủ 3 mục tiêu trọng tâm');
          return;
        }
        const toAdd = clean
          .filter(
            (txt) => !existing.some((g) => g.text.trim().toLowerCase() === txt.toLowerCase())
          )
          .slice(0, remaining);
        if (!toAdd.length) {
          toast('Các ưu tiên này đã có sẵn trong Mục tiêu tuần tới');
          return;
        }
        updateWeeklyFocus((prev) => {
          const cur = prev.byWeek[nextWeekStart] || [];
          const added = toAdd.map((txt, idx) => makeWeeklyGoal(txt, cur.length + idx));
          return {
            ...prev,
            byWeek: {
              ...prev.byWeek,
              [nextWeekStart]: [...cur, ...added].slice(0, 3),
            },
          };
        });
        const nextWkKey = isoWeekKey(nextWeekStart);
        const existingBiggest = (weeklyPlanningNotesRef.current[nextWkKey]?.biggestGoal || '').trim();
        if (!existingBiggest && toAdd[0]) {
          handleUpdateWeeklyPlanningNote(nextWkKey, (prev) => ({
            ...prev,
            biggestGoal: toAdd[0],
          }));
        }
        toast(
          `Đã đẩy ${toAdd.length} ưu tiên vào Mục tiêu tuần ${nextWeekStart.slice(8)}/${nextWeekStart.slice(5, 7)}`
        );
      } else {
        let added = 0;
        updateStore((s) => {
          const dayTasks = s.daily.filter((d) => d.date === nextWeekStart);
          let mitCount = dayTasks.filter((d) => d.mit).length;
          const areaId = s.areas[0]?.id || '';
          clean.slice(0, 3).forEach((title) => {
            const exists = dayTasks.some(
              (d) => d.t.trim().toLowerCase() === title.toLowerCase()
            );
            if (exists) return;
            const useMit = mitCount < 3;
            if (useMit) mitCount++;
            s.daily.push({
              id: uid(),
              t: title,
              area: areaId,
              wid: '',
              mid: '',
              done: false,
              mit: useMit,
              date: nextWeekStart,
              start: '',
              end: '',
              googleEventId: '',
            });
            added++;
          });
        });
        if (added > 0) {
          toast(
            `Đã thêm ${added} việc ưu tiên vào Thứ 2 (${nextWeekStart.slice(8)}/${nextWeekStart.slice(5, 7)})`
          );
        } else {
          toast('Các ưu tiên này đã có sẵn trong Thứ 2 tuần tới');
        }
      }
    },
    [handleUpdateWeeklyPlanningNote, toast, updateStore, updateWeeklyFocus, weeklyFocus.byWeek]
  );

  const handleAddDailyTask = useCallback(
    (
      date: string,
      rawText: string,
      areaId: string,
      schedule?: { startTime?: string; durationMinutes?: number; manualArea?: boolean }
    ) => {
      const pr = parseTask(rawText);
      if (pr.err) {
        toast(pr.err);
        return;
      }
      const hasExplicitSchedule = pr.hasExplicitRange || pr.hasExplicitDuration || Boolean(pr.start);
      const familiar = !hasExplicitSchedule
        ? lookupFamiliarTaskSchedule({
            title: pr.title,
            targetDate: date,
            daily: storeRef.current.daily,
            weeklyNotes: weeklyPlanningNotesRef.current,
          })
        : {};
      const resolvedAreaId = schedule?.manualArea
        ? areaId
        : inferAreaForTask({
            title: pr.title,
            store: storeRef.current,
            yearlyExtras: yearlyExtrasRef.current,
            fallbackAreaId: areaId,
          });
      const startTime = pr.start || schedule?.startTime || '';
      const durationMinutes = pr.start
        ? pr.durationMinutes
        : typeof schedule?.durationMinutes === 'number' && schedule.durationMinutes > 0
          ? schedule.durationMinutes
          : familiar.durationMinutes ?? pr.durationMinutes;
      let endTime = pr.start ? pr.end : '';
      if (startTime && !pr.start) {
        endTime = computeEndHMFromDuration(startTime, durationMinutes);
      }
      const nid = uid();
      updateStore((s) => {
        s.daily.push({
          id: nid,
          t: pr.title,
          area: resolvedAreaId,
          wid: '',
          mid: '',
          done: false,
          mit: false,
          date,
          start: startTime || undefined,
          end: startTime ? endTime : '',
          startTime: startTime || undefined,
          durationMinutes,
          updatedAt: Date.now(),
          googleEventId: '',
        });
      });
      if (startTime) {
        if (gValid()) {
          void syncDailyTask(nid);
        } else if (!gConnected()) {
          toast('Đã lưu khung giờ — chưa kết nối Google Calendar');
        }
      }
    },
    [syncDailyTask, toast, updateStore]
  );

  const handleToggleMit = useCallback(
    (id: string) => {
      const d = storeRef.current.daily.find((x) => x.id === id);
      if (!d) return;
      if (!d.mit && storeRef.current.daily.filter((x) => x.mit && x.date === d.date).length >= 3) {
        toast('Tối đa 3 MIT mỗi ngày');
        return;
      }
      updateStore((s) => {
        const cur = s.daily.find((x) => x.id === id);
        if (cur) cur.mit = !cur.mit;
      });
    },
    [toast, updateStore]
  );

  const handleToggleStarredToday = useCallback(
    (id: string) => {
      updateStore((s) => {
        const cur = s.daily.find((x) => x.id === id);
        if (!cur) return;
        if (cur.isStarredToday) {
          cur.isStarredToday = false;
          delete cur.starredAt;
          return;
        }
        const starredSameDay = s.daily
          .filter((x) => x.date === cur.date && x.isStarredToday && x.id !== cur.id)
          .sort((a, b) => (a.starredAt || 0) - (b.starredAt || 0));
        while (starredSameDay.length >= 3) {
          const oldest = starredSameDay.shift();
          if (oldest) {
            oldest.isStarredToday = false;
            delete oldest.starredAt;
          }
        }
        cur.isStarredToday = true;
        cur.starredAt = Date.now();
      });
    },
    [updateStore]
  );

  const handleDeleteDailyTaskWithUndo = useCallback(
    (id: string, scope: TaskSeriesScope = 'single') => {
      const idx = storeRef.current.daily.findIndex((x) => x.id === id);
      if (idx < 0) return;
      const target = storeRef.current.daily[idx];

      if (scope === 'single') {
        const snapshot = structuredClone(target);
        const linkedGoalId = weeklyFocus.taskLinks[id];
        const baseSyncId = getBaseWeeklySyncId(snapshot.syncId);
        const weeklySnapshot = baseSyncId ? structuredClone(weeklyPlanningNotesRef.current) : null;

        updateStore((s) => {
          s.daily = s.daily.filter((x) => x.id !== id);
        });
        if (baseSyncId) {
          syncDailyChangeToWeeklyNotes(baseSyncId, (item) => {
            const nextDates = getAssignedDates(item).filter((d) => d !== snapshot.date);
            if (nextDates.length === 0) return null;
            if (item.scheduleMode === 'flexible') {
              const nextFlex = getFlexibleCompletedDates(item).filter((d) => d !== snapshot.date);
              return {
                ...item,
                assignedDates: nextDates,
                pushedDate: nextDates[0],
                flexibleCompletedDates: nextFlex.length > 0 ? nextFlex : undefined,
                done: nextFlex.length >= getWeeklyTarget(item),
              };
            }
            return {
              ...item,
              assignedDates: nextDates,
              pushedDate: nextDates[0],
            };
          });
        }
        if (snapshot.linkedActionStepId) {
          const sid = snapshot.linkedActionStepId;
          const stillInDaily = storeRef.current.daily.some(
            (d) => d.id !== id && d.linkedActionStepId === sid
          );
          const stillInWeekly = Object.values(weeklyPlanningNotesRef.current).some((n) =>
            [...n.inbox, ...n.matrix.A, ...n.matrix.B, ...n.matrix.C, ...n.matrix.D].some(
              (w) => w.linkedActionStepId === sid
            )
          );
          if (!stillInDaily && !stillInWeekly) {
            syncLinkedActionStepFromTask(sid, { deleted: true });
          }
        }
        if (linkedGoalId) {
          updateWeeklyFocus((prev) => {
            const nextLinks = { ...prev.taskLinks };
            delete nextLinks[id];
            return { ...prev, taskLinks: nextLinks };
          });
        }

        if (snapshot.googleEventId) {
          const gid = snapshot.googleEventId;
          const tmr = window.setTimeout(() => {
            delete pendingGDeleteTimers.current[id];
            if (!gValid()) return;
            void gDeleteEvent(gid)
              .then(() => setGStatusTick((x) => x + 1))
              .catch((e) => {
                if ((e as { code?: string })?.code !== 'AUTH_REQUIRED') {
                  toast(`⚠️ Không xóa được sự kiện trên Google Calendar: ${(e as Error).message}`);
                }
              });
          }, 5600);
          pendingGDeleteTimers.current[id] = tmr;
        }

        toastWithUndo(`Đã xóa "${snapshot.t}"`, () => {
          if (pendingGDeleteTimers.current[id]) {
            window.clearTimeout(pendingGDeleteTimers.current[id]);
            delete pendingGDeleteTimers.current[id];
          }
          updateStore((s) => {
            if (s.daily.some((x) => x.id === snapshot.id)) return;
            const nextIdx = Math.min(idx, s.daily.length);
            s.daily.splice(nextIdx, 0, snapshot);
          });
          if (weeklySnapshot) {
            weeklyPlanningNotesRef.current = weeklySnapshot;
            saveWeeklyPlanningNotes(weeklySnapshot);
            setWeeklyPlanningNotes(weeklySnapshot);
          }
          if (linkedGoalId) {
            updateWeeklyFocus((prev) => ({
              ...prev,
              taskLinks: { ...prev.taskLinks, [snapshot.id]: linkedGoalId },
            }));
          }
          toast(`Đã hoàn tác xóa "${snapshot.t}"`);
        });
        return;
      }

      const matches = getSeriesMatches(storeRef.current.daily, target);
      const toDelete = scope === 'future' ? matches.future : matches.all;
      const deleteIds = new Set(toDelete.map((x) => x.id));
      const remaining = matches.all.filter((x) => !deleteIds.has(x.id));
      const remainingSeriesId = remaining.length > 0 ? target.seriesId || makeSeriesId() : '';
      const remainingIds = new Set(remaining.map((x) => x.id));

      const deletedEntries = toDelete
        .map((task) => ({
          index: storeRef.current.daily.findIndex((x) => x.id === task.id),
          task: structuredClone(task),
        }))
        .sort((a, b) => a.index - b.index);
      const remainingPrevSeries = new Map<string, string | undefined>(
        remaining.map((x) => [x.id, x.seriesId])
      );

      const deletedLinks: Record<string, string> = {};
      toDelete.forEach((task) => {
        const lg = weeklyFocus.taskLinks[task.id];
        if (lg) deletedLinks[task.id] = lg;
      });
      const hasLinkedWeekly = toDelete.some((task) => Boolean(getBaseWeeklySyncId(task.syncId)));
      const weeklySnapshot = hasLinkedWeekly ? structuredClone(weeklyPlanningNotesRef.current) : null;

      updateStore((s) => {
        s.daily = s.daily
          .filter((x) => !deleteIds.has(x.id))
          .map((x) => {
            if (remainingSeriesId && remainingIds.has(x.id)) {
              return { ...x, seriesId: remainingSeriesId };
            }
            return x;
          });
      });

      if (hasLinkedWeekly) {
        const removedDatesBySync = new Map<string, Set<string>>();
        toDelete.forEach((task) => {
          const baseId = getBaseWeeklySyncId(task.syncId);
          if (!baseId) return;
          if (!removedDatesBySync.has(baseId)) removedDatesBySync.set(baseId, new Set());
          removedDatesBySync.get(baseId)!.add(task.date);
        });
        removedDatesBySync.forEach((datesSet, baseId) => {
          syncDailyChangeToWeeklyNotes(baseId, (item) => {
            const nextDates = getAssignedDates(item).filter((d) => !datesSet.has(d));
            if (nextDates.length === 0) return null;
            if (item.scheduleMode === 'flexible') {
              const nextFlex = getFlexibleCompletedDates(item).filter((d) => !datesSet.has(d));
              return {
                ...item,
                assignedDates: nextDates,
                pushedDate: nextDates[0],
                flexibleCompletedDates: nextFlex.length > 0 ? nextFlex : undefined,
                done: nextFlex.length >= getWeeklyTarget(item),
              };
            }
            return {
              ...item,
              assignedDates: nextDates,
              pushedDate: nextDates[0],
            };
          });
        });
      }

      if (Object.keys(deletedLinks).length > 0) {
        updateWeeklyFocus((prev) => {
          const nextLinks = { ...prev.taskLinks };
          Object.keys(deletedLinks).forEach((taskId) => {
            delete nextLinks[taskId];
          });
          return { ...prev, taskLinks: nextLinks };
        });
      }

      toDelete.forEach((task) => {
        if (!task.googleEventId) return;
        const gid = task.googleEventId;
        const tmr = window.setTimeout(() => {
          delete pendingGDeleteTimers.current[task.id];
          if (!gValid()) return;
          void gDeleteEvent(gid)
            .then(() => setGStatusTick((x) => x + 1))
            .catch(() => {});
        }, 5600);
        pendingGDeleteTimers.current[task.id] = tmr;
      });

      const deletedCount = toDelete.length;
      toastWithUndo(`Đã xóa ${deletedCount} buổi`, () => {
        toDelete.forEach((task) => {
          if (pendingGDeleteTimers.current[task.id]) {
            window.clearTimeout(pendingGDeleteTimers.current[task.id]);
            delete pendingGDeleteTimers.current[task.id];
          }
        });
        updateStore((s) => {
          s.daily.forEach((x) => {
            if (remainingPrevSeries.has(x.id)) {
              const prevSid = remainingPrevSeries.get(x.id);
              if (prevSid) x.seriesId = prevSid;
              else delete x.seriesId;
            }
          });
          deletedEntries.forEach(({ index, task }) => {
            if (s.daily.some((x) => x.id === task.id)) return;
            const nextIdx = Math.max(0, Math.min(index, s.daily.length));
            s.daily.splice(nextIdx, 0, task);
          });
        });
        if (weeklySnapshot) {
          weeklyPlanningNotesRef.current = weeklySnapshot;
          saveWeeklyPlanningNotes(weeklySnapshot);
          setWeeklyPlanningNotes(weeklySnapshot);
        }
        if (Object.keys(deletedLinks).length > 0) {
          updateWeeklyFocus((prev) => ({
            ...prev,
            taskLinks: { ...prev.taskLinks, ...deletedLinks },
          }));
        }
        toast(`Đã hoàn tác xóa ${deletedCount} buổi`);
      });
    },
    [syncDailyChangeToWeeklyNotes, syncLinkedActionStepFromTask, toast, toastWithUndo, updateStore, updateWeeklyFocus, weeklyFocus.taskLinks]
  );

  const handleMoveDailyTaskDate = useCallback(
    (taskId: string, targetDate: string, opts?: { clearTime?: boolean }) => {
      const target = storeRef.current.daily.find((x) => x.id === taskId);
      if (!target || target.date === targetDate) return;
      const snapshot = structuredClone(target);
      const prevNotesSnapshot = structuredClone(weeklyPlanningNotesRef.current);
      const oldDate = target.date;
      const oldEventId = target.googleEventId;
      const baseSyncId = getBaseWeeklySyncId(target.syncId);
      const clearTime = Boolean(opts?.clearTime);
      const updatedTask = clearTime
        ? {
            ...target,
            date: targetDate,
            start: undefined,
            end: undefined,
            startTime: undefined,
            googleEventId: undefined,
          }
        : { ...target, date: targetDate };
      updateStore((s) => {
        const item = s.daily.find((x) => x.id === taskId);
        if (item) {
          item.date = targetDate;
          item.rescheduleCount = (item.rescheduleCount || 0) + 1;
          if (baseSyncId) item.syncId = buildDailySyncKey(baseSyncId, targetDate);
          if (clearTime) {
            item.start = undefined;
            item.end = undefined;
            item.startTime = undefined;
            item.googleEventId = undefined;
          }
        }
      });
      if (baseSyncId) {
        syncDailyChangeToWeeklyNotes(baseSyncId, (item) => {
          const nextDates = Array.from(
            new Set(getAssignedDates(item).filter((x) => x !== oldDate).concat(targetDate))
          ).sort();
          return {
            ...item,
            assignedDates: nextDates.length > 0 ? nextDates : undefined,
            pushedDate: nextDates[0],
            rescheduleCount: (item.rescheduleCount || 0) + 1,
          };
        });
      }
      if (clearTime && oldEventId && gValid()) {
        void gDeleteEvent(oldEventId)
          .then(() => setGStatusTick((x) => x + 1))
          .catch(() => {});
      } else if (!clearTime && updatedTask.googleEventId && gValid()) {
        void gPatchEventDate(updatedTask)
          .then(() => setGStatusTick((x) => x + 1))
          .catch(() => {});
      }
      toastWithUndo(
        clearTime
          ? `Đã chuyển sang mai (${targetDate.slice(8)}/${targetDate.slice(5, 7)})`
          : `Đã chuyển sang ${targetDate.slice(8)}/${targetDate.slice(5, 7)}`,
        () => {
          updateStore((s) => {
            const idx = s.daily.findIndex((x) => x.id === taskId);
            if (idx >= 0) s.daily[idx] = snapshot;
          });
          weeklyPlanningNotesRef.current = prevNotesSnapshot;
          saveWeeklyPlanningNotes(prevNotesSnapshot);
          setWeeklyPlanningNotes(prevNotesSnapshot);
          toast('Đã hoàn tác dời việc');
        }
      );
    },
    [syncDailyChangeToWeeklyNotes, toast, toastWithUndo, updateStore]
  );

  const handleTickDailyTaskById = useCallback(
    (id: string) => {
      const existing = storeRef.current.daily.find((x) => x.id === id);
      if (!existing) return;
      const nextDone = !existing.done;
      const affectedIds = [id];
      if (existing.wid) {
        storeRef.current.daily.forEach((x) => {
          if (x.wid === existing.wid && x.id !== id) affectedIds.push(x.id);
        });
      }
      schedulePendingTaskDone(affectedIds, nextDone);
      updateStore((s) => {
        const d = s.daily.find((x) => x.id === id);
        if (!d) return;
        d.done = nextDone;
        const w = s.weeks.find((x) => x.id === d.wid);
        if (w) {
          w.done = d.done;
          s.daily.forEach((x) => {
            if (x.wid === w.id) x.done = d.done;
          });
        }
      });
      const baseId = getBaseWeeklySyncId(existing.syncId);
      if (baseId) {
        const siblings = storeRef.current.daily.filter((x) =>
          matchesWeeklySyncId(x.syncId, baseId)
        );
        syncDailyChangeToWeeklyNotes(baseId, (item) => {
          if (item.scheduleMode === 'flexible') {
            const set = new Set<string>(getFlexibleCompletedDates(item));
            if (nextDone) set.add(existing.date);
            else set.delete(existing.date);
            const nextFlex = Array.from(set).sort();
            const nextAssigned = nextDone
              ? Array.from(new Set([...getAssignedDates(item), existing.date])).sort()
              : getAssignedDates(item);
            return {
              ...item,
              assignedDates: nextAssigned.length > 0 ? nextAssigned : undefined,
              pushedDate: nextAssigned[0],
              flexibleCompletedDates: nextFlex.length > 0 ? nextFlex : undefined,
              done: nextFlex.length >= getWeeklyTarget(item),
            };
          }
          const assigned = getAssignedDates(item);
          const weeklyDone =
            assigned.length <= 1 && siblings.length <= 1
              ? nextDone
              : siblings.length > 0 &&
                siblings.every((x) => (x.id === id ? nextDone : x.done));
          return { ...item, done: weeklyDone };
        });
      }
      reconcileTaskReward(id, nextDone);
    },
    [reconcileTaskReward, schedulePendingTaskDone, syncDailyChangeToWeeklyNotes, updateStore]
  );

  const handleUpdateDailyTaskById = useCallback(
    (id: string, rawText: string, scope: TaskSeriesScope = 'single') => {
      const pr = parseTask(rawText);
      if (pr.err) {
        toast(pr.err);
        return;
      }
      const target = storeRef.current.daily.find((x) => x.id === id);
      if (!target) return;
      const nowTs = Date.now();
      const nextArea = target.manualArea
        ? target.area
        : inferAreaForTask({
            title: pr.title,
            linkedMonthGoalId: target.mid,
            linkedGoalId: target.linkedGoalId,
            store: storeRef.current,
            yearlyExtras: yearlyExtrasRef.current,
            fallbackAreaId: target.area || storeRef.current.areas[0]?.id || 'work',
          });

      if (scope === 'single') {
        const nextDuration = pr.start
          ? pr.durationMinutes
          : pr.hasExplicitDuration
            ? pr.durationMinutes
            : target.durationMinutes;
        updateStore((s) => {
          const item = s.daily.find((x) => x.id === id);
          if (!item) return;
          item.t = pr.title;
          item.start = pr.start;
          item.end = pr.start ? pr.end : '';
          item.updatedAt = nowTs;
          if (!item.manualArea && nextArea) {
            item.area = nextArea;
          }
          if (pr.start) {
            item.startTime = pr.start;
            item.durationMinutes = pr.durationMinutes;
          } else {
            item.startTime = undefined;
            item.durationMinutes = nextDuration;
          }
        });
        if (target.syncId) {
          const baseId = getBaseWeeklySyncId(target.syncId);
          if (baseId) {
            syncDailyChangeToWeeklyNotes(baseId, (item) => ({
              ...item,
              text: pr.title,
              updatedAt: nowTs,
              areaId: item.manualArea ? item.areaId : nextArea,
              startTime: pr.start || undefined,
              endTime: pr.start ? pr.end : undefined,
              durationMinutes: nextDuration,
            }));
          }
        }
        if (target.linkedActionStepId) {
          syncLinkedActionStepFromTask(target.linkedActionStepId, { title: pr.title });
        }
        if (gValid() && pr.start) {
          if (target.googleEventId) {
            void gPatchEventDate({
              ...target,
              t: pr.title,
              start: pr.start,
              end: pr.end,
              startTime: pr.start,
              durationMinutes: pr.durationMinutes,
            })
              .then(() => setGStatusTick((x) => x + 1))
              .catch(() => {});
          } else {
            void syncDailyTask(target.id);
          }
        }
        toast('Đã cập nhật việc');
        return;
      }

      const matches = getSeriesMatches(storeRef.current.daily, target);
      const targets = scope === 'future' ? matches.future : matches.all;
      const targetIds = new Set(targets.map((x) => x.id));
      const pastTasks = scope === 'future' ? matches.all.filter((x) => !targetIds.has(x.id)) : [];
      const pastIds = new Set(pastTasks.map((x) => x.id));

      const editedSeriesId =
        scope === 'all' ? target.seriesId || makeSeriesId() : makeSeriesId();
      const pastSeriesId = pastTasks.length > 0 ? target.seriesId || makeSeriesId() : '';

      const snapshots = new Map<string, (typeof matches.all)[number]>(
        matches.all.map((x) => [x.id, structuredClone(x)])
      );
      const hasLinkedWeekly = targets.some((x) => Boolean(getBaseWeeklySyncId(x.syncId)));
      const weeklySnapshot = hasLinkedWeekly ? structuredClone(weeklyPlanningNotesRef.current) : null;

      updateStore((s) => {
        s.daily.forEach((item) => {
          if (targetIds.has(item.id)) {
            const nextDur = pr.start
              ? pr.durationMinutes
              : pr.hasExplicitDuration
                ? pr.durationMinutes
                : item.durationMinutes;
            item.t = pr.title;
            item.start = pr.start;
            item.end = pr.start ? pr.end : '';
            item.updatedAt = nowTs;
            item.seriesId = editedSeriesId;
            if (!item.manualArea && nextArea) {
              item.area = nextArea;
            }
            if (pr.start) {
              item.startTime = pr.start;
              item.durationMinutes = pr.durationMinutes;
            } else {
              item.startTime = undefined;
              item.durationMinutes = nextDur;
            }
          } else if (pastSeriesId && pastIds.has(item.id)) {
            item.seriesId = pastSeriesId;
          }
        });
      });

      if (hasLinkedWeekly) {
        const syncedBaseIds = new Set<string>();
        targets.forEach((task) => {
          const baseId = getBaseWeeklySyncId(task.syncId);
          if (!baseId || syncedBaseIds.has(baseId)) return;
          syncedBaseIds.add(baseId);
          syncDailyChangeToWeeklyNotes(baseId, (item) => ({
            ...item,
            text: pr.title,
            updatedAt: nowTs,
            areaId: item.manualArea ? item.areaId : nextArea,
            startTime: pr.start || undefined,
            endTime: pr.start ? pr.end : undefined,
            durationMinutes: pr.start
              ? pr.durationMinutes
              : pr.hasExplicitDuration
                ? pr.durationMinutes
                : item.durationMinutes,
          }));
        });
      }

      if (target.googleEventId && gValid() && pr.start) {
        void gPatchEventDate({
          ...target,
          t: pr.title,
          start: pr.start,
          end: pr.end,
          startTime: pr.start,
          durationMinutes: pr.durationMinutes,
        })
          .then(() => setGStatusTick((x) => x + 1))
          .catch(() => {});
      }

      const updatedCount = targets.length;
      toastWithUndo(`Đã cập nhật ${updatedCount} buổi`, () => {
        updateStore((s) => {
          for (let i = 0; i < s.daily.length; i++) {
            const snap = snapshots.get(s.daily[i].id);
            if (snap) s.daily[i] = snap;
          }
        });
        if (weeklySnapshot) {
          weeklyPlanningNotesRef.current = weeklySnapshot;
          saveWeeklyPlanningNotes(weeklySnapshot);
          setWeeklyPlanningNotes(weeklySnapshot);
        }
        toast(`Đã hoàn tác cập nhật ${updatedCount} buổi`);
      });
    },
    [syncDailyChangeToWeeklyNotes, syncDailyTask, toast, toastWithUndo, updateStore]
  );

  const handleUpdateDailyTaskAreaById = useCallback(
    (id: string, areaId: string, scope: TaskSeriesScope = 'single') => {
      const target = storeRef.current.daily.find((x) => x.id === id);
      if (!target) return;

      if (scope === 'single') {
        updateStore((s) => {
          const item = s.daily.find((x) => x.id === id);
          if (item) {
            item.area = areaId;
            item.manualArea = true;
          }
        });
        if (target.syncId) {
          const baseId = getBaseWeeklySyncId(target.syncId);
          if (baseId) {
            syncDailyChangeToWeeklyNotes(baseId, (item) => ({ ...item, areaId, manualArea: true }));
          }
        }
        return;
      }

      const matches = getSeriesMatches(storeRef.current.daily, target);
      const targets = scope === 'future' ? matches.future : matches.all;
      const targetIds = new Set(targets.map((x) => x.id));
      const pastTasks = scope === 'future' ? matches.all.filter((x) => !targetIds.has(x.id)) : [];
      const pastIds = new Set(pastTasks.map((x) => x.id));
      const editedSeriesId =
        scope === 'all' ? target.seriesId || makeSeriesId() : makeSeriesId();
      const pastSeriesId = pastTasks.length > 0 ? target.seriesId || makeSeriesId() : '';

      const snapshots = new Map<string, (typeof matches.all)[number]>(
        matches.all.map((x) => [x.id, structuredClone(x)])
      );
      const hasLinkedWeekly = targets.some((x) => Boolean(getBaseWeeklySyncId(x.syncId)));
      const weeklySnapshot = hasLinkedWeekly ? structuredClone(weeklyPlanningNotesRef.current) : null;

      updateStore((s) => {
        s.daily.forEach((item) => {
          if (targetIds.has(item.id)) {
            item.area = areaId;
            item.manualArea = true;
            item.seriesId = editedSeriesId;
            item.updatedAt = Date.now();
          } else if (pastSeriesId && pastIds.has(item.id)) {
            item.seriesId = pastSeriesId;
          }
        });
      });

      if (hasLinkedWeekly) {
        const syncedBaseIds = new Set<string>();
        targets.forEach((task) => {
          const baseId = getBaseWeeklySyncId(task.syncId);
          if (!baseId || syncedBaseIds.has(baseId)) return;
          syncedBaseIds.add(baseId);
          syncDailyChangeToWeeklyNotes(baseId, (item) => ({ ...item, areaId, manualArea: true }));
        });
      }

      const updatedCount = targets.length;
      toastWithUndo(`Đã cập nhật ${updatedCount} buổi`, () => {
        updateStore((s) => {
          for (let i = 0; i < s.daily.length; i++) {
            const snap = snapshots.get(s.daily[i].id);
            if (snap) s.daily[i] = snap;
          }
        });
        if (weeklySnapshot) {
          weeklyPlanningNotesRef.current = weeklySnapshot;
          saveWeeklyPlanningNotes(weeklySnapshot);
          setWeeklyPlanningNotes(weeklySnapshot);
        }
        toast(`Đã hoàn tác cập nhật ${updatedCount} buổi`);
      });
    },
    [syncDailyChangeToWeeklyNotes, toast, toastWithUndo, updateStore]
  );

  const handleScheduleDailyTaskById = useCallback(
    (
      taskId: string,
      startTime: string | null,
      durationMinutes = 45,
      scope: TaskSeriesScope = 'single'
    ) => {
      const target = storeRef.current.daily.find((x) => x.id === taskId);
      if (!target) return;

      const computeEnd = (st: string, durVal: number) => {
        const [hh, mm] = st.split(':').map((n) => parseInt(n, 10) || 0);
        const dur = Math.max(15, durVal || 45);
        const total = Math.min(23 * 60 + 59, hh * 60 + mm + dur);
        return { dur, endTime: `${P2(Math.floor(total / 60))}:${P2(total % 60)}` };
      };

      if (scope === 'single') {
        const baseSyncId = target.syncId ? getBaseWeeklySyncId(target.syncId) : '';
        if (!startTime) {
          const prevStart = target.start;
          const prevEnd = target.end;
          const prevStartTime = target.startTime;
          const prevDur = target.durationMinutes;
          updateStore((s) => {
            const item = s.daily.find((x) => x.id === taskId);
            if (!item) return;
            item.startTime = undefined;
            item.durationMinutes = undefined;
            item.start = '';
            item.end = '';
            item.updatedAt = Date.now();
          });
          if (baseSyncId) {
            syncDailyChangeToWeeklyNotes(baseSyncId, (item) => ({
              ...item,
              startTime: undefined,
              endTime: undefined,
              durationMinutes: undefined,
              updatedAt: Date.now(),
            }));
          }
          toastWithUndo('Đã gỡ khung giờ', () => {
            updateStore((s) => {
              const item = s.daily.find((x) => x.id === taskId);
              if (!item) return;
              item.start = prevStart;
              item.end = prevEnd;
              item.startTime = prevStartTime;
              item.durationMinutes = prevDur;
              item.updatedAt = Date.now();
            });
            if (baseSyncId) {
              syncDailyChangeToWeeklyNotes(baseSyncId, (item) => ({
                ...item,
                startTime: prevStartTime || prevStart || undefined,
                endTime: prevEnd || undefined,
                durationMinutes: prevDur,
                updatedAt: Date.now(),
              }));
            }
            toast('Đã hoàn tác gỡ khung giờ');
          });
          return;
        }
        const { dur, endTime } = computeEnd(startTime, durationMinutes || target.durationMinutes || 45);
        const nowTs = Date.now();
        updateStore((s) => {
          const item = s.daily.find((x) => x.id === taskId);
          if (!item) return;
          item.startTime = startTime;
          item.durationMinutes = dur;
          item.start = startTime;
          item.end = endTime;
          item.updatedAt = nowTs;
        });
        if (baseSyncId) {
          syncDailyChangeToWeeklyNotes(baseSyncId, (item) => ({
            ...item,
            startTime,
            endTime,
            durationMinutes: dur,
            updatedAt: nowTs,
          }));
        }
        if (target.googleEventId && gValid()) {
          void gPatchEventDate({
            ...target,
            start: startTime,
            end: endTime,
            startTime,
            durationMinutes: dur,
          })
            .then(() => setGStatusTick((x) => x + 1))
            .catch(() => {});
        } else if (gValid() && !target.googleEventId) {
          void syncDailyTask(taskId);
        }
        toast(`Đã xếp vào khung ${startTime} – ${endTime}`);
        return;
      }

      const matches = getSeriesMatches(storeRef.current.daily, target);
      const targets = scope === 'future' ? matches.future : matches.all;
      const targetIds = new Set(targets.map((x) => x.id));
      const pastTasks = scope === 'future' ? matches.all.filter((x) => !targetIds.has(x.id)) : [];
      const pastIds = new Set(pastTasks.map((x) => x.id));
      const editedSeriesId =
        scope === 'all' ? target.seriesId || makeSeriesId() : makeSeriesId();
      const pastSeriesId = pastTasks.length > 0 ? target.seriesId || makeSeriesId() : '';

      const snapshots = new Map<string, (typeof matches.all)[number]>(
        matches.all.map((x) => [x.id, structuredClone(x)])
      );
      const hasLinkedWeekly = targets.some((x) => Boolean(getBaseWeeklySyncId(x.syncId)));
      const weeklySnapshot = hasLinkedWeekly ? structuredClone(weeklyPlanningNotesRef.current) : null;
      const nowTs = Date.now();
      const computed = startTime
        ? computeEnd(startTime, durationMinutes || target.durationMinutes || 45)
        : null;

      updateStore((s) => {
        s.daily.forEach((item) => {
          if (targetIds.has(item.id)) {
            if (!startTime || !computed) {
              item.startTime = undefined;
              item.durationMinutes = undefined;
              item.start = '';
              item.end = '';
            } else {
              item.startTime = startTime;
              item.durationMinutes = computed.dur;
              item.start = startTime;
              item.end = computed.endTime;
            }
            item.seriesId = editedSeriesId;
            item.updatedAt = nowTs;
          } else if (pastSeriesId && pastIds.has(item.id)) {
            item.seriesId = pastSeriesId;
          }
        });
      });

      if (hasLinkedWeekly) {
        const syncedBaseIds = new Set<string>();
        targets.forEach((task) => {
          const baseId = getBaseWeeklySyncId(task.syncId);
          if (!baseId || syncedBaseIds.has(baseId)) return;
          syncedBaseIds.add(baseId);
          syncDailyChangeToWeeklyNotes(baseId, (item) => ({
            ...item,
            startTime: startTime || undefined,
            endTime: computed ? computed.endTime : undefined,
            durationMinutes: computed ? computed.dur : undefined,
            updatedAt: nowTs,
          }));
        });
      }

      const updatedCount = targets.length;
      toastWithUndo(`Đã cập nhật ${updatedCount} buổi`, () => {
        updateStore((s) => {
          for (let i = 0; i < s.daily.length; i++) {
            const snap = snapshots.get(s.daily[i].id);
            if (snap) s.daily[i] = snap;
          }
        });
        if (weeklySnapshot) {
          weeklyPlanningNotesRef.current = weeklySnapshot;
          saveWeeklyPlanningNotes(weeklySnapshot);
          setWeeklyPlanningNotes(weeklySnapshot);
        }
        toast(`Đã hoàn tác cập nhật ${updatedCount} buổi`);
      });
    },
    [syncDailyChangeToWeeklyNotes, syncDailyTask, toast, toastWithUndo, updateStore]
  );

  const handleReorderDailyTasks = useCallback(
    (date: string, orderedIds: string[]) => {
      const orderMap = new Map<string, number>();
      orderedIds.forEach((id, idx) => orderMap.set(id, idx));
      updateStore((s) => {
        let fallbackIdx = orderedIds.length;
        s.daily.forEach((d) => {
          if (d.date !== date) return;
          const mapped = orderMap.get(d.id);
          d.order = mapped !== undefined ? mapped : fallbackIdx++;
        });
      });
    },
    [updateStore]
  );

  const handleUpdateMonthGoalDue = useCallback(
    (id: string, due: string | undefined) => {
      const cleanDue = (due || '').trim();
      updateStore((s) => {
        const cur = s.months.find((x) => x.id === id);
        if (!cur) return;
        cur.due = cleanDue;
        if (/^\d{4}-\d{2}-\d{2}$/.test(cleanDue)) {
          cur.year = Number(cleanDue.slice(0, 4)) || getItemYear(cur);
          cur.m = Number(cleanDue.slice(5, 7)) || cur.m;
        }
      });
    },
    [updateStore]
  );

  const handleCarryOverWeeklyIncomplete = useCallback(
    (fromWeekStart: string) => {
      const fromKey = isoWeekKey(fromWeekStart);
      const nextWeekStart = addDays(fromWeekStart, 7);
      const toKey = isoWeekKey(nextWeekStart);
      const prevNotes = weeklyPlanningNotesRef.current;
      const fromNote = prevNotes[fromKey] ?? emptyWeeklyPlanningNote();
      const toNote = prevNotes[toKey] ?? emptyWeeklyPlanningNote();

      const buckets: MatrixQuadrant[] = ['A', 'B', 'C', 'D'];
      const movedItems: WeeklyPlanTask[] = [];
      const movedBaseSyncIds = new Set<string>();

      const isGoalChip = (t: WeeklyPlanTask) =>
        Boolean(t.linkedMonthGoalId) && getAssignedDates(t).length === 0;

      const partition = (list: WeeklyPlanTask[]) => {
        const kept: WeeklyPlanTask[] = [];
        list.forEach((item) => {
          if (!item.done && !isGoalChip(item)) {
            movedItems.push(item);
            if (item.syncId) movedBaseSyncIds.add(getBaseWeeklySyncId(item.syncId));
            movedBaseSyncIds.add(item.id);
          } else {
            kept.push(item);
          }
        });
        return kept;
      };

      const nextFromInbox = partition(fromNote.inbox);
      const nextFromMatrix = {
        A: partition(fromNote.matrix.A),
        B: partition(fromNote.matrix.B),
        C: partition(fromNote.matrix.C),
        D: partition(fromNote.matrix.D),
      };

      if (movedItems.length === 0) {
        toast('Không có việc dở nào để dời sang tuần sau');
        return;
      }

      const existingKeys = new Set<string>();
      const registerItem = (it: WeeklyPlanTask) => {
        existingKeys.add(it.id);
        if (it.syncId) existingKeys.add(getBaseWeeklySyncId(it.syncId));
      };
      toNote.inbox.forEach(registerItem);
      buckets.forEach((q) => toNote.matrix[q].forEach(registerItem));

      const appended: WeeklyPlanTask[] = [];
      movedItems.forEach((item) => {
        const baseKey = item.syncId ? getBaseWeeklySyncId(item.syncId) : item.id;
        if (existingKeys.has(item.id) || existingKeys.has(baseKey)) return;
        existingKeys.add(item.id);
        existingKeys.add(baseKey);
        appended.push({
          ...item,
          assignedDates: undefined,
          pushedDate: undefined,
          done: false,
        });
      });

      const nextNotes: WeeklyPlanningNotesStore = {
        ...prevNotes,
        [fromKey]: {
          ...fromNote,
          inbox: nextFromInbox,
          matrix: nextFromMatrix,
        },
        [toKey]: {
          ...toNote,
          inbox: [...toNote.inbox, ...appended],
        },
      };
      weeklyPlanningNotesRef.current = nextNotes;
      saveWeeklyPlanningNotes(nextNotes);
      setWeeklyPlanningNotes(nextNotes);

      const prevDailySnapshot = structuredClone(storeRef.current.daily);
      const weekEnd = addDays(fromWeekStart, 6);
      const staleEventIds: string[] = [];
      updateStore((s) => {
        s.daily.forEach((d) => {
          if (d.done || d.date < fromWeekStart || d.date > weekEnd) return;
          const base = getBaseWeeklySyncId(d.syncId);
          if (base && movedBaseSyncIds.has(base)) {
            if (d.googleEventId) staleEventIds.push(d.googleEventId);
            d.start = undefined;
            d.end = undefined;
            d.startTime = undefined;
            d.googleEventId = undefined;
          }
        });
      });
      if (gValid() && staleEventIds.length > 0) {
        staleEventIds.forEach((gid) => {
          void gDeleteEvent(gid).catch(() => {});
        });
      }

      const prevNotesSnapshot = prevNotes;
      const movedCount = appended.length || movedItems.length;
      toastWithUndo(
        `Đã dời ${movedCount} việc dở sang kho tuần sau`,
        () => {
          weeklyPlanningNotesRef.current = prevNotesSnapshot;
          saveWeeklyPlanningNotes(prevNotesSnapshot);
          setWeeklyPlanningNotes(prevNotesSnapshot);
          updateStore((s) => {
            s.daily = prevDailySnapshot;
          });
          toast('Đã hoàn tác dời việc dở');
        }
      );
    },
    [toast, toastWithUndo, updateStore]
  );

  const handleMoveOverdueToToday = useCallback(
    (fromDate?: string) => {
      const today = T0();
      const targets = storeRef.current.daily
        .filter((d) => !d.done && (fromDate ? d.date === fromDate : d.date < today))
        .map((d) => ({ ...d }));
      if (!targets.length) {
        toast(fromDate ? 'Không có việc chưa xong trong ngày này' : 'Không có việc tồn đọng cần dời');
        return;
      }
      const prevWeeklySnapshots: Array<{
        baseId: string;
        origDates: string[];
        origPushedDate?: string;
        origStartTime?: string;
        origEndTime?: string;
      }> = [];
      const seenBase = new Set<string>();
      targets.forEach((t) => {
        const baseId = getBaseWeeklySyncId(t.syncId);
        if (!baseId || seenBase.has(baseId)) return;
        seenBase.add(baseId);
        for (const n of Object.values(weeklyPlanningNotesRef.current)) {
          const all = [...n.inbox, ...n.matrix.A, ...n.matrix.B, ...n.matrix.C, ...n.matrix.D];
          const found = all.find(
            (x) => x.id === baseId || matchesWeeklySyncId(x.syncId, baseId)
          );
          if (found) {
            prevWeeklySnapshots.push({
              baseId,
              origDates: getAssignedDates(found),
              origPushedDate: found.pushedDate,
              origStartTime: found.startTime,
              origEndTime: found.endTime,
            });
            break;
          }
        }
      });

      const movedIds = new Set(targets.map((d) => d.id));
      updateStore((s) => {
        s.daily.forEach((d) => {
          if (movedIds.has(d.id)) {
            d.date = today;
            d.start = undefined;
            d.startTime = undefined;
            d.end = '';
            const baseId = getBaseWeeklySyncId(d.syncId);
            if (baseId) d.syncId = buildDailySyncKey(baseId, today);
          }
        });
        const others = s.daily.filter((d) => d.date !== today);
        const todayList = s.daily.filter((d) => d.date === today);
        todayList.sort((a, b) => (b.mit ? 1 : 0) - (a.mit ? 1 : 0));
        s.daily = [...others, ...todayList];
      });
      targets.forEach((t) => {
        const baseId = getBaseWeeklySyncId(t.syncId);
        if (baseId) {
          syncDailyChangeToWeeklyNotes(baseId, (item) => {
            const nextDates = Array.from(
              new Set(getAssignedDates(item).filter((x) => x !== t.date).concat(today))
            ).sort();
            return {
              ...item,
              assignedDates: nextDates.length > 0 ? nextDates : undefined,
              pushedDate: nextDates[0],
              startTime: undefined,
              endTime: undefined,
            };
          });
        }
      });
      if (gValid()) {
        targets.forEach((t) => {
          if (t.googleEventId) {
            void gPatchEventDate({ ...t, date: today })
              .then(() => setGStatusTick((x) => x + 1))
              .catch(() => {});
          }
        });
      }
      toastWithUndo(`Đã kéo ${targets.length} việc quá hạn về hôm nay`, () => {
        const snapById = new Map(targets.map((t) => [t.id, t]));
        updateStore((s) => {
          s.daily.forEach((d) => {
            const orig = snapById.get(d.id);
            if (!orig) return;
            d.date = orig.date;
            d.start = orig.start;
            d.startTime = orig.startTime;
            d.end = orig.end;
            d.syncId = orig.syncId;
          });
        });
        prevWeeklySnapshots.forEach((snap) => {
          syncDailyChangeToWeeklyNotes(snap.baseId, (item) => ({
            ...item,
            assignedDates: snap.origDates.length > 0 ? snap.origDates : undefined,
            pushedDate: snap.origPushedDate,
            startTime: snap.origStartTime,
            endTime: snap.origEndTime,
          }));
        });
        if (gValid()) {
          targets.forEach((t) => {
            if (t.googleEventId) {
              void gPatchEventDate(t)
                .then(() => setGStatusTick((x) => x + 1))
                .catch(() => {});
            }
          });
        }
        toast('Đã hoàn tác kéo việc quá hạn');
      });
    },
    [syncDailyChangeToWeeklyNotes, toast, toastWithUndo, updateStore]
  );

  const handleUpdateTaskTime = useCallback(
    (taskId: string, start: string, end: string) => {
      updateStore((s) => {
        const item = s.daily.find((x) => x.id === taskId);
        if (!item) return;
        item.start = start;
        item.end = start ? end : '';
      });
    },
    [updateStore]
  );

  const handleQuickAddTask = useCallback(
    (payload: QuickAddTaskPayload) => {
      const clean = payload.title.trim();
      if (!clean) return;
      const isFlex = payload.scheduleMode === 'flexible';
      const target = Math.max(1, Math.min(7, Math.floor(payload.weeklyTarget || 3)));
      const resolvedAreaId = payload.manualArea
        ? payload.areaId
        : inferAreaForTask({
            title: clean,
            store: storeRef.current,
            yearlyExtras: yearlyExtrasRef.current,
            fallbackAreaId: payload.areaId,
          });

      if (payload.destination === 'monthly') {
        const y = payload.targetYear ?? activeYearRef.current;
        const m = payload.targetMonth ?? wm;
        updateStore((s) => {
          s.months.push({
            id: uid(),
            m,
            t: clean,
            area: resolvedAreaId,
            yid: '',
            due: '',
            done: false,
            year: y,
          });
        });
        toast(`Đã thêm mục tiêu vào Tháng ${m}/${y}`);
        return;
      }

      if (payload.destination === 'daily') {
        const pr = parseTask(clean);
        if (pr.err) {
          toast(pr.err);
          return;
        }
        const targetDate = payload.targetDate || T0();
        const hasExplicitSchedule =
          pr.hasExplicitRange || pr.hasExplicitDuration || Boolean(pr.start);
        const familiar = !hasExplicitSchedule
          ? lookupFamiliarTaskSchedule({
              title: pr.title,
              targetDate,
              daily: storeRef.current.daily,
              weeklyNotes: weeklyPlanningNotesRef.current,
            })
          : {};
        const startTime = pr.start || '';
        const durationMinutes = pr.start
          ? pr.durationMinutes
          : familiar.durationMinutes ?? pr.durationMinutes;
        const endTime = pr.start
          ? pr.end
          : startTime
            ? computeEndHMFromDuration(startTime, durationMinutes)
            : '';
        const nid = uid();
        const syncId = isFlex ? `wqt_${uid()}` : undefined;
        const hasDur =
          hasExplicitSchedule || Boolean(familiar.durationMinutes) || Boolean(startTime);
        const nowTs = Date.now();
        updateStore((s) => {
          s.daily.push({
            id: nid,
            t: pr.title,
            area: resolvedAreaId,
            wid: '',
            mid: '',
            done: false,
            mit: false,
            date: targetDate,
            start: startTime || undefined,
            end: startTime ? endTime : '',
            ...(startTime ? { startTime } : {}),
            durationMinutes,
            updatedAt: nowTs,
            googleEventId: '',
            ...(syncId ? { syncId } : {}),
            ...(isFlex ? { scheduleMode: 'flexible', weeklyTarget: target } : {}),
          });
        });
        if (isFlex && syncId) {
          const weekKey = isoWeekKey(mon(targetDate));
          handleUpdateWeeklyPlanningNote(weekKey, (prev) => ({
            ...prev,
            inbox: [
              ...(prev.inbox || []),
              {
                id: uid(),
                text: pr.title,
                done: false,
                syncId,
                areaId: resolvedAreaId,
                updatedAt: nowTs,
                scheduleMode: 'flexible',
                weeklyTarget: target,
                assignedDates: [targetDate],
                pushedDate: targetDate,
                ...(startTime ? { startTime, endTime } : {}),
                ...(hasDur ? { durationMinutes } : {}),
              },
            ],
          }));
        }
        if (startTime && gValid()) {
          void syncDailyTask(nid);
        }
        const dateLabel = targetDate === T0() ? 'Hôm nay' : `${targetDate.slice(8, 10)}/${targetDate.slice(5, 7)}`;
        toast(
          isFlex
            ? `Đã thêm vào ${dateLabel} (${target} lần/tuần)`
            : `Đã thêm việc vào ${dateLabel}`
        );
      } else {
        const pr = parseTask(clean);
        if (pr.err) {
          toast(pr.err);
          return;
        }
        const finalTitle = pr.title || clean;
        const hasExplicitSchedule =
          pr.hasExplicitRange || pr.hasExplicitDuration || Boolean(pr.start);
        const familiar = !hasExplicitSchedule
          ? lookupFamiliarTaskSchedule({
              title: finalTitle,
              targetDate: '',
              daily: storeRef.current.daily,
              weeklyNotes: weeklyPlanningNotesRef.current,
            })
          : {};
        const resolvedDur = hasExplicitSchedule ? pr.durationMinutes : familiar.durationMinutes;
        const y = payload.targetYear ?? activeYearRef.current;
        const m = payload.targetMonth ?? wm;
        const w = payload.targetWeek ?? currentWeeklyWeekRef.current ?? weekOf(m, y);
        const weekKey = isoWeekKey(wStart(m, w, y));
        const newItem: WeeklyPlanTask = {
          id: uid(),
          text: finalTitle,
          done: false,
          areaId: resolvedAreaId,
          updatedAt: Date.now(),
          scheduleMode: isFlex ? 'flexible' : 'fixed',
          ...(isFlex ? { weeklyTarget: target } : {}),
          ...(pr.start ? { startTime: pr.start, endTime: pr.end } : {}),
          ...(resolvedDur ? { durationMinutes: resolvedDur } : {}),
        };
        handleUpdateWeeklyPlanningNote(weekKey, (prev) => ({
          ...prev,
          inbox: [...(prev.inbox || []), newItem],
        }));
        toast(
          isFlex
            ? `Đã thêm vào Tuần ${w} · T${m} (${target} lần/tuần)`
            : `Đã thêm việc vào Tuần ${w} · T${m}`
        );
      }
    },
    [handleUpdateWeeklyPlanningNote, syncDailyTask, toast, updateStore, wm]
  );

  const yearGoalSummary = useMemo(() => {
    const goals = store.years.filter((y) => getItemYear(y) === activeYear);
    const yrExtra = yearlyExtras[String(activeYear)] ?? emptyYearlyExtra();
    const done = goals.filter((y) => {
      const meta = yrExtra.byGoalId?.[y.id] ?? emptyYearGoalMeta();
      if (meta.status === 'done') return true;
      return calcYearGoalProgress(store, y, meta, activeYear, weeklyPlanningNotes).pct >= 100;
    }).length;
    return { done, total: goals.length };
  }, [activeYear, store, weeklyPlanningNotes, yearlyExtras]);

  const yearlyMoodThread = useMemo(() => {
    return Array.from({ length: 12 }, (_, idx) => {
      const mNum = idx + 1;
      const dim = daysInMonth(activeYear, idx);
      const counts = new Map<string, number>();
      let topColor: string | null = null;
      let topCount = 0;
      for (let day = 1; day <= dim; day++) {
        const ds = `${activeYear}-${P2(mNum)}-${P2(day)}`;
        const resolved = getEffectiveMoodForDate(ds, moodStore, store.habits);
        if (!resolved) continue;
        const color = (resolved.selectedItems?.[0]?.color || resolved.color || '').trim();
        if (!color) continue;
        const nextCount = (counts.get(color) || 0) + 1;
        counts.set(color, nextCount);
        if (nextCount > topCount) {
          topCount = nextCount;
          topColor = color;
        }
      }
      return { month: mNum, color: topColor };
    });
  }, [activeYear, moodStore, store.habits]);

  // Backup indicator (reads both localStorage lastBackupAt ISO and store.lastBackup ms)
  const lastBackupMs = useMemo(() => {
    const isoTs = lastBackupAt ? Date.parse(lastBackupAt) : NaN;
    const storeTs = typeof store.lastBackup === 'number' ? store.lastBackup : NaN;
    if (Number.isFinite(isoTs) && Number.isFinite(storeTs)) return Math.max(isoTs, storeTs);
    if (Number.isFinite(isoTs)) return isoTs;
    if (Number.isFinite(storeTs)) return storeTs;
    return null;
  }, [lastBackupAt, store.lastBackup]);
  const backupOld = !lastBackupMs || Date.now() - lastBackupMs > 14 * 864e5;
  const backupDate = lastBackupMs ? new Date(lastBackupMs) : null;
  const backupLabel = backupDate
    ? `Backup gần nhất: ${P2(backupDate.getDate())}/${P2(backupDate.getMonth() + 1)}`
    : 'Chưa backup';

  return (
    <div className="min-h-screen">
      <div
        aria-hidden="true"
        className="dark:hidden"
        style={{
          position: 'fixed',
          inset: 0,
          pointerEvents: 'none',
          zIndex: 0,
          background:
            'linear-gradient(128deg, rgba(255, 251, 242, 0.58) 0%, rgba(255, 251, 242, 0.18) 24%, rgba(255, 251, 242, 0) 48%), repeating-linear-gradient(128deg, transparent 0 54px, rgba(168, 158, 142, 0.028) 54px 66px)',
        }}
      />
      <div
        aria-hidden="true"
        style={{
          position: 'fixed',
          inset: 0,
          pointerEvents: 'none',
          zIndex: 0,
          opacity: 0.025,
          backgroundImage: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='180' height='180'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='2' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E")`,
        }}
      />
      {/* Sidebar */}
      <aside
        id="side"
        className={`sticky top-0 md:fixed md:inset-y-0 md:left-0 z-20 flex md:flex-col items-center md:items-stretch gap-2 px-3 py-2 md:p-4 bg-white/80 dark:bg-zinc-950/80 backdrop-blur-xl border-b md:border-b-0 md:border-r border-zinc-200 dark:border-zinc-800 transition-all duration-150 ${
          isSidebarCollapsed ? 'md:w-14 md:px-2' : 'md:w-56'
        }`}
      >
        {ribbonBookmark !== null && (() => {
          const ddmm = `${ribbonBookmark.dateKey.slice(8, 10)}/${ribbonBookmark.dateKey.slice(5, 7)}`;
          const tipTitle = `${ribbonBookmark.label} · ${ddmm}`;
          return (
            <button
              type="button"
              onClick={handleJumpToRibbonBookmark}
              title={tipTitle}
              aria-label={`Mở dấu trang: ${tipTitle}`}
              style={{
                position: 'absolute',
                top: 0,
                right: isSidebarCollapsed ? '8px' : '14px',
                width: '8px',
                height: '14px',
                background: '#6488B4',
                clipPath: 'polygon(0 0, 100% 0, 100% 100%, 50% 72%, 0 100%)',
                borderRadius: '0 0 1px 1px',
                cursor: 'pointer',
                border: 'none',
                padding: 0,
              }}
              className="z-30 transition-transform hover:translate-y-[1px]"
            />
          );
        })()}
        <div className="hidden md:flex items-center justify-between mb-3">
          {!isSidebarCollapsed && (
            <span className="text-base font-semibold px-2 text-[#6488B4] dark:text-[#7CA0CC] font-serif italic whitespace-nowrap">
              Life OS · {activeYear}
            </span>
          )}
          <div className="relative group/sbtog mx-auto md:mx-0">
            <button
              type="button"
              className="btn !px-2 !py-0.5"
              onClick={toggleSidebar}
              aria-label={isSidebarCollapsed ? 'Mở rộng menu' : 'Thu gọn menu'}
            >
              {isSidebarCollapsed ? '»' : '«'}
            </button>
            <span
              role="tooltip"
              className={`pointer-events-none select-none absolute z-40 whitespace-nowrap rounded-lg px-2.5 py-1 text-[11.5px] font-medium bg-zinc-900/92 text-white dark:bg-zinc-100 dark:text-zinc-900 shadow-md opacity-0 invisible group-hover/sbtog:opacity-100 group-hover/sbtog:visible group-focus-within/sbtog:opacity-100 group-focus-within/sbtog:visible transition-opacity duration-150 delay-300 ${
                isSidebarCollapsed
                  ? 'left-full ml-3 -top-1.5'
                  : 'right-0 top-full mt-1.5'
              }`}
            >
              {isSidebarCollapsed ? 'Mở rộng menu' : 'Thu gọn menu'}
            </span>
          </div>
        </div>

        <nav className="flex md:flex-col gap-1 overflow-x-auto no-scrollbar flex-1 min-w-0 md:flex-none">
          {TABS.map((t, i) => {
            const active = tab === i;
            return (
              <button
                key={t.id}
                onClick={() => switchTab(i)}
                className={`flex items-center gap-2.5 whitespace-nowrap shrink-0 md:w-full md:text-left px-3 py-2 rounded-xl text-[13px] transition cursor-pointer ${
                  isSidebarCollapsed ? 'md:justify-center md:px-0' : ''
                } ${
                  active
                    ? 'bg-[#E6EEF7] text-[#425E82] shadow-xs dark:bg-[#7CA0CC]/15 dark:text-[#9EC0E2] font-semibold'
                    : 'text-[#526071] hover:bg-[#EEF2F6] dark:hover:bg-[#2A323D] hover:text-[#1F2937] dark:hover:text-[#F3F4F6]'
                }`}
              >
                {t.icon}
                <span className={`whitespace-nowrap ${isSidebarCollapsed ? 'md:hidden' : ''}`}>
                  {t.id === 'goals' ? `${activeYear}'s Goals` : t.label}
                </span>
              </button>
            );
          })}
        </nav>

        <div className="hidden md:block flex-1" />

        <div className="flex md:flex-col items-center md:items-stretch gap-2 shrink-0 whitespace-nowrap">
          <button
            className={`relative font-mono tabular-nums whitespace-nowrap shrink-0 cursor-pointer transition-transform hover:scale-[1.02] ${
              isSidebarCollapsed
                ? 'btn md:!text-[10px] md:!px-0 text-center md:w-full overflow-hidden'
                : 'hidden md:flex pomo-clock-dial'
            } ${pomoRunning ? 'text-orange-500' : ''}`}
            onClick={() => {
              if (pomoRunning) {
                setPomoRunning(false);
                setPomoSec(1500);
              } else {
                setNextFocusSuggestion(null);
                setPomoRunning(true);
              }
            }}
            title={
              effectiveFocusTask
                ? `Pomodoro · ${activeFocusTask ? 'Đang ghim' : 'Đang đến giờ'}: ${effectiveFocusTask.title}`
                : 'Pomodoro'
            }
          >
            {!isSidebarCollapsed && (() => {
              const r = 50;
              const circ = 2 * Math.PI * r;
              const ratio = Math.max(0, Math.min(1, pomoSec / 1500));
              const dashOffset = circ * (1 - ratio);
              return (
                <svg
                  aria-hidden="true"
                  width="108"
                  height="108"
                  viewBox="0 0 108 108"
                  style={{
                    position: 'absolute',
                    inset: -2,
                    transform: 'rotate(-90deg)',
                    pointerEvents: 'none',
                  }}
                >
                  <circle
                    cx="54"
                    cy="54"
                    r={r}
                    stroke="#6488B4"
                    strokeWidth="3"
                    fill="none"
                    strokeLinecap="round"
                    strokeDasharray={circ}
                    strokeDashoffset={dashOffset}
                    style={{ transition: 'stroke-dashoffset 0.35s linear' }}
                  />
                </svg>
              );
            })()}
            {(() => {
              const mm = P2(Math.floor(pomoSec / 60));
              const ss = P2(pomoSec % 60);
              return (
                <span
                  style={{
                    fontVariantNumeric: 'tabular-nums',
                    letterSpacing: pomoRunning ? '0.03em' : undefined,
                    transition: 'letter-spacing 0.25s ease',
                    fontSize: isSidebarCollapsed ? undefined : '16px',
                    fontWeight: isSidebarCollapsed ? undefined : 600,
                    position: 'relative',
                    zIndex: 1,
                  }}
                >
                  <span
                    style={{ color: pomoRunning ? '#F97316' : '#1F2937' }}
                    className={pomoRunning ? '' : 'dark:!text-[#F3F4F6]'}
                  >
                    {mm}
                  </span>
                  <span
                    style={{
                      color: pomoRunning ? '#FB923C' : '#6B7280',
                      opacity: pomoRunning ? undefined : 0.85,
                    }}
                    className={pomoRunning ? 'pomo-colon-running' : 'dark:!text-[#9CA3AF]'}
                  >
                    :
                  </span>
                  <span
                    style={{
                      color: pomoRunning ? '#FB923C' : '#6B7280',
                      opacity: 0.85,
                    }}
                    className={pomoRunning ? '' : 'dark:!text-[#9CA3AF]'}
                  >
                    {ss}
                  </span>
                </span>
              );
            })()}
            {pomoRunning && (
              <span
                aria-hidden="true"
                style={{
                  position: 'absolute',
                  inset: '-4px',
                  border: '1px solid #6488B4',
                  borderRadius: '999px',
                  pointerEvents: 'none',
                }}
                className="pomo-breath-ring"
              />
            )}
            {effectiveFocusTask && isSidebarCollapsed && (
              <span className="hidden md:block absolute top-1 right-1 w-1.5 h-1.5 rounded-full bg-[#6488B4]" />
            )}
          </button>
          {!isSidebarCollapsed && (
            <button
              className={`md:hidden btn relative font-mono tabular-nums whitespace-nowrap shrink-0 overflow-hidden ${
                pomoRunning ? 'text-orange-500' : ''
              }`}
              onClick={() => {
                if (pomoRunning) {
                  setPomoRunning(false);
                  setPomoSec(1500);
                } else {
                  setNextFocusSuggestion(null);
                  setPomoRunning(true);
                }
              }}
              title="Pomodoro"
            >
              {P2(Math.floor(pomoSec / 60))}:{P2(pomoSec % 60)}
            </button>
          )}

          {nextFocusSuggestion && !pomoRunning && !isSidebarCollapsed && (
            <div className="hidden md:flex flex-col gap-1.5 px-2.5 py-2 rounded-[10px] bg-[#FFFFFF] dark:bg-[#21262E] border border-[#6488B4]/50 text-[12px] whitespace-normal shadow-xs">
              <div className="flex items-start justify-between gap-1.5">
                <div className="min-w-0 flex-1">
                  <div className="text-[11.5px] font-medium text-[#526071] dark:text-[#A0AEC0]">
                    Tiếp theo
                  </div>
                  <div
                    className="font-medium text-[#1F2937] dark:text-[#E5E7EB] leading-snug break-words line-clamp-2"
                    title={nextFocusSuggestion.title}
                  >
                    {nextFocusSuggestion.title}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setNextFocusSuggestion(null)}
                  aria-label="Đóng gợi ý"
                  className="text-[#526071] dark:text-[#A0AEC0] hover:text-rose-500 p-0.5 -mr-1 -mt-0.5 shrink-0 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <button
                type="button"
                onClick={() => {
                  handlePinFocusTask(nextFocusSuggestion);
                  setNextFocusSuggestion(null);
                  setPomoSec(1500);
                  setPomoRunning(true);
                }}
                className="w-full py-1.5 rounded-[7px] bg-[#6488B4] hover:bg-[#52749E] text-white text-[11.5px] font-semibold cursor-pointer transition-colors"
              >
                Bắt đầu
              </button>
            </div>
          )}

          {effectiveFocusTask && !isSidebarCollapsed && (() => {
            let liveCount = 0;
            if (effectiveFocusTask.sourceType === 'daily') {
              liveCount = store.daily.find((d) => d.id === effectiveFocusTask.id)?.pomodoroCount || 0;
            } else if (effectiveFocusTask.sourceType === 'weekly') {
              for (const n of Object.values(weeklyPlanningNotes)) {
                const hit =
                  n.inbox.find((t) => t.id === effectiveFocusTask.id) ||
                  n.matrix.A.find((t) => t.id === effectiveFocusTask.id) ||
                  n.matrix.B.find((t) => t.id === effectiveFocusTask.id) ||
                  n.matrix.C.find((t) => t.id === effectiveFocusTask.id) ||
                  n.matrix.D.find((t) => t.id === effectiveFocusTask.id);
                if (hit) {
                  liveCount = hit.pomodoroCount || 0;
                  break;
                }
              }
            } else if (effectiveFocusTask.sourceType === 'goal_step') {
              const yr = effectiveFocusTask.yearKey ? yearlyExtras[effectiveFocusTask.yearKey] : yearlyExtras[String(activeYear)];
              const meta = effectiveFocusTask.parentId ? yr?.byGoalId?.[effectiveFocusTask.parentId] : undefined;
              liveCount = meta?.milestones?.find((ms) => ms.id === effectiveFocusTask.id)?.pomodoroCount || 0;
            } else if (effectiveFocusTask.sourceType === 'monthly_step') {
              const m = effectiveFocusTask.parentId
                ? store.months.find((x) => x.id === effectiveFocusTask.parentId)
                : store.months.find((x) => x.subtasks?.some((st) => st.id === effectiveFocusTask.id));
              liveCount = m?.subtasks?.find((st) => st.id === effectiveFocusTask.id)?.pomodoroCount || 0;
            } else if (effectiveFocusTask.sourceType === 'monthly_goal') {
              liveCount = store.months.find((x) => x.id === effectiveFocusTask.id)?.pomodoroCount || 0;
            } else if (effectiveFocusTask.sourceType === 'monthly_focus' && effectiveFocusTask.monthKey) {
              liveCount =
                monthlyExtras[effectiveFocusTask.monthKey]?.focusGoals?.find(
                  (fg) => fg.id === effectiveFocusTask.id
                )?.pomodoroCount || 0;
            }
            return (
              <div className="hidden md:flex items-start gap-1.5 px-2.5 py-2 rounded-[10px] bg-[#EEF2F6] dark:bg-[#2A323D] border border-[#E2E5EA] dark:border-[#333B47] text-[12px] whitespace-normal">
                <Clock className="w-4 h-4 text-[#6488B4] dark:text-[#7CA0CC] shrink-0 mt-0.5" />
                <div className="flex-1 min-w-0">
                  <div
                    style={{
                      fontSize: '12px',
                      color: '#475569',
                    }}
                    className="block w-full text-left font-medium dark:!text-[#E5E7EB] leading-snug break-words line-clamp-2"
                    title={effectiveFocusTask.title}
                  >
                    {effectiveFocusTask.title}
                  </div>
                  {liveCount > 0 && (
                    <div className="text-[11.5px] text-[#526071] dark:text-[#A0AEC0] tabular-nums mt-0.5">
                      {liveCount} phiên
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  onClick={handleUnpinFocusTask}
                  title={activeFocusTask ? 'Bỏ ghim việc' : 'Ẩn gợi ý việc đang đến giờ'}
                  aria-label="Bỏ ghim việc"
                  className="text-[#526071] dark:text-[#A0AEC0] hover:text-rose-500 p-0.5 -mr-1 -mt-0.5 shrink-0 cursor-pointer transition-colors"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            );
          })()}

          <button
            className={`btn md:w-full whitespace-nowrap shrink-0 ${isSidebarCollapsed ? 'md:text-center md:!px-0' : 'md:text-left'}`}
            onClick={toggleTheme}
            title="Sáng / Tối"
          >
            🌓{!isSidebarCollapsed && <span className="hidden md:inline"> Sáng / Tối</span>}
          </button>

          <button
            className={`btn relative md:w-full whitespace-nowrap shrink-0 ${
              isSidebarCollapsed ? 'md:text-center md:!px-0' : 'md:text-left'
            }`}
            onClick={() => setModal({ type: 'settings' })}
            title="Cài đặt / Backup"
          >
            ⚙️{!isSidebarCollapsed && <span className="hidden md:inline"> Cài đặt / Backup</span>}
            {backupOld && (
              <span className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-amber-400" />
            )}
          </button>

          {!isSidebarCollapsed && (
            <div
              className={`hidden md:block text-[11.5px] px-1 ${
                backupOld ? 'text-amber-600' : 'text-zinc-500'
              }`}
            >
              {backupLabel}
            </div>
          )}
        </div>
      </aside>

      {/* Main Content */}
      <div
        aria-hidden="true"
        style={{
          width: '7px',
          background:
            'repeating-linear-gradient(to right, #E7E0D3 0 1px, transparent 1px 3px)',
        }}
        className="hidden md:block fixed top-0 bottom-0 right-0 z-10 pointer-events-none opacity-75 dark:opacity-25"
      />
      <main
        className={`relative z-[1] min-w-0 transition-all duration-150 ${
          isSidebarCollapsed ? 'md:ml-14' : 'md:ml-56'
        }`}
        style={{ scrollbarGutter: 'stable', position: 'relative', zIndex: 1 }}
      >
        <div className="notebook-sheet-frame">
          {tab === 0 && <div aria-hidden="true" className="goals-silk-ribbon" />}
          <div className="notebook-chapter-tabs" role="tablist" aria-label="Chương sổ tay">
            {(() => {
              const todayKey = T0();
              const todayDailyTasks = store.daily.filter((d) => d.date === todayKey);
              const hasTodayTasks = todayDailyTasks.length > 0;
              const allTodayTasksDone =
                hasTodayTasks && todayDailyTasks.every((d) => Boolean(d.done));
              return [
                { idx: 0, label: 'Goals', bg: '#D5E2F0' },
                { idx: 1, label: 'Monthly', bg: '#EEDCE2' },
                { idx: 2, label: 'Weekly', bg: '#F3E6D0' },
                { idx: 3, label: 'Daily', bg: '#DAE7DD' },
                { idx: 4, label: 'Habit', bg: '#E2DDF0' },
              ].map((ch) => {
                const isActive = tab === ch.idx;
                const showDailyDot = ch.idx === 3 && hasTodayTasks;
                return (
                  <button
                    key={ch.idx}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => switchTab(ch.idx)}
                    style={{ backgroundColor: ch.bg, gap: showDailyDot ? '5px' : undefined }}
                    className={`notebook-chapter-tab ${isActive ? 'notebook-chapter-tab--active' : ''}`}
                  >
                    {showDailyDot && (
                      <span
                        aria-hidden="true"
                        title={
                          allTodayTasksDone
                            ? 'Đã xong toàn bộ việc hôm nay'
                            : 'Còn việc chưa xong hôm nay'
                        }
                        style={{
                          width: '6px',
                          height: '6px',
                          borderRadius: '9999px',
                          backgroundColor: allTodayTasksDone ? '#7B9E87' : '#6488B4',
                          flexShrink: 0,
                        }}
                      />
                    )}
                    <span>{ch.label}</span>
                  </button>
                );
              });
            })()}
          </div>
        <div
          className={`notebook-open-sheet ${tab === 3 ? 'daily-paper-mood-wash' : ''}`}
          style={
            tab === 3
              ? ({
                  '--selected-mood-color':
                    getEffectiveMoodForDate(currentDailyDate, moodStore, store.habits)?.color ||
                    undefined,
                } as React.CSSProperties)
              : undefined
          }
        >
        <div
          ref={pageTransitionRef}
          className="notebook-page-transition"
        >
        {tab === 0 && (
          <GoalsView
            store={store}
            activeYear={activeYear}
            onChangeActiveYear={setActiveYear}
            onEditVision={(index) => setModal({ type: 'vision', index })}
            onOpenAreaMgr={() => setModal({ type: 'areas' })}
            onAddYearGoal={(areaId, title, deadline) => {
              const newGoalId = uid();
              updateStore((s) => {
                s.years.push({ id: newGoalId, t: title, area: areaId, year: activeYear });
              });
              if (deadline) {
                handleUpdateYearGoalMeta(newGoalId, (prev) => ({
                  ...prev,
                  deadline,
                  lastTouchedAt: T0(),
                }));
              }
            }}
            onRenameYearGoal={(id, title) =>
              updateStore((s) => {
                const y = s.years.find((x) => x.id === id);
                if (y) y.t = title;
              })
            }
            onChangeYearGoalArea={(id, areaId) =>
              updateStore((s) => {
                const y = s.years.find((x) => x.id === id);
                if (y) y.area = areaId;
              })
            }
            onDeleteYearGoal={(id) => {
              if (!window.confirm('Xóa mục tiêu năm? Các mục tiêu tháng sẽ được bỏ liên kết.')) return;
              const goalObj = storeRef.current.years.find((y) => y.id === id);
              const goalYrKey = String(goalObj ? getItemYear(goalObj) : activeYear);
              updateStore((s) => {
                s.years = s.years.filter((y) => y.id !== id);
                s.months.forEach((m) => {
                  if (m.yid === id) m.yid = '';
                });
              });
              const curYr = yearlyExtrasRef.current[goalYrKey];
              const delMeta = curYr?.byGoalId?.[id];
              const delSubIds = new Set(
                (delMeta?.milestones || []).map((ms) => ms.id)
              );
              if (curYr?.byGoalId) {
                const nextByGoalId: Record<string, YearGoalMeta> = {};
                for (const [gid, gm] of Object.entries(curYr.byGoalId)) {
                  if (gid === id) continue;
                  nextByGoalId[gid] =
                    gm.parentGoalId === id ? { ...gm, parentGoalId: undefined } : gm;
                }
                const nextYearly: YearlyGoalsExtrasStore = {
                  ...yearlyExtrasRef.current,
                  [goalYrKey]: { ...curYr, byGoalId: nextByGoalId },
                };
                yearlyExtrasRef.current = nextYearly;
                saveYearlyGoalsExtras(nextYearly);
                setYearlyExtras(nextYearly);
              }
              const nextYearlySnapshot = yearlyExtrasRef.current;
              const nextMonthly: MonthlyPlanningExtrasStore = { ...monthlyExtrasRef.current };
              let mChanged = false;
              for (const [mk, mExtra] of Object.entries(nextMonthly)) {
                if (!mk.startsWith(`${goalYrKey}-`)) continue;
                const filtered = mExtra.focusGoals.filter((fg) => {
                  if (fg.fromYearGoalId === id || fg.linkedGoalId === id) return false;
                  const p = parseMilestoneSyncId(fg.syncId);
                  return !p || !delSubIds.has(p.subGoalId);
                });
                if (filtered.length !== mExtra.focusGoals.length) {
                  nextMonthly[mk] = { ...mExtra, focusGoals: filtered };
                  mChanged = true;
                }
              }
              const cleaned = cleanupOrphansAcrossStores({
                months: storeRef.current.months,
                monthlyExtras: nextMonthly,
                yearlyExtras: nextYearlySnapshot,
                weeklyNotes: weeklyPlanningNotesRef.current,
                targetYear: Number(goalYrKey),
                deletedStepIds: delSubIds,
                deletedYearGoalId: id,
              });
              if (cleaned.monthsChanged) {
                updateStore((s) => {
                  s.months = cleaned.nextMonths;
                });
              }
              if (mChanged || cleaned.monthlyExtrasChanged) {
                monthlyExtrasRef.current = cleaned.nextMonthlyExtras;
                saveMonthlyPlanningExtras(cleaned.nextMonthlyExtras);
                setMonthlyExtras(cleaned.nextMonthlyExtras);
              }
              if (cleaned.weeklyNotesChanged) {
                weeklyPlanningNotesRef.current = cleaned.nextWeeklyNotes;
                saveWeeklyPlanningNotes(cleaned.nextWeeklyNotes);
                setWeeklyPlanningNotes(cleaned.nextWeeklyNotes);
              }
            }}
            activeMonth={wm}
            monthlyExtras={monthlyExtras}
            weeklyPlanningNotes={weeklyPlanningNotes}
            yearlyExtra={yearlyExtras[String(activeYear)] ?? emptyYearlyExtra()}
            yearlyExtras={yearlyExtras}
            onUpdateYearlyKeyword={handleUpdateYearlyKeyword}
            onUpdateYearlyNotes={handleUpdateYearlyNotes}
            onUpdateYearGoalMeta={handleUpdateYearGoalMeta}
            onPushMilestoneToMonthly={handlePushMilestoneToMonthly}
            onRolloverNewYear={handleRolloverNewYear}
            activeFocusTask={activeFocusTask}
            onPinFocusTask={handlePinFocusTask}
            jumpTarget={jumpTarget}
            highlightedGoalId={highlightedTargetId}
            onJumpToParent={handleJumpToParent}
            pendingDoneIds={pendingTaskDoneIds}
            wishlistItems={wishlistItems}
            onAddWishlistItem={handleAddWishlistItem}
            onToggleWishlistItem={handleToggleWishlistItem}
            onUpdateWishlistItem={handleUpdateWishlistItem}
            onDeleteWishlistItem={handleDeleteWishlistItem}
            onPushWishlistToToday={(item) => {
              const fallbackArea = storeRef.current.areas[0]?.id || 'self';
              handleAddDailyTask(T0(), item.title, fallbackArea);
              toast('Đã chuyển sang Task of the day hôm nay');
            }}
            onOpenDailyDate={(dateStr) => {
              const parsedMonth = Number(dateStr.slice(5, 7));
              if (Number.isFinite(parsedMonth) && parsedMonth >= 1 && parsedMonth <= 12) {
                setWm(parsedMonth);
              }
              setCurrentDailyDate(dateStr);
              setDailyDateTarget({ date: dateStr, nonce: Date.now() });
              switchTab(3);
            }}
          />
        )}

        {tab === 1 && (
          <MonthlyView
            store={store}
            activeYear={activeYear}
            onChangeActiveYear={setActiveYear}
            onUpdateMonthGoalSubtasks={handleUpdateMonthGoalSubtasks}
            onUpdateMonthGoalCover={(id, coverImage) =>
              updateStore((s) => {
                const m = s.months.find((x) => x.id === id);
                if (m) m.coverImage = coverImage;
              })
            }
            onUpdateMonthGoalMoments={(id, moments) =>
              updateStore((s) => {
                const m = s.months.find((x) => x.id === id);
                if (m) m.moments = moments.length > 0 ? moments : undefined;
              })
            }
            onAddMonthGoal={({
              m,
              t,
              area,
              yid,
              linkedGoalId,
              due,
              coverImage,
              sourceActionId,
              createdFromActionPlan,
            }) =>
              updateStore((s) => {
                s.months.push({
                  id: uid(),
                  m,
                  t,
                  area,
                  yid,
                  due,
                  done: false,
                  year: activeYear,
                  ...(linkedGoalId ? { linkedGoalId } : {}),
                  ...(coverImage ? { coverImage } : {}),
                  ...(sourceActionId ? { sourceActionId } : {}),
                  ...(createdFromActionPlan ? { createdFromActionPlan: true } : {}),
                });
              })
            }
            onTickMonthGoal={(id) =>
              updateStore((s) => {
                const m = s.months.find((x) => x.id === id);
                if (!m) return;
                m.done = !m.done;
                if (Array.isArray(m.subtasks) && m.subtasks.length > 0) {
                  m.subtasks = m.subtasks.map((st) => ({ ...st, done: m.done }));
                }
                s.weeks.forEach((w) => {
                  if (w.mid === id) {
                    w.done = m.done;
                    s.daily.forEach((d) => {
                      if (d.wid === w.id) d.done = m.done;
                    });
                  }
                });
              })
            }
            onEditMonthGoal={(id) => setModal({ type: 'goal', id })}
            onDupMonthGoal={(id) => {
              updateStore((s) => {
                const m = s.months.find((x) => x.id === id);
                if (m) s.months.push({ ...m, id: uid(), done: false });
              });
              toast('Đã nhân bản mục tiêu');
            }}
            onNextMonthGoal={(id) => {
              const target = store.months.find((x) => x.id === id);
              if (!target) return;
              if (target.m >= 12) {
                toast('Đã là Tháng 12');
                return;
              }
              const nextM = target.m + 1;
              updateStore((s) => {
                const m = s.months.find((x) => x.id === id);
                if (m) moveMonthGoal(m, nextM);
              });
              toast(`⏭ Đã dời sang Tháng ${nextM}`);
            }}
            onDelMonthGoal={(id) =>
              updateStore((s) => {
                s.months = s.months.filter((m) => m.id !== id);
                s.weeks.forEach((w) => {
                  if (w.mid === id) w.mid = '';
                });
              })
            }
            onPushToWeek={(id, taskTitle) => {
              const m = store.months.find((x) => x.id === id);
              if (!m) return;
              const yr = getItemYear(m);
              const w = weekOf(m.m, yr);
              updateStore((s) => {
                const cur = s.months.find((x) => x.id === id);
                if (!cur) return;
                s.weeks.push({
                  id: uid(),
                  t: taskTitle,
                  area: cur.area,
                  mid: id,
                  m: cur.m,
                  w,
                  done: false,
                  year: yr,
                });
                cur.done = false;
              });
              toast(`➡️ Đã đẩy sang Tuần ${w} · Tháng ${m.m}`);
            }}
            onDropMonthGoal={(id, targetMonth) => {
              const m = store.months.find((x) => x.id === id);
              if (!m || m.m === targetMonth) return;
              updateStore((s) => {
                const cur = s.months.find((x) => x.id === id);
                if (cur) moveMonthGoal(cur, targetMonth);
              });
              toast(`Đã dời sang Tháng ${targetMonth}`);
            }}
            onUpdateMonthGoalDue={handleUpdateMonthGoalDue}
            onUpdateMonthGoalNextStep={(id, nextStep) =>
              updateStore((s) => {
                const cur = s.months.find((x) => x.id === id);
                if (cur) cur.nextStep = nextStep;
              })
            }
            onPushFocusGoalToWeek={(month, taskTitle, area, yid) => {
              const w = weekOf(month, activeYear);
              updateStore((s) => {
                const existing = s.months.find(
                  (m) =>
                    getItemYear(m) === activeYear &&
                    m.m === month &&
                    m.t.trim().toLowerCase() === taskTitle.trim().toLowerCase()
                );
                let mid = existing?.id || '';
                if (!mid) {
                  mid = uid();
                  s.months.push({
                    id: mid,
                    m: month,
                    t: taskTitle,
                    area: area || s.areas[0]?.id || 'work',
                    yid: yid || '',
                    due: '',
                    done: false,
                    year: activeYear,
                  });
                }
                s.weeks.push({
                  id: uid(),
                  t: taskTitle,
                  area: area || s.areas[0]?.id || 'work',
                  mid,
                  m: month,
                  w,
                  done: false,
                  year: activeYear,
                });
              });
              toast(`Đã đẩy sang Tuần ${w} · T${month}`);
            }}
            onPushOverdueToCurrentWeek={(targetMonth) => {
              const curW = weekOf(targetMonth, activeYear);
              const today = T0();
              let movedCount = 0;
              updateStore((s) => {
                s.weeks.forEach((w) => {
                  if (getItemYear(w) === activeYear && w.m === targetMonth && !w.done && w.w < curW) {
                    w.w = curW;
                    movedCount++;
                  }
                });
                s.months.forEach((m) => {
                  if (
                    getItemYear(m) === activeYear &&
                    m.m === targetMonth &&
                    !m.done &&
                    m.due &&
                    dayDiff(today, m.due) < 0
                  ) {
                    const hasTaskInCurWeek = s.weeks.some(
                      (w) => w.mid === m.id && getItemYear(w) === activeYear && w.m === targetMonth && w.w === curW && !w.done
                    );
                    if (!hasTaskInCurWeek) {
                      s.weeks.push({
                        id: uid(),
                        t: (m.nextStep && m.nextStep.trim()) || m.t,
                        area: m.area,
                        mid: m.id,
                        m: targetMonth,
                        w: curW,
                        done: false,
                        year: activeYear,
                      });
                      movedCount++;
                    }
                  }
                });
              });
              if (movedCount > 0) {
                toast(`Đã dời ${movedCount} việc dở dang sang Tuần ${curW} · T${targetMonth}`);
              }
            }}
            activeMonth={wm}
            onChangeActiveMonth={(m) => {
              setWm(m);
              const todayKey = T0();
              const prefix = `${activeYear}-${P2(m)}-`;
              const targetDate = todayKey.startsWith(prefix) ? todayKey : `${prefix}01`;
              setDailyDateTarget({ date: targetDate, nonce: Date.now() });
              setCurrentDailyDate(targetDate);
            }}
            monthlyMoodColors={Object.fromEntries(
              yearlyMoodThread.map((s) => [s.month, s.color])
            )}
            monthlyExtras={monthlyExtras}
            yearlyExtra={yearlyExtras[String(activeYear)] ?? emptyYearlyExtra()}
            yearlyExtras={yearlyExtras}
            weeklyPlanningNotes={weeklyPlanningNotes}
            onUpdateMonthlyExtra={handleUpdateMonthlyExtra}
            onUpdateMonthGoalTracking={handleUpdateMonthGoalTracking}
            onUpdateMonthGoalAssignedWeeks={handleUpdateMonthGoalAssignedWeeks}
            onUpdateFocusAssignedWeeks={handleUpdateFocusAssignedWeeks}
            onUpdateYearMilestone={handleUpdateYearMilestone}
            onDeleteYearMilestone={handleDeleteYearMilestone}
            onPushNextStepToWeeklyInbox={handlePushNextStepToWeeklyInbox}
            activeFocusTask={activeFocusTask}
            onPinFocusTask={handlePinFocusTask}
            jumpTarget={jumpTarget}
            highlightedGoalId={highlightedTargetId}
            onJumpToParent={handleJumpToParent}
            moodStore={moodStore}
            onOpenDailyDate={(dateStr) => {
              const parsedMonth = Number(dateStr.slice(5, 7));
              if (Number.isFinite(parsedMonth) && parsedMonth >= 1 && parsedMonth <= 12) {
                setWm(parsedMonth);
              }
              setCurrentDailyDate(dateStr);
              setDailyDateTarget({ date: dateStr, nonce: Date.now() });
              switchTab(3);
            }}
          />
        )}

        {tab === 2 && (
          <WeeklyView
            store={store}
            activeYear={activeYear}
            onChangeActiveYear={setActiveYear}
            wm={wm}
            onChangeWm={setWm}
            onAddWeekTask={({ w, m, t, area, mid }) =>
              updateStore((s) => {
                s.weeks.push({ id: uid(), t, area, mid, m, w, done: false, year: activeYear });
              })
            }
            onTickWeekTask={(id) =>
              updateStore((s) => {
                const w = s.weeks.find((x) => x.id === id);
                if (!w) return;
                w.done = !w.done;
                s.daily.forEach((d) => {
                  if (d.wid === id) d.done = w.done;
                });
              })
            }
            onDelWeekTask={(id) =>
              updateStore((s) => {
                s.weeks = s.weeks.filter((w) => w.id !== id);
              })
            }
            onPushToDaily={(id, date) => {
              const ex = store.daily.find((d) => d.wid === id && !d.done);
              updateStore((s) => {
                const w = s.weeks.find((x) => x.id === id);
                if (!w) return;
                const existing = s.daily.find((d) => d.wid === id && !d.done);
                if (existing) {
                  existing.date = date;
                } else {
                  s.daily.push({
                    id: uid(),
                    t: w.t,
                    area: w.area,
                    wid: id,
                    mid: w.mid,
                    done: false,
                    mit: false,
                    date,
                  });
                }
                w.done = false;
              });
              toast(
                `${ex ? '📅 Đã dời sang Daily · ' : '➡️ Đã đẩy sang Daily · '}${date.slice(
                  8
                )}/${date.slice(5, 7)}`
              );
            }}
            onDropWeekTask={(id, targetWeek) => {
              const x = store.weeks.find((w) => w.id === id);
              if (!x || x.w === targetWeek) return;
              updateStore((s) => {
                const cur = s.weeks.find((w) => w.id === id);
                if (cur) cur.w = targetWeek;
              });
              toast(`Đã dời sang Tuần ${targetWeek}`);
            }}
            planningNotes={weeklyPlanningNotes}
            monthlyExtras={monthlyExtras}
            yearlyExtras={yearlyExtras}
            onUpdatePlanningNote={handleUpdateWeeklyPlanningNote}
            onPushPlanTaskToDaily={handlePushWeeklyPlanTaskToDaily}
            onSyncWeeklyTaskToDaily={handleSyncWeeklyTaskToDaily}
            onMovePendingBetweenDates={handleMovePendingBetweenDates}
            onToggleDailyTask={handleTickDailyTaskById}
            onUpdateDailyTask={handleUpdateDailyTaskById}
            onUpdateDailyTaskArea={handleUpdateDailyTaskAreaById}
            onMoveDailyTaskDate={handleMoveDailyTaskDate}
            onDeleteDailyTask={handleDeleteDailyTaskWithUndo}
            onDeleteWeeklyPlanTask={handleDeleteWeeklyPlanTaskWithUndo}
            onBatchCreateRepeatTasks={handleBatchCreateRepeatTasks}
            onRenameLinkedActionStep={(stepId, title) =>
              syncLinkedActionStepFromTask(stepId, { title })
            }
            activeFocusTask={activeFocusTask}
            onPinFocusTask={handlePinFocusTask}
            jumpTarget={jumpTarget}
            highlightedTaskId={highlightedTargetId}
            onJumpToParent={handleJumpToParent}
            weeklyReviews={weeklyReviews}
            onOpenWeeklyReview={(wk) => {
              setWeeklyReviewWeekStart(wk);
              setWeeklyReviewModalOpen(true);
            }}
            onCarryOverIncomplete={handleCarryOverWeeklyIncomplete}
            onOpenDailyDate={(dateStr) => {
              setDailyDateTarget({ date: dateStr, nonce: Date.now() });
              setCurrentDailyDate(dateStr);
              switchTab(3);
            }}
            onActiveWeekChange={setCurrentWeeklyWeek}
            ribbonBookmark={ribbonBookmark}
            onToggleRibbonBookmark={handleToggleRibbonBookmark}
            onToast={toast}
          />
        )}

        {tab === 3 && (
          <DailyView
            store={store}
            activeYear={activeYear}
            onChangeActiveYear={setActiveYear}
            activeMonth={wm}
            gStatusTick={gStatusTick}
            onOpenHabitTracker={() => switchTab(4)}
            ritualAvatar={ritualAvatar}
            onChangeRitualAvatar={handleChangeRitualAvatar}
            initialDateTarget={dailyDateTarget}
            onSelectedDateChange={setCurrentDailyDate}
            onReorderDailyTasks={handleReorderDailyTasks}
            busySyncIds={busySyncIds}
            rewardPoints={rewards.points}
            soundEnabled={prefs.soundEnabled}
            pinnedHabitIds={prefs.pinnedHabitIds}
            onlyPinnedHabits={prefs.onlyPinnedHabits}
            weeklyFocusStore={weeklyFocus}
            weeklyPlanningNotes={weeklyPlanningNotes}
            onUpdateBiggestGoal={(weekKey, text) =>
              handleUpdateWeeklyPlanningNote(weekKey, (prev) => ({
                ...prev,
                biggestGoal: text,
              }))
            }
            activeRecurringCount={recurringTasks.filter((t) => t.enabled).length}
            hasWeeklyReview={!!weeklyReviews[mon(T0())]}
            eventColors={eventColors}
            onUpdateTaskBlockColor={(taskId, color) => {
              updateStore((s) => {
                const item = s.daily.find((x) => x.id === taskId);
                if (!item) return;
                if (color) {
                  item.blockColor = color;
                } else {
                  delete item.blockColor;
                }
              });
            }}
            onSetCalendarEventColor={(eventId, color) => {
              setEventColors((prev) => {
                const next = { ...prev };
                if (color) {
                  next[eventId] = color;
                } else {
                  delete next[eventId];
                }
                saveCalendarEventColors(next);
                return next;
              });
            }}
            onOpenSettings={() => setModal({ type: 'settings' })}
            onReconnectGoogle={handleReconnectGoogle}
            onOpenRewards={() => setRewardsOpen(true)}
            onOpenRecurringModal={() => setRecurringModalOpen(true)}
            onOpenWeeklyReview={(wk) => {
              setWeeklyReviewWeekStart(wk);
              setWeeklyReviewModalOpen(true);
            }}
            onOpenMorningPlan={() => setMorningPlanOpen(true)}
            onAddDailyTask={handleAddDailyTask}
            onUpdateDailyTaskArea={handleUpdateDailyTaskAreaById}
            onScheduleDailyTask={handleScheduleDailyTaskById}
            onScheduleDailyTasksBatch={(assignments) => {
              if (!assignments.length) return;
              const prevSnapshots = assignments
                .map(({ taskId }) => {
                  const found = storeRef.current.daily.find((x) => x.id === taskId);
                  if (!found) return null;
                  return {
                    taskId,
                    syncId: found.syncId,
                    start: found.start,
                    end: found.end,
                    startTime: found.startTime,
                    durationMinutes: found.durationMinutes,
                  };
                })
                .filter((x): x is NonNullable<typeof x> => x !== null);
              if (!prevSnapshots.length) return;

              const appliedMap = new Map<string, { startTime: string; endTime: string; dur: number }>();
              const nowTs = Date.now();
              updateStore((s) => {
                assignments.forEach(({ taskId, startTime, durationMinutes }) => {
                  const item = s.daily.find((x) => x.id === taskId);
                  if (!item) return;
                  const [hh, mm] = startTime.split(':').map((n) => parseInt(n, 10) || 0);
                  const dur = Math.max(15, durationMinutes || item.durationMinutes || 45);
                  const total = Math.min(23 * 60 + 59, hh * 60 + mm + dur);
                  const endTime = `${P2(Math.floor(total / 60))}:${P2(total % 60)}`;
                  item.startTime = startTime;
                  item.durationMinutes = dur;
                  item.start = startTime;
                  item.end = endTime;
                  item.updatedAt = nowTs;
                  appliedMap.set(taskId, { startTime, endTime, dur });
                });
              });

              prevSnapshots.forEach((snap) => {
                const baseSyncId = snap.syncId ? getBaseWeeklySyncId(snap.syncId) : '';
                const applied = appliedMap.get(snap.taskId);
                if (baseSyncId && applied) {
                  syncDailyChangeToWeeklyNotes(baseSyncId, (item) => ({
                    ...item,
                    startTime: applied.startTime,
                    endTime: applied.endTime,
                    durationMinutes: applied.dur,
                    updatedAt: nowTs,
                  }));
                }
              });

              toastWithUndo(
                `Đã xếp ${assignments.length} việc vào khe trống`,
                () => {
                  updateStore((s) => {
                    prevSnapshots.forEach((snap) => {
                      const item = s.daily.find((x) => x.id === snap.taskId);
                      if (!item) return;
                      item.start = snap.start;
                      item.end = snap.end;
                      item.startTime = snap.startTime;
                      item.durationMinutes = snap.durationMinutes;
                    });
                  });
                  prevSnapshots.forEach((snap) => {
                    const baseSyncId = snap.syncId ? getBaseWeeklySyncId(snap.syncId) : '';
                    if (baseSyncId) {
                      syncDailyChangeToWeeklyNotes(baseSyncId, (item) => ({
                        ...item,
                        startTime: snap.startTime || snap.start || undefined,
                        endTime: snap.end || undefined,
                        durationMinutes: snap.durationMinutes,
                      }));
                    }
                  });
                  toast('Đã hoàn tác xếp khe trống');
                },
                'Hoàn tác'
              );
            }}
            onUpdateDailyTask={handleUpdateDailyTaskById}
            onAddSubtask={(taskId, text) => {
              updateStore((s) => {
                const item = s.daily.find((x) => x.id === taskId);
                if (!item) return;
                if (!item.subtasks) item.subtasks = [];
                item.subtasks.push({ id: `st_${uid()}`, t: text, done: false });
              });
            }}
            onToggleSubtask={(taskId, subtaskId) => {
              updateStore((s) => {
                const item = s.daily.find((x) => x.id === taskId);
                if (!item?.subtasks) return;
                const st = item.subtasks.find((x) => x.id === subtaskId);
                if (st) st.done = !st.done;
              });
            }}
            onDeleteSubtask={(taskId, subtaskId) => {
              updateStore((s) => {
                const item = s.daily.find((x) => x.id === taskId);
                if (!item?.subtasks) return;
                item.subtasks = item.subtasks.filter((x) => x.id !== subtaskId);
              });
            }}
            onTickDailyTask={handleTickDailyTaskById}
            onToggleMit={handleToggleMit}
            onToggleStarredToday={handleToggleStarredToday}
            onDeleteDailyTask={handleDeleteDailyTaskWithUndo}
            onMoveDailyTaskDate={handleMoveDailyTaskDate}
            onMoveOverdueToToday={handleMoveOverdueToToday}
            onMoveTodayPendingToTomorrow={() => {
              const today = T0();
              const tomorrow = addDays(today, 1);
              const targets = storeRef.current.daily.filter((d) => !d.done && d.date === today);
              if (!targets.length) {
                toast('Hôm nay không có việc chưa xong nào cần dời');
                return;
              }
              const movedIds = new Set(targets.map((d) => d.id));
              updateStore((s) => {
                s.daily.forEach((d) => {
                  if (movedIds.has(d.id)) {
                    d.date = tomorrow;
                    d.rescheduleCount = (d.rescheduleCount || 0) + 1;
                    const baseId = getBaseWeeklySyncId(d.syncId);
                    if (baseId) d.syncId = buildDailySyncKey(baseId, tomorrow);
                  }
                });
              });
              targets.forEach((t) => {
                const baseId = getBaseWeeklySyncId(t.syncId);
                if (baseId) {
                  syncDailyChangeToWeeklyNotes(baseId, (item) => {
                    const nextDates = Array.from(
                      new Set(getAssignedDates(item).filter((x) => x !== t.date).concat(tomorrow))
                    ).sort();
                    return {
                      ...item,
                      assignedDates: nextDates.length > 0 ? nextDates : undefined,
                      pushedDate: nextDates[0],
                      rescheduleCount: (item.rescheduleCount || 0) + 1,
                    };
                  });
                }
              });
              if (gValid()) {
                targets.forEach((t) => {
                  if (t.googleEventId) {
                    void gPatchEventDate({ ...t, date: tomorrow })
                      .then(() => setGStatusTick((x) => x + 1))
                      .catch(() => {});
                  }
                });
              }
              toast(`Đã dời ${targets.length} việc sang ngày mai`);
            }}
            onRetrySync={(id) => {
              const d = store.daily.find((x) => x.id === id);
              if (!d) return;
              if (d.googleEventId) {
                toast('Việc này đã có trên Google Calendar');
                return;
              }
              if (!gCid()) {
                toast('Hãy kết nối Google trong Cài đặt / Backup');
                setModal({ type: 'settings' });
                return;
              }
              if (!gValid()) {
                void gAuth('')
                  .then(() => {
                    setGStatusTick((x) => x + 1);
                    return syncDailyTask(id);
                  })
                  .catch((e) => toast(`⚠️ ${(e as Error).message}`));
                return;
              }
              void syncDailyTask(id);
            }}
            onAddHabit={(name) =>
              updateStore((s) => {
                s.habits.push({ id: uid(), n: name, restLimitPerWeek: 2, log: {} });
              })
            }
            onTickHabit={(id, date) => {
              const h = storeRef.current.habits.find((x) => x.id === id);
              if (!h) return;
              const wasDone = isCompletionLike(h, h.log[date]);
              const nextVal = wasDone ? undefined : 1;
              updateStore((s) => {
                const cur = s.habits.find((x) => x.id === id);
                if (!cur) return;
                if (wasDone) {
                  delete cur.log[date];
                } else {
                  cur.log[date] = 1;
                }
              });
              reconcileHabitReward(h, date, nextVal);
            }}
            onSetHabitLog={(habitId, date, statusId) => {
              const h = storeRef.current.habits.find((x) => x.id === habitId);
              if (!h) return;
              const nextVal = !statusId ? undefined : statusId === 'done' ? 1 : statusId;
              updateStore((s) => {
                const cur = s.habits.find((x) => x.id === habitId);
                if (!cur) return;
                if (!statusId) {
                  delete cur.log[date];
                } else if (statusId === 'done') {
                  cur.log[date] = 1;
                } else {
                  cur.log[date] = statusId;
                }
              });
              reconcileHabitReward(h, date, nextVal);
            }}
            onUpdateHabit={(habitId, patch) =>
              updateStore((s) => {
                const h = s.habits.find((x) => x.id === habitId);
                if (h) Object.assign(h, patch);
              })
            }
            onCreateMoodHabit={handleCreateMoodHabit}
            onRenameHabit={(id, name) =>
              updateStore((s) => {
                const h = s.habits.find((x) => x.id === id);
                if (h) h.n = name;
              })
            }
            onDeleteHabit={handleDeleteHabitWithUndo}
            onTogglePinHabit={(id) => {
              if (!prefs.pinnedHabitIds.includes(id) && prefs.pinnedHabitIds.length >= 7) {
                toast('Tối đa 7 thói quen cốt lõi');
                return;
              }
              updatePrefs((prev) => {
                const exists = prev.pinnedHabitIds.includes(id);
                return {
                  ...prev,
                  pinnedHabitIds: exists
                    ? prev.pinnedHabitIds.filter((pid) => pid !== id)
                    : [...prev.pinnedHabitIds, id],
                };
              });
            }}
            onToggleOnlyPinned={() =>
              updatePrefs((prev) => ({ ...prev, onlyPinnedHabits: !prev.onlyPinnedHabits }))
            }
            onAddWeeklyFocusGoal={(weekStart, text) => {
              const cur = weeklyFocus.byWeek[weekStart] || [];
              if (cur.length >= 3) {
                toast('Tối đa 3 mục tiêu mỗi tuần');
                return;
              }
              const nextGoal = makeWeeklyGoal(text, cur.length);
              updateWeeklyFocus((prev) => {
                const existing = prev.byWeek[weekStart] || [];
                if (existing.length >= 3) return prev;
                return {
                  ...prev,
                  byWeek: {
                    ...prev.byWeek,
                    [weekStart]: [...existing, nextGoal],
                  },
                };
              });
            }}
            onToggleWeeklyFocusGoal={(weekStart, goalId) =>
              updateWeeklyFocus((prev) => ({
                ...prev,
                byWeek: {
                  ...prev.byWeek,
                  [weekStart]: (prev.byWeek[weekStart] || []).map((g) =>
                    g.id === goalId ? { ...g, done: !g.done } : g
                  ),
                },
              }))
            }
            onDeleteWeeklyFocusGoal={(weekStart, goalId) =>
              updateWeeklyFocus((prev) => {
                const nextLinks = { ...prev.taskLinks };
                Object.keys(nextLinks).forEach((tid) => {
                  if (nextLinks[tid] === goalId) delete nextLinks[tid];
                });
                return {
                  byWeek: {
                    ...prev.byWeek,
                    [weekStart]: (prev.byWeek[weekStart] || []).filter((g) => g.id !== goalId),
                  },
                  taskLinks: nextLinks,
                };
              })
            }
            onLinkTaskWeeklyGoal={(taskId, goalId) =>
              updateWeeklyFocus((prev) => {
                const nextLinks = { ...prev.taskLinks };
                if (goalId) {
                  nextLinks[taskId] = goalId;
                } else {
                  delete nextLinks[taskId];
                }
                return { ...prev, taskLinks: nextLinks };
              })
            }
            onUpdateReflection={(date, text) =>
              updateStore((s) => {
                s.refl[date] = text;
              })
            }
            onExportFullJson={handleExportFullJson}
            onImportFullJson={(file) => handleImportFullJson(file)}
            lastBackupAt={lastBackupAt}
            moodStore={moodStore}
            onUpdateMoodNote={handleUpdateMoodNote}
            activeFocusTask={effectiveFocusTask}
            onPinFocusTask={handlePinFocusTask}
            onJumpToParent={handleJumpToParent}
            yearlyExtras={yearlyExtras}
            ribbonBookmark={ribbonBookmark}
            onToggleRibbonBookmark={handleToggleRibbonBookmark}
            ribbonHighlightTarget={ribbonHighlightTarget}
            onToast={toast}
          />
        )}

        {tab === 4 && (
          <HabitTrackerView
            store={store}
            activeYear={activeYear}
            onChangeActiveYear={setActiveYear}
            rewardPoints={rewards.points}
            soundEnabled={prefs.soundEnabled}
            moodStore={moodStore}
            onUpdateMoodNote={handleUpdateMoodNote}
            onCreateMoodHabit={handleCreateMoodHabit}
            ritualAvatar={ritualAvatar}
            onChangeRitualAvatar={handleChangeRitualAvatar}
            collapsedToolsByHabit={prefs.collapsedHabitTools}
            onToggleCollapseTools={(habitId) =>
              updatePrefs((prev) => ({
                ...prev,
                collapsedHabitTools: {
                  ...prev.collapsedHabitTools,
                  [habitId]: !prev.collapsedHabitTools[habitId],
                },
              }))
            }
            onOpenRewards={() => setRewardsOpen(true)}
            onSetHabitLog={(habitId, date, statusId) => {
              const h = storeRef.current.habits.find((x) => x.id === habitId);
              if (!h) return;
              const nextVal = !statusId ? undefined : statusId === 'done' ? 1 : statusId;
              updateStore((s) => {
                const cur = s.habits.find((x) => x.id === habitId);
                if (!cur) return;
                if (!statusId) {
                  delete cur.log[date];
                } else if (statusId === 'done') {
                  // Keep value = 1 for full backward compatibility with Daily view & legacy data
                  cur.log[date] = 1;
                } else {
                  cur.log[date] = statusId;
                }
              });
              reconcileHabitReward(h, date, nextVal);
            }}
            onAddHabit={(name, icon, area) => {
              updateStore((s) => {
                s.habits.push({
                  id: uid(),
                  n: name,
                  icon,
                  area,
                  restLimitPerWeek: 2,
                  log: {},
                });
              });
              toast(`Đã thêm thói quen "${name}"`);
            }}
            onUpdateHabit={(habitId, patch) =>
              updateStore((s) => {
                const h = s.habits.find((x) => x.id === habitId);
                if (h) Object.assign(h, patch);
              })
            }
            onApplyLegendToAllHabits={(sourceHabit) => {
              updateStore((s) => {
                s.habits.forEach((h) => {
                  if (h.id === sourceHabit.id) return;
                  h.color = sourceHabit.color;
                  h.legend = sourceHabit.legend ? structuredClone(sourceHabit.legend) : undefined;
                  h.hiddenBuiltins = sourceHabit.hiddenBuiltins
                    ? [...sourceHabit.hiddenBuiltins]
                    : undefined;
                });
              });
              toast(`Đã áp dụng màu chú giải của "${sourceHabit.n}" cho tất cả thói quen`);
            }}
            onDeleteHabit={handleDeleteHabitWithUndo}
            onToast={toast}
          />
        )}

        {tab === 5 && (
          <CalendarView
            store={store}
            gStatusTick={gStatusTick}
            eventColors={eventColors}
            onSetEventColor={handleSetEventColor}
            onOpenSettings={() => setModal({ type: 'settings' })}
            onConnectGoogle={handleConnectGoogle}
            onReconnectGoogle={handleReconnectGoogle}
            onSyncAllPending={handleSyncAllPending}
            onSyncStatusUpdate={() => setGStatusTick((x) => x + 1)}
            onAddTimedTask={({ date, start, end, title, areaId, mit, colorId }) => {
              const nid = uid();
              const curMitCount = storeRef.current.daily.filter((d) => d.mit && d.date === date).length;
              const useMit = mit && curMitCount < 3;
              updateStore((s) => {
                s.daily.push({
                  id: nid,
                  t: title,
                  area: areaId || s.areas[0]?.id || '',
                  wid: '',
                  mid: '',
                  done: false,
                  mit: useMit,
                  date,
                  start,
                  end,
                  googleEventId: '',
                });
              });
              if (colorId) {
                setEventColors((prev) => {
                  const next = { ...prev, [nid]: colorId };
                  saveCalendarEventColors(next);
                  return next;
                });
              }
              if (mit && !useMit) {
                toast('Đã thêm việc (không gắn MIT vì ngày này đã đủ 3 MIT)');
              } else if (gValid()) {
                void syncDailyTask(nid, colorId);
              } else {
                toast(`Đã thêm "${title}" (${start}–${end}) vào lịch & Daily`);
              }
            }}
            onToast={toast}
          />
        )}

        <div
          aria-hidden="true"
          style={{
            margin: '28px auto 12px',
            display: 'flex',
            justifyContent: 'center',
            pointerEvents: 'none',
            opacity: 0.55,
          }}
        >
          <svg width="64" height="20" viewBox="0 0 64 20" fill="none">
            <path
              d="M2 12 C18 11, 46 9, 62 11 M20 11 C19 6, 24 4, 27 8 C25 10, 22 11, 20 11 M34 10 C35 5, 40 4, 42 8 C39 10, 36 10, 34 10 M28 11 C29 15, 34 16, 36 13 C33 11, 30 11, 28 11"
              stroke="#B9B0A2"
              strokeWidth="1"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </div>
        </div>
        </div>
        </div>
      </main>

      {/* Modals */}
      <Modals
        modal={modal}
        store={store}
        activeYear={activeYear}
        gStatusTick={gStatusTick}
        onClose={() => setModal(null)}
        onOpenAreas={() => setModal({ type: 'areas' })}
        onSaveVision={(index, item) => {
          updateStore((s) => {
            setVisionSlotForYear(s, activeYear, index, item);
          });
          setModal(null);
        }}
        onDeleteVision={(index) => {
          updateStore((s) => {
            setVisionSlotForYear(s, activeYear, index, { img: '', cap: '' });
          });
          setModal(null);
        }}
        onSaveMonthGoal={(id, patch) => {
          updateStore((s) => {
            const m = s.months.find((x) => x.id === id);
            if (m) Object.assign(m, patch);
          });
          setModal(null);
        }}
        onAddArea={(ic, n, c) =>
          updateStore((s) => {
            s.areas.push({ id: uid(), n, ic, c });
          })
        }
        onUpdateArea={(id, key, val) =>
          updateStore((s) => {
            const a = s.areas.find((x) => x.id === id);
            if (a) a[key] = val.trim() || a[key];
          })
        }
        onDeleteArea={(id) => {
          if (store.areas.length < 2) {
            toast('Cần giữ ít nhất 1 lĩnh vực');
            return;
          }
          if (!window.confirm('Xóa lĩnh vực? Các mục thuộc lĩnh vực này sẽ chuyển sang lĩnh vực đầu tiên.')) {
            return;
          }
          updateStore((s) => {
            const fallback = s.areas.find((a) => a.id !== id)!.id;
            [s.years, s.months, s.weeks, s.daily].forEach((list) =>
              list.forEach((item) => {
                if (item.area === id) item.area = fallback;
              })
            );
            s.areas = s.areas.filter((a) => a.id !== id);
          });
        }}
        onExportJson={handleExportFullJson}
        onMergeImportJson={(file) => {
          const r = new FileReader();
          r.onload = () => {
            try {
              const d = JSON.parse(String(r.result || '')) as StoreState & {
                _extras?: {
                  rewards?: CustomRewardsData;
                  weeklyFocus?: WeeklyFocusStore;
                  prefs?: UserPrefs;
                  recurringTasks?: RecurringTaskItem[];
                  routineTemplates?: RoutineTemplate[];
                  weeklyReviews?: Record<string, WeeklyReviewData>;
                  monthlyExtras?: MonthlyPlanningExtrasStore;
                  yearlyExtras?: YearlyGoalsExtrasStore;
                  weeklyPlanningNotes?: WeeklyPlanningNotesStore;
                  calendarEventColors?: Record<string, string>;
                };
              };
              if (!d.areas || !d.years || !d.months) throw new Error('Invalid');
              const { merged, addedCount } = safeMergeStore(storeRef.current, d);
              rolloverState(merged);
              refreshMonthsState(merged);
              saveStore(merged, toast);
              setStore(merged);
              if (d._extras) {
                if (d._extras.rewards) {
                  updateRewards((prev) => ({
                    ...prev,
                    points: Math.max(prev.points, d._extras!.rewards!.points || 0),
                    totalEarned: Math.max(prev.totalEarned, d._extras!.rewards!.totalEarned || 0),
                    rewards: [...prev.rewards, ...(d._extras!.rewards!.rewards || []).filter(
                      (nr) => !prev.rewards.some((pr) => pr.id === nr.id)
                    )],
                  }));
                }
                if (d._extras.weeklyFocus) {
                  updateWeeklyFocus((prev) => ({
                    ...prev,
                    byWeek: { ...d._extras!.weeklyFocus!.byWeek, ...prev.byWeek },
                    taskLinks: { ...d._extras!.weeklyFocus!.taskLinks, ...prev.taskLinks },
                  }));
                }
                if (d._extras.recurringTasks) {
                  updateRecurringTasks((prev) => [
                    ...prev,
                    ...d._extras!.recurringTasks!.filter(
                      (nt) => !prev.some((pt) => pt.title.trim().toLowerCase() === nt.title.trim().toLowerCase())
                    ),
                  ]);
                }
                if (d._extras.routineTemplates) {
                  updateRoutineTemplates((prev) => [
                    ...prev,
                    ...d._extras!.routineTemplates!.filter(
                      (nr) => !prev.some((pr) => pr.name.trim().toLowerCase() === nr.name.trim().toLowerCase())
                    ),
                  ]);
                }
                if (d._extras.weeklyReviews) {
                  updateWeeklyReviews((prev) => ({
                    ...d._extras!.weeklyReviews,
                    ...prev,
                  }));
                }
                if (d._extras.monthlyExtras && typeof d._extras.monthlyExtras === 'object') {
                  const mergedMX: MonthlyPlanningExtrasStore = {
                    ...d._extras.monthlyExtras,
                    ...monthlyExtrasRef.current,
                  };
                  monthlyExtrasRef.current = mergedMX;
                  saveMonthlyPlanningExtras(mergedMX);
                  setMonthlyExtras(mergedMX);
                }
                if (d._extras.yearlyExtras && typeof d._extras.yearlyExtras === 'object') {
                  const mergedYX: YearlyGoalsExtrasStore = {
                    ...d._extras.yearlyExtras,
                    ...yearlyExtrasRef.current,
                  };
                  yearlyExtrasRef.current = mergedYX;
                  saveYearlyGoalsExtras(mergedYX);
                  setYearlyExtras(mergedYX);
                }
                if (
                  d._extras.weeklyPlanningNotes &&
                  typeof d._extras.weeklyPlanningNotes === 'object'
                ) {
                  const mergedWP: WeeklyPlanningNotesStore = {
                    ...d._extras.weeklyPlanningNotes,
                    ...weeklyPlanningNotesRef.current,
                  };
                  weeklyPlanningNotesRef.current = mergedWP;
                  saveWeeklyPlanningNotes(mergedWP);
                  setWeeklyPlanningNotes(mergedWP);
                }
                if (
                  d._extras.calendarEventColors &&
                  typeof d._extras.calendarEventColors === 'object'
                ) {
                  const mergedEC: Record<string, string> = {
                    ...d._extras.calendarEventColors,
                    ...eventColorsRef.current,
                  };
                  eventColorsRef.current = mergedEC;
                  saveCalendarEventColors(mergedEC);
                  setEventColors(mergedEC);
                }
              }
              setModal(null);
              toast(
                addedCount > 0
                  ? `Đã gộp an toàn ${addedCount} mục mới vào dữ liệu hiện tại`
                  : 'Không có dữ liệu mới nào cần thêm (đã giữ nguyên dữ liệu hiện tại)'
              );
            } catch {
              toast('⚠️ File JSON không hợp lệ');
            }
          };
          r.readAsText(file);
        }}
        onImportJson={(file) => handleImportFullJson(file, () => setModal(null))}
        onResetAll={() => {
          if (
            window.confirm(
              'Xóa toàn bộ dữ liệu nội dung trong các tab (Daily, Weekly, Monthly, 2027\'s Goals, Habit Tracker)? Cài đặt, chế độ sáng/tối, lĩnh vực, bảng màu lịch và kết nối Google Calendar sẽ được giữ nguyên.'
            )
          ) {
            const base = fresh();
            setStore((prev) => {
              const next: StoreState = {
                ...base,
                theme: prev.theme,
                sbc: prev.sbc,
                lastExport: prev.lastExport,
                lastBackup: prev.lastBackup,
                areas: prev.areas.length > 0 ? structuredClone(prev.areas) : base.areas,
                vision: emptyVisionBoard(),
                visionByYear: { '2027': emptyVisionBoard() },
                years: [],
                months: [],
                weeks: [],
                daily: [],
                refl: {},
                habits: prev.habits.map((h) => ({
                  ...structuredClone(h),
                  log: {},
                })),
                habSeed: true,
              };
              saveStore(next, toast);
              return next;
            });

            const emptyWP: WeeklyPlanningNotesStore = {};
            saveWeeklyPlanningNotes(emptyWP);
            setWeeklyPlanningNotes(emptyWP);

            const emptyMX: MonthlyPlanningExtrasStore = {};
            saveMonthlyPlanningExtras(emptyMX);
            setMonthlyExtras(emptyMX);

            const emptyYX: YearlyGoalsExtrasStore = {};
            saveYearlyGoalsExtras(emptyYX);
            setYearlyExtras(emptyYX);

            updateWeeklyFocus(() => ({ byWeek: {}, taskLinks: {} }));
            updateWeeklyReviews(() => ({}));
            updateRewards((prev) => ({
              ...prev,
              points: 0,
              totalEarned: 0,
              history: [],
              awardedTasks: {},
              awardedHabits: {},
            }));

            // Preserved untouched: plos2027_gcid, plos2027_gconn, plos2027_glast,
            // sessionStorage[plos2027_gtok], plos2027_prefs, calendarEventColors,
            // plos2027_recurring, plos2027_routines
            setModal(null);
            toast('Đã xóa dữ liệu nội dung; giữ nguyên cài đặt & kết nối Google Calendar');
          }
        }}
        onSaveGoogleCid={handleSaveGoogleCid}
        onConnectGoogle={handleConnectGoogle}
        onDisconnectGoogle={handleDisconnectGoogle}
        soundEnabled={prefs.soundEnabled}
        onToggleSound={() =>
          updatePrefs((prev) => ({ ...prev, soundEnabled: !prev.soundEnabled }))
        }
      />

      {/* Self-Chosen Rewards Drawer */}
      <RewardsDrawerModal
        open={rewardsOpen}
        data={rewards}
        onClose={() => setRewardsOpen(false)}
        onAddReward={(title, cost, icon) => {
          updateRewards((prev) => ({
            ...prev,
            rewards: [...prev.rewards, { id: `rw_${uid()}`, title, cost, icon }],
          }));
          toast(`Đã thêm phần thưởng "${title}"`);
        }}
        onDeleteReward={(id) =>
          updateRewards((prev) => ({
            ...prev,
            rewards: prev.rewards.filter((r) => r.id !== id),
          }))
        }
        onRedeemReward={(id) => {
          const item = rewards.rewards.find((r) => r.id === id);
          if (!item) return;
          if (rewards.points < item.cost) {
            toast(`Cần thêm ${item.cost - rewards.points} điểm nữa`);
            return;
          }
          updateRewards((prev) => ({
            ...prev,
            points: Math.max(0, prev.points - item.cost),
            history: [
              {
                id: `rh_${uid()}`,
                rewardTitle: `${item.icon || '🎁'} ${item.title}`,
                cost: item.cost,
                redeemedAt: Date.now(),
              },
              ...prev.history,
            ],
          }));
          playTickSound(prefs.soundEnabled, 'reward');
          toast(`🎉 Đã đổi: ${item.title}`);
        }}
      />

      {/* Recurring Tasks & Routines Modal */}
      <RecurringTasksModal
        open={recurringModalOpen}
        areas={store.areas}
        recurringTasks={recurringTasks}
        routineTemplates={routineTemplates}
        onClose={() => setRecurringModalOpen(false)}
        onAddRecurringTask={(task) => {
          const newTask: RecurringTaskItem = {
            ...task,
            id: `rec_${uid()}`,
            spawnedDates: {},
          };
          updateRecurringTasks((prev) => [...prev, newTask]);
          toast(`Đã thêm việc lặp: "${task.title}"`);
        }}
        onToggleRecurringTask={(id) => {
          updateRecurringTasks((prev) =>
            prev.map((t) => (t.id === id ? { ...t, enabled: !t.enabled } : t))
          );
        }}
        onDeleteRecurringTask={(id) => {
          updateRecurringTasks((prev) => prev.filter((t) => t.id !== id));
          toast('Đã xóa việc lặp');
        }}
        onSpawnRecurringTasksForToday={() => {
          handleSpawnRecurringTasksForDates([T0()]);
        }}
        onSpawnRecurringTasksForWeek={() => {
          const m = mon(T0());
          const weekDates = Array.from({ length: 7 }, (_, i) => addDays(m, i));
          handleSpawnRecurringTasksForDates(weekDates);
        }}
        onApplyRoutineToToday={handleApplyRoutineToToday}
        onAddRoutineTemplate={(name, icon, items, desc) => {
          const newTemplate: RoutineTemplate = {
            id: `rt_${uid()}`,
            name,
            icon,
            description: desc,
            items,
          };
          updateRoutineTemplates((prev) => [...prev, newTemplate]);
          toast(`Đã lưu mẫu "${name}"`);
        }}
        onDeleteRoutineTemplate={(id) => {
          updateRoutineTemplates((prev) => prev.filter((r) => r.id !== id));
          toast('Đã xóa mẫu chuỗi việc');
        }}
      />

      {/* Structured Weekly Review Wizard Modal */}
      <WeeklyReviewModal
        open={weeklyReviewModalOpen}
        weekStart={weeklyReviewWeekStart}
        store={store}
        reviewData={weeklyReviews[weeklyReviewWeekStart]}
        allReviews={weeklyReviews}
        onSelectWeek={(wk) => setWeeklyReviewWeekStart(wk)}
        onPushPrioritiesToNextWeek={handlePushPrioritiesToNextWeek}
        onClose={() => setWeeklyReviewModalOpen(false)}
        onSaveReview={handleSaveWeeklyReview}
        onToast={toast}
      />

      {/* Morning Daily Planning Wizard Modal */}
      <MorningPlanModal
        open={morningPlanOpen}
        store={store}
        capacityHours={prefs.dailyCapacityHours || 6}
        onChangeCapacityHours={(hours) =>
          updatePrefs((prev) => ({ ...prev, dailyCapacityHours: hours }))
        }
        onClose={() => setMorningPlanOpen(false)}
        onMoveOverdueToToday={handleMoveOverdueToToday}
        onMoveTaskToToday={(taskId) => handleMoveDailyTaskDate(taskId, T0())}
        onMoveTaskToTomorrow={(taskId) => handleMoveDailyTaskDate(taskId, addDays(T0(), 1))}
        onDeleteTask={handleDeleteDailyTaskWithUndo}
        onAddTodayTask={(rawText, areaId) => handleAddDailyTask(T0(), rawText, areaId)}
        onToggleMit={handleToggleMit}
        onUpdateTaskTime={handleUpdateTaskTime}
        onToast={toast}
      />

      {/* Backup Restore Confirmation Dialog */}
      {pendingRestore && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-[2px] p-4"
          onClick={() => setPendingRestore(null)}
        >
          <div
            className="w-full max-w-sm rounded-2xl border border-[#E2E5EA] dark:border-[#333B47] bg-[#FFFFFF] dark:bg-[#21262E] p-5 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="space-y-1">
              <h3 className="text-lg font-semibold font-serif italic text-[#1F2937] dark:text-[#F3F4F6]">
                Xác nhận khôi phục dữ liệu
              </h3>
              <p className="text-[12px] text-[#526071] dark:text-[#A0AEC0] leading-relaxed">
                Dữ liệu hiện tại sẽ được thay thế bằng bản sao lưu này. Hãy kiểm tra thông tin bên dưới trước khi ghi đè:
              </p>
            </div>

            <div className="rounded-xl bg-[#EEF2F6] dark:bg-[#2A323D] border border-[#E2E5EA] dark:border-[#333B47] p-3.5 space-y-2 text-[12px]">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#526071] dark:text-[#A0AEC0]">Ngày xuất file</span>
                <span className="font-semibold text-[#1F2937] dark:text-[#F3F4F6] tabular-nums">
                  {pendingRestore.preview.exportedAtLabel}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#526071] dark:text-[#A0AEC0]">Số mục tiêu</span>
                <span className="font-semibold text-[#1F2937] dark:text-[#F3F4F6] tabular-nums">
                  {pendingRestore.preview.yearGoalsCount} năm · {pendingRestore.preview.monthGoalsCount} tháng
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#526071] dark:text-[#A0AEC0]">Số thói quen</span>
                <span className="font-semibold text-[#1F2937] dark:text-[#F3F4F6] tabular-nums">
                  {pendingRestore.preview.habitsCount} thói quen
                </span>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setPendingRestore(null)}
                className="px-3.5 py-2 rounded-xl border border-[#E2E5EA] dark:border-[#333B47] bg-[#F7F5F0] dark:bg-[#181C22] text-[12px] font-medium text-[#526071] dark:text-[#A0AEC0] hover:text-[#1F2937] cursor-pointer transition"
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={() =>
                  applyBackupRestore(pendingRestore.preview, pendingRestore.closeModal)
                }
                className="px-4 py-2 rounded-xl bg-[#6488B4] hover:bg-[#5375A0] text-white text-[12px] font-semibold cursor-pointer transition shadow-xs"
              >
                Khôi phục ngay
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Global Quick Add Task Dialog */}
      <QuickAddTaskModal
        open={quickAddOpen}
        areas={store.areas}
        activeTab={tab}
        activeYear={activeYear}
        activeMonth={wm}
        activeWeek={currentWeeklyWeek}
        dailyDate={currentDailyDate}
        onClose={() => setQuickAddOpen(false)}
        onSubmit={handleQuickAddTask}
      />

      {/* Toast */}
      {toastMsg && (
        <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-40 flex items-center gap-3 bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900 text-sm px-4 py-2 rounded-lg shadow-lg max-w-[92vw]">
          <span className="truncate">{toastMsg}</span>
          {undoAction && (
            <button
              type="button"
              onClick={() => {
                const fn = undoAction.onUndo;
                setUndoAction(null);
                setToastMsg('');
                if (toastTimer.current) window.clearTimeout(toastTimer.current);
                fn();
              }}
              className="shrink-0 font-semibold text-amber-300 dark:text-indigo-600 hover:underline cursor-pointer"
            >
              {undoAction.label}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
