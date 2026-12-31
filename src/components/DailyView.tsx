import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  GripVertical,
  Image as ImageIcon,
  Plus,
  Sparkles,
  Star,
  Upload,
  X,
} from 'lucide-react';
import type {
  ActiveFocusTask,
  DailyTask,
  GoogleRawEvent,
  HabitItem,
  HabitLegendItem,
  RibbonBookmark,
  RibbonHighlightTarget,
  StoreState,
} from '../types';
import { getSeriesMatches, type TaskSeriesScope } from '../utils/taskSeries';
import { GOOGLE_EVENT_BLOCK_STYLE, getDomainBlockStyle } from '../utils/domainStyle';
import { RecurringScopeBar } from './RecurringScopeBar';
import {
  P2,
  PASTEL_SWATCHES,
  T0,
  addDays,
  dm,
  dmFull,
  dstr,
  getHabitLegend,
  getLogEffect,
  mon,
  normalizeLogStatusId,
  parseTask,
  tSort,
} from '../utils/date';
import { playTickSound, type WeeklyFocusStore } from '../utils/extras';
import {
  QUADRANT_STYLES,
  isoWeekKey,
  type WeeklyPlanningNotesStore,
} from '../utils/weeklyPlanning';
import { resolveDailyTaskBreadcrumbs, type CrossTierJumpTarget } from '../utils/navigation';
import {
  AreaDot,
  GooglePill,
  ParentBreadcrumb,
  SegmentedProgressBar,
} from './UiShared';
import {
  getGoogleColorMeta,
  getOverrideColorId,
  hexToRgba,
  loadCalendarEventColors,
  saveCalendarEventColors,
} from '../utils/calendarColors';
import { MoodTrackerSection } from './MoodTrackerSection';
import {
  buildMoodColorBackground,
  formatMoodLabel,
  getEffectiveMoodForDate,
  isLightHexColor,
  isMoodHabit,
  type MoodStore,
} from '../utils/mood';
import { formatBackupDateDMY } from '../utils/backup';
import { getAreaColorSpec, getVisionForYear } from '../utils/storage';
import {
  cacheGoogleEventsForDate,
  gFetch,
  gRecordLastSync,
  gValid,
  getCachedGoogleEventsForDate,
  recordGoogleEmailFromEventsResponse,
} from '../utils/googleCalendar';
import type { YearlyGoalsExtrasStore } from '../utils/planningExtras';
import { lookupFamiliarTaskSchedule } from '../utils/smartAutomation';
import { clearDraft, readDraft, writeDraft } from '../utils/drafts';

interface DailyViewProps {
  store: StoreState;
  activeYear: number;
  onChangeActiveYear?: (year: number) => void;
  activeMonth: number;
  gStatusTick: number;
  busySyncIds: Set<string>;
  rewardPoints: number;
  soundEnabled: boolean;
  pinnedHabitIds: string[];
  onlyPinnedHabits: boolean;
  weeklyFocusStore: WeeklyFocusStore;
  weeklyPlanningNotes?: WeeklyPlanningNotesStore;
  yearlyExtras?: YearlyGoalsExtrasStore;
  onUpdateBiggestGoal?: (weekKey: string, text: string) => void;
  activeRecurringCount?: number;
  hasWeeklyReview?: boolean;
  eventColors?: Record<string, string>;
  onOpenSettings: () => void;
  onReconnectGoogle?: () => void;
  onOpenRewards: () => void;
  onOpenRecurringModal?: () => void;
  onOpenWeeklyReview?: (weekStart: string) => void;
  onOpenMorningPlan?: () => void;
  onAddDailyTask: (
    date: string,
    rawText: string,
    areaId: string,
    schedule?: { startTime?: string; durationMinutes?: number; manualArea?: boolean }
  ) => void;
  onScheduleDailyTask?: (
    taskId: string,
    startTime: string | null,
    durationMinutes?: number,
    scope?: TaskSeriesScope
  ) => void;
  onScheduleDailyTasksBatch?: (
    assignments: Array<{ taskId: string; startTime: string; durationMinutes: number }>
  ) => void;
  onUpdateDailyTask?: (id: string, rawText: string, scope?: TaskSeriesScope) => void;
  onUpdateDailyTaskArea?: (id: string, areaId: string, scope?: TaskSeriesScope) => void;
  onReorderDailyTasks?: (date: string, orderedIds: string[]) => void;
  onUpdateTaskBlockColor?: (taskId: string, color: string | null) => void;
  onSetCalendarEventColor?: (eventId: string, color: string | null) => void;
  onAddSubtask?: (taskId: string, text: string) => void;
  onToggleSubtask?: (taskId: string, subtaskId: string) => void;
  onDeleteSubtask?: (taskId: string, subtaskId: string) => void;
  onTickDailyTask: (id: string) => void;
  onToggleMit: (id: string) => void;
  onToggleStarredToday?: (id: string) => void;
  onDeleteDailyTask: (id: string, scope?: TaskSeriesScope) => void;
  onMoveDailyTaskDate: (
    taskId: string,
    targetDate: string,
    opts?: { clearTime?: boolean }
  ) => void;
  onMoveOverdueToToday: (fromDate?: string) => void;
  onMoveTodayPendingToTomorrow: () => void;
  onRetrySync: (id: string) => void;
  onAddHabit: (name: string) => void;
  onTickHabit: (id: string, date: string) => void;
  onSetHabitLog?: (habitId: string, date: string, statusId: string | null) => void;
  onUpdateHabit?: (habitId: string, patch: Partial<HabitItem>) => void;
  onCreateMoodHabit?: (firstOption: HabitLegendItem) => void;
  onRenameHabit: (id: string, name: string) => void;
  onDeleteHabit: (id: string) => void;
  onTogglePinHabit: (id: string) => void;
  onToggleOnlyPinned: () => void;
  onAddWeeklyFocusGoal: (weekStart: string, text: string) => void;
  onToggleWeeklyFocusGoal: (weekStart: string, goalId: string) => void;
  onDeleteWeeklyFocusGoal: (weekStart: string, goalId: string) => void;
  onLinkTaskWeeklyGoal: (taskId: string, goalId: string | null) => void;
  onUpdateReflection: (date: string, text: string) => void;
  onExportFullJson?: () => void;
  onImportFullJson?: (file: File) => void;
  lastBackupAt?: string | null;
  moodStore?: MoodStore;
  onUpdateMoodNote?: (date: string, note: string) => void;
  activeFocusTask?: ActiveFocusTask | null;
  onPinFocusTask?: (task: ActiveFocusTask) => void;
  onJumpToParent?: (target: Omit<CrossTierJumpTarget, 'nonce'>) => void;
  onOpenHabitTracker?: () => void;
  ritualAvatar?: string;
  onChangeRitualAvatar?: (img: string) => void;
  initialDateTarget?: { date: string; nonce: number } | null;
  onSelectedDateChange?: (date: string) => void;
  ribbonBookmark?: RibbonBookmark | null;
  onToggleRibbonBookmark?: (next: RibbonBookmark) => void;
  ribbonHighlightTarget?: RibbonHighlightTarget | null;
  onToast: (msg: string) => void;
}

const WEEKDAY_VN_LOWER = ['Chủ nhật', 'Thứ hai', 'Thứ ba', 'Thứ tư', 'Thứ năm', 'Thứ sáu', 'Thứ bảy'];
const HOURS = Array.from({ length: 18 }, (_, i) => i + 6); // 06:00 -> 23:00

const getWeekdayLabel = (dateStr: string): string => {
  const [y, m, d] = dateStr.split('-').map((n) => parseInt(n, 10));
  const dt = new Date(y, (m || 1) - 1, d || 1);
  return WEEKDAY_VN_LOWER[dt.getDay()] || '';
};

const ceilTo30 = (mins: number): number => Math.ceil(mins / 30) * 30;

const mergeIntervals = (raw: Array<[number, number]>): Array<[number, number]> => {
  const valid = raw
    .filter(([s, e]) => Number.isFinite(s) && Number.isFinite(e) && e > s)
    .sort((a, b) => a[0] - b[0]);
  const out: Array<[number, number]> = [];
  for (const [s, e] of valid) {
    const last = out[out.length - 1];
    if (!last || s > last[1]) {
      out.push([s, e]);
    } else if (e > last[1]) {
      last[1] = e;
    }
  }
  return out;
};

const formatFreeHours = (mins: number): string => {
  const safe = Math.max(0, mins);
  const hours = Math.round((safe / 60) * 10) / 10;
  return Number.isInteger(hours) ? String(hours) : hours.toFixed(1);
};

const HOUR_HEIGHT = 48; // 48px/giờ => khe 30p = 24px, nấc 15p = 12px
const HALF_HOUR_HEIGHT = HOUR_HEIGHT / 2; // 24px
const MIN_BLOCK_HEIGHT = 24; // Đảm bảo mọi khối ngắn <=25p hiện trọn 1 dòng chữ
const TIMELINE_START_MINS = 6 * 60; // 360
const TIMELINE_END_MINS = 24 * 60; // 1440
const PX_PER_MIN = HOUR_HEIGHT / 60;
const TIME_COL_WIDTH = 90;

interface TimelineLayoutEntry {
  key: string;
  start: number;
  end: number;
}

const computeTimelineLanes = (
  entries: TimelineLayoutEntry[]
): Map<string, { col: number; totalCols: number }> => {
  const result = new Map<string, { col: number; totalCols: number }>();
  if (entries.length === 0) return result;

  const sorted = [...entries].sort((a, b) => {
    if (a.start !== b.start) return a.start - b.start;
    return b.end - b.start - (a.end - a.start);
  });

  // Partition into clusters that truly overlap (a.start < b.end && b.start < a.end)
  const clusters: TimelineLayoutEntry[][] = [];
  let currentCluster: TimelineLayoutEntry[] = [];
  let clusterMaxEnd = -Infinity;

  for (const item of sorted) {
    if (currentCluster.length === 0 || item.start < clusterMaxEnd) {
      currentCluster.push(item);
      if (item.end > clusterMaxEnd) clusterMaxEnd = item.end;
    } else {
      clusters.push(currentCluster);
      currentCluster = [item];
      clusterMaxEnd = item.end;
    }
  }
  if (currentCluster.length > 0) clusters.push(currentCluster);

  for (const cluster of clusters) {
    const colEnds: number[] = [];
    const assignments: Array<{ key: string; col: number }> = [];

    for (const item of cluster) {
      let placedCol = -1;
      for (let i = 0; i < colEnds.length; i++) {
        // Strict <= lets adjacent blocks (e.g. 10:00–10:15 and 10:15–11:30) reuse the same column
        if (colEnds[i] <= item.start) {
          placedCol = i;
          break;
        }
      }
      if (placedCol === -1) {
        placedCol = colEnds.length;
        colEnds.push(item.end);
      } else {
        colEnds[placedCol] = item.end;
      }
      assignments.push({ key: item.key, col: placedCol });
    }

    const totalCols = Math.max(1, colEnds.length);
    for (const a of assignments) {
      result.set(a.key, { col: a.col, totalCols });
    }
  }

  return result;
};

const getHabitOptionScore = (item: HabitLegendItem): number => {
  const rawEff = String(item.effect ?? '').trim().toLowerCase();
  if (rawEff === 'add') return 1;
  if (rawEff === 'half') return 0.5;
  if (rawEff === 'freeze' || rawEff === 'none') return 0;
  if (rawEff === 'neg_half') return -0.5;
  if (rawEff === 'neg_one') return -1;
  if (typeof item.points === 'number' && Number.isFinite(item.points)) return item.points;
  if (item.id === 'done') return 1;
  if (item.id === 'min') return 0.5;
  if (item.id === 'rest') return 0;
  return 0;
};

const formatOptionScoreTag = (score: number): string => {
  if (score >= 1) return '+1đ';
  if (score > 0) return '+0.5đ';
  if (score <= -1) return '-1đ';
  if (score < 0) return '-0.5đ';
  return '0đ';
};

const parseTimeToMinutes = (val?: string | Date | null): number | null => {
  if (val === undefined || val === null) return null;
  if (val instanceof Date) {
    if (Number.isNaN(val.getTime())) return null;
    return val.getHours() * 60 + val.getMinutes();
  }
  const s = String(val).trim();
  if (!s) return null;
  // ISO datetime string from Google Calendar (e.g. "2026-12-27T07:30:00+07:00")
  if (s.includes('T')) {
    const d = new Date(s);
    if (Number.isNaN(d.getTime())) return null;
    return d.getHours() * 60 + d.getMinutes();
  }
  // Supports "07:30", "7:30", "7h30", "7h", "7H15"
  const m = s.match(/^(\d{1,2})\s*[:hH]\s*(\d{1,2})?$/);
  if (!m) return null;
  const h = parseInt(m[1], 10);
  const min = m[2] !== undefined ? parseInt(m[2], 10) : 0;
  if (!Number.isFinite(h) || !Number.isFinite(min) || h < 0 || h > 24 || min < 0 || min > 59) {
    return null;
  }
  if (h === 24 && min > 0) return null;
  return h * 60 + min;
};

const toMinutes = (hhmm?: string): number | null => parseTimeToMinutes(hhmm);

const formatHMFromMinutes = (mins: number): string => {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, mins));
  return `${P2(Math.floor(clamped / 60))}:${P2(clamped % 60)}`;
};

const getTaskStart = (t: DailyTask): string => t.startTime || t.start || '';

const getTaskDuration = (t: DailyTask): number => {
  if (typeof t.durationMinutes === 'number' && t.durationMinutes > 0) return t.durationMinutes;
  const sm = toMinutes(t.startTime || t.start);
  const em = toMinutes(t.end);
  if (sm !== null && em !== null && em > sm) return em - sm;
  return 45;
};

const getTaskEnd = (t: DailyTask): string => {
  if (t.end && !t.startTime) return t.end;
  const sm = toMinutes(getTaskStart(t));
  if (sm === null) return t.end || '';
  return formatHMFromMinutes(sm + getTaskDuration(t));
};

interface DayCalendarEvent {
  id: string;
  title: string;
  allDay: boolean;
  start?: string;
  end?: string;
  startMinutes?: number;
  endMinutes?: number;
  hour: number;
  colorHex: string;
  darkText: boolean;
  colorName: string;
  customColorHex?: string;
  htmlLink?: string;
  location?: string;
}


const EN_STUDY_KEYWORDS = [
  'ielts',
  'speaking',
  'listening',
  'reading',
  'writing',
  'english',
  'vocab',
  'read',
];
const ZH_STUDY_KEYWORDS = ['hsk', 'hanzi', 'chinese'];

function classifyLanguageStudyGroup(title: string): 'en' | 'zh' | null {
  const lower = (title || '').toLowerCase();
  if (!lower.trim()) return null;
  if (ZH_STUDY_KEYWORDS.some((kw) => lower.includes(kw))) return 'zh';
  if (EN_STUDY_KEYWORDS.some((kw) => lower.includes(kw))) return 'en';
  return null;
}

export const DailyView: React.FC<DailyViewProps> = ({
  store,
  activeYear,
  onChangeActiveYear,
  gStatusTick,
  busySyncIds,
  rewardPoints,
  soundEnabled,
  weeklyFocusStore,
  weeklyPlanningNotes,
  yearlyExtras,
  onUpdateBiggestGoal,
  activeRecurringCount = 0,
  hasWeeklyReview = false,
  eventColors,
  onOpenSettings,
  onReconnectGoogle,
  onOpenRewards,
  onOpenRecurringModal,
  onOpenWeeklyReview,
  onOpenMorningPlan,
  onAddDailyTask,
  onScheduleDailyTask,
  onUpdateDailyTask,
  onUpdateDailyTaskArea,
  onReorderDailyTasks,
  onUpdateTaskBlockColor,
  onSetCalendarEventColor,
  onAddSubtask,
  onToggleSubtask,
  onDeleteSubtask,
  onTickDailyTask,
  onToggleMit,
  onToggleStarredToday,
  onDeleteDailyTask,
  onMoveDailyTaskDate,
  onMoveOverdueToToday,
  onMoveTodayPendingToTomorrow,
  onRetrySync,
  onSetHabitLog,
  onUpdateHabit,
  onCreateMoodHabit,
  onTickHabit,
  onAddWeeklyFocusGoal,
  onToggleWeeklyFocusGoal,
  onDeleteWeeklyFocusGoal,
  onLinkTaskWeeklyGoal,
  onUpdateReflection,
  onExportFullJson,
  onImportFullJson,
  lastBackupAt,
  moodStore,
  onUpdateMoodNote,
  activeFocusTask,
  onPinFocusTask,
  onJumpToParent,
  onOpenHabitTracker,
  ritualAvatar = '',
  onChangeRitualAvatar,
  initialDateTarget,
  onSelectedDateChange,
  ribbonBookmark,
  onToggleRibbonBookmark,
  ribbonHighlightTarget,
  onToast,
}) => {
  const today = T0();
  const [selectedDate, setSelectedDate] = useState<string>(() =>
    initialDateTarget?.date || today
  );
  useEffect(() => {
    if (initialDateTarget?.date) {
      setSelectedDate(initialDateTarget.date);
    }
  }, [initialDateTarget?.nonce, initialDateTarget?.date]);
  useEffect(() => {
    onSelectedDateChange?.(selectedDate);
  }, [selectedDate, onSelectedDateChange]);
  const [selArea, setSelArea] = useState<string>(() => store.areas[0]?.id || 'work');
  const [hasManualArea, setHasManualArea] = useState<boolean>(false);
  const [newTaskInput, setNewTaskInput] = useState<string>(() =>
    readDraft(`draft:dailyTask:${initialDateTarget?.date || today}`)
  );
  const [reflectionDraft, setReflectionDraft] = useState<string>(() => {
    const initDate = initialDateTarget?.date || today;
    return readDraft(`draft:reflection:${initDate}`) || store.refl[initDate] || '';
  });
  const [onlyUnscheduled, setOnlyUnscheduled] = useState<boolean>(false);
  const collapseEmptyHours = false;
  const [activeSlotTime, setActiveSlotTime] = useState<string | null>(null);
  const [slotInput, setSlotInput] = useState<string>('');
  const slotInputRef = useRef<HTMLInputElement | null>(null);
  const [hoveredTaskId, setHoveredTaskId] = useState<string | null>(null);
  const [overdueExpanded, setOverdueExpanded] = useState<boolean>(false);
  const [draggingTaskId, setDraggingTaskId] = useState<string | null>(null);
  const draggingTaskIdRef = useRef<string | null>(null);
  const [dragOverSlotTime, setDragOverSlotTime] = useState<string | null>(null);
  const [dragOverTask, setDragOverTask] = useState<{ id: string; edge: 'top' | 'bottom' } | null>(null);
  const [hoveredHalfSlot, setHoveredHalfSlot] = useState<string | null>(null);

  // Local calendar event colors map (loaded from localStorage key calendarEventColors)
  const [localEventColors, setLocalEventColors] = useState<Record<string, string>>(() =>
    loadCalendarEventColors()
  );
  // Color Picker Popover state for individual blocks on timeline
  const [colorPickerTarget, setColorPickerTarget] = useState<{
    type: 'google' | 'task';
    id: string;
    x: number;
    y: number;
    currentColor: string;
  } | null>(null);
  const colorPickerRef = useRef<HTMLDivElement | null>(null);

  const [toolsMenuOpen, setToolsMenuOpen] = useState<boolean>(false);
  const [avatarPickerOpen, setAvatarPickerOpen] = useState<boolean>(false);
  const [weeklySummaryOpen, setWeeklySummaryOpen] = useState<boolean>(false);
  const [closeDayOpen, setCloseDayOpen] = useState<boolean>(false);
  const [editingBiggestGoal, setEditingBiggestGoal] = useState<boolean>(false);
  const [biggestGoalDraft, setBiggestGoalDraft] = useState<string>('');
  const [addingWeeklyGoal, setAddingWeeklyGoal] = useState<boolean>(false);
  const [newWeeklyGoalText, setNewWeeklyGoalText] = useState<string>('');
  const [editingTaskId, setEditingTaskId] = useState<string | null>(null);
  const [editTaskValue, setEditTaskValue] = useState<string>('');
  const [expandedSubtasksTaskId, setExpandedSubtasksTaskId] = useState<string | null>(null);
  const [subtaskInputs, setSubtaskInputs] = useState<Record<string, string>>({});
  const [openGoalPickerTaskId, setOpenGoalPickerTaskId] = useState<string | null>(null);
  const [bouncedKeys, setBouncedKeys] = useState<Record<string, boolean>>({});
  const [pendingDoneIds, setPendingDoneIds] = useState<Record<string, number>>({});
  const [doneSectionOpen, setDoneSectionOpen] = useState<boolean>(false);
  const [hoveredHabitId, setHoveredHabitId] = useState<string | null>(null);
  const [openHabitPickerId, setOpenHabitPickerId] = useState<string | null>(null);
  const habitPickerContainerRef = useRef<HTMLDivElement | null>(null);
  const timelineScrollRef = useRef<HTMLDivElement | null>(null);
  const lastAutoScrollKeyRef = useRef<string>('');
  const completingTimersRef = useRef<Record<string, number>>({});
  const [diceSpinDeg, setDiceSpinDeg] = useState<number>(0);
  const [diceHighlightedTaskId, setDiceHighlightedTaskId] = useState<string | null>(null);
  const diceHighlightTimerRef = useRef<number | null>(null);
  const lastDicePickedIdRef = useRef<string | null>(null);
  const [copiedFreeSlots, setCopiedFreeSlots] = useState<boolean>(false);
  const copiedFreeSlotsTimerRef = useRef<number | null>(null);

  // Timeline task bottom-edge resize state (Pointer Events, 15-minute snap)
  const [resizingTask, setResizingTask] = useState<{
    taskId: string;
    startY: number;
    startMins: number;
    startStr: string;
    baseDuration: number;
    previewDuration: number;
    maxDuration: number;
  } | null>(null);
  const resizingTaskRef = useRef<{
    taskId: string;
    startY: number;
    startMins: number;
    startStr: string;
    baseDuration: number;
    previewDuration: number;
    maxDuration: number;
  } | null>(null);
  const onScheduleDailyTaskRef = useRef(onScheduleDailyTask);
  onScheduleDailyTaskRef.current = onScheduleDailyTask;
  const storeDailyRef = useRef(store.daily);
  storeDailyRef.current = store.daily;

  const [pendingScope, setPendingScope] = useState<{
    taskId: string;
    source: 'list' | 'timeline';
    kind: 'edit' | 'area' | 'schedule' | 'delete';
    actionLabel: string;
    tone?: 'default' | 'danger';
    rawText?: string;
    areaId?: string;
    startTime?: string | null;
    durationMinutes?: number;
    futureCount: number;
    totalCount: number;
  } | null>(null);

  const requestDailyEdit = (task: DailyTask, rawText: string) => {
    const matches = getSeriesMatches(store.daily, task);
    if (matches.count >= 2) {
      setPendingScope({
        taskId: task.id,
        source: 'list',
        kind: 'edit',
        actionLabel: 'Áp dụng thay đổi',
        rawText,
        futureCount: matches.future.length,
        totalCount: matches.count,
      });
    } else {
      onUpdateDailyTask?.(task.id, rawText, 'single');
    }
  };

  const requestDailyArea = (task: DailyTask, nextAreaId: string, source: 'list' | 'timeline') => {
    const matches = getSeriesMatches(store.daily, task);
    if (matches.count >= 2) {
      const areaName = store.areas.find((a) => a.id === nextAreaId)?.n || 'lĩnh vực mới';
      setPendingScope({
        taskId: task.id,
        source,
        kind: 'area',
        actionLabel: `Đổi → ${areaName}`,
        areaId: nextAreaId,
        futureCount: matches.future.length,
        totalCount: matches.count,
      });
    } else {
      onUpdateDailyTaskArea?.(task.id, nextAreaId, 'single');
    }
  };

  const requestDailySchedule = (
    taskId: string,
    startTime: string | null,
    durationMinutes: number | undefined,
    source: 'list' | 'timeline'
  ) => {
    const task = storeDailyRef.current.find((x) => x.id === taskId);
    if (!task) {
      onScheduleDailyTaskRef.current?.(taskId, startTime, durationMinutes, 'single');
      return;
    }
    const matches = getSeriesMatches(storeDailyRef.current, task);
    if (matches.count >= 2) {
      setPendingScope({
        taskId,
        source,
        kind: 'schedule',
        actionLabel: startTime ? `Đổi giờ → ${startTime}` : 'Gỡ khung giờ',
        tone: startTime ? 'default' : 'danger',
        startTime,
        durationMinutes,
        futureCount: matches.future.length,
        totalCount: matches.count,
      });
    } else {
      onScheduleDailyTaskRef.current?.(taskId, startTime, durationMinutes, 'single');
    }
  };

  const requestDailyDelete = (task: DailyTask, source: 'list' | 'timeline' = 'list') => {
    const matches = getSeriesMatches(store.daily, task);
    if (matches.count >= 2) {
      setPendingScope({
        taskId: task.id,
        source,
        kind: 'delete',
        actionLabel: 'Xóa buổi lặp lại',
        tone: 'danger',
        futureCount: matches.future.length,
        totalCount: matches.count,
      });
    } else {
      onDeleteDailyTask(task.id, 'single');
    }
  };

  const confirmPendingScope = (scope: TaskSeriesScope) => {
    if (!pendingScope) return;
    const act = pendingScope;
    setPendingScope(null);
    if (act.kind === 'edit' && act.rawText !== undefined) {
      onUpdateDailyTask?.(act.taskId, act.rawText, scope);
    } else if (act.kind === 'area' && act.areaId) {
      onUpdateDailyTaskArea?.(act.taskId, act.areaId, scope);
    } else if (act.kind === 'schedule') {
      onScheduleDailyTask?.(act.taskId, act.startTime ?? null, act.durationMinutes, scope);
    } else if (act.kind === 'delete') {
      onDeleteDailyTask(act.taskId, scope);
    }
  };

  useEffect(() => {
    if (!resizingTask) return;
    const prevUserSelect = document.body.style.userSelect;
    const prevCursor = document.body.style.cursor;
    document.body.style.userSelect = 'none';
    document.body.style.cursor = 'ns-resize';

    const handlePointerMove = (e: PointerEvent) => {
      const cur = resizingTaskRef.current;
      if (!cur) return;
      const deltaPx = e.clientY - cur.startY;
      // 48px per hour => 12px per 15-minute snap step
      const deltaSteps = Math.round(deltaPx / (HOUR_HEIGHT / 4));
      const nextDur = Math.max(
        15,
        Math.min(cur.maxDuration, cur.baseDuration + deltaSteps * 15)
      );
      if (nextDur !== cur.previewDuration) {
        const updated = { ...cur, previewDuration: nextDur };
        resizingTaskRef.current = updated;
        setResizingTask(updated);
      }
    };

    const finishResize = () => {
      const cur = resizingTaskRef.current;
      resizingTaskRef.current = null;
      setResizingTask(null);
      if (cur && cur.previewDuration !== cur.baseDuration) {
        requestDailySchedule(cur.taskId, cur.startStr, cur.previewDuration, 'timeline');
      }
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', finishResize);
    window.addEventListener('pointercancel', finishResize);
    return () => {
      document.body.style.userSelect = prevUserSelect;
      document.body.style.cursor = prevCursor;
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', finishResize);
      window.removeEventListener('pointercancel', finishResize);
    };
  }, [resizingTask?.taskId]);

  useEffect(() => {
    const timers = completingTimersRef.current;
    return () => {
      Object.values(timers).forEach((tid) => window.clearTimeout(tid));
      if (diceHighlightTimerRef.current !== null) {
        window.clearTimeout(diceHighlightTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!ribbonHighlightTarget || ribbonHighlightTarget.dateKey !== selectedDate) return;
    if (ribbonHighlightTarget.type === 'task') {
      const targetTask = store.daily.find((x) => x.id === ribbonHighlightTarget.targetId);
      if (targetTask?.done) {
        setDoneSectionOpen(true);
      }
      if (targetTask && (targetTask.done || getTaskStart(targetTask))) {
        setOnlyUnscheduled(false);
      }
    }
    const attrVal =
      ribbonHighlightTarget.type === 'reflection'
        ? `reflection:${ribbonHighlightTarget.dateKey}`
        : `task:${ribbonHighlightTarget.targetId}`;
    const tid = window.setTimeout(() => {
      const el = document.querySelector(`[data-ribbon-target="${attrVal}"]`);
      if (el instanceof HTMLElement) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }, 90);
    return () => window.clearTimeout(tid);
  }, [ribbonHighlightTarget, selectedDate, store.daily]);

  useEffect(() => {
    setNewTaskInput(readDraft(`draft:dailyTask:${selectedDate}`));
  }, [selectedDate]);

  useEffect(() => {
    const savedDraft = readDraft(`draft:reflection:${selectedDate}`);
    setReflectionDraft(savedDraft || store.refl[selectedDate] || '');
  }, [selectedDate, store.refl]);

  const handleToggleTaskWithAnim = (d: DailyTask) => {
    const prevTimer = completingTimersRef.current[d.id];
    if (prevTimer) {
      window.clearTimeout(prevTimer);
      delete completingTimersRef.current[d.id];
    }

    if (!d.done) {
      triggerBounce(`task-${d.id}`);
      playTickSound(soundEnabled, 'tick');
      onTickDailyTask(d.id);
      const tid = window.setTimeout(() => {
        delete completingTimersRef.current[d.id];
        setPendingDoneIds((prev) => {
          if (prev[d.id] === undefined) return prev;
          const next = { ...prev };
          delete next[d.id];
          return next;
        });
      }, 1200);
      completingTimersRef.current[d.id] = tid;
      setPendingDoneIds((prev) => ({ ...prev, [d.id]: tid }));
    } else {
      setPendingDoneIds((prev) => {
        if (prev[d.id] === undefined) return prev;
        const next = { ...prev };
        delete next[d.id];
        return next;
      });
      onTickDailyTask(d.id);
    }
  };

  // Live current time indicator (updates every 60s)
  const [nowTick, setNowTick] = useState<number>(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNowTick(Date.now()), 60_000);
    return () => window.clearInterval(id);
  }, []);

  // Google Calendar real events for the single selected day (always hydrated from localStorage cache)
  const [gEventsRaw, setGEventsRaw] = useState<GoogleRawEvent[]>(() =>
    getCachedGoogleEventsForDate(selectedDate)
  );
  const [gLoading, setGLoading] = useState<boolean>(false);
  const fetchReqIdRef = useRef<number>(0);

  useEffect(() => {
    const reqId = ++fetchReqIdRef.current;
    const cached = getCachedGoogleEventsForDate(selectedDate);
    setGEventsRaw(cached);

    // Strictly skip network fetch when token is missing or expired (NEVER auto-open popup)
    if (!gValid()) {
      setGLoading(false);
      return;
    }

    const twoDaysLater = addDays(selectedDate, 2);
    setGLoading(true);
    const q = `?singleEvents=true&orderBy=startTime&maxResults=120&timeMin=${encodeURIComponent(
      new Date(`${selectedDate}T00:00:00`).toISOString()
    )}&timeMax=${encodeURIComponent(new Date(`${twoDaysLater}T00:00:00`).toISOString())}`;

    gFetch('GET', `/calendars/primary/events${q}`)
      .then(async (res) => {
        if (res.status === 401) return;
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const json = (await res.json()) as { items?: GoogleRawEvent[] };
        if (fetchReqIdRef.current !== reqId) return;
        recordGoogleEmailFromEventsResponse(json);
        const loadedItems = json.items || [];
        cacheGoogleEventsForDate(selectedDate, loadedItems);
        setGEventsRaw(loadedItems);
        gRecordLastSync();
      })
      .catch(() => {
        // Keep cached Google events visible on expiry/offline/error
      })
      .finally(() => {
        if (fetchReqIdRef.current === reqId) setGLoading(false);
      });
  }, [selectedDate, gStatusTick]);

  const toolsMenuRef = useRef<HTMLDivElement | null>(null);
  const avatarPickerRef = useRef<HTMLDivElement | null>(null);
  const restoreInputRef = useRef<HTMLInputElement | null>(null);
  const lastAddRef = useRef<{ k: string; t: number }>({ k: '', t: 0 });

  useEffect(() => {
    setEditingBiggestGoal(false);
    setActiveSlotTime(null);
    setSlotInput('');
    setDoneSectionOpen(false);
  }, [selectedDate]);

  useEffect(() => {
    const handleDocClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (toolsMenuRef.current && target && !toolsMenuRef.current.contains(target)) {
        setToolsMenuOpen(false);
      }
      if (avatarPickerRef.current && target && !avatarPickerRef.current.contains(target)) {
        setAvatarPickerOpen(false);
      }
      if (habitPickerContainerRef.current && target && !habitPickerContainerRef.current.contains(target)) {
        setOpenHabitPickerId(null);
      }
      if (target && !target.closest('[data-timeline-popover="1"]') && !target.closest('[data-timeline-slot="1"]')) {
        setActiveSlotTime(null);
      }
    };
    const handleDocKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setToolsMenuOpen(false);
        setAvatarPickerOpen(false);
        setActiveSlotTime(null);
        setOpenGoalPickerTaskId(null);
        setEditingTaskId(null);
        setColorPickerTarget(null);
        setOpenHabitPickerId(null);
      }
    };
    const handleGlobalEnd = () => {
      draggingTaskIdRef.current = null;
      setDraggingTaskId(null);
      setDragOverSlotTime(null);
      setDragOverTask(null);
    };
    document.addEventListener('mousedown', handleDocClick);
    document.addEventListener('keydown', handleDocKey);
    window.addEventListener('dragend', handleGlobalEnd);
    return () => {
      document.removeEventListener('mousedown', handleDocClick);
      document.removeEventListener('keydown', handleDocKey);
      window.removeEventListener('dragend', handleGlobalEnd);
    };
  }, []);

  useEffect(() => {
    if (eventColors) {
      setLocalEventColors((prev) => ({ ...prev, ...eventColors }));
    }
  }, [eventColors]);

  useEffect(() => {
    if (!colorPickerTarget) return;
    const handleDocPointer = (e: MouseEvent) => {
      if (colorPickerRef.current && !colorPickerRef.current.contains(e.target as Node)) {
        setColorPickerTarget(null);
      }
    };
    document.addEventListener('mousedown', handleDocPointer);
    return () => {
      document.removeEventListener('mousedown', handleDocPointer);
    };
  }, [colorPickerTarget]);

  const handleSetGoogleColor = (eventId: string, hexColor: string | null) => {
    const current = loadCalendarEventColors();
    const next = { ...current };
    if (hexColor) {
      next[eventId] = hexColor;
    } else {
      delete next[eventId];
    }
    saveCalendarEventColors(next);
    setLocalEventColors(next);
    onSetCalendarEventColor?.(eventId, hexColor);
  };

  const handleSetTaskColor = (taskId: string, hexColor: string | null) => {
    onUpdateTaskBlockColor?.(taskId, hexColor);
  };

  const openColorPicker = (
    e: React.MouseEvent,
    type: 'google' | 'task',
    id: string,
    currentColor: string
  ) => {
    e.stopPropagation();
    if (colorPickerTarget?.id === id) {
      setColorPickerTarget(null);
      return;
    }
    const rect = e.currentTarget.getBoundingClientRect();
    setColorPickerTarget({
      type,
      id,
      x: rect.right + 4,
      y: rect.top - 6,
      currentColor,
    });
  };

  const handleSelectColor = (hex: string) => {
    if (!colorPickerTarget) return;
    if (colorPickerTarget.type === 'google') {
      handleSetGoogleColor(colorPickerTarget.id, hex);
    } else {
      handleSetTaskColor(colorPickerTarget.id, hex);
    }
    setColorPickerTarget(null);
  };

  const handleResetColor = () => {
    if (!colorPickerTarget) return;
    if (colorPickerTarget.type === 'google') {
      handleSetGoogleColor(colorPickerTarget.id, null);
    } else {
      handleSetTaskColor(colorPickerTarget.id, null);
    }
    setColorPickerTarget(null);
  };

  const triggerBounce = (key: string) => {
    setBouncedKeys((prev) => ({ ...prev, [key]: true }));
    window.setTimeout(() => {
      setBouncedKeys((prev) => {
        if (!prev[key]) return prev;
        const next = { ...prev };
        delete next[key];
        return next;
      });
    }, 320);
  };

  const activeArea = store.areas.some((a) => a.id === selArea)
    ? selArea
    : store.areas[0]?.id || 'work';
  const weekStart = mon(selectedDate);
  const weekKey = isoWeekKey(weekStart);
  const weekDays = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
  const biggestGoal = weeklyPlanningNotes?.[weekKey]?.biggestGoal ?? '';
  const weekGoals = weeklyFocusStore.byWeek[weekStart] || [];
  const overdueTasks = useMemo(
    () =>
      store.daily
        .filter((x) => !x.done && x.date < today)
        .sort((a, b) => a.date.localeCompare(b.date)),
    [store.daily, today]
  );
  const overdueCount = overdueTasks.length;
  const effectiveMoodStore = moodStore || { byDate: {} };
  const dayMood = getEffectiveMoodForDate(selectedDate, effectiveMoodStore, store.habits);

  const selectedYear = Number(selectedDate.slice(0, 4)) || activeYear;
  const visionForBoard = getVisionForYear(store, selectedYear).filter((v) => v.img && v.img.trim());
  const visionImages =
    visionForBoard.length > 0
      ? visionForBoard
      : getVisionForYear(store, activeYear).filter((v) => v.img && v.img.trim());
  const activeAvatarImg = ritualAvatar || visionImages[0]?.img || '';

  const dayTasks = useMemo(() => {
    return store.daily.filter((x) => x.date === selectedDate).sort(tSort);
  }, [store.daily, selectedDate]);

  const unscheduledTasks = useMemo(
    () => dayTasks.filter((t) => !getTaskStart(t) && !t.done),
    [dayTasks]
  );

  const todayTasks = store.daily.filter((x) => x.date === today);
  const todayDoneTasks = todayTasks.filter((x) => x.done);
  const todayPendingTasks = todayTasks.filter((x) => !x.done);
  const dayDoneCount = dayTasks.filter((x) => x.done).length;

  // Map scheduled tasks to every hour they touch (for collapsing empty hours) + flat list
  const { scheduledTasks, tasksByHour } = useMemo(() => {
    const map: Record<number, DailyTask[]> = {};
    const list: DailyTask[] = [];
    dayTasks.forEach((t) => {
      const st = getTaskStart(t);
      const mins = parseTimeToMinutes(st);
      if (mins === null) return;
      list.push(t);
      const endMins = mins + getTaskDuration(t);
      const startH = Math.max(6, Math.min(23, Math.floor(mins / 60)));
      const endH = Math.max(startH, Math.min(23, Math.floor(Math.max(mins, endMins - 1) / 60)));
      for (let h = startH; h <= endH; h++) {
        (map[h] = map[h] || []).push(t);
      }
    });
    return { scheduledTasks: list, tasksByHour: map };
  }, [dayTasks]);

  // Convert Google Calendar raw events for selectedDate (skip events already mirrored by a DailyTask googleEventId)
  const { allDayEvents, timedEvents, timedEventsByHour } = useMemo(() => {
    const allDay: DayCalendarEvent[] = [];
    const flatTimed: DayCalendarEvent[] = [];
    const byHour: Record<number, DayCalendarEvent[]> = {};
    const linkedGids = new Set(
      dayTasks.map((t) => t.googleEventId).filter((x): x is string => Boolean(x))
    );

    gEventsRaw.forEach((ev) => {
      if (ev.status === 'cancelled' || !ev.start) return;
      if (linkedGids.has(ev.id)) return;
      const customSaved =
        (localEventColors ? localEventColors[ev.id] : undefined) ||
        eventColors?.[ev.id] ||
        eventColors?.[`g_${ev.id}`];
      const isCustomHex = Boolean(customSaved && customSaved.startsWith('#'));
      const meta = getGoogleColorMeta(ev.colorId || customSaved);
      const colorHex = isCustomHex ? customSaved! : meta?.hex || '#6488B4';
      const darkText = meta ? Boolean(meta.darkText) : false;
      const colorName = meta?.name || 'Google Calendar';
      const title = ev.summary || '(Không có tiêu đề)';

      if (ev.start.date) {
        const endDate = ev.end?.date || addDays(ev.start.date, 1);
        if (selectedDate >= ev.start.date && selectedDate < endDate) {
          allDay.push({
            id: ev.id,
            title,
            allDay: true,
            hour: -1,
            colorHex,
            darkText,
            colorName,
            customColorHex: isCustomHex ? customSaved : undefined,
            htmlLink: ev.htmlLink,
            location: ev.location,
          });
        }
      } else if (ev.start.dateTime) {
        const s = new Date(ev.start.dateTime);
        const en = new Date(ev.end?.dateTime || ev.start.dateTime);
        if (dstr(s) !== selectedDate) return;
        const startMins = parseTimeToMinutes(s);
        if (startMins === null) return;
        let endMins =
          dstr(en) !== selectedDate && en.getTime() > s.getTime()
            ? TIMELINE_END_MINS
            : parseTimeToMinutes(en);
        if (endMins === null || endMins <= startMins) {
          endMins = Math.min(TIMELINE_END_MINS, startMins + 30);
        }
        const startHM = formatHMFromMinutes(startMins);
        const endHM = endMins >= TIMELINE_END_MINS ? '24:00' : formatHMFromMinutes(endMins);
        const startH = Math.max(6, Math.min(23, Math.floor(startMins / 60)));
        const endH = Math.max(startH, Math.min(23, Math.floor(Math.max(startMins, endMins - 1) / 60)));
        const calEvent: DayCalendarEvent = {
          id: ev.id,
          title,
          allDay: false,
          start: startHM,
          end: endHM,
          startMinutes: startMins,
          endMinutes: endMins,
          hour: startH,
          colorHex,
          darkText,
          colorName,
          customColorHex: isCustomHex ? customSaved : undefined,
          htmlLink: ev.htmlLink,
          location: ev.location,
        };
        flatTimed.push(calEvent);
        for (let h = startH; h <= endH; h++) {
          (byHour[h] = byHour[h] || []).push(calEvent);
        }
      }
    });

    flatTimed.sort((a, b) => (a.startMinutes ?? 0) - (b.startMinutes ?? 0));
    return { allDayEvents: allDay, timedEvents: flatTimed, timedEventsByHour: byHour };
  }, [gEventsRaw, dayTasks, selectedDate, eventColors, localEventColors]);

  // Habits (exclude duplicate Mood row while keeping historical data intact)
  const scoredHabits = useMemo(
    () => store.habits.filter((h) => !isMoodHabit(h)),
    [store.habits]
  );

  const dayHabitsDone = useMemo(() => {
    return scoredHabits.reduce((acc, h) => {
      const eff = getLogEffect(h, h.log?.[selectedDate]);
      return eff === 'add' || eff === 'half' ? acc + 1 : acc;
    }, 0);
  }, [scoredHabits, selectedDate]);

  const sleepWakeSuggestions = useMemo(() => {
    const yesterdayDate = addDays(selectedDate, -1);
    const yesterdayTasks = store.daily.filter((t) => t.date === yesterdayDate);
    const yesterdayCached = getCachedGoogleEventsForDate(yesterdayDate);

    let maxYesterdayEnd: number | null = null;
    const recordYesterdayEnd = (mins: number) => {
      if (maxYesterdayEnd === null || mins > maxYesterdayEnd) {
        maxYesterdayEnd = mins;
      }
    };

    yesterdayTasks.forEach((t) => {
      const st = getTaskStart(t);
      const sm = parseTimeToMinutes(st);
      if (sm === null) return;
      const explicitEnd = parseTimeToMinutes(getTaskEnd(t));
      let em = explicitEnd !== null ? explicitEnd : sm + getTaskDuration(t);
      if (explicitEnd !== null && explicitEnd < sm && explicitEnd <= 4 * 60) {
        em = explicitEnd + 24 * 60;
      }
      recordYesterdayEnd(em);
    });

    yesterdayCached.forEach((ev) => {
      if (ev.status === 'cancelled' || !ev.start?.dateTime) return;
      const s = new Date(ev.start.dateTime);
      if (Number.isNaN(s.getTime()) || dstr(s) !== yesterdayDate) return;
      const en = new Date(ev.end?.dateTime || ev.start.dateTime);
      if (Number.isNaN(en.getTime())) return;
      const endDate = dstr(en);
      if (endDate === yesterdayDate) {
        recordYesterdayEnd(en.getHours() * 60 + en.getMinutes());
      } else if (endDate > yesterdayDate) {
        recordYesterdayEnd(24 * 60 + en.getHours() * 60 + en.getMinutes());
      }
    });

    let bedScore: number | null = null;
    if (maxYesterdayEnd !== null) {
      if (maxYesterdayEnd <= 23 * 60) bedScore = 1;
      else if (maxYesterdayEnd <= 23 * 60 + 30) bedScore = 0.5;
      else if (maxYesterdayEnd <= 24 * 60) bedScore = 0;
      else if (maxYesterdayEnd <= 24 * 60 + 30) bedScore = -0.5;
      else bedScore = -1;
    }

    let minTodayStart: number | null = null;
    const recordTodayStart = (mins: number) => {
      if (minTodayStart === null || mins < minTodayStart) {
        minTodayStart = mins;
      }
    };

    dayTasks.forEach((t) => {
      const sm = parseTimeToMinutes(getTaskStart(t));
      if (sm !== null) recordTodayStart(sm);
    });
    timedEvents.forEach((ev) => {
      const sm = ev.startMinutes ?? parseTimeToMinutes(ev.start);
      if (sm !== null) recordTodayStart(sm);
    });

    let wakeScore: number | null = null;
    if (minTodayStart !== null) {
      if (minTodayStart <= 7 * 60) wakeScore = 1;
      else if (minTodayStart <= 7 * 60 + 30) wakeScore = 0.5;
      else if (minTodayStart <= 8 * 60) wakeScore = 0;
      else if (minTodayStart <= 8 * 60 + 30) wakeScore = -0.5;
      else wakeScore = -1;
    }

    return { bedScore, wakeScore };
  }, [selectedDate, store.daily, dayTasks, timedEvents, gStatusTick]);

  // Current time marker calculation
  const nowDate = new Date(nowTick);
  const isViewingToday = selectedDate === today;
  const nowHour = nowDate.getHours();
  const nowTotalMins = nowHour * 60 + nowDate.getMinutes();
  const nowMinutePct = (nowDate.getMinutes() / 60) * 100;
  const nowLabel = `${P2(nowHour)}:${P2(nowDate.getMinutes())}`;
  const showNowMarker = isViewingToday && nowHour >= 6 && nowHour <= 23;
  const reflectionText = reflectionDraft;
  const isEveningWrapped =
    isViewingToday && nowTotalMins >= 20 * 60 + 30 && reflectionText.trim().length > 0;

  // 1. Free-hours calculation (from max(06:00, ceil30(now)) or 08:00 -> 22:00)
  const { freeMinutes, unscheduledMinutes, isOverbooked, occupiedMerged } = useMemo(() => {
    const windowEnd = 22 * 60;
    const windowStart = isViewingToday
      ? Math.max(6 * 60, ceilTo30(nowTotalMins))
      : 8 * 60;

    const rawOccupied: Array<[number, number]> = [];
    // Scheduled DailyTasks on selectedDate (uses live resize duration while dragging)
    dayTasks.forEach((t) => {
      const sm = toMinutes(getTaskStart(t));
      if (sm === null) return;
      const dur =
        resizingTask && resizingTask.taskId === t.id
          ? resizingTask.previewDuration
          : getTaskDuration(t);
      const em = sm + dur;
      rawOccupied.push([sm, em]);
    });
    // Timed Google Calendar events on selectedDate (already deduplicated from linked tasks)
    timedEvents.forEach((ev) => {
      const sm = ev.startMinutes ?? parseTimeToMinutes(ev.start);
      const em = ev.endMinutes ?? parseTimeToMinutes(ev.end);
      if (sm !== null && em !== null && em > sm) {
        rawOccupied.push([sm, em]);
      }
    });
    const merged = mergeIntervals(rawOccupied);

    let free = 0;
    if (windowEnd > windowStart) {
      let occupiedInWindow = 0;
      merged.forEach(([s, e]) => {
        const cs = Math.max(s, windowStart);
        const ce = Math.min(e, windowEnd);
        if (ce > cs) occupiedInWindow += ce - cs;
      });
      free = Math.max(0, windowEnd - windowStart - occupiedInWindow);
    }

    const pendingUnscheduled = dayTasks.filter((t) => !t.done && !getTaskStart(t));
    const unschedMins = pendingUnscheduled.reduce((sum, t) => sum + getTaskDuration(t), 0);

    return {
      freeMinutes: free,
      unscheduledMinutes: unschedMins,
      isOverbooked: unschedMins > free,
      occupiedMerged: merged,
    };
  }, [isViewingToday, nowTotalMins, dayTasks, timedEvents, resizingTask]);

  const handleCopyFreeSlots = async () => {
    const startBound = 7 * 60;
    const endBound = 22 * 60 + 30;
    const clamped: Array<[number, number]> = [];
    for (const [s, e] of occupiedMerged) {
      const cs = Math.max(startBound, s);
      const ce = Math.min(endBound, e);
      if (ce > cs) clamped.push([cs, ce]);
    }
    const slots: string[] = [];
    let cursor = startBound;
    for (const [s, e] of clamped) {
      if (s - cursor >= 30) {
        slots.push(`${formatHMFromMinutes(cursor)}–${formatHMFromMinutes(s)}`);
      }
      if (e > cursor) cursor = e;
    }
    if (endBound - cursor >= 30) {
      slots.push(`${formatHMFromMinutes(cursor)}–${formatHMFromMinutes(endBound)}`);
    }
    const dateLabel = `${selectedDate.slice(8, 10)}/${selectedDate.slice(5, 7)}`;
    const text =
      slots.length > 0
        ? `Trống ${dateLabel}: ${slots.join(', ')}`
        : `Trống ${dateLabel}: Không còn khe trống >= 30 phút`;

    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(text);
      } else {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
    } catch {
      // ignore clipboard errors gracefully
    }
    setCopiedFreeSlots(true);
    if (copiedFreeSlotsTimerRef.current !== null) {
      window.clearTimeout(copiedFreeSlotsTimerRef.current);
    }
    copiedFreeSlotsTimerRef.current = window.setTimeout(() => {
      setCopiedFreeSlots(false);
      copiedFreeSlotsTimerRef.current = null;
    }, 2500);
  };

  const activeSlotHour = activeSlotTime ? Math.floor((parseTimeToMinutes(activeSlotTime) ?? 0) / 60) : null;

  const visibleHours = useMemo(() => {
    if (!collapseEmptyHours) return HOURS;
    return HOURS.filter((h) => {
      const hasTask = (tasksByHour[h] || []).length > 0;
      const hasEv = (timedEventsByHour[h] || []).length > 0;
      const hasNow = showNowMarker && nowHour === h;
      const isEditing = activeSlotHour === h;
      return hasTask || hasEv || hasNow || isEditing;
    });
  }, [collapseEmptyHours, tasksByHour, timedEventsByHour, showNowMarker, nowHour, activeSlotHour]);

  const handleAddTaskEnter = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== 'Enter' || e.nativeEvent.isComposing || e.repeat) return;
    e.preventDefault();
    const raw = newTaskInput.trim();
    if (!raw) return;
    const key = `${selectedDate}|${raw}`;
    const now = Date.now();
    if (lastAddRef.current.k === key && now - lastAddRef.current.t < 700) return;
    lastAddRef.current = { k: key, t: now };
    const parsed = parseTask(raw);
    if (!parsed.err) {
      setNewTaskInput('');
      clearDraft(`draft:dailyTask:${selectedDate}`);
    }
    onAddDailyTask(selectedDate, raw, activeArea, { manualArea: hasManualArea });
    if (!parsed.err) setHasManualArea(false);
  };

  const handleSlotAddEnter = (slotTime: string) => {
    const raw = slotInput.trim();
    if (!raw) {
      setActiveSlotTime(null);
      return;
    }
    const parsed = parseTask(raw);
    if (parsed.err) {
      onToast(parsed.err);
      return;
    }
    const hasExplicitSchedule =
      parsed.hasExplicitRange || parsed.hasExplicitDuration || Boolean(parsed.start);
    const familiar = !hasExplicitSchedule
      ? lookupFamiliarTaskSchedule({
          title: parsed.title,
          targetDate: selectedDate,
          daily: store.daily,
          weeklyNotes: weeklyPlanningNotes || {},
        })
      : {};
    const usedDur = parsed.hasExplicitDuration || parsed.hasExplicitRange
      ? parsed.durationMinutes
      : familiar.durationMinutes ?? 45;
    const baseStartStr = parsed.start || slotTime;

    if (parsed.start) {
      onAddDailyTask(selectedDate, raw, activeArea, { manualArea: hasManualArea });
    } else {
      onAddDailyTask(selectedDate, parsed.title, activeArea, {
        startTime: slotTime,
        durationMinutes: parsed.hasExplicitDuration ? parsed.durationMinutes : undefined,
        manualArea: hasManualArea,
      });
    }
    setHasManualArea(false);
    setSlotInput('');

    const baseStartMins = parseTimeToMinutes(baseStartStr);
    const nextStartMins = baseStartMins !== null ? baseStartMins + Math.max(15, usedDur) : null;
    if (nextStartMins !== null && nextStartMins >= 6 * 60 && nextStartMins < 23 * 60) {
      setActiveSlotTime(formatHMFromMinutes(nextStartMins));
      window.requestAnimationFrame(() => slotInputRef.current?.focus());
    } else {
      setActiveSlotTime(null);
    }
  };

  const startEditTask = (d: DailyTask) => {
    const st = getTaskStart(d);
    const en = getTaskEnd(d);
    const prefill = st ? `${st}${en ? `-${en}` : ''} ${d.t}` : d.t;
    setEditingTaskId(d.id);
    setEditTaskValue(prefill);
    setOpenGoalPickerTaskId(null);
  };

  const commitEditTask = (d: DailyTask) => {
    const val = editTaskValue.trim();
    if (!val) {
      setEditingTaskId(null);
      return;
    }
    const parsed = parseTask(val);
    if (parsed.err) {
      onToast(parsed.err);
      return;
    }
    const st = getTaskStart(d);
    const en = getTaskEnd(d);
    const prefill = st ? `${st}${en ? `-${en}` : ''} ${d.t}` : d.t;
    setEditingTaskId(null);
    if (val === prefill.trim()) return;
    requestDailyEdit(d, val);
  };

  // Smart auto-scroll timeline when opening tab or switching date
  useEffect(() => {
    const el = timelineScrollRef.current;
    if (!el) return;
    if (collapseEmptyHours) return;
    // Wait until Google events finish loading when viewing another date so we scroll to the first event
    if (!isViewingToday && gLoading) return;
    const scrollKey = `${selectedDate}|${isViewingToday ? 'today' : 'other'}|${gLoading ? 'loading' : 'ready'}`;
    if (lastAutoScrollKeyRef.current === scrollKey) return;
    lastAutoScrollKeyRef.current = scrollKey;

    let targetMins = 7 * 60 + 30; // Default 07:30 for empty dates
    if (isViewingToday) {
      const d = new Date();
      targetMins = Math.max(TIMELINE_START_MINS, (d.getHours() - 1) * 60 + d.getMinutes());
    } else {
      const starts: number[] = [];
      timedEvents.forEach((ev) => {
        if (typeof ev.startMinutes === 'number') starts.push(ev.startMinutes);
      });
      scheduledTasks.forEach((t) => {
        const m = parseTimeToMinutes(getTaskStart(t));
        if (m !== null) starts.push(m);
      });
      if (starts.length > 0) {
        targetMins = Math.max(TIMELINE_START_MINS, Math.min(...starts) - 15);
      }
    }

    const targetY = Math.max(0, (targetMins - TIMELINE_START_MINS) * PX_PER_MIN);
    const rafId = window.requestAnimationFrame(() => {
      el.scrollTo({ top: targetY, behavior: 'smooth' });
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [selectedDate, isViewingToday, gLoading, collapseEmptyHours, timedEvents, scheduledTasks]);

  const handleSelectHabitOption = (habit: HabitItem, option: HabitLegendItem) => {
    const curId = normalizeLogStatusId(habit.log?.[selectedDate]);
    const isClearing = curId === option.id;
    const nextStatus = isClearing ? null : option.id;
    if (onSetHabitLog) {
      onSetHabitLog(habit.id, selectedDate, nextStatus);
    } else {
      onTickHabit(habit.id, selectedDate);
    }
    if (!isClearing && getHabitOptionScore(option) > 0) {
      triggerBounce(`hab-${habit.id}`);
      playTickSound(soundEnabled, 'tick');
    }
    setOpenHabitPickerId(null);
    setHoveredHabitId(null);
  };

  const getHabitCurrentVisual = (habit: HabitItem) => {
    const legend = getHabitLegend(habit);
    const sorted = [...legend].sort((a, b) => getHabitOptionScore(b) - getHabitOptionScore(a));
    const curId = normalizeLogStatusId(habit.log?.[selectedDate]);
    const matched = curId ? sorted.find((x) => x.id === curId) : undefined;
    if (matched) {
      const score = getHabitOptionScore(matched);
      const bg = matched.color || '#6488B4';
      return {
        label: matched.label,
        tag: formatOptionScoreTag(score),
        bg,
        text: isLightHexColor(bg) ? '#1F2937' : '#FFFFFF',
        border: bg,
        sorted,
        curId,
      };
    }
    return {
      label: 'Chưa làm',
      tag: '',
      bg: '#EEF2F6',
      text: '#526071',
      border: '#E2E5EA',
      sorted,
      curId,
    };
  };

  const renderTaskRow = (d: DailyTask) => {
    const isDragging = draggingTaskId === d.id;
    const dropInfo = dragOverTask?.id === d.id ? dragOverTask.edge : null;
    const linkedGoalId = weeklyFocusStore.taskLinks[d.id];
    const linkedGoal = linkedGoalId ? weekGoals.find((g) => g.id === linkedGoalId) : null;
    const isBounced = !!bouncedKeys[`task-${d.id}`];
    const isEditing = editingTaskId === d.id;
    const subtasks = d.subtasks || [];
    const subDone = subtasks.filter((s) => s.done).length;
    const subPct = subtasks.length > 0 ? Math.round((subDone / subtasks.length) * 100) : 0;
    const isSubOpen = expandedSubtasksTaskId === d.id;
    const subInputVal = subtaskInputs[d.id] || '';
    const customColorId = getOverrideColorId(eventColors, d.id, d.googleEventId);
    const customColor = getGoogleColorMeta(customColorId);
    const taskBg = d.blockColor || customColor?.hex || '#6488B4';
    const quadrant = d.quadrant ?? d.matrixTag;
    const qStyle = quadrant ? QUADRANT_STYLES[quadrant] : null;
    const isPinnedFocus =
      activeFocusTask?.sourceType === 'daily' && activeFocusTask?.id === d.id;
    const isCrossHovered = hoveredTaskId === d.id;
    const st = getTaskStart(d);
    const en = getTaskEnd(d);
    const { items: breadcrumbs, resolvedAreaId } = resolveDailyTaskBreadcrumbs(
      d,
      store,
      weeklyPlanningNotes
    );
    const dotAreaId = resolvedAreaId || d.area;
    const resolveStrikeAccentColor = (): string => {
      const linkedMg = d.mid ? store.months.find((m) => m.id === d.mid) : undefined;
      const breadcrumbYgId =
        breadcrumbs[0]?.target.kind === 'year_goal' ? breadcrumbs[0].target.id : undefined;
      const ygId = d.linkedGoalId || linkedMg?.yid || linkedMg?.linkedGoalId || breadcrumbYgId;
      const yearAccent = ygId ? yearlyExtras?.[selectedYear]?.byGoalId?.[ygId]?.accentColor : undefined;
      if (yearAccent) return yearAccent;
      if (linkedGoal?.color) return linkedGoal.color;
      if (d.blockColor) return d.blockColor;
      return getAreaColorSpec(store.areas, dotAreaId).dotHex || '#6488B4';
    };
    const isPendingDone = pendingDoneIds[d.id] !== undefined;
    const strikeAccentColor = resolveStrikeAccentColor();
    const isRepeatedlyRescheduled = !d.done && (d.rescheduleCount || 0) >= 3;
    const repeatedBorderHex = getAreaColorSpec(store.areas, dotAreaId).dotHex || '#6488B4';
    const isRibbonBookmarked = Boolean(
      ribbonBookmark &&
        ribbonBookmark.type === 'task' &&
        ribbonBookmark.targetId === d.id
    );
    const isRibbonHighlighted = Boolean(
      ribbonHighlightTarget &&
        ribbonHighlightTarget.type === 'task' &&
        ribbonHighlightTarget.targetId === d.id
    );
    const isDicePicked = diceHighlightedTaskId === d.id;
    const firstUnscheduledTaskId = (() => {
      const isSettledDone = (t: DailyTask) => t.done && pendingDoneIds[t.id] === undefined;
      const starredFirst = dayTasks.find(
        (t) => t.isStarredToday && !isSettledDone(t) && !t.done && !getTaskStart(t)
      );
      if (starredFirst) return starredFirst.id;
      const mitFirst = dayTasks.find(
        (t) => t.mit && !isSettledDone(t) && !t.done && !getTaskStart(t)
      );
      if (mitFirst) return mitFirst.id;
      const normalFirst = dayTasks.find(
        (t) => !t.mit && !isSettledDone(t) && !t.done && !getTaskStart(t)
      );
      return normalFirst?.id ?? null;
    })();
    const isFirstUnscheduledNote = firstUnscheduledTaskId === d.id;
    const visualOrderedIds = [
      ...dayTasks.filter((t) => t.isStarredToday && !t.done),
      ...dayTasks.filter((t) => !t.isStarredToday && t.mit && !t.done),
      ...dayTasks.filter((t) => !t.isStarredToday && !t.mit && !t.done),
      ...dayTasks.filter((t) => t.done),
    ].map((t) => t.id);

    return (
      <div key={d.id} className="mb-1.5" data-ribbon-target={`task:${d.id}`}>
        <div
          draggable={!isEditing}
          onDragStart={(e) => {
            if (isEditing) {
              e.preventDefault();
              return;
            }
            draggingTaskIdRef.current = d.id;
            setDraggingTaskId(d.id);
            e.dataTransfer.setData('text/plain', d.id);
            e.dataTransfer.effectAllowed = 'move';
          }}
          onDragOver={(e) => {
            const dragId = draggingTaskIdRef.current;
            if (!dragId || dragId === d.id) return;
            e.preventDefault();
            e.dataTransfer.dropEffect = 'move';
            const rect = e.currentTarget.getBoundingClientRect();
            const edge: 'top' | 'bottom' =
              e.clientY < rect.top + rect.height / 2 ? 'top' : 'bottom';
            if (dragOverTask?.id !== d.id || dragOverTask.edge !== edge) {
              setDragOverTask({ id: d.id, edge });
            }
          }}
          onDragLeave={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget as Node)) {
              setDragOverTask((prev) => (prev?.id === d.id ? null : prev));
            }
          }}
          onDrop={(e) => {
            e.preventDefault();
            e.stopPropagation();
            const dragId = e.dataTransfer.getData('text/plain') || draggingTaskIdRef.current;
            const edge = dragOverTask?.id === d.id ? dragOverTask.edge : 'bottom';
            draggingTaskIdRef.current = null;
            setDraggingTaskId(null);
            setDragOverSlotTime(null);
            setDragOverTask(null);
            if (!dragId || dragId === d.id || !onReorderDailyTasks) return;
            const without = visualOrderedIds.filter((id) => id !== dragId);
            const targetIdx = without.indexOf(d.id);
            if (targetIdx < 0) return;
            const insertAt = edge === 'top' ? targetIdx : targetIdx + 1;
            without.splice(insertAt, 0, dragId);
            onReorderDailyTasks(selectedDate, without);
          }}
          onDragEnd={() => {
            draggingTaskIdRef.current = null;
            setDraggingTaskId(null);
            setDragOverSlotTime(null);
            setDragOverTask(null);
          }}
          onMouseEnter={() => setHoveredTaskId(d.id)}
          onMouseLeave={() => setHoveredTaskId((prev) => (prev === d.id ? null : prev))}
          style={{
            ...(isFirstUnscheduledNote ? { borderRadius: '8px' } : {}),
            ...(isCrossHovered ? { backgroundColor: '#EBF2FA' } : {}),
            ...(isPendingDone ? { opacity: 0.72 } : {}),
            ...(isRepeatedlyRescheduled ? { borderLeft: `3px dashed ${repeatedBorderHex}` } : {}),
            ...(isDicePicked
              ? {
                  backgroundColor: hexToRgba(strikeAccentColor, 0.12),
                  borderColor: hexToRgba(strikeAccentColor, 0.45),
                  borderLeft: `3px solid ${strikeAccentColor}`,
                }
              : {}),
          }}
          className={`relative group flex items-baseline gap-2 px-1.5 py-[7px] ${
            isFirstUnscheduledNote ? 'rounded-[10px] daily-sticky-note' : 'rounded-[10px]'
          } border text-[13.5px] leading-[1.38] select-none transition ${
            isEveningWrapped && !d.done ? 'opacity-[0.65] hover:opacity-100 transition-opacity' : ''
          } ${
            isRibbonHighlighted
              ? '!border-[#6488B4] ring-2 ring-[#6488B4]/25 bg-[#E6EEF7]/45 dark:bg-[#243448]/60'
              : isCrossHovered
                ? 'border-[#6488B4]/70 dark:!bg-[#243448]'
                : isFirstUnscheduledNote
                  ? ''
                  : qStyle
                    ? qStyle.rowCls
                    : 'bg-[#FFFFFF] dark:bg-[#21262E] border-[#E2E5EA] dark:border-[#333B47] hover:border-[#6488B4]/55'
          } ${
            dropInfo === 'top'
              ? '!border-t-2 !border-t-[#6488B4]'
              : dropInfo === 'bottom'
                ? '!border-b-2 !border-b-[#6488B4]'
                : ''
          } ${isDragging ? 'opacity-45 scale-[0.99] cursor-grabbing' : isEditing ? 'cursor-default' : 'cursor-grab'}`}
        >
          {isFirstUnscheduledNote && (
            <span aria-hidden="true" className="daily-sticky-tape" />
          )}
          {isFirstUnscheduledNote && (
            <span
              aria-hidden="true"
              style={{
                position: 'absolute',
                top: 0,
                right: 0,
                width: 0,
                height: 0,
                borderStyle: 'solid',
                borderWidth: '0 8px 8px 0',
                borderColor: 'transparent #E4DDD0 transparent transparent',
                pointerEvents: 'none',
              }}
            />
          )}
          {/* Checkbox (16px) + Area dot */}
          <div className="flex items-center gap-1.5 self-start mt-[2px] shrink-0">
            <input
              type="checkbox"
              checked={d.done}
              onChange={() => handleToggleTaskWithAnim(d)}
              onClick={(e) => e.stopPropagation()}
              className={`w-4 h-4 accent-[#6488B4] shrink-0 cursor-pointer ${isBounced ? 'tick-bounce' : ''}`}
            />
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                if (!onUpdateDailyTaskArea) return;
                const findByKind = (k: 'work' | 'learn' | 'self') =>
                  store.areas.find((a) => {
                    const idL = a.id.toLowerCase();
                    const nL = a.n.toLowerCase();
                    if (k === 'self') return idL.includes('health') || idL.includes('self') || nL.includes('bản thân') || nL.includes('sức khỏe');
                    if (k === 'learn') return idL.includes('learn') || idL.includes('study') || nL.includes('học tập');
                    return idL === 'work' || nL.includes('công việc');
                  })?.id;
                const cycleIds = Array.from(
                  new Set([findByKind('work'), findByKind('learn'), findByKind('self')].filter((x): x is string => Boolean(x)))
                );
                const ids = cycleIds.length >= 2 ? cycleIds : store.areas.map((a) => a.id);
                if (ids.length < 2) return;
                const idx = ids.indexOf(dotAreaId);
                const nextAreaId = ids[(idx >= 0 ? idx + 1 : 0) % ids.length];
                requestDailyArea(d, nextAreaId, 'list');
              }}
              aria-label="Đổi lĩnh vực"
              className="inline-flex items-center justify-center rounded-full p-0.5 hover:ring-2 hover:ring-[#6488B4]/40 cursor-pointer transition bg-transparent border-0"
            >
              <AreaDot areas={store.areas} areaId={dotAreaId} />
            </button>
          </div>

          {isEditing ? (
            <div className="flex-1 min-w-0 flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
              <input
                autoFocus
                className="inp !py-1 !px-2 !text-[13px] flex-1 min-w-0"
                value={editTaskValue}
                placeholder="vd: 9h-10h30 Học Speaking"
                onChange={(e) => setEditTaskValue(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                    e.preventDefault();
                    commitEditTask(d);
                  } else if (e.key === 'Backspace' && editTaskValue.trim() === '') {
                    e.preventDefault();
                    setEditingTaskId(null);
                    requestDailyDelete(d, 'list');
                  } else if (e.key === 'Escape') {
                    setEditingTaskId(null);
                  }
                }}
                onBlur={() => commitEditTask(d)}
              />
            </div>
          ) : (
            <div
              onDoubleClick={(e) => {
                if (!onUpdateDailyTask) return;
                e.stopPropagation();
                startEditTask(d);
              }}
              title={onUpdateDailyTask ? 'Nhấp đúp để sửa (xóa hết + Backspace để xóa) · Kéo để sắp thứ tự hoặc thả sang trục giờ' : 'Kéo để sắp thứ tự hoặc thả sang trục giờ bên trái'}
              className="flex-1 min-w-0 space-y-0.5"
            >
              {breadcrumbs.length > 0 && (
                <ParentBreadcrumb items={breadcrumbs} onJump={onJumpToParent} />
              )}
              {(quadrant || linkedGoal || subtasks.length > 0) && (
                <div className="text-[11.5px] flex items-center gap-1.5 flex-wrap">
                  {quadrant && (
                    <span
                      title={`Nguồn từ ma trận Weekly ô ${quadrant}`}
                      className={`inline-flex items-center justify-center w-5 h-5 rounded text-[11.5px] font-bold shrink-0 ${QUADRANT_STYLES[quadrant].badgeCls}`}
                    >
                      {quadrant}
                    </span>
                  )}
                  {linkedGoal && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setOpenGoalPickerTaskId(openGoalPickerTaskId === d.id ? null : d.id);
                      }}
                      className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[11.5px] font-medium bg-[#EEF2F6] text-[#3E5A7E] cursor-pointer"
                    >
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: linkedGoal.color || '#6488B4' }}
                      />
                      <span className="max-w-[140px] truncate">{linkedGoal.text}</span>
                    </button>
                  )}
                  {subtasks.length > 0 && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setExpandedSubtasksTaskId(isSubOpen ? null : d.id);
                      }}
                      className="px-1.5 py-0.5 rounded bg-[#EEF2F6] text-[#526071] text-[11.5px] tabular-nums cursor-pointer"
                    >
                      ☑ {subDone}/{subtasks.length}
                    </button>
                  )}
                </div>
              )}
              <div className="flex items-baseline gap-2 min-w-0">
                <span
                  style={{
                    flex: '1 1 0%',
                    minWidth: 0,
                    fontSize: '13.5px',
                    lineHeight: 1.38,
                    whiteSpace: 'normal',
                    overflowWrap: 'break-word',
                    ...(isPendingDone
                      ? ({ '--strike-color': strikeAccentColor } as React.CSSProperties)
                      : {}),
                  }}
                  className={`task-strike ${
                    isPendingDone
                      ? 'task-strike-anim'
                      : d.done
                        ? 'task-strike-done'
                        : 'text-[#1E2530] dark:text-[#F3F4F6]'
                  }`}
                >
                  {d.t}
                </span>
                {st && (
                  <span
                    style={{
                      fontSize: '11.5px',
                      fontVariantNumeric: 'tabular-nums',
                      color: '#566170',
                      whiteSpace: 'nowrap',
                      flexShrink: 0,
                    }}
                    className="dark:!text-[#9CA3AF]"
                  >
                    {st}
                    {en ? `–${en}` : ''}
                  </span>
                )}
              </div>
              {subtasks.length > 0 && (
                <div className="max-w-[140px] pt-0.5">
                  <SegmentedProgressBar pct={subPct} segments={8} heightClass="h-1" />
                </div>
              )}
            </div>
          )}

          {!isEditing && (
            <div
              onClick={(e) => e.stopPropagation()}
              className={`absolute right-2 top-1/2 -translate-y-1/2 z-10 flex items-center gap-1 px-1.5 py-0.5 rounded-[8px] border border-[#E2E5EA]/90 dark:border-[#333B47] bg-[#FFFFFF]/95 dark:bg-[#21262E]/95 shadow-xs transition-opacity ${
                isPinnedFocus || colorPickerTarget?.id === d.id || isRibbonBookmarked || d.isStarredToday
                  ? 'opacity-100 pointer-events-auto'
                  : 'opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto group-focus-within:opacity-100 group-focus-within:pointer-events-auto'
              }`}
            >
              {onToggleStarredToday && (
                <button
                  type="button"
                  onClick={() => onToggleStarredToday(d.id)}
                  title={
                    d.isStarredToday
                      ? 'Bỏ ghim việc lõi đầu danh sách'
                      : 'Ghim lên đầu việc hôm nay (tối đa 3 việc)'
                  }
                  aria-label={
                    d.isStarredToday
                      ? 'Bỏ ghim việc lõi đầu danh sách'
                      : 'Ghim lên đầu việc hôm nay'
                  }
                  className={`p-1 rounded-[6px] cursor-pointer transition ${
                    d.isStarredToday
                      ? 'text-[#B8862D] bg-[#FBF3DC]'
                      : 'text-[#566170] dark:text-[#A0AEC0] hover:text-[#B8862D] hover:bg-[#FBF3DC]/70 dark:hover:bg-[#2A323D]'
                  }`}
                >
                  <Star
                    width={13}
                    height={13}
                    fill={d.isStarredToday ? '#D4A03E' : 'none'}
                    stroke="currentColor"
                    strokeWidth={1.75}
                  />
                </button>
              )}
              {onToggleRibbonBookmark && (
                <button
                  type="button"
                  onClick={() =>
                    onToggleRibbonBookmark({
                      type: 'task',
                      targetId: d.id,
                      dateKey: d.date || selectedDate,
                      label: d.t,
                    })
                  }
                  title={isRibbonBookmarked ? 'Gỡ dấu trang ruy-băng' : 'Kẹp dấu trang ruy-băng'}
                  aria-label={isRibbonBookmarked ? 'Gỡ dấu trang ruy-băng' : 'Kẹp dấu trang ruy-băng'}
                  style={{
                    color: isRibbonBookmarked ? '#6488B4' : undefined,
                    ...(isRibbonBookmarked
                      ? {
                          border: '1px dashed #DFD7C8',
                          borderRadius: '999px',
                          padding: '2px',
                        }
                      : {}),
                  }}
                  className={`p-1 rounded-[6px] cursor-pointer transition ${
                    isRibbonBookmarked
                      ? 'text-[#6488B4] bg-[#E6EEF7]'
                      : 'text-[#526071] dark:text-[#A0AEC0] hover:text-[#6488B4] hover:bg-[#EEF2F6] dark:hover:bg-[#2A323D]'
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
              {onPinFocusTask && (
                <button
                  type="button"
                  onClick={() =>
                    onPinFocusTask({
                      sourceType: 'daily',
                      id: d.id,
                      title: d.t,
                    })
                  }
                  title={
                    isPinnedFocus
                      ? 'Đang ghim vào bộ đếm 25:00 — bấm để bỏ ghim'
                      : 'Ghim vào bộ đếm 25:00'
                  }
                  aria-label="Ghim vào bộ đếm 25:00"
                  className={`p-1 rounded-[6px] cursor-pointer transition ${
                    isPinnedFocus
                      ? 'text-[#6488B4] bg-[#E6EEF7]'
                      : 'text-[#526071] dark:text-[#A0AEC0] hover:text-[#6488B4] hover:bg-[#EEF2F6] dark:hover:bg-[#2A323D]'
                  }`}
                >
                  <Clock className="w-3.5 h-3.5" />
                </button>
              )}

              <button
                type="button"
                onClick={(e) => openColorPicker(e, 'task', d.id, taskBg)}
                title="Đổi màu khối việc"
                aria-label="Đổi màu khối việc"
                className="p-1 rounded-[6px] cursor-pointer hover:bg-[#EEF2F6] dark:hover:bg-[#2A323D] flex items-center justify-center transition"
              >
                <span
                  style={{ backgroundColor: taskBg }}
                  className="w-3 h-3 rounded-full ring-1 ring-black/15 dark:ring-white/30 block"
                />
              </button>

              {!d.done && (
                <button
                  type="button"
                  onClick={() =>
                    onMoveDailyTaskDate(d.id, addDays(selectedDate, 1), { clearTime: true })
                  }
                  title="Chuyển sang mai (hủy giờ cũ, có Hoàn tác 5s)"
                  aria-label="Chuyển sang mai"
                  className="p-1 rounded-[6px] text-[#526071] dark:text-[#A0AEC0] hover:text-[#6488B4] hover:bg-[#EEF2F6] dark:hover:bg-[#2A323D] cursor-pointer transition"
                >
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}

              <button
                type="button"
                onClick={() => requestDailyDelete(d, 'list')}
                title="Xóa việc"
                aria-label="Xóa việc"
                className="p-1 rounded-[6px] text-[#526071] dark:text-[#A0AEC0] hover:text-rose-500 hover:bg-[#EEF2F6] dark:hover:bg-[#2A323D] cursor-pointer transition"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {openGoalPickerTaskId === d.id && (
            <div
              onClick={(e) => e.stopPropagation()}
              className="absolute right-0 top-full z-20 mt-1 w-56 p-2 rounded-xl border border-[#E2E5EA] dark:border-[#333B47] bg-white dark:bg-[#21262E] shadow-lg space-y-1 cursor-default"
            >
              <div className="text-[11.5px] uppercase tracking-wider text-zinc-400 px-1">
                Gắn mục tiêu tuần
              </div>
              {weekGoals.map((wg) => (
                <button
                  key={wg.id}
                  type="button"
                  onClick={() => {
                    onLinkTaskWeeklyGoal(d.id, linkedGoalId === wg.id ? null : wg.id);
                    setOpenGoalPickerTaskId(null);
                  }}
                  className={`w-full flex items-center gap-1.5 px-2 py-1.5 rounded-lg text-[12px] text-left cursor-pointer ${
                    linkedGoalId === wg.id
                      ? 'bg-[#E6EEF7] text-[#3E5A7E] font-medium'
                      : 'hover:bg-[#EEF2F6]'
                  }`}
                >
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: wg.color || '#6488B4' }}
                  />
                  <span className="truncate flex-1">{wg.text}</span>
                </button>
              ))}
              {linkedGoalId && (
                <button
                  type="button"
                  onClick={() => {
                    onLinkTaskWeeklyGoal(d.id, null);
                    setOpenGoalPickerTaskId(null);
                  }}
                  className="w-full text-left px-2 py-1.5 rounded-lg text-[12px] text-zinc-500 hover:bg-[#EEF2F6] cursor-pointer"
                >
                  ✕ Bỏ gắn nhãn
                </button>
              )}
            </div>
          )}
        </div>

        {/* Subtasks Drawer */}
        {isSubOpen && (
          <div className="ml-5 pl-2.5 pr-1 py-1.5 mb-1 border-l-2 border-[#E2E5EA] dark:border-[#333B47] space-y-1.5">
            {subtasks.map((stItem) => (
              <div key={stItem.id} className="group/st flex items-center gap-1.5 text-[12.5px]">
                <input
                  type="checkbox"
                  checked={stItem.done}
                  onChange={() => onToggleSubtask?.(d.id, stItem.id)}
                  className="accent-[#6488B4] shrink-0 cursor-pointer"
                />
                <span
                  className={`flex-1 min-w-0 break-words ${
                    stItem.done ? 'line-through text-zinc-400' : 'text-[#526071] dark:text-[#CBD5E1]'
                  }`}
                >
                  {stItem.t}
                </span>
                <button
                  type="button"
                  onClick={() => onDeleteSubtask?.(d.id, stItem.id)}
                  className="text-zinc-400 hover:text-rose-500 px-1 cursor-pointer opacity-0 group-hover/st:opacity-100 focus:opacity-100 transition-opacity"
                >
                  ×
                </button>
              </div>
            ))}
            <input
              autoFocus={subtasks.length === 0}
              className="w-full bg-transparent border-0 border-b border-[#E2E5EA] focus:border-[#6488B4] focus:outline-none py-1 px-1 text-[12.5px]"
              placeholder="+ Thêm việc con, Enter…"
              value={subInputVal}
              onChange={(e) =>
                setSubtaskInputs((prev) => ({ ...prev, [d.id]: e.target.value }))
              }
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  const v = subInputVal.trim();
                  if (v) {
                    onAddSubtask?.(d.id, v);
                    setSubtaskInputs((prev) => ({ ...prev, [d.id]: '' }));
                  }
                } else if (e.key === 'Escape') {
                  setExpandedSubtasksTaskId(null);
                }
              }}
            />
          </div>
        )}

        {pendingScope && pendingScope.source === 'list' && pendingScope.taskId === d.id && (
          <div className="pt-1 pb-0.5 pl-1 pr-1">
            <RecurringScopeBar
              actionLabel={pendingScope.actionLabel}
              futureCount={pendingScope.futureCount}
              totalCount={pendingScope.totalCount}
              tone={pendingScope.tone}
              onSelect={confirmPendingScope}
              onCancel={() => setPendingScope(null)}
            />
          </div>
        )}
      </div>
    );
  };

  const copyWeeklySummary = async () => {
    const lines = [
      `Tổng kết tuần ${dm(weekDays[0])} – ${dm(weekDays[6])}`,
      '',
      ...weekDays.map((d) => {
        const rf = (store.refl[d] || '').trim();
        const tasks = store.daily.filter((x) => x.date === d);
        const doneCnt = tasks.filter((x) => x.done).length;
        return `${getWeekdayLabel(d)} (${dmFull(d)}) · ${doneCnt}/${tasks.length} việc:\n${rf || '(Chưa ghi Reflection)'}`;
      }),
    ].join('\n\n');
    try {
      await navigator.clipboard.writeText(lines);
      onToast('Đã sao chép tổng kết tuần');
    } catch {
      onToast('Không thể truy cập clipboard');
    }
  };

  const rawPreview = newTaskInput.trim() ? parseTask(newTaskInput.trim()) : null;
  const weekdayLabel = getWeekdayLabel(selectedDate);
  const nowLocal = new Date(nowTick);
  const nowLocalMins = nowLocal.getHours() * 60 + nowLocal.getMinutes();
  const fixedEventCount = timedEvents.length + allDayEvents.length;
  const unscheduledCount = unscheduledTasks.length;
  const remainingTaskCount = dayTasks.filter((t) => !t.done).length;
  const dailyGreeting =
    nowLocalMins >= 300 && nowLocalMins <= 689
      ? `Chào buổi sáng — ${fixedEventCount} lịch cố định, bắt đầu nhẹ nhàng nhé.`
      : nowLocalMins >= 690 && nowLocalMins <= 1079
        ? `Nửa ngày rồi, còn ${unscheduledCount} việc chưa lên giờ.`
        : nowLocalMins >= 1080 && nowLocalMins <= 1259
          ? `Buổi tối gọn gàng — còn ${remainingTaskCount} việc đang mở.`
          : 'Khép lại hôm nay bằng vài dòng Reflection nhé.';

  return (
    <div>
      {/* 1. Single-row Header */}
      <div className="editorial-masthead-row mb-1.5">
        <div className="flex items-baseline gap-3 flex-wrap min-w-0">
          <div className="relative">
            <div
              aria-hidden="true"
              className="watercolor-wash"
              style={{ background: '#DAE7DD' }}
            />
            <h1 className="relative z-[1] editorial-masthead text-[#1E2530] dark:text-[#F3F4F6] shrink-0">
              Daily
            </h1>
          </div>

          <div className="inline-flex items-center rounded-full border border-[#E2E5EA] dark:border-[#333B47] bg-[#FFFFFF] dark:bg-[#21262E] p-0.5 shadow-xs shrink-0">
            <button
              type="button"
              onClick={() => setSelectedDate((p) => addDays(p, -1))}
              title="Ngày trước"
              className="w-7 h-7 rounded-full flex items-center justify-center text-[#526071] hover:bg-[#EEF2F6] hover:text-[#1F2937] dark:hover:bg-[#2A323D] dark:hover:text-white cursor-pointer transition"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setSelectedDate(today)}
              className={`px-3 py-1 rounded-full text-[12.5px] font-medium cursor-pointer transition whitespace-nowrap ${
                isViewingToday
                  ? 'bg-[#EEF2F6] dark:bg-[#2A323D] text-[#3E5A7E] dark:text-[#9EC0E2] font-semibold'
                  : 'text-[#526071] hover:text-[#1F2937] dark:text-[#A0AEC0]'
              }`}
            >
              Hôm nay
            </button>
            <button
              type="button"
              onClick={() => setSelectedDate((p) => addDays(p, 1))}
              title="Ngày tiếp theo"
              className="w-7 h-7 rounded-full flex items-center justify-center text-[#526071] hover:bg-[#EEF2F6] hover:text-[#1F2937] dark:hover:bg-[#2A323D] dark:hover:text-white cursor-pointer transition"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <span className="text-[13.5px] font-medium text-[#526071] dark:text-[#A0AEC0] tabular-nums whitespace-nowrap">
            {weekdayLabel}, {dmFull(selectedDate)}
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0 ml-auto min-[1100px]:ml-0">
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
            <path d="M24 7 H48 M24 37 H48" />
            <path d="M26 7 C26 16, 34 19, 34 22 C34 25, 26 28, 26 37 M46 7 C46 16, 38 19, 38 22 C38 25, 46 28, 46 37" />
            <path d="M29 13 H43 M36 22 V31 M29 35 C33 32, 39 32, 43 35" />
          </svg>
          <GooglePill
            onClick={onOpenSettings}
            onReconnect={onReconnectGoogle}
            tick={gStatusTick}
          />

          {/* Unified Tools Dropdown Menu */}
          <div ref={toolsMenuRef} className="relative">
            <button
              type="button"
              onClick={() => setToolsMenuOpen((p) => !p)}
              className={`btn text-[12px] whitespace-nowrap flex items-center gap-1.5 font-medium ${
                toolsMenuOpen
                  ? 'border-[#6488B4] bg-[#EEF2F6] text-[#3E5A7E]'
                  : ''
              }`}
              title="Mở menu công cụ Daily"
            >
              <span>{store.areas.find((a) => a.id === activeArea)?.ic || '⚙'}</span>
              <span>Công cụ</span>
              {(() => {
                const isoTs = lastBackupAt ? Date.parse(lastBackupAt) : NaN;
                const storeTs = typeof store.lastBackup === 'number' ? store.lastBackup : NaN;
                const ts =
                  Number.isFinite(isoTs) && Number.isFinite(storeTs)
                    ? Math.max(isoTs, storeTs)
                    : Number.isFinite(isoTs)
                      ? isoTs
                      : Number.isFinite(storeTs)
                        ? storeTs
                        : NaN;
                const stale = !Number.isFinite(ts) || Date.now() - ts > 14 * 864e5;
                return stale ? (
                  <span
                    className="w-2 h-2 rounded-full bg-amber-400 shrink-0"
                    title="Đã quá 14 ngày chưa sao lưu JSON"
                    aria-label="Cần sao lưu JSON"
                  />
                ) : null;
              })()}
              {overdueCount > 0 && (
                <span className="text-[11.5px] px-1.5 py-0 rounded-full bg-amber-100 text-amber-700 font-semibold tabular-nums">
                  {overdueCount}
                </span>
              )}
              <span className="text-[11.5px] opacity-70">{toolsMenuOpen ? '▴' : '▾'}</span>
            </button>
          <div className="inline-flex flex-col items-center shrink-0">
            <span
              aria-hidden="true"
              style={{
                padding: '3px 9px',
                background: '#FAF7F0',
                border: '1px dotted #D4CBBB',
                borderRadius: '3px',
                fontFamily: '"Playfair Display", Georgia, serif',
                fontStyle: 'italic',
                fontSize: '12px',
                color: '#6E665C',
                fontVariantNumeric: 'tabular-nums',
                pointerEvents: 'none',
              }}
              className="shrink-0 dark:!bg-[#1D222A] dark:!border-[#475264] dark:!text-[#A0AEC0]"
            >
              <span
                style={{
                  borderBottom: '1px solid #E5DDD0',
                  paddingBottom: '1px',
                }}
              >
                {selectedDate.slice(8, 10)}
              </span>
              {` · ${selectedDate.slice(5, 7)}`}
            </span>
            {selectedDate === today && (
              <span
                aria-hidden="true"
                style={{
                  fontFamily: '"Playfair Display", Georgia, serif',
                  fontStyle: 'italic',
                  fontSize: '11.5px',
                  color: '#9C9386',
                  textAlign: 'center',
                  marginTop: '2px',
                  pointerEvents: 'none',
                }}
              >
                hôm nay
              </span>
            )}
          </div>

            {toolsMenuOpen && (
              <div className="absolute right-0 top-full mt-2 z-30 w-80 p-2 rounded-2xl border border-[#E2E5EA] dark:border-[#333B47] bg-white dark:bg-[#21262E] shadow-2xl space-y-1">
                {onOpenMorningPlan && (
                  <button
                    type="button"
                    onClick={() => {
                      setToolsMenuOpen(false);
                      onOpenMorningPlan();
                    }}
                    className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-[12px] font-medium text-left text-amber-700 bg-amber-50/70 hover:bg-amber-100/80 cursor-pointer transition"
                  >
                    <span>☀️ Lập kế hoạch đầu ngày</span>
                    <span className="text-[11.5px] opacity-75">3 bước</span>
                  </button>
                )}
                <button
                  type="button"
                  disabled={overdueCount === 0}
                  onClick={() => {
                    onMoveOverdueToToday();
                    setToolsMenuOpen(false);
                  }}
                  className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-[12px] text-left transition ${
                    overdueCount > 0
                      ? 'text-amber-700 hover:bg-amber-50 cursor-pointer'
                      : 'text-zinc-400 opacity-60 cursor-not-allowed'
                  }`}
                >
                  <span>↳ Dời việc chưa xong sang hôm nay</span>
                  {overdueCount > 0 && (
                    <span className="px-1.5 py-0.5 rounded-full bg-amber-100 text-[11.5px] font-semibold tabular-nums">
                      {overdueCount}
                    </span>
                  )}
                </button>

                {onOpenRecurringModal && (
                  <button
                    type="button"
                    onClick={() => {
                      setToolsMenuOpen(false);
                      onOpenRecurringModal();
                    }}
                    className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-[12px] text-left text-[#1F2937] dark:text-[#E5E7EB] hover:bg-[#EEF2F6] dark:hover:bg-[#2A323D] cursor-pointer transition"
                  >
                    <span>🔄 Lặp việc &amp; Mẫu thói quen</span>
                    {activeRecurringCount > 0 && (
                      <span className="px-1.5 py-0.5 rounded-full bg-[#E6EEF7] text-[#3E5A7E] text-[11.5px] font-semibold tabular-nums">
                        {activeRecurringCount}
                      </span>
                    )}
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setToolsMenuOpen(false);
                    if (onOpenWeeklyReview) onOpenWeeklyReview(weekStart);
                    else setWeeklySummaryOpen(true);
                  }}
                  className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-[12px] text-left text-[#1F2937] dark:text-[#E5E7EB] hover:bg-[#EEF2F6] dark:hover:bg-[#2A323D] cursor-pointer transition"
                >
                  <span>🏆 Tổng kết tuần &amp; Điểm</span>
                  {hasWeeklyReview && (
                    <span className="text-[11.5px] px-1.5 py-0.5 rounded-full bg-emerald-100 text-emerald-700 font-medium">
                      Đã lưu
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setToolsMenuOpen(false);
                    setCloseDayOpen(true);
                  }}
                  className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-[12px] text-left text-[#1F2937] dark:text-[#E5E7EB] hover:bg-[#EEF2F6] dark:hover:bg-[#2A323D] cursor-pointer transition"
                >
                  <span>🌙 Khép lại ngày hôm nay</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setToolsMenuOpen(false);
                    onOpenRewards();
                  }}
                  className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-[12px] text-left text-amber-700 hover:bg-amber-50 cursor-pointer transition"
                >
                  <span>🎁 Phần thưởng tự chọn</span>
                  <span className="font-semibold tabular-nums">{rewardPoints}đ</span>
                </button>

                <div className="my-1 border-t border-[#E2E5EA] dark:border-[#333B47]" />

                {(onExportFullJson || onImportFullJson) && (
                  <div className="space-y-1.5 pb-1">
                    <div className="px-2 pt-1 text-[11.5px] font-semibold uppercase tracking-wider text-[#526071]">
                      Sao lưu &amp; Khôi phục
                    </div>
                    <div className="grid grid-cols-2 gap-1.5 px-1">
                      {onExportFullJson && (
                        <button
                          type="button"
                          onClick={() => {
                            setToolsMenuOpen(false);
                            onExportFullJson();
                          }}
                          className="flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-[#E2E5EA] bg-[#EEF2F6] hover:border-[#6488B4] text-[12px] font-medium text-[#1F2937] hover:text-[#6488B4] cursor-pointer transition"
                        >
                          <Download className="w-3.5 h-3.5 text-[#6488B4] shrink-0" />
                          <span>Xuất JSON</span>
                        </button>
                      )}
                      {onImportFullJson && (
                        <button
                          type="button"
                          onClick={() => {
                            setToolsMenuOpen(false);
                            restoreInputRef.current?.click();
                          }}
                          className="flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-[#E2E5EA] bg-[#FFFFFF] hover:border-[#6488B4] text-[12px] font-medium text-[#1F2937] hover:text-[#6488B4] cursor-pointer transition"
                        >
                          <Upload className="w-3.5 h-3.5 text-[#6488B4] shrink-0" />
                          <span>Nhập JSON</span>
                        </button>
                      )}
                    </div>
                    <div className="px-2 text-[11.5px] text-[#526071] tabular-nums">
                      Sao lưu gần nhất: {formatBackupDateDMY(lastBackupAt)}
                    </div>
                    <div className="my-1 border-t border-[#E2E5EA] dark:border-[#333B47]" />
                  </div>
                )}

                {onChangeActiveYear && (
                  <div className="px-2 py-1.5 flex items-center justify-between gap-2">
                    <span className="text-[11.5px] font-medium text-[#526071] dark:text-[#A0AEC0]">
                      Năm kế hoạch
                    </span>
                    <select
                      value={activeYear}
                      onChange={(e) => onChangeActiveYear(+e.target.value)}
                      aria-label="Chọn năm kế hoạch"
                      className="inp !w-auto !py-1 !px-2 !text-[12px] font-semibold tabular-nums cursor-pointer"
                    >
                      {[2025, 2026, 2027, 2028, 2029, 2030].map((yr) => (
                        <option key={yr} value={yr}>
                          {yr}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div className="px-2 py-1.5">
                  <div className="text-[11.5px] uppercase tracking-wider text-zinc-400 mb-1.5">
                    Lĩnh vực khi thêm việc
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {store.areas.map((a) => (
                      <button
                        key={a.id}
                        type="button"
                        title={a.n}
                        onClick={() => {
                          setSelArea(a.id);
                          setHasManualArea(true);
                        }}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[12px] border cursor-pointer transition ${
                          activeArea === a.id
                            ? 'border-[#6488B4] bg-[#E6EEF7] text-[#3E5A7E] font-medium'
                            : 'border-[#E2E5EA] text-[#526071] opacity-75 hover:opacity-100'
                        }`}
                      >
                        <AreaDot areas={store.areas} areaId={a.id} />
                        <span>{a.ic}</span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>

          {onImportFullJson && (
            <input
              ref={restoreInputRef}
              type="file"
              accept=".json,application/json"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (!file) return;
                onImportFullJson(file);
              }}
            />
          )}
        </div>
      </div>

      {/* 2. 3-Column Single-Day Focus Layout (< 1100px stacks vertically) */}
      {/* Order: Left = Timeline (1.25fr), Middle = Tear-off + Greeting + Task of the day (0.95fr), Right = Mood -> Habit -> Reflection (0.9fr) */}
      <div className="grid grid-cols-1 min-[1100px]:grid-cols-[minmax(0,1.25fr)_minmax(300px,0.95fr)_minmax(290px,0.9fr)] gap-[20px] items-start">
        {/* MIDDLE COLUMN: Tear-off calendar + greeting + Task of the day */}
        <div className="space-y-4 min-w-0 order-2">
          <div className="flex items-start gap-3">
            <div
              aria-label={`Ngày ${selectedDate.slice(8, 10)} tháng ${Number(selectedDate.slice(5, 7)) || 1}`}
              className="daily-tearoff-calendar"
            >
              <div
                style={{
                  background: '#6488B4',
                  color: '#FFFFFF',
                  fontSize: '11.5px',
                  fontWeight: 600,
                  letterSpacing: '0.06em',
                  padding: '4px 0',
                  textTransform: 'uppercase',
                }}
              >
                THÁNG {Number(selectedDate.slice(5, 7)) || 1}
              </div>
              <div
                style={{
                  padding: '4px 0 6px',
                  fontFamily: '"Playfair Display", Georgia, serif',
                  fontStyle: 'italic',
                  fontSize: '28px',
                  lineHeight: 1.05,
                  fontVariantNumeric: 'tabular-nums',
                }}
                className="text-[#1E2530] dark:text-[#F3F4F6]"
              >
                {selectedDate.slice(8, 10)}
              </div>
            </div>
            <div className="flex-1 min-w-0 pt-0.5 space-y-1">
              <div className="flex items-center gap-1.5 flex-wrap">
                <h2 className="font-semibold text-[16px] leading-snug text-[#1E2530] dark:text-[#F3F4F6]">
                  {weekdayLabel}, {dm(selectedDate)}
                </h2>
                {dayMood?.color && (
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0 border border-black/10"
                    style={{
                      background:
                        dayMood.selectedItems && dayMood.selectedItems.length > 0
                          ? buildMoodColorBackground(dayMood.selectedItems)
                          : dayMood.color,
                    }}
                    title={formatMoodLabel(dayMood.label)}
                  />
                )}
                <span className="text-[12px] font-medium text-[#6488B4] dark:text-[#7CA0CC] tabular-nums">
                  {isViewingToday ? '· Hôm nay' : selectedDate < today ? '· Đã qua' : '· Sắp tới'}
                </span>
              </div>
              <div className="flex items-start gap-1.5 min-w-0">
                <span className="shrink-0 inline-flex items-center justify-center text-[#6488B4] mt-0.5" aria-hidden="true">
                  {nowLocalMins >= 300 && nowLocalMins <= 689 ? (
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#6488B4" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M12 2v3" /><path d="m4.93 10.93 2.12 2.12" /><path d="M2 18h20" /><path d="M16.95 13.05 19.07 10.93" /><path d="M7 18a5 5 0 0 1 10 0" /><path d="m9 6 3-3 3 3" />
                    </svg>
                  ) : nowLocalMins >= 690 && nowLocalMins <= 1079 ? (
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#6488B4" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
                      <circle cx="12" cy="12" r="4" /><path d="M12 2v2" /><path d="M12 20v2" /><path d="m4.93 4.93 1.41 1.41" /><path d="m17.66 17.66 1.41 1.41" /><path d="M2 12h2" /><path d="M20 12h2" /><path d="m6.34 17.66-1.41 1.41" /><path d="m19.07 4.93-1.41 1.41" />
                    </svg>
                  ) : (
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#6488B4" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z" />
                    </svg>
                  )}
                </span>
                <p className="reading-measure font-serif italic text-[13.5px] text-[#566170] dark:text-[#A0AEC0]">
                  {dailyGreeting}
                </p>
              </div>
            </div>
          </div>

          {/* 2. Việc hôm nay */}
          <section className="bg-[#FFFFFF] dark:bg-[#21262E] border border-[#E2E5EA] dark:border-[#333B47] rounded-[16px] p-[16px] shadow-[var(--shadow-soft)] space-y-2.5">
            {(() => {
              const diceCandidates = dayTasks.filter(
                (t) => !t.done && pendingDoneIds[t.id] === undefined && !getTaskStart(t)
              );
              const unschedCount = dayTasks.filter(
                (t) => !t.done && !getTaskStart(t)
              ).length;
              const handleRollDicePick = () => {
                if (diceCandidates.length < 3) return;
                setDiceSpinDeg((deg) => deg + 360);
                const shortPool = diceCandidates.filter((t) => (t.durationMinutes || 45) <= 45);
                const basePool = shortPool.length > 0 ? shortPool : diceCandidates;
                const nonRepeatPool =
                  lastDicePickedIdRef.current && basePool.length > 1
                    ? basePool.filter((t) => t.id !== lastDicePickedIdRef.current)
                    : basePool;
                const finalPool = nonRepeatPool.length > 0 ? nonRepeatPool : basePool;
                const picked = finalPool[Math.floor(Math.random() * finalPool.length)];
                if (!picked) return;
                lastDicePickedIdRef.current = picked.id;
                setDiceHighlightedTaskId(picked.id);
                if (diceHighlightTimerRef.current !== null) {
                  window.clearTimeout(diceHighlightTimerRef.current);
                }
                diceHighlightTimerRef.current = window.setTimeout(() => {
                  setDiceHighlightedTaskId(null);
                  diceHighlightTimerRef.current = null;
                }, 2500);
                onPinFocusTask?.({
                  sourceType: 'daily',
                  id: picked.id,
                  title: picked.t,
                });
                const el = document.querySelector(`[data-ribbon-target="task:${picked.id}"]`);
                if (el instanceof HTMLElement) {
                  el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
                }
              };
              return (
                <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#E2E5EA]/80 dark:border-[#333B47] flex-wrap">
                  <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
                    <h2 className="font-semibold text-[15.5px] leading-tight text-[#1F2937] dark:text-[#F3F4F6]">
                      <span
                        aria-hidden="true"
                        style={{
                          display: 'inline-block',
                          width: '6px',
                          height: '1px',
                          background: '#C8BFAE',
                          verticalAlign: 'middle',
                          marginRight: '6px',
                        }}
                      />
                      Việc hôm nay
                    </h2>
                    <span className="text-[12px] font-medium text-[#566170] dark:text-[#A0AEC0] tabular-nums shrink-0">
                      {dayDoneCount}/{dayTasks.length}
                    </span>
                    {diceCandidates.length >= 3 && (
                      <button
                        type="button"
                        onClick={handleRollDicePick}
                        title="Chọn ngẫu nhiên 1 việc"
                        aria-label="Chọn ngẫu nhiên 1 việc"
                        style={{
                          background: 'transparent',
                          border: 'none',
                          color: '#526071',
                          padding: '2px',
                        }}
                        className="inline-flex items-center justify-center shrink-0 cursor-pointer hover:opacity-75 transition-opacity"
                      >
                        <svg
                          width="14"
                          height="14"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="1.6"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          style={{
                            transform: `rotate(${diceSpinDeg}deg)`,
                            transition: 'transform 0.35s ease',
                          }}
                        >
                          <rect width="18" height="18" x="3" y="3" rx="3" ry="3" />
                          <circle cx="8.5" cy="8.5" r="1" fill="currentColor" stroke="none" />
                          <circle cx="15.5" cy="8.5" r="1" fill="currentColor" stroke="none" />
                          <circle cx="12" cy="12" r="1" fill="currentColor" stroke="none" />
                          <circle cx="8.5" cy="15.5" r="1" fill="currentColor" stroke="none" />
                          <circle cx="15.5" cy="15.5" r="1" fill="currentColor" stroke="none" />
                        </svg>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setOnlyUnscheduled((p) => !p)}
                      title="Lọc chỉ hiện việc chưa hoàn thành và chưa lên trục giờ"
                      style={{ fontSize: '11.5px', fontVariantNumeric: 'tabular-nums' }}
                      className={`px-2.5 py-0.5 rounded-full whitespace-nowrap shrink-0 cursor-pointer transition ${
                        onlyUnscheduled
                          ? 'bg-[#DCE7F3] text-[#284A70] font-semibold dark:bg-[#7CA0CC]/25 dark:text-[#DCE8F5]'
                          : 'bg-[#EEF2F6] dark:bg-[#2A323D] text-[#526071] dark:text-[#A0AEC0] font-medium hover:bg-[#E2E8F0]'
                      }`}
                    >
                      Chưa xếp giờ ({unschedCount})
                    </button>
                  </div>
                </div>
              );
            })()}

            {/* Slim Overdue reminder bar (only when viewing today and N > 0) */}
            {isViewingToday && overdueCount > 0 && (
              <div className="rounded-[10px] border border-[#E2E5EA] dark:border-[#333B47] bg-[#FBF9F4] dark:bg-[#1B2027] overflow-hidden">
                <div className="flex items-center justify-between gap-2 px-2.5 py-1.5">
                  <button
                    type="button"
                    onClick={() => setOverdueExpanded((p) => !p)}
                    className="inline-flex items-center gap-1 text-[12px] font-medium text-[#526071] dark:text-[#CBD5E1] hover:text-[#1F2937] dark:hover:text-white cursor-pointer tabular-nums"
                  >
                    {overdueExpanded ? (
                      <ChevronDown className="w-3.5 h-3.5 shrink-0" />
                    ) : (
                      <ChevronRight className="w-3.5 h-3.5 shrink-0" />
                    )}
                    <span>Quá hạn ({overdueCount})</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onMoveOverdueToToday();
                      setOverdueExpanded(false);
                    }}
                    className="px-2.5 py-0.5 rounded-full bg-[#EEF2F6] dark:bg-[#2A323D] hover:bg-[#E6EEF7] text-[#3B6291] dark:text-[#9EC0E2] text-[11.5px] font-medium whitespace-nowrap shrink-0 cursor-pointer transition"
                  >
                    Kéo về hôm nay
                  </button>
                </div>
                {overdueExpanded && (
                  <div className="px-2.5 pb-2 pt-0.5 space-y-1 border-t border-[#E2E5EA]/60 dark:border-[#333B47]/60 max-h-36 overflow-y-auto">
                    {overdueTasks.map((ot) => (
                      <div
                        key={ot.id}
                        className="flex items-center justify-between gap-2 text-[12px] text-[#526071] dark:text-[#A0AEC0]"
                      >
                        <span className="truncate">{ot.t}</span>
                        <span className="text-[11.5px] tabular-nums shrink-0 opacity-80">
                          {dm(ot.date)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Flat borderless inline input */}
            <div className="group/daily-input">
              <div className="flex items-center">
                <span
                  aria-hidden="true"
                  style={{
                    fontSize: '14.5px',
                    color: '#B8AFA2',
                    display: 'inline-block',
                    transition: 'transform 0.2s ease',
                    pointerEvents: 'none',
                  }}
                  className="group-focus-within/daily-input:rotate-90 select-none mr-1.5 shrink-0"
                >
                  ›
                </span>
                <input
                  type="text"
                  className="w-full bg-transparent border-0 border-b border-[#E2E5EA] dark:border-[#333B47] focus:border-[#6488B4] focus:outline-none rounded-none px-0.5 py-2 text-[13.5px] text-[#1F2937] dark:text-[#F3F4F6] placeholder:text-[#526071]/65 transition-colors"
                  placeholder="+ Thêm việc hôm nay..."
                  title="Gõ kèm giờ nếu muốn: 9h-10h30 Họp team"
                  autoComplete="off"
                  value={newTaskInput}
                  onChange={(e) => {
                    const val = e.target.value;
                    setNewTaskInput(val);
                    writeDraft(`draft:dailyTask:${selectedDate}`, val);
                  }}
                  onKeyDown={handleAddTaskEnter}
                />
              </div>
              {rawPreview && !rawPreview.err && rawPreview.start && (
                <div className="mt-1 text-[11.5px]">
                  <span className="px-1.5 py-0.5 rounded bg-[#E6EEF7] text-[#3E5A7E] font-medium tabular-nums">
                    {rawPreview.start} – {rawPreview.end}
                  </span>{' '}
                  <span className="text-[#526071]">{rawPreview.title || '…'}</span>
                </div>
              )}
            </div>

            {/* Task List */}
            <div
              style={{
                backgroundImage:
                  'linear-gradient(to right, transparent 33px, rgba(196, 139, 159, 0.28) 33px, rgba(196, 139, 159, 0.28) 34px, transparent 34px)',
              }}
              className="space-y-0.5"
            >
              {dayTasks.length === 0 ? (
                <p className="py-3 text-[12.5px] text-[#526071]/70 dark:text-[#A0AEC0]/70">
                  Thêm việc ở trên hoặc chia từ Weekly Tasks.
                </p>
              ) : (() => {
                const isSettledDone = (t: DailyTask) => t.done && pendingDoneIds[t.id] === undefined;
                const passesFilter = (t: DailyTask) =>
                  !onlyUnscheduled || (!t.done && !getTaskStart(t));
                const activeStarredTasks = dayTasks
                  .filter((t) => t.isStarredToday && !isSettledDone(t) && passesFilter(t))
                  .sort((a, b) => (a.starredAt || 0) - (b.starredAt || 0));
                const activeMitTasks = dayTasks.filter(
                  (t) => !t.isStarredToday && t.mit && !isSettledDone(t) && passesFilter(t)
                );
                const activeNormalTasks = dayTasks.filter(
                  (t) => !t.isStarredToday && !t.mit && !isSettledDone(t) && passesFilter(t)
                );
                const settledDoneTasks = onlyUnscheduled ? [] : dayTasks.filter(isSettledDone);

                return (
                  <>
                    {activeStarredTasks.length > 0 && (
                      <div className="space-y-1 mb-1.5">
                        {activeStarredTasks.map(renderTaskRow)}
                      </div>
                    )}
                    {activeMitTasks.length > 0 && (
                      <div className="rounded-xl bg-[#FBF9F4] dark:bg-[#1B2027] p-1.5 mb-2 border border-amber-200/70">
                        <div className="text-[11.5px] font-semibold uppercase tracking-wide text-amber-700 mb-1 px-1">
                          ★ Trọng tâm (MIT)
                        </div>
                        {activeMitTasks.map(renderTaskRow)}
                      </div>
                    )}
                    {activeNormalTasks.map(renderTaskRow)}
                    {onlyUnscheduled &&
                      activeStarredTasks.length === 0 &&
                      activeMitTasks.length === 0 &&
                      activeNormalTasks.length === 0 && (
                        <p className="py-2 text-[12.5px] text-[#6B7686] dark:text-[#8A94A3]">
                          Tất cả việc chưa xong đã được xếp giờ.
                        </p>
                      )}
                    {!onlyUnscheduled &&
                      activeMitTasks.length === 0 &&
                      activeNormalTasks.length === 0 &&
                      settledDoneTasks.length > 0 && (
                        <p className="py-2 text-[12.5px] text-[#6B7686] dark:text-[#8A94A3]">
                          Đã hoàn thành hết việc hôm nay.
                        </p>
                      )}
                    {settledDoneTasks.length > 0 && (
                      <div className="pt-2 mt-1 border-t border-[#E2E5EA]/70 dark:border-[#333B47]/70">
                        <button
                          type="button"
                          onClick={() => setDoneSectionOpen((prev) => !prev)}
                          aria-expanded={doneSectionOpen}
                          className="w-full flex items-center justify-between gap-2 px-1.5 py-1.5 rounded-[8px] text-[12px] font-medium text-[#526071] dark:text-[#A0AEC0] hover:bg-[#EEF2F6]/80 dark:hover:bg-[#2A323D] cursor-pointer transition"
                        >
                          <span className="inline-flex items-center gap-1.5 tabular-nums">
                            {doneSectionOpen ? (
                              <ChevronDown className="w-4 h-4 shrink-0 text-[#8A94A3]" />
                            ) : (
                              <ChevronRight className="w-4 h-4 shrink-0 text-[#8A94A3]" />
                            )}
                            <span>Đã xong ({settledDoneTasks.length})</span>
                          </span>
                        </button>
                        {doneSectionOpen && (
                          <div className="pt-1.5 space-y-0.5">
                            {settledDoneTasks.map(renderTaskRow)}
                          </div>
                        )}
                      </div>
                    )}
                  </>
                );
              })()}
            </div>
          </section>
        </div>

        {/* LEFT COLUMN (1.25fr): Hourly Timeline (06:00 -> 23:00), sticky on wide screens */}
        <section className="daily-timeline-sticky bg-[#FFFFFF] dark:bg-[#21262E] border border-[#E2E5EA] dark:border-[#333B47] rounded-[16px] p-[16px] shadow-[var(--shadow-soft)] min-w-0 order-1">
          <div className="flex items-center justify-between gap-2 pb-3 mb-2 border-b border-[#E2E5EA]/80 dark:border-[#333B47] flex-wrap">
            <div className="min-w-0">
              <h2 className="font-semibold text-[15.5px] leading-tight text-[#1E2530] dark:text-[#F3F4F6]">
                Lịch theo khung giờ
              </h2>
              <div className="text-[12px] text-[#566170] dark:text-[#A0AEC0] mt-0.5 flex items-center gap-2">
                <span className="tabular-nums">06:00 – 23:00</span>
                {gLoading && <span className="text-[#6488B4]">· Đang tải lịch Google…</span>}
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0 flex-wrap justify-end">
              {/* Free-hours badge ("Quỹ giờ trống") */}
              <span
                title={
                  isOverbooked
                    ? `Quỹ giờ trống (${formatFreeHours(freeMinutes)}g) ít hơn tổng việc chưa xếp (${formatFreeHours(unscheduledMinutes)}g) — cân nhắc dời bớt sang ngày mai`
                    : `Tổng quỹ giờ còn trống đến 22:00`
                }
                className={`px-2.5 py-0.5 rounded-full text-[12px] font-medium tabular-nums whitespace-nowrap transition ${
                  isOverbooked
                    ? 'bg-[#F6F0E4] text-[#9A743B]'
                    : 'text-[#566170] dark:text-[#A0AEC0]'
                }`}
              >
                Còn trống {formatFreeHours(freeMinutes)} giờ
              </span>
              <button
                type="button"
                onClick={handleCopyFreeSlots}
                className="text-[12px] font-medium text-[#566170] dark:text-[#A0AEC0] hover:text-[#1E2530] dark:hover:text-[#F3F4F6] underline decoration-dotted decoration-[#C8BFAE] underline-offset-4 cursor-pointer whitespace-nowrap transition"
              >
                {copiedFreeSlots ? 'Đã chép lịch trống' : 'Copy lịch trống'}
              </button>
            </div>
          </div>

          {/* All-day Google Calendar Events */}
          {allDayEvents.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 mb-2.5 pb-2 border-b border-[#E2E5EA]/60 dark:border-[#333B47]">
              <span className="text-[11.5px] font-semibold uppercase tracking-wider text-[#526071] mr-1">
                Cả ngày
              </span>
              {allDayEvents.map((ev) => (
                <a
                  key={ev.id}
                  href={ev.htmlLink || undefined}
                  target="_blank"
                  rel="noreferrer"
                  style={{
                    backgroundColor: ev.colorHex,
                    color: ev.darkText ? '#1F2937' : '#FFFFFF',
                  }}
                  className="px-2.5 py-0.5 rounded-md text-[12px] font-medium truncate max-w-[240px] hover:brightness-95 transition"
                  title={`${ev.title}${ev.location ? ` · ${ev.location}` : ''}`}
                >
                  {ev.title}
                </a>
              ))}
            </div>
          )}

          {/* Hourly Rows (always 06:00 – 23:00) */}
          {(() => {
            const totalGridHeight = visibleHours.length * HOUR_HEIGHT;
            const hourRowIndex = new Map<number, number>();
            visibleHours.forEach((h, idx) => hourRowIndex.set(h, idx));

            // Map a minute-range [startMins, endMins) onto pixel { top, height } inside the grid
            const getIntervalRect = (
              rawStart: number,
              rawEnd: number
            ): { top: number; height: number } | null => {
              const s = Math.max(TIMELINE_START_MINS, rawStart);
              const e = Math.min(TIMELINE_END_MINS, rawEnd);
              if (e <= TIMELINE_START_MINS || s >= TIMELINE_END_MINS) return null;
              if (!collapseEmptyHours) {
                return {
                  top: Math.round((s - TIMELINE_START_MINS) * PX_PER_MIN),
                  height: Math.max(MIN_BLOCK_HEIGHT, Math.round((e - s) * PX_PER_MIN) - 2),
                };
              }
              let firstTop: number | null = null;
              let lastBottom: number | null = null;
              visibleHours.forEach((h, idx) => {
                const hs = h * 60;
                const he = hs + 60;
                const cs = Math.max(s, hs);
                const ce = Math.min(e, he);
                if (ce > cs) {
                  const segTop = idx * HOUR_HEIGHT + (cs - hs) * PX_PER_MIN;
                  const segBot = idx * HOUR_HEIGHT + (ce - hs) * PX_PER_MIN;
                  if (firstTop === null) firstTop = segTop;
                  lastBottom = segBot;
                }
              });
              if (firstTop === null || lastBottom === null) return null;
              return {
                top: Math.round(firstTop),
                height: Math.max(MIN_BLOCK_HEIGHT, Math.round(lastBottom - firstTop) - 2),
              };
            };

            const getMinuteY = (mins: number): number | null => {
              if (!collapseEmptyHours) {
                if (mins < TIMELINE_START_MINS || mins > TIMELINE_END_MINS) return null;
                return (mins - TIMELINE_START_MINS) * PX_PER_MIN;
              }
              const h = Math.floor(mins / 60);
              const idx = hourRowIndex.get(h);
              if (idx === undefined) return null;
              return idx * HOUR_HEIGHT + (mins - h * 60) * PX_PER_MIN;
            };

            // Build true-overlap layout lanes across ALL Google events and scheduled tasks
            const layoutEntries: TimelineLayoutEntry[] = [];
            timedEvents.forEach((ev) => {
              const s = ev.startMinutes ?? 0;
              const e = ev.endMinutes ?? s;
              if (e > TIMELINE_START_MINS && s < TIMELINE_END_MINS) {
                layoutEntries.push({
                  key: `ev-${ev.id}`,
                  start: Math.max(TIMELINE_START_MINS, s),
                  end: Math.min(TIMELINE_END_MINS, Math.max(s + 1, e)),
                });
              }
            });
            scheduledTasks.forEach((t) => {
              const st = getTaskStart(t);
              const sm = parseTimeToMinutes(st);
              if (sm === null) return;
              const dur =
                resizingTask && resizingTask.taskId === t.id
                  ? resizingTask.previewDuration
                  : getTaskDuration(t);
              const em = sm + Math.max(15, dur);
              if (em > TIMELINE_START_MINS && sm < TIMELINE_END_MINS) {
                layoutEntries.push({
                  key: `task-${t.id}`,
                  start: Math.max(TIMELINE_START_MINS, sm),
                  end: Math.min(TIMELINE_END_MINS, em),
                });
              }
            });
            const laneMap = computeTimelineLanes(layoutEntries);

            // Language-session breathing dots between back-to-back EN & ZH study tasks on 06:00-23:00
            const studyLangBlocks: Array<{
              id: string;
              group: 'en' | 'zh';
              startMinutes: number;
              endMinutes: number;
              laneCol: number;
              totalCols: number;
            }> = [];
            scheduledTasks.forEach((t) => {
              const st = getTaskStart(t);
              const sm = parseTimeToMinutes(st);
              if (sm === null) return;
              const dur =
                resizingTask && resizingTask.taskId === t.id
                  ? resizingTask.previewDuration
                  : getTaskDuration(t);
              const em = sm + Math.max(15, dur);
              if (sm < 6 * 60 || em > 23 * 60) return;
              const { resolvedAreaId } = resolveDailyTaskBreadcrumbs(t, store, weeklyPlanningNotes);
              const effAreaId = resolvedAreaId || t.area || '';
              const areaObj = store.areas.find((a) => a.id === effAreaId);
              const isStudyArea =
                effAreaId.toLowerCase().includes('learn') ||
                effAreaId.toLowerCase().includes('study') ||
                (areaObj?.n || '').toLowerCase().includes('học tập');
              if (!isStudyArea) return;
              const langGroup = classifyLanguageStudyGroup(t.t);
              if (!langGroup) return;
              const lane = laneMap.get(`task-${t.id}`) || { col: 0, totalCols: 1 };
              studyLangBlocks.push({
                id: t.id,
                group: langGroup,
                startMinutes: sm,
                endMinutes: em,
                laneCol: lane.col,
                totalCols: lane.totalCols,
              });
            });
            const languageBreathingDots: Array<{
              key: string;
              top: number;
              leftPct: number;
            }> = [];
            const seenBoundaryKeys = new Set<string>();
            for (const a of studyLangBlocks) {
              for (const b of studyLangBlocks) {
                if (a.id === b.id || a.group === b.group) continue;
                if (a.endMinutes !== b.startMinutes) continue;
                const y = getMinuteY(b.startMinutes);
                if (y === null) continue;
                const dedupKey = `${b.startMinutes}-${b.laneCol}-${b.totalCols}`;
                if (seenBoundaryKeys.has(dedupKey)) continue;
                seenBoundaryKeys.add(dedupKey);
                languageBreathingDots.push({
                  key: `${a.id}__${b.id}`,
                  top: y,
                  leftPct: ((b.laneCol + 0.5) / Math.max(1, b.totalCols)) * 100,
                });
              }
            }

            const nowLineTop = showNowMarker ? getMinuteY(nowTotalMins) : null;
            const activeSlotMins = activeSlotTime ? parseTimeToMinutes(activeSlotTime) : null;
            const activeSlotTopRaw = activeSlotMins !== null ? getMinuteY(activeSlotMins) : null;

            // Compute collision-free visualTop (render-only; NEVER mutates startTime in localStorage)
            // so short 15m-25m blocks rendered at MIN_BLOCK_HEIGHT (24px) never cover the next block.
            const visualRectMap = new Map<string, { top: number; height: number }>();
            let maxVisualBottom = totalGridHeight;
            {
              const items: Array<{
                key: string;
                startMins: number;
                rawTop: number;
                height: number;
                x0: number;
                x1: number;
              }> = [];
              timedEvents.forEach((ev) => {
                const sm = ev.startMinutes ?? 0;
                const em = ev.endMinutes ?? 0;
                const r = getIntervalRect(sm, em);
                if (!r) return;
                const lane = laneMap.get(`ev-${ev.id}`) || { col: 0, totalCols: 1 };
                items.push({
                  key: `ev-${ev.id}`,
                  startMins: sm,
                  rawTop: r.top,
                  height: r.height,
                  x0: lane.col / lane.totalCols,
                  x1: (lane.col + 1) / lane.totalCols,
                });
              });
              scheduledTasks.forEach((t) => {
                const sm = parseTimeToMinutes(getTaskStart(t));
                if (sm === null) return;
                const isRes = resizingTask?.taskId === t.id;
                const dur = isRes ? resizingTask.previewDuration : getTaskDuration(t);
                const r = getIntervalRect(sm, sm + dur);
                if (!r) return;
                const lane = laneMap.get(`task-${t.id}`) || { col: 0, totalCols: 1 };
                items.push({
                  key: `task-${t.id}`,
                  startMins: sm,
                  rawTop: r.top,
                  height: r.height,
                  x0: lane.col / lane.totalCols,
                  x1: (lane.col + 1) / lane.totalCols,
                });
              });
              items.sort((a, b) => a.startMins - b.startMins || a.rawTop - b.rawTop);

              const placed: Array<{ x0: number; x1: number; visualBottom: number }> = [];
              for (const item of items) {
                let prevMaxBottom = -Infinity;
                for (const p of placed) {
                  if (item.x0 < p.x1 - 0.001 && p.x0 < item.x1 - 0.001) {
                    if (p.visualBottom > prevMaxBottom) prevMaxBottom = p.visualBottom;
                  }
                }
                const visualTop =
                  prevMaxBottom > -Infinity
                    ? Math.max(item.rawTop, prevMaxBottom + 2)
                    : item.rawTop;
                const visualBottom = visualTop + item.height;
                placed.push({ x0: item.x0, x1: item.x1, visualBottom });
                visualRectMap.set(item.key, { top: visualTop, height: item.height });
                if (visualBottom + 6 > maxVisualBottom) maxVisualBottom = visualBottom + 6;
              }
            }

            const popoverTop =
              activeSlotTopRaw !== null
                ? Math.max(4, Math.min(Math.max(4, maxVisualBottom - 130), activeSlotTopRaw + 4))
                : null;

            return (
              <div
                ref={timelineScrollRef}
                style={{ maxHeight: 'calc(100vh - 140px)', position: 'relative' }}
                className="overflow-y-auto overflow-x-hidden pr-1 -mr-1 scroll-smooth"
              >
              <div
                className="relative select-none daily-timeline-temp-bg"
                style={{ height: maxVisualBottom }}
                onMouseLeave={() => setHoveredHalfSlot(null)}
              >
                {/* Background Grid: 48px hour rows split into two 24px (:00 / :30) sub-slots */}
                {visibleHours.map((hour, rowIdx) => {
                  const hourStr = `${P2(hour)}:00`;
                  const halfStr = `${P2(hour)}:30`;
                  const isNowRow = showNowMarker && nowHour === hour;
                  const isHourLabelNearNow =
                    nowLineTop !== null && Math.abs(rowIdx * HOUR_HEIGHT - nowLineTop) < 20;
                  const isHalfLabelNearNow =
                    nowLineTop !== null &&
                    Math.abs(rowIdx * HOUR_HEIGHT + HALF_HOUR_HEIGHT - nowLineTop) < 20;
                  const isDrop00 = dragOverSlotTime === hourStr && draggingTaskIdRef.current !== null;
                  const isDrop30 = dragOverSlotTime === halfStr && draggingTaskIdRef.current !== null;
                  const showHalfLabel =
                    !isHalfLabelNearNow && (hoveredHalfSlot === halfStr || isDrop30);

                  const handleRowDragOver = (e: React.DragEvent<HTMLDivElement>) => {
                    e.preventDefault();
                    e.dataTransfer.dropEffect = 'move';
                    const rect = e.currentTarget.getBoundingClientRect();
                    const offsetY = Math.max(0, e.clientY - rect.top);
                    const subMins = Math.floor(offsetY / HALF_HOUR_HEIGHT) >= 1 ? 30 : 0;
                    const slotStr = `${P2(hour)}:${P2(subMins)}`;
                    if (dragOverSlotTime !== slotStr) setDragOverSlotTime(slotStr);
                  };

                  const handleRowDrop = (e: React.DragEvent<HTMLDivElement>) => {
                    e.preventDefault();
                    const rect = e.currentTarget.getBoundingClientRect();
                    const offsetY = Math.max(0, e.clientY - rect.top);
                    const subMins = Math.floor(offsetY / HALF_HOUR_HEIGHT) >= 1 ? 30 : 0;
                    const slotStr = `${P2(hour)}:${P2(subMins)}`;
                    const droppedId =
                      e.dataTransfer.getData('text/plain') || draggingTaskIdRef.current;
                    draggingTaskIdRef.current = null;
                    setDraggingTaskId(null);
                    setDragOverSlotTime(null);
                    if (droppedId) {
                      const t = dayTasks.find((x) => x.id === droppedId);
                      requestDailySchedule(droppedId, slotStr, t?.durationMinutes || 45, 'timeline');
                    }
                  };

                  return (
                    <div
                      key={hour}
                      style={{ top: rowIdx * HOUR_HEIGHT, height: HOUR_HEIGHT }}
                      onDragOver={handleRowDragOver}
                      onDragEnter={handleRowDragOver}
                      onDragLeave={(e) => {
                        if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                          setDragOverSlotTime(null);
                        }
                      }}
                      onDrop={handleRowDrop}
                      className="absolute left-0 right-0 flex"
                    >
                      {/* Left time label column (min-width 82px, padding-left 6px, padding-right 10px) */}
                      <div
                        style={{
                          width: TIME_COL_WIDTH,
                          minWidth: '82px',
                          paddingLeft: '6px',
                          paddingRight: '10px',
                          boxSizing: 'border-box',
                        }}
                        className="shrink-0 relative text-right select-none whitespace-nowrap"
                      >
                        <div
                          style={{
                            visibility: isHourLabelNearNow ? 'hidden' : 'visible',
                          }}
                          className="flex items-center justify-end gap-1 pt-0.5"
                        >
                          <span
                            style={{
                              fontSize: '12px',
                              color: isNowRow ? undefined : '#566170',
                            }}
                            className={`leading-none font-medium tabular-nums ${
                              isNowRow
                                ? 'text-[#6488B4] dark:text-[#7CA0CC] font-semibold'
                                : 'dark:!text-[#A0AEC0]'
                            }`}
                          >
                            {hourStr}
                          </span>
                          {hour === 6 && (
                            <span
                              style={{
                                fontSize: '11.5px',
                                color: '#9E9487',
                                marginLeft: '1px',
                                pointerEvents: 'none',
                              }}
                              className="tabular-nums"
                            >
                              am
                            </span>
                          )}
                          {hour === 12 && (
                            <span
                              style={{
                                fontSize: '11.5px',
                                color: '#9E9487',
                                marginLeft: '1px',
                                pointerEvents: 'none',
                              }}
                              className="tabular-nums"
                            >
                              pm
                            </span>
                          )}
                          <span
                            aria-hidden="true"
                            style={{
                              width: '7px',
                              height: '1px',
                              background: '#CFC7B9',
                            }}
                            className="shrink-0 dark:!bg-[#475264]"
                          />
                        </div>
                        {showHalfLabel ? (
                          <div
                            style={{ top: HALF_HOUR_HEIGHT - 6 }}
                            className="absolute right-2 text-[11.5px] leading-none tabular-nums text-[#566170] dark:text-[#A0AEC0] pointer-events-none"
                          >
                            {halfStr}
                          </div>
                        ) : (
                          <span
                            aria-hidden="true"
                            onMouseEnter={() => setHoveredHalfSlot(halfStr)}
                            style={{
                              position: 'absolute',
                              top: HALF_HOUR_HEIGHT,
                              right: '3px',
                              width: '2.5px',
                              height: '2.5px',
                              borderRadius: '999px',
                              background: '#D8D1C5',
                              transform: 'translateY(-50%)',
                            }}
                            className="dark:!bg-[#475264]"
                          />
                        )}
                      </div>

                      {/* Right clickable/droppable 2 × 22px sub-slots */}
                      <div className="flex-1 min-w-0 flex flex-col">
                        <div
                          data-timeline-slot="1"
                          onMouseEnter={() => setHoveredHalfSlot(hourStr)}
                          onClick={() => {
                            setActiveSlotTime(activeSlotTime === hourStr ? null : hourStr);
                            setSlotInput('');
                          }}
                          style={{ height: HALF_HOUR_HEIGHT }}
                          className={`border-t border-[#E2E5EA] dark:border-[#333B47]/80 cursor-pointer transition-colors ${
                            isDrop00
                              ? 'bg-[#E6EEF7] dark:bg-[#6488B4]/25 ring-1 ring-inset ring-dashed ring-[#6488B4]/70'
                              : 'hover:bg-[#F7F5F0]/75 dark:hover:bg-[#1C2129]/60'
                          }`}
                        >
                          {isDrop00 && (
                            <span className="text-[11.5px] font-medium text-[#6488B4] pl-2 leading-[24px] tabular-nums pointer-events-none">
                              Thả vào {hourStr}
                            </span>
                          )}
                        </div>
                        <div
                          data-timeline-slot="1"
                          onMouseEnter={() => setHoveredHalfSlot(halfStr)}
                          onClick={() => {
                            setActiveSlotTime(activeSlotTime === halfStr ? null : halfStr);
                            setSlotInput('');
                          }}
                          style={{ height: HALF_HOUR_HEIGHT }}
                          className={`relative cursor-pointer transition-colors ${
                            isDrop30
                              ? 'bg-[#E6EEF7] dark:bg-[#6488B4]/25 ring-1 ring-inset ring-dashed ring-[#6488B4]/70'
                              : 'hover:bg-[#F7F5F0]/75 dark:hover:bg-[#1C2129]/60'
                          }`}
                        >
                          <div
                            aria-hidden="true"
                            style={{
                              position: 'absolute',
                              top: 0,
                              left: 0,
                              right: 0,
                              borderTop: '1px dotted #E8E1D5',
                              pointerEvents: 'none',
                            }}
                            className="dark:!border-t-[#333B47]/45"
                          />
                          {isDrop30 && (
                            <span className="text-[11.5px] font-medium text-[#6488B4] pl-2 leading-[24px] tabular-nums pointer-events-none">
                              Thả vào {halfStr}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}

                {/* Current Time Indicator Line (1.5px #6488B4 + 6px dot + single HH:mm label) */}
                {nowLineTop !== null && (
                  <div
                    style={{
                      top: !collapseEmptyHours
                        ? (nowTotalMins - 360) * (HOUR_HEIGHT / 60)
                        : nowLineTop,
                      left: 0,
                      right: 0,
                      pointerEvents: 'none',
                      zIndex: 25,
                    }}
                    className="absolute flex items-center -translate-y-1/2"
                  >
                    <div
                      style={{
                        width: TIME_COL_WIDTH,
                        minWidth: '82px',
                        paddingLeft: '6px',
                        paddingRight: '10px',
                        boxSizing: 'border-box',
                      }}
                      className="shrink-0 flex items-center justify-end whitespace-nowrap"
                    >
                      <span
                        style={{
                          fontSize: '11.5px',
                          fontVariantNumeric: 'tabular-nums',
                          padding: '1px 4px',
                          color: '#6488B4',
                        }}
                        className="rounded leading-tight font-semibold bg-[#FFFDF8] dark:bg-[#191D24] dark:!text-[#9EC0E2]"
                      >
                        {nowLabel}
                      </span>
                    </div>
                    <span
                      style={{
                        width: '6px',
                        height: '6px',
                        marginLeft: '-3px',
                        boxShadow: '0 0 0 3px rgba(100, 136, 180, 0.18)',
                      }}
                      className="rounded-full bg-[#6488B4] shrink-0"
                    />
                    <span
                      aria-hidden="true"
                      style={{
                        width: '4px',
                        height: '4px',
                        borderRadius: '999px',
                        border: '1px solid #6488B4',
                        background: '#F7F5F0',
                        pointerEvents: 'none',
                        flexShrink: 0,
                      }}
                    />
                    <span
                      style={{ height: '1.5px', backgroundColor: '#6488B4' }}
                      className="flex-1"
                    />
                    <span
                      aria-hidden="true"
                      style={{
                        width: '4px',
                        height: '4px',
                        borderRadius: '999px',
                        border: '1px solid #6488B4',
                        background: '#F7F5F0',
                        pointerEvents: 'none',
                        flexShrink: 0,
                      }}
                    />
                  </div>
                )}

                {/* Breathing dots between consecutive English & Chinese study blocks */}
                {languageBreathingDots.map((dot) => (
                  <div
                    key={dot.key}
                    title="Hai phiên ngoại ngữ nối liền"
                    style={{
                      position: 'absolute',
                      top: dot.top,
                      left: `calc(${TIME_COL_WIDTH}px + (100% - ${TIME_COL_WIDTH}px) * ${dot.leftPct / 100})`,
                      width: '5px',
                      height: '5px',
                      borderRadius: '9999px',
                      backgroundColor: '#C29B61',
                      transform: 'translate(-50%, -50%)',
                      pointerEvents: 'none',
                      zIndex: 26,
                    }}
                  />
                ))}

                {/* 12:00 and 18:00 Time Division Marks */}
                {[
                  { label: '12:00', top: (12 * 60 - 360) * (HOUR_HEIGHT / 60) },
                  { label: '18:00', top: (18 * 60 - 360) * (HOUR_HEIGHT / 60) },
                ].map((mark) => (
                  <div
                    key={mark.label}
                    aria-hidden="true"
                    style={{
                      position: 'absolute',
                      top: mark.top,
                      right: '8px',
                      transform: 'translateY(-50%)',
                      fontSize: '9px',
                      letterSpacing: '0.2em',
                      color: '#C4B9A8',
                      pointerEvents: 'none',
                      zIndex: 2,
                    }}
                    className="dark:!text-[#475264]"
                  >
                    · ✦ ·
                  </div>
                ))}

                {/* Absolute Proportional Overlay for Google Calendar Events + Scheduled Tasks */}
                <div
                  style={{ left: TIME_COL_WIDTH }}
                  className="absolute top-0 right-0 bottom-0 pointer-events-none z-10"
                >
                  {/* 1. Google Calendar Events: unified soothing mist style, with custom color support */}
                  {(() => {
                    const maxEndMins = timedEvents.reduce(
                      (maxVal, e) => Math.max(maxVal, e.endMinutes ?? 0),
                      -1
                    );
                    return timedEvents.map((ev) => {
                      const startM = ev.startMinutes ?? 0;
                      const endM = ev.endMinutes ?? 0;
                      const isLatestGcal = maxEndMins >= 0 && endM === maxEndMins;
                      const rect = visualRectMap.get(`ev-${ev.id}`) || getIntervalRect(startM, endM);
                      if (!rect) return null;
                      const durMins = endM - startM;
                      const allowTwoLines = durMins >= 60;
                      const lane = laneMap.get(`ev-${ev.id}`) || { col: 0, totalCols: 1 };
                      const hasCustom = Boolean(ev.customColorHex);
                      const evStyle = hasCustom
                        ? getDomainBlockStyle({ blockColor: ev.customColorHex })
                        : GOOGLE_EVENT_BLOCK_STYLE;
                      const activeColor = ev.customColorHex || evStyle.accent;
                      const isEndedGcal = isViewingToday && endM < nowTotalMins;
                      const textColor = evStyle.text;
                      const posStyle: React.CSSProperties =
                        lane.totalCols === 1
                          ? { left: 4, right: 4 }
                          : {
                              left: `calc(${(lane.col / lane.totalCols) * 100}% + ${lane.col === 0 ? 4 : 2}px)`,
                              width: `calc(${(1 / lane.totalCols) * 100}% - ${lane.col === 0 || lane.col === lane.totalCols - 1 ? 6 : 4}px)`,
                            };

                      return (
                        <div
                          key={`ev-${ev.id}`}
                          data-timeline-item="1"
                          title={`${ev.start}–${ev.end} · ${ev.title}${ev.location ? ` · ${ev.location}` : ''}`}
                          style={{
                            top: rect.top,
                            height: rect.height,
                            padding: '2px 10px',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '6px',
                            boxSizing: 'border-box',
                            overflow: 'hidden',
                            ...posStyle,
                            backgroundColor: evStyle.bg,
                            border: `1px solid ${evStyle.border}`,
                            borderLeft: `4px solid ${evStyle.accent}`,
                            color: textColor,
                            ...(isEndedGcal ? { opacity: 0.85 } : {}),
                            ...(isLatestGcal
                              ? {
                                  borderBottomLeftRadius: '10px',
                                  borderBottomRightRadius: '10px',
                                }
                              : {}),
                          }}
                          className="group/gcal absolute rounded-[10px] pointer-events-none overflow-hidden shadow-xs dark:!bg-[#242830] dark:!border-[#3A404B] dark:!text-[#D1D5DB]"
                        >
                        <div
                          onDoubleClick={(e) => {
                            if (!ev.htmlLink) return;
                            e.stopPropagation();
                            const a = document.createElement('a');
                            a.href = ev.htmlLink;
                            a.target = '_blank';
                            a.rel = 'noopener noreferrer';
                            a.click();
                          }}
                          title={
                            ev.htmlLink
                              ? `${ev.start}–${ev.end} · ${ev.title} (Nhấp đúp để mở trên Google Calendar)`
                              : `${ev.start}–${ev.end} · ${ev.title}`
                          }
                          className={`pointer-events-auto flex w-full max-w-full items-center gap-[6px] min-w-0 ${
                            ev.htmlLink ? 'cursor-pointer' : ''
                          }`}
                        >
                          <span
                            style={{
                              color: isEndedGcal ? '#566170' : textColor,
                              fontSize: '11.5px',
                              whiteSpace: 'nowrap',
                              flexShrink: 0,
                            }}
                            className="font-semibold tabular-nums opacity-90 dark:!text-[#9EC0E2]"
                          >
                            {ev.start}–{ev.end}
                          </span>
                          <span
                            style={{
                              color: textColor,
                              fontSize: '12.5px',
                              fontWeight: 500,
                              lineHeight: 1.2,
                              ...(allowTwoLines
                                ? {
                                    display: '-webkit-box',
                                    WebkitLineClamp: 2,
                                    WebkitBoxOrient: 'vertical',
                                    overflow: 'hidden',
                                  }
                                : {
                                    whiteSpace: 'nowrap',
                                    overflow: 'hidden',
                                    textOverflow: 'ellipsis',
                                  }),
                            }}
                            className="flex-1 min-w-0 dark:!text-[#F3F4F6]"
                          >
                            {ev.title}
                          </span>

                          {/* 12px Color Dot Button */}
                          <button
                            type="button"
                            onClick={(e) => openColorPicker(e, 'google', ev.id, activeColor)}
                            title="Đổi màu"
                            aria-label="Đổi màu sự kiện"
                            style={{ backgroundColor: activeColor }}
                            className={`w-2.5 h-2.5 rounded-full cursor-pointer shrink-0 transition ring-1 ring-black/20 hover:scale-125 focus:opacity-100 ${
                              colorPickerTarget?.id === ev.id
                                ? 'opacity-100 ring-2 ring-[#6488B4]'
                                : 'opacity-0 group-hover/gcal:opacity-100'
                            }`}
                          />
                        </div>
                      </div>
                    );
                  });
                  })()}

                  {/* Vertical connecting thread across scheduled personal tasks */}
                  {(() => {
                    const centers: number[] = [];
                    scheduledTasks.forEach((t) => {
                      const st = getTaskStart(t);
                      const startMins = parseTimeToMinutes(st);
                      if (startMins === null) return;
                      const isResizing = resizingTask?.taskId === t.id;
                      const displayDur = isResizing
                        ? resizingTask.previewDuration
                        : getTaskDuration(t);
                      const rect =
                        visualRectMap.get(`task-${t.id}`) ||
                        getIntervalRect(startMins, startMins + displayDur);
                      if (rect) centers.push(rect.top + rect.height / 2);
                    });
                    if (centers.length < 2) return null;
                    const minCenter = Math.min(...centers);
                    const maxCenter = Math.max(...centers);
                    if (maxCenter <= minCenter) return null;
                    return (
                      <div
                        aria-hidden="true"
                        style={{
                          position: 'absolute',
                          top: minCenter,
                          height: maxCenter - minCenter,
                          left: '4px',
                          width: '1px',
                          background: 'rgba(100, 136, 180, 0.22)',
                          pointerEvents: 'none',
                          zIndex: 1,
                        }}
                      />
                    );
                  })()}

                  {/* 2. Scheduled Personal Tasks: custom color or solid #6488B4 background with high-contrast text */}
                  {(() => {
                    const earliestTaskId = (() => {
                      let minM = Infinity;
                      let bestId: string | null = null;
                      scheduledTasks.forEach((t) => {
                        const sm = parseTimeToMinutes(getTaskStart(t));
                        const dur = getTaskDuration(t);
                        if (sm !== null && dur > 25 && sm < minM) {
                          minM = sm;
                          bestId = t.id;
                        }
                      });
                      return bestId;
                    })();

                    return scheduledTasks.map((t) => {
                      const st = getTaskStart(t);
                      const startMins = parseTimeToMinutes(st);
                      if (startMins === null) return null;
                      const isEarliest = t.id === earliestTaskId;
                      const isResizing = resizingTask?.taskId === t.id;
                      const displayDur = isResizing
                        ? resizingTask.previewDuration
                        : getTaskDuration(t);
                      const endMins = startMins + displayDur;
                      const rect =
                        visualRectMap.get(`task-${t.id}`) || getIntervalRect(startMins, endMins);
                      if (!rect) return null;
                      const en = formatHMFromMinutes(endMins);
                      const isPinned =
                        activeFocusTask?.sourceType === 'daily' && activeFocusTask?.id === t.id;
                      const isCompactRow = displayDur <= 35;
                      const allowTwoLines = displayDur >= 60;
                      const isMidSingleRow = displayDur <= 50;
                      const lane = laneMap.get(`task-${t.id}`) || { col: 0, totalCols: 1 };
                      const maxByDay = Math.max(15, 23 * 60 + 30 - startMins);
                      const posStyle: React.CSSProperties =
                        lane.totalCols === 1
                          ? { left: 4, right: 4 }
                          : {
                              left: `calc(${(lane.col / lane.totalCols) * 100}% + ${lane.col === 0 ? 4 : 2}px)`,
                              width: `calc(${(1 / lane.totalCols) * 100}% - ${lane.col === 0 || lane.col === lane.totalCols - 1 ? 6 : 4}px)`,
                            };

                      const areaObj = store.areas.find((a) => a.id === t.area);
                      const tlLinkedMgEarly = t.mid
                        ? store.months.find((m) => m.id === t.mid)
                        : undefined;
                      const tlYgIdEarly =
                        t.linkedGoalId || tlLinkedMgEarly?.yid || tlLinkedMgEarly?.linkedGoalId;
                      const tlGoalAccentHex = tlYgIdEarly
                        ? yearlyExtras?.[selectedYear]?.byGoalId?.[tlYgIdEarly]?.accentColor
                        : undefined;
                      const blockStyle = getDomainBlockStyle({
                        areaName: areaObj?.n,
                        areaId: t.area,
                        accentColor: tlGoalAccentHex,
                        blockColor: t.blockColor,
                      });
                      const taskBg = blockStyle.bg;
                      const isLight = true;
                      const textColor = blockStyle.text;
                      const timeTextColor = blockStyle.timeColor;
                      const borderCls = '';

                    const handleStartResize = (e: React.PointerEvent<HTMLDivElement>) => {
                      if (!onScheduleDailyTask) return;
                      e.stopPropagation();
                      e.preventDefault();
                      const baseDur = getTaskDuration(t);
                      let maxByGoogle = maxByDay;
                      timedEvents.forEach((ev) => {
                        const evStart = ev.startMinutes ?? parseTimeToMinutes(ev.start);
                        if (evStart !== null && evStart > startMins) {
                          const gap = Math.floor((evStart - startMins) / 15) * 15;
                          maxByGoogle = Math.min(maxByGoogle, Math.max(15, gap));
                        }
                      });
                      const maxDur = Math.max(15, Math.min(maxByDay, maxByGoogle));
                      const clampedBase = Math.max(15, Math.min(maxDur, baseDur));
                      const nextState = {
                        taskId: t.id,
                        startY: e.clientY,
                        startMins,
                        startStr: st,
                        baseDuration: clampedBase,
                        previewDuration: clampedBase,
                        maxDuration: maxDur,
                      };
                      resizingTaskRef.current = nextState;
                      setResizingTask(nextState);
                      try {
                        e.currentTarget.setPointerCapture(e.pointerId);
                      } catch {
                        // Ignore browsers that reject synthetic pointer capture
                      }
                    };

                    return (
                      <div
                        key={t.id}
                        data-timeline-item="1"
                        title={`${st}${en ? `–${en}` : ''} · ${t.t}`}
                        draggable={!isResizing}
                        onDragStart={(e) => {
                          if (isResizing) {
                            e.preventDefault();
                            return;
                          }
                          draggingTaskIdRef.current = t.id;
                          setDraggingTaskId(t.id);
                          e.dataTransfer.setData('text/plain', t.id);
                          e.dataTransfer.effectAllowed = 'move';
                        }}
                        onDragEnd={() => {
                          draggingTaskIdRef.current = null;
                          setDraggingTaskId(null);
                          setDragOverSlotTime(null);
                        }}
                        onMouseEnter={() => setHoveredTaskId(t.id)}
                        onMouseLeave={() => setHoveredTaskId((prev) => (prev === t.id ? null : prev))}
                        style={{
                          top: rect.top,
                          height: rect.height,
                          padding: '2px 10px',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '6px',
                          boxSizing: 'border-box',
                          overflow: 'hidden',
                          ...posStyle,
                          backgroundColor: blockStyle.bg,
                          color: textColor,
                          border:
                            hoveredTaskId === t.id
                              ? `1.5px solid ${blockStyle.accent}`
                              : `1px solid ${blockStyle.border}`,
                          borderLeft:
                            !t.done && (t.rescheduleCount || 0) >= 3
                              ? `4px dashed ${blockStyle.accent}`
                              : `4px solid ${blockStyle.accent}`,
                          ...(hoveredTaskId === t.id
                            ? {
                                boxShadow: '0 0 0 2px rgba(100, 136, 180, 0.14)',
                              }
                            : {}),
                        }}
                        className={`group/slot absolute pointer-events-auto rounded-[10px] transition-[border-color,box-shadow,background-color] overflow-hidden shadow-xs dark:!bg-[#21262E] dark:!border-[#333B47] ${
                          borderCls
                        } ${
                          isResizing
                            ? 'ring-2 ring-[#6488B4]/50 shadow-md cursor-ns-resize z-30'
                            : hoveredTaskId === t.id
                              ? 'cursor-grab z-30'
                              : 'cursor-grab z-10 hover:z-20 hover:brightness-[0.985]'
                        }`}
                      >
                        {displayDur >= 90 && (
                          <div
                            aria-hidden="true"
                            style={{
                              position: 'absolute',
                              left: 0,
                              right: 0,
                              top: 45 * PX_PER_MIN,
                              borderTop: isLight
                                ? '1px dashed rgba(31, 41, 55, 0.24)'
                                : '1px dashed rgba(255, 255, 255, 0.45)',
                              pointerEvents: 'none',
                            }}
                          />
                        )}
                        <input
                          type="checkbox"
                          checked={t.done}
                          onChange={() => handleToggleTaskWithAnim(t)}
                          onClick={(e) => e.stopPropagation()}
                          className={`shrink-0 cursor-pointer transition-opacity ${
                            isCompactRow
                              ? 'w-3 h-3'
                              : isMidSingleRow
                                ? 'w-3.5 h-3.5'
                                : 'w-3.5 h-3.5 mt-[2px]'
                          } ${isLight ? 'accent-[#6488B4]' : 'accent-white'} ${
                            t.done ? 'opacity-100' : 'opacity-0 group-hover/slot:opacity-100 focus:opacity-100'
                          }`}
                        />
                        {!isCompactRow && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              if (!onUpdateDailyTaskArea) return;
                              const findByKind = (k: 'work' | 'learn' | 'self') =>
                                store.areas.find((a) => {
                                  const idL = a.id.toLowerCase();
                                  const nL = a.n.toLowerCase();
                                  if (k === 'self') return idL.includes('health') || idL.includes('self') || nL.includes('bản thân') || nL.includes('sức khỏe');
                                  if (k === 'learn') return idL.includes('learn') || idL.includes('study') || nL.includes('học tập');
                                  return idL === 'work' || nL.includes('công việc');
                                })?.id;
                              const cycleIds = Array.from(
                                new Set([findByKind('work'), findByKind('learn'), findByKind('self')].filter((x): x is string => Boolean(x)))
                              );
                              const ids = cycleIds.length >= 2 ? cycleIds : store.areas.map((a) => a.id);
                              if (ids.length < 2) return;
                              const curArea = t.area || store.areas[0]?.id || 'work';
                              const idx = ids.indexOf(curArea);
                              const nextAreaId = ids[(idx >= 0 ? idx + 1 : 0) % ids.length];
                              requestDailyArea(t, nextAreaId, 'timeline');
                            }}
                              aria-label="Đổi lĩnh vực"
                              className={`shrink-0 flex items-center p-0.5 rounded-full hover:ring-2 hover:ring-white/60 cursor-pointer bg-transparent border-0 ${
                                isMidSingleRow ? '' : 'mt-[2px]'
                              }`}
                            >
                            <AreaDot areas={store.areas} areaId={t.area} />
                          </button>
                        )}
                        <span
                          style={{
                            color: timeTextColor,
                            fontSize: '11.5px',
                            whiteSpace: 'nowrap',
                            flexShrink: 0,
                          }}
                          className={`font-semibold tabular-nums dark:!text-[#CBD5E1] ${isResizing ? 'underline' : ''}`}
                        >
                          {isResizing
                            ? `${st} – ${en} · ${displayDur}p`
                            : `${st}${en ? `–${en}` : ''}`}
                        </span>
                        <div className="flex-1 min-w-0 pr-0">
                          {(() => {
                            const isTimelinePending = pendingDoneIds[t.id] !== undefined;
                            const tlLinkedMg = t.mid
                              ? store.months.find((m) => m.id === t.mid)
                              : undefined;
                            const tlYgId =
                              t.linkedGoalId || tlLinkedMg?.yid || tlLinkedMg?.linkedGoalId;
                            const tlStrikeColor =
                              (tlYgId
                                ? yearlyExtras?.[selectedYear]?.byGoalId?.[tlYgId]?.accentColor
                                : undefined) ||
                              t.blockColor ||
                              getAreaColorSpec(store.areas, t.area).dotHex ||
                              '#6488B4';
                            return (
                              <span
                                style={{
                                  color: textColor,
                                  fontSize: '12.5px',
                                  fontWeight: 500,
                                  lineHeight: 1.2,
                                  ...(allowTwoLines
                                    ? {
                                        display: '-webkit-box',
                                        WebkitLineClamp: 2,
                                        WebkitBoxOrient: 'vertical',
                                        overflow: 'hidden',
                                      }
                                    : {
                                        display: 'block',
                                        whiteSpace: 'nowrap',
                                        overflow: 'hidden',
                                        textOverflow: 'ellipsis',
                                      }),
                                  ...(isTimelinePending
                                    ? ({
                                        '--strike-color': tlStrikeColor,
                                        opacity: 0.72,
                                      } as React.CSSProperties)
                                    : {}),
                                }}
                                className={`task-strike ${
                                  isTimelinePending
                                    ? 'task-strike-anim font-medium'
                                    : t.done
                                      ? 'task-strike-done opacity-70'
                                      : 'font-medium'
                                }`}
                              >
                                {t.t}
                              </span>
                            );
                          })()}
                        </div>

                        {/* Hover Action Strip (overlay on right so title never clips awkwardly) */}
                        <div
                          onClick={(e) => e.stopPropagation()}
                          style={{ backgroundColor: taskBg }}
                          className={`flex items-center gap-1 rounded-[5px] px-1 shrink-0 transition-opacity ${
                            isCompactRow
                              ? 'absolute right-1 top-1/2 -translate-y-1/2 h-[14px]'
                              : 'absolute right-1.5 top-1 h-[20px]'
                          } ${
                            colorPickerTarget?.id === t.id
                              ? 'opacity-100'
                              : 'opacity-0 pointer-events-none group-hover/slot:opacity-100 group-hover/slot:pointer-events-auto focus-within:opacity-100 focus-within:pointer-events-auto'
                          }`}
                        >
                          {onPinFocusTask && (
                            <button
                              type="button"
                              onClick={() => onPinFocusTask({ sourceType: 'daily', id: t.id, title: t.t })}
                              title="Ghim vào bộ đếm 25:00"
                              style={{ color: isPinned ? '#F59E0B' : textColor }}
                              className="p-0.5 rounded cursor-pointer shrink-0 hover:bg-black/15 transition"
                            >
                              <Clock className="w-3 h-3" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={(e) => openColorPicker(e, 'task', t.id, blockStyle.accent)}
                            title="Đổi màu"
                            aria-label="Đổi màu việc"
                            style={{ backgroundColor: blockStyle.accent }}
                            className="w-2.5 h-2.5 rounded-full cursor-pointer shrink-0 transition ring-1 ring-black/20 hover:scale-125"
                          />
                          {onScheduleDailyTask && (
                            <button
                              type="button"
                              onClick={() => requestDailySchedule(t.id, null, undefined, 'timeline')}
                              title="Gỡ khỏi khung giờ (giữ lại trong Việc hôm nay)"
                              style={{ color: textColor }}
                              className="p-0.5 rounded cursor-pointer shrink-0 hover:bg-black/15 hover:text-rose-200 transition"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          )}
                        </div>

                        {/* 8px bottom-edge duration resize handle (Pointer Events: mouse + touch) */}
                        {onScheduleDailyTask && !isCompactRow && (
                          <div
                            draggable={false}
                            onPointerDown={handleStartResize}
                            onClick={(e) => e.stopPropagation()}
                            aria-label="Đổi thời lượng việc"
                            className="group/resize absolute left-0 right-0 bottom-0 h-[8px] cursor-ns-resize touch-none flex items-center justify-center rounded-b-[7px]"
                          >
                            <span
                              style={{ backgroundColor: textColor }}
                              className={`h-[2.5px] rounded-full transition-all ${
                                isResizing
                                  ? 'w-12 opacity-95'
                                  : 'w-8 opacity-0 group-hover/slot:opacity-60 group-hover/resize:opacity-90 group-hover/resize:w-12'
                              }`}
                            />
                          </div>
                        )}
                      </div>
                    );
                  });
                })()}
                {pendingScope &&
                  pendingScope.source === 'timeline' &&
                  (() => {
                    const targetTask = scheduledTasks.find((x) => x.id === pendingScope.taskId);
                    const st = targetTask ? getTaskStart(targetTask) : '';
                    const sMins = st ? parseTimeToMinutes(st) : null;
                    const dur = targetTask ? getTaskDuration(targetTask) : 45;
                    const rect = targetTask
                      ? visualRectMap.get(`task-${targetTask.id}`) ||
                        (sMins !== null ? getIntervalRect(sMins, sMins + dur) : null)
                      : null;
                    const topPx = rect ? rect.top + rect.height + 6 : 12;
                    return (
                      <div
                        data-timeline-item="1"
                        style={{ top: topPx, left: 4, right: 4 }}
                        className="absolute z-40 shadow-md rounded-[10px]"
                      >
                        <RecurringScopeBar
                          compact
                          actionLabel={pendingScope.actionLabel}
                          futureCount={pendingScope.futureCount}
                          totalCount={pendingScope.totalCount}
                          tone={pendingScope.tone}
                          onSelect={confirmPendingScope}
                          onCancel={() => setPendingScope(null)}
                        />
                      </div>
                    );
                  })()}
                </div>

                {/* Inline Quick-Add or Assign Existing Task popover anchored at activeSlotTime (:00 or :30) */}
                {activeSlotTime && popoverTop !== null && (
                  <div
                    data-timeline-item="1"
                    data-timeline-popover="1"
                    onClick={(e) => e.stopPropagation()}
                    style={{ top: popoverTop, left: TIME_COL_WIDTH + 4, right: 4 }}
                    className="absolute z-30 rounded-xl border border-[#6488B4]/70 bg-[#FBF9F4] dark:bg-[#1B2027] p-2.5 space-y-2 shadow-md"
                  >
                    <div className="flex items-center gap-1.5">
                      <span className="text-[12px] font-semibold tabular-nums text-[#6488B4] shrink-0">
                        {activeSlotTime}
                      </span>
                      <input
                        ref={slotInputRef}
                        autoFocus
                        type="text"
                        className="flex-1 min-w-0 bg-transparent border-0 border-b border-[#6488B4] px-1 py-1 text-[12.5px] focus:outline-none text-[#1F2937] dark:text-[#F3F4F6]"
                        placeholder={`Thêm việc mới lúc ${activeSlotTime} (45p), Enter…`}
                        value={slotInput}
                        onChange={(e) => setSlotInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                            e.preventDefault();
                            handleSlotAddEnter(activeSlotTime);
                          } else if (e.key === 'Escape') {
                            setActiveSlotTime(null);
                          }
                        }}
                      />
                      <button
                        type="button"
                        onClick={() => setActiveSlotTime(null)}
                        className="p-0.5 text-[#526071] hover:text-[#1F2937] cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>

                    {unscheduledTasks.length > 0 && onScheduleDailyTask && (
                      <div className="space-y-1">
                        <div className="text-[11.5px] font-medium text-[#526071]">
                          Hoặc gán nhanh việc hôm nay vào {activeSlotTime}:
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {unscheduledTasks.slice(0, 6).map((ut) => (
                            <button
                              key={ut.id}
                              type="button"
                              onClick={() => {
                                onScheduleDailyTask(ut.id, activeSlotTime, ut.durationMinutes || 45);
                                setActiveSlotTime(null);
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-white dark:bg-[#21262E] border border-[#E2E5EA] dark:border-[#333B47] hover:border-[#6488B4] text-[11.5px] text-[#1F2937] dark:text-[#F3F4F6] cursor-pointer max-w-[220px]"
                            >
                              <Plus className="w-3 h-3 text-[#6488B4] shrink-0" />
                              <span className="truncate">{ut.t}</span>
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Floating Color Picker Popover */}
                {colorPickerTarget && (
                  <div
                    ref={colorPickerRef}
                    style={{
                      position: 'fixed',
                      top: Math.max(12, Math.min(window.innerHeight - 260, colorPickerTarget.y)),
                      left: Math.max(12, Math.min(window.innerWidth - 240, colorPickerTarget.x)),
                      zIndex: 70,
                    }}
                    onClick={(e) => e.stopPropagation()}
                    className="w-[236px] rounded-[14px] border border-[#E2E5EA] dark:border-[#333B47] bg-[#FFFFFF] dark:bg-[#21262E] p-3 shadow-xl space-y-2.5 pointer-events-auto"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-[12px] font-semibold text-[#1F2937] dark:text-[#F3F4F6]">
                        {colorPickerTarget.type === 'google' ? 'Màu sự kiện Google' : 'Màu khối việc'}
                      </span>
                      <button
                        type="button"
                        onClick={() => setColorPickerTarget(null)}
                        className="p-0.5 text-[#8A94A3] hover:text-[#1F2937] dark:hover:text-[#F3F4F6] cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>

                    {/* Palette Grid */}
                    <div className="grid grid-cols-4 gap-2">
                      {/* Default signature color #6488B4 */}
                      <button
                        type="button"
                        onClick={() => handleSelectColor('#6488B4')}
                        title="Xanh cổ điển (Mặc định)"
                        style={{ backgroundColor: '#6488B4' }}
                        className={`h-7 rounded-[8px] cursor-pointer transition-all flex items-center justify-center ${
                          colorPickerTarget.currentColor.toLowerCase() === '#6488b4'
                            ? 'ring-2 ring-offset-1 ring-[#6488B4] scale-105'
                            : 'hover:scale-105 ring-1 ring-black/10'
                        }`}
                      >
                        {colorPickerTarget.currentColor.toLowerCase() === '#6488b4' && (
                          <Check className="w-3.5 h-3.5 text-white" />
                        )}
                      </button>

                      {/* 12 Pastel Swatches */}
                      {PASTEL_SWATCHES.map((swatch) => {
                        const isSelected =
                          colorPickerTarget.currentColor.toLowerCase() === swatch.hex.toLowerCase();
                        const light = isLightHexColor(swatch.hex);
                        return (
                          <button
                            key={swatch.hex}
                            type="button"
                            onClick={() => handleSelectColor(swatch.hex)}
                            title={swatch.name}
                            style={{ backgroundColor: swatch.hex }}
                            className={`h-7 rounded-[8px] cursor-pointer transition-all flex items-center justify-center ${
                              isSelected
                                ? 'ring-2 ring-offset-1 ring-[#6488B4] scale-105'
                                : 'hover:scale-105 ring-1 ring-black/10'
                            }`}
                          >
                            {isSelected && (
                              <Check className={`w-3.5 h-3.5 ${light ? 'text-[#1F2937]' : 'text-white'}`} />
                            )}
                          </button>
                        );
                      })}
                    </div>

                    {/* Reset button */}
                    <button
                      type="button"
                      onClick={handleResetColor}
                      className="w-full py-1.5 px-2 rounded-[8px] border border-[#E2E5EA] dark:border-[#333B47] text-[11.5px] font-medium text-[#526071] dark:text-[#CBD5E1] hover:bg-[#EEF2F6] dark:hover:bg-[#2A323D] hover:text-[#1F2937] cursor-pointer transition text-center"
                    >
                      Mặc định
                    </button>
                  </div>
                )}
              </div>
                <div
                  aria-hidden="true"
                  style={{
                    position: 'sticky',
                    bottom: 0,
                    left: 0,
                    right: 0,
                    height: '20px',
                    marginTop: '-20px',
                    background: 'linear-gradient(to bottom, transparent, rgba(247, 245, 240, 0.92))',
                    pointerEvents: 'none',
                    zIndex: 20,
                  }}
                  className="dark:!bg-[linear-gradient(to_bottom,transparent,rgba(24,28,34,0.92))]"
                />
              </div>
            );
          })()}
        </section>

        {/* RIGHT COLUMN (0.9fr): 1. Mood Tracker, 2. Habit Tracker, 3. Reflection */}
        <div className="min-w-0 order-3">
          {/* 1. Mood Tracker (flattened section with indented bottom hairline) */}
          <section className="flat-editorial-section">
            <MoodTrackerSection
              variant="embedded"
              year={selectedYear}
              moodStore={effectiveMoodStore}
              habits={store.habits}
              targetDate={selectedDate}
              onSetHabitLog={onSetHabitLog}
              onUpdateHabit={onUpdateHabit}
              onCreateMoodHabit={onCreateMoodHabit}
              onUpdateMoodNote={onUpdateMoodNote || (() => {})}
              onToast={onToast}
            />
          </section>

          {/* 2. Habit Tracker (flattened section with indented bottom hairline) */}
          <section
            ref={habitPickerContainerRef}
            className="flat-editorial-section space-y-2.5"
          >
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#EAE2D4]/75 dark:border-[#333B47]">
              <div className="flex items-center gap-2 min-w-0">
                <h2 className="font-semibold text-[15.5px] leading-tight text-[#1F2937] dark:text-[#F3F4F6] whitespace-nowrap">
                  Habit Tracker
                </h2>
                <span className="text-[12px] font-medium text-[#6488B4] tabular-nums shrink-0">
                  {dayHabitsDone === 0 ? (
                    <span style={{ opacity: 0.78 }}>0</span>
                  ) : (
                    dayHabitsDone
                  )}
                  /{scoredHabits.length}
                </span>
              </div>
              {onOpenHabitTracker && (
                <button
                  type="button"
                  onClick={onOpenHabitTracker}
                  className="text-[11.5px] font-semibold text-[#6488B4] hover:underline underline-offset-2 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Habit Tracker →
                </button>
              )}
            </div>

            {scoredHabits.length === 0 ? (
              <p className="py-2 text-[12.5px] text-[#526071]/75">
                Chưa có thói quen nào. Hãy thêm tại Habit Tracker.
              </p>
            ) : (
              <div className="divide-y divide-[#E2E5EA]/65 dark:divide-[#333B47]/70">
                {scoredHabits.map((h) => {
                  const vis = getHabitCurrentVisual(h);
                  const isBounced = !!bouncedKeys[`hab-${h.id}`];
                  const isBarOpen = hoveredHabitId === h.id || openHabitPickerId === h.id;
                  return (
                    <div
                      key={h.id}
                      onMouseEnter={() => setHoveredHabitId(h.id)}
                      onMouseLeave={() =>
                        setHoveredHabitId((prev) => (prev === h.id ? null : prev))
                      }
                      className="relative flex items-center justify-between gap-2 py-1"
                    >
                      <div className="flex items-center gap-2 min-w-0 flex-1">
                        {h.area && <AreaDot areas={store.areas} areaId={h.area} />}
                        <span
                          className="text-[13px] leading-[1.55] font-medium text-[#1E2530] dark:text-[#F3F4F6] truncate"
                          title={h.n}
                        >
                          {h.n}
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setOpenHabitPickerId((prev) => (prev === h.id ? null : h.id));
                        }}
                        style={{
                          backgroundColor: vis.bg,
                          color: vis.text,
                          borderColor: vis.border,
                        }}
                        aria-expanded={isBarOpen}
                        className={`shrink-0 max-w-[168px] px-2.5 py-1 rounded-[8px] border text-[11.5px] font-medium cursor-pointer transition hover:brightness-95 flex items-center gap-1 ${
                          isBounced ? 'tick-bounce' : ''
                        }`}
                      >
                        <span className="truncate">{vis.label}</span>
                        {vis.tag ? (
                          <span className="opacity-85 tabular-nums shrink-0">{vis.tag}</span>
                        ) : null}
                      </button>

                      {isBarOpen && vis.sorted.length > 0 && (
                        <div className="absolute right-0 top-full pt-1 z-40">
                          <div
                            onClick={(e) => e.stopPropagation()}
                            style={{ background: '#FCFBF7' }}
                            className="flex items-center gap-1 p-1.5 rounded-[12px] dark:!bg-[#21262E] border border-[#E2E5EA] dark:border-[#333B47] shadow-lg w-max max-w-[min(440px,calc(100vw-32px))] overflow-x-auto"
                          >
                            {vis.sorted.map((opt) => {
                              const score = getHabitOptionScore(opt);
                              const tag = formatOptionScoreTag(score);
                              const bg = opt.color || '#EEF2F6';
                              const fg = isLightHexColor(bg) ? '#1F2937' : '#FFFFFF';
                              const isSelected = vis.curId === opt.id;
                              const isBedHabit = /go\s*to\s*bed|đi\s*ngủ|ngủ\s*sớm/i.test(h.n);
                              const isWakeHabit = /get\s*up|dậy\s*sớm|thức\s*dậy/i.test(h.n);
                              const suggestedScore = isBedHabit
                                ? sleepWakeSuggestions.bedScore
                                : isWakeHabit
                                  ? sleepWakeSuggestions.wakeScore
                                  : null;
                              const isSuggested =
                                !vis.curId &&
                                suggestedScore !== null &&
                                score === suggestedScore;
                              return (
                                <button
                                  key={opt.id}
                                  type="button"
                                  onClick={() => handleSelectHabitOption(h, opt)}
                                  title={
                                    isSuggested
                                      ? `Gợi ý từ lịch · ${tag} · ${opt.label}`
                                      : `${tag} · ${opt.label}`
                                  }
                                  style={{
                                    backgroundColor: bg,
                                    color: fg,
                                    ...(isSuggested ? { border: '1.5px dashed #6488B4' } : {}),
                                  }}
                                  className={`shrink-0 px-2.5 py-1 rounded-[8px] text-[11.5px] font-semibold tabular-nums whitespace-nowrap cursor-pointer transition hover:brightness-95 flex items-center gap-1 ${
                                    isSelected
                                      ? 'ring-2 ring-offset-1 ring-[#6488B4] shadow-xs'
                                      : isSuggested
                                        ? 'brightness-105 shadow-xs'
                                        : 'ring-1 ring-black/10 opacity-95 hover:opacity-100'
                                  }`}
                                >
                                  {isSelected && <Check className="w-3 h-3 shrink-0" />}
                                  <span>{tag}</span>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* 3. Reflection cuối ngày */}
          {(() => {
            const reflectionTargetId = `reflection-${selectedDate}`;
            const isReflectionBookmarked = Boolean(
              ribbonBookmark &&
                ribbonBookmark.type === 'reflection' &&
                ribbonBookmark.dateKey === selectedDate
            );
            const isReflectionHighlighted = Boolean(
              ribbonHighlightTarget &&
                ribbonHighlightTarget.type === 'reflection' &&
                ribbonHighlightTarget.dateKey === selectedDate
            );
            return (
              <section
                data-ribbon-target={`reflection:${selectedDate}`}
                className={`reflection-card reflection-kraft-card group/refl relative overflow-hidden shadow-[var(--shadow-soft)] space-y-1.5 transition-all duration-300 ${
                  isReflectionHighlighted
                    ? 'ring-2 ring-[#6488B4]/25 !border-[#6488B4]'
                    : ''
                }`}
              >
                <svg
                  aria-hidden="true"
                  width="14"
                  height="14"
                  viewBox="0 0 14 14"
                  style={{
                    position: 'absolute',
                    top: 0,
                    right: 0,
                    pointerEvents: 'none',
                    transformOrigin: 'top right',
                    transition: 'transform 0.35s ease, opacity 0.35s ease',
                    opacity: isEveningWrapped ? 0.45 : 1,
                    transform: isEveningWrapped ? 'scale(0.75)' : 'scale(1)',
                  }}
                >
                  <polygon points="0,0 14,0 14,14" className="fill-[#F7F5F0] dark:fill-[#191D24]" />
                  <polygon points="0,0 0,14 14,14" fill="#EAE5DA" />
                </svg>
                <div className="flex items-center justify-between gap-2 pr-3">
                  <label className="block text-[11.5px] font-bold uppercase tracking-wider text-[#526071] dark:text-[#A0AEC0]">
                    <span
                      aria-hidden="true"
                      style={{
                        color: '#C4B9A8',
                        marginRight: '2px',
                        pointerEvents: 'none',
                      }}
                    >
                      {'– '}
                    </span>
                    REFLECTION CUỐI NGÀY
                  </label>
                  {onToggleRibbonBookmark && (
                    <button
                      type="button"
                      onClick={() =>
                        onToggleRibbonBookmark({
                          type: 'reflection',
                          targetId: reflectionTargetId,
                          dateKey: selectedDate,
                          label: 'Reflection cuối ngày',
                        })
                      }
                      title={isReflectionBookmarked ? 'Gỡ dấu trang ruy-băng' : 'Kẹp dấu trang ruy-băng'}
                      aria-label={isReflectionBookmarked ? 'Gỡ dấu trang ruy-băng' : 'Kẹp dấu trang ruy-băng'}
                      style={{
                        color: isReflectionBookmarked ? '#6488B4' : undefined,
                        ...(isReflectionBookmarked
                          ? {
                              border: '1px dashed #DFD7C8',
                              borderRadius: '999px',
                              padding: '2px',
                            }
                          : {}),
                      }}
                      className={`p-0.5 rounded-[5px] cursor-pointer transition-opacity ${
                        isReflectionBookmarked
                          ? 'opacity-100 text-[#6488B4]'
                          : 'opacity-0 group-hover/refl:opacity-100 focus-visible:opacity-100 text-[#526071] hover:text-[#6488B4]'
                      }`}
                    >
                      <svg
                        width="12"
                        height="12"
                        viewBox="0 0 12 12"
                        fill={isReflectionBookmarked ? 'rgba(100, 136, 180, 0.22)' : 'none'}
                        stroke="currentColor"
                        strokeWidth="1.4"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <path d="M3 1.5h6v9l-3-2-3 2v-9Z" />
                      </svg>
                    </button>
                  )}
                </div>
                <div className="relative rounded-t-xl bg-[#FBF9F4] dark:bg-[#1B2027]">
                  <span
                    aria-hidden="true"
                    style={{
                      position: 'absolute',
                      top: '2px',
                      left: '8px',
                      fontFamily: '"Playfair Display", Georgia, serif',
                      fontStyle: 'italic',
                      fontSize: '34px',
                      lineHeight: 1,
                      color: '#EAE3D6',
                      opacity: 0.55,
                      pointerEvents: 'none',
                      userSelect: 'none',
                    }}
                    className="dark:!text-[#333B47]"
                  >
                    &ldquo;
                  </span>
                  <textarea
                    style={{ position: 'relative', zIndex: 1, backgroundColor: 'transparent' }}
                    className="reading-measure w-full min-h-[112px] resize-none rounded-t-xl rounded-b-none px-3 py-2.5 text-[13.5px] leading-[1.6] text-[#1E2530] dark:text-[#F3F4F6] placeholder:text-[#8E8579] border-0 border-b border-[#E2E5EA] dark:border-[#333B47] focus:border-[#6488B4] focus:outline-none transition"
                    placeholder="Điều gì diễn ra tốt đẹp hôm nay, bài học hoặc điều cần điều chỉnh…"
                    value={reflectionText}
                    onChange={(e) => {
                      const val = e.target.value;
                      setReflectionDraft(val);
                      writeDraft(`draft:reflection:${selectedDate}`, val);
                      onUpdateReflection(selectedDate, val);
                    }}
                  />
                </div>
                {(reflectionText.trim().length > 0 ||
                  (dayTasks.length > 0 &&
                    dayTasks.every((t) => t.done && pendingDoneIds[t.id] === undefined))) && (
                  <div
                    style={{
                      marginTop: '8px',
                      textAlign: 'right',
                      fontFamily: '"Playfair Display", Georgia, serif',
                      fontStyle: 'italic',
                      fontSize: '12px',
                      color: '#8A8175',
                      opacity: 0.85,
                    }}
                  >
                    {`— khép lại ngày ${selectedDate.slice(8, 10)}/${selectedDate.slice(5, 7)}`}
                  </div>
                )}
              </section>
            );
          })()}
        </div>
      </div>

      {/* Weekly Reflection Summary Modal */}
      {weeklySummaryOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-900/40 backdrop-blur-sm flex items-start justify-center p-4 pt-12"
          onClick={(e) => {
            if (e.target === e.currentTarget) setWeeklySummaryOpen(false);
          }}
        >
          <div className="card w-full max-w-2xl max-h-[82vh] overflow-auto">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <div>
                <div className="lbl !mb-0">Tổng kết Reflection theo tuần</div>
                <div className="text-[13px] text-zinc-500 tabular-nums">
                  {dmFull(weekDays[0])} – {dmFull(weekDays[6])}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button type="button" className="btn text-[12px]" onClick={copyWeeklySummary}>
                  Sao chép tuần
                </button>
                <button
                  type="button"
                  className="btn-p text-[12px]"
                  onClick={() => setWeeklySummaryOpen(false)}
                >
                  Đóng
                </button>
              </div>
            </div>

            <div className="space-y-3">
              {weekDays.map((d) => {
                const tasks = store.daily.filter((x) => x.date === d);
                const doneCnt = tasks.filter((x) => x.done).length;
                const val = store.refl[d] || '';
                return (
                  <div
                    key={d}
                    className="p-3 rounded-xl border border-[#E2E5EA] dark:border-[#333B47] bg-[#FBF9F4] dark:bg-[#1B2027]"
                  >
                    <div className="flex items-center justify-between mb-1.5">
                      <span className="text-[13px] font-semibold">
                        {getWeekdayLabel(d)} · {dmFull(d)}
                        {d === today && (
                          <span className="ml-1.5 text-[12px] font-normal text-[#6488B4]">Hôm nay</span>
                        )}
                      </span>
                      <span className="text-[12px] text-zinc-500 tabular-nums">
                        {doneCnt}/{tasks.length} việc xong
                      </span>
                    </div>
                    <textarea
                      className="inp min-h-[60px] text-[13px] resize-y"
                      placeholder="Chưa có ghi chú Reflection cho ngày này…"
                      value={val}
                      onChange={(e) => onUpdateReflection(d, e.target.value)}
                    />
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Close Day ("Khép lại ngày") Modal */}
      {closeDayOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-900/40 backdrop-blur-sm flex items-start justify-center p-4 pt-12"
          onClick={(e) => {
            if (e.target === e.currentTarget) setCloseDayOpen(false);
          }}
        >
          <div className="card w-full max-w-lg max-h-[84vh] overflow-auto space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="lbl !mb-0">Khép lại ngày</div>
                <div className="text-[13px] text-zinc-500 tabular-nums">
                  Hôm nay · {dmFull(today)}
                </div>
              </div>
              <button
                type="button"
                className="btn-p text-[12px]"
                onClick={() => setCloseDayOpen(false)}
              >
                Xong
              </button>
            </div>

            <div className="p-3 rounded-xl bg-emerald-50/60 border border-emerald-200/60">
              <div className="text-[12px] font-semibold text-emerald-700 mb-1.5 tabular-nums">
                ✓ Đã hoàn thành hôm nay ({todayDoneTasks.length}/{todayTasks.length})
              </div>
              {todayDoneTasks.length === 0 ? (
                <p className="text-[12px] text-zinc-500">Chưa có việc nào hoàn thành hôm nay.</p>
              ) : (
                <ul className="space-y-1 text-[13px]">
                  {todayDoneTasks.map((t) => (
                    <li key={t.id} className="flex items-center gap-1.5 text-zinc-700">
                      <span className="text-emerald-500 text-[12px]">✓</span>
                      <span className="truncate">{t.t}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="p-3 rounded-xl bg-amber-50/60 border border-amber-200/60">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                <span className="text-[12px] font-semibold text-amber-700 tabular-nums">
                  ⏳ Việc chưa xong hôm nay ({todayPendingTasks.length})
                </span>
                {todayPendingTasks.length > 0 && (
                  <button
                    type="button"
                    onClick={onMoveTodayPendingToTomorrow}
                    className="btn !py-1 !px-2.5 text-[12px] border-amber-300 text-amber-700"
                  >
                    → Dời hết sang ngày mai ({todayPendingTasks.length})
                  </button>
                )}
              </div>
              {todayPendingTasks.length === 0 ? (
                <p className="text-[12px] text-zinc-500">Bạn đã hoàn thành sạch việc hôm nay!</p>
              ) : (
                <ul className="space-y-1 text-[13px]">
                  {todayPendingTasks.map((t) => (
                    <li key={t.id} className="flex items-center gap-1.5 text-zinc-700">
                      <span className="text-amber-500 text-[12px]">•</span>
                      <span className="truncate">{t.t}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div>
              <div className="lbl">Ghi chú tổng kết ngày (đồng bộ với Reflection hôm nay)</div>
              <textarea
                className="inp min-h-[88px] text-[13px] resize-y"
                placeholder="Hôm nay điều gì diễn ra tốt đẹp? Cần điều chỉnh gì cho ngày mai…"
                value={store.refl[today] || ''}
                onChange={(e) => onUpdateReflection(today, e.target.value)}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
