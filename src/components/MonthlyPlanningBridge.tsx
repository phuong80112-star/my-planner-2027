import React, { useEffect, useMemo, useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import type { StoreState } from '../types';
import { P2, T0, addDays, dm, mon, strengthH, wCount, wStart, weekOf } from '../utils/date';
import { getItemYear } from '../utils/storage';
import { isoWeekKey, type WeeklyPlanningNotesStore } from '../utils/weeklyPlanning';
import {
  emptyMonthlyExtra,
  getDayDensity,
  monthKeyOf,
  type MonthlyPlanningExtra,
  type MonthlyPlanningExtrasStore,
} from '../utils/planningExtras';

const DN = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];

interface MonthlyDensityCalendarProps {
  store: StoreState;
  activeYear: number;
  activeMonth: number;
}

export const MonthlyDensityCalendar: React.FC<MonthlyDensityCalendarProps> = ({
  store,
  activeYear,
  activeMonth,
}) => {
  const today = T0();

  const calDays = useMemo(() => {
    const firstDay = `${activeYear}-${P2(activeMonth)}-01`;
    const gridStart = mon(firstDay);
    const totalDaysInMonth = new Date(activeYear, activeMonth, 0).getDate();
    const lastDay = `${activeYear}-${P2(activeMonth)}-${P2(totalDaysInMonth)}`;
    const list: string[] = [];
    let d = gridStart;
    for (let i = 0; i < 42; i++) {
      list.push(d);
      if (d >= lastDay && (i + 1) % 7 === 0) break;
      d = addDays(d, 1);
    }
    return list;
  }, [activeMonth, activeYear]);

  const dueByDate = useMemo(() => {
    const map: Record<string, string[]> = {};
    store.months.forEach((m) => {
      if (
        getItemYear(m) === activeYear &&
        m.due &&
        m.due.startsWith(`${activeYear}-${P2(activeMonth)}-`)
      ) {
        (map[m.due] = map[m.due] || []).push(m.t);
      }
    });
    return map;
  }, [store.months, activeMonth, activeYear]);

  const dueEntries = useMemo(
    () => Object.entries(dueByDate).sort(([a], [b]) => a.localeCompare(b)),
    [dueByDate]
  );

  return (
    <div className="card !p-4">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <h2 className="text-[13.5px] font-semibold text-zinc-800 dark:text-zinc-100">
          Mật độ hoàn thành · T{activeMonth}/{activeYear}
        </h2>
        <div className="flex items-center gap-3 text-[11.5px] text-zinc-500 tabular-nums">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-amber-400" /> &lt;45%
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-indigo-500" /> 45–79%
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-emerald-500" /> ≥80%
          </span>
        </div>
      </div>

      <div className="grid grid-cols-7 gap-1 text-center text-[11.5px] font-medium text-zinc-500 dark:text-zinc-400 mb-1.5">
        {DN.map((dn) => (
          <div key={dn}>{dn}</div>
        ))}
      </div>

      <div className="grid grid-cols-7 gap-1">
        {calDays.map((d) => {
          const inMonth = +d.slice(0, 4) === activeYear && +d.slice(5, 7) === activeMonth;
          const dens = getDayDensity(store, d);
          const dues = dueByDate[d] || [];
          const isToday = d === today;
          const titleParts = [dm(d), dens.label];
          if (dues.length) titleParts.push(`Mốc hạn: ${dues.join(', ')}`);

          return (
            <div
              key={d}
              title={titleParts.join('\n')}
              className={`rounded-lg py-1.5 flex flex-col items-center justify-center text-[12px] tabular-nums min-h-[44px] transition-colors ${
                isToday
                  ? 'border border-indigo-500 bg-indigo-50/70 dark:bg-indigo-950/40 font-semibold text-indigo-700 dark:text-indigo-200'
                  : inMonth
                    ? 'border border-zinc-200/50 dark:border-zinc-800/80 bg-zinc-50/40 dark:bg-zinc-900/40 text-zinc-700 dark:text-zinc-300'
                    : 'border border-transparent text-zinc-300 dark:text-zinc-700 opacity-50'
              }`}
            >
              <span className="leading-none">{+d.slice(8)}</span>
              <div className="flex items-center gap-0.5 mt-1.5 h-2">
                <span className={`w-2 h-2 rounded-full ${dens.dotClass}`} />
                {dues.length > 0 && (
                  <span
                    className="w-2 h-2 rounded-full bg-amber-500"
                    title={dues.join(', ')}
                  />
                )}
              </div>
            </div>
          );
        })}
      </div>

      {dueEntries.length > 0 && (
        <div className="mt-3 pt-2.5 border-t border-zinc-200/60 dark:border-zinc-800 space-y-1.5">
          <div className="text-[11.5px] font-medium text-zinc-500">Mốc hạn trong tháng</div>
          {dueEntries.map(([d, titles]) => (
            <div key={d} className="text-[12.5px] text-zinc-600 dark:text-zinc-300 flex items-baseline gap-2">
              <span className="font-mono text-[11.5px] text-amber-600 dark:text-amber-400 tabular-nums shrink-0">
                {dm(d)}
              </span>
              <span className="whitespace-normal break-words">{titles.join(' · ')}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

interface MonthlyWeekStagesProps {
  activeYear: number;
  activeMonth: number;
  monthlyExtras: MonthlyPlanningExtrasStore;
  onUpdateMonthlyExtra: (
    monthKey: string,
    updater: (prev: MonthlyPlanningExtra) => MonthlyPlanningExtra
  ) => void;
}

export const MonthlyWeekStages: React.FC<MonthlyWeekStagesProps> = ({
  activeYear,
  activeMonth,
  monthlyExtras,
  onUpdateMonthlyExtra,
}) => {
  const monthKey = monthKeyOf(activeYear, activeMonth);
  const extra = monthlyExtras[monthKey] ?? emptyMonthlyExtra();
  const realWeekCount = Math.max(4, wCount(activeMonth, activeYear));
  const today = T0();
  const todayWeek = weekOf(activeMonth, activeYear);

  const defaultExpandedIdx = useMemo(() => {
    for (let i = 0; i < realWeekCount; i++) {
      const ws = wStart(activeMonth, i + 1, activeYear);
      const we = addDays(ws, 6);
      if (today >= ws && today <= we) return i;
    }
    return Math.min(Math.max(0, todayWeek - 1), realWeekCount - 1);
  }, [activeMonth, activeYear, realWeekCount, today, todayWeek]);

  const [expandedIdx, setExpandedIdx] = useState<number>(defaultExpandedIdx);

  useEffect(() => {
    setExpandedIdx(defaultExpandedIdx);
  }, [monthKey, defaultExpandedIdx]);

  const weeks = useMemo(() => {
    return Array.from({ length: realWeekCount }, (_, idx) => {
      const stageNum = idx + 1;
      const monStr = wStart(activeMonth, stageNum, activeYear);
      const sunStr = addDays(monStr, 6);
      const wkKey = isoWeekKey(monStr);
      const isCurrent = today >= monStr && today <= sunStr;
      return {
        idx,
        stageNum,
        monStr,
        sunStr,
        wkKey,
        isCurrent,
        text: extra.weekStages[idx]?.text ?? '',
      };
    });
  }, [activeMonth, activeYear, extra.weekStages, realWeekCount, today]);

  const handleChangeStage = (idx: number, val: string) => {
    onUpdateMonthlyExtra(monthKey, (prev) => {
      const nextStages = [...prev.weekStages];
      while (nextStages.length <= idx) nextStages.push({ text: '' });
      nextStages[idx] = { ...nextStages[idx], text: val };
      return { ...prev, weekStages: nextStages };
    });
  };

  return (
    <div className="card !p-4">
      <div className="flex items-center justify-between gap-2 mb-2.5">
        <h2 className="text-[13.5px] font-semibold text-zinc-800 dark:text-zinc-100">
          Mốc các chặng tuần
        </h2>
        <span className="text-[11.5px] text-zinc-500 tabular-nums">{realWeekCount} tuần</span>
      </div>

      <div className="divide-y divide-zinc-200/70 dark:divide-zinc-800">
        {weeks.map((wk) => {
          const isOpen = expandedIdx === wk.idx;
          return (
            <div key={wk.stageNum} className="py-2.5 first:pt-1 last:pb-1">
              <button
                type="button"
                onClick={() => setExpandedIdx(isOpen ? -1 : wk.idx)}
                className="w-full flex items-center justify-between gap-2 text-left cursor-pointer group"
              >
                <div className="flex flex-wrap items-baseline gap-2 min-w-0">
                  <span
                    className={`text-[12.5px] font-semibold shrink-0 ${
                      wk.isCurrent
                        ? 'text-indigo-600 dark:text-indigo-400'
                        : 'text-zinc-700 dark:text-zinc-200'
                    }`}
                  >
                    Tuần {wk.stageNum}
                  </span>
                  <span className="text-[11.5px] text-zinc-500 tabular-nums shrink-0">
                    {dm(wk.monStr)}–{dm(wk.sunStr)}
                  </span>
                  {wk.isCurrent && (
                    <span className="text-[11.5px] font-medium text-indigo-600 dark:text-indigo-400 shrink-0">
                      · Hiện tại
                    </span>
                  )}
                  {!isOpen && (
                    <span
                      className={`text-[12.5px] whitespace-normal break-words ml-1 ${
                        wk.text ? 'text-zinc-600 dark:text-zinc-300' : 'text-zinc-400 italic'
                      }`}
                    >
                      {wk.text || 'Chưa đặt mốc'}
                    </span>
                  )}
                </div>
                <span className="text-zinc-400 group-hover:text-zinc-600 dark:group-hover:text-zinc-200 shrink-0">
                  {isOpen ? (
                    <ChevronUp className="w-4 h-4" />
                  ) : (
                    <ChevronDown className="w-4 h-4" />
                  )}
                </span>
              </button>

              {isOpen && (
                <div className="mt-2">
                  <input
                    className="inp !py-2 !text-[12.5px]"
                    placeholder={`Mốc trọng tâm Tuần ${wk.stageNum} (${dm(wk.monStr)}–${dm(wk.sunStr)})…`}
                    value={wk.text}
                    onChange={(e) => handleChangeStage(wk.idx, e.target.value)}
                  />
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};

interface MonthlyReviewBarProps {
  store: StoreState;
  activeYear: number;
  activeMonth: number;
  monthlyExtras: MonthlyPlanningExtrasStore;
  weeklyPlanningNotes: WeeklyPlanningNotesStore;
  onUpdateMonthlyExtra: (
    monthKey: string,
    updater: (prev: MonthlyPlanningExtra) => MonthlyPlanningExtra
  ) => void;
}

export const MonthlyReviewBar: React.FC<MonthlyReviewBarProps> = ({
  store,
  activeYear,
  activeMonth,
  monthlyExtras,
  weeklyPlanningNotes,
  onUpdateMonthlyExtra,
}) => {
  const monthKey = monthKeyOf(activeYear, activeMonth);
  const extra = monthlyExtras[monthKey] ?? emptyMonthlyExtra();

  const updateExtra = (updater: (prev: MonthlyPlanningExtra) => MonthlyPlanningExtra) => {
    onUpdateMonthlyExtra(monthKey, updater);
  };

  const summary = useMemo(() => {
    const prefix = `${activeYear}-${P2(activeMonth)}-`;
    const tasksDone = store.daily.filter((d) => d.date.startsWith(prefix) && d.done).length;
    const topHabits = [...store.habits]
      .map((h) => ({ id: h.id, name: h.n, icon: h.icon, strength: strengthH(h) }))
      .sort((a, b) => b.strength - a.strength)
      .slice(0, 3);

    const nw = wCount(activeMonth, activeYear);
    const unexpectedNotes: { weekLabel: string; weekKey: string; text: string }[] = [];
    const seenKeys = new Set<string>();
    for (let w = 1; w <= Math.max(4, nw); w++) {
      const mStr = wStart(activeMonth, w, activeYear);
      const wk = isoWeekKey(mStr);
      if (seenKeys.has(wk)) continue;
      seenKeys.add(wk);
      const note = weeklyPlanningNotes[wk]?.unexpected?.trim();
      if (note) {
        unexpectedNotes.push({
          weekLabel: `Tuần ${w} (${dm(mStr)})`,
          weekKey: wk,
          text: note,
        });
      }
    }

    return {
      tasksDone,
      pomoSessions: extra.pomoSessions || 0,
      topHabits,
      unexpectedNotes,
    };
  }, [activeMonth, activeYear, extra.pomoSessions, store.daily, store.habits, weeklyPlanningNotes]);

  return (
    <div className="card !p-3.5">
      <button
        type="button"
        onClick={() => updateExtra((prev) => ({ ...prev, reviewOpen: !prev.reviewOpen }))}
        className="w-full flex items-center justify-between gap-3 text-left cursor-pointer"
      >
        <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5 min-w-0">
          <span className="text-[13.5px] font-semibold text-zinc-800 dark:text-zinc-100">
            Tổng kết cuối tháng {activeMonth}
          </span>
          <span className="text-[12px] text-zinc-500 tabular-nums">
            {summary.tasksDone} task xong · {summary.pomoSessions} phiên tập trung
          </span>
        </div>
        <span className="text-[12px] text-zinc-500 inline-flex items-center gap-1 shrink-0 whitespace-nowrap">
          <span>{extra.reviewOpen ? 'Thu gọn' : 'Mở rộng'}</span>
          {extra.reviewOpen ? (
            <ChevronUp className="w-4 h-4" />
          ) : (
            <ChevronDown className="w-4 h-4" />
          )}
        </span>
      </button>

      {extra.reviewOpen && (
        <div className="mt-3.5 pt-3.5 border-t border-zinc-200/70 dark:border-zinc-800 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="rounded-xl bg-zinc-50/70 dark:bg-zinc-800/40 px-4 py-3 flex items-center justify-between">
              <div>
                <div className="text-[11.5px] text-zinc-500">Task hoàn thành</div>
                <div className="text-2xl font-semibold tabular-nums text-zinc-800 dark:text-zinc-100">
                  {summary.tasksDone}
                </div>
              </div>
              <span className="text-[12px] text-emerald-600 dark:text-emerald-400 font-medium">
                T{activeMonth}
              </span>
            </div>
            <div className="rounded-xl bg-zinc-50/70 dark:bg-zinc-800/40 px-4 py-3 flex items-center justify-between">
              <div>
                <div className="text-[11.5px] text-zinc-500">Phiên tập trung 25:00</div>
                <div className="text-2xl font-semibold tabular-nums text-zinc-800 dark:text-zinc-100">
                  {summary.pomoSessions}
                </div>
              </div>
              <span className="text-[12px] text-indigo-600 dark:text-indigo-400 font-medium tabular-nums">
                {summary.pomoSessions * 25} phút
              </span>
            </div>
            <div className="rounded-xl bg-zinc-50/70 dark:bg-zinc-800/40 px-4 py-3">
              <div className="text-[11.5px] text-zinc-500 mb-1.5">Thói quen bền bỉ nhất</div>
              {summary.topHabits.length > 0 ? (
                <div className="space-y-1">
                  {summary.topHabits.map((h) => (
                    <div key={h.id} className="flex items-center justify-between text-[12px] gap-2">
                      <span className="truncate">
                        {h.icon ? `${h.icon} ` : ''}
                        {h.name}
                      </span>
                      <span className="font-semibold tabular-nums text-teal-600 dark:text-teal-400">
                        {h.strength}%
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-[12px] text-zinc-400">Chưa có thói quen.</p>
              )}
            </div>
          </div>

          {summary.unexpectedNotes.length > 0 && (
            <div className="rounded-xl border border-amber-200/70 dark:border-amber-900/50 bg-amber-50/35 dark:bg-amber-950/15 p-3.5">
              <div className="text-[12.5px] font-semibold text-amber-800 dark:text-amber-300 mb-1.5">
                Ghi chú phát sinh trong tháng
              </div>
              <div className="space-y-1">
                {summary.unexpectedNotes.map((u) => (
                  <div key={u.weekKey} className="text-[12.5px] text-zinc-700 dark:text-zinc-200">
                    <span className="font-medium text-amber-700 dark:text-amber-400 mr-1.5">
                      {u.weekLabel}:
                    </span>
                    {u.text}
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label className="block text-[12.5px] font-medium text-zinc-600 dark:text-zinc-300 mb-1.5">
                Điều làm tốt nhất
              </label>
              <textarea
                rows={2}
                className="inp !text-[13px] resize-y"
                placeholder="Nhịp nào, quyết định nào đã tạo kết quả tốt tháng này…"
                value={extra.reviewGood}
                onChange={(e) => updateExtra((prev) => ({ ...prev, reviewGood: e.target.value }))}
              />
            </div>
            <div>
              <label className="block text-[12.5px] font-medium text-zinc-600 dark:text-zinc-300 mb-1.5">
                Điều cần bớt đi tháng sau
              </label>
              <textarea
                rows={2}
                className="inp !text-[13px] resize-y"
                placeholder="Việc ít giá trị, thói quen gây xao nhãng cần giảm…"
                value={extra.reviewCut}
                onChange={(e) => updateExtra((prev) => ({ ...prev, reviewCut: e.target.value }))}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
