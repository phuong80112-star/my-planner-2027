import type { MonthGoal, StoreState } from '../types';
import {
  daysInMonth,
  extractMonthFromDueDate,
  parseStepContent,
} from './date';
import {
  fixGoalTitleTypo,
  isOrphanFromActionPlan,
  monthKeyOf,
  normalizeTitle,
  type MonthlyFocusItem,
  type MonthlyPlanningExtrasStore,
  type YearMilestone,
  type YearlyGoalsExtrasStore,
} from './planningExtras';
import { getItemYear } from './storage';
import { calcMonthGoalProgress, type GoalProgressResult } from './tracking';
import type { WeeklyPlanningNotesStore } from './weeklyPlanning';

export type UnifiedMonthItem =
  | {
      kind: 'month';
      id: string;
      month: number;
      title: string;
      done: boolean;
      pct: number;
      areaId: string;
      yearGoalId: string;
      due?: string;
      nextStep: string;
      progress: GoalProgressResult;
      raw: MonthGoal;
    }
  | {
      kind: 'action';
      id: string;
      goalId: string;
      month: number;
      title: string;
      done: boolean;
      pct: number;
      areaId: string;
      yearGoalId: string;
      due?: string;
      nextStep: string;
      raw: YearMilestone;
    }
  | {
      kind: 'focus';
      id: string;
      month: number;
      title: string;
      done: boolean;
      pct: number;
      areaId: string;
      yearGoalId: string;
      due?: string;
      nextStep: string;
      raw: MonthlyFocusItem;
    };

/**
 * Strips empty parentheses `()` and normalizes known display typos (e.g. `ELTS 8.0` -> `IELTS 8.0`).
 */
export const cleanDisplayTitle = (raw?: string | null): string => {
  const s = String(raw || '')
    .replace(/\s*\(\s*\)\s*/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();
  return fixGoalTitleTypo(s);
};

const pad2 = (n: number): string => String(n).padStart(2, '0');

/**
 * Shifts a dueDate string (`YYYY-MM-DD`, `DD/MM/YYYY`, or `DD/MM`) to `(targetYear, targetMonth)`
 * using pure string/regex parsing (no `new Date(str)` or `toISOString()` UTC shifts).
 * Clamps the day to the last valid day of the target month.
 */
export const shiftDueDateToMonth = (
  dueDate: string | undefined | null,
  targetYear: number,
  targetMonth: number
): string => {
  const safeYear = Math.floor(targetYear);
  const safeMonth = Math.max(1, Math.min(12, Math.floor(targetMonth)));
  const maxDay = daysInMonth(safeYear, safeMonth - 1);
  let day = maxDay;

  if (dueDate && typeof dueDate === 'string') {
    const s = dueDate.trim();
    const ymd = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/);
    const dmy = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/);
    const dm = s.match(/^(\d{1,2})[-/.](\d{1,2})$/);
    if (ymd) {
      const parsedDay = parseInt(ymd[3], 10);
      if (parsedDay >= 1 && parsedDay <= 31) day = parsedDay;
    } else if (dmy) {
      const parsedDay = parseInt(dmy[1], 10);
      if (parsedDay >= 1 && parsedDay <= 31) day = parsedDay;
    } else if (dm) {
      const parsedDay = parseInt(dm[1], 10);
      if (parsedDay >= 1 && parsedDay <= 31) day = parsedDay;
    }
  }

  const clampedDay = Math.max(1, Math.min(maxDay, day));
  return `${safeYear}-${pad2(safeMonth)}-${pad2(clampedDay)}`;
};

export interface GetMonthItemsParams {
  store: StoreState;
  year: number;
  month: number;
  yearlyExtras: YearlyGoalsExtrasStore;
  monthlyExtras?: MonthlyPlanningExtrasStore;
  weeklyPlanningNotes?: WeeklyPlanningNotesStore;
  areaFilter?: string;
}

/**
 * Single Source of Truth selector shared across:
 * - Monthly Goals ("Trọng tâm tháng {m}")
 * - Monthly Goals 12-month overview ("Xem toàn cảnh 12 tháng" + yearly X/Y totals)
 * - Weekly Planner ("Trọng tâm tuần" guiding chips + "Chọn từ tháng" picker)
 */
export const getMonthItems = ({
  store,
  year,
  month,
  yearlyExtras,
  monthlyExtras,
  weeklyPlanningNotes = {},
  areaFilter = 'all',
}: GetMonthItemsParams): UnifiedMonthItem[] => {
  const safeYear = Math.floor(year);
  const safeMonth = Math.max(1, Math.min(12, Math.floor(month)));
  const fallbackAreaId = store.areas[0]?.id || 'work';
  const yearGoalMap = new Map(store.years.map((y) => [y.id, y]));

  // 1. Live ACTION PLAN steps whose dueDate parses (pure string/local) to (year, month)
  const actionItems: Extract<UnifiedMonthItem, { kind: 'action' }>[] = [];
  const actionStepIds = new Set<string>();
  const actionNormTitles = new Set<string>();
  const byGoal = yearlyExtras[String(safeYear)]?.byGoalId || {};

  for (const [goalId, meta] of Object.entries(byGoal)) {
    const yg = yearGoalMap.get(goalId);
    if (!yg || getItemYear(yg) !== safeYear) continue;
    for (const ms of meta?.milestones || []) {
      if (!ms.dueDate) continue;
      const parsed = extractMonthFromDueDate(ms.dueDate, 1, safeYear);
      if (!parsed.hasDueDate || parsed.year !== safeYear || parsed.month !== safeMonth) continue;

      const subs = ms.subtasks || [];
      const subDoneCount = subs.filter((s) => s.done).length;
      const pct = ms.done
        ? 100
        : subs.length > 0
          ? Math.round((subDoneCount / subs.length) * 100)
          : 0;

      actionStepIds.add(ms.id);
      const n1 = normalizeTitle(ms.text);
      const n2 = normalizeTitle(parseStepContent(ms.text).shortTitle);
      if (n1) actionNormTitles.add(n1);
      if (n2) actionNormTitles.add(n2);

      actionItems.push({
        kind: 'action',
        id: ms.id,
        goalId,
        month: safeMonth,
        title: ms.text,
        done: Boolean(ms.done),
        pct,
        areaId: yg.area || fallbackAreaId,
        yearGoalId: goalId,
        due: ms.dueDate,
        nextStep: '',
        raw: ms,
      });
    }
  }

  // 2. Manual user-created MonthGoal items belonging to (year, month)
  //    Excludes orphaned or duplicated copies of ACTION PLAN steps.
  const mGoals = store.months.filter((m) => {
    if (getItemYear(m) !== safeYear || m.m !== safeMonth) return false;
    if (
      isOrphanFromActionPlan(
        {
          id: m.id,
          t: m.t,
          sourceActionId: m.sourceActionId,
          createdFromActionPlan: m.createdFromActionPlan,
          linkedGoalId: m.linkedGoalId,
          year: safeYear,
        },
        yearlyExtras,
        { year: safeYear }
      )
    ) {
      return false;
    }
    if (m.sourceActionId && actionStepIds.has(m.sourceActionId)) return false;
    if (m.createdFromActionPlan || m.linkedGoalId) {
      const mn = normalizeTitle(m.t);
      const msShort = normalizeTitle(parseStepContent(m.t).shortTitle);
      if ((mn && actionNormTitles.has(mn)) || (msShort && actionNormTitles.has(msShort))) {
        return false;
      }
    }
    return true;
  });

  // 3. Non-orphan, non-duplicate legacy MonthlyFocusItems (preserves any existing user notes)
  const existingTitles = new Set<string>([
    ...actionNormTitles,
    ...mGoals.map((m) => normalizeTitle(m.t)),
    ...mGoals.map((m) => normalizeTitle(parseStepContent(m.t).shortTitle)),
  ]);
  const mk = monthKeyOf(safeYear, safeMonth);
  const fGoals = (monthlyExtras?.[mk]?.focusGoals || []).filter((fg) => {
    if (fg.sourceActionId && actionStepIds.has(fg.sourceActionId)) return false;
    const fn = normalizeTitle(fg.text);
    const fs = normalizeTitle(parseStepContent(fg.text).shortTitle);
    if ((fn && existingTitles.has(fn)) || (fs && existingTitles.has(fs))) return false;
    if (
      isOrphanFromActionPlan(
        {
          id: fg.id,
          text: fg.text,
          sourceActionId: fg.sourceActionId,
          createdFromActionPlan: fg.createdFromActionPlan,
          linkedGoalId: fg.linkedGoalId,
          fromYearGoalId: fg.fromYearGoalId,
          syncId: fg.syncId,
          year: safeYear,
        },
        yearlyExtras,
        { year: safeYear }
      )
    ) {
      return false;
    }
    return true;
  });

  const unified: UnifiedMonthItem[] = [
    ...actionItems,
    ...mGoals.map((m) => {
      const progress = calcMonthGoalProgress(store, m, weeklyPlanningNotes);
      return {
        kind: 'month' as const,
        id: m.id,
        month: safeMonth,
        title: m.t,
        done: Boolean(m.done),
        pct: progress.pct,
        areaId: m.area || fallbackAreaId,
        yearGoalId: m.yid,
        due: m.due,
        nextStep: m.nextStep || '',
        progress,
        raw: m,
      };
    }),
    ...fGoals.map((fg) => {
      const linkedYear = fg.fromYearGoalId ? yearGoalMap.get(fg.fromYearGoalId) : undefined;
      return {
        kind: 'focus' as const,
        id: fg.id,
        month: safeMonth,
        title: fg.text,
        done: Boolean(fg.done),
        pct: fg.done ? 100 : 0,
        areaId: linkedYear?.area || fallbackAreaId,
        yearGoalId: fg.fromYearGoalId || '',
        nextStep: fg.nextStep || '',
        raw: fg,
      };
    }),
  ];

  if (!areaFilter || areaFilter === 'all') return unified;
  return unified.filter((item) => {
    const resolved = store.areas.find((a) => a.id === item.areaId);
    return (resolved?.id || item.areaId) === areaFilter;
  });
};

/**
 * Checks whether a parsed bullet line is already represented in `ACTION STEPS` (`subtasks`),
 * avoiding duplicate display on Monthly Goals cards.
 */
export const isBulletAlreadyInSubtasks = (
  bullet: string,
  subtasks: Array<{ t: string }>
): boolean => {
  if (subtasks.length === 0) return false;
  const bNorm = normalizeTitle(bullet);
  if (!bNorm) return true;
  return subtasks.some((st) => {
    const sNorm = normalizeTitle(st.t);
    if (!sNorm) return false;
    if (sNorm === bNorm) return true;
    if (bNorm.length >= 6 && sNorm.length >= 6) {
      return sNorm.includes(bNorm) || bNorm.includes(sNorm);
    }
    return false;
  });
};
