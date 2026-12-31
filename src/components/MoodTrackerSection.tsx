import React, { useMemo, useState } from 'react';
import { Check, ChevronLeft, ChevronRight, Pencil, Plus, Trash2, X } from 'lucide-react';
import type { HabitItem, HabitLegendItem, LegendEffect } from '../types';
import {
  P2,
  T0,
  daysInMonth,
  dm,
  dmFull,
  parseLogStatusIds,
  serializeLogStatusIds,
  uid,
} from '../utils/date';
import {
  buildMoodColorBackground,
  findMoodHabits,
  findPrimaryMoodHabit,
  formatMoodLabel,
  getEffectiveMoodForDate,
  getMoodLegendOptions,
  isLightHexColor,
  type MoodStore,
} from '../utils/mood';

interface MoodTrackerSectionProps {
  variant: 'full' | 'compact' | 'embedded';
  year: number;
  moodStore: MoodStore;
  habits: HabitItem[];
  targetDate?: string;
  onSetHabitLog?: (habitId: string, date: string, statusId: string | null) => void;
  onUpdateHabit?: (habitId: string, patch: Partial<HabitItem>) => void;
  onCreateMoodHabit?: (firstOption: HabitLegendItem) => void;
  onUpdateMoodNote: (date: string, note: string) => void;
  onToast?: (msg: string) => void;
}

const DN = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];

const QUICK_COLOR_SWATCHES = [
  '#C8E6C9',
  '#A7F3D0',
  '#BAE6FD',
  '#E0D4FC',
  '#FDE68A',
  '#FDBA74',
  '#FBCFE8',
  '#D1D5DB',
  '#6488B4',
  '#10B981',
  '#F59E0B',
  '#EC4899',
];

const isValidHex = (v: string): boolean => /^#[0-9a-fA-F]{6}$/.test(v.trim());

const normalizeHex = (v: string): string => {
  const s = v.trim();
  if (/^[0-9a-fA-F]{6}$/.test(s)) return `#${s.toUpperCase()}`;
  if (/^#[0-9a-fA-F]{6}$/.test(s)) return s.toUpperCase();
  return s;
};

const effectToPoints = (eff: LegendEffect): number => {
  if (eff === 'add') return 1;
  if (eff === 'half') return 0.5;
  if (eff === 'neg_half') return -0.5;
  if (eff === 'neg_one') return -1;
  return 0;
};

export const MoodTrackerSection: React.FC<MoodTrackerSectionProps> = ({
  variant,
  year,
  moodStore,
  habits,
  targetDate,
  onSetHabitLog,
  onUpdateHabit,
  onCreateMoodHabit,
  onUpdateMoodNote,
  onToast,
}) => {
  const today = T0();
  const [selectedDate, setSelectedDate] = useState<string>(() => targetDate || today);
  const [viewMonth, setViewMonth] = useState<number>(() => {
    const d = targetDate || today;
    const m = Number(d.slice(5, 7));
    return Number.isFinite(m) && m >= 1 && m <= 12 ? m - 1 : new Date().getMonth();
  });
  const [viewYear, setViewYear] = useState<number>(() => {
    const d = targetDate || today;
    const y = Number(d.slice(0, 4));
    return Number.isFinite(y) ? y : year;
  });

  // Inline option manager state (+ Thêm mục / Sửa / Xóa)
  const [manageMode, setManageMode] = useState<boolean>(false);
  const [formOpen, setFormOpen] = useState<boolean>(false);
  const [editingOptionId, setEditingOptionId] = useState<string | null>(null);
  const [optLabel, setOptLabel] = useState<string>('');
  const [optColor, setOptColor] = useState<string>('#A7F3D0');
  const [optHex, setOptHex] = useState<string>('#A7F3D0');
  const [optEffect, setOptEffect] = useState<LegendEffect>('none');

  const activeDate = variant === 'full' ? selectedDate : targetDate || today;
  const moodHabits = useMemo(() => findMoodHabits(habits), [habits]);
  const moodHabit = useMemo(() => findPrimaryMoodHabit(habits), [habits]);
  const moodOptions = useMemo(() => getMoodLegendOptions(moodHabit), [moodHabit]);

  const selectedIds = useMemo(() => {
    for (const mh of moodHabits) {
      const ids = parseLogStatusIds(mh.log?.[activeDate]);
      if (ids.length > 0) return ids;
    }
    return [];
  }, [moodHabits, activeDate]);

  const selectedIdSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const selectedOptions = useMemo(
    () => moodOptions.filter((o) => selectedIdSet.has(o.id)),
    [moodOptions, selectedIdSet]
  );

  const [splashMood, setSplashMood] = useState<{ id: string; nonce: number } | null>(null);

  const activeNote = moodStore.byDate[activeDate]?.note || '';

  const handleToggleOption = (option: HabitLegendItem) => {
    if (!moodHabit || !onSetHabitLog) return;
    const exists = selectedIdSet.has(option.id);
    if (!exists) {
      setSplashMood({ id: option.id, nonce: Date.now() });
    }
    const nextIds = exists
      ? selectedIds.filter((id) => id !== option.id)
      : [...selectedIds, option.id];
    const serialized = serializeLogStatusIds(nextIds);
    const statusStr = serialized === null ? null : serialized === 1 ? 'done' : String(serialized);
    onSetHabitLog(moodHabit.id, activeDate, statusStr);
  };

  const handleClearDateMood = () => {
    if (!onSetHabitLog) return;
    moodHabits.forEach((mh) => {
      if (mh.log?.[activeDate]) {
        onSetHabitLog(mh.id, activeDate, null);
      }
    });
  };

  const openAddForm = () => {
    setEditingOptionId(null);
    setOptLabel('');
    setOptColor('#A7F3D0');
    setOptHex('#A7F3D0');
    setOptEffect('none');
    setFormOpen(true);
  };

  const openEditForm = (item: HabitLegendItem) => {
    setEditingOptionId(item.id);
    setOptLabel(item.label);
    const c = isValidHex(item.color) ? item.color.toUpperCase() : '#6488B4';
    setOptColor(c);
    setOptHex(c);
    setOptEffect(item.effect || 'none');
    setFormOpen(true);
  };

  const closeForm = () => {
    setFormOpen(false);
    setEditingOptionId(null);
  };

  const handleSaveOption = () => {
    const label = optLabel.trim();
    if (!label) return;
    const norm = normalizeHex(optHex);
    const finalColor = isValidHex(norm) ? norm : optColor;
    const points = effectToPoints(optEffect);

    if (!moodHabit) {
      const firstItem: HabitLegendItem = {
        id: `lbl_${uid()}`,
        label,
        color: finalColor,
        points,
        effect: optEffect,
      };
      onCreateMoodHabit?.(firstItem);
      closeForm();
      onToast?.(`Đã tạo mục "${label}" trong Mood`);
      return;
    }

    if (!onUpdateHabit) return;
    const existing = moodHabit.legend || [];

    if (editingOptionId) {
      const isBuiltin =
        editingOptionId === 'done' || editingOptionId === 'min' || editingOptionId === 'rest';
      const updatedItem: HabitLegendItem = {
        id: editingOptionId,
        label,
        color: finalColor,
        points,
        effect: optEffect,
        ...(isBuiltin ? { builtin: true } : {}),
      };
      const hasInLegend = existing.some((x) => x.id === editingOptionId);
      const nextLegend = hasInLegend
        ? existing.map((x) => (x.id === editingOptionId ? updatedItem : x))
        : [...existing, updatedItem];
      const patch: Partial<HabitItem> = { legend: nextLegend };
      if (editingOptionId === 'done') patch.color = finalColor;
      onUpdateHabit(moodHabit.id, patch);
      closeForm();
      onToast?.(`Đã cập nhật mục "${label}"`);
      return;
    }

    const nextItem: HabitLegendItem = {
      id: `lbl_${uid()}`,
      label,
      color: finalColor,
      points,
      effect: optEffect,
    };
    onUpdateHabit(moodHabit.id, { legend: [...existing, nextItem] });
    closeForm();
    onToast?.(`Đã thêm mục "${label}" vào Mood`);
  };

  const handleDeleteOption = (item: HabitLegendItem) => {
    if (!moodHabit || !onUpdateHabit) return;
    const usedCount = Object.values(moodHabit.log || {}).filter((v) =>
      parseLogStatusIds(v).includes(item.id)
    ).length;
    if (usedCount > 0) {
      const ok = window.confirm(
        `Xóa mục "${item.label}" khỏi Mood? (${usedCount} ngày đang gắn mục này sẽ bỏ chọn mục này)`
      );
      if (!ok) return;
    }

    const nextLegend = (moodHabit.legend || []).filter((x) => x.id !== item.id);
    const nextLog = { ...moodHabit.log };
    Object.keys(nextLog).forEach((d) => {
      const remaining = parseLogStatusIds(nextLog[d]).filter((id) => id !== item.id);
      const serialized = serializeLogStatusIds(remaining);
      if (serialized === null) delete nextLog[d];
      else nextLog[d] = serialized;
    });

    const isBuiltin = item.id === 'done' || item.id === 'min' || item.id === 'rest';
    const patch: Partial<HabitItem> = { legend: nextLegend, log: nextLog };
    if (isBuiltin) {
      const hidden = new Set(moodHabit.hiddenBuiltins || []);
      hidden.add(item.id);
      patch.hiddenBuiltins = Array.from(hidden);
    }
    onUpdateHabit(moodHabit.id, patch);
    if (editingOptionId === item.id) closeForm();
    onToast?.(`Đã xóa mục "${item.label}"`);
  };

  const renderInlineOptionForm = () => {
    if (!formOpen) return null;
    return (
      <div className="mt-2 p-3 rounded-xl bg-[#EEF2F6]/85 dark:bg-[#2A323D] border border-[#E2E5EA] dark:border-[#333B47] space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11.5px] font-semibold uppercase tracking-wider text-[#526071] dark:text-[#A0AEC0]">
            {editingOptionId ? 'Sửa mục Mood' : 'Thêm mục mới vào Mood'}
          </span>
          <button
            type="button"
            onClick={closeForm}
            className="text-[#526071] hover:text-[#1F2937] dark:hover:text-[#F3F4F6] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            autoFocus
            type="text"
            className="inp !py-1.5 !px-3 !text-[13px] flex-1 min-w-[160px]"
            placeholder="Tên cảm xúc / mức độ (vd: Bình an, Tập trung…)"
            value={optLabel}
            onChange={(e) => setOptLabel(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                e.preventDefault();
                handleSaveOption();
              } else if (e.key === 'Escape') {
                closeForm();
              }
            }}
          />
          <select
            className="inp !w-auto !py-1.5 !px-2.5 !text-[12.5px]"
            value={optEffect}
            onChange={(e) => setOptEffect(e.target.value as LegendEffect)}
            title="Điểm số (tùy chọn)"
          >
            <option value="none">Không tính điểm (0đ)</option>
            <option value="add">+1đ</option>
            <option value="half">+0.5đ</option>
            <option value="freeze">Giữ streak</option>
            <option value="neg_half">-0.5đ</option>
            <option value="neg_one">-1đ</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {QUICK_COLOR_SWATCHES.map((hex) => (
            <button
              key={hex}
              type="button"
              onClick={() => {
                setOptColor(hex);
                setOptHex(hex);
              }}
              style={{ backgroundColor: hex }}
              className={`w-5 h-5 rounded-full cursor-pointer border border-black/15 transition ${
                optColor.toUpperCase() === hex.toUpperCase()
                  ? 'ring-2 ring-offset-1 ring-[#6488B4] scale-110'
                  : 'hover:scale-110'
              }`}
              title={hex}
            />
          ))}
          <input
            type="color"
            value={isValidHex(optColor) ? optColor : '#A7F3D0'}
            onChange={(e) => {
              const up = e.target.value.toUpperCase();
              setOptColor(up);
              setOptHex(up);
            }}
            className="w-6 h-6 rounded-md cursor-pointer border border-[#E2E5EA] bg-transparent p-0"
            title="Chọn màu tùy ý"
          />
          <input
            type="text"
            value={optHex}
            onChange={(e) => {
              setOptHex(e.target.value);
              const n = normalizeHex(e.target.value);
              if (isValidHex(n)) setOptColor(n);
            }}
            maxLength={7}
            placeholder="#A7F3D0"
            className="inp !w-24 !py-1 !px-2 !text-[11.5px] font-mono uppercase"
          />
          <div className="flex items-center gap-1.5 ml-auto">
            <button type="button" onClick={closeForm} className="btn !py-1 !px-3 !text-[12px]">
              Hủy
            </button>
            <button
              type="button"
              onClick={handleSaveOption}
              disabled={!optLabel.trim()}
              className="btn-p !py-1 !px-3.5 !text-[12px]"
            >
              Lưu
            </button>
          </div>
        </div>
      </div>
    );
  };

  const rainbowMoodColors = moodOptions.length >= 2
    ? moodOptions.slice(0, 6).map((o) => o.color)
    : ['#C8E6C9', '#A7F3D0', '#BAE6FD', '#E0D4FC', '#FDE68A', '#FBCFE8'];
  const rainbowMoodGradient = `linear-gradient(90deg, ${rainbowMoodColors.join(', ')})`;

  if (variant === 'embedded') {
    return (
      <div className="space-y-2.5">
        <div
          aria-hidden="true"
          style={{
            height: '6px',
            borderRadius: '999px',
            marginBottom: '4px',
            background: rainbowMoodGradient,
          }}
        />
        <div className="flex items-center justify-between gap-2">
          <span className="text-[13.5px] font-semibold text-[#1F2937] dark:text-[#F3F4F6] leading-snug">
            Hôm nay của bạn mang màu gì?
          </span>
          <div className="flex items-center gap-1 shrink-0">
            {selectedIds.length > 0 && (
              <button
                type="button"
                onClick={handleClearDateMood}
                title="Bỏ chọn Mood ngày này"
                className="p-1.5 rounded-full text-[#526071] hover:text-rose-500 hover:bg-[#EEF2F6] dark:hover:bg-[#2A323D] cursor-pointer shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
            {moodHabit && onUpdateHabit && (
              <button
                type="button"
                onClick={() => setManageMode((p) => !p)}
                title={manageMode ? 'Xong chỉnh sửa mục' : 'Sửa / Xóa các mục Mood'}
                className={`p-1.5 rounded-full transition cursor-pointer ${
                  manageMode
                    ? 'bg-[#DCE7F3] text-[#284A70] font-semibold dark:bg-[#7CA0CC]/25 dark:text-[#DCE8F5]'
                    : 'text-[#526071] hover:bg-[#EEF2F6] dark:hover:bg-[#2A323D]'
                }`}
              >
                <Pencil className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        <div
          style={{
            borderBottom: '3px double #EAE3D7',
            paddingBottom: '8px',
          }}
          className="flex items-center flex-wrap gap-2 dark:!border-b-[#333B47]"
        >
          {moodOptions.length > 0 ? (
            moodOptions.map((item) => {
              const displayLabel = formatMoodLabel(item.label);
              const isSelected = selectedIdSet.has(item.id);
              const lightBg = isLightHexColor(item.color);
              const isSplashing = splashMood?.id === item.id;
              return (
                <div key={item.id} className="inline-flex flex-col items-center">
                  <button
                    type="button"
                    onClick={() => handleToggleOption(item)}
                    title={displayLabel}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[13px] font-medium transition cursor-pointer border ${
                      isSelected
                        ? 'border-[#6488B4] ring-1 ring-[#6488B4]/50 font-semibold shadow-xs'
                        : 'border-black/10 hover:border-[#6488B4]/70'
                    }`}
                    style={{
                      position: 'relative',
                      overflow: 'visible',
                      backgroundColor: item.color,
                      color: lightBg ? '#1F2937' : '#FFFFFF',
                    }}
                  >
                    {isSelected && (
                      <span
                        key={isSplashing ? splashMood.nonce : 'settled'}
                        aria-hidden="true"
                        className={isSplashing ? 'mood-watercolor-splash' : undefined}
                        style={{
                          position: 'absolute',
                          inset: '-6px',
                          borderRadius: '999px',
                          backgroundColor: item.color,
                          pointerEvents: 'none',
                          zIndex: 0,
                          ...(!isSplashing
                            ? {
                                transform: 'scale(1.25)',
                                opacity: 0.12,
                              }
                            : {}),
                        }}
                      />
                    )}
                    <span
                      style={{ position: 'relative', zIndex: 1 }}
                      className={`w-3 h-3 rounded-full flex items-center justify-center shrink-0 border ${
                        isSelected
                          ? 'bg-white border-[#6488B4] text-[#6488B4]'
                          : 'bg-white/70 border-black/15 text-transparent'
                      }`}
                    >
                      <Check className="w-2 h-2 stroke-[3]" />
                    </span>
                    <span style={{ position: 'relative', zIndex: 1 }} className="whitespace-nowrap">
                      {displayLabel}
                    </span>
                  </button>
                  <span
                    aria-hidden="true"
                    style={{
                      width: '3px',
                      height: '3px',
                      borderRadius: '999px',
                      margin: '3px auto 0',
                      pointerEvents: 'none',
                      backgroundColor: item.color,
                      opacity: isSelected ? 1 : 0.45,
                    }}
                  />
                  {manageMode && moodHabit && onUpdateHabit && (
                    <div className="inline-flex items-center gap-0.5">
                      <button
                        type="button"
                        onClick={() => openEditForm(item)}
                        title={`Sửa "${displayLabel}"`}
                        className="p-0.5 text-[#526071] hover:text-[#6488B4] cursor-pointer"
                      >
                        <Pencil className="w-2.5 h-2.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteOption(item)}
                        title={`Xóa "${displayLabel}"`}
                        className="p-0.5 text-[#526071] hover:text-rose-500 cursor-pointer"
                      >
                        <Trash2 className="w-2.5 h-2.5" />
                      </button>
                    </div>
                  )}
                </div>
              );
            })
          ) : (
            <span className="text-[11.5px] text-[#526071] dark:text-[#A0AEC0]">
              Chưa có mục Mood nào
            </span>
          )}
        </div>

        {renderInlineOptionForm()}
      </div>
    );
  }

  if (variant === 'compact') {
    return (
      <div className="bg-white dark:bg-[#21262E] border border-[#E2E5EA] dark:border-[#333B47] rounded-2xl px-3.5 py-2.5 shadow-[var(--shadow-soft)] space-y-2">
        <div
          aria-hidden="true"
          style={{
            height: '6px',
            borderRadius: '999px',
            marginBottom: '2px',
            background: rainbowMoodGradient,
          }}
        />
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-2 flex-wrap shrink-0">
            <span className="text-[13.5px] font-semibold text-[#1F2937] dark:text-[#F3F4F6]">
              Hôm nay của bạn mang màu gì?
            </span>
            <span className="text-[12px] text-[#526071] dark:text-[#A0AEC0] tabular-nums whitespace-nowrap">
              ({activeDate === today ? `Hôm nay ${dm(activeDate)}` : dm(activeDate)})
            </span>
            <button
              type="button"
              onClick={openAddForm}
              title="Thêm mục Mood mới"
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-[#E2E5EA] dark:border-[#333B47] bg-[#EEF2F6] dark:bg-[#2A323D] text-[11.5px] font-medium text-[#3E5A7E] dark:text-[#9EC0E2] hover:bg-[#E6EEF7] cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Thêm mục</span>
            </button>
            {moodHabit && onUpdateHabit && (
              <button
                type="button"
                onClick={() => setManageMode((p) => !p)}
                title={manageMode ? 'Xong chỉnh sửa mục' : 'Sửa / Xóa các mục Mood'}
                className={`p-1.5 rounded-md border transition cursor-pointer ${
                  manageMode
                    ? 'border-[#B8CCE3] bg-[#DCE7F3] text-[#284A70] dark:bg-[#7CA0CC]/25 dark:border-[#7CA0CC]/45 dark:text-[#DCE8F5]'
                    : 'border-[#E2E5EA] dark:border-[#333B47] text-[#526071] hover:bg-[#EEF2F6]'
                }`}
              >
                <Pencil className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="flex items-center flex-wrap gap-1.5">
            {moodOptions.length > 0 ? (
              moodOptions.map((item) => {
                const displayLabel = formatMoodLabel(item.label);
                const isSelected = selectedIdSet.has(item.id);
                const lightBg = isLightHexColor(item.color);
                return (
                  <div key={item.id} className="group/opt inline-flex flex-col items-center">
                    <button
                      type="button"
                      onClick={() => handleToggleOption(item)}
                      title={displayLabel}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[8px] text-[13px] font-medium transition cursor-pointer border ${
                        isSelected
                          ? 'border-[#6488B4] ring-1 ring-[#6488B4]/50 font-semibold shadow-xs'
                          : 'border-[#E2E5EA] dark:border-[#333B47] hover:border-[#6488B4]/70'
                      }`}
                      style={{
                        backgroundColor: item.color,
                        color: lightBg ? '#1F2937' : '#FFFFFF',
                      }}
                    >
                      <span
                        className={`w-3.5 h-3.5 rounded-full flex items-center justify-center shrink-0 border ${
                          isSelected
                            ? 'bg-white border-[#6488B4] text-[#6488B4]'
                            : 'bg-white/70 border-black/15 text-transparent'
                        }`}
                      >
                        <Check className="w-2.5 h-2.5 stroke-[3]" />
                      </span>
                      <span className="whitespace-nowrap">{displayLabel}</span>
                    </button>
                    <span
                      aria-hidden="true"
                      style={{
                        width: '3px',
                        height: '3px',
                        borderRadius: '999px',
                        margin: '3px auto 0',
                        pointerEvents: 'none',
                        backgroundColor: item.color,
                        opacity: isSelected ? 1 : 0.45,
                      }}
                    />
                    {manageMode && moodHabit && onUpdateHabit && (
                      <div className="inline-flex items-center gap-0.5">
                        <button
                          type="button"
                          onClick={() => openEditForm(item)}
                          title={`Sửa "${displayLabel}"`}
                          className="p-0.5 text-[#526071] hover:text-[#6488B4] cursor-pointer"
                        >
                          <Pencil className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteOption(item)}
                          title={`Xóa "${displayLabel}"`}
                          className="p-0.5 text-[#526071] hover:text-rose-500 cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    )}
                  </div>
                );
              })
            ) : (
              <span className="text-[11.5px] text-[#526071] dark:text-[#A0AEC0]">
                Chưa có mục Mood nào · bấm &quot;+ Thêm mục&quot; để thêm
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 flex-1 min-w-[180px]">
            <input
              type="text"
              className="inp !py-1.5 !px-3 !text-[13px] flex-1 !bg-[#EEF2F6]/60 dark:!bg-[#2A323D]"
              placeholder={
                selectedOptions.length > 0
                  ? `Ghi chú cho ${selectedOptions.map((x) => formatMoodLabel(x.label)).join(', ')}…`
                  : `Ghi chú ngắn cho ngày ${dm(activeDate)}…`
              }
              value={activeNote}
              onChange={(e) => onUpdateMoodNote(activeDate, e.target.value)}
            />
            {selectedIds.length > 0 && (
              <button
                type="button"
                onClick={handleClearDateMood}
                title="Bỏ chọn Mood ngày này"
                className="p-1 rounded-lg text-[#526071] hover:text-rose-500 hover:bg-[#EEF2F6] cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {renderInlineOptionForm()}
      </div>
    );
  }

  // Full 2-column variant for Habit Tracker
  const firstDayOfMonth = new Date(viewYear, viewMonth, 1);
  const startOffset = (firstDayOfMonth.getDay() + 6) % 7;
  const dimMonth = daysInMonth(viewYear, viewMonth);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[minmax(260px,36%)_1fr] gap-4 items-stretch mb-5">
      {/* Left column: Compact monthly calendar colored directly by real Mood habit logs */}
      <div className="bg-white dark:bg-[#21262E] border border-[#E2E5EA] dark:border-[#333B47] rounded-2xl p-4 shadow-[var(--shadow-soft)] flex flex-col justify-between">
        <div className="flex items-center justify-between gap-2 mb-3">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => {
                if (viewMonth === 0) {
                  setViewMonth(11);
                  setViewYear((y) => y - 1);
                } else {
                  setViewMonth((m) => m - 1);
                }
              }}
              className="p-1 rounded-lg border border-[#E2E5EA] dark:border-[#333B47] text-[#526071] hover:bg-[#EEF2F6] dark:hover:bg-[#2A323D] cursor-pointer"
              title="Tháng trước"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <span className="text-[13px] font-semibold text-[#1F2937] dark:text-[#F3F4F6] px-1.5 tabular-nums">
              Tháng {viewMonth + 1} / {viewYear}
            </span>
            <button
              type="button"
              onClick={() => {
                if (viewMonth === 11) {
                  setViewMonth(0);
                  setViewYear((y) => y + 1);
                } else {
                  setViewMonth((m) => m + 1);
                }
              }}
              className="p-1.5 rounded-lg border border-[#E2E5EA] dark:border-[#333B47] text-[#526071] hover:bg-[#EEF2F6] dark:hover:bg-[#2A323D] cursor-pointer"
              title="Tháng sau"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
          <button
            type="button"
            onClick={() => {
              setSelectedDate(today);
              setViewMonth(Number(today.slice(5, 7)) - 1);
              setViewYear(Number(today.slice(0, 4)));
            }}
            className="text-[11.5px] font-medium px-2.5 py-1 rounded-md bg-[#EEF2F6] dark:bg-[#2A323D] text-[#3E5A7E] dark:text-[#9EC0E2] hover:bg-[#E6EEF7] cursor-pointer"
          >
            Hôm nay
          </button>
        </div>

        <div className="grid grid-cols-7 gap-1 text-center text-[11.5px] font-semibold text-[#526071] dark:text-[#A0AEC0] mb-1">
          {DN.map((d) => (
            <div key={d}>{d}</div>
          ))}
        </div>

        <div className="grid grid-cols-7 gap-1">
          {Array.from({ length: startOffset }, (_, idx) => (
            <div key={`empty-${idx}`} className="h-8" />
          ))}
          {Array.from({ length: dimMonth }, (_, idx) => {
            const dayNum = idx + 1;
            const ds = `${viewYear}-${P2(viewMonth + 1)}-${P2(dayNum)}`;
            const effMood = getEffectiveMoodForDate(ds, moodStore, habits);
            const matchedItems = effMood?.selectedItems || [];
            const hasColor = matchedItems.length > 0 || Boolean(effMood?.color);
            const bgValue =
              matchedItems.length > 0
                ? buildMoodColorBackground(matchedItems)
                : effMood?.color || undefined;
            const primaryHex = matchedItems[0]?.color || effMood?.color || '';
            const lightText = primaryHex ? isLightHexColor(primaryHex) : true;
            const isToday = ds === today;
            const isSelected = ds === activeDate;
            const noteForDay = moodStore.byDate[ds]?.note || '';

            return (
              <button
                key={ds}
                type="button"
                onClick={() => setSelectedDate(ds)}
                title={
                  effMood
                    ? `${dmFull(ds)} · ${formatMoodLabel(effMood.label)}${noteForDay ? ` — ${noteForDay}` : ''}`
                    : `${dmFull(ds)} · Chưa chọn Mood`
                }
                style={
                  hasColor && bgValue
                    ? {
                        background: bgValue,
                        color: lightText ? '#1F2937' : '#FFFFFF',
                      }
                    : undefined
                }
                className={`h-8 rounded-[7px] text-[12px] font-medium tabular-nums transition cursor-pointer flex items-center justify-center ${
                  hasColor
                    ? 'font-semibold shadow-xs'
                    : 'bg-[#EEF2F6] dark:bg-[#2A323D] text-[#526071] dark:text-[#A0AEC0] hover:bg-[#E6EEF7]'
                } ${
                  isToday
                    ? 'ring-2 ring-[#6488B4] z-10'
                    : isSelected
                      ? 'ring-2 ring-[#1F2937]/60 dark:ring-white/75'
                      : ''
                }`}
              >
                {dayNum}
              </button>
            );
          })}
        </div>
      </div>

      {/* Right column: Dynamic horizontal options from user's real Mood habit */}
      <div className="bg-white dark:bg-[#21262E] border border-[#E2E5EA] dark:border-[#333B47] rounded-2xl p-4 shadow-[var(--shadow-soft)] flex flex-col justify-between gap-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-[16px] font-semibold text-[#1F2937] dark:text-[#F3F4F6]">
                Hôm nay của bạn mang màu gì?
              </h2>
              <button
                type="button"
                onClick={openAddForm}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#E2E5EA] dark:border-[#333B47] bg-[#EEF2F6] dark:bg-[#2A323D] text-[11.5px] font-medium text-[#3E5A7E] dark:text-[#9EC0E2] hover:bg-[#E6EEF7] cursor-pointer"
                title="Thêm mục con mới vào Mood"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Thêm mục</span>
              </button>
              {moodHabit && onUpdateHabit && (
                <button
                  type="button"
                  onClick={() => setManageMode((p) => !p)}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11.5px] transition cursor-pointer ${
                    manageMode
                      ? 'border-[#B8CCE3] bg-[#DCE7F3] text-[#284A70] font-semibold dark:bg-[#7CA0CC]/25 dark:border-[#7CA0CC]/45 dark:text-[#DCE8F5]'
                      : 'border-[#E2E5EA] dark:border-[#333B47] font-medium text-[#526071] dark:text-[#A0AEC0] hover:bg-[#EEF2F6]'
                  }`}
                  title="Bật/tắt chế độ sửa hoặc xóa mục Mood"
                >
                  <Pencil className="w-3.5 h-3.5" />
                  <span>{manageMode ? 'Xong' : 'Sửa / Xóa'}</span>
                </button>
              )}
            </div>
            <p className="text-[12px] text-[#526071] dark:text-[#A0AEC0] mt-0.5 tabular-nums">
              {activeDate === today
                ? `Hôm nay (${dmFull(activeDate)}) · Có thể chọn một hoặc nhiều mục trong cùng ngày`
                : `Đang chọn ngày ${dmFull(activeDate)} · Bấm vào ô lịch bên trái để đổi ngày`}
            </p>
          </div>
          {selectedIds.length > 0 && (
            <button
              type="button"
              onClick={handleClearDateMood}
              className="text-[11.5px] text-[#526071] hover:text-rose-500 px-2.5 py-1 rounded-lg hover:bg-[#EEF2F6] cursor-pointer"
            >
              Bỏ chọn ngày này
            </button>
          )}
        </div>

        {/* Dynamic Horizontal Option Tiles from moodHabit.legend */}
        {moodOptions.length > 0 ? (
          <div className="flex flex-wrap gap-2">
            {moodOptions.map((item) => {
              const displayLabel = formatMoodLabel(item.label);
              const isSelected = selectedIdSet.has(item.id);
              const lightBg = isLightHexColor(item.color);
              return (
                <div key={item.id} className="group/tile relative inline-flex flex-col items-center">
                  <button
                    type="button"
                    onClick={() => handleToggleOption(item)}
                    className={`flex items-center gap-2 px-3 py-2 rounded-[10px] border transition cursor-pointer ${
                      isSelected
                        ? 'border-[#6488B4] ring-2 ring-[#6488B4]/35 shadow-sm'
                        : 'border-[#E2E5EA] dark:border-[#333B47] hover:border-[#6488B4]/65'
                    }`}
                    style={{
                      backgroundColor: item.color,
                      color: lightBg ? '#1F2937' : '#FFFFFF',
                    }}
                    title={displayLabel}
                  >
                    <span
                      className={`w-5 h-5 rounded-full flex items-center justify-center border shrink-0 transition ${
                        isSelected
                          ? 'bg-white border-[#6488B4] text-[#6488B4] shadow-xs'
                          : 'bg-white/75 border-black/15 text-transparent'
                      }`}
                    >
                      <Check className="w-3 h-3 stroke-[3]" />
                    </span>
                    <span className="text-[13px] font-semibold whitespace-nowrap">{displayLabel}</span>
                    {typeof item.points === 'number' && item.points !== 0 && (
                      <span
                        className={`text-[11.5px] tabular-nums px-1.5 py-0.5 rounded bg-black/10 ${
                          lightBg ? 'text-[#1F2937]' : 'text-white'
                        }`}
                      >
                        {item.points > 0 ? `+${item.points}đ` : `${item.points}đ`}
                      </span>
                    )}
                  </button>
                  <span
                    aria-hidden="true"
                    style={{
                      width: '3px',
                      height: '3px',
                      borderRadius: '999px',
                      margin: '3px auto 0',
                      pointerEvents: 'none',
                      backgroundColor: item.color,
                      opacity: isSelected ? 1 : 0.45,
                    }}
                  />

                  {moodHabit && onUpdateHabit && (
                    <div
                      className={`ml-1 inline-flex items-center gap-0.5 transition ${
                        manageMode
                          ? 'opacity-100'
                          : 'opacity-0 group-hover/tile:opacity-100 focus-within:opacity-100'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => openEditForm(item)}
                        title={`Sửa "${displayLabel}"`}
                        className="p-1 rounded-md border border-[#E2E5EA] dark:border-[#333B47] bg-white dark:bg-[#21262E] text-[#526071] hover:text-[#6488B4] cursor-pointer"
                      >
                        <Pencil className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteOption(item)}
                        title={`Xóa "${displayLabel}"`}
                        className="p-1 rounded-md border border-[#E2E5EA] dark:border-[#333B47] bg-white dark:bg-[#21262E] text-[#526071] hover:text-rose-500 cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          <div className="rounded-xl border border-dashed border-[#E2E5EA] dark:border-[#333B47] bg-[#EEF2F6]/60 dark:bg-[#2A323D]/60 px-3.5 py-3 text-[12.5px] text-[#526071] dark:text-[#A0AEC0]">
            Chưa có mục con nào trong thói quen <strong>Mood</strong>. Hãy bấm nút{' '}
            <button
              type="button"
              onClick={openAddForm}
              className="underline font-semibold text-[#6488B4] cursor-pointer"
            >
              + Thêm mục
            </button>{' '}
            ngay phía trên để tự tạo các sắc thái &amp; màu sắc theo ý bạn.
          </div>
        )}

        {renderInlineOptionForm()}

        {/* 1-line mood note */}
        <div className="pt-1">
          <div className="flex items-center gap-2">
            {selectedOptions.length > 0 && (
              <div className="flex items-center gap-1 shrink-0">
                {selectedOptions.map((o) => (
                  <span
                    key={o.id}
                    className="w-3 h-3 rounded-full border border-black/15 shrink-0"
                    style={{ backgroundColor: o.color }}
                    title={formatMoodLabel(o.label)}
                  />
                ))}
              </div>
            )}
            <input
              type="text"
              className="inp !py-2 !px-3 !text-[13px] flex-1 !bg-[#EEF2F6]/65 dark:!bg-[#2A323D]"
              placeholder={
                selectedOptions.length > 0
                  ? `Ghi chú ngắn 1 dòng cho "${selectedOptions.map((o) => formatMoodLabel(o.label)).join(', ')}" (${dm(activeDate)})…`
                  : `Ghi chú ngắn 1 dòng cho cảm xúc ngày ${dm(activeDate)}…`
              }
              value={activeNote}
              onChange={(e) => onUpdateMoodNote(activeDate, e.target.value)}
            />
          </div>
        </div>
      </div>
    </div>
  );
};
