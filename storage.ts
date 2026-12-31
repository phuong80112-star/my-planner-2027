import type { AreaItem, HabitItem, MonthGoal, StoreState, VisionItem } from '../types';
import {
  HABIT_LEGEND_SEED_V3_KEY,
  T0,
  applyHabitLegendSeedV3,
  normalizeHabitLegendAndLogs,
  uid,
} from './date';

export const STORE_KEY = 'plos2027';
export const DEFAULT_YEAR = 2027;
export const SUPPORTED_YEARS = [2026, 2027, 2028, 2029, 2030, 2031, 2032, 2033, 2034, 2035] as const;

export const getItemYear = (item: { year?: number }): number =>
  typeof item.year === 'number' && Number.isFinite(item.year) ? item.year : DEFAULT_YEAR;

export const emptyVisionBoard = (): VisionItem[] =>
  Array.from({ length: 12 }, () => ({ img: '', cap: '' }));

export const getVisionForYear = (s: StoreState, year: number): VisionItem[] => {
  const yKey = String(year);
  const byYear = s.visionByYear?.[yKey];
  if (Array.isArray(byYear) && byYear.length > 0) {
    return Array.from({ length: 12 }, (_, i) => byYear[i] || { img: '', cap: '' });
  }
  if (year === DEFAULT_YEAR && Array.isArray(s.vision)) {
    return Array.from({ length: 12 }, (_, i) => s.vision[i] || { img: '', cap: '' });
  }
  return emptyVisionBoard();
};

export const setVisionSlotForYear = (
  s: StoreState,
  year: number,
  index: number,
  item: VisionItem
): void => {
  if (!s.visionByYear) s.visionByYear = {};
  const yKey = String(year);
  const board = getVisionForYear(s, year).map((v) => ({ ...v }));
  board[index] = item;
  s.visionByYear[yKey] = board;
  if (year === DEFAULT_YEAR) {
    if (!Array.isArray(s.vision)) s.vision = emptyVisionBoard();
    s.vision[index] = item;
  }
};

export interface AreaColorSpec {
  key: string;
  label: string;
  dotHex: string;
  chipBgHex: string;
  chipTextHex: string;
  colClass: string;
  gradClass: string;
}

export const AREA_COLOR_SPECS: Record<string, AreaColorSpec> = {
  denim: {
    key: 'denim',
    label: 'Xanh denim (#6488B4)',
    dotHex: '#6488B4',
    chipBgHex: '#E6EEF7',
    chipTextHex: '#3E5A7E',
    colClass:
      'bg-[#E6EEF7] text-[#3E5A7E] ring-1 ring-inset ring-[#6488B4]/30 dark:bg-[#6488B4]/15 dark:text-[#9EC0E2] dark:ring-[#7CA0CC]/30',
    gradClass: 'from-[#6488B4] to-[#4E729D]',
  },
  sage: {
    key: 'sage',
    label: 'Xanh xô thơm (#7B9E87)',
    dotHex: '#7B9E87',
    chipBgHex: '#EBF2ED',
    chipTextHex: '#3F5D4A',
    colClass:
      'bg-[#EBF2ED] text-[#3F5D4A] ring-1 ring-inset ring-[#7B9E87]/35 dark:bg-[#7B9E87]/15 dark:text-[#9FC4AC] dark:ring-[#7B9E87]/30',
    gradClass: 'from-[#7B9E87] to-[#5D826A]',
  },
  sand: {
    key: 'sand',
    label: 'Vàng cát ấm (#C29B61)',
    dotHex: '#C29B61',
    chipBgHex: '#F6F0E4',
    chipTextHex: '#7A5E31',
    colClass:
      'bg-[#F6F0E4] text-[#7A5E31] ring-1 ring-inset ring-[#C29B61]/35 dark:bg-[#C29B61]/15 dark:text-[#DEC08D] dark:ring-[#C29B61]/30',
    gradClass: 'from-[#C29B61] to-[#A67F47]',
  },
  blue: {
    key: 'blue',
    label: 'Xanh dương',
    dotHex: '#3B82F6',
    chipBgHex: '#EFF6FF',
    chipTextHex: '#1D4ED8',
    colClass:
      'bg-blue-50 text-blue-700 ring-1 ring-inset ring-blue-200 dark:bg-blue-500/10 dark:text-blue-300 dark:ring-blue-500/25',
    gradClass: 'from-sky-400 to-blue-600',
  },
  green: {
    key: 'green',
    label: 'Xanh lá',
    dotHex: '#10B981',
    chipBgHex: '#ECFDF5',
    chipTextHex: '#047857',
    colClass:
      'bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-200 dark:bg-emerald-500/10 dark:text-emerald-300 dark:ring-emerald-500/25',
    gradClass: 'from-emerald-400 to-teal-500',
  },
  amber: {
    key: 'amber',
    label: 'Hổ phách',
    dotHex: '#F59E0B',
    chipBgHex: '#FFFBEB',
    chipTextHex: '#B45309',
    colClass:
      'bg-amber-50 text-amber-700 ring-1 ring-inset ring-amber-200 dark:bg-amber-500/10 dark:text-amber-300 dark:ring-amber-500/25',
    gradClass: 'from-amber-300 to-orange-500',
  },
  violet: {
    key: 'violet',
    label: 'Tím',
    dotHex: '#8B5CF6',
    chipBgHex: '#F5F3FF',
    chipTextHex: '#6D28D9',
    colClass:
      'bg-violet-50 text-violet-700 ring-1 ring-inset ring-violet-200 dark:bg-violet-500/10 dark:text-violet-300 dark:ring-violet-500/25',
    gradClass: 'from-violet-400 to-fuchsia-500',
  },
  rose: {
    key: 'rose',
    label: 'Hồng',
    dotHex: '#F43F5E',
    chipBgHex: '#FFF1F2',
    chipTextHex: '#BE123C',
    colClass:
      'bg-rose-50 text-rose-700 ring-1 ring-inset ring-rose-200 dark:bg-rose-500/10 dark:text-rose-300 dark:ring-rose-500/25',
    gradClass: 'from-rose-400 to-pink-500',
  },
  cyan: {
    key: 'cyan',
    label: 'Xanh ngọc',
    dotHex: '#06B6D4',
    chipBgHex: '#ECFEFF',
    chipTextHex: '#0E7490',
    colClass:
      'bg-cyan-50 text-cyan-700 ring-1 ring-inset ring-cyan-200 dark:bg-cyan-500/10 dark:text-cyan-300 dark:ring-cyan-500/25',
    gradClass: 'from-cyan-300 to-sky-500',
  },
};

export const COL: Record<string, string> = Object.fromEntries(
  Object.entries(AREA_COLOR_SPECS).map(([k, v]) => [k, v.colClass])
);

export const GRAD: Record<string, string> = Object.fromEntries(
  Object.entries(AREA_COLOR_SPECS).map(([k, v]) => [k, v.gradClass])
);

export const COLL: Record<string, string> = {
  denim: 'border-l-[#6488B4] dark:border-l-[#7CA0CC]',
  sage: 'border-l-[#7B9E87] dark:border-l-[#9FC4AC]',
  sand: 'border-l-[#C29B61] dark:border-l-[#DEC08D]',
  blue: 'border-l-blue-400 dark:border-l-blue-500',
  green: 'border-l-emerald-400 dark:border-l-emerald-500',
  amber: 'border-l-amber-400 dark:border-l-amber-500',
  violet: 'border-l-violet-400 dark:border-l-violet-500',
  rose: 'border-l-rose-400 dark:border-l-rose-500',
  cyan: 'border-l-cyan-400 dark:border-l-cyan-500',
};

export const getAreaColorSpec = (areas: AreaItem[], areaId?: string): AreaColorSpec => {
  const area = areaId ? areas.find((a) => a.id === areaId) || areas[0] : areas[0];
  const rawC = (area?.c || '').trim();
  const normName = (area?.n || '').toLowerCase();

  if (rawC.startsWith('#')) {
    return {
      key: rawC,
      label: rawC,
      dotHex: rawC,
      chipBgHex: '#EEF2F6',
      chipTextHex: '#1F2937',
      colClass: COL.denim,
      gradClass: GRAD.denim,
    };
  }

  // Canonical palette for the 3 core areas unless user explicitly picked another palette color
  if (
    (/công việc|tài chính/i.test(normName) || area?.id === 'work' || area?.id === 'money') &&
    (!rawC || rawC === 'blue' || rawC === 'amber' || rawC === 'denim')
  ) {
    return AREA_COLOR_SPECS.denim;
  }
  if (
    (/bản thân|sức khỏe/i.test(normName) || area?.id === 'health' || area?.id === 'self') &&
    (!rawC || rawC === 'green' || rawC === 'sage')
  ) {
    return AREA_COLOR_SPECS.sage;
  }
  if (
    (/học tập/i.test(normName) || area?.id === 'learn') &&
    (!rawC || rawC === 'violet' || rawC === 'amber' || rawC === 'sand')
  ) {
    return AREA_COLOR_SPECS.sand;
  }

  return AREA_COLOR_SPECS[rawC] || AREA_COLOR_SPECS.denim;
};

export function fresh(): StoreState {
  return {
    theme: null,
    lastExport: Date.now(),
    areas: [
      { id: 'work', n: 'Công việc & Tài chính', ic: '💼', c: 'denim' },
      { id: 'health', n: 'Bản thân', ic: '🌿', c: 'sage' },
      { id: 'learn', n: 'Học tập', ic: '🧠', c: 'sand' },
    ],
    vision: emptyVisionBoard(),
    visionByYear: { '2027': emptyVisionBoard() },
    years: [],
    months: [],
    weeks: [],
    daily: [],
    habits: [],
    refl: {},
    habSeed: true,
  };
}

export function cleanStoreEmptyKeys(s: StoreState): StoreState {
  if (s.refl && typeof s.refl === 'object') {
    const cleanedRefl: Record<string, string> = {};
    for (const [k, v] of Object.entries(s.refl)) {
      if (k && typeof v === 'string' && v.trim() !== '') {
        cleanedRefl[k] = v;
      }
    }
    s.refl = cleanedRefl;
  }
  if (Array.isArray(s.habits)) {
    s.habits.forEach((h) => {
      if (!h.log || typeof h.log !== 'object') {
        h.log = {};
        return;
      }
      const cleanedLog: HabitItem['log'] = {};
      for (const [dateKey, val] of Object.entries(h.log)) {
        if (!dateKey) continue;
        if (val === undefined || val === null) continue;
        if (typeof val === 'string' && val.trim() === '') continue;
        cleanedLog[dateKey] = val;
      }
      h.log = cleanedLog;
    });
  }
  if (s.archiveYears && typeof s.archiveYears === 'object' && Object.keys(s.archiveYears).length === 0) {
    delete s.archiveYears;
  }
  return s;
}

export function saveStore(s: StoreState, onError?: (msg: string) => void): void {
  try {
    cleanStoreEmptyKeys(s);
    localStorage.setItem(STORE_KEY, JSON.stringify(s));
  } catch {
    onError?.('⚠️ Hết dung lượng lưu trữ — hãy dùng ảnh nhỏ hơn hoặc dán link');
  }
}

export function rolloverState(s: StoreState): boolean {
  const t = T0();
  let changed = false;
  s.daily.forEach((d) => {
    if (!d.done && !d.start && d.date < t) {
      d.date = t;
      changed = true;
    }
  });
  return changed;
}

export function refreshMonthsState(s: StoreState): void {
  s.months.forEach((m) => {
    const w = s.weeks.filter((x) => x.mid === m.id);
    if (w.length) m.done = w.every((x) => x.done);
  });
}

export function loadStore(): StoreState {
  let parsed: StoreState | null = null;
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (raw) parsed = JSON.parse(raw) as StoreState;
  } catch {
    parsed = null;
  }

  const s: StoreState = parsed && parsed.areas && parsed.years && parsed.months ? parsed : fresh();

  if (!s.habSeed) {
    s.habSeed = true;
  }

  if (!Array.isArray(s.vision)) s.vision = emptyVisionBoard();
  if (!s.visionByYear || typeof s.visionByYear !== 'object') {
    s.visionByYear = { '2027': Array.from({ length: 12 }, (_, i) => s.vision[i] || { img: '', cap: '' }) };
  } else if (!Array.isArray(s.visionByYear['2027'])) {
    s.visionByYear['2027'] = Array.from({ length: 12 }, (_, i) => s.vision[i] || { img: '', cap: '' });
  }
  if (!Array.isArray(s.weeks)) s.weeks = [];
  if (!Array.isArray(s.daily)) s.daily = [];
  if (!Array.isArray(s.habits)) s.habits = [];
  if (!s.refl) s.refl = {};

  s.habits.forEach((h) => {
    const isEatHealthy = (h.n || '').trim().toLowerCase() === 'eat healthy';
    if (!isEatHealthy) {
      normalizeHabitLegendAndLogs(h);
    }
  });

  let v3Seeded = false;
  try {
    v3Seeded = localStorage.getItem(HABIT_LEGEND_SEED_V3_KEY) === 'true';
  } catch {
    v3Seeded = false;
  }
  if (!v3Seeded) {
    applyHabitLegendSeedV3(s.habits);
    try {
      localStorage.setItem(HABIT_LEGEND_SEED_V3_KEY, 'true');
    } catch {
      // Ignore storage quota / privacy mode errors
    }
  }

  rolloverState(s);
  refreshMonthsState(s);
  saveStore(s);
  return s;
}

/**
 * Safely merges an imported JSON backup into the current store without overwriting existing data.
 */
export function safeMergeStore(
  cur: StoreState,
  inc: StoreState
): { merged: StoreState; addedCount: number } {
  const next: StoreState = structuredClone(cur);
  let addedCount = 0;

  const mergeById = <T extends { id: string }>(target: T[], source: T[] = []) => {
    const existing = new Set(target.map((x) => x.id));
    source.forEach((item) => {
      if (item && item.id && !existing.has(item.id)) {
        target.push(structuredClone(item));
        existing.add(item.id);
        addedCount++;
      }
    });
  };

  mergeById(next.areas, inc.areas);
  mergeById(next.years, inc.years);
  mergeById(next.months, inc.months);
  mergeById(next.weeks, inc.weeks);
  mergeById(next.daily, inc.daily);

  // Merge vision slots only where current slot is empty
  (inc.vision || []).forEach((v, idx) => {
    if (idx < next.vision.length && !next.vision[idx].img && !next.vision[idx].cap && (v.img || v.cap)) {
      const mergedItem = { ...v, img: v.img || '', cap: v.cap || '' };
      next.vision[idx] = mergedItem;
      setVisionSlotForYear(next, DEFAULT_YEAR, idx, mergedItem);
      addedCount++;
    }
  });

  if (inc.visionByYear && typeof inc.visionByYear === 'object') {
    Object.entries(inc.visionByYear).forEach(([yKey, arr]) => {
      const yNum = Number(yKey);
      if (!Number.isFinite(yNum) || !Array.isArray(arr)) return;
      const curBoard = getVisionForYear(next, yNum);
      arr.forEach((v, idx) => {
        if (idx < 12 && v && !curBoard[idx].img && !curBoard[idx].cap && (v.img || v.cap)) {
          setVisionSlotForYear(next, yNum, idx, { ...v, img: v.img || '', cap: v.cap || '' });
          addedCount++;
        }
      });
    });
  }

  // Merge habits by id or normalized name, preserving existing logs and adding missing dates/labels
  (inc.habits || []).forEach((ih) => {
    const match =
      next.habits.find((h) => h.id === ih.id) ||
      next.habits.find((h) => h.n.trim().toLowerCase() === (ih.n || '').trim().toLowerCase());
    if (!match) {
      next.habits.push(structuredClone(ih));
      addedCount++;
    } else {
      Object.entries(ih.log || {}).forEach(([d, val]) => {
        if (!match.log[d]) {
          match.log[d] = val;
          addedCount++;
        }
      });
      if (Array.isArray(ih.legend)) {
        match.legend = match.legend || [];
        const legIds = new Set(match.legend.map((l) => l.id));
        ih.legend.forEach((l) => {
          if (!legIds.has(l.id)) {
            match.legend!.push(structuredClone(l));
            legIds.add(l.id);
          }
        });
      }
    }
  });

  // Merge reflections only where current date has empty reflection
  Object.entries(inc.refl || {}).forEach(([d, txt]) => {
    if (!next.refl[d] && txt) {
      next.refl[d] = txt;
      addedCount++;
    }
  });

  next.habits.forEach((h) => {
    normalizeHabitLegendAndLogs(h);
  });
  refreshMonthsState(next);
  return { merged: next, addedCount };
}

export const getArea = (areas: AreaItem[], id: string): AreaItem =>
  areas.find((a) => a.id === id) || areas[0];

export const mPct = (s: StoreState, m: MonthGoal): number => {
  const w = s.weeks.filter((x) => x.mid === m.id);
  return w.length ? Math.round((w.filter((x) => x.done).length / w.length) * 100) : m.done ? 100 : 0;
};

export const yPct = (s: StoreState, yid: string): number => {
  const ms = s.months.filter((m) => m.yid === yid);
  return ms.length ? Math.round(ms.reduce((acc, m) => acc + mPct(s, m), 0) / ms.length) : 0;
};
