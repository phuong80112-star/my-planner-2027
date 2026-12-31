export const CAL_COLORS_KEY = 'calendarEventColors';

export interface GoogleCalendarColor {
  id: string; // "1" .. "11"
  name: string;
  hex: string;
  darkText?: boolean;
}

export const GOOGLE_CALENDAR_COLORS: GoogleCalendarColor[] = [
  { id: '1', name: 'Lavender', hex: '#7986cb' },
  { id: '2', name: 'Sage', hex: '#33b679' },
  { id: '3', name: 'Grape', hex: '#8e24aa' },
  { id: '4', name: 'Flamingo', hex: '#e67c73' },
  { id: '5', name: 'Banana', hex: '#f6bf26', darkText: true },
  { id: '6', name: 'Tangerine', hex: '#f4511e' },
  { id: '7', name: 'Peacock', hex: '#039be5' },
  { id: '8', name: 'Graphite', hex: '#616161' },
  { id: '9', name: 'Blueberry', hex: '#3f51b5' },
  { id: '10', name: 'Basil', hex: '#0b8043' },
  { id: '11', name: 'Tomato', hex: '#d50000' },
];

const COLOR_BY_ID: Record<string, GoogleCalendarColor> = Object.fromEntries(
  GOOGLE_CALENDAR_COLORS.map((c) => [c.id, c])
);

export function isValidGoogleColorId(val: unknown): val is string {
  return typeof val === 'string' && Object.prototype.hasOwnProperty.call(COLOR_BY_ID, val);
}

export function isValidCalendarColor(val: unknown): val is string {
  if (typeof val !== 'string') return false;
  const s = val.trim();
  if (Object.prototype.hasOwnProperty.call(COLOR_BY_ID, s)) return true;
  return /^#[0-9a-fA-F]{3,8}$/.test(s);
}

export function getGoogleColorMeta(colorId?: string | null): GoogleCalendarColor | null {
  if (!colorId || !COLOR_BY_ID[colorId]) return null;
  return COLOR_BY_ID[colorId];
}

export function loadCalendarEventColors(): Record<string, string> {
  try {
    const raw = localStorage.getItem(CAL_COLORS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const out: Record<string, string> = {};
    Object.entries(parsed as Record<string, unknown>).forEach(([k, v]) => {
      if (k && isValidCalendarColor(v)) out[k] = v;
    });
    return out;
  } catch {
    return {};
  }
}

export function saveCalendarEventColors(map: Record<string, string>): void {
  try {
    const cleaned: Record<string, string> = {};
    for (const [k, v] of Object.entries(map || {})) {
      if (k && isValidCalendarColor(v)) {
        cleaned[k] = v;
      }
    }
    localStorage.setItem(CAL_COLORS_KEY, JSON.stringify(cleaned));
  } catch {
    // ignore storage quota errors
  }
}

export function getOverrideColorId(
  map: Record<string, string> | undefined,
  taskId?: string,
  gid?: string
): string | null {
  if (!map) return null;
  if (taskId && isValidGoogleColorId(map[taskId])) return map[taskId];
  if (gid && isValidGoogleColorId(map[gid])) return map[gid];
  return null;
}

export function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return hex;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

/**
 * Computes inline style for a Google Calendar colorId block so colors are vivid
 * and legible on both light and dark themes while keeping unsynced dashed borders visible.
 */
export function getCalendarColorInlineStyle(
  colorId: string,
  unsynced?: boolean
): { backgroundColor: string; color: string; borderColor: string } | undefined {
  const meta = getGoogleColorMeta(colorId);
  if (!meta) return undefined;
  return {
    backgroundColor: meta.hex,
    color: meta.darkText ? '#18181b' : '#ffffff',
    borderColor: unsynced ? '#fbbf24' : meta.hex,
  };
}
