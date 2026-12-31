import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { CalendarMergedItem, GoogleRawEvent, StoreState } from '../types';
import { P2, T0, addDays, dm, dstr, mon } from '../utils/date';
import { COL, getArea } from '../utils/storage';
import {
  cacheGoogleEventsRange,
  gAuth,
  gCid,
  gConnected,
  gFetch,
  gRecordLastSync,
  gValid,
  getCachedGoogleEventsForRange,
  recordGoogleEmailFromEventsResponse,
} from '../utils/googleCalendar';
import { AreaBadge, GooglePill } from './UiShared';
import { getDayDensity } from '../utils/planningExtras';
import {
  GOOGLE_CALENDAR_COLORS,
  getCalendarColorInlineStyle,
  getGoogleColorMeta,
  getOverrideColorId,
  isValidGoogleColorId,
} from '../utils/calendarColors';

interface CalendarViewProps {
  store: StoreState;
  gStatusTick: number;
  eventColors: Record<string, string>;
  onSetEventColor: (
    keys: { taskId?: string; gid?: string },
    colorId: string | null,
    isGoogleSynced: boolean
  ) => void;
  onOpenSettings: () => void;
  onConnectGoogle: (cid: string) => void;
  onReconnectGoogle?: () => void;
  onSyncAllPending: () => Promise<{ pushed: number; total: number }>;
  onSyncStatusUpdate?: () => void;
  onAddTimedTask?: (payload: {
    date: string;
    start: string;
    end: string;
    title: string;
    areaId: string;
    mit: boolean;
    colorId?: string | null;
  }) => void;
  onToast: (msg: string) => void;
}

const CPX = 52;
const DN = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
const GCOL =
  'bg-indigo-50 text-indigo-700 ring-1 ring-inset ring-indigo-200 dark:bg-indigo-500/15 dark:text-indigo-200 dark:ring-indigo-500/30';

const cSort = (a: CalendarMergedItem, b: CalendarMergedItem) =>
  (b.allDay ? 1 : 0) - (a.allDay ? 1 : 0) || (a.start || '').localeCompare(b.start || '');

function computeLanes(list: CalendarMergedItem[]): CalendarMergedItem[] {
  const sorted = [...list].sort((a, b) => (a.sm || 0) - (b.sm || 0) || (b.em || 0) - (a.em || 0));
  const out: CalendarMergedItem[] = [];
  let cl: CalendarMergedItem[] = [];
  let cEnd = 0;

  const flush = () => {
    const cols: number[] = [];
    cl.forEach((it) => {
      let c = cols.findIndex((e) => e <= (it.sm || 0));
      if (c < 0) {
        c = cols.length;
        cols.push(0);
      }
      cols[c] = it.em || 0;
      it.col = c;
    });
    cl.forEach((it) => {
      it.n = cols.length;
    });
    out.push(...cl);
    cl = [];
  };

  sorted.forEach((it) => {
    if (cl.length && (it.sm || 0) >= cEnd) {
      flush();
      cEnd = 0;
    }
    cl.push(it);
    cEnd = Math.max(cEnd, it.em || 0);
  });
  if (cl.length) flush();
  return out;
}

export const CalendarView: React.FC<CalendarViewProps> = ({
  store,
  gStatusTick,
  eventColors,
  onSetEventColor,
  onOpenSettings,
  onConnectGoogle,
  onReconnectGoogle,
  onSyncAllPending,
  onSyncStatusUpdate,
  onAddTimedTask,
  onToast,
}) => {
  const [cv, setCv] = useState<'week' | 'month'>('week');
  const [cd, setCd] = useState<string>(() => dstr());
  const [evItems, setEvItems] = useState<GoogleRawEvent[]>(() => {
    const s = mon(dstr());
    return getCachedGoogleEventsForRange(s, addDays(s, 7));
  });
  const [evLoading, setEvLoading] = useState(false);
  const [evErr, setEvErr] = useState('');
  const [evAt, setEvAt] = useState(0);
  const [loadedKey, setLoadedKey] = useState('');
  const [cidInput, setCidInput] = useState(() => {
    try {
      return localStorage.getItem('plos2027_gcid') || '';
    } catch {
      return '';
    }
  });
  const [selectedEvent, setSelectedEvent] = useState<CalendarMergedItem | null>(null);
  const [quickAdd, setQuickAdd] = useState<{
    date: string;
    start: string;
    end: string;
    title: string;
    areaId: string;
    mit: boolean;
    colorId: string | null;
  } | null>(null);
  const [hoverSlot, setHoverSlot] = useState<{ date: string; startM: number } | null>(null);

  const calBodyRef = useRef<HTMLDivElement | null>(null);
  const prevKeyRef = useRef('');
  const quickTitleRef = useRef<HTMLInputElement | null>(null);

  const minToHm = (m: number) => `${P2(Math.floor(m / 60))}:${P2(m % 60)}`;

  const openQuickAdd = (date: string, startM: number) => {
    if (!onAddTimedTask) return;
    const clampedStart = Math.max(0, Math.min(23 * 60 + 30, startM));
    const endM = Math.min(23 * 60 + 59, clampedStart + 60);
    setQuickAdd({
      date,
      start: minToHm(clampedStart),
      end: minToHm(endM),
      title: '',
      areaId: store.areas[0]?.id || '',
      mit: false,
      colorId: null,
    });
  };

  useEffect(() => {
    if (quickAdd) {
      window.setTimeout(() => quickTitleRef.current?.focus(), 0);
    }
  }, [quickAdd !== null]); // eslint-disable-line react-hooks/exhaustive-deps

  const submitQuickAdd = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!quickAdd || !onAddTimedTask) return;
    const title = quickAdd.title.trim();
    if (!title) {
      onToast('Nhập tên công việc trước khi lưu');
      quickTitleRef.current?.focus();
      return;
    }
    if (!quickAdd.start || !quickAdd.end) {
      onToast('Chọn đầy đủ giờ bắt đầu và kết thúc');
      return;
    }
    if (quickAdd.end <= quickAdd.start) {
      onToast('Giờ kết thúc phải sau giờ bắt đầu');
      return;
    }
    onAddTimedTask({
      date: quickAdd.date,
      start: quickAdd.start,
      end: quickAdd.end,
      title,
      areaId: quickAdd.areaId || store.areas[0]?.id || '',
      mit: quickAdd.mit,
      colorId: quickAdd.colorId,
    });
    setQuickAdd(null);
  };

  const range = useMemo(() => {
    if (cv === 'week') {
      const s = mon(cd);
      return { from: s, to: addDays(s, 7) };
    }
    const s = mon(`${cd.slice(0, 8)}01`);
    return { from: s, to: addDays(s, 42) };
  }, [cv, cd]);

  const rangeKey = `${cv}${range.from}${range.to}`;
  const conn = gValid() || gConnected();

  const loadCalendar = async (force = false) => {
    const cached = getCachedGoogleEventsForRange(range.from, range.to);
    if (prevKeyRef.current !== rangeKey || cached.length > 0 || !gValid()) {
      setEvItems(cached);
    }
    prevKeyRef.current = rangeKey;

    // Strictly skip network fetch when token is missing or expired (NEVER auto-open popup)
    if (!gValid()) {
      setEvErr('');
      setEvLoading(false);
      return;
    }

    if (!force && loadedKey === rangeKey) return;
    setLoadedKey(rangeKey);
    setEvLoading(true);
    setEvErr('');
    try {
      const q = `?singleEvents=true&orderBy=startTime&maxResults=250&timeMin=${encodeURIComponent(
        new Date(`${range.from}T00:00:00`).toISOString()
      )}&timeMax=${encodeURIComponent(new Date(`${range.to}T00:00:00`).toISOString())}`;
      const res = await gFetch('GET', `/calendars/primary/events${q}`);
      if (res.status === 401) {
        onSyncStatusUpdate?.();
        setEvErr('');
        return;
      }
      if (!res.ok) {
        let m = '';
        try {
          const j = (await res.json()) as { error?: { message?: string } };
          m = j.error?.message || '';
        } catch {
          // ignore
        }
        throw new Error(m || `HTTP ${res.status}`);
      }
      const j = (await res.json()) as { items?: GoogleRawEvent[] };
      if (prevKeyRef.current !== rangeKey) return;
      recordGoogleEmailFromEventsResponse(j);
      const loadedItems = j.items || [];
      cacheGoogleEventsRange(loadedItems, range);
      setEvItems(loadedItems);
      setEvAt(Date.now());
      gRecordLastSync();
      onSyncStatusUpdate?.();
    } catch (e) {
      if (prevKeyRef.current !== rangeKey) return;
      if ((e as { code?: string })?.code === 'AUTH_REQUIRED') {
        setEvErr('');
        onSyncStatusUpdate?.();
        return;
      }
      // Keep cached Google events visible on error/offline
      setEvErr((e as Error).message);
    } finally {
      setEvLoading(false);
    }
  };

  useEffect(() => {
    void loadCalendar(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rangeKey, gStatusTick]);

  const handleSyncNow = async () => {
    if (!gCid()) {
      onToast('Hãy kết nối Google Calendar trước');
      return;
    }
    if (!gValid()) {
      try {
        await gAuth('');
        onSyncStatusUpdate?.();
      } catch (e) {
        onToast(`⚠️ ${(e as Error).message}`);
        return;
      }
    }
    const res = await onSyncAllPending();
    await loadCalendar(true);
    onToast(
      res.total > 0
        ? `Đã đẩy ${res.pushed}/${res.total} việc chưa đồng bộ · lịch đã làm mới`
        : 'Đã làm mới lịch'
    );
  };

  const byDate = useMemo(() => {
    const by: Record<string, CalendarMergedItem[]> = {};
    const add = (d: string, it: CalendarMergedItem) => {
      (by[d] = by[d] || []).push(it);
    };
    const appMap: Record<string, StoreState['daily'][number]> = {};
    const seen = new Set<string>();
    store.daily.forEach((d) => {
      if (d.googleEventId) appMap[d.googleEventId] = d;
    });

    evItems.forEach((e) => {
      if (e.status === 'cancelled' || !e.start) return;
      const lt = appMap[e.id];
      if (lt) seen.add(e.id);
      const base = {
        t: (lt ? lt.t : e.summary) || '(Không có tiêu đề)',
        app: !!lt,
        area: lt ? lt.area : '',
        done: lt ? lt.done : false,
        link: e.htmlLink || '',
        loc: e.location || '',
        gid: e.id,
        taskId: lt ? lt.id : undefined,
        colorId: e.colorId || undefined,
      };
      if (e.start.date) {
        let d = e.start.date;
        const end = (e.end && e.end.date) || addDays(d, 1);
        for (let i = 0; d < end && i < 40; i++) {
          add(d, { ...base, allDay: true, date: d });
          d = addDays(d, 1);
        }
      } else if (e.start.dateTime) {
        const s = new Date(e.start.dateTime);
        const en = new Date((e.end && e.end.dateTime) || e.start.dateTime);
        const d = dstr(s);
        const hm = (x: Date) => `${P2(x.getHours())}:${P2(x.getMinutes())}`;
        add(d, {
          ...base,
          allDay: false,
          date: d,
          start: hm(s),
          end: dstr(en) === d ? hm(en) : '23:59',
        });
      }
    });

    store.daily.forEach((d) => {
      if (!d.start || (d.googleEventId && seen.has(d.googleEventId))) return;
      add(d.date, {
        t: d.t,
        app: true,
        area: d.area,
        done: d.done,
        allDay: false,
        date: d.date,
        start: d.start,
        end: d.end || d.start,
        unsynced: !d.googleEventId,
        gid: d.googleEventId || '',
        taskId: d.id,
        colorId: undefined,
        link: '',
        loc: '',
      });
    });
    return by;
  }, [evItems, store.daily]);

  // Priority: (1) calendarEventColors override -> (2) Google Calendar colorId -> (3) Area color / GCOL
  const resolveColorId = (it: CalendarMergedItem): string | null => {
    const override = getOverrideColorId(eventColors, it.taskId, it.gid);
    if (override) return override;
    if (it.colorId && isValidGoogleColorId(it.colorId)) return it.colorId;
    return null;
  };

  const evCls = (it: CalendarMergedItem) =>
    it.app ? COL[getArea(store.areas, it.area).c] || COL.blue : GCOL;

  const renderColorPicker = (
    selectedId: string | null,
    onPick: (colorId: string | null) => void,
    defaultLabel = 'Mặc định theo lĩnh vực'
  ) => {
    const selectedMeta = getGoogleColorMeta(selectedId);
    return (
      <div>
        <div className="flex items-center justify-between gap-2 mb-1.5">
          <span className="text-[11px] text-zinc-500">
            Màu hiển thị{selectedMeta ? `: ${selectedMeta.name}` : ` (${defaultLabel})`}
          </span>
          <button
            type="button"
            onClick={() => onPick(null)}
            className={`text-[11px] px-2 py-0.5 rounded-md border transition cursor-pointer ${
              !selectedId
                ? 'border-zinc-800 dark:border-zinc-200 bg-zinc-100 dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 font-medium'
                : 'border-zinc-200 dark:border-zinc-700 text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200'
            }`}
          >
            {defaultLabel}
          </button>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {GOOGLE_CALENDAR_COLORS.map((c) => {
            const active = selectedId === c.id;
            return (
              <button
                key={c.id}
                type="button"
                title={`${c.name} (${c.hex})`}
                aria-label={`Chọn màu ${c.name}`}
                onClick={() => onPick(c.id)}
                style={{ backgroundColor: c.hex }}
                className={`w-5 h-5 rounded-full cursor-pointer transition flex items-center justify-center text-[10px] font-bold ${
                  c.darkText ? 'text-zinc-900' : 'text-white'
                } ${
                  active
                    ? 'ring-2 ring-offset-2 ring-zinc-800 dark:ring-white dark:ring-offset-zinc-900 scale-110'
                    : 'hover:scale-110 opacity-90 hover:opacity-100'
                }`}
              >
                {active ? '✓' : ''}
              </button>
            );
          })}
        </div>
      </div>
    );
  };

  const today = T0();
  const title =
    cv === 'week'
      ? `Tuần ${dm(range.from)} – ${dm(addDays(range.from, 6))} · ${addDays(range.from, 6).slice(0, 4)}`
      : `Tháng ${+cd.slice(5, 7)} / ${cd.slice(0, 4)}`;

  const nav = (n: number) => {
    if (cv === 'week') setCd((prev) => addDays(prev, 7 * n));
    else {
      const d = new Date(`${cd.slice(0, 8)}01T00:00:00`);
      d.setMonth(d.getMonth() + n);
      setCd(dstr(d));
    }
  };

  // Week grid math
  const weekDays = useMemo(
    () => Array.from({ length: 7 }, (_, i) => addDays(range.from, i)),
    [range.from]
  );

  const { minH, maxH, calAuto } = useMemo(() => {
    let mn = 7;
    let mx = 21;
    weekDays.forEach((d) =>
      (byDate[d] || []).forEach((it) => {
        if (it.allDay || !it.start || !it.end) return;
        it.sm = +it.start.slice(0, 2) * 60 + +it.start.slice(3, 5);
        it.em = Math.max(+it.end.slice(0, 2) * 60 + +it.end.slice(3, 5), it.sm + 30);
        mn = Math.min(mn, Math.floor(it.sm / 60));
        mx = Math.max(mx, Math.min(24, Math.ceil(it.em / 60)));
      })
    );
    const nd = new Date();
    const auto = Math.max(
      0,
      ((weekDays.includes(today) ? Math.max(mn, nd.getHours() - 1) : Math.max(mn, 8)) - mn) * CPX
    );
    return { minH: mn, maxH: mx, calAuto: auto };
  }, [weekDays, byDate, today]);

  useEffect(() => {
    if (cv === 'week' && calBodyRef.current) {
      calBodyRef.current.scrollTop = calAuto;
    }
  }, [cv, calAuto]);

  const atDate = evAt ? new Date(evAt) : null;
  const nd = new Date();
  const nowM = nd.getHours() * 60 + nd.getMinutes();

  const renderChip = (it: CalendarMergedItem, idx: number) => {
    const cid = resolveColorId(it);
    const colStyle = cid ? getCalendarColorInlineStyle(cid, it.unsynced) : undefined;
    return (
      <button
        key={`${it.gid || it.taskId}-${it.date}-${it.start || 'all'}-${idx}`}
        onClick={(e) => {
          e.stopPropagation();
          setSelectedEvent(it);
        }}
        style={colStyle}
        className={`block w-full text-left truncate text-[11px] leading-5 px-1.5 rounded-md cursor-pointer ${
          cid ? '' : evCls(it)
        } ${it.done ? 'line-through opacity-60' : ''} ${
          it.unsynced ? 'border border-dashed border-amber-400' : ''
        }`}
      >
        {!it.allDay && <b className="font-semibold tabular-nums">{it.start} </b>}
        {it.t}
      </button>
    );
  };

  return (
    <div>
      <h1 className="page-title text-2xl font-semibold font-serif italic text-zinc-900 dark:text-zinc-100 mb-3">Calendar</h1>

      <div className="flex flex-wrap items-center gap-2 mb-3">
        <button className="btn" onClick={() => nav(-1)}>
          ◀
        </button>
        <button className="btn" onClick={() => nav(1)}>
          ▶
        </button>
        <button className="btn" onClick={() => setCd(dstr())}>
          Hôm nay
        </button>
        <span className="text-lg font-semibold ml-1">{title}</span>
        <div className="inline-flex p-0.5 rounded-xl bg-zinc-100 dark:bg-zinc-800 ml-2">
          <button
            onClick={() => setCv('week')}
            className={`px-3 py-1 rounded-lg text-sm transition cursor-pointer ${
              cv === 'week'
                ? 'bg-white dark:bg-zinc-700 shadow-sm font-medium'
                : 'text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-100'
            }`}
          >
            Tuần
          </button>
          <button
            onClick={() => setCv('month')}
            className={`px-3 py-1 rounded-lg text-sm transition cursor-pointer ${
              cv === 'month'
                ? 'bg-white dark:bg-zinc-700 shadow-sm font-medium'
                : 'text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-100'
            }`}
          >
            Tháng
          </button>
        </div>

        <span className="flex flex-wrap items-center gap-2 ml-auto">
          <GooglePill
            onClick={onOpenSettings}
            onReconnect={onReconnectGoogle}
            tick={gStatusTick}
          />
          {atDate && (
            <span className="text-xs text-zinc-400 tabular-nums">
              Cập nhật {P2(atDate.getHours())}:{P2(atDate.getMinutes())}
            </span>
          )}
          <button className="btn-p" onClick={handleSyncNow} disabled={evLoading}>
            {evLoading ? 'Đang tải…' : '⟳ Làm mới / Đồng bộ ngay'}
          </button>
        </span>
      </div>

      {!conn && (
        <div className="card mb-3 bg-gradient-to-br from-indigo-50 to-white dark:from-indigo-500/10 dark:to-zinc-900">
          <div className="flex flex-wrap items-start gap-4">
            <div className="flex-1 min-w-[260px]">
              <div className="font-semibold mb-1">
                Kết nối Google Calendar để xem lịch của bạn tại đây
              </div>
              <ol className="text-sm text-zinc-500 list-decimal pl-5 space-y-0.5">
                <li>
                  Tạo OAuth Client ID (Web application) trong Google Cloud Console và bật Google
                  Calendar API.
                </li>
                <li>
                  Thêm <b>Authorized JavaScript origins</b> phù hợp với URL hiện tại của bạn.
                </li>
                <li>
                  Dán Client ID vào ô bên cạnh rồi bấm kết nối. Trong lúc chưa kết nối, lịch chỉ hiện
                  các Daily Task có giờ của app.
                </li>
              </ol>
            </div>
            <div className="w-full md:w-80 space-y-2">
              <input
                className="inp"
                placeholder="Google OAuth Client ID"
                value={cidInput}
                onChange={(e) => setCidInput(e.target.value)}
              />
              <button className="btn-p w-full" onClick={() => onConnectGoogle(cidInput)}>
                Đăng nhập / Kết nối Google
              </button>
            </div>
          </div>
        </div>
      )}

      {evErr && (
        <div className="card mb-3 !border-red-200 text-sm text-red-600 flex flex-wrap items-center gap-2">
          <span>⚠️ Không tải được lịch: {evErr}</span>
          <span className="flex-1" />
          <button className="btn" onClick={() => loadCalendar(true)}>
            Thử lại
          </button>
          <button className="btn" onClick={() => onConnectGoogle(cidInput)}>
            Đăng nhập lại
          </button>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-4 text-xs text-zinc-500 mb-2">
        <span>
          <i className="inline-block w-2.5 h-2.5 rounded bg-indigo-400 mr-1 align-middle" />
          Google Calendar
        </span>
        <span>
          <i className="inline-block w-2.5 h-2.5 rounded bg-gradient-to-tr from-blue-500 via-emerald-400 to-violet-500 mr-1 align-middle" />
          Task từ app (màu theo lĩnh vực / tùy chỉnh)
        </span>
        <span>▭ nét đứt vàng = chưa đồng bộ</span>
        {onAddTimedTask && (
          <span className="ml-auto text-indigo-600 dark:text-indigo-300 font-medium">
            + Nhấn vào ô trống để thêm nhanh việc có khung giờ
          </span>
        )}
      </div>

      {cv === 'week' ? (
        <div className="card !p-0 overflow-hidden">
          <div className="overflow-x-auto">
            <div className="min-w-[760px]">
              <div
                className="grid border-b border-zinc-200/70 dark:border-zinc-800"
                style={{ gridTemplateColumns: '52px repeat(7,minmax(0,1fr))' }}
              >
                <div />
                {weekDays.map((d, i) => (
                  <div
                    key={d}
                    className="py-2 text-center border-l border-zinc-200/70 dark:border-zinc-800"
                  >
                    <div
                      className={`text-[11px] ${
                        d === today ? 'text-indigo-600 dark:text-indigo-300 font-semibold' : 'text-zinc-500'
                      }`}
                    >
                      {DN[i]}
                    </div>
                    <button
                      onClick={() => {
                        setCd(d);
                        setCv('week');
                      }}
                      className={`mt-0.5 w-8 h-8 rounded-full text-sm cursor-pointer tabular-nums ${
                        d === today
                          ? 'bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-md'
                          : 'text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                      }`}
                    >
                      {+d.slice(8)}
                    </button>
                  </div>
                ))}
              </div>

              {weekDays.some((d) => (byDate[d] || []).some((x) => x.allDay)) && (
                <div
                  className="grid border-b border-zinc-200/70 dark:border-zinc-800"
                  style={{ gridTemplateColumns: '52px repeat(7,minmax(0,1fr))' }}
                >
                  <div className="text-[10px] text-zinc-400 text-right pr-2 pt-1.5">cả ngày</div>
                  {weekDays.map((d) => (
                    <div
                      key={d}
                      className="border-l border-zinc-200/70 dark:border-zinc-800 p-1 space-y-0.5 min-w-0"
                    >
                      {(byDate[d] || []).filter((x) => x.allDay).map(renderChip)}
                    </div>
                  ))}
                </div>
              )}

              <div ref={calBodyRef} className="overflow-y-auto max-h-[66vh]">
                <div
                  className="grid pt-2"
                  style={{ gridTemplateColumns: '52px repeat(7,minmax(0,1fr))' }}
                >
                  <div>
                    {Array.from({ length: maxH - minH }, (_, i) => (
                      <div
                        key={i}
                        style={{ height: `${CPX}px` }}
                        className="text-[10px] text-zinc-400 text-right pr-2 font-mono tabular-nums"
                      >
                        <span className="relative -top-1.5">{P2(minH + i)}:00</span>
                      </div>
                    ))}
                  </div>
                  {weekDays.map((d) => {
                    const evs = computeLanes((byDate[d] || []).filter((x) => !x.allDay));
                    const isHovering = hoverSlot?.date === d;
                    const slotTop = isHovering
                      ? ((hoverSlot.startM - minH * 60) * CPX) / 60
                      : 0;
                    const calcStartM = (e: React.MouseEvent<HTMLDivElement>) => {
                      const rect = e.currentTarget.getBoundingClientRect();
                      const relY = Math.max(0, Math.min(rect.height - 1, e.clientY - rect.top));
                      const rawMin = minH * 60 + (relY / CPX) * 60;
                      return Math.max(minH * 60, Math.min(maxH * 60 - 30, Math.floor(rawMin / 30) * 30));
                    };
                    return (
                      <div
                        key={d}
                        className={`relative border-l border-zinc-200/70 dark:border-zinc-800 ${
                          d === today ? 'bg-indigo-50/40 dark:bg-indigo-500/5' : ''
                        } ${onAddTimedTask ? 'cursor-crosshair' : ''}`}
                        style={{
                          height: `${(maxH - minH) * CPX}px`,
                          backgroundImage: `repeating-linear-gradient(to bottom,transparent 0,transparent ${
                            CPX - 1
                          }px,rgba(148,163,184,.22) ${CPX - 1}px,rgba(148,163,184,.22) ${CPX}px)`,
                        }}
                        onMouseMove={(e) => {
                          if (!onAddTimedTask) return;
                          if ((e.target as HTMLElement).closest('button')) {
                            if (hoverSlot) setHoverSlot(null);
                            return;
                          }
                          const startM = calcStartM(e);
                          if (!hoverSlot || hoverSlot.date !== d || hoverSlot.startM !== startM) {
                            setHoverSlot({ date: d, startM });
                          }
                        }}
                        onMouseLeave={() => {
                          if (hoverSlot?.date === d) setHoverSlot(null);
                        }}
                        onClick={(e) => {
                          if (!onAddTimedTask) return;
                          if ((e.target as HTMLElement).closest('button')) return;
                          openQuickAdd(d, calcStartM(e));
                        }}
                      >
                        {onAddTimedTask && isHovering && (
                          <div
                            className="absolute left-0.5 right-0.5 rounded-md bg-indigo-500/12 border border-dashed border-indigo-400/70 pointer-events-none px-1.5 flex items-center text-[10px] font-semibold text-indigo-600 dark:text-indigo-300 tabular-nums"
                            style={{
                              top: `${slotTop}px`,
                              height: `${CPX / 2}px`,
                            }}
                          >
                            + {minToHm(hoverSlot.startM)}
                          </div>
                        )}
                        {evs.map((it, idx) => {
                          const top = ((it.sm || 0) - minH * 60) * CPX / 60;
                          const hh = Math.max(22, ((it.em || 0) - (it.sm || 0)) * CPX / 60 - 2);
                          const cid = resolveColorId(it);
                          const colStyle = cid ? getCalendarColorInlineStyle(cid, it.unsynced) : undefined;
                          return (
                            <button
                              key={`${it.gid || it.taskId}-${idx}`}
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedEvent(it);
                              }}
                              className={`absolute overflow-hidden text-left rounded-lg px-1.5 py-0.5 text-[11px] leading-tight shadow-sm hover:shadow-md hover:z-20 transition cursor-pointer ${
                                cid ? '' : evCls(it)
                              } ${it.done ? 'line-through opacity-60' : ''} ${
                                it.unsynced ? 'border border-dashed border-amber-400' : ''
                              }`}
                              style={{
                                top: `${top}px`,
                                height: `${hh}px`,
                                left: `calc(${((it.col || 0) / (it.n || 1)) * 100}% + 2px)`,
                                width: `calc(${100 / (it.n || 1)}% - 4px)`,
                                ...colStyle,
                              }}
                            >
                              {hh >= 36 ? (
                                <>
                                  <div className="font-semibold tabular-nums">
                                    {it.start} - {it.end}
                                  </div>
                                  <div className="truncate">{it.t}</div>
                                </>
                              ) : (
                                <div className="truncate">
                                  <b className="tabular-nums">{it.start}</b> {it.t}
                                </div>
                              )}
                            </button>
                          );
                        })}
                        {d === today && nowM >= minH * 60 && nowM <= maxH * 60 && (
                          <div
                            className="absolute left-0 right-0 h-px bg-rose-400 z-10 pointer-events-none"
                            style={{ top: `${((nowM - minH * 60) * CPX) / 60}px` }}
                          >
                            <span className="absolute -left-1 -top-1 w-2 h-2 rounded-full bg-rose-400" />
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="card !p-0 overflow-x-auto">
          <div className="min-w-[680px]">
            <div className="grid grid-cols-7 text-center text-xs text-zinc-500 py-2 border-b border-zinc-200/70 dark:border-zinc-800">
              {DN.map((x) => (
                <div key={x}>{x}</div>
              ))}
            </div>
            <div className="grid grid-cols-7">
              {Array.from({ length: 42 }, (_, i) => {
                const d = addDays(range.from, i);
                const list = (byDate[d] || []).slice().sort(cSort);
                const inM = d.slice(5, 7) === cd.slice(5, 7);
                const dens = getDayDensity(store, d);
                return (
                  <div
                    key={d}
                    onClick={(e) => {
                      if (!onAddTimedTask) return;
                      if ((e.target as HTMLElement).closest('button')) return;
                      openQuickAdd(d, 9 * 60);
                    }}
                    className={`group min-h-[108px] p-1.5 border-b border-r border-zinc-200/70 dark:border-zinc-800 min-w-0 ${
                      inM ? '' : 'bg-zinc-50/70 dark:bg-zinc-950/40'
                    } ${onAddTimedTask ? 'cursor-pointer hover:bg-indigo-50/30 dark:hover:bg-indigo-500/5 transition-colors' : ''}`}
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            setCd(d);
                            setCv('week');
                          }}
                          className={`w-6 h-6 rounded-full text-xs cursor-pointer tabular-nums ${
                            d === today
                              ? 'bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow'
                              : inM
                                ? 'text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                                : 'text-zinc-400'
                          }`}
                        >
                          {+d.slice(8)}
                        </button>
                        {(dens.tasksTotal > 0 || dens.level > 0) && (
                          <span
                            title={dens.label}
                            className={`w-2 h-2 rounded-full shrink-0 ${dens.dotClass}`}
                          />
                        )}
                      </div>
                      {onAddTimedTask && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            openQuickAdd(d, 9 * 60);
                          }}
                          title="Thêm việc có giờ vào ngày này"
                          className="opacity-0 group-hover:opacity-100 w-5 h-5 rounded-md text-xs text-indigo-600 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-500/20 flex items-center justify-center transition cursor-pointer"
                        >
                          +
                        </button>
                      )}
                    </div>
                    <div className="mt-1 space-y-0.5">
                      {list.slice(0, 3).map(renderChip)}
                      {list.length > 3 && (
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            setCd(d);
                            setCv('week');
                          }}
                          className="text-[11px] text-zinc-500 hover:text-indigo-600 px-1 cursor-pointer"
                        >
                          +{list.length - 3} nữa
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {selectedEvent && (
        <div
          className="fixed inset-0 z-30 bg-slate-900/40 backdrop-blur-sm flex items-start justify-center p-4 pt-16"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSelectedEvent(null);
          }}
        >
          <div className="card w-full max-w-md max-h-[80vh] overflow-auto">
            <div className="lbl">{selectedEvent.app ? 'Task từ app' : 'Google Calendar'}</div>
            <div className="text-lg font-semibold mb-1 break-words">{selectedEvent.t}</div>
            <div className="text-sm text-zinc-500 mb-3">
              📅 {dm(selectedEvent.date)}/{selectedEvent.date.slice(0, 4)} ·{' '}
              {selectedEvent.allDay ? 'Cả ngày' : `🕒 ${selectedEvent.start} - ${selectedEvent.end}`}
            </div>
            {selectedEvent.loc && <div className="text-sm mb-2">📍 {selectedEvent.loc}</div>}
            {selectedEvent.app && (
              <div className="mb-2 flex items-center gap-2">
                <AreaBadge areas={store.areas} areaId={selectedEvent.area} />
                <span className="text-sm">{getArea(store.areas, selectedEvent.area).n}</span>
              </div>
            )}
            {selectedEvent.unsynced && (
              <p className="text-xs text-amber-600 mb-2">
                Chưa đồng bộ lên Google Calendar — bấm &quot;Làm mới / Đồng bộ ngay&quot;.
              </p>
            )}
            <div className="my-3 pt-3 border-t border-zinc-200/70 dark:border-zinc-800">
              {renderColorPicker(
                resolveColorId(selectedEvent),
                (nextColorId) => {
                  const isSynced = !!selectedEvent.gid;
                  onSetEventColor(
                    { taskId: selectedEvent.taskId, gid: selectedEvent.gid || undefined },
                    nextColorId,
                    isSynced
                  );
                  if (selectedEvent.gid) {
                    setEvItems((prev) =>
                      prev.map((ev) =>
                        ev.id === selectedEvent.gid
                          ? { ...ev, colorId: nextColorId || undefined }
                          : ev
                      )
                    );
                  }
                  setSelectedEvent((prev) =>
                    prev ? { ...prev, colorId: nextColorId || undefined } : null
                  );
                },
                'Mặc định theo lĩnh vực'
              )}
            </div>
            <div className="flex gap-2 mt-3">
              {selectedEvent.link && (
                <a
                  className="btn-p"
                  target="_blank"
                  rel="noopener noreferrer"
                  href={selectedEvent.link}
                >
                  Mở trong Google Calendar
                </a>
              )}
              <button className="btn" onClick={() => setSelectedEvent(null)}>
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}
      {quickAdd && (
        <div
          className="fixed inset-0 z-30 bg-slate-900/40 backdrop-blur-sm flex items-start justify-center p-4 pt-16"
          onClick={(e) => {
            if (e.target === e.currentTarget) setQuickAdd(null);
          }}
        >
          <form onSubmit={submitQuickAdd} className="card w-full max-w-md space-y-3 shadow-2xl">
            <div className="flex items-center justify-between">
              <div className="lbl !mb-0">🕒 Thêm nhanh việc có khung giờ</div>
              <button
                type="button"
                onClick={() => setQuickAdd(null)}
                className="text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 text-lg leading-none cursor-pointer px-1"
              >
                ×
              </button>
            </div>
            <div>
              <input
                ref={quickTitleRef}
                className="inp"
                placeholder="VD: Họp sprint, Học Speaking, Tập gym..."
                value={quickAdd.title}
                onChange={(e) => setQuickAdd({ ...quickAdd, title: e.target.value })}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') setQuickAdd(null);
                }}
              />
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div className="col-span-3 sm:col-span-1">
                <label className="block text-[11px] text-zinc-500 mb-1">Ngày</label>
                <input
                  type="date"
                  className="inp !py-1.5 text-xs tabular-nums"
                  value={quickAdd.date}
                  onChange={(e) => setQuickAdd({ ...quickAdd, date: e.target.value })}
                />
              </div>
              <div className="col-span-3 sm:col-span-2 grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] text-zinc-500 mb-1">Bắt đầu</label>
                  <input
                    type="time"
                    className="inp !py-1.5 text-xs tabular-nums"
                    value={quickAdd.start}
                    onChange={(e) => setQuickAdd({ ...quickAdd, start: e.target.value })}
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-zinc-500 mb-1">Kết thúc</label>
                  <input
                    type="time"
                    className="inp !py-1.5 text-xs tabular-nums"
                    value={quickAdd.end}
                    onChange={(e) => setQuickAdd({ ...quickAdd, end: e.target.value })}
                  />
                </div>
              </div>
            </div>
            <div>
              <label className="block text-[11px] text-zinc-500 mb-1">Lĩnh vực</label>
              <div className="flex flex-wrap gap-1.5">
                {store.areas.map((a) => {
                  const active = quickAdd.areaId === a.id;
                  return (
                    <button
                      key={a.id}
                      type="button"
                      onClick={() => setQuickAdd({ ...quickAdd, areaId: a.id })}
                      className={`px-2 py-1 rounded-lg text-xs border transition cursor-pointer ${
                        active
                          ? 'border-indigo-400 bg-indigo-50 text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-200 font-medium'
                          : 'border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800'
                      }`}
                    >
                      {a.ic} {a.n}
                    </button>
                  );
                })}
              </div>
            </div>
            {renderColorPicker(
              quickAdd.colorId,
              (nextColorId) => setQuickAdd({ ...quickAdd, colorId: nextColorId }),
              'Mặc định theo lĩnh vực'
            )}
            <label className="flex items-center gap-2 text-xs text-zinc-600 dark:text-zinc-300 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={quickAdd.mit}
                onChange={(e) => setQuickAdd({ ...quickAdd, mit: e.target.checked })}
                className="rounded accent-amber-500"
              />
              <span>Gắn sao ⭐ Việc trọng tâm (MIT)</span>
            </label>
            <div className="flex items-center justify-end gap-2 pt-2 border-t border-zinc-200/70 dark:border-zinc-800">
              <button type="button" className="btn" onClick={() => setQuickAdd(null)}>
                Hủy
              </button>
              <button type="submit" className="btn-p">
                + Thêm vào lịch &amp; Daily
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
