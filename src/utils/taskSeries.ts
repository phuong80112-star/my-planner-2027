import type { DailyTask } from '../types';
import { uid } from './date';
import { normalizeTitle } from './planningExtras';

export type TaskSeriesScope = 'single' | 'future' | 'all';

export interface TaskSeriesMatch {
  seriesKey: string;
  all: DailyTask[];
  future: DailyTask[];
  count: number;
}

/**
 * Derive a backward-compatible recurring series key for any DailyTask.
 * Uses explicit `seriesId` when present; otherwise falls back to
 * `${normalizeTitle(t)}|${startTime || start || ''}`.
 */
export const getTaskSeriesKey = (
  task: Pick<DailyTask, 'seriesId' | 't' | 'startTime' | 'start'>
): string => {
  if (task.seriesId && task.seriesId.trim()) {
    return `sid:${task.seriesId.trim()}`;
  }
  const norm = normalizeTitle(task.t);
  const slot = (task.startTime || task.start || '').trim();
  return `sig:${norm}|${slot}`;
};

export const makeSeriesId = (): string => `series_${uid()}`;

/**
 * Find all tasks in `tasks` belonging to the same recurring series as `target`.
 */
export const getSeriesMatches = (
  tasks: DailyTask[],
  target: DailyTask
): TaskSeriesMatch => {
  const seriesKey = getTaskSeriesKey(target);
  const all = tasks.filter((item) => getTaskSeriesKey(item) === seriesKey);
  const future = all.filter((item) => item.date >= target.date);
  return {
    seriesKey,
    all,
    future,
    count: all.length,
  };
};

export const isRecurringTask = (tasks: DailyTask[], target: DailyTask): boolean => {
  const seriesKey = getTaskSeriesKey(target);
  let count = 0;
  for (let i = 0; i < tasks.length; i++) {
    if (getTaskSeriesKey(tasks[i]) === seriesKey) {
      count += 1;
      if (count >= 2) return true;
    }
  }
  return false;
};
