import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { BarChart3, Calendar, Check, ChevronDown, ChevronUp, Download, Gift, Image as ImageIcon, LayoutGrid, Pencil, Plus, Share2, Sparkles, Trash2, X } from 'lucide-react';
import type { HabitItem, HabitLegendItem, LegendEffect, StoreState } from '../types';
import {
  DEFAULT_DONE_COLOR,
  P2,
  T0,
  addDays,
  bestStreakH,
  countDoneInYear,
  countPointsInYear,
  daysInMonth,
  dm,
  dmFull,
  getHabitIcon,
  PASTEL_SWATCHES,
  getHabitLegend,
  getLogEffect,
  getLogLegendItem,
  getLogPoints,
  getRestLimit,
  inferHabitArea,
  mon,
  normalizeLogStatusId,
  streakH,
  strengthH,
  uid,
} from '../utils/date';
import { playTickSound } from '../utils/extras';
import { getArea, getVisionForYear } from '../utils/storage';
import { isMoodHabit, type MoodStore } from '../utils/mood';
import { MoodTrackerSection } from './MoodTrackerSection';
import { HabitMatrixCell } from './HabitMatrixCell';
import { AreaDot } from './UiShared';

interface HabitTrackerViewProps {
  store: StoreState;
  activeYear?: number;
  onChangeActiveYear?: (year: number) => void;
  rewardPoints?: number;
  soundEnabled?: boolean;
  moodStore?: MoodStore;
  onUpdateMoodNote?: (date: string, note: string) => void;
  onCreateMoodHabit?: (firstOption: HabitLegendItem) => void;
  ritualAvatar?: string;
  onChangeRitualAvatar?: (img: string) => void;
  onApplyLegendToAllHabits?: (sourceHabit: HabitItem) => void;
  collapsedToolsByHabit?: Record<string, boolean>;
  onToggleCollapseTools?: (habitId: string) => void;
  onOpenRewards?: () => void;
  onSetHabitLog: (habitId: string, date: string, statusId: string | null) => void;
  onAddHabit: (name: string, icon?: string, area?: string) => void;
  onUpdateHabit: (habitId: string, patch: Partial<HabitItem>) => void;
  onDeleteHabit: (habitId: string) => void;
  onToast: (msg: string) => void;
}

const MONTH_LETTERS = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'];
const MONTH_NAMES = [
  'Tháng 1',
  'Tháng 2',
  'Tháng 3',
  'Tháng 4',
  'Tháng 5',
  'Tháng 6',
  'Tháng 7',
  'Tháng 8',
  'Tháng 9',
  'Tháng 10',
  'Tháng 11',
  'Tháng 12',
];
const DN = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];

const VIVID_SWATCHES = [
  { hex: '#EF4444', name: 'Đỏ san hô' },
  { hex: '#F97316', name: 'Cam tươi' },
  { hex: '#F59E0B', name: 'Hổ phách' },
  { hex: '#EAB308', name: 'Vàng nghệ' },
  { hex: '#22C55E', name: 'Xanh lá tươi' },
  { hex: '#10B981', name: 'Xanh ngọc lục bảo' },
  { hex: '#14B8A6', name: 'Xanh mòng két' },
  { hex: '#06B6D4', name: 'Xanh lơ' },
  { hex: '#3B82F6', name: 'Xanh dương đậm' },
  { hex: '#6366F1', name: 'Chàm' },
  { hex: '#8B5CF6', name: 'Tím đậm' },
  { hex: '#EC4899', name: 'Hồng cánh sen' },
];

const COLOR_SWATCHES = [...PASTEL_SWATCHES, ...VIVID_SWATCHES];

const ICON_PRESETS = ['📖', '🧘', '🏃', '💧', '✍️', '🧠', '🌙', '💪', '🥗', '🎸', '💻', '✨'];

interface TooltipState {
  habitId: string;
  date: string;
  label: string;
  color: string | null;
  x: number;
  y: number;
}

const isValidHex = (v: string): boolean => /^#[0-9a-fA-F]{6}$/.test(v.trim());

const normalizeHexInput = (v: string): string => {
  const s = v.trim();
  if (/^[0-9a-fA-F]{6}$/.test(s)) return `#${s.toUpperCase()}`;
  if (/^#[0-9a-fA-F]{6}$/.test(s)) return s.toUpperCase();
  return s;
};

const isLightHex = (hex: string): boolean => {
  const c = normalizeHexInput(hex);
  if (!isValidHex(c)) return false;
  const r = parseInt(c.slice(1, 3), 16);
  const g = parseInt(c.slice(3, 5), 16);
  const b = parseInt(c.slice(5, 7), 16);
  return 0.299 * r + 0.587 * g + 0.114 * b > 165;
};

const effectToPoints = (eff: LegendEffect): number => {
  if (eff === 'add') return 1;
  if (eff === 'half') return 0.5;
  if (eff === 'neg_half') return -0.5;
  if (eff === 'neg_one') return -1;
  return 0;
};

const inferEffectFromItem = (item: HabitLegendItem): LegendEffect => {
  const rawEff = String(item.effect ?? '').trim().toLowerCase();
  if (rawEff === 'add' || rawEff === 'half' || rawEff === 'freeze' || rawEff === 'neg_half' || rawEff === 'neg_one') {
    return rawEff;
  }
  if (rawEff === 'none' || rawEff === 'note' || rawEff === 'other' || rawEff === 'ghi chú khác') {
    return 'freeze';
  }
  if (item.points === 1) return 'add';
  if (item.points === 0.5) return 'half';
  if (item.points === -0.5) return 'neg_half';
  if (item.points === -1) return 'neg_one';
  if (item.id === 'done') return 'add';
  if (item.id === 'min') return 'half';
  return 'freeze';
};

const isNegativeLegend = (item: HabitLegendItem): boolean =>
  item.effect === 'neg_half' || item.effect === 'neg_one' || (item.points ?? 0) < 0;

const effectTag = (item: HabitLegendItem): string => {
  if (item.effect === 'neg_one' || item.points === -1) return '-1đ';
  if (item.effect === 'neg_half' || item.points === -0.5) return '-0.5đ';
  if (item.effect === 'half' || item.points === 0.5) return '+0.5đ';
  if (item.effect === 'add' || item.points === 1) return '+1đ';
  if (item.effect === 'freeze' || item.effect === 'none') return '0đ';
  const p = typeof item.points === 'number' ? Math.round(item.points * 10) / 10 : 0;
  if (p > 0) return `+${p}đ`;
  if (p < 0) return `${p}đ`;
  return '0đ';
};

function generateHabitCardPng(habit: HabitItem, year: number, isDark: boolean): string {
  const legend = getHabitLegend(habit);
  const doneCount = countDoneInYear(habit, year);
  const pointsCount = countPointsInYear(habit, year);
  const curStreak = streakH(habit);
  const bestStreak = bestStreakH(habit, year);
  const icon = getHabitIcon(habit);

  const scale = 2;
  const width = 620;
  const height = 560;
  const canvas = document.createElement('canvas');
  canvas.width = width * scale;
  canvas.height = height * scale;
  const ctx = canvas.getContext('2d')!;
  ctx.scale(scale, scale);

  ctx.fillStyle = isDark ? '#151a28' : '#ffffff';
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = isDark ? '#222a3d' : '#dce2ee';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(12, 12, width - 24, height - 24, 20);
  ctx.stroke();

  ctx.font = '26px sans-serif';
  ctx.fillText(icon, 36, 56);

  ctx.fillStyle = isDark ? '#f4f6fb' : '#151a28';
  ctx.font = 'bold 20px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(habit.n, 74, 52);

  ctx.fillStyle = isDark ? '#93a0ba' : '#687691';
  ctx.font = '13px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(
    `${pointsCount} điểm (${doneCount} ngày) năm ${year} · Chuỗi: ${curStreak} · Kỷ lục: ${bestStreak}`,
    74,
    74
  );

  const startX = 48;
  const startY = 114;
  const colW = 24;
  const rowH = 12.5;
  const dotSize = 9.5;

  ctx.font = '600 11px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.textAlign = 'center';
  MONTH_LETTERS.forEach((m, mi) => {
    ctx.fillStyle = isDark ? '#93a0ba' : '#687691';
    ctx.fillText(m, startX + mi * colW + dotSize / 2, startY - 12);
  });

  for (let m = 0; m < 12; m++) {
    const dim = daysInMonth(year, m);
    for (let day = 1; day <= dim; day++) {
      const ds = `${year}-${P2(m + 1)}-${P2(day)}`;
      const matched = getLogLegendItem(habit, habit.log[ds]);
      ctx.fillStyle = matched ? matched.color : isDark ? '#222a3d' : '#eaeef6';
      ctx.beginPath();
      ctx.roundRect(startX + m * colW, startY + (day - 1) * rowH, dotSize, dotSize, 2.5);
      ctx.fill();
    }
  }

  const legX = 365;
  let legY = 122;
  ctx.textAlign = 'left';
  ctx.fillStyle = isDark ? '#93a0ba' : '#687691';
  ctx.font = '600 11px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('CHÚ GIẢI', legX, legY);
  legY += 18;

  legend.forEach((item) => {
    ctx.fillStyle = item.color;
    ctx.beginPath();
    ctx.roundRect(legX, legY - 10, 12, 12, 3);
    ctx.fill();

    ctx.fillStyle = isDark ? '#dce2ee' : '#394258';
    ctx.font = '13px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText(`${item.label} (${effectTag(item)})`, legX + 20, lySafe(legY));
    legY += 26;
  });

  ctx.fillStyle = isDark ? '#687691' : '#93a0ba';
  ctx.font = '11px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(`Personal Life OS 2027 · ${year}`, 36, height - 28);

  return canvas.toDataURL('image/png');
}

function lySafe(y: number) {
  return y;
}

export const HabitTrackerView: React.FC<HabitTrackerViewProps> = ({
  store,
  activeYear,
  onChangeActiveYear,
  rewardPoints = 0,
  soundEnabled = true,
  moodStore,
  onUpdateMoodNote,
  onCreateMoodHabit,
  ritualAvatar = '',
  onChangeRitualAvatar,
  onApplyLegendToAllHabits,
  onOpenRewards,
  onSetHabitLog,
  onAddHabit,
  onUpdateHabit,
  onDeleteHabit,
  onToast,
}) => {
  const currentYear = new Date().getFullYear();
  const [internalYear, setInternalYear] = useState<number>(() => activeYear ?? 2027);

  // Sync year with external activeYear (default 2027) while allowing user to navigate to 2026 or others
  const year = activeYear ?? internalYear;
  const setYear = (updater: number | ((prev: number) => number)) => {
    const next = typeof updater === 'function' ? updater(year) : updater;
    if (onChangeActiveYear) {
      onChangeActiveYear(next);
    } else {
      setInternalYear(next);
    }
  };
  const [areaFilter, setAreaFilter] = useState<string>('all');
  const [focusedHabitId, setFocusedHabitId] = useState<string>(() => {
    const firstScored = store.habits.find((h) => !isMoodHabit(h));
    return store.habits.filter((h) => !isMoodHabit(h)).length >= 2 && firstScored
      ? firstScored.id
      : 'all';
  });
  const [newHabitName, setNewHabitName] = useState('');
  const [newHabitArea, setNewHabitArea] = useState<string>(() => store.areas[0]?.id || 'work');
  const [avatarPickerOpen, setAvatarPickerOpen] = useState<boolean>(false);
  const avatarPickerRef = useRef<HTMLDivElement | null>(null);
  const [weeklyCellPop, setWeeklyCellPop] = useState<{
    habitId: string;
    date: string;
    top: number;
    left: number;
    placeAbove: boolean;
  } | null>(null);
  const weeklyCellPopRef = useRef<HTMLDivElement | null>(null);

  const [activeBrushByHabit, setActiveBrushByHabit] = useState<Record<string, string>>({});
  const [viewModeByHabit, setViewModeByHabit] = useState<Record<string, 'year' | 'month'>>({});
  const [monthFocusByHabit, setMonthFocusByHabit] = useState<Record<string, number>>({});
  const [statsOpenByHabit, setStatsOpenByHabit] = useState<Record<string, boolean>>({});
  const [addingLegendFor, setAddingLegendFor] = useState<string | null>(null);
  const [editingLegend, setEditingLegend] = useState<{ habitId: string; legendId: string } | null>(null);
  const [newLegendLabel, setNewLegendLabel] = useState('');
  const [newLegendColor, setNewLegendColor] = useState('#F59E0B');
  const [newLegendHex, setNewLegendHex] = useState('#F59E0B');
  const [newLegendEffect, setNewLegendEffect] = useState<LegendEffect>('half');

  // Edit habit modal
  const [editingHabit, setEditingHabit] = useState<HabitItem | null>(null);
  const [editName, setEditName] = useState('');
  const [editIcon, setEditIcon] = useState('');
  const [editColor, setEditColor] = useState(DEFAULT_DONE_COLOR);
  const [editArea, setEditArea] = useState('');
  const [editRestLimit, setEditRestLimit] = useState<number>(2);

  // Export/share modal
  const [sharePreview, setSharePreview] = useState<{ habit: HabitItem; dataUrl: string } | null>(
    null
  );

  // Floating tooltip
  const [tooltip, setTooltip] = useState<TooltipState | null>(null);
  const [bouncedCells, setBouncedCells] = useState<Record<string, boolean>>({});
  const [hoveredCardHabitId, setHoveredCardHabitId] = useState<string | null>(null);
  const [focusedCardHabitId, setFocusedCardHabitId] = useState<string | null>(null);
  const [expandedInAll, setExpandedInAll] = useState<Record<string, boolean>>({});
  const dragRef = useRef<{
    habitId: string;
    monthIdx: number;
    mode: 'paint' | 'clear';
    brush: string;
    painted: Set<string>;
  } | null>(null);

  useEffect(() => {
    const endDrag = () => {
      dragRef.current = null;
    };
    const handleDocDown = (e: MouseEvent) => {
      const t = e.target as HTMLElement | null;
      if (avatarPickerRef.current && t && !avatarPickerRef.current.contains(t)) {
        setAvatarPickerOpen(false);
      }
      if (
        weeklyCellPopRef.current &&
        t &&
        !weeklyCellPopRef.current.contains(t) &&
        !t.closest('[data-hab-dot]')
      ) {
        setWeeklyCellPop(null);
      }
    };
    window.addEventListener('mouseup', endDrag);
    document.addEventListener('mousedown', handleDocDown);
    return () => {
      window.removeEventListener('mouseup', endDrag);
      document.removeEventListener('mousedown', handleDocDown);
    };
  }, []);

  const openWeeklyCellPopAt = (el: HTMLElement, habitId: string, date: string) => {
    const r = el.getBoundingClientRect();
    const popW = 268;
    let left = r.left + r.width / 2 - popW / 2;
    left = Math.max(8, Math.min(window.innerWidth - popW - 8, left));
    const spaceBelow = window.innerHeight - r.bottom;
    const placeAbove = spaceBelow < 220 && r.top > 200;
    const top = placeAbove ? r.top - 6 : r.bottom + 6;
    setWeeklyCellPop({ habitId, date, top, left, placeAbove });
  };

  const triggerCellBounce = (cellKey: string) => {
    setBouncedCells((prev) => ({ ...prev, [cellKey]: true }));
    window.setTimeout(() => {
      setBouncedCells((prev) => {
        if (!prev[cellKey]) return prev;
        const next = { ...prev };
        delete next[cellKey];
        return next;
      });
    }, 240);
  };

  const today = T0();
  const currentWeekDaysList = useMemo(() => {
    const start = mon(today);
    return Array.from({ length: 7 }, (_, i) => addDays(start, i));
  }, [today]);
  const currentWeekDays = useMemo(() => new Set(currentWeekDaysList), [currentWeekDaysList]);

  const yearsList = useMemo(() => {
    const base = new Set([2025, 2026, 2027, 2028, 2029, 2030, currentYear, year]);
    return Array.from(base).sort((a, b) => a - b);
  }, [currentYear, year]);

  // Separate scored habits from legacy Mood / Tâm trạng habits (Mood has its own dedicated section)
  const scoredHabits = useMemo(() => store.habits.filter((h) => !isMoodHabit(h)), [store.habits]);

  const areaFilteredHabits = useMemo(() => {
    if (areaFilter === 'all') return scoredHabits;
    return scoredHabits.filter((h) => inferHabitArea(h, store.areas) === areaFilter);
  }, [scoredHabits, store.areas, areaFilter]);

  const visibleHabits = useMemo(() => {
    if (focusedHabitId === 'all') return areaFilteredHabits;
    const found = areaFilteredHabits.filter((h) => h.id === focusedHabitId);
    return found.length ? found : areaFilteredHabits;
  }, [areaFilteredHabits, focusedHabitId]);

  const isShowAllMulti =
    (focusedHabitId === 'all' || !areaFilteredHabits.some((h) => h.id === focusedHabitId)) &&
    visibleHabits.length > 1;

  useEffect(() => {
    const handleNumberBrushShortcut = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      if (!/^[1-5]$/.test(e.key)) return;
      const target = e.target as HTMLElement | null;
      const tag = (target?.tagName || document.activeElement?.tagName || '').toUpperCase();
      if (
        tag === 'INPUT' ||
        tag === 'TEXTAREA' ||
        tag === 'SELECT' ||
        target?.isContentEditable
      ) {
        return;
      }
      const targetHabitId =
        hoveredCardHabitId ||
        focusedCardHabitId ||
        (focusedHabitId !== 'all' ? focusedHabitId : visibleHabits[0]?.id);
      if (!targetHabitId) return;
      const targetHabit = visibleHabits.find((h) => h.id === targetHabitId);
      if (!targetHabit) return;
      const leg = getHabitLegend(targetHabit);
      const picked = leg[Number(e.key) - 1];
      if (!picked) return;
      e.preventDefault();
      setActiveBrushByHabit((prev) => ({ ...prev, [targetHabit.id]: picked.id }));
    };
    document.addEventListener('keydown', handleNumberBrushShortcut);
    return () => document.removeEventListener('keydown', handleNumberBrushShortcut);
  }, [hoveredCardHabitId, focusedCardHabitId, focusedHabitId, visibleHabits]);

  const areaCounts = useMemo(() => {
    const map: Record<string, number> = {};
    store.areas.forEach((a) => {
      map[a.id] = 0;
    });
    scoredHabits.forEach((h) => {
      const aId = inferHabitArea(h, store.areas);
      map[aId] = (map[aId] || 0) + 1;
    });
    return map;
  }, [scoredHabits, store.areas]);

  const totalYearHabitPoints = useMemo(
    () => Math.round(scoredHabits.reduce((sum, h) => sum + countPointsInYear(h, year), 0) * 10) / 10,
    [scoredHabits, year]
  );

  const sleepCorrelationInsight = useMemo(() => {
    const bedHabit = scoredHabits.find((h) => /go\s*to\s*bed|đi\s*ngủ|ngủ\s*sớm/i.test(h.n));
    if (!bedHabit) return null;

    const earlyScores: number[] = [];
    const otherScores: number[] = [];

    for (let m = 0; m < 12; m++) {
      const dim = daysInMonth(year, m);
      for (let day = 1; day <= dim; day++) {
        const d = `${year}-${P2(m + 1)}-${P2(day)}`;
        const bedRaw = bedHabit.log?.[d];
        if (bedRaw === undefined || bedRaw === null || bedRaw === '') continue;

        const nextD = addDays(d, 1);
        const hasAnyNextLog = scoredHabits.some((h) => {
          const v = h.log?.[nextD];
          return v !== undefined && v !== null && v !== '';
        });
        if (!hasAnyNextLog) continue;

        const nextTotal = scoredHabits.reduce((sum, h) => sum + getLogPoints(h, h.log?.[nextD]), 0);
        const bedPoints = getLogPoints(bedHabit, bedRaw);
        if (bedPoints >= 0.5) {
          earlyScores.push(nextTotal);
        } else {
          otherScores.push(nextTotal);
        }
      }
    }

    if (earlyScores.length < 5 || otherScores.length < 5) return null;
    const avgEarly = earlyScores.reduce((a, b) => a + b, 0) / earlyScores.length;
    const avgOther = otherScores.reduce((a, b) => a + b, 0) / otherScores.length;
    const diff = Math.round((avgEarly - avgOther) * 10) / 10;
    if (diff >= 0) {
      return `Những hôm ngủ sớm (≥ +0.5đ), điểm ngày hôm sau cao hơn +${diff.toFixed(1)}đ.`;
    }
    return `Những hôm ngủ sớm (≥ +0.5đ), điểm ngày hôm sau thấp hơn ${diff.toFixed(1)}đ.`;
  }, [scoredHabits, year]);

  // Smooth monochrome sparkline of daily total scores for the active month (excludes hidden Mood, keeps Eat healthy)
  const monthlySparkline = useMemo(() => {
    const collectMonthSeries = (mIdx: number): number[] => {
      const dim = daysInMonth(year, mIdx);
      const vals: number[] = [];
      for (let day = 1; day <= dim; day++) {
        const d = `${year}-${P2(mIdx + 1)}-${P2(day)}`;
        let hasAny = false;
        let sum = 0;
        for (const h of scoredHabits) {
          const raw = h.log?.[d];
          if (raw !== undefined && raw !== null && raw !== '') {
            hasAny = true;
            sum += getLogPoints(h, raw);
          }
        }
        if (hasAny) vals.push(Math.round(sum * 10) / 10);
      }
      return vals;
    };

    let chosenMonthIdx = -1;
    let series: number[] = [];

    if (focusedHabitId !== 'all' && monthFocusByHabit[focusedHabitId] !== undefined) {
      chosenMonthIdx = monthFocusByHabit[focusedHabitId];
      series = collectMonthSeries(chosenMonthIdx);
    } else {
      const now = new Date();
      if (year === now.getFullYear()) {
        const curSeries = collectMonthSeries(now.getMonth());
        if (curSeries.length >= 3) {
          chosenMonthIdx = now.getMonth();
          series = curSeries;
        }
      }
      if (series.length < 3) {
        for (let m = 11; m >= 0; m--) {
          const s = collectMonthSeries(m);
          if (s.length >= 3) {
            chosenMonthIdx = m;
            series = s;
            break;
          }
        }
      }
    }

    if (series.length < 3) return null;

    const W = 180;
    const H = 36;
    const padX = 2;
    const padY = 4;
    const minVal = Math.min(...series);
    const maxVal = Math.max(...series);
    const span = maxVal - minVal || 1;
    const coords = series.map((v, i) => ({
      x: padX + (i / (series.length - 1)) * (W - padX * 2),
      y: padY + (1 - (v - minVal) / span) * (H - padY * 2),
    }));

    let d = `M ${coords[0].x.toFixed(1)} ${coords[0].y.toFixed(1)}`;
    for (let i = 1; i < coords.length; i++) {
      const prev = coords[i - 1];
      const curr = coords[i];
      const midX = ((prev.x + curr.x) / 2).toFixed(1);
      const midY = ((prev.y + curr.y) / 2).toFixed(1);
      d += ` Q ${prev.x.toFixed(1)} ${prev.y.toFixed(1)} ${midX} ${midY}`;
    }
    const last = coords[coords.length - 1];
    d += ` T ${last.x.toFixed(1)} ${last.y.toFixed(1)}`;
    const areaPath = `${d} L ${last.x.toFixed(1)} ${H} L ${coords[0].x.toFixed(1)} ${H} Z`;

    return {
      path: d,
      areaPath,
      lastX: Number(last.x.toFixed(1)),
      lastY: Number(last.y.toFixed(1)),
      monthLabel: MONTH_NAMES[chosenMonthIdx] || '',
      dayCount: series.length,
    };
  }, [scoredHabits, year, focusedHabitId, monthFocusByHabit]);

  const weeklyBarData = useMemo(() => {
    const totalCount = Math.max(1, scoredHabits.length);
    return currentWeekDaysList.map((d, idx) => {
      const completed = scoredHabits.reduce((acc, h) => {
        const eff = getLogEffect(h, h.log[d]);
        return eff === 'add' || eff === 'half' ? acc + 1 : acc;
      }, 0);
      return {
        date: d,
        label: DN[idx],
        count: completed,
        pct: Math.round((completed / totalCount) * 100),
      };
    });
  }, [scoredHabits, currentWeekDaysList]);

  const visionImages = useMemo(
    () => getVisionForYear(store, year).filter((v) => v.img && v.img.trim()),
    [store, year]
  );
  const activeAvatarImg = ritualAvatar || visionImages[0]?.img || '';

  const handleCellClick = (habit: HabitItem, date: string) => {
    const brush = activeBrushByHabit[habit.id] || 'done';
    const curStatus = normalizeLogStatusId(habit.log[date]);
    if (curStatus === brush) {
      onSetHabitLog(habit.id, date, null);
    } else {
      onSetHabitLog(habit.id, date, brush);
      triggerCellBounce(`${habit.id}|${date}`);
      playTickSound(soundEnabled, 'tick');
    }
  };

  const applyDragCell = (habit: HabitItem, ds: string, mode: 'paint' | 'clear', brush: string) => {
    if (mode === 'clear') {
      onSetHabitLog(habit.id, ds, null);
    } else {
      onSetHabitLog(habit.id, ds, brush);
      triggerCellBounce(`${habit.id}|${ds}`);
      playTickSound(soundEnabled, 'tick');
    }
  };

  const handleCellMouseDown = (e: React.MouseEvent, habit: HabitItem, monthIdx: number, ds: string) => {
    if (e.button !== 0) return;
    e.preventDefault();
    const brush = activeBrushByHabit[habit.id] || 'done';
    const curStatus = normalizeLogStatusId(habit.log[ds]);
    const mode: 'paint' | 'clear' = curStatus === brush ? 'clear' : 'paint';
    dragRef.current = {
      habitId: habit.id,
      monthIdx,
      mode,
      brush,
      painted: new Set([ds]),
    };
    applyDragCell(habit, ds, mode, brush);
  };

  const handleCellMouseEnterDrag = (habit: HabitItem, monthIdx: number, ds: string) => {
    const d = dragRef.current;
    if (!d || d.habitId !== habit.id || d.monthIdx !== monthIdx) return;
    if (d.painted.has(ds)) return;
    d.painted.add(ds);
    applyDragCell(habit, ds, d.mode, d.brush);
  };

  const openAddLegend = (habitId: string) => {
    setEditingLegend(null);
    setAddingLegendFor(habitId);
    setNewLegendLabel('');
    setNewLegendEffect('half');
    setNewLegendColor('#F59E0B');
    setNewLegendHex('#F59E0B');
  };

  const openEditLegend = (habitId: string, item: HabitLegendItem) => {
    setAddingLegendFor(null);
    setEditingLegend({ habitId, legendId: item.id });
    setNewLegendLabel(item.label);
    setNewLegendEffect(inferEffectFromItem(item));
    const col = item.color ? item.color.toUpperCase() : '#14B8A6';
    setNewLegendColor(isValidHex(col) ? col : '#14B8A6');
    setNewLegendHex(col);
  };

  const closeLegendForm = () => {
    setAddingLegendFor(null);
    setEditingLegend(null);
  };

  const handleSelectLegendColor = (hex: string) => {
    const up = hex.toUpperCase();
    setNewLegendColor(up);
    setNewLegendHex(up);
  };

  const handleLegendHexChange = (val: string) => {
    setNewLegendHex(val);
    const norm = normalizeHexInput(val);
    if (isValidHex(norm)) {
      setNewLegendColor(norm);
    }
  };

  const handleSaveLegend = (habit: HabitItem) => {
    const label = newLegendLabel.trim();
    if (!label) return;
    const normHex = normalizeHexInput(newLegendHex);
    const finalColor = isValidHex(normHex) ? normHex : newLegendColor;
    const normalizedEffect: LegendEffect = newLegendEffect === 'none' ? 'freeze' : newLegendEffect;
    const points = effectToPoints(normalizedEffect);
    const existing = habit.legend || [];

    if (editingLegend && editingLegend.habitId === habit.id) {
      const targetId = editingLegend.legendId;
      const isBuiltin = targetId === 'done' || targetId === 'min' || targetId === 'rest';
      const updatedItem: HabitLegendItem = {
        id: targetId,
        label,
        color: finalColor,
        points,
        effect: normalizedEffect,
        ...(normalizedEffect === 'freeze' ? { keepStreak: true } : {}),
        ...(isBuiltin ? { builtin: true } : {}),
      };
      const hasExisting = existing.some((l) => l.id === targetId);
      const nextLegend = hasExisting
        ? existing.map((l) => (l.id === targetId ? updatedItem : l))
        : [...existing, updatedItem];
      const patch: Partial<HabitItem> = { legend: nextLegend };
      if (targetId === 'done') {
        patch.color = finalColor;
      }
      onUpdateHabit(habit.id, patch);
      closeLegendForm();
      onToast(`Đã cập nhật nhãn "${label}"`);
      return;
    }

    const nextItem: HabitLegendItem = {
      id: `lbl_${uid()}`,
      label,
      color: finalColor,
      points,
      effect: normalizedEffect,
      ...(normalizedEffect === 'freeze' ? { keepStreak: true } : {}),
    };
    onUpdateHabit(habit.id, { legend: [...existing, nextItem] });
    setActiveBrushByHabit((prev) => ({ ...prev, [habit.id]: nextItem.id }));
    setNewLegendLabel('');
    closeLegendForm();
    onToast(`Đã thêm nhãn "${label}"`);
  };

  const handleRemoveLegend = (habit: HabitItem, item: HabitLegendItem) => {
    const usedCount = Object.values(habit.log || {}).filter(
      (v) => normalizeLogStatusId(v) === item.id
    ).length;
    if (usedCount > 0) {
      const ok = window.confirm(
        `Xóa nhãn "${item.label}"? ${usedCount} ô ngày đang dùng nhãn này sẽ trở về trống.`
      );
      if (!ok) return;
    }
    const nextLegend = (habit.legend || []).filter((l) => l.id !== item.id);
    const nextLog = { ...habit.log };
    Object.keys(nextLog).forEach((d) => {
      if (normalizeLogStatusId(nextLog[d]) === item.id) delete nextLog[d];
    });
    const isBuiltin = item.id === 'done' || item.id === 'min' || item.id === 'rest';
    const patch: Partial<HabitItem> = { legend: nextLegend, log: nextLog };
    if (isBuiltin) {
      const hidden = new Set(habit.hiddenBuiltins || []);
      hidden.add(item.id);
      patch.hiddenBuiltins = Array.from(hidden);
    }
    onUpdateHabit(habit.id, patch);
    if (editingLegend?.habitId === habit.id && editingLegend.legendId === item.id) {
      closeLegendForm();
    }
    if (activeBrushByHabit[habit.id] === item.id) {
      const remaining = getHabitLegend({ ...habit, ...patch });
      setActiveBrushByHabit((prev) => ({ ...prev, [habit.id]: remaining[0]?.id || 'done' }));
    }
    onToast(`Đã xóa nhãn "${item.label}"`);
  };

  const handleResetDefaultLegend = (habit: HabitItem) => {
    const hasCustom =
      (habit.legend && habit.legend.length > 0) ||
      (habit.hiddenBuiltins && habit.hiddenBuiltins.length > 0);
    if (hasCustom) {
      const ok = window.confirm(
        'Khôi phục 3 nhãn chú giải mặc định ban đầu (Hoàn thành đủ, Mức tối thiểu, Ngày nghỉ)?'
      );
      if (!ok) return;
    }
    onUpdateHabit(habit.id, { legend: undefined, hiddenBuiltins: undefined });
    closeLegendForm();
    setActiveBrushByHabit((prev) => ({ ...prev, [habit.id]: 'done' }));
    onToast('Đã khôi phục chú giải mặc định');
  };

  const openEditModal = (h: HabitItem) => {
    setEditingHabit(h);
    setEditName(h.n);
    setEditIcon(getHabitIcon(h));
    setEditColor(h.color || DEFAULT_DONE_COLOR);
    setEditArea(inferHabitArea(h, store.areas));
    setEditRestLimit(getRestLimit(h));
  };

  const saveEditModal = () => {
    if (!editingHabit) return;
    const trimmed = editName.trim();
    if (!trimmed) return;
    const nextLegend = (editingHabit.legend || []).map((l) =>
      l.id === 'done' ? { ...l, color: editColor } : l
    );
    onUpdateHabit(editingHabit.id, {
      n: trimmed,
      icon: editIcon.trim() || '✨',
      color: editColor,
      area: editArea,
      restLimitPerWeek: Math.max(0, Math.min(7, editRestLimit)),
      ...(editingHabit.legend ? { legend: nextLegend } : {}),
    });
    setEditingHabit(null);
    onToast('Đã cập nhật thói quen');
  };

  const handleShareCard = (h: HabitItem) => {
    const isDark = document.documentElement.classList.contains('dark');
    const dataUrl = generateHabitCardPng(h, year, isDark);
    setSharePreview({ habit: h, dataUrl });
  };

  const downloadSharePng = (dataUrl: string, habitName: string) => {
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `habit-${habitName.toLowerCase().replace(/\s+/g, '-')}-${year}.png`;
    a.click();
    onToast('Đã tải ảnh thẻ tiến độ');
  };

  const copySummaryText = async (h: HabitItem) => {
    const done = countDoneInYear(h, year);
    const pts = countPointsInYear(h, year);
    const cur = streakH(h);
    const best = bestStreakH(h, year);
    const text = `${getHabitIcon(h)} ${h.n} (${year}): ${pts} điểm (${done} ngày) · Chuỗi hiện tại: ${cur} ngày · Kỷ lục: ${best} ngày`;
    try {
      await navigator.clipboard.writeText(text);
      onToast('Đã sao chép tóm tắt vào clipboard');
    } catch {
      onToast(text);
    }
  };

  return (
    <div className="space-y-4">
      {/* Page Header */}
      <div className="space-y-1">
        <div className="editorial-masthead-row">
          <div className="relative">
            <div
              aria-hidden="true"
              className="watercolor-wash"
              style={{ background: '#E2DDF0' }}
            />
            <h1 className="relative z-[1] page-title editorial-masthead text-[#1E2530] dark:text-[#F3F4F6]">
              Habit Tracker
            </h1>
          </div>
          <div className="flex flex-wrap items-center gap-3 max-w-full min-w-0">
            <span className="text-[12.5px] leading-[1.5] text-[#566170] dark:text-[#A0AEC0] whitespace-normal break-words">
              Đồng bộ 2 chiều với bảng THÓI QUEN ở trang Daily · Cảm xúc tách riêng
            </span>
            <svg
              aria-hidden="true"
              width="72"
              height="44"
              viewBox="0 0 72 44"
              fill="none"
              stroke="#7D6F5D"
              strokeWidth="1.35"
              strokeLinecap="round"
              strokeLinejoin="round"
              style={{ opacity: 0.34, pointerEvents: 'none', flexShrink: 0 }}
              className="hidden sm:block"
            >
              <path d="M12 12 C20 10, 30 10, 36 14 V37 C30 33, 20 33, 12 35 Z" />
              <path d="M60 12 C52 10, 42 10, 36 14 V37 C42 33, 52 33, 60 35 Z" />
              <path d="M17 18 C22 17, 27 17, 31 19 M17 24 C22 23, 27 23, 31 25 M41 19 C45 17, 50 17, 55 18 M41 25 C45 23, 50 23, 55 24" />
              <path d="M36 14 L39 14 V41 L37.5 39 L36 41 Z" />
            </svg>
          </div>
        </div>
        {(sleepCorrelationInsight || monthlySparkline) && (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0 flex-1">
              {sleepCorrelationInsight && (
                <p className="habit-insight-callout text-[13.5px] leading-snug inline-block">
                  {(() => {
                    const match = sleepCorrelationInsight.match(/([+-]?\d+\.\d+đ)/);
                    if (!match || match.index === undefined) return sleepCorrelationInsight;
                    const before = sleepCorrelationInsight.slice(0, match.index);
                    const token = match[0];
                    const after = sleepCorrelationInsight.slice(match.index + token.length);
                    return (
                      <>
                        {before}
                        <span style={{ borderBottom: '1px dotted #C29B61' }}>{token}</span>
                        {after}
                      </>
                    );
                  })()}
                  <span
                    aria-hidden="true"
                    style={{
                      display: 'inline-block',
                      width: '3px',
                      height: '3px',
                      borderRadius: '999px',
                      background: '#C29B61',
                      marginLeft: '6px',
                      verticalAlign: 'middle',
                    }}
                  />
                </p>
              )}
            </div>
            {sleepCorrelationInsight && monthlySparkline && (
              <span
                aria-hidden="true"
                style={{
                  color: '#C4B9A8',
                  margin: '0 8px',
                  pointerEvents: 'none',
                  userSelect: 'none',
                }}
              >
                ·
              </span>
            )}
            {monthlySparkline && (
              <svg
                width="180"
                height="36"
                viewBox="0 0 180 36"
                fill="none"
                aria-label={`Nhịp độ ${monthlySparkline.monthLabel} (${monthlySparkline.dayCount} ngày)`}
                className="shrink-0 block"
              >
                <path
                  d={monthlySparkline.areaPath}
                  fill="rgba(100, 136, 180, 0.14)"
                />
                <path
                  d={monthlySparkline.path}
                  stroke="#6488B4"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  fill="none"
                />
                <circle
                  cx={monthlySparkline.lastX}
                  cy={monthlySparkline.lastY}
                  r="2.5"
                  fill="#6488B4"
                />
              </svg>
            )}
          </div>
        )}
      </div>

      {/* Compact single-row controls (Daily Rituals arch & mini bar chart removed so matrix & legend sit above the fold) */}
      <div className="flex flex-wrap items-center gap-2.5 bg-white dark:bg-[#21262E] border border-[#E2E5EA] dark:border-[#333B47] rounded-2xl px-3.5 py-2.5 shadow-[var(--shadow-soft)]">
        <div className="inline-flex items-center gap-1 bg-[#EEF2F6] dark:bg-[#2A323D] border border-[#E2E5EA] dark:border-[#333B47] rounded-xl p-0.5 shrink-0">
          <button
            type="button"
            onClick={() => setYear((y) => y - 1)}
            className="px-2.5 py-1 rounded-lg text-[12px] text-[#526071] hover:bg-white dark:hover:bg-[#21262E] cursor-pointer"
            title="Năm trước"
          >
            ◀
          </button>
          <select
            value={year}
            onChange={(e) => setYear(+e.target.value)}
            className="bg-transparent text-[12px] font-semibold px-1.5 outline-none tabular-nums cursor-pointer text-[#1F2937] dark:text-[#F3F4F6]"
          >
            {yearsList.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => setYear((y) => y + 1)}
            className="px-2.5 py-1 rounded-lg text-[12px] text-[#526071] hover:bg-white dark:hover:bg-[#21262E] cursor-pointer"
            title="Năm sau"
          >
            ▶
          </button>
        </div>

        <span className="text-[12px] text-[#526071] dark:text-[#A0AEC0] tabular-nums whitespace-nowrap shrink-0">
          Điểm {year}: <strong className="text-[#1F2937] dark:text-[#F3F4F6]">{totalYearHabitPoints}đ</strong> · {scoredHabits.length} thói quen
        </span>

        {onOpenRewards && (
          <button
            type="button"
            onClick={onOpenRewards}
            className="btn flex items-center gap-1.5 text-amber-700 dark:text-amber-300 border-amber-300/80 dark:border-amber-500/40 whitespace-nowrap !py-1.5 !px-3 !text-[12px] shrink-0"
            title="Phần thưởng tự chọn"
          >
            <Gift className="w-4 h-4" />
            <span className="tabular-nums font-semibold">{rewardPoints}đ</span>
          </button>
        )}

        <div className="flex items-center gap-1.5 flex-1 min-w-[240px] sm:ml-auto">
          <select
            value={newHabitArea}
            onChange={(e) => setNewHabitArea(e.target.value)}
            className="inp !w-auto !py-1.5 !px-2.5 !text-[12px] shrink-0"
            title="Lĩnh vực của thói quen mới"
          >
            {store.areas.map((a) => (
              <option key={a.id} value={a.id}>
                {a.ic}
              </option>
            ))}
          </select>
          <input
            className="inp flex-1 min-w-[150px] !py-1.5 !px-3 !text-[12px]"
            placeholder="+ Thêm thói quen mới…"
            value={newHabitName}
            onChange={(e) => setNewHabitName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                const v = newHabitName.trim();
                if (v) {
                  onAddHabit(v, undefined, newHabitArea);
                  setNewHabitName('');
                }
              }
            }}
          />
          <button
            type="button"
            className="btn-p whitespace-nowrap !py-1.5 !px-3.5 !text-[12px] shrink-0"
            onClick={() => {
              const v = newHabitName.trim();
              if (v) {
                onAddHabit(v, undefined, newHabitArea);
                setNewHabitName('');
              }
            }}
          >
            + Thêm
          </button>
        </div>
      </div>

      {/* Separated Mood Section ("Hôm nay của bạn mang màu gì?") */}
      <MoodTrackerSection
        variant="full"
        year={year}
        moodStore={moodStore || { byDate: {} }}
        habits={store.habits}
        onSetHabitLog={onSetHabitLog}
        onUpdateHabit={onUpdateHabit}
        onCreateMoodHabit={onCreateMoodHabit}
        onUpdateMoodNote={onUpdateMoodNote || (() => {})}
        onToast={onToast}
      />

      {/* Weekly Rectangular Habit Matrix (synced 2-way with Daily THÓI QUEN table) */}
      {scoredHabits.length > 0 && (
        <div
          style={{
            borderRadius: '8px',
            boxShadow: '0 2px 12px rgba(120, 108, 92, 0.04)',
          }}
          className="bg-white dark:bg-[#21262E] border border-[#E2E5EA] dark:border-[#333B47] p-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#E2E5EA] dark:border-[#333B47]">
            <div className="flex items-center gap-2.5">
              <span className="text-[15px] font-semibold text-[#1F2937] dark:text-[#F3F4F6]">
                Bảng tuần hiện tại (T2–CN)
              </span>
              <span className="text-[12px] text-[#526071] dark:text-[#A0AEC0] tabular-nums">
                ({dm(currentWeekDaysList[0])} – {dm(currentWeekDaysList[6])})
              </span>
            </div>
            <span className="text-[12px] text-[#526071] dark:text-[#A0AEC0]">
              Bấm vào ô chữ nhật để chọn Hoàn thành (+1đ), Làm một nửa (+0.5đ) hoặc Nghỉ giữ streak
            </span>
          </div>

          <div className="overflow-x-auto mt-1">
            <div className="min-w-[740px]">
              <div className="grid grid-cols-[minmax(240px,1.7fr)_78px_repeat(7,minmax(56px,1fr))] gap-2 items-center py-2.5 border-b border-[#E2E5EA] dark:border-[#333B47]">
                <span className="habit-sticky-col text-[12px] font-semibold uppercase tracking-wider text-[#566170] dark:text-[#A0AEC0] pl-2 py-0.5">
                  Thói quen
                </span>
                <span className="text-[12px] font-semibold text-[#566170] dark:text-[#A0AEC0] text-right pr-1">
                  Sức bền
                </span>
                {currentWeekDaysList.map((d, idx) => (
                  <div
                    key={d}
                    className={`flex items-center justify-center gap-1.5 text-[12px] tabular-nums py-1 rounded-md ${
                      d === today
                        ? 'bg-[#E6EEF7] text-[#3E5A7E] dark:bg-[#7CA0CC]/20 dark:text-[#9EC0E2] font-semibold'
                        : 'text-[#566170] dark:text-[#A0AEC0] font-medium'
                    }`}
                  >
                    <span>{DN[idx]}</span>
                    <span
                      style={
                        d === today
                          ? {
                              position: 'relative',
                              display: 'inline-flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                            }
                          : undefined
                      }
                      className={`text-[11.5px] ${d === today ? '' : 'opacity-85'}`}
                    >
                      {d.slice(8)}
                      {d === today && (
                        <svg
                          aria-hidden="true"
                          viewBox="0 0 40 22"
                          preserveAspectRatio="none"
                          style={{
                            position: 'absolute',
                            inset: '-4px -10px',
                            width: 'calc(100% + 20px)',
                            height: 'calc(100% + 8px)',
                            pointerEvents: 'none',
                            overflow: 'visible',
                          }}
                        >
                          <path
                            d="M4,11 C3,4 28,2 34,9 C39,16 14,21 6,16 C2,13 3,8 9,6"
                            fill="none"
                            stroke="#6488B4"
                            strokeWidth="1.35"
                            strokeLinecap="round"
                            opacity="0.85"
                          />
                        </svg>
                      )}
                    </span>
                  </div>
                ))}
              </div>

              <div className="divide-y divide-[#E2E5EA]/70 dark:divide-[#333B47]/70">
                {areaFilteredHabits.map((h, hIdx) => {
                  const strength = strengthH(h);
                  const isRestRow = hIdx === 4 || hIdx === 9;
                  const plusOneItem = getHabitLegend(h).find(
                    (it) => it.effect === 'add' || it.points === 1
                  );
                  const plusOneColor = plusOneItem?.color || h.color || '#D5E2F0';
                  const curMonthIdx = new Date().getMonth();
                  const curMonthDim = daysInMonth(year, curMonthIdx);
                  let monthPts = 0;
                  for (let di = 1; di <= curMonthDim; di++) {
                    const dsKey = `${year}-${P2(curMonthIdx + 1)}-${P2(di)}`;
                    monthPts += getLogPoints(h, h.log?.[dsKey]);
                  }
                  const monthPtsRounded = Math.round(monthPts * 10) / 10;
                  const pillStyle: React.CSSProperties =
                    monthPtsRounded > 0
                      ? { backgroundColor: '#E3EEF8', color: '#2F5580' }
                      : monthPtsRounded < 0
                        ? { backgroundColor: '#F6E6E6', color: '#8E4B4B' }
                        : { backgroundColor: '#F1EDE5', color: '#6B6257' };
                  return (
                    <div
                      key={h.id}
                      style={
                        hIdx === 0
                          ? { boxShadow: 'inset 0 1px 0 rgba(255, 253, 248, 0.9)' }
                          : isRestRow
                            ? {
                                borderBottom: '1px solid #DFD7CA',
                                paddingBottom: '3px',
                              }
                            : undefined
                      }
                      className="habit-row-container grid grid-cols-[minmax(240px,1.7fr)_78px_repeat(7,minmax(56px,1fr))] gap-2 items-center py-2 hover:bg-[#EEF2F6]/45 dark:hover:bg-[#2A323D]/35 rounded-lg transition"
                    >
                      <button
                        type="button"
                        onClick={() => setFocusedHabitId(h.id)}
                        style={{ '--habit-plus-one': plusOneColor } as React.CSSProperties}
                        className="habit-sticky-col habit-name-wash flex items-center gap-2 min-w-0 pl-2 pr-2 py-1 rounded-md text-left cursor-pointer group"
                      >
                        <span className="text-base shrink-0">{getHabitIcon(h)}</span>
                        <span className="habit-row-name text-[13.5px] leading-[1.5] font-medium text-[#1E2530] dark:text-[#F3F4F6] group-hover:text-[#6488B4] whitespace-normal break-words flex-1">
                          {h.n}
                        </span>
                        <span
                          style={{
                            ...pillStyle,
                            padding: '2px 8px',
                            borderRadius: '999px',
                            fontWeight: 600,
                          }}
                          className="text-[11.5px] tabular-nums shrink-0 leading-tight"
                          title={`Điểm tháng ${curMonthIdx + 1}`}
                        >
                          {monthPtsRounded > 0 ? `+${monthPtsRounded}` : monthPtsRounded}
                        </span>
                      </button>
                      <span
                        className={`text-[12.5px] text-right pr-1 tabular-nums ${
                          strength >= 70
                            ? 'text-emerald-600 dark:text-emerald-400 font-semibold'
                            : 'text-[#566170] dark:text-[#A0AEC0] font-medium'
                        }`}
                      >
                        {strength}%
                      </span>
                      {currentWeekDaysList.map((d) => (
                        <div key={d} className="w-full">
                          <HabitMatrixCell
                            habit={h}
                            date={d}
                            isToday={d === today}
                            bounced={!!bouncedCells[`${h.id}|${d}`]}
                            onClick={(el) => openWeeklyCellPopAt(el, h.id, d)}
                          />
                        </div>
                      ))}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Area Filter Bar */}
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-[12.5px] font-medium text-[#526071] dark:text-[#A0AEC0]">Lọc lĩnh vực:</span>
        <button
          type="button"
          onClick={() => {
            setAreaFilter('all');
            setFocusedHabitId('all');
            setExpandedInAll({});
          }}
          className={`px-3 py-1.5 rounded-lg text-[12.5px] border cursor-pointer transition tabular-nums ${
            areaFilter === 'all'
              ? 'border-[#B8CCE3] bg-[#DCE7F3] text-[#284A70] dark:bg-[#7CA0CC]/25 dark:border-[#7CA0CC]/45 dark:text-[#DCE8F5] font-semibold'
              : 'border-[#E2E5EA] dark:border-[#333B47] text-[#526071] dark:text-[#A0AEC0] hover:border-[#6488B4]/60'
          }`}
        >
          Tất cả ({scoredHabits.length})
        </button>
        {store.areas.map((a) => {
          const count = areaCounts[a.id] || 0;
          return (
            <button
              key={a.id}
              type="button"
              title={`${a.n} (${count})`}
              onClick={() => {
                setAreaFilter(areaFilter === a.id ? 'all' : a.id);
                setFocusedHabitId('all');
                setExpandedInAll({});
              }}
              className={`px-3 py-1.5 rounded-lg text-[12.5px] border cursor-pointer transition flex items-center gap-1.5 tabular-nums ${
                areaFilter === a.id
                  ? 'border-[#B8CCE3] bg-[#DCE7F3] text-[#284A70] dark:bg-[#7CA0CC]/25 dark:border-[#7CA0CC]/45 dark:text-[#DCE8F5] font-semibold'
                  : 'border-[#E2E5EA] dark:border-[#333B47] text-[#526071] dark:text-[#A0AEC0] hover:border-[#6488B4]/60'
              }`}
            >
              <AreaDot areas={store.areas} areaId={a.id} />
              <span>{a.ic}</span>
              <span className="hidden sm:inline">{a.n}</span>
              <span className="text-[11.5px] opacity-85">({count})</span>
            </button>
          );
        })}
      </div>

      {/* Quick Habit Switcher */}
      {areaFilteredHabits.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setFocusedHabitId('all');
              setExpandedInAll({});
            }}
            className={`px-3.5 py-1.5 rounded-xl text-[12.5px] transition cursor-pointer ${
              focusedHabitId === 'all'
                ? 'bg-[#DCE7F3] text-[#284A70] font-semibold dark:bg-[#7CA0CC]/25 dark:text-[#DCE8F5]'
                : 'bg-white dark:bg-[#21262E] border border-[#E2E5EA] dark:border-[#333B47] font-medium text-[#526071] dark:text-[#A0AEC0] hover:bg-[#EEF2F6]'
            }`}
          >
            Hiển thị tất cả ({areaFilteredHabits.length})
          </button>
          {areaFilteredHabits.map((h) => {
            const active = focusedHabitId === h.id;
            const pts = countPointsInYear(h, year);
            return (
              <button
                key={h.id}
                type="button"
                onClick={() => {
                  if (active) {
                    setFocusedHabitId('all');
                    setExpandedInAll({});
                  } else {
                    setFocusedHabitId(h.id);
                  }
                }}
                className={`px-3.5 py-1.5 rounded-xl text-[12.5px] transition flex items-center gap-1.5 cursor-pointer ${
                  active
                    ? 'bg-[#DCE7F3] text-[#284A70] font-semibold dark:bg-[#7CA0CC]/25 dark:text-[#DCE8F5]'
                    : 'bg-white dark:bg-[#21262E] border border-[#E2E5EA] dark:border-[#333B47] font-medium text-[#1F2937] dark:text-[#F3F4F6] hover:bg-[#EEF2F6]'
                }`}
              >
                <span>{getHabitIcon(h)}</span>
                <span>{h.n}</span>
                <span
                  aria-hidden="true"
                  style={{
                    color: active ? 'rgba(40, 74, 112, 0.35)' : '#DED6C8',
                    margin: '0 5px',
                    fontWeight: 300,
                    pointerEvents: 'none',
                  }}
                >
                  |
                </span>
                <span
                  className={`tabular-nums text-[11.5px] ${
                    active ? 'text-[#284A70]/90 dark:text-[#DCE8F5]/90' : 'text-[#526071] dark:text-[#A0AEC0]'
                  }`}
                >
                  {pts}đ
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* Empty State */}
      {visibleHabits.length === 0 && (
        <div className="card text-center py-12">
          <p className="text-[13.5px] text-[#526071] dark:text-[#A0AEC0]">
            {scoredHabits.length === 0
              ? 'Chưa có thói quen nào. Hãy thêm thói quen đầu tiên để bắt đầu theo dõi chuỗi ngày!'
              : 'Không có thói quen nào thuộc lĩnh vực đang lọc.'}
          </p>
        </div>
      )}

      {/* Habit Cards (Always full-width horizontal cards even in Show All mode) */}
      <div
        style={{
          borderRadius: '8px',
          boxShadow: '0 2px 12px rgba(120, 108, 92, 0.04)',
        }}
        className="space-y-3 w-full"
      >
        {visibleHabits.map((habit, habitIdx) => {
          const icon = getHabitIcon(habit);
          const habitArea = getArea(store.areas, inferHabitArea(habit, store.areas));
          const legend = getHabitLegend(habit);
          const activeBrush = activeBrushByHabit[habit.id] || 'done';
          const activeBrushItem = legend.find((l) => l.id === activeBrush) || legend[0];
          const todayStatusId = normalizeLogStatusId(habit.log[today]);
          const isTodayMatchedBrush = todayStatusId === activeBrush;
          const viewMode = viewModeByHabit[habit.id] || 'year';
          const focusedMonth = monthFocusByHabit[habit.id] ?? new Date().getMonth();
          const statsOpen = !!statsOpenByHabit[habit.id];

          const isCardExpanded = !isShowAllMulti || (expandedInAll[habit.id] ?? true);
          const toggleCardExpand = () =>
            setExpandedInAll((prev) => ({ ...prev, [habit.id]: !isCardExpanded }));

          const doneInYear = countDoneInYear(habit, year);
          const pointsInYear = countPointsInYear(habit, year);
          const curStreak = streakH(habit);
          const strength = strengthH(habit);
          const bestStreak = bestStreakH(habit, year);
          const restLimit = getRestLimit(habit);
          const isLegendBarVisible =
            hoveredCardHabitId === habit.id ||
            focusedCardHabitId === habit.id ||
            focusedHabitId === habit.id ||
            addingLegendFor === habit.id ||
            editingLegend?.habitId === habit.id;

          const totalYearDays = Array.from({ length: 12 }, (_, mi) => daysInMonth(year, mi)).reduce(
            (a, b) => a + b,
            0
          );
          const restInYear = Object.entries(habit.log || {}).filter(
            ([d, v]) => d.startsWith(`${year}-`) && v === 'rest'
          ).length;
          const denom = Math.max(1, totalYearDays - restInYear);
          const ratePct = Math.round((pointsInYear / denom) * 100);

          const monthlyPoints = Array.from({ length: 12 }, (_, mi) => {
            const prefix = `${year}-${P2(mi + 1)}-`;
            const total = Object.entries(habit.log || {}).reduce((acc, [d, v]) => {
              if (!d.startsWith(prefix)) return acc;
              return acc + getLogPoints(habit, v);
            }, 0);
            return Math.round(total * 10) / 10;
          });

          const firstDayOfMonth = new Date(year, focusedMonth, 1);
          const startOffset = (firstDayOfMonth.getDay() + 6) % 7;
          const dimMonth = daysInMonth(year, focusedMonth);

          const tickTodayBtn = (
            <button
              type="button"
              onClick={() => handleCellClick(habit, today)}
              title={
                isTodayMatchedBrush
                  ? `Bỏ đánh dấu hôm nay (${activeBrushItem?.label || activeBrush})`
                  : `Đánh dấu hôm nay: ${activeBrushItem?.label || activeBrush}`
              }
              style={
                isTodayMatchedBrush && activeBrushItem
                  ? {
                      backgroundColor: activeBrushItem.color,
                      borderColor: activeBrushItem.color,
                      color: activeBrush === 'rest' || activeBrush === 'min' ? '#0f172a' : '#ffffff',
                    }
                  : undefined
              }
              className={`px-2.5 py-1 rounded-lg text-[11.5px] font-medium border flex items-center gap-1 shrink-0 transition cursor-pointer whitespace-nowrap ${
                isTodayMatchedBrush
                  ? 'shadow-sm'
                  : 'border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800'
              }`}
            >
              <Check className="w-3.5 h-3.5" />
              <span>{isTodayMatchedBrush ? 'Đã tick' : 'Tick hôm nay'}</span>
            </button>
          );

          if (!isCardExpanded) {
            return (
              <div
                key={habit.id}
                style={
                  habitIdx === 0
                    ? { boxShadow: 'inset 0 1px 0 rgba(255, 253, 248, 0.9)' }
                    : habitIdx === 4 || habitIdx === 9
                      ? {
                          borderBottom: '1px solid #DFD7CA',
                          paddingBottom: '3px',
                        }
                      : undefined
                }
                className="habit-row-container card min-w-0 !p-2.5 overflow-hidden flex flex-col gap-1.5 transition-shadow hover:shadow-[var(--shadow-lift)]"
              >
                <button
                  type="button"
                  onClick={toggleCardExpand}
                  className="flex items-center justify-between gap-1.5 min-w-0 w-full text-left cursor-pointer"
                  title="Mở rộng thẻ thói quen"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="w-6 h-6 rounded-md bg-zinc-100 dark:bg-zinc-800 flex items-center justify-center text-sm shrink-0">
                      {icon}
                    </span>
                    <span className="habit-row-name font-semibold text-[13.5px] leading-[1.5] text-[#1E2530] dark:text-zinc-100 whitespace-normal break-words">
                      {!isMoodHabit(habit) && (
                        <span
                          aria-hidden="true"
                          style={{
                            fontFamily: '"Playfair Display", Georgia, serif',
                            fontStyle: 'italic',
                            fontSize: '11.5px',
                            color: '#8E8579',
                            width: '20px',
                            display: 'inline-block',
                            borderBottom: '1px solid #EAE3D7',
                          }}
                        >
                          {['i', 'ii', 'iii', 'iv', 'v', 'vi', 'vii', 'viii', 'ix', 'x', 'xi'][
                            habitIdx
                          ] || ''}
                        </span>
                      )}
                      {habit.n}
                    </span>
                  </div>
                  <span className="inline-flex items-center shrink-0">
                    <span
                      aria-hidden="true"
                      style={{
                        color: '#DED6C8',
                        margin: '0 5px',
                        fontWeight: 300,
                        pointerEvents: 'none',
                      }}
                    >
                      |
                    </span>
                    <span className="text-[12px] font-medium text-teal-600 dark:text-teal-400 tabular-nums whitespace-nowrap shrink-0">
                      {strength}%
                    </span>
                  </span>
                </button>

                <div className="flex items-center justify-between gap-1 pt-0.5">
                  <div className="flex items-center gap-1 px-1.5 py-1 rounded ring-1 ring-indigo-500/60 dark:ring-indigo-400/60 bg-indigo-500/[0.04]">
                    {currentWeekDaysList.map((ds, wi) => {
                      const matched = getLogLegendItem(habit, habit.log[ds]);
                      const isTodayCell = ds === today;
                      return (
                        <button
                          key={ds}
                          type="button"
                          onClick={() => handleCellClick(habit, ds)}
                          title={`${DN[wi]} ${dmFull(ds)} · ${matched ? matched.label : 'Chưa đánh dấu'}`}
                          style={matched ? { backgroundColor: matched.color } : undefined}
                          className={`w-3 h-3 rounded-[3px] transition-transform hover:scale-125 cursor-pointer ${
                            matched
                              ? ''
                              : 'bg-zinc-200/80 dark:bg-zinc-700/80 hover:bg-zinc-300 dark:hover:bg-zinc-600'
                          } ${isTodayCell ? 'ring-1 ring-indigo-600 dark:ring-indigo-300' : ''}`}
                        />
                      );
                    })}
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleCellClick(habit, today)}
                      title={
                        isTodayMatchedBrush
                          ? `Bỏ đánh dấu hôm nay (${activeBrushItem?.label || activeBrush})`
                          : `Đánh dấu hôm nay: ${activeBrushItem?.label || activeBrush}`
                      }
                      style={
                        isTodayMatchedBrush && activeBrushItem
                          ? {
                              backgroundColor: activeBrushItem.color,
                              borderColor: activeBrushItem.color,
                              color:
                                activeBrush === 'rest' || activeBrush === 'min'
                                  ? '#0f172a'
                                  : '#ffffff',
                            }
                          : undefined
                      }
                      className={`px-2 py-1 rounded-md text-[11.5px] font-medium border flex items-center gap-1 shrink-0 transition cursor-pointer whitespace-nowrap ${
                        isTodayMatchedBrush
                          ? 'shadow-sm'
                          : 'border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800'
                      }`}
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>{isTodayMatchedBrush ? 'Đã tick' : 'Tick'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={toggleCardExpand}
                      className="px-2 py-1 rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-[11.5px] text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-50 dark:hover:bg-zinc-800 flex items-center gap-1 cursor-pointer whitespace-nowrap"
                      title="Mở rộng toàn bộ lưới năm"
                    >
                      <span>Mở</span>
                      <ChevronDown className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          }

          const isUseCompactGrid = false;
          const iconBtnSize = 'w-8 h-8 rounded-xl';
          const iconSvgCls = 'w-3.5 h-3.5';
          const toolIconsRow = (
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => openEditModal(habit)}
                title="Sửa thói quen / màu sắc / giới hạn ngày nghỉ"
                className={`${iconBtnSize} border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-50 dark:hover:bg-zinc-800 flex items-center justify-center transition cursor-pointer`}
              >
                <Pencil className={iconSvgCls} />
              </button>
              <button
                type="button"
                onClick={() =>
                  setStatsOpenByHabit((prev) => ({ ...prev, [habit.id]: !prev[habit.id] }))
                }
                title="Xem biểu đồ thống kê chuỗi ngày"
                className={`${iconBtnSize} border flex items-center justify-center transition cursor-pointer ${
                  statsOpen
                    ? 'border-[#B8CCE3] bg-[#DCE7F3] text-[#284A70] dark:bg-[#7CA0CC]/25 dark:border-[#7CA0CC]/45 dark:text-[#DCE8F5]'
                    : 'border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-50 dark:hover:bg-zinc-800'
                }`}
              >
                <BarChart3 className={iconSvgCls} />
              </button>
              <button
                type="button"
                onClick={() =>
                  setViewModeByHabit((prev) => ({
                    ...prev,
                    [habit.id]: viewMode === 'year' ? 'month' : 'year',
                  }))
                }
                title={
                  viewMode === 'year'
                    ? 'Chuyển sang chế độ xem tháng'
                    : 'Chuyển sang chế độ xem năm'
                }
                className={`${iconBtnSize} border flex items-center justify-center transition cursor-pointer ${
                  viewMode === 'month'
                    ? 'border-[#B8CCE3] bg-[#DCE7F3] text-[#284A70] dark:bg-[#7CA0CC]/25 dark:border-[#7CA0CC]/45 dark:text-[#DCE8F5]'
                    : 'border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-50 dark:hover:bg-zinc-800'
                }`}
              >
                {viewMode === 'year' ? (
                  <Calendar className={iconSvgCls} />
                ) : (
                  <LayoutGrid className={iconSvgCls} />
                )}
              </button>
              <button
                type="button"
                onClick={() => handleShareCard(habit)}
                title="Xuất ảnh / chia sẻ thẻ tiến độ"
                className={`${iconBtnSize} border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-50 dark:hover:bg-zinc-800 flex items-center justify-center transition cursor-pointer`}
              >
                <Share2 className={iconSvgCls} />
              </button>
            </div>
          );

          return (
            <div
              key={habit.id}
              onMouseEnter={() => setHoveredCardHabitId(habit.id)}
              onMouseLeave={() =>
                setHoveredCardHabitId((prev) => (prev === habit.id ? null : prev))
              }
              onFocusCapture={() => setFocusedCardHabitId(habit.id)}
              style={
                habitIdx === 0
                  ? { boxShadow: 'inset 0 1px 0 rgba(255, 253, 248, 0.9)' }
                  : habitIdx === 4 || habitIdx === 9
                    ? {
                        borderBottom: '1px solid #DFD7CA',
                        paddingBottom: '3px',
                      }
                    : undefined
              }
              className="habit-row-container card min-w-0 !py-3.5 !px-5 flex flex-col justify-between overflow-hidden relative transition-shadow hover:shadow-[var(--shadow-lift)]"
            >
              {/* Card Header (Always spacious horizontal bar) */}
              <div className="flex items-start justify-between gap-2.5 mb-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-lg bg-zinc-100 dark:bg-zinc-800 flex items-center justify-center text-base shrink-0">
                    {icon}
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="habit-row-name text-[13.5px] leading-[1.45] font-semibold text-[#1E2530] dark:text-zinc-100 break-words max-w-[340px]">
                        {!isMoodHabit(habit) && (
                          <span
                            aria-hidden="true"
                            style={{
                              fontFamily: '"Playfair Display", Georgia, serif',
                              fontStyle: 'italic',
                              fontSize: '11.5px',
                              color: '#8E8579',
                              width: '20px',
                              display: 'inline-block',
                              borderBottom: '1px solid #EAE3D7',
                            }}
                          >
                            {['i', 'ii', 'iii', 'iv', 'v', 'vi', 'vii', 'viii', 'ix', 'x', 'xi'][
                              habitIdx
                            ] || ''}
                          </span>
                        )}
                        {habit.n}
                      </h2>
                      <span className="text-sm text-[#566170] shrink-0" title={habitArea.n}>
                        {habitArea.ic}
                      </span>
                      {tickTodayBtn}
                    </div>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 mt-1">
                      <p className="text-[12px] text-[#566170] dark:text-[#A0AEC0] tabular-nums">
                        {pointsInYear} điểm · {doneInYear} ngày năm {year}
                        {curStreak > 0 && ` · 🔥 ${curStreak} ngày`}
                        {` · Nghỉ tối đa ${restLimit}/tuần`}
                      </p>
                      <div className="flex items-center gap-1.5">
                        <span className="text-[12px] font-medium text-[#6488B4] dark:text-[#7CA0CC] tabular-nums">
                          Sức bền: {strength}%
                        </span>
                        <div className="w-16 h-1.5 rounded-full bg-zinc-200/80 dark:bg-zinc-800 overflow-hidden">
                          <div
                            className="h-full rounded-full transition-all duration-300"
                            style={{
                              width: `${strength}%`,
                              backgroundColor: habit.color || DEFAULT_DONE_COLOR,
                            }}
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  {toolIconsRow}
                  {isShowAllMulti && (
                    <button
                      type="button"
                      onClick={toggleCardExpand}
                      title="Thu gọn thành 1 dòng"
                      className="w-8 h-8 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-[#526071] hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-50 dark:hover:bg-zinc-800 flex items-center justify-center shrink-0 transition cursor-pointer"
                    >
                      <ChevronUp className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {/* Slim horizontal 1-line legend bar on hover/focus (above full-width day grid) */}
              <div className="mb-2 min-h-[26px] flex items-center">
                {isLegendBarVisible ? (
                  <div
                    style={{
                      boxShadow:
                        'inset 0 0 0 1px rgba(255, 255, 255, 0.65), 0 3px 8px -4px rgba(120, 108, 92, 0.14)',
                    }}
                    className="flex items-center gap-1.5 flex-wrap w-full rounded-[8px] py-0.5 px-1"
                  >
                    {legend.map((item, lIdx) => {
                      const isSelected = activeBrush === item.id;
                      const isNeg = isNegativeLegend(item);
                      const isEditingThis =
                        editingLegend?.habitId === habit.id && editingLegend.legendId === item.id;
                      return (
                        <div key={item.id} className="group/leg inline-flex items-center gap-0.5">
                          <button
                            type="button"
                            onClick={() =>
                              setActiveBrushByHabit((prev) => ({ ...prev, [habit.id]: item.id }))
                            }
                            onDoubleClick={() => openEditLegend(habit.id, item)}
                            title={`${item.label} (${effectTag(item)}) · Phím ${lIdx + 1} · Nhấp đúp để sửa`}
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-[11.5px] rounded-lg transition cursor-pointer whitespace-nowrap ${
                              isSelected || isEditingThis
                                ? 'bg-[#EEF2F6] dark:bg-[#2A323D] font-semibold text-[#1F2937] dark:text-[#F3F4F6] ring-1 ring-[#6488B4]/60'
                                : 'text-[#526071] dark:text-[#A0AEC0] hover:bg-[#EEF2F6]/70 dark:hover:bg-[#2A323D]/70'
                            }`}
                          >
                            {lIdx < 5 && (
                              <span className="text-[11.5px] font-mono opacity-65 tabular-nums">
                                {lIdx + 1}
                              </span>
                            )}
                            <span
                              className="w-3 h-3 rounded-[3px] shrink-0 shadow-[inset_0_0_0_1px_rgba(0,0,0,0.08)]"
                              style={{ backgroundColor: item.color }}
                            />
                            <span className="max-w-[160px] truncate">{item.label}</span>
                            <span
                              style={effectTag(item) === '0đ' ? { fontStyle: 'italic' } : undefined}
                              className={`text-[11.5px] tabular-nums shrink-0 ${
                                isNeg
                                  ? 'text-rose-500 dark:text-rose-400 font-semibold'
                                  : 'opacity-80'
                              }`}
                            >
                              {effectTag(item)}
                            </span>
                          </button>
                          <button
                            type="button"
                            title="Sửa nhãn này"
                            onClick={() => openEditLegend(habit.id, item)}
                            className="hidden group-hover/leg:inline-flex text-[#526071] hover:text-[#6488B4] p-0.5 cursor-pointer transition"
                          >
                            <Pencil className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            title="Xóa nhãn này"
                            onClick={() => handleRemoveLegend(habit, item)}
                            className="hidden group-hover/leg:inline-flex text-[#526071] hover:text-red-500 p-0.5 cursor-pointer transition"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      );
                    })}
                    <button
                      type="button"
                      onClick={() => openAddLegend(habit.id)}
                      title="Thêm nhãn chú giải"
                      className="inline-flex items-center gap-0.5 px-2 py-1 rounded-lg text-[11.5px] text-[#526071] hover:text-[#1F2937] dark:hover:text-[#F3F4F6] hover:bg-[#EEF2F6] dark:hover:bg-[#2A323D] cursor-pointer transition"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                    {onApplyLegendToAllHabits && scoredHabits.length > 1 && (
                      <button
                        type="button"
                        onClick={() => onApplyLegendToAllHabits(habit)}
                        title="Áp dụng bảng màu chú giải của thói quen này cho tất cả thói quen"
                        className="ml-auto px-2.5 py-1 rounded-lg border border-[#E2E5EA] dark:border-[#333B47] bg-[#EEF2F6]/70 dark:bg-[#2A323D] text-[11.5px] font-medium text-[#3E5A7E] dark:text-[#9EC0E2] hover:bg-[#E6EEF7] transition cursor-pointer whitespace-nowrap"
                      >
                        Áp dụng cho tất cả
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="flex items-center gap-2 text-[12px] text-[#526071]/80 dark:text-[#A0AEC0]/80">
                    {activeBrushItem && (
                      <span
                        className="w-3 h-3 rounded-[3px] shrink-0 shadow-[inset_0_0_0_1px_rgba(0,0,0,0.08)]"
                        style={{ backgroundColor: activeBrushItem.color }}
                      />
                    )}
                    <span className="whitespace-normal break-words">
                      Bút đang chọn: {activeBrushItem?.label || activeBrush} · Di chuột để chọn 1–5
                    </span>
                  </div>
                )}
              </div>

              {(addingLegendFor === habit.id || editingLegend?.habitId === habit.id) && (
                <div className="mb-3 p-3 rounded-xl bg-zinc-50 dark:bg-zinc-800/70 border border-zinc-200/80 dark:border-zinc-700 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11.5px] font-semibold uppercase tracking-wide text-[#526071]">
                      {editingLegend?.habitId === habit.id ? 'Sửa nhãn chú giải' : 'Thêm nhãn mới'}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleResetDefaultLegend(habit)}
                      className="text-[11.5px] text-[#526071] hover:text-[#1F2937] dark:hover:text-[#F3F4F6] hover:underline underline-offset-2 cursor-pointer"
                    >
                      Khôi phục mặc định
                    </button>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      autoFocus
                      className="inp !py-1.5 !px-2.5 !text-[12px] flex-1 min-w-[160px]"
                      placeholder="Tên nhãn (vd: Amazing day)"
                      value={newLegendLabel}
                      onChange={(e) => setNewLegendLabel(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                          handleSaveLegend(habit);
                        } else if (e.key === 'Escape') {
                          closeLegendForm();
                        }
                      }}
                    />
                    <select
                      className="inp !py-1.5 !px-2.5 !text-[12px] !w-auto"
                      value={newLegendEffect}
                      onChange={(e) => setNewLegendEffect(e.target.value as LegendEffect)}
                    >
                      <option value="add">1 điểm · Hoàn thành (+streak)</option>
                      <option value="half">0.5 điểm · Làm một nửa (giữ streak)</option>
                      <option value="freeze">0 điểm · Giữ streak</option>
                      <option value="neg_half">-0.5 điểm · Trừ nhẹ</option>
                      <option value="neg_one">-1 điểm · Trừ nặng</option>
                    </select>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {COLOR_SWATCHES.map((c) => (
                      <button
                        key={c.hex}
                        type="button"
                        title={`${c.name} (${c.hex})`}
                        onClick={() => handleSelectLegendColor(c.hex)}
                        style={{ backgroundColor: c.hex }}
                        className={`w-5 h-5 rounded-full cursor-pointer transition border border-black/10 ${
                          newLegendColor.toUpperCase() === c.hex.toUpperCase()
                            ? 'ring-2 ring-offset-1 ring-zinc-800 dark:ring-white scale-110'
                            : 'hover:scale-110'
                        }`}
                      />
                    ))}
                    <input
                      type="color"
                      value={isValidHex(newLegendColor) ? newLegendColor : '#F59E0B'}
                      onChange={(e) => handleSelectLegendColor(e.target.value)}
                      title="Chọn màu tự do"
                      className="w-6 h-6 rounded-md cursor-pointer border border-zinc-200 dark:border-zinc-700 bg-transparent p-0 shrink-0 ml-1"
                    />
                    <input
                      type="text"
                      value={newLegendHex}
                      onChange={(e) => handleLegendHexChange(e.target.value)}
                      placeholder="#F472B6"
                      maxLength={7}
                      className="inp !py-1 !px-2 !text-[11.5px] font-mono uppercase !w-24"
                    />
                    <div className="ml-auto flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={closeLegendForm}
                        className="btn !px-3 !py-1 !text-[12px]"
                      >
                        Hủy
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSaveLegend(habit)}
                        className="btn-p !px-3 !py-1 !text-[12px]"
                      >
                        Lưu
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* Card Body (Full-width Matrix / Calendar) */}
              <div className="w-full">
                {/* Full-width Main Area */}
                <div className="min-w-0 w-full">
                  {viewMode === 'year' ? (
                    isUseCompactGrid ? (
                      <div />
                    ) : (
                      /* Horizontal Matrix for wide habit view */
                      <div className="overflow-x-auto pb-0.5 select-none w-full">
                        <div className="inline-block min-w-max">
                          {/* Day header numbers 1..31 */}
                          <div
                            style={{
                              borderTop: '3px double #E5DDD0',
                              paddingTop: '6px',
                              paddingBottom: '6px',
                            }}
                            className="habit-sticky-day-hdr flex items-end gap-[4px] mb-1.5 pl-[31px]"
                          >
                            {Array.from({ length: 31 }, (_, dIdx) => {
                              const dayNum = dIdx + 1;
                              const colDateKey = `${year}-${P2(focusedMonth + 1)}-${P2(dayNum)}`;
                              const isPastDay = colDateKey < today;
                              return (
                                <span
                                  key={dayNum}
                                  style={isPastDay ? { color: '#7D7468' } : undefined}
                                  className="w-[32px] flex flex-col items-center justify-end text-center text-[12px] font-medium text-zinc-500 dark:text-zinc-400 tabular-nums leading-none select-none shrink-0"
                                >
                                  <span>{dayNum}</span>
                                  {(dayNum === 10 || dayNum === 20 || dayNum === 30) && (
                                    <span
                                      aria-hidden="true"
                                      style={{
                                        width: '2px',
                                        height: '2px',
                                        borderRadius: '999px',
                                        background: '#B8AFA2',
                                        margin: '0 auto 1px',
                                        pointerEvents: 'none',
                                      }}
                                    />
                                  )}
                                  <span
                                    aria-hidden="true"
                                    style={{
                                      width: '1px',
                                      height: dayNum % 5 === 0 ? '6px' : '3px',
                                      background: '#DDD5C7',
                                      margin: '2px auto 0',
                                      pointerEvents: 'none',
                                    }}
                                    className="dark:!bg-[#3B4454]"
                                  />
                                </span>
                              );
                            })}
                          </div>

                          {/* 12 month rows × 31 day columns */}
                          <div className="flex flex-col gap-[4px]">
                            {MONTH_LETTERS.map((letter, mIdx) => {
                              const maxD = daysInMonth(year, mIdx);
                              const segments: Array<{ isWeek: boolean; days: number[] }> = [];
                              for (let dayNum = 1; dayNum <= maxD; dayNum++) {
                                const ds = `${year}-${P2(mIdx + 1)}-${P2(dayNum)}`;
                                const inWk = currentWeekDays.has(ds);
                                const lastSeg = segments[segments.length - 1];
                                if (lastSeg && lastSeg.isWeek === inWk) {
                                  lastSeg.days.push(dayNum);
                                } else {
                                  segments.push({ isWeek: inWk, days: [dayNum] });
                                }
                              }

                              const renderDot = (dayNum: number) => {
                                const ds = `${year}-${P2(mIdx + 1)}-${P2(dayNum)}`;
                                const matched = getLogLegendItem(habit, habit.log[ds]);
                                const isToday = ds === today;
                                const isBouncing = !!bouncedCells[`${habit.id}|${ds}`];

                                return (
                                  <button
                                    key={ds}
                                    type="button"
                                    onMouseDown={(e) => handleCellMouseDown(e, habit, mIdx, ds)}
                                    onClick={(e) => {
                                      if (e.detail === 0) handleCellClick(habit, ds);
                                    }}
                                    onMouseEnter={(e) => {
                                      handleCellMouseEnterDrag(habit, mIdx, ds);
                                      const rect = e.currentTarget.getBoundingClientRect();
                                      setTooltip({
                                        habitId: habit.id,
                                        date: ds,
                                        label: matched
                                          ? `${matched.label} (${effectTag(matched)})`
                                          : 'Chưa đánh dấu',
                                        color: matched ? matched.color : null,
                                        x: rect.left + rect.width / 2,
                                        y: rect.top,
                                      });
                                    }}
                                    onMouseLeave={() => setTooltip(null)}
                                    aria-label={`${dmFull(ds)} - ${
                                      matched ? matched.label : 'Chưa đánh dấu'
                                    }`}
                                    style={{
                                      ...(matched
                                        ? {
                                            backgroundColor: matched.color,
                                            borderRadius: '7px',
                                            borderBottom: '2px solid rgba(31, 41, 55, 0.11)',
                                          }
                                        : isToday
                                          ? { backgroundColor: 'rgba(100, 136, 180, 0.11)' }
                                          : ds > today
                                            ? { backgroundColor: '#FAF7F0' }
                                            : {}),
                                      ...(matched && isNegativeLegend(matched)
                                        ? { opacity: 0.88 }
                                        : {}),
                                      ...(dayNum === 1
                                        ? {
                                            borderTopLeftRadius: '6px',
                                            borderBottomLeftRadius: '6px',
                                          }
                                        : {}),
                                      ...(dayNum === maxD
                                        ? {
                                            borderTopRightRadius: '6px',
                                            borderBottomRightRadius: '6px',
                                          }
                                        : {}),
                                      ...(matched &&
                                      (matched.effect === 'add' || matched.points === 1)
                                        ? {
                                            boxShadow:
                                              'inset 0 0 0 1px rgba(255, 255, 255, 0.72)',
                                          }
                                        : {}),
                                      ...(isToday
                                        ? {
                                            backgroundImage:
                                              'linear-gradient(225deg, rgba(100, 136, 180, 0.35) 0 4px, transparent 4px)',
                                          }
                                        : {}),
                                    }}
                                    className={`habit-grid-cell w-[32px] h-[22px] rounded-[5px] transition-transform duration-100 hover:scale-110 cursor-pointer block shrink-0 ${
                                      isBouncing ? 'ink-absorb-cell tick-bounce' : ''
                                    } ${
                                      matched
                                        ? 'shadow-[inset_0_0_0_1px_rgba(0,0,0,0.08)]'
                                        : 'bg-zinc-100 dark:bg-zinc-800/80 hover:bg-zinc-200 dark:hover:bg-zinc-700'
                                    } ${
                                      isToday
                                        ? 'ring-2 ring-indigo-600 dark:ring-indigo-300 z-10'
                                        : ''
                                    }`}
                                  />
                                );
                              };

                              return (
                                <div
                                  key={mIdx}
                                  style={
                                    mIdx === 0
                                      ? { boxShadow: 'inset 0 1px 0 rgba(255, 253, 248, 0.9)' }
                                      : mIdx === 4 || mIdx === 9
                                        ? {
                                            borderBottom: '1px solid #DFD7CA',
                                            paddingBottom: '3px',
                                          }
                                        : undefined
                                  }
                                  className="flex items-center gap-[5px] min-h-[22px]"
                                >
                                  <button
                                    type="button"
                                    title={`Xem ${MONTH_NAMES[mIdx]}`}
                                    onClick={() => {
                                      setMonthFocusByHabit((prev) => ({ ...prev, [habit.id]: mIdx }));
                                      setViewModeByHabit((prev) => ({ ...prev, [habit.id]: 'month' }));
                                    }}
                                    className="habit-sticky-col w-[26px] h-[22px] leading-[22px] text-right text-[12px] font-semibold text-zinc-500 dark:text-zinc-400 hover:text-indigo-500 cursor-pointer shrink-0"
                                  >
                                    {letter}
                                  </button>
                                  <div className="flex items-center gap-[4px]">
                                    {segments.map((seg, sIdx) =>
                                      seg.isWeek ? (
                                        <div
                                          key={sIdx}
                                          className="flex items-center gap-[4px] rounded-[5px] ring-1 ring-indigo-500/85 dark:ring-indigo-400/80 bg-indigo-500/[0.04] p-[1px] -m-[1px] relative z-[1]"
                                        >
                                          {seg.days.map(renderDot)}
                                        </div>
                                      ) : (
                                        <React.Fragment key={sIdx}>
                                          {seg.days.map(renderDot)}
                                        </React.Fragment>
                                      )
                                    )}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      </div>
                    )
                  ) : (
                    /* Monthly Calendar View */
                    <div className="bg-zinc-50/60 dark:bg-zinc-950/30 rounded-xl p-3 border border-zinc-200/60 dark:border-zinc-800">
                      <div className="flex items-center justify-between mb-3">
                        <button
                          type="button"
                          onClick={() =>
                            setMonthFocusByHabit((prev) => ({
                              ...prev,
                              [habit.id]: (focusedMonth + 11) % 12,
                            }))
                          }
                          className="btn !px-3 !py-1.5 !text-[12px]"
                        >
                          ◀
                        </button>
                        <span className="text-[13.5px] font-semibold">
                          {MONTH_NAMES[focusedMonth]} / {year}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setMonthFocusByHabit((prev) => ({
                              ...prev,
                              [habit.id]: (focusedMonth + 1) % 12,
                            }))
                          }
                          className="btn !px-3 !py-1.5 !text-[12px]"
                        >
                          ▶
                        </button>
                      </div>

                      <div className="grid grid-cols-7 gap-1.5 text-center text-[12px] font-medium text-zinc-500 dark:text-zinc-400 mb-2">
                        {DN.map((d) => (
                          <div key={d}>{d}</div>
                        ))}
                      </div>
                      <div className="grid grid-cols-7 gap-1.5">
                        {Array.from({ length: startOffset }, (_, i) => (
                          <div key={`empty-${i}`} />
                        ))}
                        {Array.from({ length: dimMonth }, (_, i) => {
                          const dayNum = i + 1;
                          const ds = `${year}-${P2(focusedMonth + 1)}-${P2(dayNum)}`;
                          const matched = getLogLegendItem(habit, habit.log[ds]);
                          const isToday = ds === today;
                          const isCurWeek = currentWeekDays.has(ds);
                          const isBouncing = !!bouncedCells[`${habit.id}|${ds}`];

                          return (
                            <button
                              key={ds}
                              type="button"
                              onClick={() => handleCellClick(habit, ds)}
                              onMouseEnter={(e) => {
                                const rect = e.currentTarget.getBoundingClientRect();
                                setTooltip({
                                  habitId: habit.id,
                                  date: ds,
                                  label: matched
                                    ? `${matched.label} (${effectTag(matched)})`
                                    : 'Chưa đánh dấu',
                                  color: matched ? matched.color : null,
                                  x: rect.left + rect.width / 2,
                                  y: rect.top,
                                });
                              }}
                              onMouseLeave={() => setTooltip(null)}
                              style={
                                matched
                                  ? {
                                      backgroundColor: matched.color,
                                      color: isLightHex(matched.color) ? '#0f172a' : '#ffffff',
                                      ...(matched.effect === 'add' || matched.points === 1
                                        ? {
                                            boxShadow:
                                              'inset 0 0 0 1px rgba(255, 255, 255, 0.72)',
                                          }
                                        : {}),
                                    }
                                  : undefined
                              }
                              className={`h-10 rounded-lg text-[12.5px] font-medium tabular-nums transition hover:scale-105 cursor-pointer ${
                                isBouncing ? 'ink-absorb-cell tick-bounce' : ''
                              } ${
                                matched
                                  ? 'shadow-sm'
                                  : 'bg-white dark:bg-zinc-900 border border-zinc-200/70 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                              } ${
                                isToday
                                  ? 'ring-2 ring-indigo-600 dark:ring-indigo-300'
                                  : isCurWeek
                                    ? 'ring-1 ring-indigo-400/80'
                                    : ''
                              }`}
                            >
                              {dayNum}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Expandable Streak & Monthly Bar Chart Panel */}
              {statsOpen && (
                <div className={`${isShowAllMulti ? 'mt-2 pt-2' : 'mt-4 pt-4'} border-t border-zinc-200/70 dark:border-zinc-800`}>
                  <div
                    className={`grid grid-cols-2 ${
                      isShowAllMulti ? 'gap-2 mb-2.5' : 'sm:grid-cols-4 gap-3 mb-3'
                    } text-center`}
                  >
                    <div className={`${isShowAllMulti ? 'p-2 rounded-lg' : 'p-2.5 rounded-xl'} bg-zinc-50 dark:bg-zinc-800/50`}>
                      <div className="text-[11.5px] text-zinc-500">Chuỗi hiện tại</div>
                      <div className={`${isShowAllMulti ? 'text-[13px]' : 'text-[14.5px]'} font-semibold tabular-nums`}>{curStreak} ngày</div>
                    </div>
                    <div className={`${isShowAllMulti ? 'p-2 rounded-lg' : 'p-2.5 rounded-xl'} bg-zinc-50 dark:bg-zinc-800/50`}>
                      <div className="text-[11.5px] text-zinc-500">Kỷ lục ({year})</div>
                      <div className={`${isShowAllMulti ? 'text-[13px]' : 'text-[14.5px]'} font-semibold tabular-nums`}>{bestStreak} ngày</div>
                    </div>
                    <div className={`${isShowAllMulti ? 'p-2 rounded-lg' : 'p-2.5 rounded-xl'} bg-zinc-50 dark:bg-zinc-800/50`}>
                      <div className="text-[11.5px] text-zinc-500">Tổng điểm</div>
                      <div className={`${isShowAllMulti ? 'text-[13px]' : 'text-[14.5px]'} font-semibold tabular-nums`}>{pointsInYear} đ</div>
                    </div>
                    <div className={`${isShowAllMulti ? 'p-2 rounded-lg' : 'p-2.5 rounded-xl'} bg-zinc-50 dark:bg-zinc-800/50`}>
                      <div className="text-[11.5px] text-zinc-500">Tỷ lệ năm</div>
                      <div className={`${isShowAllMulti ? 'text-[13px]' : 'text-[14.5px]'} font-semibold tabular-nums`}>{ratePct}%</div>
                    </div>
                  </div>

                  <div className="text-[11.5px] text-zinc-500 dark:text-zinc-400 mb-2">
                    {isShowAllMulti
                      ? `Tổng điểm theo tháng (${year})`
                      : `Tổng điểm hoàn thành theo từng tháng (${year}) · Bảo vệ tối đa ${restLimit} ngày nghỉ/tuần`}
                  </div>
                  <div className={`grid grid-cols-12 ${isShowAllMulti ? 'gap-1.5 h-20' : 'gap-2 h-24'} items-end pt-2`}>
                    {monthlyPoints.map((pts, mi) => {
                      const dim = daysInMonth(year, mi);
                      const hPct = Math.round((pts / dim) * 100);
                      return (
                        <div key={mi} className="flex flex-col items-center gap-1 h-full justify-end">
                          <span className="text-[11.5px] text-zinc-500 dark:text-zinc-400 tabular-nums leading-none">
                            {pts > 0 ? pts : ''}
                          </span>
                          <div className="w-full flex-1 flex items-end bg-zinc-100 dark:bg-zinc-800/60 rounded-t-md overflow-hidden">
                            <div
                              className="w-full rounded-t-md transition-all"
                              style={{
                                height: `${Math.max(pts > 0 ? 8 : 0, hPct)}%`,
                                backgroundColor: habit.color || DEFAULT_DONE_COLOR,
                              }}
                            />
                          </div>
                          <span className="text-[11.5px] text-zinc-500 dark:text-zinc-400">{MONTH_LETTERS[mi]}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Floating Tooltip */}
      {tooltip && (
        <div
          className="fixed z-50 pointer-events-none -translate-x-1/2 -translate-y-full px-3 py-1.5 rounded-lg bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900 text-[12px] shadow-lg whitespace-nowrap flex items-center gap-1.5"
          style={{ left: tooltip.x, top: tooltip.y - 8 }}
        >
          <span
            className="w-2.5 h-2.5 rounded-[3px] shrink-0"
            style={{
              backgroundColor: tooltip.color || '#64748b',
            }}
          />
          <span className="font-mono tabular-nums">{dmFull(tooltip.date)}</span>
          <span className="opacity-60">·</span>
          <span>{tooltip.label}</span>
        </div>
      )}

      {/* Edit Habit Modal */}
      {editingHabit && (
        <div
          className="fixed inset-0 z-30 bg-slate-900/40 backdrop-blur-sm flex items-start justify-center p-4 pt-16"
          onClick={(e) => {
            if (e.target === e.currentTarget) setEditingHabit(null);
          }}
        >
          <div className="card w-full max-w-md max-h-[82vh] overflow-auto">
            <div className="lbl">Sửa thói quen</div>
            <div className="flex gap-2 mb-3">
              <input
                className="inp !w-14 text-center text-lg"
                value={editIcon}
                onChange={(e) => setEditIcon(e.target.value)}
                maxLength={4}
              />
              <input
                className="inp flex-1"
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.nativeEvent.isComposing) saveEditModal();
                }}
              />
            </div>

            <div className="grid grid-cols-2 gap-2 mb-3">
              <div>
                <div className="text-[12px] text-zinc-500 mb-1">Lĩnh vực</div>
                <select
                  className="inp"
                  value={editArea}
                  onChange={(e) => setEditArea(e.target.value)}
                >
                  {store.areas.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.ic} {a.n}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <div className="text-[12px] text-zinc-500 mb-1">Ngày nghỉ bảo vệ/tuần</div>
                <input
                  type="number"
                  min={0}
                  max={7}
                  className="inp tabular-nums"
                  value={editRestLimit}
                  onChange={(e) => setEditRestLimit(Math.max(0, Math.min(7, +e.target.value || 0)))}
                />
              </div>
            </div>

            <div className="text-[12px] text-zinc-500 mb-1.5">Biểu tượng gợi ý</div>
            <div className="flex flex-wrap gap-1.5 mb-3">
              {ICON_PRESETS.map((ic) => (
                <button
                  key={ic}
                  type="button"
                  onClick={() => setEditIcon(ic)}
                  className={`w-9 h-9 rounded-lg text-lg border cursor-pointer ${
                    editIcon === ic
                      ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-500/20'
                      : 'border-zinc-200 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-800'
                  }`}
                >
                  {ic}
                </button>
              ))}
            </div>

            <div className="text-[12px] text-zinc-500 mb-1.5">Màu sắc Hoàn thành đủ (1đ)</div>
            <div className="flex flex-wrap items-center gap-2 mb-4">
              {COLOR_SWATCHES.map((c) => (
                <button
                  key={c.hex}
                  type="button"
                  title={c.name}
                  onClick={() => setEditColor(c.hex)}
                  style={{ backgroundColor: c.hex }}
                  className={`w-6 h-6 rounded-full cursor-pointer transition border border-black/10 ${
                    editColor.toUpperCase() === c.hex.toUpperCase()
                      ? 'ring-2 ring-offset-2 ring-zinc-800 dark:ring-white scale-110'
                      : ''
                  }`}
                />
              ))}
              <input
                type="color"
                value={editColor}
                onChange={(e) => setEditColor(e.target.value)}
                className="w-7 h-7 rounded cursor-pointer border-0 bg-transparent"
                title="Chọn màu tùy chỉnh"
              />
            </div>

            <div className="flex items-center gap-2">
              <button type="button" className="btn-p" onClick={saveEditModal}>
                Lưu thay đổi
              </button>
              <button type="button" className="btn" onClick={() => setEditingHabit(null)}>
                Hủy
              </button>
              <span className="flex-1" />
              <button
                type="button"
                className="btn text-red-500"
                onClick={() => {
                  if (window.confirm(`Xóa thói quen "${editingHabit.n}"?`)) {
                    onDeleteHabit(editingHabit.id);
                    setEditingHabit(null);
                  }
                }}
              >
                Xóa
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Share / Export PNG Modal */}
      {sharePreview && (
        <div
          className="fixed inset-0 z-30 bg-slate-900/40 backdrop-blur-sm flex items-start justify-center p-4 pt-12"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSharePreview(null);
          }}
        >
          <div className="card w-full max-w-lg max-h-[85vh] overflow-auto">
            <div className="flex items-center justify-between mb-3">
              <div className="lbl !mb-0">Xuất ảnh &amp; Chia sẻ tiến độ</div>
              <button
                type="button"
                onClick={() => setSharePreview(null)}
                className="text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <img
              src={sharePreview.dataUrl}
              alt={sharePreview.habit.n}
              className="w-full rounded-xl border border-zinc-200 dark:border-zinc-800 mb-3"
            />
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                className="btn-p flex items-center gap-1.5"
                onClick={() => downloadSharePng(sharePreview.dataUrl, sharePreview.habit.n)}
              >
                <Download className="w-4 h-4" />
                <span>Tải ảnh PNG</span>
              </button>
              <button
                type="button"
                className="btn"
                onClick={() => copySummaryText(sharePreview.habit)}
              >
                Sao chép tóm tắt
              </button>
              <button type="button" className="btn ml-auto" onClick={() => setSharePreview(null)}>
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Weekly Matrix Quick-Pick Popover (shared 2-way with Daily) */}
      {weeklyCellPop &&
        (() => {
          const h = store.habits.find((x) => x.id === weeklyCellPop.habitId);
          if (!h) return null;
          const legend = getHabitLegend(h);
          const curStatus = normalizeLogStatusId(h.log[weeklyCellPop.date]);
          const handlePick = (statusId: string | null) => {
            onSetHabitLog(h.id, weeklyCellPop.date, statusId);
            if (statusId) {
              triggerCellBounce(`${h.id}|${weeklyCellPop.date}`);
              playTickSound(soundEnabled, 'tick');
            }
            setWeeklyCellPop(null);
          };
          return createPortal(
            <div
              ref={weeklyCellPopRef}
              onClick={(e) => e.stopPropagation()}
              style={{
                position: 'fixed',
                top: weeklyCellPop.top,
                left: weeklyCellPop.left,
                width: 268,
                transform: weeklyCellPop.placeAbove ? 'translateY(-100%)' : undefined,
              }}
              className="z-[60] rounded-xl border border-[#E2E5EA] dark:border-[#333B47] bg-white dark:bg-[#21262E] shadow-2xl p-2 text-[12.5px]"
            >
              <div className="px-2 py-1.5 text-[12px] font-medium text-[#526071] dark:text-[#A0AEC0] border-b border-[#E2E5EA] dark:border-[#333B47] mb-1.5 whitespace-normal break-words">
                {h.n} · {dm(weeklyCellPop.date)}
              </div>
              <div className="max-h-60 overflow-y-auto space-y-0.5">
                {legend.map((item) => {
                  const isActive = curStatus === item.id;
                  const isNeg = isNegativeLegend(item);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handlePick(item.id)}
                      className={`w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-left transition cursor-pointer ${
                        isActive
                          ? 'bg-[#E6EEF7] dark:bg-[#7CA0CC]/20 ring-1 ring-[#6488B4]/50 text-[#1F2937] dark:text-[#F3F4F6] font-medium'
                          : 'text-[#1F2937] dark:text-[#F3F4F6] hover:bg-[#EEF2F6] dark:hover:bg-[#2A323D]'
                      }`}
                    >
                      <span
                        className="w-3.5 h-3.5 rounded-[3px] shrink-0 shadow-[inset_0_0_0_1px_rgba(0,0,0,0.08)]"
                        style={{ backgroundColor: item.color }}
                      />
                      <span className="flex-1 min-w-0 whitespace-normal break-words leading-snug">
                        {item.label}
                      </span>
                      <span
                        className={`text-[11.5px] tabular-nums shrink-0 ${
                          isNeg
                            ? 'text-rose-500 dark:text-rose-400 font-semibold'
                            : 'text-[#526071] dark:text-[#A0AEC0]'
                        }`}
                      >
                        {effectTag(item)}
                      </span>
                      {isActive && <span className="text-[#6488B4] text-[11.5px] shrink-0">✓</span>}
                    </button>
                  );
                })}
              </div>
              <div className="mt-1.5 pt-1.5 border-t border-[#E2E5EA] dark:border-[#333B47]">
                <button
                  type="button"
                  onClick={() => handlePick(null)}
                  className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-left text-[#526071] dark:text-[#A0AEC0] hover:bg-[#EEF2F6] dark:hover:bg-[#2A323D] cursor-pointer transition"
                >
                  <span className="w-3.5 h-3.5 rounded-[3px] shrink-0 border border-dashed border-[#526071]" />
                  <span>Bỏ chấm</span>
                </button>
              </div>
            </div>,
            document.body
          );
        })()}
      <div
        aria-hidden="true"
        style={{
          textAlign: 'center',
          fontSize: '12px',
          letterSpacing: '0.6em',
          color: '#CFC7B9',
          marginTop: '18px',
          userSelect: 'none',
          pointerEvents: 'none',
        }}
      >
        ···
      </div>
    </div>
  );
};