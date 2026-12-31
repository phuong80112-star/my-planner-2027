import type { ActiveFocusTask, FocusTaskSourceType, WishlistItem } from '../types';
import { T0, uid } from './date';

export const REWARDS_STORAGE_KEY = 'customRewardsData';
export const WEEKLY_GOALS_STORAGE_KEY = 'plos2027_wgoals';
export const PREFS_STORAGE_KEY = 'plos2027_prefs';
export const WISHLIST_STORAGE_KEY = 'plos2027_wishlist';

export interface RewardItem {
  id: string;
  title: string;
  cost: number;
  icon?: string;
}

export interface RewardHistoryItem {
  id: string;
  rewardTitle: string;
  cost: number;
  redeemedAt: number;
}

export interface CustomRewardsData {
  points: number;
  totalEarned: number;
  rewards: RewardItem[];
  history: RewardHistoryItem[];
  awardedTasks: Record<string, number>;
  awardedHabits: Record<string, number>;
}

export interface WeeklyFocusGoal {
  id: string;
  text: string;
  done?: boolean;
  color?: string;
}

export interface WeeklyFocusStore {
  byWeek: Record<string, WeeklyFocusGoal[]>;
  taskLinks: Record<string, string>; // taskId -> goalId
}

export const RECURRING_TASKS_KEY = 'plos2027_recurring';
export const ROUTINES_TEMPLATES_KEY = 'plos2027_routines';
export const WEEKLY_REVIEWS_KEY = 'plos2027_wreviews';

export type RecurrenceType = 'daily' | 'weekdays' | 'weekends' | 'custom';

export interface RecurringTaskItem {
  id: string;
  title: string;
  area: string;
  start?: string;
  end?: string;
  mit?: boolean;
  recurrence: RecurrenceType;
  daysOfWeek: number[]; // 0=CN, 1=T2, ..., 6=T7
  enabled: boolean;
  spawnedDates: Record<string, boolean>; // date YYYY-MM-DD -> true
}

export interface RoutineItem {
  title: string;
  area: string;
  time?: string;
  mit?: boolean;
}

export interface RoutineTemplate {
  id: string;
  name: string;
  icon: string;
  description?: string;
  items: RoutineItem[];
}

export interface WeeklyReviewData {
  weekStart: string; // YYYY-MM-DD (T2)
  satisfactionRating: number; // 1-10
  energyRating: number; // 1-5
  wins: string;
  challenges: string;
  nextWeekPriorities: string;
  completedAt?: number;
}

export interface UserPrefs {
  soundEnabled: boolean;
  pinnedHabitIds: string[];
  onlyPinnedHabits: boolean;
  collapsedHabitTools: Record<string, boolean>;
  dailyCapacityHours?: number;
  activeFocusTask?: ActiveFocusTask | null;
}

export function loadRewardsData(): CustomRewardsData {
  try {
    const raw = localStorage.getItem(REWARDS_STORAGE_KEY);
    if (raw) {
      const p = JSON.parse(raw) as Partial<CustomRewardsData>;
      return {
        points: typeof p.points === 'number' ? Math.max(0, p.points) : 0,
        totalEarned: typeof p.totalEarned === 'number' ? Math.max(0, p.totalEarned) : 0,
        rewards: Array.isArray(p.rewards) ? p.rewards : [],
        history: Array.isArray(p.history) ? p.history : [],
        awardedTasks: p.awardedTasks && typeof p.awardedTasks === 'object' ? p.awardedTasks : {},
        awardedHabits: p.awardedHabits && typeof p.awardedHabits === 'object' ? p.awardedHabits : {},
      };
    }
  } catch {
    // ignore
  }
  return {
    points: 0,
    totalEarned: 0,
    rewards: [],
    history: [],
    awardedTasks: {},
    awardedHabits: {},
  };
}

export function saveRewardsData(data: CustomRewardsData): void {
  try {
    const cleanMap = (m: Record<string, number>) => {
      const out: Record<string, number> = {};
      for (const [k, v] of Object.entries(m || {})) {
        if (k && typeof v === 'number' && Number.isFinite(v) && v > 0) out[k] = v;
      }
      return out;
    };
    const cleaned: CustomRewardsData = {
      ...data,
      awardedTasks: cleanMap(data.awardedTasks),
      awardedHabits: cleanMap(data.awardedHabits),
    };
    localStorage.setItem(REWARDS_STORAGE_KEY, JSON.stringify(cleaned));
  } catch {
    // ignore
  }
}

export function loadWeeklyFocusStore(): WeeklyFocusStore {
  try {
    const raw = localStorage.getItem(WEEKLY_GOALS_STORAGE_KEY);
    if (raw) {
      const p = JSON.parse(raw) as Partial<WeeklyFocusStore>;
      return {
        byWeek: p.byWeek && typeof p.byWeek === 'object' ? p.byWeek : {},
        taskLinks: p.taskLinks && typeof p.taskLinks === 'object' ? p.taskLinks : {},
      };
    }
  } catch {
    // ignore
  }
  return { byWeek: {}, taskLinks: {} };
}

export function saveWeeklyFocusStore(data: WeeklyFocusStore): void {
  try {
    const cleanByWeek: Record<string, WeeklyFocusGoal[]> = {};
    for (const [wk, goals] of Object.entries(data?.byWeek || {})) {
      if (wk && Array.isArray(goals) && goals.length > 0) cleanByWeek[wk] = goals;
    }
    const cleanLinks: Record<string, string> = {};
    for (const [tid, gid] of Object.entries(data?.taskLinks || {})) {
      if (tid && typeof gid === 'string' && gid) cleanLinks[tid] = gid;
    }
    localStorage.setItem(
      WEEKLY_GOALS_STORAGE_KEY,
      JSON.stringify({ byWeek: cleanByWeek, taskLinks: cleanLinks })
    );
  } catch {
    // ignore
  }
}

export function loadPrefs(): UserPrefs {
  try {
    const raw = localStorage.getItem(PREFS_STORAGE_KEY);
    if (raw) {
      const p = JSON.parse(raw) as Partial<UserPrefs>;
      const cap =
        typeof p.dailyCapacityHours === 'number' && p.dailyCapacityHours >= 1 && p.dailyCapacityHours <= 16
          ? p.dailyCapacityHours
          : 6;
      const validSourceTypes: FocusTaskSourceType[] = [
        'daily',
        'weekly',
        'goal_step',
        'monthly_step',
        'monthly_goal',
        'monthly_focus',
      ];
      const rawFocus = p.activeFocusTask as Partial<ActiveFocusTask> | null | undefined;
      const activeFocusTask: ActiveFocusTask | null =
        rawFocus &&
        typeof rawFocus === 'object' &&
        typeof rawFocus.id === 'string' &&
        rawFocus.id.length > 0 &&
        typeof rawFocus.title === 'string' &&
        rawFocus.title.trim().length > 0 &&
        typeof rawFocus.sourceType === 'string' &&
        validSourceTypes.includes(rawFocus.sourceType as FocusTaskSourceType)
          ? {
              sourceType: rawFocus.sourceType as FocusTaskSourceType,
              id: rawFocus.id,
              title: rawFocus.title,
              parentId: typeof rawFocus.parentId === 'string' ? rawFocus.parentId : undefined,
              weekKey: typeof rawFocus.weekKey === 'string' ? rawFocus.weekKey : undefined,
              monthKey: typeof rawFocus.monthKey === 'string' ? rawFocus.monthKey : undefined,
              yearKey: typeof rawFocus.yearKey === 'string' ? rawFocus.yearKey : undefined,
            }
          : null;
      return {
        soundEnabled: p.soundEnabled !== false,
        pinnedHabitIds: Array.isArray(p.pinnedHabitIds) ? p.pinnedHabitIds.slice(0, 7) : [],
        onlyPinnedHabits: typeof p.onlyPinnedHabits === 'boolean' ? p.onlyPinnedHabits : false,
        collapsedHabitTools:
          p.collapsedHabitTools && typeof p.collapsedHabitTools === 'object'
            ? p.collapsedHabitTools
            : {},
        dailyCapacityHours: cap,
        activeFocusTask,
      };
    }
  } catch {
    // ignore
  }
  return {
    soundEnabled: true,
    pinnedHabitIds: [],
    onlyPinnedHabits: false,
    collapsedHabitTools: {},
    dailyCapacityHours: 6,
    activeFocusTask: null,
  };
}

export function savePrefs(prefs: UserPrefs): void {
  try {
    const cleanCollapsed: Record<string, boolean> = {};
    for (const [k, v] of Object.entries(prefs?.collapsedHabitTools || {})) {
      if (k && v === true) cleanCollapsed[k] = true;
    }
    const cleaned: UserPrefs = {
      ...prefs,
      collapsedHabitTools: cleanCollapsed,
      ...(prefs.activeFocusTask ? { activeFocusTask: prefs.activeFocusTask } : { activeFocusTask: null }),
    };
    localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(cleaned));
  } catch {
    // ignore
  }
}

export const WEEKLY_GOAL_COLORS = ['#6366f1', '#10b981', '#f59e0b'];

export function makeWeeklyGoal(text: string, existingCount: number): WeeklyFocusGoal {
  return {
    id: `wg_${uid()}`,
    text,
    done: false,
    color: WEEKLY_GOAL_COLORS[existingCount % WEEKLY_GOAL_COLORS.length],
  };
}

let sharedAudioCtx: AudioContext | null = null;

export function playTickSound(enabled: boolean, kind: 'tick' | 'reward' = 'tick'): void {
  if (!enabled) return;
  try {
    const AudioCtor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtor) return;
    if (!sharedAudioCtx) {
      sharedAudioCtx = new AudioCtor();
    }
    if (sharedAudioCtx.state === 'suspended') {
      void sharedAudioCtx.resume();
    }
    const now = sharedAudioCtx.currentTime;

    if (kind === 'reward') {
      [587.33, 880].forEach((freq, i) => {
        const osc = sharedAudioCtx!.createOscillator();
        const gain = sharedAudioCtx!.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + i * 0.06);
        gain.gain.setValueAtTime(0.001, now + i * 0.06);
        gain.gain.exponentialRampToValueAtTime(0.045, now + i * 0.06 + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0008, now + i * 0.06 + 0.16);
        osc.connect(gain);
        gain.connect(sharedAudioCtx!.destination);
        osc.start(now + i * 0.06);
        osc.stop(now + i * 0.06 + 0.17);
      });
      return;
    }

    const osc = sharedAudioCtx.createOscillator();
    const gain = sharedAudioCtx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(840, now + 0.04);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(0.04, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.055);
    osc.connect(gain);
    gain.connect(sharedAudioCtx.destination);
    osc.start(now);
    osc.stop(now + 0.06);
  } catch {
    // ignore audio errors
  }
}

export function isRecurringTaskDueOn(task: RecurringTaskItem, dateStr: string): boolean {
  if (!task.enabled) return false;
  const d = new Date(dateStr + 'T00:00:00');
  const dayOfWeek = d.getDay(); // 0 = CN, 1 = T2, ..., 6 = T7
  if (task.recurrence === 'daily') return true;
  if (task.recurrence === 'weekdays') return dayOfWeek >= 1 && dayOfWeek <= 5;
  if (task.recurrence === 'weekends') return dayOfWeek === 0 || dayOfWeek === 6;
  if (task.recurrence === 'custom') {
    return Array.isArray(task.daysOfWeek) && task.daysOfWeek.includes(dayOfWeek);
  }
  return false;
}

export function loadRecurringTasks(): RecurringTaskItem[] {
  try {
    const raw = localStorage.getItem(RECURRING_TASKS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // ignore
  }
  return [];
}

export function saveRecurringTasks(items: RecurringTaskItem[]): void {
  try {
    localStorage.setItem(RECURRING_TASKS_KEY, JSON.stringify(items));
  } catch {
    // ignore
  }
}

export function loadRoutineTemplates(): RoutineTemplate[] {
  try {
    const raw = localStorage.getItem(ROUTINES_TEMPLATES_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // ignore
  }
  return [];
}

export function saveRoutineTemplates(items: RoutineTemplate[]): void {
  try {
    localStorage.setItem(ROUTINES_TEMPLATES_KEY, JSON.stringify(items));
  } catch {
    // ignore
  }
}

export function loadWeeklyReviews(): Record<string, WeeklyReviewData> {
  try {
    const raw = localStorage.getItem(WEEKLY_REVIEWS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') return parsed;
    }
  } catch {
    // ignore
  }
  return {};
}

export function saveWeeklyReviews(data: Record<string, WeeklyReviewData>): void {
  try {
    const cleaned: Record<string, WeeklyReviewData> = {};
    for (const [wk, rev] of Object.entries(data || {})) {
      if (!wk || !rev || typeof rev !== 'object') continue;
      const hasNotes = Boolean(
        rev.wins?.trim() || rev.challenges?.trim() || rev.nextWeekPriorities?.trim() || rev.completedAt
      );
      if (hasNotes) cleaned[wk] = rev;
    }
    localStorage.setItem(WEEKLY_REVIEWS_KEY, JSON.stringify(cleaned));
  } catch {
    // ignore
  }
}

export function normalizeWishlistItems(raw: unknown): WishlistItem[] {
  if (!Array.isArray(raw)) return [];
  const out: WishlistItem[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Partial<WishlistItem>;
    const title = typeof rec.title === 'string' ? rec.title.trim() : '';
    if (!title) continue;
    out.push({
      id: typeof rec.id === 'string' && rec.id.trim() ? rec.id : `wl_${uid()}`,
      title,
      ...(typeof rec.note === 'string' && rec.note.trim() ? { note: rec.note.trim() } : {}),
      createdDateKey:
        typeof rec.createdDateKey === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(rec.createdDateKey)
          ? rec.createdDateKey
          : T0(),
      bought: Boolean(rec.bought),
    });
  }
  return out;
}

export function loadWishlistItems(): WishlistItem[] {
  try {
    const raw = localStorage.getItem(WISHLIST_STORAGE_KEY);
    if (!raw) return [];
    return normalizeWishlistItems(JSON.parse(raw));
  } catch {
    return [];
  }
}

export function saveWishlistItems(items: WishlistItem[]): void {
  try {
    const cleaned = normalizeWishlistItems(items);
    localStorage.setItem(WISHLIST_STORAGE_KEY, JSON.stringify(cleaned));
  } catch {
    // ignore
  }
}
