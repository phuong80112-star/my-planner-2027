import type { MonthGoal, StoreState, TrackingMode, YearGoal } from '../types';
import { T0, dayDiff, daysInMonth, isCompletionLike } from './date';
import { getItemYear, mPct, yPct } from './storage';
import type { WeeklyPlanningNotesStore } from './weeklyPlanning';
import {
  calcQuantPct,
  formatQuantValue,
  hasQuantMetric,
  type QuarterKey,
  type YearGoalMeta,
} from './planningExtras';

export interface GoalProgressResult {
  pct: number;
  mode: TrackingMode;
  current: number;
  target: number;
  unit?: string;
  label: string;
  configured: boolean;
  lastTouched?: string;
  isStale14d?: boolean;
}

export const TRACKING_MODE_LABELS: Record<TrackingMode, string> = {
  counter: 'Số lượng',
  checklist: 'Đầu việc con',
  habit: 'Thói quen',
};

export const currentCalendarQuarter = (dateStr = T0()): QuarterKey => {
  const m = Number(dateStr.slice(5, 7));
  if (m >= 1 && m <= 3) return 'Q1';
  if (m >= 4 && m <= 6) return 'Q2';
  if (m >= 7 && m <= 9) return 'Q3';
  return 'Q4';
};

export const getYearLinkedHabitIds = (meta?: YearGoalMeta): string[] => {
  if (!meta) return [];
  if (Array.isArray(meta.linkedHabitIds) && meta.linkedHabitIds.length > 0) {
    return Array.from(new Set(meta.linkedHabitIds.filter(Boolean)));
  }
  if (meta.linkedHabitId) return [meta.linkedHabitId];
  return [];
};

export const getYearTrackingMode = (meta?: YearGoalMeta): TrackingMode => {
  if (meta?.trackingMode === 'counter' || meta?.trackingMode === 'checklist' || meta?.trackingMode === 'habit') {
    return meta.trackingMode;
  }
  if (hasQuantMetric(meta)) return 'counter';
  if (getYearLinkedHabitIds(meta).length > 0) return 'habit';
  return 'checklist';
};

export const getMonthTrackingMode = (m: MonthGoal): TrackingMode => {
  if (m.trackingMode === 'counter' || m.trackingMode === 'checklist' || m.trackingMode === 'habit') {
    return m.trackingMode;
  }
  if (typeof m.metricTarget === 'number' && Number.isFinite(m.metricTarget) && m.metricTarget > 0) {
    return 'counter';
  }
  if (Array.isArray(m.linkedHabitIds) && m.linkedHabitIds.length > 0) return 'habit';
  return 'checklist';
};

const maxIsoDate = (dates: Array<string | undefined>): string | undefined => {
  let best: string | undefined;
  for (const d of dates) {
    if (!d || !/^\d{4}-\d{2}-\d{2}$/.test(d)) continue;
    if (!best || d > best) best = d;
  }
  return best;
};

const collectLatestHabitTouch = (
  store: StoreState,
  habitIds: string[],
  prefix: string
): { count: number; lastDate?: string } => {
  let count = 0;
  let lastDate: string | undefined;
  for (const hid of habitIds) {
    const h = store.habits.find((x) => x.id === hid);
    if (!h?.log) continue;
    for (const [d, v] of Object.entries(h.log)) {
      if (!d.startsWith(prefix)) continue;
      if (isCompletionLike(h, v)) {
        count++;
        if (!lastDate || d > lastDate) lastDate = d;
      }
    }
  }
  return { count, lastDate };
};

const collectLinkedWeeklyTasksForMonthGoal = (
  monthGoalId: string,
  weeklyPlanningNotes?: WeeklyPlanningNotesStore
): { total: number; done: number } => {
  if (!weeklyPlanningNotes) return { total: 0, done: 0 };
  const seen = new Set<string>();
  let total = 0;
  let done = 0;
  for (const note of Object.values(weeklyPlanningNotes)) {
    const lists = [note.inbox, note.matrix.A, note.matrix.B, note.matrix.C, note.matrix.D];
    for (const list of lists) {
      for (const task of list) {
        if (task.linkedMonthGoalId !== monthGoalId) continue;
        const key = task.syncId || task.id;
        if (seen.has(key)) continue;
        seen.add(key);
        total++;
        if (task.done) done++;
      }
    }
  }
  return { total, done };
};

export const calcMonthGoalProgress = (
  store: StoreState,
  m: MonthGoal,
  weeklyPlanningNotes?: WeeklyPlanningNotesStore
): GoalProgressResult => {
  const mode = getMonthTrackingMode(m);
  const yr = getItemYear(m);
  const mPrefix = `${yr}-${String(m.m).padStart(2, '0')}-`;

  if (mode === 'counter') {
    const current =
      typeof m.metricCurrent === 'number' && Number.isFinite(m.metricCurrent) ? m.metricCurrent : 0;
    const target =
      typeof m.metricTarget === 'number' && Number.isFinite(m.metricTarget) && m.metricTarget > 0
        ? m.metricTarget
        : 0;
    if (target <= 0) {
      return {
        pct: m.done ? 100 : 0,
        mode,
        current,
        target: 0,
        unit: m.metricUnit,
        label: '0/0 việc',
        configured: false,
        lastTouched: m.lastTouchedAt,
      };
    }
    const pct = Math.max(0, Math.min(100, Math.round((current / target) * 100)));
    return {
      pct: m.done ? 100 : pct,
      mode,
      current,
      target,
      unit: m.metricUnit,
      label: `${formatQuantValue(current)}/${formatQuantValue(target)}${m.metricUnit ? ` ${m.metricUnit}` : ''}`,
      configured: true,
      lastTouched: m.lastTouchedAt,
    };
  }

  if (mode === 'habit') {
    const habitIds = (m.linkedHabitIds || []).filter((id) => store.habits.some((h) => h.id === id));
    if (habitIds.length === 0) {
      return {
        pct: m.done ? 100 : 0,
        mode,
        current: 0,
        target: 0,
        label: '0/0 việc',
        configured: false,
        lastTouched: m.lastTouchedAt,
      };
    }
    const { count, lastDate } = collectLatestHabitTouch(store, habitIds, mPrefix);
    const defaultTarget = Math.max(1, daysInMonth(yr, m.m - 1) * habitIds.length);
    const target =
      typeof m.metricTarget === 'number' && Number.isFinite(m.metricTarget) && m.metricTarget > 0
        ? m.metricTarget
        : defaultTarget;
    const pct = Math.max(0, Math.min(100, Math.round((count / target) * 100)));
    return {
      pct: m.done ? 100 : pct,
      mode,
      current: count,
      target,
      label: `${count}/${target} lần`,
      configured: true,
      lastTouched: maxIsoDate([m.lastTouchedAt, lastDate]),
    };
  }

  // checklist mode
  const wList = store.weeks.filter((x) => x.mid === m.id);
  const wDone = wList.filter((x) => x.done).length;
  const wp = collectLinkedWeeklyTasksForMonthGoal(m.id, weeklyPlanningNotes);
  const subtasks = m.subtasks || [];
  const subDone = subtasks.filter((s) => s.done).length;
  const total = wList.length + wp.total + subtasks.length;
  const done = wDone + wp.done + subDone;
  const dailyTouches = store.daily.filter((d) => d.mid === m.id && d.done).map((d) => d.date);

  if (total === 0) {
    return {
      pct: mPct(store, m),
      mode,
      current: m.done ? 1 : 0,
      target: 0,
      label: m.done ? 'Xong' : '0/0 việc',
      configured: m.trackingMode === 'checklist',
      lastTouched: maxIsoDate([m.lastTouchedAt, ...dailyTouches]),
    };
  }

  const pct = Math.round((done / total) * 100);
  return {
    pct: m.done ? 100 : pct,
    mode,
    current: done,
    target: total,
    label: `${done}/${total} việc`,
    configured: true,
    lastTouched: maxIsoDate([m.lastTouchedAt, ...dailyTouches]),
  };
};

export const calcYearGoalProgress = (
  store: StoreState,
  y: YearGoal,
  meta: YearGoalMeta | undefined,
  activeYear: number,
  weeklyPlanningNotes?: WeeklyPlanningNotesStore
): GoalProgressResult => {
  const mode = getYearTrackingMode(meta);
  const today = T0();
  const yPrefix = `${activeYear}-`;
  const linkedMonths = store.months.filter((m) => m.yid === y.id && getItemYear(m) === activeYear);
  const linkedMonthIds = new Set(linkedMonths.map((m) => m.id));
  const dailyTouches = store.daily
    .filter((d) => linkedMonthIds.has(d.mid))
    .map((d) => d.date);
  const monthTouches = linkedMonths.map((m) => m.lastTouchedAt);
  const habitIds = getYearLinkedHabitIds(meta).filter((id) => store.habits.some((h) => h.id === id));
  const habitStats = collectLatestHabitTouch(store, habitIds, yPrefix);

  const lastTouched = maxIsoDate([
    meta?.lastTouchedAt,
    ...monthTouches,
    ...dailyTouches,
    habitStats.lastDate,
  ]);

  const computeStale = (isDone: boolean): boolean => {
    if (isDone || meta?.status === 'paused') return false;
    const nowYr = Number(today.slice(0, 4));
    if (activeYear !== nowYr) return false;
    const activeQ = currentCalendarQuarter(today);
    if (!meta?.quarters || !meta.quarters.includes(activeQ)) return false;
    if (lastTouched) {
      return dayDiff(lastTouched, today) >= 14;
    }
    const qStartMonth = activeQ === 'Q1' ? '01' : activeQ === 'Q2' ? '04' : activeQ === 'Q3' ? '07' : '10';
    const qStart = `${activeYear}-${qStartMonth}-01`;
    return dayDiff(qStart, today) >= 14;
  };

  if (meta?.status === 'done') {
    const unit = meta.metricUnit;
    return {
      pct: 100,
      mode,
      current: meta.metricCurrent ?? meta.metricTarget ?? 1,
      target: meta.metricTarget ?? 1,
      unit,
      label: hasQuantMetric(meta)
        ? `${formatQuantValue(meta.metricCurrent as number)}/${formatQuantValue(meta.metricTarget as number)}${unit ? ` ${unit}` : ''}`
        : '100%',
      configured: true,
      lastTouched,
      isStale14d: false,
    };
  }

  if (mode === 'counter') {
    if (!hasQuantMetric(meta)) {
      const target =
        typeof meta?.metricTarget === 'number' && meta.metricTarget > 0 ? meta.metricTarget : 0;
      const current =
        typeof meta?.metricCurrent === 'number' && Number.isFinite(meta.metricCurrent)
          ? meta.metricCurrent
          : 0;
      return {
        pct: target > 0 ? Math.max(0, Math.min(100, Math.round((current / target) * 100))) : 0,
        mode,
        current,
        target,
        unit: meta?.metricUnit,
        label: target > 0 ? `${formatQuantValue(current)}/${formatQuantValue(target)}` : '0/0 việc',
        configured: target > 0,
        lastTouched,
        isStale14d: computeStale(false),
      };
    }
    const pct = calcQuantPct(meta);
    return {
      pct,
      mode,
      current: meta!.metricCurrent as number,
      target: meta!.metricTarget as number,
      unit: meta!.metricUnit,
      label: `${formatQuantValue(meta!.metricCurrent as number)}/${formatQuantValue(meta!.metricTarget as number)}${meta!.metricUnit ? ` ${meta!.metricUnit}` : ''}`,
      configured: true,
      lastTouched,
      isStale14d: computeStale(pct >= 100),
    };
  }

  if (mode === 'habit') {
    if (habitIds.length === 0) {
      return {
        pct: 0,
        mode,
        current: 0,
        target: 0,
        label: '0/0 việc',
        configured: false,
        lastTouched,
        isStale14d: computeStale(false),
      };
    }
    const nowYr = Number(today.slice(0, 4));
    const startOfYear = `${activeYear}-01-01`;
    const elapsedDays =
      activeYear < nowYr
        ? 365
        : activeYear > nowYr
          ? 365
          : Math.max(1, Math.min(365, dayDiff(startOfYear, today) + 1));
    const defaultTarget = Math.max(1, elapsedDays * habitIds.length);
    const target =
      typeof meta?.metricTarget === 'number' && Number.isFinite(meta.metricTarget) && meta.metricTarget > 0
        ? meta.metricTarget
        : defaultTarget;
    const pct = Math.max(0, Math.min(100, Math.round((habitStats.count / target) * 100)));
    return {
      pct,
      mode,
      current: habitStats.count,
      target,
      label: `${habitStats.count}/${target} ngày`,
      configured: true,
      lastTouched,
      isStale14d: computeStale(pct >= 100),
    };
  }

  // checklist mode: milestones + linked month/weekly checklist tasks
  const msTotal = meta?.milestones?.length || 0;
  const msDone = (meta?.milestones || []).filter((x) => x.done).length;
  let linkedDone = 0;
  let linkedTotal = 0;
  for (const m of linkedMonths) {
    const mp = calcMonthGoalProgress(store, m, weeklyPlanningNotes);
    if (mp.mode === 'checklist' && mp.target > 0) {
      linkedDone += mp.current;
      linkedTotal += mp.target;
    } else {
      linkedTotal += 1;
      if (m.done || mp.pct >= 100) linkedDone += 1;
    }
  }

  const total = msTotal + linkedTotal;
  const done = msDone + linkedDone;
  if (total === 0) {
    const fallback = yPct(store, y.id);
    return {
      pct: fallback,
      mode,
      current: 0,
      target: 0,
      label: '0/0 việc',
      configured: meta?.trackingMode === 'checklist',
      lastTouched,
      isStale14d: computeStale(fallback >= 100),
    };
  }
  const pct = Math.max(0, Math.min(100, Math.round((done / total) * 100)));
  return {
    pct,
    mode,
    current: done,
    target: total,
    label: `${done}/${total}`,
    configured: true,
    lastTouched,
    isStale14d: computeStale(pct >= 100),
  };
};
