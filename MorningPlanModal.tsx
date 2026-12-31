import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Sparkles,
  Star,
  Sun,
  Trash2,
  X,
} from 'lucide-react';
import type { StoreState } from '../types';
import { T0, dm, tSort } from '../utils/date';
import { getArea } from '../utils/storage';

interface MorningPlanModalProps {
  open: boolean;
  store: StoreState;
  capacityHours: number;
  onChangeCapacityHours: (hours: number) => void;
  onClose: () => void;
  onMoveOverdueToToday: (fromDate?: string) => void;
  onMoveTaskToToday: (taskId: string) => void;
  onMoveTaskToTomorrow: (taskId: string) => void;
  onDeleteTask: (taskId: string) => void;
  onAddTodayTask: (rawText: string, areaId: string) => void;
  onToggleMit: (taskId: string) => void;
  onUpdateTaskTime: (taskId: string, start: string, end: string) => void;
  onToast: (msg: string) => void;
}

function durationMin(start?: string, end?: string): number {
  if (!start || !end) return 0;
  const sm = +start.slice(0, 2) * 60 + +start.slice(3, 5);
  const em = +end.slice(0, 2) * 60 + +end.slice(3, 5);
  return em > sm ? em - sm : 30;
}

function formatDuration(mins: number): string {
  if (mins <= 0) return '0 phút';
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (h === 0) return `${m} phút`;
  if (m === 0) return `${h} giờ`;
  return `${h}g ${m}p`;
}

export const MorningPlanModal: React.FC<MorningPlanModalProps> = ({
  open,
  store,
  capacityHours,
  onChangeCapacityHours,
  onClose,
  onMoveOverdueToToday,
  onMoveTaskToToday,
  onMoveTaskToTomorrow,
  onDeleteTask,
  onAddTodayTask,
  onToggleMit,
  onUpdateTaskTime,
  onToast,
}) => {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [newTaskText, setNewTaskText] = useState('');
  const [newTaskArea, setNewTaskArea] = useState(() => store.areas[0]?.id || '');

  const today = T0();

  const overdueTasks = useMemo(
    () =>
      store.daily
        .filter((d) => !d.done && d.date < today)
        .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : tSort(a, b))),
    [store.daily, today]
  );

  const todayTasks = useMemo(
    () =>
      store.daily
        .filter((d) => d.date === today)
        .sort((a, b) => (b.mit ? 1 : 0) - (a.mit ? 1 : 0) || tSort(a, b)),
    [store.daily, today]
  );

  const mitCount = todayTasks.filter((d) => d.mit).length;
  const scheduledMins = todayTasks.reduce(
    (sum, d) => sum + (d.done ? 0 : durationMin(d.start, d.end)),
    0
  );
  const untimedPendingCount = todayTasks.filter((d) => !d.done && !d.start).length;
  const capMins = Math.max(60, Math.round(capacityHours * 60));
  const loadPct = Math.min(100, Math.round((scheduledMins / capMins) * 100));
  const isOverloaded = scheduledMins > capMins;
  const isNearCap = !isOverloaded && scheduledMins >= capMins * 0.85;

  if (!open) return null;

  const activeArea = store.areas.some((a) => a.id === newTaskArea)
    ? newTaskArea
    : store.areas[0]?.id || '';

  const handleQuickAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const raw = newTaskText.trim();
    if (!raw) return;
    onAddTodayTask(raw, activeArea);
    setNewTaskText('');
  };

  const handleFinish = () => {
    onToast(
      mitCount > 0
        ? `Chúc bạn ngày mới hiệu quả với ${mitCount} việc trọng tâm!`
        : 'Chúc bạn một ngày làm việc nhẹ nhàng và tập trung!'
    );
    setStep(1);
    onClose();
  };

  const stepsMeta = [
    { num: 1 as const, label: 'Dọn việc tồn' },
    { num: 2 as const, label: 'Chọn 3 MIT' },
    { num: 3 as const, label: 'Xếp giờ & tải' },
  ];

  return (
    <div
      className="fixed inset-0 z-40 bg-slate-900/45 backdrop-blur-sm flex items-start justify-center p-3 sm:p-5 pt-10 sm:pt-14"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="card w-full max-w-2xl max-h-[86vh] flex flex-col p-0 overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-zinc-200/80 dark:border-zinc-800 shrink-0 bg-gradient-to-r from-amber-50/80 via-orange-50/40 to-transparent dark:from-amber-500/10 dark:via-zinc-900 dark:to-zinc-900">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-amber-400 to-orange-500 text-white flex items-center justify-center shadow-md shadow-amber-500/25">
              <Sun className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
                Lập kế hoạch đầu ngày
              </h2>
              <p className="text-xs text-zinc-500 tabular-nums">
                Hôm nay · {dm(today)}/{today.slice(0, 4)} · 3 bước nhẹ nhàng
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-xl border border-zinc-200 dark:border-zinc-700 flex items-center justify-center text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Stepper */}
        <div className="grid grid-cols-3 gap-2 px-5 py-3 border-b border-zinc-200/60 dark:border-zinc-800/80 bg-zinc-50/60 dark:bg-zinc-950/30 shrink-0">
          {stepsMeta.map((s) => {
            const active = step === s.num;
            const passed = step > s.num;
            return (
              <button
                key={s.num}
                type="button"
                onClick={() => setStep(s.num)}
                className={`flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-xl text-xs font-medium transition cursor-pointer ${
                  active
                    ? 'bg-white dark:bg-zinc-800 text-indigo-600 dark:text-indigo-300 shadow-sm ring-1 ring-indigo-200 dark:ring-indigo-500/30'
                    : passed
                      ? 'text-emerald-600 dark:text-emerald-400 hover:bg-white/60 dark:hover:bg-zinc-800/40'
                      : 'text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200'
                }`}
              >
                <span
                  className={`w-5 h-5 rounded-full text-[11px] font-bold flex items-center justify-center ${
                    active
                      ? 'bg-indigo-600 text-white'
                      : passed
                        ? 'bg-emerald-500 text-white'
                        : 'bg-zinc-200 dark:bg-zinc-700 text-zinc-600 dark:text-zinc-300'
                  }`}
                >
                  {passed ? '✓' : s.num}
                </span>
                <span className="truncate">{s.label}</span>
              </button>
            );
          })}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {step === 1 && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                    Việc chưa xong từ những ngày trước
                  </h3>
                  <p className="text-xs text-zinc-500">
                    Chọn việc thật sự đáng làm hôm nay, phần còn lại cứ mạnh dạn bỏ bớt.
                  </p>
                </div>
                {overdueTasks.length > 0 && (
                  <button
                    type="button"
                    onClick={() => onMoveOverdueToToday()}
                    className="btn !py-1 !px-2.5 text-xs text-amber-700 dark:text-amber-300 border-amber-300 dark:border-amber-500/30 bg-amber-50/70 dark:bg-amber-500/10"
                  >
                    Dời tất cả ({overdueTasks.length}) sang hôm nay
                  </button>
                )}
              </div>

              {overdueTasks.length === 0 ? (
                <div className="p-6 rounded-2xl border border-dashed border-emerald-300/80 dark:border-emerald-500/30 bg-emerald-50/50 dark:bg-emerald-500/5 text-center space-y-1.5">
                  <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto" />
                  <div className="text-sm font-semibold text-emerald-700 dark:text-emerald-300">
                    Sạch sẽ! Không có việc tồn đọng nào
                  </div>
                  <p className="text-xs text-zinc-500">
                    Bạn có thể chuyển thẳng sang bước chọn 3 việc trọng tâm cho hôm nay.
                  </p>
                </div>
              ) : (
                <div className="space-y-2">
                  {overdueTasks.map((t) => {
                    const a = getArea(store.areas, t.area);
                    return (
                      <div
                        key={t.id}
                        className="flex items-center gap-2.5 p-2.5 rounded-xl border border-zinc-200/80 dark:border-zinc-800 bg-white dark:bg-zinc-900"
                      >
                        <span className="text-base shrink-0" title={a.n}>
                          {a.ic}
                        </span>
                        <div className="flex-1 min-w-0">
                          <div className="text-sm text-zinc-800 dark:text-zinc-100 truncate">
                            {t.mit && <span className="text-amber-500 mr-1">⭐</span>}
                            {t.t}
                          </div>
                          <div className="text-[11px] text-zinc-400 tabular-nums">
                            Từ {dm(t.date)}
                            {t.start ? ` · ${t.start}${t.end ? `–${t.end}` : ''}` : ''}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => onMoveTaskToToday(t.id)}
                          className="px-2.5 py-1 rounded-lg text-[11px] font-medium bg-indigo-50 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-500/25 transition cursor-pointer flex items-center gap-1 shrink-0"
                        >
                          <ArrowRight className="w-3 h-3" />
                          Hôm nay
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteTask(t.id)}
                          title="Xóa việc này (có hoàn tác)"
                          className="p-1.5 rounded-lg text-zinc-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-500/10 transition cursor-pointer shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {step === 2 && (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                    Chọn tối đa 3 việc trọng tâm (MIT)
                  </h3>
                  <p className="text-xs text-zinc-500">
                    Nếu hôm nay chỉ xong được đúng 3 việc này, bạn vẫn thấy hài lòng.
                  </p>
                </div>
                <span
                  className={`text-xs font-bold px-2.5 py-1 rounded-full tabular-nums ${
                    mitCount >= 3
                      ? 'bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300'
                      : 'bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300'
                  }`}
                >
                  ⭐ {mitCount} / 3 MIT
                </span>
              </div>

              <form onSubmit={handleQuickAdd} className="flex flex-wrap sm:flex-nowrap gap-2">
                <select
                  className="inp !w-auto text-xs"
                  value={activeArea}
                  onChange={(e) => setNewTaskArea(e.target.value)}
                >
                  {store.areas.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.ic} {a.n}
                    </option>
                  ))}
                </select>
                <input
                  className="inp flex-1 min-w-[180px] text-sm"
                  placeholder="Thêm việc mới cho hôm nay (VD: 9h-10h Deep work)…"
                  value={newTaskText}
                  onChange={(e) => setNewTaskText(e.target.value)}
                />
                <button type="submit" className="btn-p !py-1.5 !px-3 text-xs shrink-0">
                  + Thêm
                </button>
              </form>

              {todayTasks.length === 0 ? (
                <div className="p-5 rounded-2xl border border-dashed border-zinc-200 dark:border-zinc-700 text-center text-xs text-zinc-400">
                  Hôm nay chưa có việc nào. Hãy thêm 1–3 việc quan trọng nhất ở ô trên.
                </div>
              ) : (
                <div className="space-y-2">
                  {todayTasks.map((t) => {
                    const a = getArea(store.areas, t.area);
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => onToggleMit(t.id)}
                        className={`w-full flex items-center gap-2.5 p-2.5 rounded-xl border text-left transition cursor-pointer ${
                          t.mit
                            ? 'border-amber-300 bg-amber-50/70 dark:border-amber-500/40 dark:bg-amber-500/10'
                            : 'border-zinc-200/80 dark:border-zinc-800 bg-white dark:bg-zinc-900 hover:bg-zinc-50 dark:hover:bg-zinc-800/60'
                        } ${t.done ? 'opacity-60' : ''}`}
                      >
                        <Star
                          className={`w-4 h-4 shrink-0 ${
                            t.mit
                              ? 'fill-amber-400 text-amber-500'
                              : 'text-zinc-300 dark:text-zinc-600'
                          }`}
                        />
                        <span className="text-sm shrink-0">{a.ic}</span>
                        <span
                          className={`flex-1 text-sm truncate ${
                            t.done ? 'line-through text-zinc-400' : 'text-zinc-800 dark:text-zinc-100'
                          }`}
                        >
                          {t.t}
                        </span>
                        {t.start && (
                          <span className="text-[11px] font-mono tabular-nums px-1.5 py-0.5 rounded-md bg-zinc-100 dark:bg-zinc-800 text-zinc-500">
                            {t.start}
                            {t.end ? `–${t.end}` : ''}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {step === 3 && (
            <div className="space-y-4">
              {/* Workload Capacity Card */}
              <div
                className={`p-4 rounded-2xl border space-y-2.5 ${
                  isOverloaded
                    ? 'bg-rose-50/70 border-rose-200 dark:bg-rose-500/10 dark:border-rose-500/30'
                    : isNearCap
                      ? 'bg-amber-50/70 border-amber-200 dark:bg-amber-500/10 dark:border-amber-500/30'
                      : 'bg-indigo-50/60 border-indigo-200/80 dark:bg-indigo-500/10 dark:border-indigo-500/25'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-semibold text-zinc-800 dark:text-zinc-100">
                    <Clock className="w-4 h-4 text-indigo-500" />
                    <span>
                      Đã xếp giờ:{' '}
                      <span className="tabular-nums text-sm">{formatDuration(scheduledMins)}</span>{' '}
                      / {capacityHours} giờ mục tiêu
                    </span>
                  </div>
                  <label className="flex items-center gap-1.5 text-[11px] text-zinc-500">
                    <span>Quỹ giờ/ngày:</span>
                    <select
                      className="rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-1.5 py-0.5 text-[11px] tabular-nums"
                      value={capacityHours}
                      onChange={(e) => onChangeCapacityHours(+e.target.value)}
                    >
                      {[3, 4, 5, 6, 7, 8, 9, 10, 12].map((h) => (
                        <option key={h} value={h}>
                          {h}h
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                <div className="w-full h-2 rounded-full bg-white/80 dark:bg-zinc-800 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      isOverloaded
                        ? 'bg-rose-500'
                        : isNearCap
                          ? 'bg-amber-500'
                          : 'bg-gradient-to-r from-indigo-500 to-emerald-500'
                    }`}
                    style={{ width: `${loadPct}%` }}
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  {isOverloaded ? (
                    <span className="flex items-center gap-1 text-rose-600 dark:text-rose-300 font-medium">
                      <AlertTriangle className="w-3.5 h-3.5" />
                      Ngày hơi dày — cân nhắc dời bớt việc ít ưu tiên sang ngày mai.
                    </span>
                  ) : (
                    <span className="text-zinc-600 dark:text-zinc-300">
                      {untimedPendingCount > 0
                        ? `Còn ${untimedPendingCount} việc chưa gắn khung giờ.`
                        : 'Tất cả việc hôm nay đã được sắp xếp khung giờ gọn gàng!'}
                    </span>
                  )}
                  <span className="tabular-nums text-zinc-500 font-medium">{loadPct}% quỹ giờ</span>
                </div>
              </div>

              {/* Time-block assignment list */}
              <div className="space-y-2">
                {todayTasks.filter((t) => !t.done).length === 0 ? (
                  <div className="p-4 text-center text-xs text-zinc-400">
                    Không có việc đang chờ nào cho hôm nay.
                  </div>
                ) : (
                  todayTasks
                    .filter((t) => !t.done)
                    .map((t) => {
                      const a = getArea(store.areas, t.area);
                      const dur = durationMin(t.start, t.end);
                      return (
                        <div
                          key={t.id}
                          className="flex flex-wrap sm:flex-nowrap items-center gap-2 p-2.5 rounded-xl border border-zinc-200/80 dark:border-zinc-800 bg-white dark:bg-zinc-900"
                        >
                          <div className="flex items-center gap-2 flex-1 min-w-[160px]">
                            <span className="text-sm shrink-0">
                              {t.mit ? '⭐' : a.ic}
                            </span>
                            <div className="min-w-0">
                              <div className="text-sm font-medium text-zinc-800 dark:text-zinc-100 truncate">
                                {t.t}
                              </div>
                              {dur > 0 && (
                                <div className="text-[10px] text-indigo-600 dark:text-indigo-300 tabular-nums">
                                  <CalendarClock className="w-3 h-3 inline mr-0.5 -mt-0.5" />
                                  {formatDuration(dur)}
                                </div>
                              )}
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            <input
                              type="time"
                              className="inp !w-[92px] !py-1 !px-1.5 text-xs tabular-nums"
                              value={t.start || ''}
                              onChange={(e) => {
                                const s = e.target.value;
                                if (!s) {
                                  onUpdateTaskTime(t.id, '', '');
                                  return;
                                }
                                let end = t.end || '';
                                if (!end || end <= s) {
                                  const sm = +s.slice(0, 2) * 60 + +s.slice(3, 5);
                                  const em = Math.min(23 * 60 + 59, sm + 60);
                                  end = `${String(Math.floor(em / 60)).padStart(2, '0')}:${String(
                                    em % 60
                                  ).padStart(2, '0')}`;
                                }
                                onUpdateTaskTime(t.id, s, end);
                              }}
                              title="Giờ bắt đầu"
                            />
                            <span className="text-zinc-400 text-xs">–</span>
                            <input
                              type="time"
                              className="inp !w-[92px] !py-1 !px-1.5 text-xs tabular-nums"
                              value={t.end || ''}
                              disabled={!t.start}
                              onChange={(e) => {
                                const end = e.target.value;
                                if (t.start && end && end <= t.start) {
                                  onToast('Giờ kết thúc phải sau giờ bắt đầu');
                                  return;
                                }
                                onUpdateTaskTime(t.id, t.start || '', end);
                              }}
                              title="Giờ kết thúc"
                            />
                            <button
                              type="button"
                              onClick={() => onMoveTaskToTomorrow(t.id)}
                              title="Dời sang ngày mai"
                              className="px-2 py-1 rounded-lg text-[11px] text-zinc-500 hover:text-indigo-600 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition cursor-pointer"
                            >
                              Mai →
                            </button>
                          </div>
                        </div>
                      );
                    })
                )}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-2 px-5 py-3.5 border-t border-zinc-200/80 dark:border-zinc-800 bg-zinc-50/60 dark:bg-zinc-950/40 shrink-0">
          <button
            type="button"
            onClick={() => (step > 1 ? setStep((step - 1) as 1 | 2) : onClose())}
            className="btn !py-1.5 !px-3 text-xs flex items-center gap-1"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
            <span>{step > 1 ? 'Quay lại' : 'Đóng'}</span>
          </button>

          {step < 3 ? (
            <button
              type="button"
              onClick={() => setStep((step + 1) as 2 | 3)}
              className="btn-p !py-1.5 !px-4 text-xs flex items-center gap-1"
            >
              <span>Tiếp tục</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          ) : (
            <button
              type="button"
              onClick={handleFinish}
              className="btn-p !py-1.5 !px-4 text-xs flex items-center gap-1.5 shadow-md shadow-indigo-500/20"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Bắt đầu ngày mới</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
