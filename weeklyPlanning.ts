export const WEEKLY_PLANNING_KEY = 'weeklyPlanningNotes';

export type MatrixQuadrant = 'A' | 'B' | 'C' | 'D';
export type MatrixBucket = 'inbox' | MatrixQuadrant;
export type WeeklyScheduleMode = 'fixed' | 'flexible';

export interface WeeklyPlanTask {
  id: string;
  text: string;
  done: boolean;
  pushedDate?: string;
  assignedDates?: string[];
  syncId?: string;
  quadrant?: MatrixQuadrant;
  linkedMonthGoalId?: string;
  linkedGoalId?: string;
  linkedActionStepId?: string;
  sourceActionId?: string;
  createdFromActionPlan?: boolean;
  areaId?: string;
  pomodoroCount?: number;
  scheduleMode?: WeeklyScheduleMode;
  weeklyTarget?: number;
  dateRangeLabel?: string;
  flexibleCompletedDates?: string[];
  startTime?: string;
  endTime?: string;
  durationMinutes?: number;
  createdAt?: number;
  updatedAt?: number;
  manualArea?: boolean;
  rescheduleCount?: number;
}

export const isValidIsoDate = (val: unknown): val is string =>
  typeof val === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(val);

export const getAssignedDates = (
  item: Pick<WeeklyPlanTask, 'assignedDates' | 'pushedDate'>
): string[] => {
  const set = new Set<string>();
  if (Array.isArray(item.assignedDates)) {
    for (const d of item.assignedDates) {
      if (isValidIsoDate(d)) set.add(d);
    }
  }
  if (isValidIsoDate(item.pushedDate) && set.size === 0) {
    set.add(item.pushedDate);
  }
  return Array.from(set).sort();
};

export const clampWeeklyTarget = (val: unknown): number => {
  if (typeof val !== 'number' || !Number.isFinite(val)) return 3;
  return Math.max(1, Math.min(7, Math.floor(val)));
};

export const getWeeklyTarget = (item: Pick<WeeklyPlanTask, 'weeklyTarget'>): number =>
  clampWeeklyTarget(item.weeklyTarget);

export const getFlexibleCompletedDates = (
  item: Pick<WeeklyPlanTask, 'flexibleCompletedDates'>
): string[] => {
  if (!Array.isArray(item.flexibleCompletedDates)) return [];
  const set = new Set<string>();
  for (const d of item.flexibleCompletedDates) {
    if (isValidIsoDate(d)) set.add(d);
  }
  return Array.from(set).sort();
};

export const sortDatesByWeekday = (dates: string[]): string[] =>
  [...dates].sort((a, b) => {
    const da = new Date(`${a}T00:00:00`);
    const db = new Date(`${b}T00:00:00`);
    const wa = Number.isNaN(da.getTime()) ? 99 : (da.getDay() + 6) % 7;
    const wb = Number.isNaN(db.getTime()) ? 99 : (db.getDay() + 6) % 7;
    return wa !== wb ? wa - wb : a.localeCompare(b);
  });

export const buildDailySyncKey = (baseSyncId: string, dateStr: string): string =>
  `${baseSyncId}__${dateStr}`;

export const getBaseWeeklySyncId = (syncId?: string): string => {
  if (!syncId) return '';
  const idx = syncId.indexOf('__');
  if (idx > 0 && isValidIsoDate(syncId.slice(idx + 2))) {
    return syncId.slice(0, idx);
  }
  return syncId;
};

export const matchesWeeklySyncId = (
  dailySyncId: string | undefined,
  baseSyncId: string
): boolean => {
  if (!dailySyncId || !baseSyncId) return false;
  return dailySyncId === baseSyncId || dailySyncId.startsWith(`${baseSyncId}__`);
};

export const parseMinutes = (timeStr?: string | null): number | null => {
  if (!timeStr || typeof timeStr !== 'string') return null;
  const m = timeStr.trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return null;
  const hh = parseInt(m[1], 10);
  const mm = parseInt(m[2], 10);
  if (!Number.isFinite(hh) || !Number.isFinite(mm) || hh < 0 || hh > 23 || mm < 0 || mm > 59) {
    return null;
  }
  return hh * 60 + mm;
};

interface TimeFields {
  startTime?: string;
  start?: string;
  endTime?: string;
  end?: string;
  durationMinutes?: number;
  createdAt?: number;
}

export type TimeSortableItem = TimeFields | { item: TimeFields };

const extractTimeFields = (entry: TimeSortableItem): TimeFields =>
  'item' in entry && entry.item && typeof entry.item === 'object' ? entry.item : (entry as TimeFields);

export const sortDayTasksByTime = <T extends TimeSortableItem>(list: readonly T[]): T[] => {
  return list
    .map((entry, idx) => {
      const f = extractTimeFields(entry);
      const startMin = parseMinutes(f.startTime || f.start);
      const rawEnd = parseMinutes(f.endTime || f.end);
      const endMin =
        startMin !== null
          ? rawEnd !== null
            ? rawEnd
            : typeof f.durationMinutes === 'number' && f.durationMinutes > 0
              ? startMin + f.durationMinutes
              : Number.MAX_SAFE_INTEGER
          : Number.MAX_SAFE_INTEGER;
      return {
        entry,
        idx,
        startMin,
        endMin,
        createdAt: typeof f.createdAt === 'number' && Number.isFinite(f.createdAt) ? f.createdAt : null,
      };
    })
    .sort((a, b) => {
      if (a.startMin !== null && b.startMin !== null) {
        if (a.startMin !== b.startMin) return a.startMin - b.startMin;
        if (a.endMin !== b.endMin) return a.endMin - b.endMin;
      } else if (a.startMin !== null) {
        return -1;
      } else if (b.startMin !== null) {
        return 1;
      }
      if (a.createdAt !== null && b.createdAt !== null && a.createdAt !== b.createdAt) {
        return a.createdAt - b.createdAt;
      }
      if (a.createdAt !== null && b.createdAt === null) return 1;
      if (a.createdAt === null && b.createdAt !== null) return -1;
      return a.idx - b.idx;
    })
    .map((x) => x.entry);
};

export const QUADRANT_STYLES: Record<
  MatrixQuadrant,
  {
    rowCls: string;
    badgeCls: string;
    borderCls: string;
    dropCls: string;
  }
> = {
  A: {
    rowCls:
      'border-rose-200/90 dark:border-rose-800/60 bg-rose-50/75 dark:bg-rose-950/30 hover:bg-rose-100/70 dark:hover:bg-rose-950/45',
    badgeCls: 'bg-rose-500 text-white',
    borderCls: 'border-rose-200/80 dark:border-rose-900/50 bg-rose-50/35 dark:bg-rose-950/15',
    dropCls: 'ring-2 ring-rose-400 bg-rose-50/70 dark:bg-rose-950/35',
  },
  B: {
    rowCls:
      'border-blue-200/90 dark:border-blue-800/60 bg-blue-50/75 dark:bg-blue-950/30 hover:bg-blue-100/70 dark:hover:bg-blue-950/45',
    badgeCls: 'bg-blue-500 text-white',
    borderCls: 'border-blue-200/80 dark:border-blue-900/50 bg-blue-50/35 dark:bg-blue-950/15',
    dropCls: 'ring-2 ring-blue-400 bg-blue-50/70 dark:bg-blue-950/35',
  },
  C: {
    rowCls:
      'border-amber-200/90 dark:border-amber-800/60 bg-amber-50/75 dark:bg-amber-950/30 hover:bg-amber-100/70 dark:hover:bg-amber-950/45',
    badgeCls: 'bg-amber-500 text-white',
    borderCls: 'border-amber-200/80 dark:border-amber-900/50 bg-amber-50/30 dark:bg-amber-950/15',
    dropCls: 'ring-2 ring-amber-400 bg-amber-50/70 dark:bg-amber-950/35',
  },
  D: {
    rowCls:
      'border-zinc-200/90 dark:border-zinc-700/70 bg-zinc-100/80 dark:bg-zinc-800/55 hover:bg-zinc-200/60 dark:hover:bg-zinc-800/75',
    badgeCls: 'bg-zinc-500 text-white',
    borderCls: 'border-zinc-200/80 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-900/40',
    dropCls: 'ring-2 ring-zinc-400 bg-zinc-100/70 dark:bg-zinc-800/60',
  },
};

export interface WeeklyQuickReminder {
  id: string;
  text: string;
}

export interface WeeklyPlanningNote {
  biggestGoal: string;
  inbox: WeeklyPlanTask[];
  reminder: string;
  ideas: string;
  unexpected: string;
  matrix: {
    A: WeeklyPlanTask[];
    B: WeeklyPlanTask[];
    C: WeeklyPlanTask[];
    D: WeeklyPlanTask[];
  };
  selfCare: string;
  quickReminders?: WeeklyQuickReminder[];
  isRestWeek?: boolean;
}

export type WeeklyPlanningNotesStore = Record<string, WeeklyPlanningNote>;

export const emptyWeeklyPlanningNote = (): WeeklyPlanningNote => ({
  biggestGoal: '',
  inbox: [],
  reminder: '',
  ideas: '',
  unexpected: '',
  matrix: {
    A: [],
    B: [],
    C: [],
    D: [],
  },
  selfCare: '',
});

const sanitizeTasks = (raw: unknown): WeeklyPlanTask[] => {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item): item is Record<string, unknown> => !!item && typeof item === 'object')
    .map((item) => {
      const q = item.quadrant;
      const quadrant: MatrixQuadrant | undefined =
        q === 'A' || q === 'B' || q === 'C' || q === 'D' ? q : undefined;
      const legacyPushed = isValidIsoDate(item.pushedDate) ? item.pushedDate : undefined;
      const rawAssigned = Array.isArray(item.assignedDates)
        ? item.assignedDates.filter(isValidIsoDate)
        : [];
      const assignedSet = new Set<string>(rawAssigned);
      if (assignedSet.size === 0 && legacyPushed) {
        assignedSet.add(legacyPushed);
      }
      const assignedDates = Array.from(assignedSet).sort();
      const scheduleMode: WeeklyScheduleMode | undefined =
        item.scheduleMode === 'flexible'
          ? 'flexible'
          : item.scheduleMode === 'fixed'
            ? 'fixed'
            : undefined;
      const weeklyTarget =
        typeof item.weeklyTarget === 'number' && Number.isFinite(item.weeklyTarget)
          ? clampWeeklyTarget(item.weeklyTarget)
          : undefined;
      const dateRangeLabel =
        typeof item.dateRangeLabel === 'string' && item.dateRangeLabel.trim()
          ? item.dateRangeLabel.trim()
          : undefined;
      const flexDates = Array.isArray(item.flexibleCompletedDates)
        ? Array.from(new Set(item.flexibleCompletedDates.filter(isValidIsoDate))).sort()
        : [];
      return {
        id: typeof item.id === 'string' && item.id ? item.id : Math.random().toString(36).slice(2, 9),
        text: typeof item.text === 'string' ? item.text : '',
        done: Boolean(item.done),
        pushedDate: assignedDates[0] ?? legacyPushed,
        assignedDates: assignedDates.length > 0 ? assignedDates : undefined,
        syncId: typeof item.syncId === 'string' && item.syncId ? item.syncId : undefined,
        quadrant,
        linkedMonthGoalId:
          typeof item.linkedMonthGoalId === 'string' && item.linkedMonthGoalId
            ? item.linkedMonthGoalId
            : undefined,
        ...(typeof item.linkedGoalId === 'string' && item.linkedGoalId
          ? { linkedGoalId: item.linkedGoalId }
          : {}),
        ...(typeof item.linkedActionStepId === 'string' && item.linkedActionStepId
          ? { linkedActionStepId: item.linkedActionStepId }
          : {}),
        ...(typeof item.sourceActionId === 'string' && item.sourceActionId
          ? { sourceActionId: item.sourceActionId }
          : {}),
        ...(item.createdFromActionPlan === true ? { createdFromActionPlan: true } : {}),
        ...(typeof item.areaId === 'string' && item.areaId ? { areaId: item.areaId } : {}),
        ...(item.manualArea === true ? { manualArea: true } : {}),
        pomodoroCount:
          typeof item.pomodoroCount === 'number' &&
          Number.isFinite(item.pomodoroCount) &&
          item.pomodoroCount > 0
            ? Math.floor(item.pomodoroCount)
            : undefined,
        ...(scheduleMode ? { scheduleMode } : {}),
        ...(weeklyTarget !== undefined ? { weeklyTarget } : {}),
        ...(dateRangeLabel ? { dateRangeLabel } : {}),
        ...(flexDates.length > 0 ? { flexibleCompletedDates: flexDates } : {}),
        ...(typeof item.startTime === 'string' && /^\d{2}:\d{2}$/.test(item.startTime)
          ? { startTime: item.startTime }
          : {}),
        ...(typeof item.endTime === 'string' && /^\d{2}:\d{2}$/.test(item.endTime)
          ? { endTime: item.endTime }
          : {}),
        ...(typeof item.durationMinutes === 'number' &&
        Number.isFinite(item.durationMinutes) &&
        item.durationMinutes > 0
          ? { durationMinutes: Math.max(15, Math.min(480, Math.round(item.durationMinutes))) }
          : {}),
        ...(typeof item.updatedAt === 'number' && Number.isFinite(item.updatedAt) && item.updatedAt > 0
          ? { updatedAt: item.updatedAt }
          : {}),
      };
    })
    .filter((item) => item.text.trim().length > 0);
};

const sanitizeQuickReminders = (raw: unknown): WeeklyQuickReminder[] | undefined => {
  if (!Array.isArray(raw)) return undefined;
  return raw
    .filter((item): item is Record<string, unknown> => !!item && typeof item === 'object')
    .map((item) => ({
      id: typeof item.id === 'string' && item.id ? item.id : Math.random().toString(36).slice(2, 9),
      text: typeof item.text === 'string' ? item.text.trim() : '',
    }))
    .filter((item) => item.text.length > 0);
};

export const normalizeWeeklyPlanningNote = (raw: unknown): WeeklyPlanningNote => {
  const empty = emptyWeeklyPlanningNote();
  if (!raw || typeof raw !== 'object') return empty;
  const obj = raw as Record<string, unknown>;
  const mat = obj.matrix && typeof obj.matrix === 'object' ? (obj.matrix as Record<string, unknown>) : {};
  const quickReminders = sanitizeQuickReminders(obj.quickReminders);
  return {
    biggestGoal: typeof obj.biggestGoal === 'string' ? obj.biggestGoal : '',
    inbox: sanitizeTasks(obj.inbox),
    reminder: typeof obj.reminder === 'string' ? obj.reminder : '',
    ideas: typeof obj.ideas === 'string' ? obj.ideas : '',
    unexpected: typeof obj.unexpected === 'string' ? obj.unexpected : '',
    matrix: {
      A: sanitizeTasks(mat.A),
      B: sanitizeTasks(mat.B),
      C: sanitizeTasks(mat.C),
      D: sanitizeTasks(mat.D),
    },
    selfCare: typeof obj.selfCare === 'string' ? obj.selfCare : '',
    ...(quickReminders !== undefined ? { quickReminders } : {}),
    ...(obj.isRestWeek === true ? { isRestWeek: true } : {}),
  };
};

/**
 * Returns ISO 8601 week key in `YYYY-WW` format for a `YYYY-MM-DD` date string.
 * Uses the Thursday rule so year boundaries (e.g., late Dec / early Jan) match ISO weeks.
 */
export const isoWeekKey = (dateStr: string): string => {
  const d = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(d.getTime())) return '2027-01';
  const day = (d.getDay() + 6) % 7; // Mon=0 .. Sun=6
  const thursday = new Date(d);
  thursday.setDate(d.getDate() - day + 3);
  const isoYear = thursday.getFullYear();
  const jan4 = new Date(isoYear, 0, 4);
  const jan4Day = (jan4.getDay() + 6) % 7;
  const firstThursday = new Date(jan4);
  firstThursday.setDate(jan4.getDate() - jan4Day + 3);
  const weekNum = Math.round((thursday.getTime() - firstThursday.getTime()) / (7 * 864e5)) + 1;
  return `${isoYear}-${String(weekNum).padStart(2, '0')}`;
};

export const isWeeklyPlanningNoteEmpty = (note: WeeklyPlanningNote | undefined | null): boolean => {
  if (!note) return true;
  if (note.isRestWeek === true) return false;
  if (note.biggestGoal.trim()) return false;
  if (note.reminder.trim()) return false;
  if (note.ideas.trim()) return false;
  if (note.unexpected.trim()) return false;
  if (note.selfCare.trim()) return false;
  if (note.inbox.length > 0) return false;
  if (note.matrix.A.length > 0 || note.matrix.B.length > 0 || note.matrix.C.length > 0 || note.matrix.D.length > 0) {
    return false;
  }
  if (Array.isArray(note.quickReminders) && note.quickReminders.length > 0) return false;
  return true;
};

export const cleanWeeklyPlanningNotesStore = (
  store: WeeklyPlanningNotesStore
): WeeklyPlanningNotesStore => {
  const cleaned: WeeklyPlanningNotesStore = {};
  for (const [wk, rawNote] of Object.entries(store || {})) {
    if (!/^\d{4}-\d{2}$/.test(wk)) continue;
    const norm = normalizeWeeklyPlanningNote(rawNote);
    if (!isWeeklyPlanningNoteEmpty(norm)) {
      cleaned[wk] = norm;
    }
  }
  return cleaned;
};

export const loadWeeklyPlanningNotes = (): WeeklyPlanningNotesStore => {
  try {
    const raw = localStorage.getItem(WEEKLY_PLANNING_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const result: WeeklyPlanningNotesStore = {};
    for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
      if (/^\d{4}-\d{2}$/.test(k)) {
        const norm = normalizeWeeklyPlanningNote(v);
        if (!isWeeklyPlanningNoteEmpty(norm)) {
          result[k] = norm;
        }
      }
    }
    return result;
  } catch {
    return {};
  }
};

export const saveWeeklyPlanningNotes = (store: WeeklyPlanningNotesStore): void => {
  try {
    const cleaned = cleanWeeklyPlanningNotesStore(store);
    localStorage.setItem(WEEKLY_PLANNING_KEY, JSON.stringify(cleaned));
  } catch {
    // ignore storage quota failures silently
  }
};

export const WEEKDAY_LABELS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'] as const;

const EN_WEEKDAY_INDEX: Record<string, number> = {
  mon: 0,
  monday: 0,
  tue: 1,
  tues: 1,
  tuesday: 1,
  wed: 2,
  wednesday: 2,
  thu: 3,
  thur: 3,
  thurs: 3,
  thursday: 3,
  fri: 4,
  friday: 4,
  sat: 5,
  saturday: 5,
  sun: 6,
  sunday: 6,
};

const EN_WEEKDAY_ALT =
  'Monday|Mon|Tuesday|Tues|Tue|Wednesday|Wed|Thursday|Thurs|Thur|Thu|Friday|Fri|Saturday|Sat|Sunday|Sun';
const RE_WEEKDAY_START = new RegExp(`^(${EN_WEEKDAY_ALT})\\b(?:\\s*[:.,–—|\\-]+\\s*|\\s+)`, 'i');
const RE_WEEKDAY_END = new RegExp(`(?:\\s*[:.,–—|\\-]+\\s*|\\s+)(${EN_WEEKDAY_ALT})\\b[\\s.]*$`, 'i');

export const extractEnglishWeekday = (
  rawInput: string
): { dayIndex: number; dayLabel: string; cleanTitle: string } | null => {
  const raw = rawInput.trim();
  if (!raw) return null;

  let matchedToken = '';
  let cleanTitle = '';

  const startMatch = raw.match(RE_WEEKDAY_START);
  if (startMatch) {
    matchedToken = startMatch[1];
    cleanTitle = raw.slice(startMatch[0].length).trim();
  } else {
    const endMatch = raw.match(RE_WEEKDAY_END);
    if (endMatch) {
      matchedToken = endMatch[1];
      cleanTitle = raw.slice(0, raw.length - endMatch[0].length).trim();
    }
  }

  if (!matchedToken || !cleanTitle) return null;
  const dayIndex = EN_WEEKDAY_INDEX[matchedToken.toLowerCase()];
  if (dayIndex === undefined) return null;
  return {
    dayIndex,
    dayLabel: WEEKDAY_LABELS[dayIndex],
    cleanTitle,
  };
};

export const getWeekdayLabelFromDate = (dateStr: string): string => {
  const d = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(d.getTime())) return '';
  return WEEKDAY_LABELS[(d.getDay() + 6) % 7] || '';
};
