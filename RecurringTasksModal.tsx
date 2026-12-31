import React, { useState } from 'react';
import { Check, Clock, Plus, RefreshCw, Sparkles, Trash2, X } from 'lucide-react';
import type { AreaItem } from '../types';
import type {
  RecurringTaskItem,
  RecurrenceType,
  RoutineItem,
  RoutineTemplate,
} from '../utils/extras';

interface RecurringTasksModalProps {
  open: boolean;
  areas: AreaItem[];
  recurringTasks: RecurringTaskItem[];
  routineTemplates: RoutineTemplate[];
  onClose: () => void;
  onAddRecurringTask: (task: Omit<RecurringTaskItem, 'id' | 'spawnedDates'>) => void;
  onToggleRecurringTask: (id: string) => void;
  onDeleteRecurringTask: (id: string) => void;
  onSpawnRecurringTasksForToday: () => void;
  onSpawnRecurringTasksForWeek: () => void;
  onApplyRoutineToToday: (routine: RoutineTemplate) => void;
  onAddRoutineTemplate: (name: string, icon: string, items: RoutineItem[], desc?: string) => void;
  onDeleteRoutineTemplate: (id: string) => void;
}

const DAYS_NAMES = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];

export const RecurringTasksModal: React.FC<RecurringTasksModalProps> = ({
  open,
  areas,
  recurringTasks,
  routineTemplates,
  onClose,
  onAddRecurringTask,
  onToggleRecurringTask,
  onDeleteRecurringTask,
  onSpawnRecurringTasksForToday,
  onSpawnRecurringTasksForWeek,
  onApplyRoutineToToday,
  onAddRoutineTemplate,
  onDeleteRoutineTemplate,
}) => {
  const [tab, setTab] = useState<'recurring' | 'routines'>('recurring');

  // Form for recurring task
  const [title, setTitle] = useState('');
  const [areaId, setAreaId] = useState(areas[0]?.id || 'work');
  const [timeRaw, setTimeRaw] = useState('');
  const [isMit, setIsMit] = useState(false);
  const [recurrence, setRecurrence] = useState<RecurrenceType>('weekdays');
  const [selectedDays, setSelectedDays] = useState<number[]>([1, 2, 3, 4, 5]);

  // Form for custom routine template
  const [showAddRoutine, setShowAddRoutine] = useState(false);
  const [rtName, setRtName] = useState('');
  const [rtIcon, setRtIcon] = useState('✨');
  const [rtDesc, setRtDesc] = useState('');
  const [rtItems, setRtItems] = useState<RoutineItem[]>([
    { title: '', area: areas[0]?.id || 'work', time: '' },
  ]);

  if (!open) return null;

  const handleCreateRecurring = () => {
    const t = title.trim();
    if (!t) return;

    let start = '';
    let end = '';
    if (timeRaw.trim()) {
      const parts = timeRaw.trim().split(/[-–—]/);
      if (parts[0]) start = parts[0].trim();
      if (parts[1]) end = parts[1].trim();
    }

    onAddRecurringTask({
      title: t,
      area: areaId,
      start: start || undefined,
      end: end || undefined,
      mit: isMit,
      recurrence,
      daysOfWeek: recurrence === 'custom' ? selectedDays : recurrence === 'weekdays' ? [1, 2, 3, 4, 5] : recurrence === 'weekends' ? [0, 6] : [0, 1, 2, 3, 4, 5, 6],
      enabled: true,
    });

    setTitle('');
    setTimeRaw('');
    setIsMit(false);
  };

  const toggleDaySelection = (dayIdx: number) => {
    if (selectedDays.includes(dayIdx)) {
      if (selectedDays.length > 1) {
        setSelectedDays(selectedDays.filter((d) => d !== dayIdx));
      }
    } else {
      setSelectedDays([...selectedDays, dayIdx].sort());
    }
  };

  const handleCreateRoutine = () => {
    const name = rtName.trim();
    if (!name) return;
    const validItems = rtItems.filter((it) => it.title.trim().length > 0);
    if (!validItems.length) return;

    onAddRoutineTemplate(name, rtIcon || '✨', validItems, rtDesc.trim() || undefined);
    setRtName('');
    setRtDesc('');
    setRtItems([{ title: '', area: areas[0]?.id || 'work', time: '' }]);
    setShowAddRoutine(false);
  };

  const getAreaObj = (aid: string) => areas.find((a) => a.id === aid) || areas[0];

  const getRecurrenceLabel = (rec: RecurringTaskItem) => {
    if (rec.recurrence === 'daily') return 'Hằng ngày';
    if (rec.recurrence === 'weekdays') return 'Thứ 2 – Thứ 6';
    if (rec.recurrence === 'weekends') return 'Cuối tuần (T7, CN)';
    if (rec.recurrence === 'custom') {
      return (rec.daysOfWeek || []).map((d) => DAYS_NAMES[d]).join(', ');
    }
    return 'Lặp định kỳ';
  };

  return (
    <div
      className="fixed inset-0 z-40 bg-slate-900/40 backdrop-blur-sm flex items-start justify-center p-3 sm:p-5 pt-12 sm:pt-16"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="card w-full max-w-2xl max-h-[85vh] flex flex-col p-0 overflow-hidden shadow-2xl">
        {/* Modal Header */}
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-zinc-200/80 dark:border-zinc-800 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-300 flex items-center justify-center">
              <RefreshCw className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
                Việc lặp lại &amp; Mẫu thói quen
              </h2>
              <p className="text-xs text-zinc-500">
                Tự động hóa các công việc cố định và chuỗi thói quen lặp lại mỗi ngày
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

        {/* Tab Switcher */}
        <div className="flex border-b border-zinc-200/80 dark:border-zinc-800 px-5 pt-2 bg-zinc-50/60 dark:bg-zinc-950/30 shrink-0">
          <button
            type="button"
            onClick={() => setTab('recurring')}
            className={`pb-2.5 px-3 text-sm font-medium border-b-2 transition cursor-pointer ${
              tab === 'recurring'
                ? 'border-indigo-600 text-indigo-600 dark:text-indigo-400 dark:border-indigo-400'
                : 'border-transparent text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200'
            }`}
          >
            Việc lặp định kỳ ({recurringTasks.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('routines')}
            className={`pb-2.5 px-3 text-sm font-medium border-b-2 transition cursor-pointer flex items-center gap-1.5 ${
              tab === 'routines'
                ? 'border-indigo-600 text-indigo-600 dark:text-indigo-400 dark:border-indigo-400'
                : 'border-transparent text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Mẫu chuỗi thói quen ({routineTemplates.length})</span>
          </button>
        </div>

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {tab === 'recurring' ? (
            <>
              {/* Quick Actions Bar */}
              <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl bg-indigo-50/70 dark:bg-indigo-500/10 border border-indigo-200/80 dark:border-indigo-500/30">
                <div className="text-xs text-indigo-900 dark:text-indigo-200">
                  Áp dụng việc lặp lại vào lịch:
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={onSpawnRecurringTasksForToday}
                    className="btn !py-1 !px-2.5 text-xs bg-white dark:bg-zinc-900 border-indigo-300 dark:border-indigo-700 text-indigo-700 dark:text-indigo-300 font-medium"
                  >
                    + Tạo vào hôm nay
                  </button>
                  <button
                    type="button"
                    onClick={onSpawnRecurringTasksForWeek}
                    className="btn-p !py-1 !px-2.5 text-xs"
                  >
                    + Tạo cho cả tuần này
                  </button>
                </div>
              </div>

              {/* Recurring Tasks List */}
              <div>
                <div className="lbl">Danh sách việc lặp định kỳ</div>
                {recurringTasks.length === 0 ? (
                  <p className="text-xs text-zinc-400 py-2">
                    Chưa có việc lặp lại nào. Hãy thêm việc mới bên dưới!
                  </p>
                ) : (
                  <div className="space-y-2">
                    {recurringTasks.map((t) => {
                      const a = getAreaObj(t.area);
                      return (
                        <div
                          key={t.id}
                          className={`flex items-center gap-2.5 p-3 rounded-xl border transition ${
                            t.enabled
                              ? 'border-zinc-200/80 dark:border-zinc-800 bg-white dark:bg-zinc-900'
                              : 'border-zinc-200/50 dark:border-zinc-800/50 bg-zinc-50/60 dark:bg-zinc-950/40 opacity-60'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={t.enabled}
                            onChange={() => onToggleRecurringTask(t.id)}
                            title={t.enabled ? 'Đang bật - bấm để tạm dừng' : 'Đang tắt - bấm để bật'}
                            className="w-4 h-4 accent-indigo-600 rounded cursor-pointer shrink-0"
                          />
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="text-sm font-medium truncate text-zinc-900 dark:text-zinc-100">
                                {t.title}
                              </span>
                              {t.mit && (
                                <span className="text-amber-500 text-sm leading-none" title="Ưu tiên MIT">
                                  ★
                                </span>
                              )}
                              <span
                                className="text-[10px] px-1.5 py-0.5 rounded-full shrink-0"
                                title={a.n}
                              >
                                {a.ic}
                              </span>
                            </div>
                            <div className="flex flex-wrap items-center gap-2 mt-1 text-xs text-zinc-500">
                              <span className="inline-flex items-center gap-1 font-medium text-indigo-600 dark:text-indigo-400">
                                <RefreshCw className="w-3 h-3" />
                                {getRecurrenceLabel(t)}
                              </span>
                              {t.start && (
                                <span className="inline-flex items-center gap-1 font-mono text-zinc-500">
                                  <Clock className="w-3 h-3" />
                                  {t.start}
                                  {t.end ? ` - ${t.end}` : ''}
                                </span>
                              )}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => onDeleteRecurringTask(t.id)}
                            className="text-zinc-400 hover:text-red-500 p-1.5 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer transition shrink-0"
                            title="Xóa việc lặp lại này"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Add New Recurring Task Form */}
              <div className="p-3.5 rounded-xl border border-zinc-200/80 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-800/40 space-y-3">
                <div className="lbl !mb-1">Thêm việc lặp lại mới</div>
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                  <input
                    className="inp sm:col-span-8 text-sm"
                    placeholder="Tên việc định kỳ (vd: Đi bộ 30p, Lên 3 MITs…)"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.nativeEvent.isComposing) handleCreateRecurring();
                    }}
                  />
                  <select
                    className="inp sm:col-span-4 text-xs"
                    value={areaId}
                    onChange={(e) => setAreaId(e.target.value)}
                  >
                    {areas.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.ic} {a.n}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                  <div className="sm:col-span-4">
                    <input
                      className="inp text-xs font-mono"
                      placeholder="Khung giờ (vd: 08:00-08:30)"
                      value={timeRaw}
                      onChange={(e) => setTimeRaw(e.target.value)}
                    />
                  </div>
                  <div className="sm:col-span-5">
                    <select
                      className="inp text-xs"
                      value={recurrence}
                      onChange={(e) => setRecurrence(e.target.value as RecurrenceType)}
                    >
                      <option value="daily">Hằng ngày (T2 - CN)</option>
                      <option value="weekdays">Ngày làm việc (T2 - T6)</option>
                      <option value="weekends">Cuối tuần (T7, CN)</option>
                      <option value="custom">Tùy chọn ngày trong tuần</option>
                    </select>
                  </div>
                  <div className="sm:col-span-3 flex items-center">
                    <label className="flex items-center gap-1.5 text-xs text-zinc-600 dark:text-zinc-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={isMit}
                        onChange={(e) => setIsMit(e.target.checked)}
                        className="accent-amber-500 rounded cursor-pointer"
                      />
                      <span>Đánh dấu MIT ★</span>
                    </label>
                  </div>
                </div>

                {recurrence === 'custom' && (
                  <div className="flex items-center gap-1.5 pt-1">
                    <span className="text-xs text-zinc-500 mr-1">Các ngày:</span>
                    {DAYS_NAMES.map((dName, idx) => {
                      const sel = selectedDays.includes(idx);
                      return (
                        <button
                          key={dName}
                          type="button"
                          onClick={() => toggleDaySelection(idx)}
                          className={`w-7 h-7 rounded-lg text-xs font-medium cursor-pointer transition ${
                            sel
                              ? 'bg-indigo-600 text-white shadow-sm'
                              : 'bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300'
                          }`}
                        >
                          {dName}
                        </button>
                      );
                    })}
                  </div>
                )}

                <div className="flex justify-end pt-1">
                  <button
                    type="button"
                    onClick={handleCreateRecurring}
                    disabled={!title.trim()}
                    className="btn-p !py-1 !px-3 text-xs flex items-center gap-1.5"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Lưu việc định kỳ</span>
                  </button>
                </div>
              </div>
            </>
          ) : (
            <>
              {/* Routine Templates Tab */}
              <div className="flex items-center justify-between">
                <div className="lbl !mb-0">Các mẫu chuỗi thói quen (1-click thêm vào ngày)</div>
                {!showAddRoutine && (
                  <button
                    type="button"
                    onClick={() => setShowAddRoutine(true)}
                    className="btn !py-1 !px-2.5 text-xs flex items-center gap-1"
                  >
                    <Plus className="w-3 h-3" />
                    <span>Tạo mẫu mới</span>
                  </button>
                )}
              </div>

              {/* Routine Template Cards */}
              <div className="grid grid-cols-1 gap-3">
                {routineTemplates.length === 0 ? (
                  <div className="text-center py-8 text-xs text-zinc-400 border border-dashed border-zinc-200 dark:border-zinc-800 rounded-xl">
                    Chưa có mẫu chuỗi thói quen nào. Bấm &quot;+ Tạo mẫu mới&quot; để tự thiết lập chuỗi việc 1-click.
                  </div>
                ) : (
                routineTemplates.map((rt) => (
                  <div
                    key={rt.id}
                    className="card !p-4 border border-zinc-200/80 dark:border-zinc-800 bg-white dark:bg-zinc-900"
                  >
                    <div className="flex items-start justify-between gap-3 mb-2">
                      <div className="flex items-center gap-2">
                        <span className="text-xl">{rt.icon || '✨'}</span>
                        <div>
                          <div className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                            {rt.name}
                          </div>
                          {rt.description && (
                            <div className="text-xs text-zinc-500">{rt.description}</div>
                          )}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => onApplyRoutineToToday(rt)}
                          className="btn-p !py-1 !px-2.5 text-xs flex items-center gap-1 shadow-sm"
                          title="Thêm toàn bộ các việc trong mẫu này vào danh sách việc hôm nay"
                        >
                          <Check className="w-3 h-3" />
                          <span>Áp dụng hôm nay</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteRoutineTemplate(rt.id)}
                          className="text-zinc-400 hover:text-red-500 p-1 rounded cursor-pointer"
                          title="Xóa mẫu này"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="space-y-1.5 pl-7 mt-2">
                      {rt.items.map((it, idx) => {
                        const a = getAreaObj(it.area);
                        return (
                          <div
                            key={idx}
                            className="flex items-center gap-2 text-xs py-1 px-2 rounded-lg bg-zinc-50 dark:bg-zinc-800/50"
                          >
                            <span className="text-zinc-400">•</span>
                            <span className="flex-1 font-medium text-zinc-700 dark:text-zinc-200">
                              {it.title}
                            </span>
                            {it.mit && (
                              <span className="text-amber-500 text-xs" title="MIT">
                                ★
                              </span>
                            )}
                            {it.time && (
                              <span className="font-mono text-[11px] text-zinc-500">{it.time}</span>
                            )}
                            <span className="text-[10px] text-zinc-400">{a.ic}</span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))
                )}
              </div>

              {/* Add Custom Routine Template Form */}
              {showAddRoutine && (
                <div className="p-4 rounded-xl border border-indigo-200 dark:border-indigo-800 bg-indigo-50/40 dark:bg-indigo-950/20 space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="text-sm font-semibold text-indigo-950 dark:text-indigo-200">
                      Tạo mẫu chuỗi thói quen mới
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowAddRoutine(false)}
                      className="text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 text-xs"
                    >
                      Đóng
                    </button>
                  </div>

                  <div className="flex gap-2">
                    <input
                      className="inp !w-14 text-center text-lg"
                      value={rtIcon}
                      onChange={(e) => setRtIcon(e.target.value)}
                      placeholder="✨"
                      title="Biểu tượng mẫu"
                    />
                    <input
                      className="inp flex-1 text-sm font-medium"
                      placeholder="Tên mẫu (vd: Chuỗi tập trung buổi chiều…)"
                      value={rtName}
                      onChange={(e) => setRtName(e.target.value)}
                    />
                  </div>
                  <input
                    className="inp text-xs"
                    placeholder="Mô tả ngắn gọn mục tiêu của chuỗi thói quen này…"
                    value={rtDesc}
                    onChange={(e) => setRtDesc(e.target.value)}
                  />

                  <div className="space-y-2 pt-1">
                    <div className="text-xs font-semibold text-zinc-500">Các bước trong mẫu:</div>
                    {rtItems.map((it, idx) => (
                      <div key={idx} className="flex items-center gap-1.5">
                        <span className="text-xs text-zinc-400 w-4 tabular-nums">{idx + 1}.</span>
                        <input
                          className="inp flex-1 text-xs"
                          placeholder="Tên công việc hoặc thói quen…"
                          value={it.title}
                          onChange={(e) => {
                            const next = [...rtItems];
                            next[idx].title = e.target.value;
                            setRtItems(next);
                          }}
                        />
                        <input
                          className="inp !w-24 text-xs font-mono"
                          placeholder="Giờ (tuỳ chọn)"
                          value={it.time || ''}
                          onChange={(e) => {
                            const next = [...rtItems];
                            next[idx].time = e.target.value;
                            setRtItems(next);
                          }}
                        />
                        <select
                          className="inp !w-auto text-xs"
                          value={it.area}
                          onChange={(e) => {
                            const next = [...rtItems];
                            next[idx].area = e.target.value;
                            setRtItems(next);
                          }}
                        >
                          {areas.map((a) => (
                            <option key={a.id} value={a.id}>
                              {a.ic}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          onClick={() => {
                            if (rtItems.length > 1) {
                              setRtItems(rtItems.filter((_, i) => i !== idx));
                            }
                          }}
                          className="text-zinc-400 hover:text-red-500 p-1"
                        >
                          ×
                        </button>
                      </div>
                    ))}
                    <button
                      type="button"
                      onClick={() =>
                        setRtItems([
                          ...rtItems,
                          { title: '', area: areas[0]?.id || 'work', time: '' },
                        ])
                      }
                      className="text-xs text-indigo-600 dark:text-indigo-400 font-medium hover:underline flex items-center gap-1 pt-1"
                    >
                      <Plus className="w-3 h-3" />
                      <span>Thêm bước tiếp theo</span>
                    </button>
                  </div>

                  <div className="flex justify-end gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setShowAddRoutine(false)}
                      className="btn !py-1 text-xs"
                    >
                      Hủy
                    </button>
                    <button
                      type="button"
                      onClick={handleCreateRoutine}
                      disabled={!rtName.trim()}
                      className="btn-p !py-1 !px-3 text-xs"
                    >
                      Lưu mẫu
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
