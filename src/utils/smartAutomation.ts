import type { DailyTask, MonthGoalSubtask, StoreState } from '../types';
import { P2, T0, dayDiff } from './date';
import type { YearlyGoalsExtrasStore } from './planningExtras';
import {
  getAssignedDates,
  getBaseWeeklySyncId,
  isValidIsoDate,
  type WeeklyPlanTask,
  type WeeklyPlanningNotesStore,
} from './weeklyPlanning';

/**
 * Normalizes a task title for historical matching:
 * strips Vietnamese diacritics, lowercases, collapses extra whitespace.
 */
export const normalizeTaskNameForMatch = (raw: string): string =>
  (raw || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();

export const parseHMToMinutes = (hm?: string | null): number | null => {
  if (!hm || typeof hm !== 'string') return null;
  const m = hm.trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return null;
  const hh = parseInt(m[1], 10);
  const mm = parseInt(m[2], 10);
  if (!Number.isFinite(hh) || !Number.isFinite(mm) || hh < 0 || hh > 23 || mm < 0 || mm > 59) {
    return null;
  }
  return hh * 60 + mm;
};

export const computeEndHMFromDuration = (startHM: string, durationMinutes: number): string => {
  const startMins = parseHMToMinutes(startHM);
  if (startMins === null) return '';
  const dur = Math.max(15, Math.min(480, Math.round(durationMinutes || 45)));
  const total = Math.min(23 * 60 + 59, startMins + dur);
  return `${P2(Math.floor(total / 60))}:${P2(total % 60)}`;
};

export const intervalsOverlap = (
  aStart: number,
  aEnd: number,
  bStart: number,
  bEnd: number
): boolean => aStart < bEnd && bStart < aEnd;

export interface FamiliarScheduleMatch {
  durationMinutes?: number;
  startTime?: string;
  endTime?: string;
}

const isWithin14DayHistory = (candDate: string, anchorDate: string, today: string): boolean => {
  if (!isValidIsoDate(candDate)) return false;
  const diffFromAnchor = dayDiff(candDate, anchorDate);
  if (diffFromAnchor >= 0 && diffFromAnchor <= 14) return true;
  if (anchorDate > today) {
    const diffFromToday = dayDiff(candDate, today);
    if (diffFromToday >= 0 && diffFromToday <= 14 && candDate <= anchorDate) return true;
  }
  return false;
};

/**
 * Looks up the most recent matching task in the last 14 days that has durationMinutes.
 * Only returns { durationMinutes } — never auto-fills startTime/endTime so new tasks
 * remain visible in "Task of the day" until explicitly scheduled.
 */
export const lookupFamiliarTaskSchedule = (params: {
  title: string;
  targetDate: string;
  daily: DailyTask[];
  weeklyNotes: WeeklyPlanningNotesStore;
  googleBusyIntervals?: Array<[number, number]>;
}): FamiliarScheduleMatch => {
  const normTarget = normalizeTaskNameForMatch(params.title);
  if (!normTarget) return {};

  const today = T0();
  const anchorDate = isValidIsoDate(params.targetDate) ? params.targetDate : today;

  interface Candidate {
    date: string;
    updatedAt: number;
    seq: number;
    durationMinutes?: number;
    startTime?: string;
  }

  const candidates: Candidate[] = [];
  let seq = 0;

  params.daily.forEach((d) => {
    seq++;
    if (!isWithin14DayHistory(d.date, anchorDate, today)) return;
    if (normalizeTaskNameForMatch(d.t) !== normTarget) return;
    const st = d.startTime || d.start;
    const startMins = parseHMToMinutes(st);
    const validStart = startMins !== null ? `${P2(Math.floor(startMins / 60))}:${P2(startMins % 60)}` : undefined;
    let dur =
      typeof d.durationMinutes === 'number' && Number.isFinite(d.durationMinutes) && d.durationMinutes > 0
        ? Math.max(15, Math.min(480, Math.round(d.durationMinutes)))
        : undefined;
    if (!dur && validStart && d.end) {
      const endMins = parseHMToMinutes(d.end);
      if (endMins !== null && endMins > startMins!) {
        dur = Math.max(15, Math.min(480, endMins - startMins!));
      }
    }
    if (!dur && !validStart) return;
    candidates.push({
      date: d.date,
      updatedAt: typeof d.updatedAt === 'number' ? d.updatedAt : 0,
      seq,
      durationMinutes: dur,
      startTime: validStart,
    });
  });

  Object.values(params.weeklyNotes || {}).forEach((note) => {
    const lists = [note.inbox, note.matrix.A, note.matrix.B, note.matrix.C, note.matrix.D];
    lists.forEach((list) => {
      list.forEach((item) => {
        seq++;
        if (normalizeTaskNameForMatch(item.text) !== normTarget) return;
        const dates = getAssignedDates(item).filter((dt) =>
          isWithin14DayHistory(dt, anchorDate, today)
        );
        if (dates.length === 0) return;
        const latestDate = dates[dates.length - 1];
        const st = item.startTime;
        const startMins = parseHMToMinutes(st);
        const validStart =
          startMins !== null ? `${P2(Math.floor(startMins / 60))}:${P2(startMins % 60)}` : undefined;
        let dur =
          typeof item.durationMinutes === 'number' &&
          Number.isFinite(item.durationMinutes) &&
          item.durationMinutes > 0
            ? Math.max(15, Math.min(480, Math.round(item.durationMinutes)))
            : undefined;
        if (!dur && validStart && item.endTime) {
          const endMins = parseHMToMinutes(item.endTime);
          if (endMins !== null && endMins > startMins!) {
            dur = Math.max(15, Math.min(480, endMins - startMins!));
          }
        }
        if (!dur && !validStart) return;
        candidates.push({
          date: latestDate,
          updatedAt: typeof item.updatedAt === 'number' ? item.updatedAt : 0,
          seq: seq - 0.5, // slight preference to live DailyTask on exact tie
          durationMinutes: dur,
          startTime: validStart,
        });
      });
    });
  });

  if (candidates.length === 0) return {};

  candidates.sort((a, b) => {
    if (a.date !== b.date) return b.date.localeCompare(a.date);
    if (a.updatedAt !== b.updatedAt) return b.updatedAt - a.updatedAt;
    return b.seq - a.seq;
  });

  const best = candidates[0];
  const resolvedDur = best.durationMinutes ?? (best.startTime ? 45 : undefined);
  return resolvedDur ? { durationMinutes: resolvedDur } : {};
};

// Mechanism 2: Smart Area Inference
const LEARN_KEYWORDS_RE =
  /(?:^|[^\p{L}\p{N}])(?:ielts|hsk|speaking|listening|reading|writing|hanzi|vocab|ôn\s+thi|exam|chinese|english|read)(?=$|[^\p{L}\p{N}])/iu;
const SELF_KEYWORDS_RE =
  /(?:^|[^\p{L}\p{N}])(?:gym|workout|ngủ|sleep|skincare|nước|water|ăn|walk|run)(?=$|[^\p{L}\p{N}])/iu;

const findAreaIdInList = (
  areas: StoreState['areas'],
  kind: 'learn' | 'self'
): string | undefined => {
  if (kind === 'learn') {
    return areas.find(
      (a) =>
        a.id === 'learn' ||
        a.id.toLowerCase().includes('learn') ||
        a.id.toLowerCase().includes('study') ||
        /học\s*tập|nghiên\s*cứu/i.test(a.n)
    )?.id;
  }
  return areas.find(
    (a) =>
      a.id === 'health' ||
      a.id === 'self' ||
      a.id.toLowerCase().includes('health') ||
      a.id.toLowerCase().includes('self') ||
      /bản\s*thân|sức\s*khỏe/i.test(a.n)
  )?.id;
};

export const inferAreaFromTitleKeywords = (
  title: string,
  areas: StoreState['areas'],
  fallbackAreaId?: string
): string => {
  const cleanTitle = (title || '').trim();
  if (cleanTitle) {
    if (LEARN_KEYWORDS_RE.test(cleanTitle)) {
      const learnId = findAreaIdInList(areas, 'learn');
      if (learnId) return learnId;
    }
    if (SELF_KEYWORDS_RE.test(cleanTitle)) {
      const selfId = findAreaIdInList(areas, 'self');
      if (selfId) return selfId;
    }
  }
  if (fallbackAreaId && areas.some((a) => a.id === fallbackAreaId)) {
    return fallbackAreaId;
  }
  return areas[0]?.id || 'work';
};

export const inferAreaForTask = (params: {
  title: string;
  linkedMonthGoalId?: string;
  linkedGoalId?: string;
  store: StoreState;
  yearlyExtras?: YearlyGoalsExtrasStore;
  fallbackAreaId?: string;
}): string => {
  const { title, linkedMonthGoalId, linkedGoalId, store, yearlyExtras, fallbackAreaId } = params;

  // Priority 1: Inherit parent goal's area
  if (linkedMonthGoalId) {
    const mg = store.months.find((m) => m.id === linkedMonthGoalId);
    if (mg?.area && store.areas.some((a) => a.id === mg.area)) {
      return mg.area;
    }
    const yidFromMonth = mg?.yid || mg?.linkedGoalId;
    if (yidFromMonth) {
      const yg = store.years.find((y) => y.id === yidFromMonth);
      if (yg?.area && store.areas.some((a) => a.id === yg.area)) {
        return yg.area;
      }
    }
    if (yearlyExtras) {
      for (const yExtra of Object.values(yearlyExtras)) {
        for (const [gid, meta] of Object.entries(yExtra.byGoalId || {})) {
          if (meta.milestones?.some((ms) => ms.id === linkedMonthGoalId)) {
            const yg = store.years.find((y) => y.id === gid);
            if (yg?.area && store.areas.some((a) => a.id === yg.area)) {
              return yg.area;
            }
          }
        }
      }
    }
  }

  if (linkedGoalId) {
    const yg = store.years.find((y) => y.id === linkedGoalId);
    if (yg?.area && store.areas.some((a) => a.id === yg.area)) {
      return yg.area;
    }
  }

  // Priority 2 & 3: Keyword match -> Default area
  return inferAreaFromTitleKeywords(title, store.areas, fallbackAreaId);
};

// Mechanism 3: Action Step Child Task Progress Aggregation
export interface ActionStepTaskStat {
  done: number;
  total: number;
}

export const collectActionStepTaskStats = (
  daily: DailyTask[],
  weeklyNotes: WeeklyPlanningNotesStore
): Map<string, ActionStepTaskStat> => {
  const stats = new Map<string, ActionStepTaskStat>();
  const bump = (stepId: string, done: boolean) => {
    const cur = stats.get(stepId) || { done: 0, total: 0 };
    cur.total += 1;
    if (done) cur.done += 1;
    stats.set(stepId, cur);
  };

  // Map weekly base syncId -> linkedActionStepId (and capture all weekly tasks)
  const stepByBaseSyncId = new Map<string, string>();
  const weeklyTasks: WeeklyPlanTask[] = [];
  Object.values(weeklyNotes || {}).forEach((note) => {
    const lists = [note.inbox, note.matrix.A, note.matrix.B, note.matrix.C, note.matrix.D];
    lists.forEach((list) => {
      list.forEach((item) => {
        weeklyTasks.push(item);
        if (item.linkedActionStepId && item.syncId) {
          stepByBaseSyncId.set(getBaseWeeklySyncId(item.syncId), item.linkedActionStepId);
        }
      });
    });
  });

  // 1. Count all DailyTasks (and record which weekly baseSyncIds have live Daily instances)
  const baseIdsWithDaily = new Set<string>();
  daily.forEach((dt) => {
    const base = dt.syncId ? getBaseWeeklySyncId(dt.syncId) : '';
    if (base) baseIdsWithDaily.add(base);
    const stepId = dt.linkedActionStepId || (base ? stepByBaseSyncId.get(base) : undefined);
    if (!stepId) return;
    bump(stepId, Boolean(dt.done));
  });

  // 2. Count WeeklyPlanTasks that do not yet have a corresponding DailyTask instance
  weeklyTasks.forEach((item) => {
    if (!item.linkedActionStepId) return;
    const base = item.syncId ? getBaseWeeklySyncId(item.syncId) : '';
    if (base && baseIdsWithDaily.has(base)) return;
    bump(item.linkedActionStepId, Boolean(item.done));
  });

  return stats;
};

export const syncSubtasksWithActionStepStats = (
  subtasks: MonthGoalSubtask[] | undefined,
  stats: Map<string, ActionStepTaskStat>
): { nextSubtasks: MonthGoalSubtask[] | undefined; changed: boolean } => {
  if (!Array.isArray(subtasks) || subtasks.length === 0) {
    return { nextSubtasks: subtasks, changed: false };
  }
  let changed = false;
  const nextSubtasks = subtasks.map((st) => {
    const stat = stats.get(st.id);
    if (!stat || stat.total <= 0) return st;
    const shouldDone = stat.done === stat.total;
    if (Boolean(st.done) !== shouldDone) {
      changed = true;
      return { ...st, done: shouldDone };
    }
    return st;
  });
  return { nextSubtasks: changed ? nextSubtasks : subtasks, changed };
};

// Mechanism 4: Empty-key pruning helper for localStorage persistence
export const pruneEmptyRecordKeys = <T>(
  record: Record<string, T> | undefined | null,
  isEmptyVal: (val: T, key: string) => boolean
): Record<string, T> => {
  if (!record || typeof record !== 'object' || Array.isArray(record)) return {};
  const out: Record<string, T> = {};
  for (const [k, v] of Object.entries(record)) {
    if (!k) continue;
    if (v === undefined || v === null) continue;
    if (isEmptyVal(v, k)) continue;
    out[k] = v;
  }
  return out;
};
