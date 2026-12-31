import type { StoreState, WishlistItem } from '../types';
import { P2, T0 } from './date';
import {
  PREFS_STORAGE_KEY,
  RECURRING_TASKS_KEY,
  REWARDS_STORAGE_KEY,
  ROUTINES_TEMPLATES_KEY,
  WEEKLY_GOALS_STORAGE_KEY,
  WEEKLY_REVIEWS_KEY,
  WISHLIST_STORAGE_KEY,
  type CustomRewardsData,
  type RecurringTaskItem,
  type RoutineTemplate,
  type UserPrefs,
  type WeeklyFocusStore,
  type WeeklyReviewData,
} from './extras';
import { CAL_COLORS_KEY } from './calendarColors';
import { MOOD_STORAGE_KEY, RITUALS_COVER_IMAGE_KEY, RITUAL_AVATAR_KEY, type MoodStore } from './mood';
import {
  MONTHLY_EXTRAS_KEY,
  YEARLY_EXTRAS_KEY,
  type MonthlyPlanningExtrasStore,
  type YearlyGoalsExtrasStore,
} from './planningExtras';
import { STORE_KEY, SUPPORTED_YEARS } from './storage';
import { WEEKLY_PLANNING_KEY, type WeeklyPlanningNotesStore } from './weeklyPlanning';

export const BACKUP_SCHEMA_VERSION = 1;
export const LAST_BACKUP_AT_KEY = 'lastBackupAt';

export const APP_LOCAL_STORAGE_KEYS = [
  STORE_KEY,
  MONTHLY_EXTRAS_KEY,
  YEARLY_EXTRAS_KEY,
  WEEKLY_PLANNING_KEY,
  MOOD_STORAGE_KEY,
  RITUAL_AVATAR_KEY,
  RITUALS_COVER_IMAGE_KEY,
  REWARDS_STORAGE_KEY,
  WEEKLY_GOALS_STORAGE_KEY,
  PREFS_STORAGE_KEY,
  RECURRING_TASKS_KEY,
  ROUTINES_TEMPLATES_KEY,
  WEEKLY_REVIEWS_KEY,
  WISHLIST_STORAGE_KEY,
  CAL_COLORS_KEY,
  LAST_BACKUP_AT_KEY,
] as const;

export interface BackupExtrasPayload {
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
  moodStore?: MoodStore;
  ritualAvatar?: string;
  ritualsCoverImage?: string;
  wishlistItems?: WishlistItem[];
}

export interface FullBackupPayload extends StoreState {
  schemaVersion: number;
  exportedAt: string;
  selectedYear?: number;
  lastBackupAt?: string;
  _extras?: BackupExtrasPayload;
  localStorage?: Record<string, string>;
}

export interface ParsedBackupPreview {
  payload: FullBackupPayload;
  yearGoalsCount: number;
  monthGoalsCount: number;
  habitsCount: number;
  exportedAtLabel: string;
  selectedYear?: number;
}

export function loadLastBackupAt(fallbackMs?: number): string | null {
  try {
    const raw = localStorage.getItem(LAST_BACKUP_AT_KEY);
    if (raw) {
      const dt = new Date(raw);
      if (!Number.isNaN(dt.getTime())) return dt.toISOString();
    }
  } catch {
    // ignore
  }
  if (typeof fallbackMs === 'number' && Number.isFinite(fallbackMs) && fallbackMs > 0) {
    return new Date(fallbackMs).toISOString();
  }
  return null;
}

export function saveLastBackupAt(iso: string): void {
  try {
    localStorage.setItem(LAST_BACKUP_AT_KEY, iso);
  } catch {
    // ignore
  }
}

export function formatBackupDateDMY(isoOrMs: string | number | null | undefined): string {
  if (!isoOrMs) return 'Chưa sao lưu';
  const dt = new Date(isoOrMs);
  if (Number.isNaN(dt.getTime())) return 'Chưa sao lưu';
  return `${P2(dt.getDate())}/${P2(dt.getMonth() + 1)}/${dt.getFullYear()}`;
}

export function formatExportedAtDetailed(isoOrMs: string | number | undefined): string {
  if (!isoOrMs) return 'Không rõ ngày xuất';
  const dt = new Date(isoOrMs);
  if (Number.isNaN(dt.getTime())) return 'Không rõ ngày xuất';
  return `${P2(dt.getDate())}/${P2(dt.getMonth() + 1)}/${dt.getFullYear()} ${P2(dt.getHours())}:${P2(dt.getMinutes())}`;
}

export function readAppLocalStorageSnapshot(): Record<string, string> {
  const snapshot: Record<string, string> = {};
  try {
    for (const key of APP_LOCAL_STORAGE_KEYS) {
      const val = localStorage.getItem(key);
      if (val !== null) snapshot[key] = val;
    }
  } catch {
    // ignore
  }
  return snapshot;
}

export function buildBackupFilename(): string {
  return `vision-board-backup-${T0()}.json`;
}

export function parseAndValidateBackupJson(rawText: string): ParsedBackupPreview {
  const parsed = JSON.parse(rawText) as unknown;
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Dữ liệu JSON phải là một đối tượng hợp lệ');
  }

  let candidate = parsed as Partial<FullBackupPayload>;

  // Support wrapper-only snapshot if store core sits inside localStorage[STORE_KEY]
  if (
    (!Array.isArray(candidate.areas) ||
      !Array.isArray(candidate.years) ||
      !Array.isArray(candidate.months)) &&
    candidate.localStorage &&
    typeof candidate.localStorage === 'object' &&
    typeof candidate.localStorage[STORE_KEY] === 'string'
  ) {
    const inner = JSON.parse(candidate.localStorage[STORE_KEY]) as Partial<StoreState>;
    candidate = { ...inner, ...candidate };
  }

  if (
    !Array.isArray(candidate.areas) ||
    !Array.isArray(candidate.years) ||
    !Array.isArray(candidate.months)
  ) {
    throw new Error('Thiếu cấu trúc dữ liệu mục tiêu hoặc lĩnh vực');
  }

  if (candidate.habits !== undefined && !Array.isArray(candidate.habits)) {
    throw new Error('Danh sách thói quen không hợp lệ');
  }
  if (candidate.daily !== undefined && !Array.isArray(candidate.daily)) {
    throw new Error('Danh sách việc hằng ngày không hợp lệ');
  }
  if (candidate.weeks !== undefined && !Array.isArray(candidate.weeks)) {
    throw new Error('Danh sách việc tuần không hợp lệ');
  }
  if (candidate.vision !== undefined && !Array.isArray(candidate.vision)) {
    throw new Error('Dữ liệu Vision Board không hợp lệ');
  }
  if (
    candidate.schemaVersion !== undefined &&
    typeof candidate.schemaVersion !== 'number' &&
    typeof candidate.schemaVersion !== 'string'
  ) {
    throw new Error('schemaVersion không hợp lệ');
  }

  const habitsArr = Array.isArray(candidate.habits) ? candidate.habits : [];
  const selectedYear =
    typeof candidate.selectedYear === 'number' &&
    (SUPPORTED_YEARS as readonly number[]).includes(candidate.selectedYear)
      ? candidate.selectedYear
      : undefined;

  const exportedAtVal =
    typeof candidate.exportedAt === 'string' && candidate.exportedAt
      ? candidate.exportedAt
      : typeof candidate.lastBackup === 'number' && candidate.lastBackup > 0
        ? new Date(candidate.lastBackup).toISOString()
        : undefined;

  return {
    payload: candidate as FullBackupPayload,
    yearGoalsCount: candidate.years.length,
    monthGoalsCount: candidate.months.length,
    habitsCount: habitsArr.length,
    exportedAtLabel: formatExportedAtDetailed(exportedAtVal),
    selectedYear,
  };
}
