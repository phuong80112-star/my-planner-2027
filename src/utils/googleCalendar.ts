import type { DailyTask, GoogleRawEvent } from '../types';
import { P2, addDays, dstr } from './date';

export const GSCOPE = 'https://www.googleapis.com/auth/calendar.events';
export const GTZ = 'Asia/Ho_Chi_Minh';
export const GAPI = 'https://www.googleapis.com/calendar/v3';
export const GK_CID = 'plos2027_gcid';
export const GK_CONN = 'plos2027_gconn';
export const GK_TOK = 'plos2027_gtok';
export const GK_AUTH = 'googleCalendarAuth';
export const GK_EVENTS_CACHE = 'plos2027_gevents_cache';
export const GK_LAST_SYNC = 'plos2027_glast';
export const GAUTH_CHANGE_EVENT = 'plos:gauth-change';

const MAX_CACHED_EVENTS = 600;

export interface GoogleCalendarAuth {
  accessToken: string;
  expiresAt: number;
  email: string;
}

export class GoogleAuthRequiredError extends Error {
  code = 'AUTH_REQUIRED';
  constructor(
    message = 'Phiên Google đã hết hạn — bấm "Google: Kết nối lại" để đồng bộ'
  ) {
    super(message);
    this.name = 'GoogleAuthRequiredError';
  }
}

interface TokenClient {
  requestAccessToken: (opts: { prompt: string; login_hint?: string }) => void;
}

interface TokenResponse {
  error?: string;
  error_description?: string;
  access_token: string;
  expires_in?: number | string;
}

interface GoogleError {
  type?: string;
}

declare global {
  interface Window {
    google?: {
      accounts?: {
        oauth2?: {
          initTokenClient: (cfg: {
            client_id: string;
            scope: string;
            callback: (r: TokenResponse) => void;
            error_callback: (e: GoogleError) => void;
          }) => TokenClient;
          revoke: (token: string, cb: () => void) => void;
        };
      };
    };
  }
}

interface EventsListPayload {
  summary?: string;
  items?: Array<
    GoogleRawEvent & {
      organizer?: { email?: string; self?: boolean };
      creator?: { email?: string; self?: boolean };
    }
  >;
}

let GTOK: string | null = null;
let GEXP = 0;
let GEMAIL = '';
let gClient: TokenClient | null = null;
let gRes: ((tok: string) => void) | null = null;
let gRej: ((err: Error) => void) | null = null;
let isRequestingGoogleToken = false;
let gInFlightAuth: Promise<string> | null = null;

function notifyGoogleAuthChange(): void {
  try {
    window.dispatchEvent(new Event(GAUTH_CHANGE_EVENT));
  } catch {
    // ignore outside browser
  }
}

export function getGoogleAuth(): GoogleCalendarAuth | null {
  try {
    const raw = localStorage.getItem(GK_AUTH);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<GoogleCalendarAuth> | null;
    if (!parsed || typeof parsed !== 'object') return null;
    return {
      accessToken: typeof parsed.accessToken === 'string' ? parsed.accessToken : '',
      expiresAt: typeof parsed.expiresAt === 'number' && Number.isFinite(parsed.expiresAt) ? parsed.expiresAt : 0,
      email: typeof parsed.email === 'string' ? parsed.email : '',
    };
  } catch {
    return null;
  }
}

function saveGoogleAuthRecord(accessToken: string, expiresAt: number, email?: string): void {
  const nextEmail = typeof email === 'string' ? email.trim() : GEMAIL;
  GEMAIL = nextEmail;
  const record: GoogleCalendarAuth = {
    accessToken,
    expiresAt,
    email: nextEmail,
  };
  try {
    localStorage.setItem(GK_AUTH, JSON.stringify(record));
    if (accessToken && expiresAt > Date.now()) {
      sessionStorage.setItem(GK_TOK, JSON.stringify({ t: accessToken, e: expiresAt }));
      localStorage.setItem(GK_CONN, '1');
    } else {
      sessionStorage.removeItem(GK_TOK);
    }
  } catch {
    // ignore
  }
}

function hydrateAuthFromStorage(): void {
  const saved = getGoogleAuth();
  if (saved) {
    if (saved.email) GEMAIL = saved.email;
    if (saved.accessToken && saved.expiresAt > Date.now()) {
      GTOK = saved.accessToken;
      GEXP = saved.expiresAt;
    } else {
      GTOK = null;
      GEXP = 0;
    }
    return;
  }
  // Legacy migration from sessionStorage[GK_TOK] without losing existing token
  try {
    const o = JSON.parse(sessionStorage.getItem(GK_TOK) || 'null') as {
      t: string;
      e: number;
    } | null;
    if (o && o.t && o.e > Date.now()) {
      GTOK = o.t;
      GEXP = o.e;
      saveGoogleAuthRecord(o.t, o.e, '');
    }
  } catch {
    // ignore
  }
}

hydrateAuthFromStorage();

export const getSavedGoogleEmail = (): string => {
  if (GEMAIL) return GEMAIL;
  const saved = getGoogleAuth();
  if (saved?.email) {
    GEMAIL = saved.email;
    return GEMAIL;
  }
  return '';
};

export const isGoogleTokenRequesting = (): boolean => isRequestingGoogleToken;

export function recordGoogleEmailFromEventsResponse(payload: unknown): void {
  if (!payload || typeof payload !== 'object') return;
  const data = payload as EventsListPayload;
  let found = '';
  if (typeof data.summary === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.summary.trim())) {
    found = data.summary.trim();
  }
  if (!found && Array.isArray(data.items)) {
    for (const ev of data.items) {
      if (ev?.organizer?.self && ev.organizer.email && ev.organizer.email.includes('@')) {
        found = ev.organizer.email.trim();
        break;
      }
      if (ev?.creator?.self && ev.creator.email && ev.creator.email.includes('@')) {
        found = ev.creator.email.trim();
        break;
      }
    }
  }
  if (!found || found === GEMAIL) return;
  GEMAIL = found;
  const current = getGoogleAuth();
  saveGoogleAuthRecord(
    GTOK ?? current?.accessToken ?? '',
    GEXP || current?.expiresAt || 0,
    found
  );
}

export function gInvalidateToken(): void {
  GTOK = null;
  GEXP = 0;
  const email = getSavedGoogleEmail();
  try {
    // Keep email for login_hint on manual reconnect; never erase cached events or GK_CONN
    saveGoogleAuthRecord('', 0, email);
  } catch {
    // ignore
  }
  notifyGoogleAuthChange();
}

export const gCid = (): string => {
  try {
    return localStorage.getItem(GK_CID) || '';
  } catch {
    return '';
  }
};

export const gSaveCidValue = (val: string): void => {
  try {
    localStorage.setItem(GK_CID, val.trim());
  } catch {
    // ignore
  }
  gClient = null;
};

export const gConnected = (): boolean => {
  try {
    return localStorage.getItem(GK_CONN) === '1' || getGoogleAuth() !== null;
  } catch {
    return false;
  }
};

export const gValid = (): boolean => {
  if (GTOK && Date.now() < GEXP) return true;
  const saved = getGoogleAuth();
  if (saved?.accessToken && Date.now() < saved.expiresAt) {
    GTOK = saved.accessToken;
    GEXP = saved.expiresAt;
    if (saved.email && !GEMAIL) GEMAIL = saved.email;
    return true;
  }
  if (GTOK && Date.now() >= GEXP) {
    GTOK = null;
    GEXP = 0;
  }
  return false;
};

export const gLastSyncAt = (): number => {
  try {
    return +(localStorage.getItem(GK_LAST_SYNC) || 0);
  } catch {
    return 0;
  }
};

export const gRecordLastSync = (): number => {
  const now = Date.now();
  try {
    localStorage.setItem(GK_LAST_SYNC, String(now));
  } catch {
    // ignore
  }
  return now;
};

export const formatSyncTime = (ts: number): string => {
  if (!ts) return '';
  const d = new Date(ts);
  return `${P2(d.getHours())}:${P2(d.getMinutes())}`;
};

export function gState() {
  const lastAt = gLastSyncAt();
  const timeStr = lastAt ? formatSyncTime(lastAt) : '';

  if (gValid()) {
    return {
      txt: timeStr ? `Đã đồng bộ ${timeStr}` : 'Đã kết nối',
      cls: 'border-emerald-300 text-emerald-700 bg-emerald-50 dark:bg-emerald-950 dark:text-emerald-300 dark:border-emerald-800',
      tc: 'text-emerald-600 dark:text-emerald-400',
      dot: '●',
      needsReconnect: false,
    };
  }
  if (gConnected()) {
    return {
      txt: 'Kết nối lại',
      cls: 'border-amber-300 text-amber-700 bg-amber-50 hover:bg-amber-100 dark:bg-amber-950 dark:text-amber-300 dark:border-amber-800',
      tc: 'text-amber-600 dark:text-amber-400',
      dot: '◐',
      needsReconnect: true,
    };
  }
  return {
    txt: 'Chưa kết nối',
    cls: 'border-zinc-200 dark:border-zinc-700 text-zinc-500',
    tc: 'text-zinc-500',
    dot: '○',
    needsReconnect: false,
  };
}

function gInit(): void {
  if (!gCid()) throw new Error('Chưa nhập Client ID (Cài đặt → Kết nối Google Calendar)');
  if (!window.google?.accounts?.oauth2) {
    throw new Error('Thư viện Google chưa tải xong — kiểm tra mạng rồi thử lại');
  }
  if (!gClient) {
    gClient = window.google.accounts.oauth2.initTokenClient({
      client_id: gCid(),
      scope: GSCOPE,
      callback: (r) => {
        isRequestingGoogleToken = false;
        gInFlightAuth = null;
        if (!gRes) return;
        const ok = gRes;
        const bad = gRej;
        gRes = null;
        gRej = null;
        if (r.error) {
          bad?.(new Error(r.error_description || r.error));
          return;
        }
        const expiresIn = Number(r.expires_in) || 3600;
        const expiresAt = Date.now() + Math.max(0, (expiresIn - 60) * 1000);
        GTOK = r.access_token;
        GEXP = expiresAt;
        saveGoogleAuthRecord(GTOK, GEXP, getSavedGoogleEmail());
        notifyGoogleAuthChange();
        ok(GTOK);
      },
      error_callback: (e) => {
        isRequestingGoogleToken = false;
        gInFlightAuth = null;
        if (!gRej) return;
        const bad = gRej;
        gRes = null;
        gRej = null;
        bad(
          new Error(
            e?.type === 'popup_closed'
              ? 'Bạn đã đóng cửa sổ đăng nhập Google'
              : `Không mở được cửa sổ đăng nhập Google (${e?.type || 'lỗi'})`
          )
        );
      },
    });
  }
}

/**
 * Must ONLY be called from an explicit user click handler (onClick).
 * Protected by isRequestingGoogleToken to prevent duplicate overlapping popups.
 */
export function gAuth(prompt = ''): Promise<string> {
  if (isRequestingGoogleToken && gInFlightAuth) {
    return gInFlightAuth;
  }
  const p = new Promise<string>((ok, bad) => {
    try {
      gInit();
    } catch (e) {
      isRequestingGoogleToken = false;
      gInFlightAuth = null;
      bad(e as Error);
      return;
    }
    isRequestingGoogleToken = true;
    gRes = ok;
    gRej = bad;
    const savedEmail = getSavedGoogleEmail();
    const opts: { prompt: string; login_hint?: string } = { prompt };
    if (savedEmail) {
      opts.login_hint = savedEmail;
    }
    try {
      gClient!.requestAccessToken(opts);
    } catch (e) {
      isRequestingGoogleToken = false;
      gInFlightAuth = null;
      gRes = null;
      gRej = null;
      bad(e as Error);
    }
  });
  gInFlightAuth = p;
  return p;
}

/**
 * Silent token getter: NEVER triggers a Google popup or calls requestAccessToken().
 */
export const gGetToken = async (): Promise<string> => {
  if (gValid() && GTOK) return GTOK;
  throw new GoogleAuthRequiredError();
};

/**
 * Fetch wrapper that NEVER triggers a Google popup.
 * On 401, invalidates the cached access token (preserving email) and returns the response.
 */
export async function gFetch(method: string, path: string, body?: unknown): Promise<Response> {
  const tok = await gGetToken();
  const headers: Record<string, string> = { Authorization: `Bearer ${tok}` };
  if (body) headers['Content-Type'] = 'application/json';
  const r = await fetch(GAPI + path, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  if (r.status === 401) {
    gInvalidateToken();
  }
  return r;
}

export async function gCreateEvent(d: DailyTask, colorId?: string): Promise<string> {
  const payload: Record<string, unknown> = {
    summary: d.t,
    start: { dateTime: `${d.date}T${d.start}:00`, timeZone: GTZ },
    end: { dateTime: `${d.date}T${d.end}:00`, timeZone: GTZ },
  };
  if (colorId && /^(?:[1-9]|1[01])$/.test(colorId)) {
    payload.colorId = colorId;
  }
  const r = await gFetch('POST', '/calendars/primary/events', payload);
  if (!r.ok) {
    let m = '';
    try {
      const errJson = (await r.json()) as { error?: { message?: string } };
      m = errJson.error?.message || '';
    } catch {
      // ignore
    }
    throw new Error(m || `HTTP ${r.status}`);
  }
  const j = (await r.json()) as { id: string };
  gRecordLastSync();
  return j.id;
}

export async function gPatchEventDate(d: DailyTask): Promise<void> {
  if (!d.googleEventId || !d.start || !d.end || !gValid()) return;
  try {
    const r = await gFetch(
      'PATCH',
      `/calendars/primary/events/${encodeURIComponent(d.googleEventId)}`,
      {
        start: { dateTime: `${d.date}T${d.start}:00`, timeZone: GTZ },
        end: { dateTime: `${d.date}T${d.end}:00`, timeZone: GTZ },
      }
    );
    if (r.ok) gRecordLastSync();
  } catch {
    // Non-blocking if offline or token expired
  }
}

export async function gPatchEventColor(
  eventId: string,
  colorId: string | null
): Promise<{ ok: boolean; status?: number }> {
  if (!eventId || !gValid()) return { ok: false };
  try {
    const body = {
      colorId: colorId && /^(?:[1-9]|1[01])$/.test(colorId) ? colorId : null,
    };
    const r = await gFetch(
      'PATCH',
      `/calendars/primary/events/${encodeURIComponent(eventId)}`,
      body
    );
    if (r.ok) {
      gRecordLastSync();
      return { ok: true, status: r.status };
    }
    return { ok: false, status: r.status };
  } catch {
    // Silently keep local color on read-only calendars, expired token, or offline mode
    return { ok: false };
  }
}

export async function gDeleteEvent(eid: string): Promise<boolean> {
  const r = await gFetch('DELETE', `/calendars/primary/events/${encodeURIComponent(eid)}`);
  if (r.ok || r.status === 404 || r.status === 410) {
    gRecordLastSync();
    return true;
  }
  throw new Error(`HTTP ${r.status}`);
}

export function gDisconnectClient(): void {
  try {
    if (GTOK && window.google?.accounts?.oauth2) {
      window.google.accounts.oauth2.revoke(GTOK, () => {});
    }
  } catch {
    // ignore
  }
  GTOK = null;
  GEXP = 0;
  GEMAIL = '';
  gClient = null;
  isRequestingGoogleToken = false;
  gInFlightAuth = null;
  try {
    sessionStorage.removeItem(GK_TOK);
    localStorage.removeItem(GK_AUTH);
    localStorage.removeItem(GK_CONN);
    localStorage.removeItem(GK_LAST_SYNC);
  } catch {
    // ignore
  }
  notifyGoogleAuthChange();
}

interface CachedGoogleBusyItem {
  id: string;
  startMinutes: number;
  endMinutes: number;
}

const gBusyByDateCache = new Map<string, CachedGoogleBusyItem[]>();
let gEventsCacheMap: Record<string, GoogleRawEvent> = {};

const getEventStartDateKey = (ev: GoogleRawEvent): string | null => {
  if (!ev.start) return null;
  if (ev.start.date && /^\d{4}-\d{2}-\d{2}$/.test(ev.start.date)) {
    return ev.start.date;
  }
  if (ev.start.dateTime) {
    const s = new Date(ev.start.dateTime);
    if (!Number.isNaN(s.getTime())) return dstr(s);
  }
  return null;
};

const eventOverlapsDateRange = (ev: GoogleRawEvent, fromDate: string, toDateExclusive: string): boolean => {
  if (ev.status === 'cancelled' || !ev.start) return false;
  if (ev.start.date) {
    const startDate = ev.start.date;
    const endDate = ev.end?.date || addDays(startDate, 1);
    return startDate < toDateExclusive && endDate > fromDate;
  }
  if (ev.start.dateTime) {
    const s = new Date(ev.start.dateTime);
    if (Number.isNaN(s.getTime())) return false;
    const en = new Date(ev.end?.dateTime || ev.start.dateTime);
    const rangeStart = new Date(`${fromDate}T00:00:00`).getTime();
    const rangeEnd = new Date(`${toDateExclusive}T00:00:00`).getTime();
    const evStart = s.getTime();
    const evEnd = !Number.isNaN(en.getTime()) && en.getTime() > evStart ? en.getTime() : evStart + 1800_000;
    return evStart < rangeEnd && evEnd > rangeStart;
  }
  return false;
};

const sortCachedEvents = (list: GoogleRawEvent[]): GoogleRawEvent[] =>
  [...list].sort((a, b) => {
    const ka = a.start?.dateTime || a.start?.date || '';
    const kb = b.start?.dateTime || b.start?.date || '';
    return ka.localeCompare(kb);
  });

const extractLocalDateAndMinuteIntervals = (
  ev: GoogleRawEvent
): { date: string; startMinutes: number; endMinutes: number } | null => {
  if (ev.status === 'cancelled' || !ev.start?.dateTime) return null;
  const s = new Date(ev.start.dateTime);
  if (Number.isNaN(s.getTime())) return null;
  const dateStr = dstr(s);
  const startMinutes = s.getHours() * 60 + s.getMinutes();
  const en = new Date(ev.end?.dateTime || ev.start.dateTime);
  let endMinutes =
    !Number.isNaN(en.getTime()) && dstr(en) === dateStr
      ? en.getHours() * 60 + en.getMinutes()
      : !Number.isNaN(en.getTime()) && en.getTime() > s.getTime()
        ? 24 * 60
        : startMinutes + 30;
  if (endMinutes <= startMinutes) {
    endMinutes = Math.min(24 * 60, startMinutes + 30);
  }
  return { date: dateStr, startMinutes, endMinutes };
};

function rebuildBusyCacheFromMap(): void {
  gBusyByDateCache.clear();
  Object.values(gEventsCacheMap).forEach((ev) => {
    const parsed = extractLocalDateAndMinuteIntervals(ev);
    if (!parsed) return;
    const arr = gBusyByDateCache.get(parsed.date) || [];
    arr.push({ id: ev.id, startMinutes: parsed.startMinutes, endMinutes: parsed.endMinutes });
    gBusyByDateCache.set(parsed.date, arr);
  });
}

function hydrateEventsCache(): void {
  try {
    const raw = localStorage.getItem(GK_EVENTS_CACHE);
    if (!raw) return;
    const parsed = JSON.parse(raw) as unknown;
    const map: Record<string, GoogleRawEvent> = {};
    if (Array.isArray(parsed)) {
      parsed.forEach((ev) => {
        if (ev && typeof ev === 'object' && typeof (ev as GoogleRawEvent).id === 'string') {
          map[(ev as GoogleRawEvent).id] = ev as GoogleRawEvent;
        }
      });
    } else if (parsed && typeof parsed === 'object') {
      const obj = parsed as { items?: Record<string, GoogleRawEvent> | GoogleRawEvent[] };
      if (Array.isArray(obj.items)) {
        obj.items.forEach((ev) => {
          if (ev?.id) map[ev.id] = ev;
        });
      } else if (obj.items && typeof obj.items === 'object') {
        Object.entries(obj.items).forEach(([k, ev]) => {
          if (ev && typeof ev === 'object' && ev.id) map[k] = ev;
        });
      }
    }
    gEventsCacheMap = map;
    rebuildBusyCacheFromMap();
  } catch {
    // ignore corrupted cache
  }
}

function persistEventsCache(): void {
  try {
    const entries = Object.values(gEventsCacheMap).filter((ev) => ev && ev.id && ev.status !== 'cancelled');
    const trimmed =
      entries.length > MAX_CACHED_EVENTS
        ? sortCachedEvents(entries).slice(entries.length - MAX_CACHED_EVENTS)
        : entries;
    const nextMap: Record<string, GoogleRawEvent> = {};
    trimmed.forEach((ev) => {
      nextMap[ev.id] = ev;
    });
    gEventsCacheMap = nextMap;
    localStorage.setItem(
      GK_EVENTS_CACHE,
      JSON.stringify({ updatedAt: Date.now(), items: gEventsCacheMap })
    );
  } catch {
    // ignore quota errors
  }
}

hydrateEventsCache();

export function getCachedGoogleEventsForDate(dateStr: string): GoogleRawEvent[] {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return [];
  const nextDate = addDays(dateStr, 1);
  return sortCachedEvents(
    Object.values(gEventsCacheMap).filter((ev) => eventOverlapsDateRange(ev, dateStr, nextDate))
  );
}

export function getCachedGoogleEventsForRange(
  fromDate: string,
  toDateExclusive: string
): GoogleRawEvent[] {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fromDate) || !/^\d{4}-\d{2}-\d{2}$/.test(toDateExclusive)) {
    return [];
  }
  return sortCachedEvents(
    Object.values(gEventsCacheMap).filter((ev) =>
      eventOverlapsDateRange(ev, fromDate, toDateExclusive)
    )
  );
}

export function cacheGoogleEventsForDate(dateStr: string, items: GoogleRawEvent[]): void {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return;
  const list: CachedGoogleBusyItem[] = [];
  const freshIds = new Set<string>();
  items.forEach((ev) => {
    if (!ev?.id) return;
    if (ev.status === 'cancelled') {
      delete gEventsCacheMap[ev.id];
      return;
    }
    freshIds.add(ev.id);
    gEventsCacheMap[ev.id] = ev;
    const parsed = extractLocalDateAndMinuteIntervals(ev);
    if (!parsed || parsed.date !== dateStr) return;
    list.push({ id: ev.id, startMinutes: parsed.startMinutes, endMinutes: parsed.endMinutes });
  });
  // Remove stale events that started strictly on dateStr and are no longer in the fresh API response
  Object.keys(gEventsCacheMap).forEach((id) => {
    if (freshIds.has(id)) return;
    const existing = gEventsCacheMap[id];
    if (existing && getEventStartDateKey(existing) === dateStr) {
      delete gEventsCacheMap[id];
    }
  });
  gBusyByDateCache.set(dateStr, list);
  persistEventsCache();
}

export function cacheGoogleEventsRange(
  items: GoogleRawEvent[],
  range?: { from: string; to: string }
): void {
  const grouped = new Map<string, CachedGoogleBusyItem[]>();
  const freshIds = new Set<string>();
  items.forEach((ev) => {
    if (!ev?.id) return;
    if (ev.status === 'cancelled') {
      delete gEventsCacheMap[ev.id];
      return;
    }
    freshIds.add(ev.id);
    gEventsCacheMap[ev.id] = ev;
    const parsed = extractLocalDateAndMinuteIntervals(ev);
    if (!parsed) return;
    const arr = grouped.get(parsed.date) || [];
    arr.push({ id: ev.id, startMinutes: parsed.startMinutes, endMinutes: parsed.endMinutes });
    grouped.set(parsed.date, arr);
  });
  if (range) {
    Object.keys(gEventsCacheMap).forEach((id) => {
      if (freshIds.has(id)) return;
      const existing = gEventsCacheMap[id];
      const sd = existing ? getEventStartDateKey(existing) : null;
      if (sd && sd >= range.from && sd < range.to) {
        delete gEventsCacheMap[id];
      }
    });
  }
  grouped.forEach((arr, dateStr) => {
    gBusyByDateCache.set(dateStr, arr);
  });
  persistEventsCache();
}

export function getCachedGoogleBusyIntervals(
  dateStr: string,
  linkedGoogleEventIds?: Set<string>
): Array<[number, number]> {
  const list = gBusyByDateCache.get(dateStr);
  if (!list || list.length === 0) return [];
  const out: Array<[number, number]> = [];
  list.forEach((item) => {
    if (linkedGoogleEventIds && linkedGoogleEventIds.has(item.id)) return;
    out.push([item.startMinutes, item.endMinutes]);
  });
  return out;
}
