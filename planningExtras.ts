import type { DailyTask, GoalMoment, MonthGoal, MonthGoalSubtask, StoreState, TrackingMode, YearGoal } from '../types';
import { extractMonthFromDueDate, isCompletionLike, parseStepContent, uid, wCount, wStart } from './date';
import { getItemYear } from './storage';
import {
  emptyWeeklyPlanningNote,
  getAssignedDates,
  isoWeekKey,
  type MatrixQuadrant,
  type WeeklyPlanTask,
  type WeeklyPlanningNotesStore,
} from './weeklyPlanning';

export const MONTHLY_EXTRAS_KEY = 'monthlyPlanningExtras';
export const YEARLY_EXTRAS_KEY = 'yearlyGoalsExtras';

export interface MonthlyWeekStage {
  text: string;
  pushed?: boolean;
}

export interface MonthlyFocusItem {
  id: string;
  text: string;
  done: boolean;
  fromYearGoalId?: string;
  linkedGoalId?: string;
  sourceActionId?: string;
  createdFromActionPlan?: boolean;
  assignedWeeks?: string[];
  syncId?: string;
  nextStep?: string;
  pomodoroCount?: number;
  moments?: GoalMoment[];
}

export interface MonthlyPlanningExtra {
  focusGoals: MonthlyFocusItem[];
  weekStages: MonthlyWeekStage[];
  reviewGood: string;
  reviewCut: string;
  pomoSessions: number;
  reviewOpen?: boolean;
}

export type MonthlyPlanningExtrasStore = Record<string, MonthlyPlanningExtra>;

export type YearGoalStatus = 'active' | 'paused' | 'done';
export type YearGoalLevel = 'major' | 'minor';
export type QuarterKey = 'Q1' | 'Q2' | 'Q3' | 'Q4';

export interface YearMilestone {
  id: string;
  quarter: QuarterKey;
  quarters?: QuarterKey[];
  text: string;
  done: boolean;
  doneMonth?: number;
  pushedMonth?: number;
  syncId?: string;
  dueDate?: string;
  isActionStep?: boolean;
  pomodoroCount?: number;
  subtasks?: MonthGoalSubtask[];
  assignedWeeks?: string[];
  moments?: GoalMoment[];
  coverImage?: string;
}

export interface YearGoalMeta {
  status: YearGoalStatus;
  level?: YearGoalLevel;
  parentGoalId?: string;
  linkedHabitId?: string;
  linkedHabitIds?: string[];
  trackingMode?: TrackingMode;
  quarters?: QuarterKey[];
  lastTouchedAt?: string;
  coverImage?: string;
  accentColor?: string;
  deadline?: string;
  milestones: YearMilestone[];
  metricCurrent?: number;
  metricTarget?: number;
  metricUnit?: string;
  moments?: GoalMoment[];
}

export interface YearlyGoalsExtra {
  keyword?: string;
  notes?: string;
  byGoalId: Record<string, YearGoalMeta>;
}

export type YearlyGoalsExtrasStore = Record<string, YearlyGoalsExtra>;

export const emptyMonthlyExtra = (): MonthlyPlanningExtra => ({
  focusGoals: [],
  weekStages: [{ text: '' }, { text: '' }, { text: '' }, { text: '' }],
  reviewGood: '',
  reviewCut: '',
  pomoSessions: 0,
  reviewOpen: false,
});

export const emptyYearGoalMeta = (): YearGoalMeta => ({
  status: 'active',
  linkedHabitId: '',
  milestones: [],
});

export const emptyYearlyExtra = (): YearlyGoalsExtra => ({
  keyword: '',
  notes: '',
  byGoalId: {},
});

const normalizeStage = (raw: unknown): MonthlyWeekStage => {
  if (!raw || typeof raw !== 'object') return { text: '' };
  const o = raw as Record<string, unknown>;
  return {
    text: typeof o.text === 'string' ? o.text : '',
    pushed: Boolean(o.pushed),
  };
};

const normalizeGoalMoments = (raw: unknown): GoalMoment[] | undefined => {
  if (!Array.isArray(raw)) return undefined;
  const list: GoalMoment[] = raw
    .filter((x): x is Record<string, unknown> => !!x && typeof x === 'object')
    .map((x) => {
      const mRaw = typeof x.month === 'number' && Number.isFinite(x.month) ? Math.floor(x.month) : 1;
      const month = Math.max(1, Math.min(12, mRaw));
      const imageUrl = typeof x.imageUrl === 'string' ? x.imageUrl.trim() : '';
      const note = typeof x.note === 'string' ? x.note.slice(0, 140) : '';
      const createdAt =
        typeof x.createdAt === 'string' && x.createdAt
          ? x.createdAt
          : new Date().toISOString();
      return {
        id: typeof x.id === 'string' && x.id ? x.id : Math.random().toString(36).slice(2, 9),
        month,
        imageUrl,
        note,
        createdAt,
      };
    })
    .filter((x) => Boolean(x.imageUrl || x.note.trim()));
  return list.length > 0 ? list : undefined;
};

export const normalizeMonthlyExtra = (raw: unknown): MonthlyPlanningExtra => {
  const empty = emptyMonthlyExtra();
  if (!raw || typeof raw !== 'object') return empty;
  const o = raw as Record<string, unknown>;
  const focusGoals: MonthlyFocusItem[] = Array.isArray(o.focusGoals)
    ? o.focusGoals
        .filter((x): x is Record<string, unknown> => !!x && typeof x === 'object')
        .map((x) => {
          const moments = normalizeGoalMoments(x.moments);
          const assignedWeeks = Array.isArray(x.assignedWeeks)
            ? Array.from(
                new Set(
                  x.assignedWeeks.filter(
                    (w): w is string => typeof w === 'string' && /^\d{4}-M\d{2}-W\d+$/.test(w)
                  )
                )
              ).sort()
            : undefined;
          return {
            id: typeof x.id === 'string' && x.id ? x.id : Math.random().toString(36).slice(2, 9),
            text: typeof x.text === 'string' ? x.text : '',
            done: Boolean(x.done),
            fromYearGoalId: typeof x.fromYearGoalId === 'string' ? x.fromYearGoalId : undefined,
            linkedGoalId: typeof x.linkedGoalId === 'string' && x.linkedGoalId ? x.linkedGoalId : undefined,
            sourceActionId:
              typeof x.sourceActionId === 'string' && x.sourceActionId ? x.sourceActionId : undefined,
            ...(x.createdFromActionPlan === true ? { createdFromActionPlan: true } : {}),
            ...(assignedWeeks && assignedWeeks.length > 0 ? { assignedWeeks } : {}),
            syncId: typeof x.syncId === 'string' && x.syncId ? x.syncId : undefined,
            nextStep: typeof x.nextStep === 'string' ? x.nextStep : undefined,
            pomodoroCount:
              typeof x.pomodoroCount === 'number' &&
              Number.isFinite(x.pomodoroCount) &&
              x.pomodoroCount > 0
                ? Math.floor(x.pomodoroCount)
                : undefined,
            ...(moments ? { moments } : {}),
          };
        })
        .filter((x) => x.text.trim().length > 0)
        .slice(0, 50)
    : [];
  const ws = Array.isArray(o.weekStages) ? o.weekStages : [];
  const stageCount = Math.max(4, ws.length);
  return {
    focusGoals,
    weekStages: Array.from({ length: stageCount }, (_, i) => normalizeStage(ws[i])),
    reviewGood: typeof o.reviewGood === 'string' ? o.reviewGood : '',
    reviewCut: typeof o.reviewCut === 'string' ? o.reviewCut : '',
    pomoSessions: typeof o.pomoSessions === 'number' && Number.isFinite(o.pomoSessions) ? Math.max(0, Math.floor(o.pomoSessions)) : 0,
    reviewOpen: Boolean(o.reviewOpen),
  };
};

export const isMonthlyExtraEmpty = (extra: MonthlyPlanningExtra | undefined | null): boolean => {
  if (!extra) return true;
  if (extra.focusGoals.length > 0) return false;
  if (extra.weekStages.some((ws) => ws.text.trim() !== '' || Boolean(ws.pushed))) return false;
  if (extra.reviewGood.trim() !== '') return false;
  if (extra.reviewCut.trim() !== '') return false;
  if ((extra.pomoSessions || 0) > 0) return false;
  if (extra.reviewOpen) return false;
  return true;
};

export const cleanMonthlyPlanningExtrasStore = (
  data: MonthlyPlanningExtrasStore
): MonthlyPlanningExtrasStore => {
  const out: MonthlyPlanningExtrasStore = {};
  for (const [k, v] of Object.entries(data || {})) {
    if (!/^\d{4}-\d{2}$/.test(k)) continue;
    const norm = normalizeMonthlyExtra(v);
    if (!isMonthlyExtraEmpty(norm)) {
      out[k] = norm;
    }
  }
  return out;
};

export const loadMonthlyPlanningExtras = (): MonthlyPlanningExtrasStore => {
  try {
    const raw = localStorage.getItem(MONTHLY_EXTRAS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const out: MonthlyPlanningExtrasStore = {};
    for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
      if (/^\d{4}-\d{2}$/.test(k)) {
        const norm = normalizeMonthlyExtra(v);
        if (!isMonthlyExtraEmpty(norm)) {
          out[k] = norm;
        }
      }
    }
    return out;
  } catch {
    return {};
  }
};

export const saveMonthlyPlanningExtras = (data: MonthlyPlanningExtrasStore): void => {
  try {
    localStorage.setItem(
      MONTHLY_EXTRAS_KEY,
      JSON.stringify(cleanMonthlyPlanningExtrasStore(data))
    );
  } catch {
    // ignore storage errors
  }
};

const VALID_STATUS: YearGoalStatus[] = ['active', 'paused', 'done'];
const VALID_QUARTERS: QuarterKey[] = ['Q1', 'Q2', 'Q3', 'Q4'];

export const normalizeYearlyExtra = (raw: unknown): YearlyGoalsExtra => {
  const empty = emptyYearlyExtra();
  if (!raw || typeof raw !== 'object') return empty;
  const o = raw as Record<string, unknown>;
  const by = o.byGoalId && typeof o.byGoalId === 'object' ? (o.byGoalId as Record<string, unknown>) : {};
  const byGoalId: Record<string, YearGoalMeta> = {};
  for (const [gid, metaRaw] of Object.entries(by)) {
    if (!metaRaw || typeof metaRaw !== 'object') continue;
    const m = metaRaw as Record<string, unknown>;
    const status: YearGoalStatus = VALID_STATUS.includes(m.status as YearGoalStatus)
      ? (m.status as YearGoalStatus)
      : 'active';
    const milestones: YearMilestone[] = Array.isArray(m.milestones)
      ? m.milestones
          .filter((x): x is Record<string, unknown> => !!x && typeof x === 'object')
          .map((x) => {
            const fallbackQ: QuarterKey = VALID_QUARTERS.includes(x.quarter as QuarterKey)
              ? (x.quarter as QuarterKey)
              : 'Q1';
            const quarters: QuarterKey[] = Array.isArray(x.quarters)
              ? VALID_QUARTERS.filter((q) => (x.quarters as unknown[]).includes(q))
              : [fallbackQ];
            return {
              id: typeof x.id === 'string' && x.id ? x.id : Math.random().toString(36).slice(2, 9),
              quarter: quarters[0] ?? fallbackQ,
              quarters,
              text: typeof x.text === 'string' ? x.text : '',
              done: Boolean(x.done),
              doneMonth:
                typeof x.doneMonth === 'number' && x.doneMonth >= 1 && x.doneMonth <= 12
                  ? Math.floor(x.doneMonth)
                  : undefined,
              pushedMonth:
                typeof x.pushedMonth === 'number' && x.pushedMonth >= 1 && x.pushedMonth <= 12
                  ? Math.floor(x.pushedMonth)
                  : undefined,
              syncId: typeof x.syncId === 'string' && x.syncId ? x.syncId : undefined,
              dueDate:
                typeof x.dueDate === 'string' && x.dueDate.trim()
                  ? x.dueDate.trim()
                  : undefined,
              isActionStep: typeof x.isActionStep === 'boolean' ? x.isActionStep : undefined,
              pomodoroCount:
                typeof x.pomodoroCount === 'number' &&
                Number.isFinite(x.pomodoroCount) &&
                x.pomodoroCount > 0
                  ? Math.floor(x.pomodoroCount)
                  : undefined,
              ...(Array.isArray(x.subtasks) && x.subtasks.length > 0
                ? {
                    subtasks: x.subtasks
                      .filter((st): st is Record<string, unknown> => !!st && typeof st === 'object')
                      .map((st) => ({
                        id:
                          typeof st.id === 'string' && st.id
                            ? st.id
                            : Math.random().toString(36).slice(2, 9),
                        t: typeof st.t === 'string' ? st.t : '',
                        done: Boolean(st.done),
                        ...(typeof st.due === 'string' && st.due ? { due: st.due } : {}),
                        ...(typeof st.pomodoroCount === 'number' &&
                        Number.isFinite(st.pomodoroCount) &&
                        st.pomodoroCount > 0
                          ? { pomodoroCount: Math.floor(st.pomodoroCount) }
                          : {}),
                      }))
                      .filter((st) => st.t.trim().length > 0),
                  }
                : {}),
              ...(Array.isArray(x.assignedWeeks)
                ? (() => {
                    const cleanWeeks = Array.from(
                      new Set(
                        x.assignedWeeks.filter(
                          (w): w is string =>
                            typeof w === 'string' && /^\d{4}-M\d{2}-W\d+$/.test(w)
                        )
                      )
                    ).sort();
                    return cleanWeeks.length > 0 ? { assignedWeeks: cleanWeeks } : {};
                  })()
                : {}),
              ...(normalizeGoalMoments(x.moments) ? { moments: normalizeGoalMoments(x.moments) } : {}),
              ...(typeof x.coverImage === 'string' && x.coverImage.trim()
                ? { coverImage: x.coverImage.trim() }
                : {}),
            };
          })
          .filter((x) => x.text.trim().length > 0)
      : [];
    const metricCurrent =
      typeof m.metricCurrent === 'number' && Number.isFinite(m.metricCurrent)
        ? m.metricCurrent
        : undefined;
    const metricTarget =
      typeof m.metricTarget === 'number' && Number.isFinite(m.metricTarget) && m.metricTarget > 0
        ? m.metricTarget
        : undefined;
    const metricUnit = typeof m.metricUnit === 'string' ? m.metricUnit : undefined;
    const level: YearGoalLevel = m.level === 'minor' ? 'minor' : 'major';
    const parentGoalId =
      level === 'minor' && typeof m.parentGoalId === 'string' && m.parentGoalId
        ? m.parentGoalId
        : undefined;
    const validModes: TrackingMode[] = ['counter', 'checklist', 'habit'];
    const trackingMode: TrackingMode | undefined = validModes.includes(m.trackingMode as TrackingMode)
      ? (m.trackingMode as TrackingMode)
      : undefined;
    const rawHabitIds = Array.isArray(m.linkedHabitIds)
      ? (m.linkedHabitIds as unknown[]).filter((x): x is string => typeof x === 'string' && x.length > 0)
      : [];
    const legacyHabitId = typeof m.linkedHabitId === 'string' ? m.linkedHabitId : '';
    const linkedHabitIds =
      rawHabitIds.length > 0
        ? Array.from(new Set(rawHabitIds))
        : legacyHabitId
          ? [legacyHabitId]
          : undefined;
    const quarters: QuarterKey[] | undefined = Array.isArray(m.quarters)
      ? VALID_QUARTERS.filter((q) => (m.quarters as unknown[]).includes(q))
      : undefined;
    const lastTouchedAt =
      typeof m.lastTouchedAt === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(m.lastTouchedAt)
        ? m.lastTouchedAt
        : undefined;
    const coverImage = typeof m.coverImage === 'string' && m.coverImage ? m.coverImage : undefined;
    const accentColor =
      typeof m.accentColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(m.accentColor.trim())
        ? m.accentColor.trim().toUpperCase()
        : undefined;
    const deadline =
      typeof m.deadline === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(m.deadline)
        ? m.deadline
        : undefined;
    const moments = normalizeGoalMoments(m.moments);
    byGoalId[gid] = {
      status,
      level,
      parentGoalId,
      linkedHabitId: legacyHabitId || (linkedHabitIds?.[0] ?? ''),
      linkedHabitIds,
      trackingMode,
      quarters,
      lastTouchedAt,
      coverImage,
      accentColor,
      deadline,
      milestones,
      metricCurrent,
      metricTarget,
      metricUnit,
      ...(moments ? { moments } : {}),
    };
  }
  return {
    keyword: typeof o.keyword === 'string' ? o.keyword : '',
    notes: typeof o.notes === 'string' ? o.notes : '',
    byGoalId,
  };
};

export const hasQuantMetric = (meta?: YearGoalMeta): boolean =>
  Boolean(
    meta &&
      typeof meta.metricTarget === 'number' &&
      Number.isFinite(meta.metricTarget) &&
      meta.metricTarget > 0 &&
      typeof meta.metricCurrent === 'number' &&
      Number.isFinite(meta.metricCurrent)
  );

export const calcQuantPct = (meta?: YearGoalMeta): number => {
  if (!hasQuantMetric(meta) || !meta) return 0;
  return Math.max(0, Math.min(100, Math.round(((meta.metricCurrent as number) / (meta.metricTarget as number)) * 100)));
};

export const formatQuantValue = (n: number): string =>
  Number.isInteger(n) ? String(n) : String(Math.round(n * 100) / 100);

export const getGoalLevel = (meta?: YearGoalMeta): YearGoalLevel =>
  meta?.level === 'minor' ? 'minor' : 'major';

export const getGoalWeight = (meta?: YearGoalMeta): number =>
  getGoalLevel(meta) === 'minor' ? 1 : 2;

const isYearGoalMetaEmpty = (meta: YearGoalMeta | undefined | null): boolean => {
  if (!meta) return true;
  if (meta.status !== 'active') return false;
  if (meta.level === 'minor') return false;
  if (meta.parentGoalId) return false;
  if (meta.linkedHabitId) return false;
  if (meta.linkedHabitIds && meta.linkedHabitIds.length > 0) return false;
  if (meta.trackingMode) return false;
  if (meta.quarters && meta.quarters.length > 0) return false;
  if (meta.lastTouchedAt) return false;
  if (meta.coverImage) return false;
  if (meta.accentColor) return false;
  if (meta.deadline) return false;
  if (meta.milestones && meta.milestones.length > 0) return false;
  if (meta.metricCurrent !== undefined || meta.metricTarget !== undefined || meta.metricUnit) return false;
  if (meta.moments && meta.moments.length > 0) return false;
  return true;
};

export const cleanYearlyGoalsExtrasStore = (
  data: YearlyGoalsExtrasStore
): YearlyGoalsExtrasStore => {
  const out: YearlyGoalsExtrasStore = {};
  for (const [yk, yExtra] of Object.entries(data || {})) {
    if (!/^\d{4}$/.test(yk) || !yExtra) continue;
    const norm = normalizeYearlyExtra(yExtra);
    const cleanedByGoal: Record<string, YearGoalMeta> = {};
    for (const [gid, meta] of Object.entries(norm.byGoalId || {})) {
      if (!gid || isYearGoalMetaEmpty(meta)) continue;
      cleanedByGoal[gid] = meta;
    }
    const hasYearContent =
      Boolean(norm.keyword && norm.keyword.trim()) ||
      Boolean(norm.notes && norm.notes.trim()) ||
      Object.keys(cleanedByGoal).length > 0;
    if (hasYearContent) {
      out[yk] = {
        ...(norm.keyword && norm.keyword.trim() ? { keyword: norm.keyword } : {}),
        ...(norm.notes && norm.notes.trim() ? { notes: norm.notes } : {}),
        byGoalId: cleanedByGoal,
      };
    }
  }
  return out;
};

export const loadYearlyGoalsExtras = (): YearlyGoalsExtrasStore => {
  try {
    const raw = localStorage.getItem(YEARLY_EXTRAS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const out: YearlyGoalsExtrasStore = {};
    for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
      if (/^\d{4}$/.test(k)) {
        out[k] = normalizeYearlyExtra(v);
      }
    }
    return cleanYearlyGoalsExtrasStore(out);
  } catch {
    return {};
  }
};

export const saveYearlyGoalsExtras = (data: YearlyGoalsExtrasStore): void => {
  try {
    localStorage.setItem(YEARLY_EXTRAS_KEY, JSON.stringify(cleanYearlyGoalsExtrasStore(data)));
  } catch {
    // ignore storage errors
  }
};

export const monthKeyOf = (year: number, month1: number): string =>
  `${year}-${String(month1).padStart(2, '0')}`;

export const QUARTER_MONTHS: Record<QuarterKey, [number, number, number]> = {
  Q1: [1, 2, 3],
  Q2: [4, 5, 6],
  Q3: [7, 8, 9],
  Q4: [10, 11, 12],
};

export const getMilestoneQuarters = (
  ms: Pick<YearMilestone, 'quarter' | 'quarters'>
): QuarterKey[] => {
  if (Array.isArray(ms.quarters)) {
    return VALID_QUARTERS.filter((q) => ms.quarters!.includes(q));
  }
  return VALID_QUARTERS.includes(ms.quarter) ? [ms.quarter] : ['Q1'];
};

export const makeMilestoneMonthSyncId = (subGoalId: string, month1: number): string =>
  `${subGoalId}-M${String(month1).padStart(2, '0')}`;

export const parseMilestoneSyncId = (
  syncId?: string
): { subGoalId: string; month?: number } | null => {
  if (!syncId) return null;
  const multi = syncId.match(/^(.+)-M(\d{2})$/);
  if (multi) {
    return { subGoalId: multi[1], month: Number(multi[2]) };
  }
  const legacy = syncId.match(/^ms_(.+)$/);
  if (legacy) {
    return { subGoalId: legacy[1] };
  }
  return null;
};

export const nextQuarter = (q: QuarterKey): QuarterKey =>
  q === 'Q1' ? 'Q2' : q === 'Q2' ? 'Q3' : q === 'Q3' ? 'Q4' : 'Q1';

export const defaultMonthForQuarter = (q: QuarterKey, activeMonth: number): number => {
  if (q === 'Q1') return activeMonth >= 1 && activeMonth <= 3 ? activeMonth : 1;
  if (q === 'Q2') return activeMonth >= 4 && activeMonth <= 6 ? activeMonth : 4;
  if (q === 'Q3') return activeMonth >= 7 && activeMonth <= 9 ? activeMonth : 7;
  return activeMonth >= 10 && activeMonth <= 12 ? activeMonth : 10;
};

export const reconcileYearMonthlySync = (
  yearlyStore: YearlyGoalsExtrasStore,
  monthlyStore: MonthlyPlanningExtrasStore,
  _activeMonth: number
): { yearly: YearlyGoalsExtrasStore; monthly: MonthlyPlanningExtrasStore; changed: boolean } => {
  let changed = false;
  const nextYearly: YearlyGoalsExtrasStore = { ...yearlyStore };
  const nextMonthly: MonthlyPlanningExtrasStore = { ...monthlyStore };

  for (const [yearKey, yr] of Object.entries(yearlyStore)) {
    if (!/^\d{4}$/.test(yearKey) || !yr || !yr.byGoalId) continue;
    const yearNum = Number(yearKey);
    let yearChanged = false;
    const nextByGoalId: Record<string, YearGoalMeta> = { ...yr.byGoalId };

    for (const [goalId, meta] of Object.entries(yr.byGoalId)) {
      if (!meta.milestones || meta.milestones.length === 0) continue;
      let goalChanged = false;
      const updatedMilestones = meta.milestones.map((ms) => {
        if (ms.syncId === ms.id) return ms;
        changed = true;
        yearChanged = true;
        goalChanged = true;
        const quarters = getMilestoneQuarters(ms);
        const normText = ms.text.trim().toLowerCase();

        // Remove old single-month legacy marker if moving to 3-month syncId format
        const legacySid = `ms_${ms.id}`;
        for (const q of quarters) {
          for (const mo of QUARTER_MONTHS[q]) {
            const mk = monthKeyOf(yearNum, mo);
            const sid = makeMilestoneMonthSyncId(ms.id, mo);
            const curExtra = nextMonthly[mk] ?? emptyMonthlyExtra();
            const matchIdx = curExtra.focusGoals.findIndex(
              (fg) =>
                fg.syncId === sid ||
                fg.syncId === legacySid ||
                (fg.fromYearGoalId === goalId && fg.text.trim().toLowerCase() === normText)
            );
            if (matchIdx !== -1) {
              nextMonthly[mk] = {
                ...curExtra,
                focusGoals: curExtra.focusGoals.map((fg, i) =>
                  i === matchIdx ? { ...fg, syncId: sid, done: ms.done, text: ms.text } : fg
                ),
              };
            } else {
              nextMonthly[mk] = {
                ...curExtra,
                focusGoals: [
                  ...curExtra.focusGoals,
                  {
                    id: `fg_${ms.id}_M${String(mo).padStart(2, '0')}`,
                    syncId: sid,
                    text: ms.text,
                    done: ms.done,
                    fromYearGoalId: goalId,
                  },
                ],
              };
            }
          }
        }

        return { ...ms, quarters, quarter: quarters[0] ?? ms.quarter, syncId: ms.id };
      });

      if (goalChanged) {
        nextByGoalId[goalId] = { ...meta, milestones: updatedMilestones };
      }
    }

    if (yearChanged) {
      nextYearly[yearKey] = { ...yr, byGoalId: nextByGoalId };
    }
  }

  if (!changed) {
    return { yearly: yearlyStore, monthly: monthlyStore, changed: false };
  }
  return { yearly: nextYearly, monthly: nextMonthly, changed: true };
};

export interface DayDensityInfo {
  level: 0 | 1 | 2 | 3;
  tasksDone: number;
  tasksTotal: number;
  habitsDone: number;
  habitsTotal: number;
  pct: number;
  dotClass: string;
  label: string;
}

export const getDayDensity = (store: StoreState, dateStr: string): DayDensityInfo => {
  const dayTasks = store.daily.filter((d) => d.date === dateStr);
  const tasksTotal = dayTasks.length;
  const tasksDone = dayTasks.filter((d) => d.done).length;
  const habitsTotal = store.habits.length;
  const habitsDone = store.habits.filter((h) => isCompletionLike(h, h.log?.[dateStr])).length;

  const hasTaskData = tasksTotal > 0;
  const hasHabitLog = store.habits.some((h) => h.log?.[dateStr] !== undefined && h.log?.[dateStr] !== '');

  if (!hasTaskData && !hasHabitLog) {
    return {
      level: 0,
      tasksDone: 0,
      tasksTotal: 0,
      habitsDone: 0,
      habitsTotal,
      pct: 0,
      dotClass: 'bg-zinc-200 dark:bg-zinc-700',
      label: 'Chưa có dữ liệu',
    };
  }

  let score = 0;
  let weight = 0;
  if (hasTaskData) {
    score += tasksDone / tasksTotal;
    weight += 1;
  }
  if (habitsTotal > 0 && hasHabitLog) {
    score += habitsDone / habitsTotal;
    weight += 1;
  }
  const pct = weight > 0 ? Math.round((score / weight) * 100) : 0;
  const level: 0 | 1 | 2 | 3 = pct >= 80 ? 3 : pct >= 45 ? 2 : pct > 0 ? 1 : 0;
  const dotClass =
    level === 3
      ? 'bg-emerald-500'
      : level === 2
        ? 'bg-indigo-500'
        : level === 1
          ? 'bg-amber-400'
          : 'bg-zinc-300 dark:bg-zinc-600';
  const label = `Task: ${tasksDone}/${tasksTotal} · Thói quen: ${habitsDone}/${habitsTotal} (${pct}%)`;
  return { level, tasksDone, tasksTotal, habitsDone, habitsTotal, pct, dotClass, label };
};

export const totalPomoForYear = (
  monthlyExtras: MonthlyPlanningExtrasStore,
  year: number
): number => {
  const prefix = `${year}-`;
  return Object.entries(monthlyExtras).reduce(
    (sum, [k, v]) => (k.startsWith(prefix) ? sum + (v.pomoSessions || 0) : sum),
    0
  );
};

export interface MonthStageRef {
  monthKey: string;
  stageIdx: number;
}

export const WEEK_KEY_TO_MONTH_STAGE: Record<string, MonthStageRef> = (() => {
  const map: Record<string, MonthStageRef> = {};
  for (let y = 2026; y <= 2035; y++) {
    for (let m = 1; m <= 12; m++) {
      const mk = `${y}-${String(m).padStart(2, '0')}`;
      const nw = Math.max(4, wCount(m, y));
      for (let idx = 0; idx < nw; idx++) {
        const wk = isoWeekKey(wStart(m, idx + 1, y));
        if (!map[wk]) {
          map[wk] = { monthKey: mk, stageIdx: idx };
        }
      }
    }
  }
  return map;
})();

export const reconcileMonthWeeklyStages = (
  monthlyStore: MonthlyPlanningExtrasStore,
  weeklyNotes: WeeklyPlanningNotesStore
): {
  monthly: MonthlyPlanningExtrasStore;
  weekly: WeeklyPlanningNotesStore;
  monthlyChanged: boolean;
  weeklyChanged: boolean;
} => {
  let monthlyChanged = false;
  let weeklyChanged = false;
  const nextMonthly: MonthlyPlanningExtrasStore = { ...monthlyStore };
  const nextWeekly: WeeklyPlanningNotesStore = { ...weeklyNotes };

  for (const [wk, ref] of Object.entries(WEEK_KEY_TO_MONTH_STAGE)) {
    const mExtra = nextMonthly[ref.monthKey];
    const wNote = nextWeekly[wk];
    const stageText = mExtra?.weekStages?.[ref.stageIdx]?.text ?? '';
    const biggestGoal = wNote?.biggestGoal ?? '';

    if (stageText && !biggestGoal) {
      nextWeekly[wk] = {
        ...(wNote ?? emptyWeeklyPlanningNote()),
        biggestGoal: stageText,
      };
      weeklyChanged = true;
    } else if (biggestGoal && !stageText) {
      const base = mExtra ?? emptyMonthlyExtra();
      const nextStages = [...base.weekStages];
      while (nextStages.length <= ref.stageIdx) nextStages.push({ text: '' });
      nextStages[ref.stageIdx] = { ...nextStages[ref.stageIdx], text: biggestGoal };
      nextMonthly[ref.monthKey] = { ...base, weekStages: nextStages };
      monthlyChanged = true;
    }
  }

  return {
    monthly: monthlyChanged ? nextMonthly : monthlyStore,
    weekly: weeklyChanged ? nextWeekly : weeklyNotes,
    monthlyChanged,
    weeklyChanged,
  };
};

export const MONTHLY_CHIP_PREFIX_RE = /^Tháng\s+\d{1,2}(\s*\/\s*\d{4})?\s*[—–\-:]/i;

export const fixGoalTitleTypo = (title?: string | null): string =>
  (title || '').replace(/\bELTS\b/g, 'IELTS');

export const stripMonthChipPrefix = (str?: string | null): string =>
  (str || '').replace(/^tháng\s+\d{1,2}(?:\s*\/\s*\d{4})?\s*[—–\-:]\s*/i, '').trim();

/**
 * Normalize a goal/step/chip title for reliable orphan matching:
 * strips empty (), deadline tags like (hạn DD/MM), collapses whitespace, lowercases.
 */
export const normalizeTitle = (str?: string | null): string => {
  if (!str) return '';
  return String(str)
    .replace(/\(\s*(?:hạn|due|ngày)?\s*\d{1,2}\s*[/\-]\s*\d{1,2}(?:\s*[/\-]\s*\d{2,4})?\s*\)/gi, ' ')
    .replace(/\[\s*(?:hạn|due|ngày)?\s*\d{1,2}\s*[/\-]\s*\d{1,2}(?:\s*[/\-]\s*\d{2,4})?\s*\]/gi, ' ')
    .replace(/\(\s*\)/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
};

export const formatAssignedWeekKey = (year: number, month: number, weekNum: number): string =>
  `${year}-M${String(month).padStart(2, '0')}-W${weekNum}`;

export const parseAssignedWeekKey = (
  key: string
): { year: number; month: number; weekNum: number } | null => {
  const m = key.match(/^(\d{4})-M(\d{2})-W(\d+)$/);
  if (!m) return null;
  return {
    year: parseInt(m[1], 10),
    month: parseInt(m[2], 10),
    weekNum: parseInt(m[3], 10),
  };
};

export interface OrphanCandidate {
  id?: string;
  t?: string;
  text?: string;
  title?: string;
  sourceActionId?: string;
  createdFromActionPlan?: boolean;
  linkedGoalId?: string;
  fromYearGoalId?: string;
  syncId?: string;
  year?: number;
  linkedMonthGoalId?: string;
}

const getStepTitleVariants = (rawText?: string | null): string[] => {
  const out = new Set<string>();
  const rawNorm = normalizeTitle(rawText);
  if (rawNorm) out.add(rawNorm);
  const parsedShort = parseStepContent(rawText).shortTitle;
  const shortNorm = normalizeTitle(parsedShort);
  if (shortNorm) out.add(shortNorm);
  const noPrefixRaw = normalizeTitle(stripMonthChipPrefix(rawText));
  if (noPrefixRaw) out.add(noPrefixRaw);
  const noPrefixShort = normalizeTitle(stripMonthChipPrefix(parsedShort));
  if (noPrefixShort) out.add(noPrefixShort);
  return Array.from(out);
};

const collectMilestonesForYear = (
  yearlyExtras: YearlyGoalsExtrasStore,
  year?: number
): Array<{ goalId: string; id: string; titleVariants: Set<string> }> => {
  const list: Array<{ goalId: string; id: string; titleVariants: Set<string> }> = [];
  const entries =
    year !== undefined
      ? yearlyExtras[String(year)]
        ? [[String(year), yearlyExtras[String(year)]] as const]
        : []
      : Object.entries(yearlyExtras);

  for (const [, yExtra] of entries) {
    if (!yExtra?.byGoalId) continue;
    for (const [goalId, meta] of Object.entries(yExtra.byGoalId)) {
      for (const ms of meta?.milestones || []) {
        list.push({
          goalId,
          id: ms.id,
          titleVariants: new Set(getStepTitleVariants(ms.text)),
        });
      }
    }
  }
  return list;
};

/**
 * Shared orphan check for Monthly Goals & Weekly Planner guiding chips.
 * Never flags user-created monthly goals without Action Plan provenance.
 */
export const isOrphanFromActionPlan = (
  record: OrphanCandidate,
  yearlyExtras: YearlyGoalsExtrasStore,
  options?: {
    year?: number;
    existingMonthGoalIds?: Set<string>;
    existingMonthGoalTitles?: Set<string>;
    isWeeklyChip?: boolean;
  }
): boolean => {
  const rawTitle = (record.t ?? record.text ?? record.title ?? '').trim();
  const sourceActionId = (record.sourceActionId || '').trim();
  const linkedGoalId = (record.linkedGoalId || '').trim();
  const fromYearGoalId = (record.fromYearGoalId || '').trim();
  const parsedSync = parseMilestoneSyncId(record.syncId);
  const hasActionPlanFlag = record.createdFromActionPlan === true;
  const hasMonthlyChipPrefix = Boolean(
    options?.isWeeklyChip && MONTHLY_CHIP_PREFIX_RE.test(rawTitle)
  );

  // User-created record with no Action Plan origin -> keep untouched
  if (
    !sourceActionId &&
    !hasActionPlanFlag &&
    !linkedGoalId &&
    !fromYearGoalId &&
    !parsedSync &&
    !hasMonthlyChipPrefix
  ) {
    return false;
  }

  const yr = record.year ?? options?.year;
  const milestones = collectMilestonesForYear(yearlyExtras, yr);
  const candidateTitles = getStepTitleVariants(rawTitle);

  const matchesStep = (ms: { goalId: string; id: string; titleVariants: Set<string> }): boolean => {
    if (sourceActionId && ms.id === sourceActionId) return true;
    if (parsedSync && ms.id === parsedSync.subGoalId) return true;
    for (const ct of candidateTitles) {
      if (ct && ms.titleVariants.has(ct)) return true;
    }
    return false;
  };

  // Strict check when linked to a specific yearly goal (including 0-step ACTION PLAN goals)
  if (linkedGoalId) {
    const goalSteps = milestones.filter((ms) => ms.goalId === linkedGoalId);
    if (goalSteps.length === 0) return true;
    return !goalSteps.some(matchesStep);
  }

  if (fromYearGoalId) {
    const goalSteps = milestones.filter((ms) => ms.goalId === fromYearGoalId);
    if (goalSteps.length === 0) return true;
    return !goalSteps.some(matchesStep);
  }

  // Provenance from sourceActionId / syncId / createdFromActionPlan
  if (sourceActionId || parsedSync || hasActionPlanFlag) {
    return !milestones.some(matchesStep);
  }

  // Weekly guiding chip matching "Tháng M/YYYY — ..." without explicit action id
  if (hasMonthlyChipPrefix) {
    if (record.linkedMonthGoalId && options?.existingMonthGoalIds?.has(record.linkedMonthGoalId)) {
      return false;
    }
    if (options?.existingMonthGoalTitles) {
      for (const ct of candidateTitles) {
        if (ct && options.existingMonthGoalTitles.has(ct)) return false;
      }
    }
    return !milestones.some(matchesStep);
  }

  return false;
};

const MATRIX_QUADRANTS: MatrixQuadrant[] = ['A', 'B', 'C', 'D'];

export interface CleanupOrphansResult {
  nextMonths: StoreState['months'];
  nextMonthlyExtras: MonthlyPlanningExtrasStore;
  nextWeeklyNotes: WeeklyPlanningNotesStore;
  monthsChanged: boolean;
  monthlyExtrasChanged: boolean;
  weeklyNotesChanged: boolean;
  removedCount: number;
}

/**
 * Removes orphaned ACTION PLAN entries across Monthly Goals and Weekly Planner guiding chips.
 * Strictly preserves user-created tasks in 7-day columns (assignedDates.length > 0) and
 * user-created monthly goals without linkedGoalId / sourceActionId / createdFromActionPlan.
 */
export const cleanupOrphansAcrossStores = (params: {
  months: StoreState['months'];
  monthlyExtras: MonthlyPlanningExtrasStore;
  yearlyExtras: YearlyGoalsExtrasStore;
  weeklyNotes: WeeklyPlanningNotesStore;
  targetYear?: number;
  deletedStepIds?: Set<string>;
  deletedStepTitles?: Set<string>;
  deletedYearGoalId?: string;
}): CleanupOrphansResult => {
  const {
    months,
    monthlyExtras,
    yearlyExtras,
    weeklyNotes,
    targetYear,
    deletedStepIds,
    deletedStepTitles,
    deletedYearGoalId,
  } = params;

  const hasDeletedIds = Boolean(deletedStepIds && deletedStepIds.size > 0);
  const hasDeletedTitles = Boolean(deletedStepTitles && deletedStepTitles.size > 0);

  const matchesExplicitDeletion = (rec: {
    sourceActionId?: string;
    syncId?: string;
    linkedGoalId?: string;
    fromYearGoalId?: string;
    createdFromActionPlan?: boolean;
    t?: string;
    text?: string;
  }): boolean => {
    if (deletedYearGoalId && (rec.linkedGoalId === deletedYearGoalId || rec.fromYearGoalId === deletedYearGoalId)) {
      return true;
    }
    if (hasDeletedIds) {
      if (rec.sourceActionId && deletedStepIds!.has(rec.sourceActionId)) return true;
      const p = parseMilestoneSyncId(rec.syncId);
      if (p && deletedStepIds!.has(p.subGoalId)) return true;
    }
    if (hasDeletedTitles) {
      const variants = getStepTitleVariants(rec.t ?? rec.text ?? '');
      for (const v of variants) {
        if (deletedStepTitles!.has(v)) return true;
      }
    }
    return false;
  };

  let removedCount = 0;
  const removedMonthGoalIds = new Set<string>();

  // 1. Clean Store.months
  const nextMonths = months.filter((m) => {
    const mYear = typeof m.year === 'number' ? m.year : 2027;
    if (targetYear !== undefined && mYear !== targetYear) return true;
    const isOrphan = isOrphanFromActionPlan(
      {
        id: m.id,
        t: m.t,
        sourceActionId: m.sourceActionId,
        createdFromActionPlan: m.createdFromActionPlan,
        linkedGoalId: m.linkedGoalId,
        year: mYear,
      },
      yearlyExtras,
      { year: mYear }
    );
    const explicitHit =
      Boolean(m.sourceActionId || m.createdFromActionPlan || m.linkedGoalId) &&
      matchesExplicitDeletion({
        sourceActionId: m.sourceActionId,
        linkedGoalId: m.linkedGoalId,
        createdFromActionPlan: m.createdFromActionPlan,
        t: m.t,
      });
    if (isOrphan || explicitHit) {
      removedMonthGoalIds.add(m.id);
      removedCount++;
      return false;
    }
    return true;
  });
  const monthsChanged = nextMonths.length !== months.length;

  // Build alive MonthGoal IDs & titles for weekly chip matching
  const aliveMonthGoalIds = new Set<string>();
  const aliveMonthGoalTitles = new Set<string>();
  nextMonths.forEach((m) => {
    aliveMonthGoalIds.add(m.id);
    getStepTitleVariants(m.t).forEach((v) => aliveMonthGoalTitles.add(v));
  });

  // 2. Clean monthlyExtras focusGoals
  let monthlyExtrasChanged = false;
  const nextMonthlyExtras: MonthlyPlanningExtrasStore = { ...monthlyExtras };
  for (const [mk, mExtra] of Object.entries(monthlyExtras)) {
    const mkYear = parseInt(mk.slice(0, 4), 10);
    if (targetYear !== undefined && mkYear !== targetYear) continue;
    const filtered = mExtra.focusGoals.filter((fg) => {
      const isOrphan = isOrphanFromActionPlan(
        {
          id: fg.id,
          text: fg.text,
          sourceActionId: fg.sourceActionId,
          createdFromActionPlan: fg.createdFromActionPlan,
          linkedGoalId: fg.linkedGoalId,
          fromYearGoalId: fg.fromYearGoalId,
          syncId: fg.syncId,
          year: mkYear,
        },
        yearlyExtras,
        { year: mkYear }
      );
      const explicitHit =
        Boolean(fg.sourceActionId || fg.createdFromActionPlan || fg.linkedGoalId || fg.fromYearGoalId || fg.syncId) &&
        matchesExplicitDeletion({
          sourceActionId: fg.sourceActionId,
          syncId: fg.syncId,
          linkedGoalId: fg.linkedGoalId,
          fromYearGoalId: fg.fromYearGoalId,
          createdFromActionPlan: fg.createdFromActionPlan,
          text: fg.text,
        });
      if (isOrphan || explicitHit) {
        removedCount++;
        return false;
      }
      aliveMonthGoalIds.add(fg.id);
      getStepTitleVariants(fg.text).forEach((v) => aliveMonthGoalTitles.add(v));
      return true;
    });
    if (filtered.length !== mExtra.focusGoals.length) {
      nextMonthlyExtras[mk] = { ...mExtra, focusGoals: filtered };
      monthlyExtrasChanged = true;
    }
  }

  // 3. Clean weeklyPlanningNotes guiding chips (NEVER touch tasks placed on T2–CN day columns)
  let weeklyNotesChanged = false;
  const nextWeeklyNotes: WeeklyPlanningNotesStore = { ...weeklyNotes };

  const shouldKeepWeeklyItem = (
    item: WeeklyPlanningNotesStore[string]['inbox'][number],
    wkYear?: number
  ): boolean => {
    // Strictly preserve any user-scheduled task placed in the 7-day columns
    if (getAssignedDates(item).length > 0) return true;

    const isChipLike =
      Boolean(item.sourceActionId) ||
      item.createdFromActionPlan === true ||
      Boolean(item.linkedGoalId) ||
      MONTHLY_CHIP_PREFIX_RE.test((item.text || '').trim());

    const pointsToRemovedMonthGoal =
      Boolean(item.linkedMonthGoalId) && removedMonthGoalIds.has(item.linkedMonthGoalId!);

    if (!isChipLike && !pointsToRemovedMonthGoal) {
      return true;
    }

    if (
      (isChipLike &&
        matchesExplicitDeletion({
          sourceActionId: item.sourceActionId,
          linkedGoalId: item.linkedGoalId,
          createdFromActionPlan: item.createdFromActionPlan,
          text: item.text,
        })) ||
      (pointsToRemovedMonthGoal && MONTHLY_CHIP_PREFIX_RE.test((item.text || '').trim()))
    ) {
      removedCount++;
      return false;
    }

    const isOrphan = isOrphanFromActionPlan(
      {
        id: item.id,
        text: item.text,
        sourceActionId: item.sourceActionId,
        createdFromActionPlan: item.createdFromActionPlan,
        linkedGoalId: item.linkedGoalId,
        linkedMonthGoalId: item.linkedMonthGoalId,
        year: wkYear,
      },
      yearlyExtras,
      {
        year: wkYear,
        existingMonthGoalIds: aliveMonthGoalIds,
        existingMonthGoalTitles: aliveMonthGoalTitles,
        isWeeklyChip: true,
      }
    );
    if (isOrphan) {
      removedCount++;
      return false;
    }
    return true;
  };

  for (const [wk, note] of Object.entries(weeklyNotes)) {
    const wkYearMatch = wk.match(/^(\d{4})-/);
    const wkYear = wkYearMatch ? parseInt(wkYearMatch[1], 10) : undefined;
    if (targetYear !== undefined && wkYear !== undefined && wkYear !== targetYear) continue;

    let changedHere = false;
    const nextInbox = note.inbox.filter((item) => shouldKeepWeeklyItem(item, wkYear));
    if (nextInbox.length !== note.inbox.length) changedHere = true;

    const nextMatrix = { ...note.matrix };
    for (const q of MATRIX_QUADRANTS) {
      const nextBucket = note.matrix[q].filter((item) => shouldKeepWeeklyItem(item, wkYear));
      if (nextBucket.length !== note.matrix[q].length) {
        nextMatrix[q] = nextBucket;
        changedHere = true;
      }
    }

    if (changedHere) {
      nextWeeklyNotes[wk] = {
        ...note,
        inbox: nextInbox,
        matrix: nextMatrix,
      };
      weeklyNotesChanged = true;
    }
  }

  return {
    nextMonths: monthsChanged ? nextMonths : months,
    nextMonthlyExtras: monthlyExtrasChanged ? nextMonthlyExtras : monthlyExtras,
    nextWeeklyNotes: weeklyNotesChanged ? nextWeeklyNotes : weeklyNotes,
    monthsChanged,
    monthlyExtrasChanged,
    weeklyNotesChanged,
    removedCount,
  };
};

export const CLEANUP_ORPHAN_MONTHLY_V2_KEY = 'cleanupOrphanMonthlyV2';

/**
 * One-time V2 cleanup removing the legacy seeded "Tiết kiệm 5 triệu" record
 * attached to a "Quỹ dự phòng..." yearly goal that currently has 0 ACTION PLAN steps,
 * along with any matching unassigned focus item or Weekly Planner guiding chip.
 */
export const runCleanupOrphanMonthlyV2 = (params: {
  years: StoreState['years'];
  months: StoreState['months'];
  monthlyExtras: MonthlyPlanningExtrasStore;
  yearlyExtras: YearlyGoalsExtrasStore;
  weeklyNotes: WeeklyPlanningNotesStore;
}): CleanupOrphansResult => {
  const { years, months, monthlyExtras, yearlyExtras, weeklyNotes } = params;
  const yearGoalById = new Map(years.map((y) => [y.id, y]));

  const isLegacyZeroStepSeed = (
    rawTitle: string,
    goalId?: string,
    year?: number
  ): boolean => {
    const norm = normalizeTitle(rawTitle);
    const normStrip = normalizeTitle(stripMonthChipPrefix(rawTitle));
    if (norm !== 'tiết kiệm 5 triệu' && normStrip !== 'tiết kiệm 5 triệu') {
      return false;
    }
    const milestones = collectMilestonesForYear(yearlyExtras, year);
    if (!goalId) return false;
    const yg = yearGoalById.get(goalId);
    const isEmergencyFundGoal = yg
      ? normalizeTitle(yg.t).includes('quỹ dự phòng') || yg.area === 'money'
      : false;
    if (!isEmergencyFundGoal) return false;
    const stepCount = milestones.filter((ms) => ms.goalId === goalId).length;
    return stepCount === 0;
  };

  let removedCount = 0;
  const removedMonthIds = new Set<string>();

  const nextMonths = months.filter((m) => {
    const mYear = typeof m.year === 'number' ? m.year : 2027;
    const gId = m.linkedGoalId || m.yid;
    if (isLegacyZeroStepSeed(m.t, gId, mYear)) {
      removedMonthIds.add(m.id);
      removedCount++;
      return false;
    }
    return true;
  });
  const monthsChanged = nextMonths.length !== months.length;

  let monthlyExtrasChanged = false;
  const nextMonthlyExtras: MonthlyPlanningExtrasStore = { ...monthlyExtras };
  for (const [mk, mExtra] of Object.entries(monthlyExtras)) {
    const mkYear = parseInt(mk.slice(0, 4), 10);
    const filtered = mExtra.focusGoals.filter((fg) => {
      const gId = fg.linkedGoalId || fg.fromYearGoalId;
      if (isLegacyZeroStepSeed(fg.text, gId, mkYear)) {
        removedCount++;
        return false;
      }
      return true;
    });
    if (filtered.length !== mExtra.focusGoals.length) {
      nextMonthlyExtras[mk] = { ...mExtra, focusGoals: filtered };
      monthlyExtrasChanged = true;
    }
  }

  let weeklyNotesChanged = false;
  const nextWeeklyNotes: WeeklyPlanningNotesStore = { ...weeklyNotes };
  for (const [wk, note] of Object.entries(weeklyNotes)) {
    const keepItem = (item: WeeklyPlanningNotesStore[string]['inbox'][number]): boolean => {
      if (getAssignedDates(item).length > 0) return true;
      if (item.linkedMonthGoalId && removedMonthIds.has(item.linkedMonthGoalId)) {
        const norm = normalizeTitle(item.text);
        const normStrip = normalizeTitle(stripMonthChipPrefix(item.text));
        if (norm === 'tiết kiệm 5 triệu' || normStrip === 'tiết kiệm 5 triệu') {
          removedCount++;
          return false;
        }
      }
      return true;
    };

    let changedHere = false;
    const nextInbox = note.inbox.filter(keepItem);
    if (nextInbox.length !== note.inbox.length) changedHere = true;
    const nextMatrix = { ...note.matrix };
    for (const q of MATRIX_QUADRANTS) {
      const nextBucket = note.matrix[q].filter(keepItem);
      if (nextBucket.length !== note.matrix[q].length) {
        nextMatrix[q] = nextBucket;
        changedHere = true;
      }
    }
    if (changedHere) {
      nextWeeklyNotes[wk] = { ...note, inbox: nextInbox, matrix: nextMatrix };
      weeklyNotesChanged = true;
    }
  }

  return {
    nextMonths: monthsChanged ? nextMonths : months,
    nextMonthlyExtras: monthlyExtrasChanged ? nextMonthlyExtras : monthlyExtras,
    nextWeeklyNotes: weeklyNotesChanged ? nextWeeklyNotes : weeklyNotes,
    monthsChanged,
    monthlyExtrasChanged,
    weeklyNotesChanged,
    removedCount,
  };
};

export const AUTO_MONTH_FROM_DUE_DATE_V1_KEY = 'autoMonthFromDueDateV1';

const mergeSubtasks = (
  base: MonthGoalSubtask[] | undefined,
  incoming: MonthGoalSubtask[] | undefined
): MonthGoalSubtask[] | undefined => {
  const list = [...(base || [])];
  const seenIds = new Set(list.map((s) => s.id));
  const seenTitles = new Set(list.map((s) => normalizeTitle(s.t)));
  for (const st of incoming || []) {
    const norm = normalizeTitle(st.t);
    if (!norm) continue;
    if (seenIds.has(st.id) || seenTitles.has(norm)) {
      const idx = list.findIndex((x) => x.id === st.id || normalizeTitle(x.t) === norm);
      if (idx >= 0 && st.done && !list[idx].done) {
        list[idx] = { ...list[idx], done: true };
      }
      continue;
    }
    list.push({ ...st });
    seenIds.add(st.id);
    seenTitles.add(norm);
  }
  return list.length > 0 ? list : undefined;
};

const mergeWeekKeys = (
  base: string[] | undefined,
  incoming: string[] | undefined
): string[] | undefined => {
  const set = new Set<string>();
  for (const w of base || []) {
    if (/^\d{4}-M\d{2}-W\d+$/.test(w)) set.add(w);
  }
  for (const w of incoming || []) {
    if (/^\d{4}-M\d{2}-W\d+$/.test(w)) set.add(w);
  }
  const arr = Array.from(set).sort();
  return arr.length > 0 ? arr : undefined;
};

const mergeMoments = (
  base: GoalMoment[] | undefined,
  incoming: GoalMoment[] | undefined
): GoalMoment[] | undefined => {
  const list = [...(base || [])];
  const seenIds = new Set(list.map((m) => m.id));
  for (const m of incoming || []) {
    if (!seenIds.has(m.id)) {
      list.push(m);
      seenIds.add(m.id);
    }
  }
  return list.length > 0 ? list : undefined;
};

/**
 * One-time migration to Single Source of Truth (autoMonthFromDueDateV1):
 * - Merges subtasks, assignedWeeks, moments, done status, and missing dueDate
 *   from legacy copied MonthGoals / MonthlyFocusItems back onto their source YearMilestone.
 * - Deletes duplicate copies so no ACTION PLAN step appears twice in the same month.
 * - Preserves manual user-created MonthGoals (no sourceActionId / createdFromActionPlan / linkedGoalId).
 * - Backfills assignedWeeks from any legacy unassigned guiding chips in weeklyPlanningNotes.
 */
export const migrateToAutoMonthFromDueDateV1 = (params: {
  months: StoreState['months'];
  monthlyExtras: MonthlyPlanningExtrasStore;
  yearlyExtras: YearlyGoalsExtrasStore;
  weeklyNotes: WeeklyPlanningNotesStore;
}): {
  nextMonths: StoreState['months'];
  nextMonthlyExtras: MonthlyPlanningExtrasStore;
  nextYearlyExtras: YearlyGoalsExtrasStore;
  monthsChanged: boolean;
  monthlyExtrasChanged: boolean;
  yearlyExtrasChanged: boolean;
} => {
  const { months, monthlyExtras, yearlyExtras, weeklyNotes } = params;

  // Deep clone yearlyExtras safely so mutations don't alias refs
  const nextYearly: YearlyGoalsExtrasStore = {};
  for (const [yk, yExtra] of Object.entries(yearlyExtras)) {
    const nextByGoal: Record<string, YearGoalMeta> = {};
    for (const [gid, meta] of Object.entries(yExtra.byGoalId || {})) {
      nextByGoal[gid] = {
        ...meta,
        milestones: (meta.milestones || []).map((ms) => ({ ...ms })),
      };
    }
    nextYearly[yk] = { ...yExtra, byGoalId: nextByGoal };
  }

  let yearlyChanged = false;

  const findMatchingStep = (
    year: number,
    rawTitle: string,
    opts: { sourceActionId?: string; syncId?: string; linkedGoalId?: string; fromYearGoalId?: string }
  ): { yearKey: string; goalId: string; msIdx: number } | null => {
    const yKey = String(year);
    const yExtra = nextYearly[yKey];
    if (!yExtra?.byGoalId) return null;

    const candidateTitles = getStepTitleVariants(rawTitle);
    const parsedSync = parseMilestoneSyncId(opts.syncId);
    const preferredGoalId = opts.linkedGoalId || opts.fromYearGoalId || '';

    const searchGoals = preferredGoalId && yExtra.byGoalId[preferredGoalId]
      ? [preferredGoalId]
      : Object.keys(yExtra.byGoalId);

    for (const gid of searchGoals) {
      const msList = yExtra.byGoalId[gid]?.milestones || [];
      for (let i = 0; i < msList.length; i++) {
        const ms = msList[i];
        if (opts.sourceActionId && ms.id === opts.sourceActionId) {
          return { yearKey: yKey, goalId: gid, msIdx: i };
        }
        if (parsedSync && ms.id === parsedSync.subGoalId) {
          return { yearKey: yKey, goalId: gid, msIdx: i };
        }
        const msVariants = new Set(getStepTitleVariants(ms.text));
        if (candidateTitles.some((ct) => ct && msVariants.has(ct))) {
          return { yearKey: yKey, goalId: gid, msIdx: i };
        }
      }
    }
    return null;
  };

  // 1. Fold legacy copied MonthGoals back onto source YearMilestone and drop duplicates
  const nextMonths = months.filter((m) => {
    const mYear = typeof m.year === 'number' ? m.year : 2027;
    const isCopiedFromActionPlan =
      Boolean(m.sourceActionId) ||
      m.createdFromActionPlan === true ||
      Boolean(m.linkedGoalId);

    const hit = findMatchingStep(mYear, m.t, {
      sourceActionId: m.sourceActionId,
      linkedGoalId: m.linkedGoalId,
    });

    if (hit && (isCopiedFromActionPlan || m.yid === hit.goalId)) {
      const targetMs = nextYearly[hit.yearKey].byGoalId[hit.goalId].milestones[hit.msIdx];
      const mergedSub = mergeSubtasks(targetMs.subtasks, m.subtasks);
      const mergedWeeks = mergeWeekKeys(targetMs.assignedWeeks, m.assignedWeeks);
      const mergedMoments = mergeMoments(targetMs.moments, m.moments);
      const nextDone = Boolean(targetMs.done || m.done);
      const nextDue = targetMs.dueDate || (m.due && m.due.trim() ? m.due.trim() : undefined);
      const nextCover = targetMs.coverImage || m.coverImage;
      nextYearly[hit.yearKey].byGoalId[hit.goalId].milestones[hit.msIdx] = {
        ...targetMs,
        done: nextDone,
        ...(nextDue ? { dueDate: nextDue } : {}),
        ...(mergedSub ? { subtasks: mergedSub } : {}),
        ...(mergedWeeks ? { assignedWeeks: mergedWeeks } : {}),
        ...(mergedMoments ? { moments: mergedMoments } : {}),
        ...(nextCover ? { coverImage: nextCover } : {}),
      };
      yearlyChanged = true;
      return false; // remove duplicate copy
    }

    return true;
  });
  const monthsChanged = nextMonths.length !== months.length;

  // 2. Fold legacy MonthlyFocusItems that match a YearMilestone back onto source YearMilestone
  let monthlyExtrasChanged = false;
  const nextMonthlyExtras: MonthlyPlanningExtrasStore = { ...monthlyExtras };
  for (const [mk, mExtra] of Object.entries(monthlyExtras)) {
    const mkYear = parseInt(mk.slice(0, 4), 10);
    const filtered = mExtra.focusGoals.filter((fg) => {
      const hit = findMatchingStep(mkYear, fg.text, {
        sourceActionId: fg.sourceActionId,
        syncId: fg.syncId,
        linkedGoalId: fg.linkedGoalId,
        fromYearGoalId: fg.fromYearGoalId,
      });
      if (hit) {
        const targetMs = nextYearly[hit.yearKey].byGoalId[hit.goalId].milestones[hit.msIdx];
        const mergedWeeks = mergeWeekKeys(targetMs.assignedWeeks, fg.assignedWeeks);
        const mergedMoments = mergeMoments(targetMs.moments, fg.moments);
        nextYearly[hit.yearKey].byGoalId[hit.goalId].milestones[hit.msIdx] = {
          ...targetMs,
          done: Boolean(targetMs.done || fg.done),
          ...(mergedWeeks ? { assignedWeeks: mergedWeeks } : {}),
          ...(mergedMoments ? { moments: mergedMoments } : {}),
        };
        yearlyChanged = true;
        return false; // remove duplicate copy
      }
      return true;
    });
    if (filtered.length !== mExtra.focusGoals.length) {
      nextMonthlyExtras[mk] = { ...mExtra, focusGoals: filtered };
      monthlyExtrasChanged = true;
    }
  }

  // 3. Backfill assignedWeeks from legacy unassigned guiding chips in weeklyPlanningNotes
  //    so users never lose active chips they had previously placed in a week.
  const weekKeyToAssigned = new Map<string, string>();
  for (let y = 2025; y <= 2030; y++) {
    for (let mo = 1; mo <= 12; mo++) {
      const nw = Math.max(5, wCount(mo, y));
      for (let wn = 1; wn <= nw; wn++) {
        const wk = isoWeekKey(wStart(mo, wn, y));
        if (!weekKeyToAssigned.has(wk)) {
          weekKeyToAssigned.set(wk, formatAssignedWeekKey(y, mo, wn));
        }
      }
    }
  }

  const nextMonthsWithWeeks = nextMonths.map((m) => ({ ...m }));
  let monthsWeeksChanged = false;

  for (const [wk, note] of Object.entries(weeklyNotes)) {
    const assignedKey = weekKeyToAssigned.get(wk);
    if (!assignedKey) continue;
    const parsedKey = parseAssignedWeekKey(assignedKey);
    if (!parsedKey) continue;

    const allItems = [
      ...note.inbox,
      ...note.matrix.A,
      ...note.matrix.B,
      ...note.matrix.C,
      ...note.matrix.D,
    ];
    for (const item of allItems) {
      if (getAssignedDates(item).length > 0) continue;
      const isChip =
        Boolean(item.sourceActionId) ||
        item.createdFromActionPlan === true ||
        Boolean(item.linkedGoalId) ||
        MONTHLY_CHIP_PREFIX_RE.test((item.text || '').trim());
      if (!isChip) continue;

      const hit = findMatchingStep(parsedKey.year, item.text, {
        sourceActionId: item.sourceActionId,
        linkedGoalId: item.linkedGoalId,
      });
      if (hit) {
        const targetMs = nextYearly[hit.yearKey].byGoalId[hit.goalId].milestones[hit.msIdx];
        const dueParsed = extractMonthFromDueDate(targetMs.dueDate, parsedKey.month, parsedKey.year);
        if (dueParsed.hasDueDate && dueParsed.year === parsedKey.year && dueParsed.month === parsedKey.month) {
          const merged = mergeWeekKeys(targetMs.assignedWeeks, [assignedKey]);
          if (merged && merged.length !== (targetMs.assignedWeeks?.length || 0)) {
            nextYearly[hit.yearKey].byGoalId[hit.goalId].milestones[hit.msIdx] = {
              ...targetMs,
              assignedWeeks: merged,
            };
            yearlyChanged = true;
          }
        }
        continue;
      }

      // Check manual MonthGoal match
      const chipNorms = new Set(getStepTitleVariants(item.text));
      const mgIdx = nextMonthsWithWeeks.findIndex((m) => {
        const mYear = typeof m.year === 'number' ? m.year : 2027;
        if (mYear !== parsedKey.year || m.m !== parsedKey.month) return false;
        if (item.linkedMonthGoalId && m.id === item.linkedMonthGoalId) return true;
        return getStepTitleVariants(m.t).some((v) => chipNorms.has(v));
      });
      if (mgIdx >= 0) {
        const mg = nextMonthsWithWeeks[mgIdx];
        const merged = mergeWeekKeys(mg.assignedWeeks, [assignedKey]);
        if (merged && merged.length !== (mg.assignedWeeks?.length || 0)) {
          nextMonthsWithWeeks[mgIdx] = { ...mg, assignedWeeks: merged };
          monthsWeeksChanged = true;
        }
      }
    }
  }

  return {
    nextMonths: monthsChanged || monthsWeeksChanged ? nextMonthsWithWeeks : months,
    nextMonthlyExtras: monthlyExtrasChanged ? nextMonthlyExtras : monthlyExtras,
    nextYearlyExtras: yearlyChanged ? nextYearly : yearlyExtras,
    monthsChanged: monthsChanged || monthsWeeksChanged,
    monthlyExtrasChanged,
    yearlyExtrasChanged: yearlyChanged,
  };
};

export const MONTHLY_WEEK_COLUMNS_V1_KEY = 'monthlyWeekColumnsV1';

const pickDefaultWeekForMonth = (
  assignedWeeks: string[] | undefined,
  year: number,
  month: number
): number => {
  const maxW = Math.max(1, wCount(month, year));
  if (Array.isArray(assignedWeeks) && assignedWeeks.length > 0) {
    const matched = assignedWeeks
      .map((k) => parseAssignedWeekKey(k))
      .filter((p): p is NonNullable<typeof p> => Boolean(p && p.year === year && p.month === month))
      .map((p) => Math.max(1, Math.min(maxW, p.weekNum)))
      .sort((a, b) => a - b);
    if (matched.length > 0) return matched[0];
  }
  return 1;
};

export const applyMonthlyWeekColumnsV1 = (params: {
  months: MonthGoal[];
  yearlyExtras: YearlyGoalsExtrasStore;
  weeklyNotes: WeeklyPlanningNotesStore;
  daily: DailyTask[];
  defaultYear: number;
  years: YearGoal[];
  fallbackAreaId: string;
}): {
  nextMonths: MonthGoal[];
  nextYearlyExtras: YearlyGoalsExtrasStore;
  nextWeeklyNotes: WeeklyPlanningNotesStore;
  monthsChanged: boolean;
  yearlyChanged: boolean;
  weeklyChanged: boolean;
} => {
  const { months, yearlyExtras, weeklyNotes, daily, defaultYear, years, fallbackAreaId } = params;
  const existingStepIds = new Set<string>();
  for (const d of daily) {
    if (d.linkedActionStepId) existingStepIds.add(d.linkedActionStepId);
  }
  for (const note of Object.values(weeklyNotes || {})) {
    const scan = (arr: WeeklyPlanTask[]) => {
      for (const it of arr || []) {
        if (it.linkedActionStepId) existingStepIds.add(it.linkedActionStepId);
      }
    };
    scan(note.inbox);
    scan(note.matrix?.A);
    scan(note.matrix?.B);
    scan(note.matrix?.C);
    scan(note.matrix?.D);
  }

  let monthsChanged = false;
  let yearlyChanged = false;
  let weeklyChanged = false;
  const nextWeeklyNotes: WeeklyPlanningNotesStore = { ...(weeklyNotes || {}) };

  const ensureWeeklyTaskForSubtask = (opts: {
    st: MonthGoalSubtask;
    weekIndex: number;
    month: number;
    year: number;
    areaId: string;
    linkedMonthGoalId?: string;
    linkedGoalId?: string;
  }) => {
    if (!opts.st.id || !opts.st.t.trim()) return;
    if (existingStepIds.has(opts.st.id)) return;
    const weekStartStr = wStart(opts.month, opts.weekIndex, opts.year);
    const wk = isoWeekKey(weekStartStr);
    const existingNote = nextWeeklyNotes[wk] ?? emptyWeeklyPlanningNote();
    const taskId = `wpt_${uid()}`;
    const newItem: WeeklyPlanTask = {
      id: taskId,
      text: opts.st.t.trim(),
      done: Boolean(opts.st.done),
      areaId: opts.areaId || fallbackAreaId,
      syncId: `wp_${wk}_${taskId}`,
      updatedAt: Date.now(),
      linkedActionStepId: opts.st.id,
      ...(opts.linkedMonthGoalId ? { linkedMonthGoalId: opts.linkedMonthGoalId } : {}),
      ...(opts.linkedGoalId ? { linkedGoalId: opts.linkedGoalId } : {}),
    };
    nextWeeklyNotes[wk] = {
      ...existingNote,
      inbox: [...existingNote.inbox, newItem],
    };
    existingStepIds.add(opts.st.id);
    weeklyChanged = true;
  };

  const nextMonths = months.map((m) => {
    if (!Array.isArray(m.subtasks) || m.subtasks.length === 0) return m;
    const yr = getItemYear(m) || defaultYear;
    const maxW = Math.max(1, wCount(m.m, yr));
    const fallbackW = pickDefaultWeekForMonth(m.assignedWeeks, yr, m.m);
    let mChanged = false;
    const nextAssigned = new Set<string>(m.assignedWeeks || []);
    const nextSubs = m.subtasks.map((st) => {
      const validW =
        typeof st.weekIndex === 'number' && Number.isFinite(st.weekIndex) && st.weekIndex >= 1
          ? Math.max(1, Math.min(maxW, Math.floor(st.weekIndex)))
          : fallbackW;
      if (st.weekIndex !== validW) mChanged = true;
      nextAssigned.add(formatAssignedWeekKey(yr, m.m, validW));
      ensureWeeklyTaskForSubtask({
        st,
        weekIndex: validW,
        month: m.m,
        year: yr,
        areaId: m.area || fallbackAreaId,
        linkedMonthGoalId: m.id,
        linkedGoalId: m.yid || m.linkedGoalId,
      });
      return st.weekIndex === validW ? st : { ...st, weekIndex: validW };
    });
    const sortedAssigned = Array.from(nextAssigned).sort();
    const assignedDiff =
      sortedAssigned.length !== (m.assignedWeeks?.length ?? 0) ||
      sortedAssigned.some((k, i) => k !== m.assignedWeeks?.[i]);
    if (mChanged || assignedDiff) {
      monthsChanged = true;
      return {
        ...m,
        subtasks: nextSubs,
        assignedWeeks: sortedAssigned.length > 0 ? sortedAssigned : undefined,
      };
    }
    return m;
  });

  const yearGoalAreaMap = new Map<string, string>();
  years.forEach((y) => yearGoalAreaMap.set(y.id, y.area));

  const nextYearlyExtras: YearlyGoalsExtrasStore = {};
  for (const [yearKey, yearExtra] of Object.entries(yearlyExtras || {})) {
    const yr = Number(yearKey) || defaultYear;
    const nextByGoalId: Record<string, YearGoalMeta> = {};
    let yrChanged = false;

    for (const [goalId, meta] of Object.entries(yearExtra.byGoalId || {})) {
      const areaId = yearGoalAreaMap.get(goalId) || fallbackAreaId;
      let metaChanged = false;
      const nextMilestones: YearMilestone[] = (meta.milestones || []).map((ms) => {
        if (!Array.isArray(ms.subtasks) || ms.subtasks.length === 0) return ms;
        const parsedDue = ms.dueDate
          ? extractMonthFromDueDate(ms.dueDate, 1, yr)
          : null;
        let msMonth = parsedDue?.hasDueDate ? parsedDue.month : 1;
        if (!parsedDue?.hasDueDate && Array.isArray(ms.assignedWeeks) && ms.assignedWeeks.length > 0) {
          const parsedFirst = parseAssignedWeekKey(ms.assignedWeeks[0]);
          if (parsedFirst) msMonth = parsedFirst.month;
        }
        const maxW = Math.max(1, wCount(msMonth, yr));
        const fallbackW = pickDefaultWeekForMonth(ms.assignedWeeks, yr, msMonth);
        const nextAssigned = new Set<string>(ms.assignedWeeks || []);
        let subsChanged = false;
        const nextSubs = ms.subtasks.map((st) => {
          const validW =
            typeof st.weekIndex === 'number' && Number.isFinite(st.weekIndex) && st.weekIndex >= 1
              ? Math.max(1, Math.min(maxW, Math.floor(st.weekIndex)))
              : fallbackW;
          if (st.weekIndex !== validW) subsChanged = true;
          nextAssigned.add(formatAssignedWeekKey(yr, msMonth, validW));
          ensureWeeklyTaskForSubtask({
            st,
            weekIndex: validW,
            month: msMonth,
            year: yr,
            areaId,
            linkedMonthGoalId: ms.id,
            linkedGoalId: goalId,
          });
          return st.weekIndex === validW ? st : { ...st, weekIndex: validW };
        });
        const sortedAssigned = Array.from(nextAssigned).sort();
        const assignedDiff =
          sortedAssigned.length !== (ms.assignedWeeks?.length ?? 0) ||
          sortedAssigned.some((k, i) => k !== ms.assignedWeeks?.[i]);
        if (subsChanged || assignedDiff) {
          metaChanged = true;
          return {
            ...ms,
            subtasks: nextSubs,
            assignedWeeks: sortedAssigned.length > 0 ? sortedAssigned : undefined,
          };
        }
        return ms;
      });
      if (metaChanged) {
        yrChanged = true;
        nextByGoalId[goalId] = { ...meta, milestones: nextMilestones };
      } else {
        nextByGoalId[goalId] = meta;
      }
    }

    if (yrChanged) {
      yearlyChanged = true;
      nextYearlyExtras[yearKey] = { ...yearExtra, byGoalId: nextByGoalId };
    } else {
      nextYearlyExtras[yearKey] = yearExtra;
    }
  }

  return {
    nextMonths,
    nextYearlyExtras,
    nextWeeklyNotes,
    monthsChanged,
    yearlyChanged,
    weeklyChanged,
  };
};




