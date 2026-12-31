import type { HabitItem, HabitLegendItem } from '../types';
import { getHabitLegend, getLogLegendItems, parseLogStatusIds } from './date';

export const MOOD_STORAGE_KEY = 'plos2027_moods';
export const RITUAL_AVATAR_KEY = 'plos2027_ritual_avatar';
export const RITUALS_COVER_IMAGE_KEY = 'ritualsCoverImage';

export interface MoodEntry {
  moodId: string;
  color: string;
  label: string;
  note?: string;
}

export interface MoodStore {
  byDate: Record<string, MoodEntry>;
}

export const isMoodHabit = (h: HabitItem): boolean => {
  const name = (h?.n || '').trim().toLowerCase();
  return /\bmood\b/i.test(name) || /tâm\s*trạng/i.test(name) || name === 'mood';
};

export const formatMoodLabel = (label: string): string =>
  (label || '').replace(/\bHorribe(\s+day)?\b/gi, (_, daySuffix: string | undefined) => {
    const first = label.match(/\b(horribe)\b/i)?.[1]?.[0];
    const fixed = first && first === first.toUpperCase() ? 'Horrible' : 'horrible';
    return `${fixed}${daySuffix || ''}`;
  });

export function findMoodHabits(habits: HabitItem[]): HabitItem[] {
  const direct = habits.filter(isMoodHabit);
  if (direct.length > 0) return direct;

  // Safety recovery: inspect localStorage keys in case an unmigrated Mood record still exists
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (!k || k === MOOD_STORAGE_KEY || k === RITUAL_AVATAR_KEY) continue;
      if (!k.startsWith('plos')) continue;
      const raw = localStorage.getItem(k);
      if (!raw || !raw.trim().startsWith('{')) continue;
      const parsed = JSON.parse(raw) as { habits?: HabitItem[] };
      if (Array.isArray(parsed?.habits)) {
        const found = parsed.habits.filter(isMoodHabit);
        if (found.length > 0) return found;
      }
    }
  } catch {
    // ignore storage parse failures
  }
  return [];
}

export function findPrimaryMoodHabit(habits: HabitItem[]): HabitItem | null {
  const list = findMoodHabits(habits);
  if (list.length === 0) return null;
  // Prefer habit named explicitly "Mood" if multiple exist
  const exact = list.find((h) => h.n.trim().toLowerCase() === 'mood');
  return exact || list[0];
}

export function getMoodLegendOptions(moodHabit: HabitItem | null): HabitLegendItem[] {
  if (!moodHabit) return [];
  return getHabitLegend(moodHabit);
}

export function cleanMoodStore(data: MoodStore): MoodStore {
  const cleaned: Record<string, MoodEntry> = {};
  for (const [dateKey, entry] of Object.entries(data?.byDate || {})) {
    if (!dateKey || !entry || typeof entry !== 'object') continue;
    const hasData = Boolean(
      (entry.moodId && entry.moodId.trim()) ||
        (entry.color && entry.color.trim()) ||
        (entry.label && entry.label.trim()) ||
        (entry.note && entry.note.trim())
    );
    if (hasData) {
      cleaned[dateKey] = {
        moodId: entry.moodId || '',
        color: entry.color || '',
        label: entry.label || '',
        ...(entry.note && entry.note.trim() ? { note: entry.note } : {}),
      };
    }
  }
  return { byDate: cleaned };
}

export function loadMoodStore(): MoodStore {
  try {
    const raw = localStorage.getItem(MOOD_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<MoodStore>;
      if (parsed && parsed.byDate && typeof parsed.byDate === 'object') {
        return cleanMoodStore({ byDate: parsed.byDate });
      }
    }
  } catch {
    // ignore
  }
  return { byDate: {} };
}

export function saveMoodStore(data: MoodStore): void {
  try {
    localStorage.setItem(MOOD_STORAGE_KEY, JSON.stringify(cleanMoodStore(data)));
  } catch {
    // ignore
  }
}

export function loadRitualAvatar(): string {
  try {
    return (
      localStorage.getItem(RITUALS_COVER_IMAGE_KEY) ||
      localStorage.getItem(RITUAL_AVATAR_KEY) ||
      ''
    );
  } catch {
    return '';
  }
}

export function saveRitualAvatar(img: string): void {
  try {
    if (img) {
      localStorage.setItem(RITUALS_COVER_IMAGE_KEY, img);
      localStorage.setItem(RITUAL_AVATAR_KEY, img);
    } else {
      localStorage.removeItem(RITUALS_COVER_IMAGE_KEY);
      localStorage.removeItem(RITUAL_AVATAR_KEY);
    }
  } catch {
    // ignore
  }
}

export interface ResolvedDateMood {
  selectedIds: string[];
  selectedItems: HabitLegendItem[];
  note: string;
  label: string;
  color: string;
}

export function getEffectiveMoodForDate(
  dateStr: string,
  moodStore: MoodStore,
  habits: HabitItem[]
): (MoodEntry & { selectedIds?: string[]; selectedItems?: HabitLegendItem[] }) | null {
  const moodHabits = findMoodHabits(habits);
  const note = moodStore.byDate[dateStr]?.note || '';

  for (const mh of moodHabits) {
    const raw = mh.log?.[dateStr];
    if (raw === undefined || raw === null || raw === '') continue;
    const ids = parseLogStatusIds(raw);
    const items = getLogLegendItems(mh, raw);
    if (items.length > 0) {
      return {
        moodId: ids.join(','),
        color: items[0].color,
        label: items.map((x) => x.label).join(', '),
        note,
        selectedIds: ids,
        selectedItems: items,
      };
    }
    if (ids.length > 0) {
      return {
        moodId: ids.join(','),
        color: mh.color || '#6488B4',
        label: ids.join(', '),
        note,
        selectedIds: ids,
        selectedItems: [],
      };
    }
  }

  return null;
}

export function buildMoodColorBackground(items: HabitLegendItem[]): string | undefined {
  if (items.length === 0) return undefined;
  if (items.length === 1) return items[0].color;
  const step = 100 / items.length;
  const stops = items.map(
    (item, idx) =>
      `${item.color} ${Math.round(idx * step)}%, ${item.color} ${Math.round((idx + 1) * step)}%`
  );
  return `linear-gradient(135deg, ${stops.join(', ')})`;
}

export function isLightHexColor(hex: string): boolean {
  const s = hex.trim();
  if (!/^#[0-9a-fA-F]{6}$/.test(s)) return false;
  const r = parseInt(s.slice(1, 3), 16);
  const g = parseInt(s.slice(3, 5), 16);
  const b = parseInt(s.slice(5, 7), 16);
  return 0.299 * r + 0.587 * g + 0.114 * b > 165;
}
