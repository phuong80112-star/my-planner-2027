import type { AreaItem, DailyTask, HabitItem, HabitLegendItem, HabitLogValue } from '../types';

export const uid = (): string => Math.random().toString(36).slice(2, 9);

export const P2 = (n: number): string => String(n).padStart(2, '0');

export const dstr = (d: Date = new Date()): string =>
  `${d.getFullYear()}-${P2(d.getMonth() + 1)}-${P2(d.getDate())}`;

export const T0 = (): string => dstr();

export const addDays = (s: string, n: number): string => {
  const d = new Date(`${s}T00:00:00`);
  d.setDate(d.getDate() + n);
  return dstr(d);
};

export interface ParsedDueDateMonth {
  month: number; // 1..12
  year: number;
  hasDueDate: boolean;
}

/**
 * Pure string/regex based parser for dueDate.
 * Strictly avoids `new Date(str)` or `toISOString()` to avoid UTC/GMT+7 timezone shift issues.
 * Supports:
 * - YYYY-MM-DD, YYYY/MM/DD, YYYY.MM.DD
 * - DD/MM/YYYY, DD-MM-YYYY, DD.MM.YYYY
 * - DD/MM, DD-MM, DD.MM
 */
export const extractMonthFromDueDate = (
  dueDate?: string | null,
  fallbackMonth = 1,
  fallbackYear = 2027
): ParsedDueDateMonth => {
  const safeFallbackMonth =
    typeof fallbackMonth === 'number' && !Number.isNaN(fallbackMonth)
      ? Math.max(1, Math.min(12, Math.floor(fallbackMonth)))
      : 1;
  const safeFallbackYear =
    typeof fallbackYear === 'number' && !Number.isNaN(fallbackYear)
      ? Math.floor(fallbackYear)
      : 2027;

  if (!dueDate || typeof dueDate !== 'string') {
    return {
      month: safeFallbackMonth,
      year: safeFallbackYear,
      hasDueDate: false,
    };
  }

  let s = dueDate.trim();
  if (!s) {
    return {
      month: safeFallbackMonth,
      year: safeFallbackYear,
      hasDueDate: false,
    };
  }

  // Strip optional Vietnamese/English labels (e.g. "hạn 30/07", "ngày 31/7/2027", "due 2027-07-30")
  s = s.replace(/^(?:hạn|han|due|ngày|ngay)\s*[:\-]?\s*/i, '').trim();

  // 1. YYYY-MM-DD (optionally followed by ISO time suffix "T..."), YYYY/MM/DD, YYYY.MM.DD
  const ymdMatch = s.match(/^(\d{4})\s*[-/.]\s*(\d{1,2})\s*[-/.]\s*(\d{1,2})(?:[T\s].*)?$/);
  if (ymdMatch) {
    const y = parseInt(ymdMatch[1], 10);
    const m = parseInt(ymdMatch[2], 10);
    const d = parseInt(ymdMatch[3], 10);
    if (m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      return { month: m, year: y, hasDueDate: true };
    }
  }

  // 2. DD/MM/YYYY or DD/MM/YY (supports -, /, . and optional spaces)
  const dmyMatch = s.match(/^(\d{1,2})\s*[-/.]\s*(\d{1,2})\s*[-/.]\s*(\d{2}|\d{4})$/);
  if (dmyMatch) {
    const d = parseInt(dmyMatch[1], 10);
    const m = parseInt(dmyMatch[2], 10);
    const rawYear = parseInt(dmyMatch[3], 10);
    const y = dmyMatch[3].length === 2 ? 2000 + rawYear : rawYear;
    if (m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      return { month: m, year: y, hasDueDate: true };
    }
  }

  // 3. DD/MM or DD-MM or DD.MM (including single-digit day/month like "31/7", "5/7")
  const dmMatch = s.match(/^(\d{1,2})\s*[-/.]\s*(\d{1,2})$/);
  if (dmMatch) {
    const d = parseInt(dmMatch[1], 10);
    const m = parseInt(dmMatch[2], 10);
    if (m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      return { month: m, year: safeFallbackYear, hasDueDate: true };
    }
  }

  return {
    month: safeFallbackMonth,
    year: safeFallbackYear,
    hasDueDate: false,
  };
};

export const daysInMonthLocal = (year: number, month1to12: number): number => {
  if (month1to12 === 2) {
    return year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0) ? 29 : 28;
  }
  const table = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  return table[month1to12 - 1] ?? 30;
};

/**
 * Pure local string/integer resolver for user-entered due dates (GMT+7 safe).
 * Supports: 31/3, 31/03, 31-3, 31.3, 31/3/2027, 31/03/27, 2027-03-31, 2027/03/31.
 * When year is omitted, picks `currentYear` from `todayKey` (clamping invalid days like 29/02),
 * and advances to `currentYear + 1` if `candidate < todayKey`.
 */
export const resolveNearestDueDate = (
  raw?: string | null,
  todayKey: string = T0()
): string | undefined => {
  if (!raw || typeof raw !== 'string') return undefined;
  let s = raw.trim();
  if (!s) return undefined;

  s = s.replace(/^(?:hạn|han|due|ngày|ngay)\s*[:\-]?\s*/i, '').trim();
  if (!s) return undefined;

  const safeToday = /^\d{4}-\d{2}-\d{2}$/.test(todayKey) ? todayKey : T0();
  const currentYear = parseInt(safeToday.slice(0, 4), 10) || 2026;

  // 1. YYYY-MM-DD / YYYY/MM/DD / YYYY.MM.DD
  const ymdMatch = s.match(/^(\d{4})\s*[-/.]\s*(\d{1,2})\s*[-/.]\s*(\d{1,2})$/);
  if (ymdMatch) {
    const y = parseInt(ymdMatch[1], 10);
    const m = parseInt(ymdMatch[2], 10);
    const d = parseInt(ymdMatch[3], 10);
    if (y >= 1900 && y <= 2999 && m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      const clampedDay = Math.min(d, daysInMonthLocal(y, m));
      return `${y}-${P2(m)}-${P2(clampedDay)}`;
    }
    return undefined;
  }

  // 2. DD/MM/YYYY or DD/MM/YY (supports /, -, .)
  const dmyMatch = s.match(/^(\d{1,2})\s*[-/.]\s*(\d{1,2})\s*[-/.]\s*(\d{2}|\d{4})$/);
  if (dmyMatch) {
    const d = parseInt(dmyMatch[1], 10);
    const m = parseInt(dmyMatch[2], 10);
    const rawYear = parseInt(dmyMatch[3], 10);
    const y = dmyMatch[3].length === 2 ? 2000 + rawYear : rawYear;
    if (y >= 1900 && y <= 2999 && m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      const clampedDay = Math.min(d, daysInMonthLocal(y, m));
      return `${y}-${P2(m)}-${P2(clampedDay)}`;
    }
    return undefined;
  }

  // 3. DD/MM or DD-MM or DD.MM (no explicit year -> nearest future or today)
  const dmMatch = s.match(/^(\d{1,2})\s*[-/.]\s*(\d{1,2})$/);
  if (dmMatch) {
    const d = parseInt(dmMatch[1], 10);
    const m = parseInt(dmMatch[2], 10);
    if (m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      const dayCur = Math.min(d, daysInMonthLocal(currentYear, m));
      const candidate = `${currentYear}-${P2(m)}-${P2(dayCur)}`;
      if (candidate < safeToday) {
        const nextYear = currentYear + 1;
        const dayNext = Math.min(d, daysInMonthLocal(nextYear, m));
        return `${nextYear}-${P2(m)}-${P2(dayNext)}`;
      }
      return candidate;
    }
  }

  return undefined;
};

export interface DetectedDueDateResult {
  cleanedText: string;
  detectedDueDate?: string;
}

/**
 * Scans free text for due date expressions (DD/MM, DD/MM/YYYY, YYYY-MM-DD, DD-MM)
 * while ignoring "Tháng 1..12", decimals like "8.0" / "8.5+", and level names like "HSK 1-4".
 * Strips redundant preceding "hạn " / "ngày " / "due " wrappers when a valid date is found.
 */
export const extractDetectedDueDate = (
  rawText: string,
  todayKey: string = T0()
): DetectedDueDateResult => {
  const original = String(rawText || '').trim();
  if (!original) return { cleanedText: '' };

  const tokenRegex =
    /(?:(\(\s*(?:(?:hạn|han|due|ngày|ngay)\s*[:\-]?\s*)?|\[\s*(?:(?:hạn|han|due|ngày|ngay)\s*[:\-]?\s*)?|(?:hạn|han|due|ngày|ngay)\s*[:\-]?\s*))?(\d{4}[-/]\d{1,2}[-/]\d{1,2}|\d{1,2}[-/]\d{1,2}(?:[-/]\d{2,4})?|\d{1,2}\.\d{1,2}\.\d{2,4})/gi;

  let chosen: {
    start: number;
    end: number;
    isoDate: string;
    wrappedParen: boolean;
    wrappedBracket: boolean;
  } | null = null;

  for (const m of original.matchAll(tokenRegex)) {
    const fullMatch = m[0];
    const prefix = m[1] || '';
    const datePart = m[2];
    const fullStart = m.index ?? 0;
    const dateStart = fullStart + prefix.length;
    const dateEnd = fullStart + fullMatch.length;

    const charBeforeDate = dateStart > 0 ? original[dateStart - 1] : '';
    const charAfterDate = dateEnd < original.length ? original[dateEnd] : '';

    // Skip partial numbers, decimals (e.g. 8.0, 8.5+), units (1/2h, 50%)
    if (
      charBeforeDate &&
      /[\d.,+]/.test(charBeforeDate)
    ) {
      continue;
    }
    if (
      charAfterDate &&
      /[\d.,+%hpkml]/i.test(charAfterDate)
    ) {
      continue;
    }

    // Check context immediately before dateStart for excluded labels ("Tháng 1-3", "HSK 1-4", "T1-4", etc.)
    const beforeSlice = original.slice(Math.max(0, dateStart - 24), dateStart);
    if (
      /(?:^|\s)(?:tháng|thg|hsk|quý|q|tuần|chương|bài|buổi|cấp|level|từ)\s*$/i.test(
        beforeSlice
      ) ||
      /\bT\s*$/i.test(beforeSlice)
    ) {
      continue;
    }

    // Also skip "Tháng 1/2027" where datePart starts after "Tháng "
    const beforeTokenTrim = original.slice(0, dateStart).trimEnd();
    if (/(?:^|\s)(?:tháng|thg|hsk)\s*\d{0,2}\s*$/i.test(beforeTokenTrim) && !prefix) {
      continue;
    }

    const isoDate = resolveNearestDueDate(datePart, todayKey);
    if (!isoDate) continue;

    const wrappedParen = prefix.startsWith('(') && charAfterDate === ')';
    const wrappedBracket = prefix.startsWith('[') && charAfterDate === ']';

    chosen = {
      start: fullStart,
      end: wrappedParen || wrappedBracket ? dateEnd + 1 : dateEnd,
      isoDate,
      wrappedParen,
      wrappedBracket,
    };
  }

  if (!chosen) {
    return { cleanedText: original };
  }

  const before = original.slice(0, chosen.start);
  const after = original.slice(chosen.end);
  const joined = `${before} ${after}`
    .replace(/\s+/g, ' ')
    .replace(/\s+([,.;:!?])/g, '$1')
    .replace(/^[\s\-–—:,]+|[\s\-–—:,]+$/g, '')
    .trim();

  return {
    cleanedText: joined || original,
    detectedDueDate: chosen.isoDate,
  };
};

export const deriveQuarterFromDeadline = (deadline?: string | null): 'Q1' | 'Q2' | 'Q3' | 'Q4' | null => {
  if (!deadline) return null;
  const parsed = extractMonthFromDueDate(deadline);
  if (!parsed.hasDueDate) return null;
  const m = parsed.month;
  if (m <= 3) return 'Q1';
  if (m <= 6) return 'Q2';
  if (m <= 9) return 'Q3';
  return 'Q4';
};

export interface ParsedStepContent {
  shortTitle: string;
  bullets: string[];
}

export const parseStepContent = (rawText?: string | null): ParsedStepContent => {
  const text = String(rawText || '').trim();
  if (!text) return { shortTitle: '', bullets: [] };

  let shortTitle = text;
  let bullets: string[] = [];

  // 1. If text contains bullet characters like •
  if (text.includes('•')) {
    const parts = text.split('•').map((p) => p.trim()).filter(Boolean);
    if (parts.length > 0) {
      shortTitle = parts[0];
      bullets = parts.slice(1);
    }
  } else if (text.includes(':')) {
    // 2. If text contains colon (e.g. Tháng 1 — Khóa HSK 1: 300 từ · 246 chữ...)
    const colonIdx = text.indexOf(':');
    const prefix = text.slice(0, colonIdx).trim();
    const rest = text.slice(colonIdx + 1).trim();
    if (prefix && rest) {
      shortTitle = prefix;
      if (rest.length > 90 && (rest.includes('·') || rest.includes(';'))) {
        bullets = rest
          .split(/[·;]/)
          .map((b) => b.trim())
          .filter(Boolean);
      } else {
        bullets = [rest];
      }
    }
  }

  // Only remove explicit deadline/date tags (hạn DD/MM, ngày DD/MM, due DD-MM, or standalone DD/MM dates)
  // NEVER strip decimal scores like "8.5+" or "Tháng 1/2027"
  shortTitle = shortTitle
    .replace(/\(\s*(?:hạn|due|ngày)?\s*\d{1,2}\s*[/\-]\s*\d{1,2}(?:\s*[/\-]\s*\d{2,4})?\s*\)/gi, '')
    .replace(/\[\s*(?:hạn|due|ngày)?\s*\d{1,2}\s*[/\-]\s*\d{1,2}(?:\s*[/\-]\s*\d{2,4})?\s*\]/gi, '')
    .replace(/\b(?:hạn|due|ngày)\s+\d{1,2}[-/.]\d{1,2}(?:[-/.]\d{2,4})?\b/gi, '')
    .replace(/(?<!\d)(?<!Tháng\s)(?<!đợt\s)(?<!tới\s)(?<!từ\s)\d{1,2}\/(?:0?[1-9]|1[0-2])(?!\d)(?:\/\d{2,4})?/gi, '')
    .replace(/\s*\(\s*\)\s*/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!shortTitle) {
    shortTitle = text.replace(/\s*\(\s*\)\s*/g, ' ').trim();
  }

  return { shortTitle, bullets };
};

/**
 * Extracts a trailing duration suffix like "30p", "45p", "90p", "1h", "1.5h"
 * from a quick-add Daily task string. Defaults to 45 minutes if omitted.
 */
export const extractDurationSuffix = (
  raw: string
): { text: string; durationMinutes: number; explicit: boolean } => {
  const trimmed = (raw || '').trim();
  if (!trimmed) return { text: '', durationMinutes: 45, explicit: false };
  const match = trimmed.match(/\s+(\d+(?:[.,]\d+)?)\s*(p|phút|m|min|h|giờ)\s*$/i);
  if (!match) return { text: trimmed, durationMinutes: 45, explicit: false };
  const num = parseFloat(match[1].replace(',', '.'));
  if (!Number.isFinite(num) || num <= 0) {
    return { text: trimmed, durationMinutes: 45, explicit: false };
  }
  const unit = match[2].toLowerCase();
  const mins = unit === 'h' || unit === 'giờ' ? Math.round(num * 60) : Math.round(num);
  const clamped = Math.max(15, Math.min(480, mins));
  const cleaned = trimmed.slice(0, match.index).trim();
  return {
    text: cleaned || trimmed,
    durationMinutes: clamped,
    explicit: true,
  };
};

/**
 * Normalizes any dueDate string (YYYY-MM-DD, DD/MM/YYYY, DD/MM) to standard ISO YYYY-MM-DD
 * for native `<input type="date">` values.
 */
export const toIsoDateValue = (dueDate?: string | null, fallbackYear = 2027): string => {
  if (!dueDate || typeof dueDate !== 'string') return '';
  const s = dueDate.trim();
  if (!s) return '';

  const ymdMatch = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/);
  if (ymdMatch) {
    const y = ymdMatch[1];
    const m = P2(parseInt(ymdMatch[2], 10));
    const d = P2(parseInt(ymdMatch[3], 10));
    return `${y}-${m}-${d}`;
  }

  const dmyMatch = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/);
  if (dmyMatch) {
    const d = P2(parseInt(dmyMatch[1], 10));
    const m = P2(parseInt(dmyMatch[2], 10));
    const y = dmyMatch[3];
    return `${y}-${m}-${d}`;
  }

  const dmMatch = s.match(/^(\d{1,2})[-/.](\d{1,2})$/);
  if (dmMatch) {
    const d = P2(parseInt(dmMatch[1], 10));
    const m = P2(parseInt(dmMatch[2], 10));
    return `${fallbackYear}-${m}-${d}`;
  }

  return '';
};

export const dm = (d?: string | null): string => {
  if (!d || typeof d !== 'string') return '';
  const s = d.trim();
  if (!s) return '';

  // YYYY-MM-DD or YYYY/MM/DD
  const ymdMatch = s.match(/^\d{4}[-/.](\d{1,2})[-/.](\d{1,2})$/);
  if (ymdMatch) {
    return `${P2(parseInt(ymdMatch[2], 10))}/${P2(parseInt(ymdMatch[1], 10))}`;
  }

  // DD/MM/YYYY or DD-MM-YYYY
  const dmyMatch = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.]\d{4}$/);
  if (dmyMatch) {
    return `${P2(parseInt(dmyMatch[1], 10))}/${P2(parseInt(dmyMatch[2], 10))}`;
  }

  // DD/MM or DD-MM
  const dmMatch = s.match(/^(\d{1,2})[-/.](\d{1,2})$/);
  if (dmMatch) {
    return `${P2(parseInt(dmMatch[1], 10))}/${P2(parseInt(dmMatch[2], 10))}`;
  }

  if (s.length >= 10 && s[4] === '-' && s[7] === '-') {
    return `${s.slice(8, 10)}/${s.slice(5, 7)}`;
  }

  return s;
};

export const dmFull = (d: string): string => {
  if (!d || typeof d !== 'string') return '';
  const s = d.trim();
  const parsed = extractMonthFromDueDate(s);
  if (parsed.hasDueDate) {
    // Format DD/MM/YYYY
    const dmyMatch = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/);
    if (dmyMatch) {
      return `${P2(parseInt(dmyMatch[1], 10))}/${P2(parseInt(dmyMatch[2], 10))}/${dmyMatch[3]}`;
    }
    const ymdMatch = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/);
    if (ymdMatch) {
      return `${P2(parseInt(ymdMatch[3], 10))}/${P2(parseInt(ymdMatch[2], 10))}/${ymdMatch[1]}`;
    }
    const dmMatch = s.match(/^(\d{1,2})[-/.](\d{1,2})$/);
    if (dmMatch) {
      return `${P2(parseInt(dmMatch[1], 10))}/${P2(parseInt(dmMatch[2], 10))}/${parsed.year}`;
    }
  }
  return `${s.slice(8)}/${s.slice(5, 7)}/${s.slice(0, 4)}`;
};

export const mon = (d: string): string => {
  const x = new Date(`${d}T00:00:00`);
  x.setDate(x.getDate() - ((x.getDay() + 6) % 7));
  return dstr(x);
};

export const dayDiff = (a: string, b: string): number =>
  Math.round((new Date(`${b}T00:00:00`).getTime() - new Date(`${a}T00:00:00`).getTime()) / 864e5);

export const wStart = (m: number, w: number, year = 2027): string =>
  addDays(mon(`${year}-${P2(m)}-01`), (w - 1) * 7);

export const wCount = (m: number, year = 2027): number => {
  let c = 0;
  for (let d = 1, n = new Date(year, m, 0).getDate(); d <= n; d++) {
    if (new Date(year, m - 1, d).getDay() === 0) c++;
  }
  return c;
};

export const weekOf = (m: number, year = 2027): number => {
  const now = new Date();
  if (now.getFullYear() === year && now.getMonth() + 1 === m) {
    return Math.max(1, Math.floor(dayDiff(wStart(m, 1, year), mon(T0())) / 7) + 1);
  }
  return 1;
};

export const wInfo = (ds: string, year?: number): { y: number; m: number; w: number } | null => {
  const sun = addDays(ds, 6);
  const y = +sun.slice(0, 4);
  if (year !== undefined && y !== year) return null;
  const m = +sun.slice(5, 7);
  return { y, m, w: dayDiff(wStart(m, 1, y), ds) / 7 + 1 };
};

export const addMin = (s: string, n: number): string => {
  const t = Math.min(1439, +s.slice(0, 2) * 60 + +s.slice(3, 5) + n);
  return `${P2(Math.floor(t / 60))}:${P2(t % 60)}`;
};

export const tSort = (a: DailyTask, b: DailyTask): number => {
  const ao = typeof a.order === 'number' ? a.order : Number.MAX_SAFE_INTEGER;
  const bo = typeof b.order === 'number' ? b.order : Number.MAX_SAFE_INTEGER;
  if (ao !== bo) return ao - bo;
  const x = a.start || '99:99';
  const y = b.start || '99:99';
  return x < y ? -1 : x > y ? 1 : 0;
};

// Smart Vietnamese task time parser
const LB = '(?<![\\dA-Za-z\\u00C0-\\u1EF9:.,])';
const NL = '(?![A-Za-z\\u00C0-\\u1EF9\\d])';
const SEP = '\\s*(?:->|→|-|–|—|đến|tới)\\s*';
const TMR = '(\\d{1,2})(?::(\\d{2})|(?:h|giờ|gio)(\\d{1,2})?)';
const RE_R = new RegExp(LB + TMR + SEP + TMR + NL, 'i');
const RE_R2 = new RegExp(LB + '(\\d{1,2})' + SEP + '(\\d{1,2})(?:h|giờ|gio)(\\d{1,2})?' + NL, 'i');
const RE_1 = new RegExp(LB + TMR + NL, 'i');

function tmv(h: string, m1?: string, m2?: string): string | null {
  const H = +h;
  const M = +(m1 !== undefined ? m1 : m2 !== undefined ? m2 : 0);
  if (isNaN(H) || H > 23 || M > 59) return null;
  return `${P2(H)}:${P2(M)}`;
}

export interface ParsedTaskResult {
  title: string;
  start: string;
  end: string;
  durationMinutes: number;
  hasExplicitRange: boolean;
  hasExplicitDuration: boolean;
  err?: string;
}

export function parseTask(rawInput: string): ParsedTaskResult {
  const raw = String(rawInput || '').trim();
  let m: RegExpMatchArray | null = null;
  let start: string | null = null;
  let end: string | null = null;
  let single = false;

  if ((m = raw.match(RE_R))) {
    start = tmv(m[1], m[2], m[3]);
    end = tmv(m[4], m[5], m[6]);
  } else if ((m = raw.match(RE_R2))) {
    start = tmv(m[1]);
    end = tmv(m[2], undefined, m[3]);
  } else if ((m = raw.match(RE_1))) {
    start = tmv(m[1], m[2], m[3]);
    single = true;
    end = start ? addMin(start, 45) : null;
  }

  if (!m || !start || !end) {
    const dur = extractDurationSuffix(raw);
    return {
      title: dur.text,
      start: '',
      end: '',
      durationMinutes: dur.durationMinutes,
      hasExplicitRange: false,
      hasExplicitDuration: dur.explicit,
    };
  }

  if (!single && end <= start) {
    return {
      title: raw,
      start: '',
      end: '',
      durationMinutes: 45,
      hasExplicitRange: false,
      hasExplicitDuration: false,
      err: 'Giờ kết thúc phải sau giờ bắt đầu',
    };
  }

  const idx = m.index ?? 0;
  const before = raw.slice(0, idx).replace(/(?:^|\s)(?:vào lúc|lúc|vào|từ|khoảng)\s*$/i, ' ');
  const after = raw.slice(idx + m[0].length);
  const strippedTitle = `${before} ${after}`
    .replace(/\s+/g, ' ')
    .replace(/^[\s\-–—:,.|]+|[\s\-–—:,.|]+$/g, '')
    .trim();

  if (!strippedTitle) {
    return {
      title: '',
      start,
      end,
      durationMinutes: 45,
      hasExplicitRange: !single,
      hasExplicitDuration: false,
      err: 'Hãy nhập tên việc cùng với khung giờ',
    };
  }

  if (single) {
    const dur = extractDurationSuffix(strippedTitle);
    const durationMinutes = dur.durationMinutes;
    const computedEnd = addMin(start, durationMinutes);
    return {
      title: dur.text || strippedTitle,
      start,
      end: computedEnd <= start ? '23:59' : computedEnd,
      durationMinutes,
      hasExplicitRange: false,
      hasExplicitDuration: dur.explicit,
    };
  }

  const [sh, sm] = start.split(':').map((n) => parseInt(n, 10) || 0);
  const [eh, em] = end.split(':').map((n) => parseInt(n, 10) || 0);
  const durationMinutes = Math.max(15, eh * 60 + em - (sh * 60 + sm));

  return {
    title: strippedTitle,
    start,
    end,
    durationMinutes,
    hasExplicitRange: true,
    hasExplicitDuration: true,
  };
}

export const DEFAULT_DONE_COLOR = '#6488B4'; // denim blue
export const DEFAULT_MIN_COLOR = '#DCE6F2'; // soft denim tint
export const DEFAULT_REST_COLOR = '#F3EFE6'; // warm planned rest

export const parseLogStatusIds = (v: HabitLogValue | string[] | undefined): string[] => {
  if (v === undefined || v === null || v === '') return [];
  if (Array.isArray(v)) {
    return Array.from(
      new Set(
        v
          .map((x) => {
            const s = String(x).trim();
            return s === '1' ? 'done' : s;
          })
          .filter(Boolean)
      )
    );
  }
  if (v === 1 || v === 'done') return ['done'];
  const raw = String(v).trim();
  if (!raw) return [];
  if (raw === '1') return ['done'];
  return Array.from(
    new Set(
      raw
        .split(',')
        .map((s) => {
          const t = s.trim();
          return t === '1' ? 'done' : t;
        })
        .filter(Boolean)
    )
  );
};

export const serializeLogStatusIds = (ids: string[]): HabitLogValue | null => {
  const clean = Array.from(new Set(ids.map((s) => s.trim()).filter(Boolean)));
  if (clean.length === 0) return null;
  if (clean.length === 1) return clean[0] === 'done' ? 1 : clean[0];
  return clean.join(',');
};

export const normalizeLogStatusId = (v: HabitLogValue | undefined): string | null => {
  const ids = parseLogStatusIds(v);
  return ids.length > 0 ? ids[0] : null;
};

export const PASTEL_SWATCHES = [
  { hex: '#F9A8D4', name: 'Hồng phấn' },
  { hex: '#FDBA74', name: 'Đào nhạt' },
  { hex: '#FDE68A', name: 'Vàng bơ' },
  { hex: '#D9F99D', name: 'Chanh nhạt' },
  { hex: '#A7F3D0', name: 'Bạc hà' },
  { hex: '#99F6E4', name: 'Xanh ngọc nhạt' },
  { hex: '#BAE6FD', name: 'Xanh da trời nhạt' },
  { hex: '#BFDBFE', name: 'Xanh dương dịu' },
  { hex: '#DDD6FE', name: 'Tím oải hương' },
  { hex: '#F5D0FE', name: 'Tím hồng nhạt' },
  { hex: '#CBD5E1', name: 'Xám xanh dịu' },
  { hex: '#E7E5E4', name: 'Be ấm' },
] as const;

export const HABIT_LEGEND_SEED_V3_KEY = 'habitLegendSeedV3';

interface HabitPresetSpec {
  name: string;
  labels: [string, string, string, string, string]; // [+1, +0.5, 0, -0.5, -1]
}

const HABIT_LEGEND_PRESETS_V3: HabitPresetSpec[] = [
  { name: 'read', labels: ['>= 1 article', '0.5 article', '1 paragraph', '< 1 paragraph', '0'] },
  { name: 'workout', labels: ['>= 45m', '25m - 44m', '10m - 24m', '1m - 9m', '0m'] },
  { name: 'drink water', labels: ['>= 2.0L', '1.5L - 1.9L', '1.0L - 1.4L', '0.5L - 0.9L', '< 0.5L'] },
  { name: 'get up early', labels: ['<= 07:00', '07:01 - 07:30', '07:31 - 08:00', '08:01 - 08:30', '> 08:30'] },
  { name: 'go to bed', labels: ['<= 23:00', '23:01 - 23:30', '23:31 - 00:00', '00:01 - 00:30', '> 00:30'] },
  { name: 'learn english', labels: ['> 2h', '> 1h', "> 30'", "1' - 30'", '0'] },
  { name: 'learn chinese', labels: ['> 2h', '> 1h', "> 30'", "1' - 30'", '0'] },
  { name: 'skincare', labels: ['2 routines (AM+PM)', '1 routine (PM)', '2 steps (wash+cream)', '1 step (wash)', '0 steps'] },
  { name: 'no-spend day', labels: ['No spend', 'Cart skipped', 'Needs only', 'Convenience buy', 'Impulse buy'] },
  { name: 'mindful talk', labels: ['Calm & present', 'Paused in time', 'Quiet day', 'Rushed reply', 'Reactive talk'] },
];

const TIER_DEFS: Array<{
  points: number;
  effect: 'add' | 'half' | 'freeze' | 'neg_half' | 'neg_one';
  keepStreak?: boolean;
  defaultId: string;
  builtin?: boolean;
}> = [
  { points: 1, effect: 'add', defaultId: 'done', builtin: true },
  { points: 0.5, effect: 'half', defaultId: 'min', builtin: true },
  { points: 0, effect: 'freeze', keepStreak: true, defaultId: 'rest', builtin: true },
  { points: -0.5, effect: 'neg_half', defaultId: 'neg_half' },
  { points: -1, effect: 'neg_one', defaultId: 'neg_one' },
];

const getTierIndex = (item: HabitLegendItem): number => {
  const eff = String(item.effect ?? '').trim().toLowerCase();
  if (eff === 'add' || item.points === 1 || item.id === 'done') return 0;
  if (eff === 'half' || item.points === 0.5 || item.id === 'min') return 1;
  if (eff === 'neg_half' || item.points === -0.5) return 3;
  if (eff === 'neg_one' || item.points === -1) return 4;
  return 2; // 0-point freeze / rest / legacy note/other
};

const pickPastelSet = (habitIdx: number): [string, string, string, string, string] => {
  const len = PASTEL_SWATCHES.length;
  const start = (habitIdx * 3 + Math.floor(habitIdx / 4)) % len;
  return [
    PASTEL_SWATCHES[start % len].hex,
    PASTEL_SWATCHES[(start + 2) % len].hex,
    PASTEL_SWATCHES[(start + 4) % len].hex,
    PASTEL_SWATCHES[(start + 6) % len].hex,
    PASTEL_SWATCHES[(start + 8) % len].hex,
  ];
};

const remapHabitLogs = (h: HabitItem, remap: Map<string, string>): boolean => {
  if (remap.size === 0 || !h.log || typeof h.log !== 'object') return false;
  let changed = false;
  for (const dateKey of Object.keys(h.log)) {
    const ids = parseLogStatusIds(h.log[dateKey]);
    if (ids.length === 0) continue;
    let valChanged = false;
    const mapped = ids.map((id) => {
      const target = remap.get(id);
      if (target && target !== id) {
        valChanged = true;
        return target;
      }
      return id;
    });
    if (valChanged) {
      const nextVal = serializeLogStatusIds(mapped);
      if (nextVal === null) delete h.log[dateKey];
      else h.log[dateKey] = nextVal;
      changed = true;
    }
  }
  return changed;
};

/**
 * One-time V3 seed migration: updates the 10 specified habits to the 5-tier pastel
 * legend scale (+1, +0.5, 0 [keepStreak: true], -0.5, -1) while completely skipping
 * "Eat healthy", preserving existing IDs per score tier, and remapping any extra
 * same-tier IDs in habit.log so no historical day marks are lost.
 */
export const applyHabitLegendSeedV3 = (habits: HabitItem[]): boolean => {
  let anyChanged = false;
  const presetMap = new Map(HABIT_LEGEND_PRESETS_V3.map((p, idx) => [p.name, { spec: p, idx }]));

  for (const h of habits) {
    const normName = (h.n || '').trim().toLowerCase().replace(/\s+/g, ' ');
    if (normName === 'eat healthy') continue; // Strictly untouched

    const matched = presetMap.get(normName);
    if (!matched) continue;

    const { spec, idx } = matched;
    const palette = pickPastelSet(idx);
    const existing = Array.isArray(h.legend) ? h.legend : [];
    const hidden = new Set(h.hiddenBuiltins || []);

    // Group existing legend items by tier index while checking active builtins
    const candidatesByTier: HabitLegendItem[][] = [[], [], [], [], []];
    existing.forEach((it) => {
      candidatesByTier[getTierIndex(it)].push(it);
    });

    const keeperIds: string[] = [];
    const remap = new Map<string, string>();
    const nextLegend: HabitLegendItem[] = [];

    for (let t = 0; t < 5; t++) {
      const def = TIER_DEFS[t];
      const candidates = candidatesByTier[t];
      let chosenId = def.defaultId;
      let isBuiltin = Boolean(def.builtin);

      if (candidates.length > 0) {
        // Prefer canonical builtin ID if present among candidates, else keep first existing ID
        const preferred =
          candidates.find((c) => c.id === def.defaultId) || candidates[0];
        chosenId = preferred.id;
        isBuiltin = chosenId === 'done' || chosenId === 'min' || chosenId === 'rest';
        candidates.forEach((c) => {
          if (c.id !== chosenId) {
            remap.set(c.id, chosenId);
          }
        });
      }

      keeperIds.push(chosenId);
      const entry: HabitLegendItem = {
        id: chosenId,
        label: spec.labels[t],
        color: palette[t],
        points: def.points,
        effect: def.effect,
        ...(def.keepStreak ? { keepStreak: true } : {}),
        ...(isBuiltin ? { builtin: true } : {}),
      };
      nextLegend.push(entry);
    }

    // Keep ONLY builtin IDs that were chosen as tier keepers; hide unused builtins so exactly 5 items show
    (['done', 'min', 'rest'] as const).forEach((bid) => {
      if (keeperIds.includes(bid)) {
        hidden.delete(bid);
      } else {
        hidden.add(bid);
      }
    });

    h.legend = nextLegend;
    h.color = palette[0];
    if (hidden.size > 0) {
      h.hiddenBuiltins = Array.from(hidden);
    } else if ('hiddenBuiltins' in h) {
      delete h.hiddenBuiltins;
    }
    remapHabitLogs(h, remap);
    anyChanged = true;
  }

  return anyChanged;
};

const isLegacyZeroEffect = (item: HabitLegendItem): boolean => {
  const rawEff = String(item.effect ?? '').trim().toLowerCase();
  if (rawEff === 'none' || rawEff === 'note' || rawEff === 'other' || rawEff === 'ghi chú khác') {
    return true;
  }
  if (!rawEff && item.id !== 'done' && item.id !== 'min' && (item.points === undefined || item.points === 0)) {
    return true;
  }
  if (rawEff === 'freeze' && item.points !== 0) {
    return true;
  }
  return false;
};

const normalizeLegendName = (label: string): string =>
  (label || '').trim().toLowerCase().replace(/\s+/g, ' ');

/**
 * Normalizes legacy 0-point legend entries (`none`, `note`, `other`, `ghi chú khác`)
 * to the single unified 0-point type (`effect: 'freeze'`, `points: 0`) while keeping
 * user-defined labels and colors intact. Also deduplicates duplicate 0-point entries
 * with the same normalized label and remaps all historical `habit.log` entries to the kept ID.
 */
export const normalizeHabitLegendAndLogs = (h: HabitItem): boolean => {
  if (!Array.isArray(h.legend) || h.legend.length === 0) return false;
  let changed = false;

  const normalizedList: HabitLegendItem[] = h.legend.map((item) => {
    if (isLegacyZeroEffect(item)) {
      changed = true;
      return {
        ...item,
        points: 0,
        effect: 'freeze',
        keepStreak: true,
      };
    }
    if (item.effect === 'freeze' && !item.keepStreak) {
      changed = true;
      return {
        ...item,
        points: 0,
        keepStreak: true,
      };
    }
    return item;
  });

  const hidden = new Set(h.hiddenBuiltins || []);
  const seenZeroByName = new Map<string, string>();
  const remap = new Map<string, string>();

  // Register active built-in 'rest' first if visible so duplicates merge cleanly into it
  if (!hidden.has('rest')) {
    const restOverride = normalizedList.find((x) => x.id === 'rest');
    const restLabel = restOverride?.label || 'Nghỉ có kế hoạch';
    const restEff = restOverride?.effect ?? 'freeze';
    const restPts = restOverride?.points ?? 0;
    if (restEff === 'freeze' && restPts === 0) {
      seenZeroByName.set(normalizeLegendName(restLabel), 'rest');
    }
  }

  const deduped: HabitLegendItem[] = [];
  for (const item of normalizedList) {
    const isZeroFreeze = item.effect === 'freeze' && (item.points ?? 0) === 0;
    if (isZeroFreeze) {
      const key = normalizeLegendName(item.label);
      if (key) {
        const existingId = seenZeroByName.get(key);
        if (existingId && existingId !== item.id) {
          remap.set(item.id, existingId);
          changed = true;
          continue;
        }
        if (!existingId) {
          seenZeroByName.set(key, item.id);
        }
      }
    }
    deduped.push(item);
  }

  h.legend = deduped;

  if (remap.size > 0 && h.log && typeof h.log === 'object') {
    for (const dateKey of Object.keys(h.log)) {
      const rawVal = h.log[dateKey];
      const ids = parseLogStatusIds(rawVal);
      if (ids.length === 0) continue;
      let valChanged = false;
      const mapped = ids.map((id) => {
        const target = remap.get(id);
        if (target && target !== id) {
          valChanged = true;
          return target;
        }
        return id;
      });
      if (valChanged) {
        const nextVal = serializeLogStatusIds(mapped);
        if (nextVal === null) delete h.log[dateKey];
        else h.log[dateKey] = nextVal;
        changed = true;
      }
    }
  }

  return changed;
};

export const getHabitLegend = (h: HabitItem): HabitLegendItem[] => {
  const doneColor = h.color || DEFAULT_DONE_COLOR;
  const hidden = new Set(h.hiddenBuiltins || []);
  const overrides = new Map<string, HabitLegendItem>();
  const normalizeItem = (x: HabitLegendItem): HabitLegendItem =>
    isLegacyZeroEffect(x) || (x.effect === 'freeze' && !x.keepStreak)
      ? { ...x, points: 0, effect: 'freeze', keepStreak: true }
      : x;

  (h.legend || []).forEach((raw) => {
    const x = normalizeItem(raw);
    if (x.id === 'done' || x.id === 'min' || x.id === 'rest') {
      overrides.set(x.id, x);
    }
  });
  const baseDefaults: HabitLegendItem[] = [
    { id: 'done', label: 'Hoàn thành', color: doneColor, points: 1, effect: 'add', builtin: true },
    { id: 'min', label: 'Làm một nửa', color: DEFAULT_MIN_COLOR, points: 0.5, effect: 'half', builtin: true },
    { id: 'rest', label: 'Nghỉ có kế hoạch', color: DEFAULT_REST_COLOR, points: 0, effect: 'freeze', keepStreak: true, builtin: true },
  ];
  const base = baseDefaults
    .filter((b) => !hidden.has(b.id))
    .map((b) => {
      const ov = overrides.get(b.id);
      if (!ov) return b;
      return {
        ...b,
        ...ov,
        id: b.id,
        builtin: true,
        color: ov.color || b.color,
      };
    });
  const custom = (h.legend || [])
    .filter((x) => x.id !== 'done' && x.id !== 'min' && x.id !== 'rest')
    .map(normalizeItem);

  const seenZero = new Set<string>();
  const out: HabitLegendItem[] = [];
  for (const item of [...base, ...custom]) {
    if (item.effect === 'freeze' && (item.points ?? 0) === 0) {
      const key = normalizeLegendName(item.label);
      if (key && seenZero.has(key)) continue;
      if (key) seenZero.add(key);
    }
    out.push(item);
  }
  return out;
};

export const getLogLegendItems = (
  h: HabitItem,
  v: HabitLogValue | undefined
): HabitLegendItem[] => {
  const ids = parseLogStatusIds(v);
  if (ids.length === 0) return [];
  const legend = getHabitLegend(h);
  const byId = new Map(legend.map((x) => [x.id, x]));
  return ids.map((id) => byId.get(id)).filter((x): x is HabitLegendItem => Boolean(x));
};

export const getLogLegendItem = (h: HabitItem, v: HabitLogValue | undefined): HabitLegendItem | null => {
  const items = getLogLegendItems(h, v);
  return items.length > 0 ? items[0] : null;
};

const singleItemEffect = (
  item: HabitLegendItem
): 'add' | 'half' | 'freeze' | 'none' | 'neg_half' | 'neg_one' => {
  const rawEff = String(item.effect ?? '').trim().toLowerCase();
  if (rawEff === 'add' || rawEff === 'half' || rawEff === 'freeze' || rawEff === 'neg_half' || rawEff === 'neg_one') {
    return rawEff;
  }
  if (rawEff === 'none' || rawEff === 'note' || rawEff === 'other' || rawEff === 'ghi chú khác') {
    return 'freeze';
  }
  if ((item.points ?? 0) >= 1) return 'add';
  if ((item.points ?? 0) > 0) return 'half';
  if ((item.points ?? 0) <= -1) return 'neg_one';
  if ((item.points ?? 0) < 0) return 'neg_half';
  if (item.id === 'done') return 'add';
  if (item.id === 'min') return 'half';
  if (item.id === 'rest') return 'freeze';
  return 'freeze';
};

export const getLogEffect = (
  h: HabitItem,
  v: HabitLogValue | undefined
): 'add' | 'half' | 'freeze' | 'none' | 'neg_half' | 'neg_one' => {
  const items = getLogLegendItems(h, v);
  if (items.length === 0) return 'none';
  const effects = items.map(singleItemEffect);
  if (effects.includes('add')) return 'add';
  if (effects.includes('half')) return 'half';
  if (effects.includes('freeze')) return 'freeze';
  if (effects.includes('neg_one')) return 'neg_one';
  if (effects.includes('neg_half')) return 'neg_half';
  return 'none';
};

export const getLogPoints = (h: HabitItem, v: HabitLogValue | undefined): number => {
  const items = getLogLegendItems(h, v);
  if (items.length === 0) return 0;
  return items.reduce((sum, item) => {
    if (typeof item.points === 'number' && !Number.isNaN(item.points)) return sum + item.points;
    if (item.effect === 'add') return sum + 1;
    if (item.effect === 'half') return sum + 0.5;
    if (item.effect === 'neg_half') return sum - 0.5;
    if (item.effect === 'neg_one') return sum - 1;
    return sum;
  }, 0);
};

export const isDoneVal = (v: HabitLogValue | undefined): boolean => {
  const sid = normalizeLogStatusId(v);
  return sid === 'done' || sid === 'min';
};

export const isCompletionLike = (h: HabitItem, v: HabitLogValue | undefined): boolean => {
  const eff = getLogEffect(h, v);
  return eff === 'add' || eff === 'half';
};

export const getRestLimit = (h: HabitItem): number =>
  typeof h.restLimitPerWeek === 'number' && h.restLimitPerWeek >= 0 ? h.restLimitPerWeek : 2;

/**
 * Computes current streak with weekly rest-day freeze protection.
 * - 'add' (1pt) and 'half' (0.5pt) increment streak by +1.
 * - 'freeze' (Rest day) freezes/preserves streak without resetting, up to `restLimitPerWeek` per ISO week (Mon-Sun).
 */
export const streakH = (h: HabitItem): number => {
  const today = T0();
  const limit = getRestLimit(h);
  const restUsedByWeek: Record<string, number> = {};

  const effToday = getLogEffect(h, h.log[today]);
  let d = effToday !== 'none' ? today : addDays(today, -1);
  let streak = 0;
  let guard = 0;

  while (guard < 730) {
    const eff = getLogEffect(h, h.log[d]);
    if (eff === 'add' || eff === 'half') {
      streak++;
      d = addDays(d, -1);
    } else if (eff === 'freeze') {
      const wk = mon(d);
      const used = (restUsedByWeek[wk] || 0) + 1;
      if (used <= limit) {
        restUsedByWeek[wk] = used;
        d = addDays(d, -1);
      } else {
        break;
      }
    } else {
      break;
    }
    guard++;
  }
  return streak;
};

export const bestStreakH = (h: HabitItem, year?: number): number => {
  const limit = getRestLimit(h);
  const start = year ? `${year}-01-01` : Object.keys(h.log || {}).sort()[0];
  if (!start) return 0;
  const end = year ? `${year}-12-31` : T0();
  if (start > end) return 0;

  let best = 0;
  let cur = 0;
  const restUsedByWeek: Record<string, number> = {};
  let d = start;
  let guard = 0;

  while (d <= end && guard < 1500) {
    const eff = getLogEffect(h, h.log[d]);
    if (eff === 'add' || eff === 'half') {
      cur++;
      if (cur > best) best = cur;
    } else if (eff === 'freeze') {
      const wk = mon(d);
      const used = (restUsedByWeek[wk] || 0) + 1;
      if (used <= limit) {
        restUsedByWeek[wk] = used;
      } else {
        cur = 0;
      }
    } else {
      cur = 0;
    }
    d = addDays(d, 1);
    guard++;
  }
  return best;
};

/**
 * Computes Habit Strength (0..100%) using exponential smoothing:
 * - Full completion ('add'): strong gain
 * - Minimal completion ('half'): gentle gain
 * - Rest ('freeze') or paused dates: score stays unchanged
 * - Missed past day: gentle decay (never abruptly resets to 0)
 */
export const strengthH = (h: HabitItem): number => {
  const logs = h.log || {};
  const keys = Object.keys(logs).sort();
  if (!keys.length) return 0;

  const today = T0();
  const minDate = addDays(today, -180);
  const start = keys[0] > minDate ? keys[0] : minDate;
  if (start > today) return 0;

  const extra = h as HabitItem & {
    paused?: boolean;
    pausedRanges?: Array<{ from: string; to: string }>;
  };
  const isPausedDate = (d: string) => {
    if (extra.paused && d >= today) return true;
    if (Array.isArray(extra.pausedRanges)) {
      return extra.pausedRanges.some((r) => r && r.from <= d && d <= r.to);
    }
    return false;
  };

  let score = 0;
  let d = start;
  let guard = 0;

  while (d <= today && guard < 365) {
    const raw = logs[d];
    const eff = getLogEffect(h, raw);
    if (eff === 'add') {
      score = score + 0.18 * (100 - score);
    } else if (eff === 'half') {
      score = score + 0.08 * (100 - score);
    } else if (eff === 'freeze' || String(raw) === 'pause' || isPausedDate(d)) {
      // Preserve score on rest days or paused intervals
    } else if (eff === 'neg_one') {
      score = Math.max(0, score * 0.85 - 4);
    } else if (eff === 'neg_half') {
      score = Math.max(0, score * 0.9 - 2);
    } else if (d < today) {
      score = score * 0.9;
    }
    d = addDays(d, 1);
    guard++;
  }

  return Math.round(Math.max(0, Math.min(100, score)));
};

export const getHabitIcon = (h: HabitItem): string => {
  if (h.icon) return h.icon;
  const lower = h.n.toLowerCase();
  if (lower.includes('sách') || lower.includes('đọc')) return '📖';
  if (lower.includes('thiền')) return '🧘';
  if (lower.includes('tập') || lower.includes('gym') || lower.includes('chạy')) return '🏃';
  if (lower.includes('nước')) return '💧';
  if (lower.includes('ngủ')) return '🌙';
  if (lower.includes('học') || lower.includes('english') || lower.includes('ielts')) return '🧠';
  if (lower.includes('viết') || lower.includes('nhật ký')) return '✍️';
  return '✨';
};

export const inferHabitArea = (h: HabitItem, areas: AreaItem[]): string => {
  if (h.area && areas.some((a) => a.id === h.area)) return h.area;
  const lower = h.n.toLowerCase();
  if (lower.includes('sách') || lower.includes('đọc') || lower.includes('học') || lower.includes('ielts')) {
    return areas.find((a) => a.id === 'learn')?.id || areas[0]?.id || 'work';
  }
  if (lower.includes('thiền') || lower.includes('tập') || lower.includes('gym') || lower.includes('nước') || lower.includes('ngủ')) {
    return areas.find((a) => a.id === 'health')?.id || areas[0]?.id || 'work';
  }
  if (lower.includes('tiền') || lower.includes('tiết kiệm') || lower.includes('chi tiêu')) {
    return areas.find((a) => a.id === 'money')?.id || areas[0]?.id || 'work';
  }
  return areas[0]?.id || 'work';
};

export const countDoneInYear = (h: HabitItem, year: number): number => {
  const prefix = `${year}-`;
  return Object.entries(h.log || {}).filter(
    ([d, v]) => d.startsWith(prefix) && isCompletionLike(h, v)
  ).length;
};

export const countPointsInYear = (h: HabitItem, year: number): number => {
  const prefix = `${year}-`;
  const total = Object.entries(h.log || {}).reduce((acc, [d, v]) => {
    if (!d.startsWith(prefix)) return acc;
    return acc + getLogPoints(h, v);
  }, 0);
  const rounded = Math.round(total * 10) / 10;
  return Object.is(rounded, -0) ? 0 : rounded;
};

export const daysInMonth = (year: number, monthIndex0: number): number =>
  new Date(year, monthIndex0 + 1, 0).getDate();
