import type { DailyTask, StoreState } from '../types';
import { addDays, mon, wInfo } from './date';
import { getItemYear } from './storage';
import {
  getBaseWeeklySyncId,
  isoWeekKey,
  type MatrixQuadrant,
  type WeeklyPlanTask,
  type WeeklyPlanningNote,
  type WeeklyPlanningNotesStore,
} from './weeklyPlanning';

export interface CrossTierJumpTarget {
  kind: 'year_goal' | 'month_goal' | 'weekly_task';
  id: string;
  year?: number;
  month?: number;
  weekNum?: number;
  quadrant?: MatrixQuadrant;
  nonce?: number;
}

export interface BreadcrumbItem {
  label: string;
  title?: string;
  target: Omit<CrossTierJumpTarget, 'nonce'>;
}

export function resolveWeekParamsFromKey(
  weekKey: string
): { y: number; m: number; w: number } | null {
  const m = /^(\d{4})-W(\d{1,2})$/.exec(weekKey.trim());
  if (!m) return null;
  const yr = Number(m[1]);
  const wk = Number(m[2]);
  if (!Number.isFinite(yr) || !Number.isFinite(wk) || wk < 1 || wk > 53) return null;
  const jan4Mon = mon(`${yr}-01-04`);
  const targetMon = addDays(jan4Mon, (wk - 1) * 7);
  return wInfo(targetMon);
}

function findWeeklyPlanTaskInNote(
  note: WeeklyPlanningNote | undefined,
  baseSyncId: string
): { task: WeeklyPlanTask; quadrant?: MatrixQuadrant } | null {
  if (!note || !baseSyncId) return null;
  for (const q of ['A', 'B', 'C', 'D'] as const) {
    const hit = note.matrix[q].find(
      (item) => item.syncId === baseSyncId || item.id === baseSyncId
    );
    if (hit) return { task: hit, quadrant: q };
  }
  const inboxHit = note.inbox.find(
    (item) => item.syncId === baseSyncId || item.id === baseSyncId
  );
  if (inboxHit) return { task: inboxHit, quadrant: inboxHit.quadrant };
  return null;
}

export function resolveWeeklyTaskBreadcrumbs(
  task: WeeklyPlanTask,
  store: StoreState
): BreadcrumbItem[] {
  const items: BreadcrumbItem[] = [];
  if (!task.linkedMonthGoalId) return items;
  const mg = store.months.find((m) => m.id === task.linkedMonthGoalId);
  if (!mg) return items;
  const yid = mg.yid || mg.linkedGoalId;
  const yg = yid ? store.years.find((y) => y.id === yid) : undefined;
  if (yg) {
    items.push({
      label: yg.t,
      title: `Đi tới mục tiêu năm: ${yg.t}`,
      target: {
        kind: 'year_goal',
        id: yg.id,
        year: getItemYear(yg),
      },
    });
  }
  items.push({
    label: mg.t,
    title: `Đi tới mục tiêu tháng ${mg.m}: ${mg.t}`,
    target: {
      kind: 'month_goal',
      id: mg.id,
      year: getItemYear(mg),
      month: mg.m,
    },
  });
  return items;
}

export function resolveDailyTaskBreadcrumbs(
  task: DailyTask,
  store: StoreState,
  weeklyPlanningNotes?: WeeklyPlanningNotesStore
): { items: BreadcrumbItem[]; resolvedAreaId?: string } {
  const items: BreadcrumbItem[] = [];

  let matchedPlan: {
    task: WeeklyPlanTask;
    weekKey: string;
    quadrant?: MatrixQuadrant;
  } | null = null;

  if (task.syncId && weeklyPlanningNotes) {
    const baseSyncId = getBaseWeeklySyncId(task.syncId);
    const primaryWkKey = isoWeekKey(mon(task.date));
    const primaryHit = findWeeklyPlanTaskInNote(weeklyPlanningNotes[primaryWkKey], baseSyncId);
    if (primaryHit) {
      matchedPlan = { ...primaryHit, weekKey: primaryWkKey };
    } else {
      for (const [wkKey, note] of Object.entries(weeklyPlanningNotes)) {
        const hit = findWeeklyPlanTaskInNote(note, baseSyncId);
        if (hit) {
          matchedPlan = { ...hit, weekKey: wkKey };
          break;
        }
      }
    }
  }

  const legacyWeek = task.wid ? store.weeks.find((w) => w.id === task.wid) : undefined;
  const resolvedMonthId =
    task.mid || matchedPlan?.task.linkedMonthGoalId || legacyWeek?.mid || '';
  const mg = resolvedMonthId ? store.months.find((m) => m.id === resolvedMonthId) : undefined;
  const yid = mg ? mg.yid || mg.linkedGoalId : '';
  const yg = yid ? store.years.find((y) => y.id === yid) : undefined;

  if (yg) {
    items.push({
      label: yg.t,
      title: `Đi tới mục tiêu năm: ${yg.t}`,
      target: {
        kind: 'year_goal',
        id: yg.id,
        year: getItemYear(yg),
      },
    });
  }

  if (mg) {
    items.push({
      label: mg.t,
      title: `Đi tới mục tiêu tháng ${mg.m}: ${mg.t}`,
      target: {
        kind: 'month_goal',
        id: mg.id,
        year: getItemYear(mg),
        month: mg.m,
      },
    });
  }

  if (matchedPlan) {
    const wkParams =
      resolveWeekParamsFromKey(matchedPlan.weekKey) || wInfo(mon(task.date));
    items.push({
      label: matchedPlan.task.text,
      title: `Đi tới việc tuần (${matchedPlan.weekKey}): ${matchedPlan.task.text}`,
      target: {
        kind: 'weekly_task',
        id: matchedPlan.task.id,
        year: wkParams?.y,
        month: wkParams?.m,
        weekNum: wkParams?.w,
        quadrant: matchedPlan.quadrant,
      },
    });
  } else if (legacyWeek) {
    items.push({
      label: legacyWeek.t,
      title: `Đi tới việc tuần T${legacyWeek.w}: ${legacyWeek.t}`,
      target: {
        kind: 'weekly_task',
        id: legacyWeek.id,
        year: getItemYear(legacyWeek),
        month: legacyWeek.m,
        weekNum: legacyWeek.w,
      },
    });
  }

  return {
    items,
    resolvedAreaId: task.area || mg?.area || yg?.area,
  };
}
