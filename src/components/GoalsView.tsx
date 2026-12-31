import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowRight, Calendar, Camera, Check, Clock, Image as ImageIcon } from 'lucide-react';
import type { ActiveFocusTask, GoalMoment, StoreState, TrackingMode, WishlistItem, YearGoal } from '../types';
import { T0, countDoneInYear, dayDiff, deriveQuarterFromDeadline, dm, extractDetectedDueDate, extractMonthFromDueDate, parseStepContent, toIsoDateValue, uid } from '../utils/date';
import { getArea, getItemYear, getVisionForYear } from '../utils/storage';
import {
  TRACKING_MODE_LABELS,
  calcYearGoalProgress,
  getYearLinkedHabitIds,
  getYearTrackingMode,
} from '../utils/tracking';
import {
  getBaseWeeklySyncId,
  type WeeklyPlanTask,
  type WeeklyPlanningNotesStore,
} from '../utils/weeklyPlanning';
import {
  emptyYearGoalMeta,
  formatQuantValue,
  getGoalLevel,
  hasQuantMetric,
  type MonthlyPlanningExtrasStore,
  type QuarterKey,
  type YearGoalLevel,
  type YearGoalMeta,
  type YearGoalStatus,
  type YearMilestone,
  type YearlyGoalsExtra,
  type YearlyGoalsExtrasStore,
} from '../utils/planningExtras';
import { WheelOfLifeCard } from './WheelOfLifeCard';
import { YearInReviewModal } from './YearInReviewModal';
import { MomentPinModal } from './MomentPinModal';
import {
  AreaDot,
  type GoalViewMode,
  GoalViewModeBar,
  SHARED_CARD_SURFACE,
  SegmentedProgressBar,
  normalizeSearchText,
  sharedCardBorderClass,
} from './UiShared';
import { GoalCountdownStrip } from './GoalCountdownStrip';
import { InlineDueDateChip } from './InlineDueDateChip';
import type { CrossTierJumpTarget } from '../utils/navigation';

const renderDdMm = (dateStr?: string | null) => {
  const formatted = dm(dateStr);
  if (!formatted.includes('/')) return formatted;
  const parts = formatted.split('/');
  return (
    <>
      {parts[0]}
      <span
        style={{
          color: '#B9B0A2',
          padding: '0 1px',
        }}
      >
        /
      </span>
      {parts[1]}
    </>
  );
};

interface GoalsViewProps {
  store: StoreState;
  activeYear: number;
  onChangeActiveYear: (year: number) => void;
  onEditVision: (index: number) => void;
  onOpenAreaMgr: () => void;
  onAddYearGoal: (areaId: string, title: string, deadline?: string) => void;
  onRenameYearGoal: (id: string, title: string) => void;
  onChangeYearGoalArea: (id: string, areaId: string) => void;
  onDeleteYearGoal: (id: string) => void;
  activeMonth: number;
  monthlyExtras: MonthlyPlanningExtrasStore;
  yearlyExtra: YearlyGoalsExtra;
  yearlyExtras?: YearlyGoalsExtrasStore;
  weeklyPlanningNotes?: WeeklyPlanningNotesStore;
  onUpdateYearlyKeyword: (keyword: string) => void;
  onUpdateYearlyNotes: (notes: string) => void;
  onUpdateYearGoalMeta: (goalId: string, updater: (prev: YearGoalMeta) => YearGoalMeta) => void;
  onPushMilestoneToMonthly: (
    text: string,
    yearGoalId: string,
    targetMonth?: number,
    targetYear?: number,
    sourceActionId?: string
  ) => void;
  onRolloverNewYear?: (targetYear: number, selectedGoalIds: string[]) => void;
  activeFocusTask?: ActiveFocusTask | null;
  onPinFocusTask?: (task: ActiveFocusTask) => void;
  jumpTarget?: CrossTierJumpTarget | null;
  highlightedGoalId?: string | null;
  onJumpToParent?: (target: Omit<CrossTierJumpTarget, 'nonce'>) => void;
  pendingDoneIds?: Record<string, number>;
  wishlistItems?: WishlistItem[];
  onAddWishlistItem?: (title: string, note?: string) => void;
  onToggleWishlistItem?: (id: string) => void;
  onUpdateWishlistItem?: (id: string, title: string, note?: string) => void;
  onDeleteWishlistItem?: (id: string) => void;
  onPushWishlistToToday?: (item: WishlistItem) => void;
  onOpenDailyDate?: (dateStr: string) => void;
}

const QUARTERS: QuarterKey[] = ['Q1', 'Q2', 'Q3', 'Q4'];

const STATUS_LABEL: Record<YearGoalStatus, string> = {
  active: 'Đang chạy',
  paused: 'Tạm dừng',
  done: 'Hoàn thành',
};

const GOAL_ACCENT_PALETTE: Array<{ hex: string; label: string; darkText: string }> = [
  { hex: '#6488B4', label: 'Xanh denim', darkText: '#33527A' },
  { hex: '#C29B61', label: 'Vàng cát', darkText: '#7D5E2F' },
  { hex: '#7B9E87', label: 'Xanh xô thơm', darkText: '#3F634C' },
  { hex: '#C48B9F', label: 'Hồng đất', darkText: '#7E475B' },
  { hex: '#8E86B8', label: 'Tím khói', darkText: '#514A78' },
  { hex: '#CF9572', label: 'Cam đào', darkText: '#875132' },
];

const hexToRgba = (hex: string, alpha: number): string => {
  const clean = hex.replace('#', '').trim();
  if (clean.length !== 6) return `rgba(100, 136, 180, ${alpha})`;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) {
    return `rgba(100, 136, 180, ${alpha})`;
  }
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
};

const getAccentDarkText = (hex: string): string => {
  const found = GOAL_ACCENT_PALETTE.find(
    (p) => p.hex.toUpperCase() === hex.toUpperCase()
  );
  return found ? found.darkText : '#1E293B';
};

const getShortAreaTabLabel = (areaName: string): string => {
  const lower = areaName.toLowerCase();
  if (lower.includes('công việc') || lower.includes('tài chính') || lower.includes('sự nghiệp')) {
    return 'Công việc';
  }
  if (lower.includes('bản thân') || lower.includes('sức khỏe') || lower.includes('đời sống')) {
    return 'Bản thân';
  }
  if (lower.includes('học tập') || lower.includes('kiến thức') || lower.includes('kỹ năng')) {
    return 'Học tập';
  }
  return areaName.split(/[&·/,-]/)[0].trim() || areaName;
};

export const GoalsView: React.FC<GoalsViewProps> = ({
  store,
  activeYear,
  onChangeActiveYear,
  onEditVision,
  onOpenAreaMgr,
  onAddYearGoal,
  onRenameYearGoal,
  onChangeYearGoalArea,
  onDeleteYearGoal,
  activeMonth,
  monthlyExtras,
  yearlyExtra,
  yearlyExtras,
  weeklyPlanningNotes,
  onUpdateYearlyKeyword,
  onUpdateYearlyNotes,
  onUpdateYearGoalMeta,
  onPushMilestoneToMonthly,
  onRolloverNewYear,
  activeFocusTask,
  onPinFocusTask,
  jumpTarget,
  highlightedGoalId,
  onJumpToParent,
  pendingDoneIds,
  wishlistItems = [],
  onAddWishlistItem,
  onToggleWishlistItem,
  onUpdateWishlistItem,
  onDeleteWishlistItem,
  onPushWishlistToToday,
  onOpenDailyDate,
}) => {
  const [inputs, setInputs] = useState<Record<string, string>>({});
  const [openMenu, setOpenMenu] = useState<{
    goalId: string;
    top?: number;
    bottom?: number;
    right: number;
  } | null>(null);
  const [openCoverPicker, setOpenCoverPicker] = useState<{
    goalId: string;
    top?: number;
    bottom?: number;
    left: number;
  } | null>(null);
  const [openAccentPicker, setOpenAccentPicker] = useState<{
    goalId: string;
    top?: number;
    bottom?: number;
    left: number;
  } | null>(null);
  const [editingGoalId, setEditingGoalId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState<string>('');
  const cancelEditRef = useRef<boolean>(false);
  const [msEditingId, setMsEditingId] = useState<string | null>(null);
  const [msEditingTitle, setMsEditingTitle] = useState<string>('');
  const msCancelEditRef = useRef<boolean>(false);
  const [editingBulletKey, setEditingBulletKey] = useState<string | null>(null);
  const [editingBulletText, setEditingBulletText] = useState<string>('');
  const bulletCancelEditRef = useRef<boolean>(false);
  const [bulletAddInputs, setBulletAddInputs] = useState<Record<string, string>>({});
  const [expandedSteps, setExpandedSteps] = useState<Record<string, boolean>>({});
  const [msInputs, setMsInputs] = useState<Record<string, string>>({});
  const [reviewOpen, setReviewOpen] = useState(false);
  const [visionOpen, setVisionOpen] = useState(true);
  const [momentGoalId, setMomentGoalId] = useState<string | null>(null);
  const [highlightedStepId, setHighlightedStepId] = useState<string | null>(null);
  const stepHighlightTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (stepHighlightTimerRef.current !== null) {
        window.clearTimeout(stepHighlightTimerRef.current);
      }
    };
  }, []);
  const [viewMode, setViewMode] = useState<GoalViewMode>('goals');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [inkStampedMs, setInkStampedMs] = useState<Record<string, number>>({});
  const prevMsDoneRef = useRef<Record<string, boolean> | null>(null);

  const [wishlistDraft, setWishlistDraft] = useState<string>('');
  const [wishlistBoughtOpen, setWishlistBoughtOpen] = useState<boolean>(false);
  const [editingWishlistId, setEditingWishlistId] = useState<string | null>(null);
  const [editingWishlistTitle, setEditingWishlistTitle] = useState<string>('');
  const wishlistCancelEditRef = useRef<boolean>(false);

  useEffect(() => {
    const byGoal = yearlyExtra?.byGoalId || {};
    const nextMap: Record<string, boolean> = {};
    const newlyDone: string[] = [];
    Object.values(byGoal).forEach((meta) => {
      (meta?.milestones || []).forEach((ms) => {
        const d = Boolean(ms.done);
        nextMap[ms.id] = d;
        if (prevMsDoneRef.current && !prevMsDoneRef.current[ms.id] && d) {
          newlyDone.push(ms.id);
        }
      });
    });
    prevMsDoneRef.current = nextMap;
    if (newlyDone.length > 0) {
      const stamp = Date.now();
      setInkStampedMs((prev) => {
        const updated = { ...prev };
        newlyDone.forEach((id) => {
          updated[id] = stamp;
        });
        return updated;
      });
    }
  }, [yearlyExtra]);

  useEffect(() => {
    if (jumpTarget?.kind !== 'year_goal' || !jumpTarget.id) return;
    setViewMode('goals');
    setSearchQuery('');
    const timer = window.setTimeout(() => {
      document.getElementById(`goal-${jumpTarget.id}`)?.scrollIntoView({
        behavior: 'smooth',
        block: 'center',
      });
    }, 70);
    return () => window.clearTimeout(timer);
  }, [jumpTarget]);

  useEffect(() => {
    if (!openMenu && !openCoverPicker && !openAccentPicker) return;
    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;
      if (
        !target.closest('[data-goal-menu-popover]') &&
        !target.closest('[data-goal-menu-trigger]')
      ) {
        setOpenMenu(null);
      }
      if (
        !target.closest('[data-goal-cover-popover]') &&
        !target.closest('[data-goal-cover-trigger]')
      ) {
        setOpenCoverPicker(null);
      }
      if (
        !target.closest('[data-goal-accent-popover]') &&
        !target.closest('[data-goal-accent-trigger]')
      ) {
        setOpenAccentPicker(null);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpenMenu(null);
        setOpenCoverPicker(null);
        setOpenAccentPicker(null);
      }
    };
    const onResize = () => {
      setOpenMenu(null);
      setOpenCoverPicker(null);
      setOpenAccentPicker(null);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', onResize);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('resize', onResize);
    };
  }, [openMenu, openCoverPicker, openAccentPicker]);

  const startEditGoal = (y: YearGoal) => {
    cancelEditRef.current = false;
    setEditingGoalId(y.id);
    setEditingTitle(y.t);
  };

  const commitEditGoal = (y: YearGoal) => {
    if (cancelEditRef.current) {
      cancelEditRef.current = false;
      return;
    }
    const raw = editingTitle.trim();
    if (raw) {
      const today = T0();
      const { cleanedText, detectedDueDate } = extractDetectedDueDate(raw, today);
      const nextTitle = cleanedText || raw;
      if (nextTitle !== y.t) {
        onRenameYearGoal(y.id, nextTitle);
      }
      if (detectedDueDate) {
        onUpdateYearGoalMeta(y.id, (prev) => ({
          ...prev,
          deadline: detectedDueDate,
          lastTouchedAt: today,
        }));
      }
    }
    setEditingGoalId(null);
    setEditingTitle('');
  };

  const startEditMilestone = (ms: YearMilestone) => {
    msCancelEditRef.current = false;
    setMsEditingId(ms.id);
    setMsEditingTitle(ms.text);
  };

  const commitEditMilestone = (goalId: string, ms: YearMilestone) => {
    if (msCancelEditRef.current) {
      msCancelEditRef.current = false;
      return;
    }
    const raw = msEditingTitle.trim();
    if (raw) {
      const today = T0();
      const { cleanedText, detectedDueDate } = extractDetectedDueDate(raw, today);
      const nextText = cleanedText || raw;
      if (nextText !== ms.text || detectedDueDate) {
        onUpdateYearGoalMeta(goalId, (prev) => ({
          ...prev,
          lastTouchedAt: today,
          milestones: prev.milestones.map((x) =>
            x.id === ms.id
              ? {
                  ...x,
                  text: nextText,
                  ...(detectedDueDate ? { dueDate: detectedDueDate } : {}),
                }
              : x
          ),
        }));
      }
    }
    setMsEditingId(null);
    setMsEditingTitle('');
  };

  const rebuildStepText = (shortTitle: string, bullets: string[]): string => {
    const cleanTitle = shortTitle.trim();
    const cleanBullets = bullets.map((b) => b.trim()).filter(Boolean);
    if (cleanBullets.length === 0) return cleanTitle;
    return `${cleanTitle} • ${cleanBullets.join(' • ')}`;
  };

  const currentMonth1 = new Date().getFullYear() === activeYear ? new Date().getMonth() + 1 : activeMonth;
  const yearGoalsForActive = store.years.filter((y) => getItemYear(y) === activeYear);
  const visionForActive = getVisionForYear(store, activeYear);

  const getMeta = (goalId: string): YearGoalMeta =>
    yearlyExtra.byGoalId[goalId] ?? emptyYearGoalMeta();

  const goalColorIndexMap = new Map<string, number>();
  let globalGoalOrder = 0;
  store.areas.forEach((areaItem) => {
    const inArea = yearGoalsForActive.filter(
      (g) => getArea(store.areas, g.area).id === areaItem.id
    );
    const activeG = inArea.filter((g) => getMeta(g.id).status !== 'paused');
    const pausedG = inArea.filter((g) => getMeta(g.id).status === 'paused');
    [...activeG, ...pausedG].forEach((g) => {
      goalColorIndexMap.set(g.id, globalGoalOrder++);
    });
  });

  const getGoalProgress = (y: YearGoal) =>
    calcYearGoalProgress(store, y, getMeta(y.id), activeYear, weeklyPlanningNotes);

  const getGoalPct = (y: YearGoal): number => getGoalProgress(y).pct;

  const submitAddGoal = (areaId: string) => {
    const val = (inputs[areaId] || '').trim();
    if (!val) return;
    const { cleanedText, detectedDueDate } = extractDetectedDueDate(val, T0());
    onAddYearGoal(areaId, cleanedText || val, detectedDueDate);
    setInputs((prev) => ({ ...prev, [areaId]: '' }));
  };

  const toggleGoalMenu = (goalId: string, btnEl: HTMLButtonElement) => {
    if (openMenu?.goalId === goalId) {
      setOpenMenu(null);
      return;
    }
    const rect = btnEl.getBoundingClientRect();
    const right = Math.max(8, window.innerWidth - rect.right);
    const openUp = rect.bottom + 340 > window.innerHeight && rect.top > 240;
    setOpenMenu({
      goalId,
      top: openUp ? undefined : rect.bottom + 6,
      bottom: openUp ? window.innerHeight - rect.top + 6 : undefined,
      right,
    });
  };

  const toggleCoverPicker = (goalId: string, triggerEl: HTMLElement) => {
    if (openCoverPicker?.goalId === goalId) {
      setOpenCoverPicker(null);
      return;
    }
    const rect = triggerEl.getBoundingClientRect();
    const popW = 264;
    const left = Math.max(8, Math.min(window.innerWidth - popW - 8, rect.left));
    const openUp = rect.bottom + 240 > window.innerHeight && rect.top > 220;
    setOpenCoverPicker({
      goalId,
      top: openUp ? undefined : rect.bottom + 6,
      bottom: openUp ? window.innerHeight - rect.top + 6 : undefined,
      left,
    });
  };

  const toggleAccentPicker = (goalId: string, triggerEl: HTMLElement) => {
    if (openAccentPicker?.goalId === goalId) {
      setOpenAccentPicker(null);
      return;
    }
    const rect = triggerEl.getBoundingClientRect();
    const popW = 224;
    const left = Math.max(8, Math.min(window.innerWidth - popW - 8, rect.left - 8));
    const openUp = rect.bottom + 110 > window.innerHeight && rect.top > 120;
    setOpenAccentPicker({
      goalId,
      top: openUp ? undefined : rect.bottom + 6,
      bottom: openUp ? window.innerHeight - rect.top + 6 : undefined,
      left,
    });
  };

  const renderGoalCard = (
    y: YearGoal,
    _a: StoreState['areas'][number],
    majorGoalsInArea: YearGoal[],
    isNested = false,
    colorIdx = 0,
    idPrefix = ''
  ) => {
    const meta = getMeta(y.id);
    const level: YearGoalLevel = getGoalLevel(meta);
    const isMinor = level === 'minor';
    const isDone = meta.status === 'done';
    const isPaused = meta.status === 'paused';
    const isMenuOpen = openMenu?.goalId === y.id;
    const isCoverOpen = openCoverPicker?.goalId === y.id;
    const isAccentOpen = openAccentPicker?.goalId === y.id;
    const paletteIdx = goalColorIndexMap.get(y.id) ?? colorIdx;
    const accentColor =
      meta.accentColor ||
      GOAL_ACCENT_PALETTE[paletteIdx % GOAL_ACCENT_PALETTE.length].hex;
    const accentDarkText = getAccentDarkText(accentColor);
    const msDoneCount = meta.milestones.filter((m) => m.done).length;
    const totalSteps = meta.milestones.length;
    const prog = getGoalProgress(y);
    const hasSteps = totalSteps > 0;
    const pct = hasSteps ? Math.round((msDoneCount / totalSteps) * 100) : prog.pct;
    const trackMode = prog.mode;
    const displayGoalTitle = y.t.replace(/\bELTS\b/g, 'IELTS');
    const activeGoalQuarters = meta.quarters || [];
    const parentCandidates = majorGoalsInArea.filter((g) => g.id !== y.id);
    const isEditing = editingGoalId === y.id;
    const today = T0();

    const linkedVisionImg =
      visionForActive.find((v) => v.linkedGoalId === y.id && v.img && v.img.trim())?.img || '';
    const displayCoverImg = meta.coverImage || linkedVisionImg;
    const visionImgChoices = visionForActive.filter((v) => v.img && v.img.trim());

    const submitAddActionStep = (pushToMonthToo = false) => {
      const text = (msInputs[y.id] || '').trim();
      if (!text) {
        if (pushToMonthToo) {
          const nextStep = meta.milestones.find((x) => !x.done) || meta.milestones[0];
          if (nextStep) {
            const nextDueParsed = extractMonthFromDueDate(nextStep.dueDate, activeMonth, activeYear);
            const targetM = nextDueParsed.month;
            const targetY = nextDueParsed.year;
            onPushMilestoneToMonthly(nextStep.text, y.id, targetM, targetY, nextStep.id);
            onUpdateYearGoalMeta(y.id, (prev) => ({
              ...prev,
              lastTouchedAt: today,
              milestones: prev.milestones.map((x) =>
                x.id === nextStep.id ? { ...x, pushedMonth: targetM } : x
              ),
            }));
          }
        }
        return;
      }
      const newId = uid();
      const qInit: QuarterKey = activeGoalQuarters[0] ?? 'Q1';
      const { cleanedText, detectedDueDate } = extractDetectedDueDate(text, today);
      const finalStepText = cleanedText || text;
      const resolvedPushTarget = detectedDueDate
        ? extractMonthFromDueDate(detectedDueDate, activeMonth, activeYear)
        : { month: activeMonth, year: activeYear, hasDueDate: false };
      onUpdateYearGoalMeta(y.id, (prev) => ({
        ...prev,
        lastTouchedAt: today,
        milestones: [
          ...prev.milestones,
          {
            id: newId,
            quarter: qInit,
            quarters: activeGoalQuarters.length ? [...activeGoalQuarters] : [],
            text: finalStepText,
            done: false,
            syncId: newId,
            isActionStep: true,
            ...(detectedDueDate ? { dueDate: detectedDueDate } : {}),
            ...(pushToMonthToo ? { pushedMonth: resolvedPushTarget.month } : {}),
          },
        ],
      }));
      if (pushToMonthToo) {
        onPushMilestoneToMonthly(
          finalStepText,
          y.id,
          resolvedPushTarget.month,
          resolvedPushTarget.year,
          newId
        );
      }
      setMsInputs((prev) => ({ ...prev, [y.id]: '' }));
    };

    const progressRatioText = hasSteps
      ? `${msDoneCount}/${totalSteps} · ${pct}%`
      : trackMode === 'counter' || trackMode === 'habit'
        ? `${prog.label} · ${pct}%`
        : `${msDoneCount}/${totalSteps} · ${pct}%`;

    const isHighlighted = highlightedGoalId === y.id;
    const nearestOpenMilestone = meta.milestones.find((m) => !m.done);
    const goalMoments = meta.moments || [];
    const hasProgressForMoment = pct > 0 || isDone || goalMoments.length > 0;

    const shortAreaLabel = getShortAreaTabLabel(_a.n);

    return (
      <div
        id={`${idPrefix}goal-${y.id}`}
        key={`${idPrefix}${y.id}`}
        style={
          {
            marginTop: '28px',
            '--goal-accent': accentColor,
            borderRadius: '4px 14px 14px 4px',
            boxShadow: '0 2px 10px rgba(31, 41, 55, 0.04)',
          } as React.CSSProperties
        }
        className={`relative group/goal goal-paper-tint rounded-[14px] transition-all duration-300 notebook-goal-lift overflow-visible min-w-0 ${
          pct === 100 ? 'goal-card-100-blush' : ''
        } ${
          isHighlighted ? 'ring-2 ring-[#6488B4]/45 dark:ring-[#7CA0CC]/45' : ''
        } ${
          isMinor && isNested ? 'ml-4 sm:ml-6' : ''
        } ${isPaused ? 'opacity-65' : ''}`}
      >
        <span
          aria-hidden="true"
          style={{
            position: 'absolute',
            top: '-22px',
            left: '16px',
            height: '22px',
            padding: '0 10px',
            borderRadius: '7px 7px 0 0',
            fontSize: '11.5px',
            fontWeight: 500,
            letterSpacing: '0.02em',
            display: 'inline-flex',
            alignItems: 'center',
            pointerEvents: 'none',
            backgroundColor: '#FFFFFF',
            backgroundImage: `linear-gradient(${hexToRgba(accentColor, 0.14)}, ${hexToRgba(accentColor, 0.14)})`,
            borderTop: '1px solid #E5DFD3',
            borderLeft: '1px solid #E5DFD3',
            borderRight: '1px solid #E5DFD3',
            borderBottom: 'none',
            color: '#475569',
            lineHeight: 1,
            boxShadow: 'inset 0 1px 0 rgba(255, 255, 255, 0.65)',
            zIndex: 1,
          }}
          className="dark:!bg-[#21262E] dark:!bg-none dark:!border-[#333B47] dark:!text-[#CBD5E1]"
        >
          {shortAreaLabel}
          <span
            aria-hidden="true"
            style={{
              color: '#B9B0A2',
              marginLeft: '4px',
              opacity: 0.7,
            }}
          >
            ·
          </span>
        </span>
        {/* Top Header: Title row + compact secondary row (+ Hạn beside progress & 0/0 · 0%) */}
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: '8px',
            padding: '11px 14px',
            backgroundColor: hexToRgba(accentColor, 0.08),
            borderBottom: `1px solid ${hexToRgba(accentColor, 0.16)}`,
            borderTopRightRadius: '13px',
            borderTopLeftRadius: '10px',
          }}
          className="min-w-0"
        >
          {/* Row 1: Cover + Checkbox + Accent Dot + Title + Menu */}
          <div className="flex items-start gap-2 min-w-0 w-full">
            {displayCoverImg && (
              <button
                type="button"
                data-goal-cover-trigger={y.id}
                onClick={(e) => toggleCoverPicker(y.id, e.currentTarget)}
                title="Đổi ảnh bìa mục tiêu"
                aria-label="Đổi ảnh bìa mục tiêu"
                style={{
                  width: '40px',
                  height: '40px',
                  borderRadius: '10px',
                  flexShrink: 0,
                }}
                className="overflow-hidden relative group cursor-pointer flex items-center justify-center transition border border-[#E2E5EA] dark:border-[#333B47] bg-[#EEF2F6] dark:bg-[#2A323D]"
              >
                <img
                  src={displayCoverImg}
                  alt={displayGoalTitle}
                  loading="lazy"
                  referrerPolicy="no-referrer"
                  style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                  className="block group-hover:scale-[1.04] transition-transform duration-300"
                />
              </button>
            )}

            <input
              type="checkbox"
              checked={isDone}
              onChange={() => {
                onUpdateYearGoalMeta(y.id, (prev) => ({
                  ...prev,
                  status: prev.status === 'done' ? 'active' : 'done',
                  lastTouchedAt: today,
                }));
              }}
              style={{ accentColor }}
              className="cursor-pointer shrink-0 w-4 h-4 mt-1.5"
              title={isDone ? 'Đánh dấu đang chạy' : 'Đánh dấu hoàn thành'}
              aria-label={isDone ? 'Đánh dấu đang chạy' : 'Đánh dấu hoàn thành'}
            />
            <button
              type="button"
              data-goal-accent-trigger={y.id}
              onClick={(e) => toggleAccentPicker(y.id, e.currentTarget)}
              aria-label="Đổi màu nhấn cho mục tiêu"
              style={{ backgroundColor: accentColor }}
              className="w-3.5 h-3.5 rounded-full shrink-0 mt-2 cursor-pointer ring-2 ring-white dark:ring-[#21262E] shadow-xs hover:scale-115 transition-transform"
            />

            <div className="flex-1 min-w-0">
              {isEditing ? (
                <input
                  type="text"
                  autoFocus
                  value={editingTitle}
                  onChange={(e) => setEditingTitle(e.target.value)}
                  onClick={(e) => e.stopPropagation()}
                  onFocus={(e) => e.currentTarget.select()}
                  onBlur={() => commitEditGoal(y)}
                  onKeyDown={(e) => {
                    e.stopPropagation();
                    if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                      e.preventDefault();
                      commitEditGoal(y);
                    } else if (e.key === 'Escape') {
                      e.preventDefault();
                      cancelEditRef.current = true;
                      setEditingGoalId(null);
                      setEditingTitle('');
                    }
                  }}
                  className="inp w-full min-w-0 !py-0.5 !px-1.5 border-[#6488B4] goal-card-title bg-white dark:bg-[#21262E]"
                  aria-label="Sửa tên mục tiêu năm"
                />
              ) : (
                <button
                  type="button"
                  onClick={() => startEditGoal(y)}
                  title={displayGoalTitle}
                  style={{ '--goal-accent': accentColor } as React.CSSProperties}
                  className={`goal-card-title relative inline-block text-left hover:opacity-80 cursor-pointer max-w-full min-w-0 group/titl ${
                    isDone
                      ? 'line-through text-[#526071] dark:text-[#A0AEC0]'
                      : 'text-[#1E2530] dark:text-[#F3F4F6]'
                  }`}
                >
                  {displayGoalTitle}
                  <span
                    aria-hidden="true"
                    style={{
                      position: 'absolute',
                      left: 0,
                      right: 0,
                      bottom: '-2px',
                      height: '1.5px',
                      backgroundColor: 'var(--goal-accent, #6488B4)',
                      opacity: 0.45,
                      transform: 'scaleX(0)',
                      transformOrigin: 'left center',
                      transition: 'transform 0.3s ease',
                      pointerEvents: 'none',
                    }}
                    className="group-hover/titl:scale-x-100"
                  />
                </button>
              )}
            </div>

            <button
              type="button"
              data-goal-menu-trigger={y.id}
              onClick={(e) => toggleGoalMenu(y.id, e.currentTarget)}
              className={`w-7 h-7 rounded-md flex items-center justify-center cursor-pointer shrink-0 transition text-base leading-none ${
                isMenuOpen
                  ? 'bg-white/80 dark:bg-[#2A323D] text-[#111827] dark:text-[#F3F4F6]'
                  : 'text-[#526071] dark:text-[#A0AEC0] hover:text-[#111827] dark:hover:text-[#F3F4F6] hover:bg-white/70 dark:hover:bg-[#2A323D]'
              }`}
              title="Tùy chọn mục tiêu"
              aria-label="Tùy chọn mục tiêu"
            >
              ⋯
            </button>
          </div>

          {/* Row 2: Compact sub-row (+ Hạn chip beside slim progress bar + 0/0 · 0% counter) */}
          <div className="flex items-center justify-between gap-[8px] flex-wrap w-full min-w-0">
            <div className="flex items-center gap-[8px] flex-wrap min-w-0">
              <InlineDueDateChip
                value={meta.deadline || undefined}
                activeYear={activeYear}
                title="Đặt hoặc sửa hạn hoàn thành mục tiêu"
                buttonClassName={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11.5px] tabular-nums cursor-pointer transition shrink-0 ${
                  meta.deadline
                    ? 'bg-[#E6EEF7] text-[#3E5A7E] dark:bg-[#7CA0CC]/20 dark:text-[#9EC0E2] font-medium'
                    : 'bg-[#EEF2F6]/80 dark:bg-[#2A323D]/80 text-[#526071] dark:text-[#A0AEC0] hover:text-[#1F2937]'
                }`}
                formattedDisplay={
                  <span className="inline-flex items-center gap-1">
                    <Calendar className="w-3.5 h-3.5 shrink-0" />
                    <span
                      style={{
                        background: `linear-gradient(to bottom, transparent 52%, ${hexToRgba(accentColor, 0.16)} 52%)`,
                        padding: '1px 4px',
                        borderRadius: '3px',
                      }}
                    >
                      {dm(meta.deadline)}
                    </span>
                  </span>
                }
                placeholderLabel={
                  <span className="inline-flex items-center gap-1">
                    <Calendar className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      + <span style={{ color: '#8E8579' }}>Hạn</span>
                    </span>
                  </span>
                }
                onChange={(nextDate) =>
                  onUpdateYearGoalMeta(y.id, (prev) => ({
                    ...prev,
                    deadline: nextDate,
                    lastTouchedAt: today,
                  }))
                }
              />

              {trackMode === 'counter' && (
                <button
                  type="button"
                  onClick={() =>
                    onUpdateYearGoalMeta(y.id, (prev) => ({
                      ...prev,
                      trackingMode: 'counter',
                      metricCurrent:
                        (typeof prev.metricCurrent === 'number' && Number.isFinite(prev.metricCurrent)
                          ? prev.metricCurrent
                          : 0) + 1,
                      lastTouchedAt: today,
                    }))
                  }
                  title="Cộng nhanh +1 vào tiến độ số lượng"
                  className="px-2 py-0.5 rounded-md border border-[#E2E5EA] dark:border-[#333B47] bg-[#EEF2F6] dark:bg-[#2A323D] text-[11.5px] font-semibold text-[#1F2937] dark:text-[#E5E7EB] hover:border-[#6488B4] hover:text-[#6488B4] cursor-pointer tabular-nums leading-tight shrink-0"
                >
                  +1
                </button>
              )}

              {prog.isStale14d && (
                <span className="text-[11.5px] text-[#8A94A3] shrink-0">
                  14 ngày chưa chạm
                </span>
              )}
            </div>

            <div className="flex items-center gap-[8px] flex-1 min-w-[120px] justify-end">
              <div className="relative flex-1 min-w-[56px] max-w-[120px]">
                <SegmentedProgressBar
                  pct={pct}
                  segments={10}
                  heightClass="h-1.5"
                  colorHex={accentColor}
                />
                {(() => {
                  const dueIso = meta.deadline ? toIsoDateValue(meta.deadline, activeYear) : '';
                  if (!dueIso || !/^\d{4}-\d{2}-\d{2}$/.test(dueIso)) return null;
                  const dueYear = dueIso.slice(0, 4);
                  const startIso = `${dueYear}-01-01`;
                  const totalDays = dayDiff(startIso, dueIso);
                  if (totalDays <= 0) return null;
                  const elapsedDays = dayDiff(startIso, today);
                  const timeRatio = Math.max(0, Math.min(100, (elapsedDays / totalDays) * 100));
                  return (
                    <span
                      title="Mốc thời gian hôm nay"
                      aria-hidden="true"
                      style={{
                        position: 'absolute',
                        top: '-2px',
                        bottom: '-2px',
                        left: `${timeRatio}%`,
                        width: '1.5px',
                        backgroundColor: '#334155',
                        opacity: 0.65,
                        borderRadius: '1px',
                        pointerEvents: 'none',
                        zIndex: 2,
                      }}
                    />
                  );
                })()}
              </div>
              <span
                style={{
                  textDecoration: 'underline dotted #CFC7B9',
                  textUnderlineOffset: '3px',
                }}
                className="text-[12px] font-semibold text-[#566170] dark:text-[#CBD5E1] tabular-nums whitespace-nowrap shrink-0"
              >
                {progressRatioText}
              </span>
            </div>
          </div>
        </div>

        {/* Milestone journey trail strip (1.5px) for cards with 2+ ACTION PLAN steps */}
        {meta.milestones.length >= 2 && (() => {
          const orderedMilestones = [...meta.milestones]
            .map((ms, originalIndex) => {
              const iso = ms.dueDate ? toIsoDateValue(ms.dueDate, activeYear) : '';
              return { ms, originalIndex, iso };
            })
            .sort((a, b) => {
              if (a.iso && b.iso) return a.iso.localeCompare(b.iso) || a.originalIndex - b.originalIndex;
              if (a.iso) return -1;
              if (b.iso) return 1;
              return a.originalIndex - b.originalIndex;
            })
            .map((x) => x.ms);
          const firstIncompleteId = orderedMilestones.find((m) => !m.done)?.id;

          return (
            <div
              className="px-4 pt-3 flex items-center"
              style={{ height: '24px' }}
              aria-label="Dải hành trình các mốc"
            >
              {orderedMilestones.map((ms, idx) => {
                const prevDone = idx > 0 ? Boolean(orderedMilestones[idx - 1].done) : false;
                const parsedDue = extractMonthFromDueDate(ms.dueDate, activeMonth, activeYear);
                const isActive =
                  !ms.done &&
                  (ms.id === firstIncompleteId ||
                    (parsedDue.hasDueDate && parsedDue.month === currentMonth1));
                const shortTitle = (
                  parseStepContent(ms.text).shortTitle || ms.text
                )
                  .replace(/\s*\(\s*\)\s*/g, ' ')
                  .trim();
                const dueLabel = ms.dueDate ? dm(ms.dueDate) : '';
                const tipText = dueLabel ? `${shortTitle} · ${dueLabel}` : shortTitle;

                return (
                  <React.Fragment key={ms.id}>
                    {idx > 0 && (
                      <span
                        className="flex-1 min-w-[10px] transition-colors"
                        style={{
                          height: '1.5px',
                          backgroundColor: prevDone ? accentColor : '#E2E5EA',
                        }}
                      />
                    )}
                    <button
                      type="button"
                      title={tipText}
                      aria-label={tipText}
                      onClick={() => {
                        setHighlightedStepId(ms.id);
                        if (stepHighlightTimerRef.current !== null) {
                          window.clearTimeout(stepHighlightTimerRef.current);
                        }
                        stepHighlightTimerRef.current = window.setTimeout(() => {
                          setHighlightedStepId((prev) => (prev === ms.id ? null : prev));
                        }, 1600);
                        document
                          .getElementById(`goal-step-${ms.id}`)
                          ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                      }}
                      className="relative inline-flex items-center justify-center rounded-full shrink-0 cursor-pointer transition-transform hover:scale-125 focus:outline-none"
                      style={
                        ms.done
                          ? {
                              width: '7px',
                              height: '7px',
                              backgroundColor: accentColor,
                            }
                          : isActive
                            ? {
                                width: '8px',
                                height: '8px',
                                backgroundColor: '#FFFFFF',
                                border: `2px solid ${accentColor}`,
                                boxShadow: `0 0 0 3px ${hexToRgba(accentColor, 0.18)}`,
                              }
                            : {
                                width: '7px',
                                height: '7px',
                                backgroundColor: '#E2E5EA',
                              }
                      }
                    >
                      {!ms.done && isActive && (
                        <span
                          aria-hidden="true"
                          style={{
                            width: '3px',
                            height: '3px',
                            borderRadius: '999px',
                            background: accentColor || '#6488B4',
                            pointerEvents: 'none',
                          }}
                        />
                      )}
                    </button>
                  </React.Fragment>
                );
              })}
            </div>
          );
        })()}

        {/* Bottom Body: ACTION PLAN vertical stack + quick-add bar */}
        <div className="px-3 pb-3">
        {meta.milestones.length > 0 && (
          <div className="goals-action-plan-grid min-w-0 notebook-dot-grid rounded-[12px] p-2">
            {meta.milestones.map((ms) => {
              const isMsEditing = msEditingId === ms.id;
              const isPinnedFocus =
                activeFocusTask?.sourceType === 'goal_step' && activeFocusTask?.id === ms.id;
              const pomoCount = ms.pomodoroCount || 0;
              const parsed = parseStepContent(ms.text);
              const hasBullets = parsed.bullets.length > 0;
              const isExpanded = Boolean(expandedSteps[ms.id]);
              const parsedDue = extractMonthFromDueDate(ms.dueDate, activeMonth, activeYear);
              const targetMonth = parsedDue.month;
              const targetYear = parsedDue.year;
              const isPushedToTarget = ms.pushedMonth === targetMonth;
              const isActiveStep =
                !ms.done &&
                (targetMonth === currentMonth1 || ms.id === nearestOpenMilestone?.id);
              const msDueIso = ms.dueDate ? toIsoDateValue(ms.dueDate, activeYear) : '';
              const isFarDue = !ms.done && Boolean(msDueIso) && dayDiff(today, msDueIso) > 90;
              const tileBorderColor = isFarDue ? 'rgba(220, 226, 234, 0.65)' : '#DCE2EA';

              return (
                <div
                  key={ms.id}
                  id={`goal-step-${ms.id}`}
                  style={{
                    position: 'relative',
                    height: 'auto',
                    overflow: 'visible',
                    ...(highlightedStepId === ms.id
                      ? {
                          backgroundColor: '#FFFFFF',
                          backgroundImage: `linear-gradient(${hexToRgba(accentColor, 0.1)}, ${hexToRgba(accentColor, 0.1)})`,
                          border: `1.5px solid ${accentColor}`,
                          boxShadow: `0 0 0 3px ${hexToRgba(accentColor, 0.18)}`,
                        }
                      : ms.done
                        ? {
                            backgroundColor: '#F4F6F8',
                            border: '1px solid #DCE2EA',
                          }
                        : isActiveStep
                          ? {
                              backgroundColor: '#FFFFFF',
                              backgroundImage: `linear-gradient(${hexToRgba(accentColor, 0.06)}, ${hexToRgba(accentColor, 0.06)})`,
                              border: `1px solid ${tileBorderColor}`,
                              borderLeft: `3px solid ${accentColor}`,
                            }
                          : {
                              backgroundColor: '#FFFFFF',
                              border: `1px solid ${tileBorderColor}`,
                            }),
                  }}
                  className={`group relative flex flex-col justify-between gap-2 px-3 py-2.5 rounded-[10px] min-w-0 transition hover:shadow-xs ${
                    ms.done
                      ? 'dark:!bg-[#181C22]/70 dark:!border-[#2E3642]'
                      : isActiveStep
                        ? 'dark:!bg-[#1F2733] dark:!bg-none dark:!border-[#364152]'
                        : 'dark:!bg-[#21262E] dark:!bg-none dark:!border-[#333B47]'
                  }`}
                >
                  {targetMonth === 7 && (
                    <>
                      <span
                        aria-hidden="true"
                        className="july-ticket-notch"
                        style={{ left: '-6px' }}
                      />
                      <span
                        aria-hidden="true"
                        className="july-ticket-notch"
                        style={{ right: '-6px' }}
                      />
                    </>
                  )}
                  {hasBullets && (
                    <span
                      aria-hidden="true"
                      style={{
                        position: 'absolute',
                        top: '8px',
                        right: '8px',
                        width: '4px',
                        height: '4px',
                        borderRadius: '999px',
                        background: '#C8AE7E',
                        opacity: 0.85,
                        pointerEvents: 'none',
                      }}
                    />
                  )}
                  {/* Step Top: circular checkbox + shortTitle (max 2 lines) + hover delete */}
                  <div className="flex items-start gap-2 min-w-0">
                    <button
                      type="button"
                      onClick={() => {
                        onUpdateYearGoalMeta(y.id, (prev) => ({
                          ...prev,
                          lastTouchedAt: today,
                          milestones: prev.milestones.map((x) => {
                            if (x.id !== ms.id) return x;
                            const nextDone = !x.done;
                            return {
                              ...x,
                              done: nextDone,
                              doneMonth: nextDone ? currentMonth1 : undefined,
                              ...(Array.isArray(x.subtasks) && x.subtasks.length > 0
                                ? {
                                    subtasks: x.subtasks.map((st) => ({
                                      ...st,
                                      done: nextDone,
                                    })),
                                  }
                                : {}),
                            };
                          }),
                        }));
                      }}
                      title={ms.done ? 'Bỏ hoàn thành bước' : 'Đánh dấu hoàn thành bước'}
                      aria-label={ms.done ? 'Bỏ hoàn thành bước' : 'Đánh dấu hoàn thành bước'}
                      style={
                        ms.done
                          ? { backgroundColor: accentColor, borderColor: accentColor }
                          : undefined
                      }
                      className={`mt-0.5 w-4 h-4 rounded-full border flex items-center justify-center shrink-0 cursor-pointer transition ${
                        ms.done
                          ? 'text-white'
                          : 'bg-white dark:bg-[#21262E] border-[#CBD5E1] dark:border-[#475569] hover:border-[#6488B4]'
                      }`}
                    >
                      {ms.done && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                    </button>

                    {isMsEditing ? (
                      <input
                        type="text"
                        autoFocus
                        value={msEditingTitle}
                        onChange={(e) => setMsEditingTitle(e.target.value)}
                        onClick={(e) => e.stopPropagation()}
                        onFocus={(e) => e.currentTarget.select()}
                        onBlur={() => commitEditMilestone(y.id, ms)}
                        onKeyDown={(e) => {
                          e.stopPropagation();
                          if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                            e.preventDefault();
                            commitEditMilestone(y.id, ms);
                          } else if (e.key === 'Backspace' && msEditingTitle.trim() === '') {
                            e.preventDefault();
                            msCancelEditRef.current = true;
                            setMsEditingId(null);
                            setMsEditingTitle('');
                            onUpdateYearGoalMeta(y.id, (prev) => ({
                              ...prev,
                              milestones: prev.milestones.filter((x) => x.id !== ms.id),
                            }));
                          } else if (e.key === 'Escape') {
                            e.preventDefault();
                            msCancelEditRef.current = true;
                            setMsEditingId(null);
                            setMsEditingTitle('');
                          }
                        }}
                        className="inp flex-1 min-w-0 !py-0.5 !px-1.5 !text-[13.5px] border-[#6488B4] bg-white dark:bg-[#21262E]"
                      />
                    ) : (
                      <button
                        type="button"
                        onClick={() => startEditMilestone(ms)}
                        title={ms.text}
                        className={`flex-1 min-w-0 text-left text-[13.5px] leading-[1.45] cursor-pointer hover:opacity-80 whitespace-normal break-words ${
                          ms.done
                            ? 'line-through font-normal text-[#8E8579] dark:text-[#94A3B8]'
                            : 'action-step-short-title font-semibold text-[#1E2530] dark:text-[#F1F5F9]'
                        }`}
                      >
                        {parsed.shortTitle}
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        onUpdateYearGoalMeta(y.id, (prev) => ({
                          ...prev,
                          milestones: prev.milestones.filter((x) => x.id !== ms.id),
                        }));
                      }}
                      className="opacity-0 group-hover:opacity-100 focus:opacity-100 text-[#526071] hover:text-rose-500 px-0.5 shrink-0 cursor-pointer transition-opacity font-bold text-base leading-none"
                      title="Xóa bước hành động"
                      aria-label="Xóa bước hành động"
                    >
                      ×
                    </button>
                  </div>

                  {/* Step Bottom Row: date chip + T{month} -> + Chi tiết ▾ */}
                  <div
                    style={
                      ms.done
                        ? {
                            borderTop: '1px dashed #D8D0C3',
                          }
                        : undefined
                    }
                    className={`relative flex items-center justify-between gap-1.5 pt-1.5 flex-wrap ${
                      ms.done
                        ? '-mx-3 px-3 dark:!border-t-[#475264]'
                        : 'border-t border-[#E2E5EA]/60 dark:border-[#333B47]/60'
                    }`}
                  >
                    {ms.done && (
                      <>
                        <span
                          aria-hidden="true"
                          style={{
                            position: 'absolute',
                            top: '-3.5px',
                            left: '-3px',
                            width: '6px',
                            height: '6px',
                            borderRadius: '999px',
                            background: '#FAF8F3',
                            pointerEvents: 'none',
                          }}
                          className="dark:!bg-[#1D222A]"
                        />
                        <span
                          aria-hidden="true"
                          style={{
                            position: 'absolute',
                            top: '-3.5px',
                            right: '-3px',
                            width: '6px',
                            height: '6px',
                            borderRadius: '999px',
                            background: '#FAF8F3',
                            pointerEvents: 'none',
                          }}
                          className="dark:!bg-[#1D222A]"
                        />
                      </>
                    )}
                    <div className="flex items-center gap-1 min-w-0">
                      <InlineDueDateChip
                        value={ms.dueDate || undefined}
                        activeYear={activeYear}
                        title="Chọn hoặc sửa hạn ngày cho bước này"
                        buttonClassName={`px-2 py-0.5 rounded text-[12px] font-medium tabular-nums shrink-0 cursor-pointer transition ${
                          ms.dueDate
                            ? 'bg-[#EEF2F6] text-[#334155] dark:bg-[#2A323D] dark:text-[#E2E8F0]'
                            : 'bg-[#EEF2F6] dark:bg-[#2A323D] text-[#334155] dark:text-[#CBD5E1] hover:opacity-85'
                        }`}
                        formattedDisplay={renderDdMm(ms.dueDate)}
                        placeholderLabel={
                          <>
                            + <span style={{ color: '#8E8579' }}>Hạn</span>
                          </>
                        }
                        onChange={(nextDate) =>
                          onUpdateYearGoalMeta(y.id, (prev) => ({
                            ...prev,
                            lastTouchedAt: today,
                            milestones: prev.milestones.map((x) =>
                              x.id === ms.id ? { ...x, dueDate: nextDate } : x
                            ),
                          }))
                        }
                      />

                      {onPinFocusTask && !isMsEditing && (
                        <button
                          type="button"
                          onClick={() =>
                            onPinFocusTask({
                              sourceType: 'goal_step',
                              id: ms.id,
                              parentId: y.id,
                              yearKey: String(activeYear),
                              title: parsed.shortTitle || ms.text,
                            })
                          }
                          title={isPinnedFocus ? 'Bỏ ghim 25:00' : 'Ghim 25:00'}
                          aria-label="Ghim vào bộ đếm 25:00"
                          className={`p-1 rounded shrink-0 cursor-pointer transition ${
                            isPinnedFocus
                              ? 'text-[#6488B4] dark:text-[#7CA0CC] bg-[#E6EEF7] dark:bg-[#7CA0CC]/20 opacity-100'
                              : 'text-[#526071] dark:text-[#A0AEC0] hover:text-[#6488B4] md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100'
                          }`}
                        >
                          <Clock className="w-3.5 h-3.5" />
                        </button>
                      )}

                      {ms.done && (
                        <span
                          key={inkStampedMs[ms.id] ? `stamp-${inkStampedMs[ms.id]}` : 'done'}
                          style={{ borderColor: accentColor, color: accentDarkText }}
                          className={`inline-flex items-center px-2 py-0.5 rounded-full border text-[11.5px] font-semibold leading-tight whitespace-nowrap shrink-0 bg-white dark:bg-[#21262E] ${
                            inkStampedMs[ms.id] ? 'ink-stamp' : ''
                          }`}
                        >
                          ✓ Xong
                        </span>
                      )}

                      {pomoCount > 0 && (
                        <span
                          className="inline-flex items-center px-2 py-0.5 rounded-[5px] bg-[#EEF2F6] dark:bg-[#2A323D] text-[#526071] dark:text-[#A0AEC0] text-[11.5px] font-medium tabular-nums whitespace-nowrap shrink-0"
                        >
                          {pomoCount}p
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1 shrink-0 ml-auto">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setExpandedSteps((prev) => ({
                            ...prev,
                            [ms.id]: !prev[ms.id],
                          }));
                        }}
                        className={`px-2 py-0.5 rounded text-[11.5px] cursor-pointer transition shrink-0 ${
                          isExpanded
                            ? 'bg-[#DCE7F3] text-[#284A70] font-semibold dark:bg-[#7CA0CC]/25 dark:text-[#DCE8F5]'
                            : 'bg-[#EEF2F6] dark:bg-[#2A323D] text-[#526071] dark:text-[#A0AEC0] font-medium hover:text-[#284A70]'
                        }`}
                      >
                        {isExpanded ? 'Thu gọn ▴' : 'Chi tiết ▾'}
                      </button>
                    </div>
                  </div>

                  {/* In-flow collapsible details drawer inside this tile (no overlap with tiles below) */}
                  {isExpanded && (
                    <div
                      onClick={(e) => e.stopPropagation()}
                      style={{ background: '#FBF8F1', height: 'auto', overflow: 'visible' }}
                      className="relative mt-1.5 w-full rounded-[10px] dark:!bg-[#1A1F26] border border-[#E2E5EA] dark:border-[#333B47] px-3 py-2.5 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11.5px] font-bold uppercase tracking-wider text-[#526071] dark:text-[#A0AEC0]">
                          Chi tiết bước
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedSteps((prev) => ({ ...prev, [ms.id]: false }))
                          }
                          className="text-[#8A94A3] hover:text-[#1F2937] dark:hover:text-[#F3F4F6] text-base cursor-pointer leading-none"
                        >
                          ×
                        </button>
                      </div>
                      {parsed.bullets.length > 0 && (
                        <ul className="reading-measure space-y-1.5 text-[13.5px] leading-[1.6] text-[#526071] dark:text-[#CBD5E1]">
                        {parsed.bullets.map((b, bi) => {
                          const bKey = `${ms.id}:${bi}`;
                          const isBulletEditing = editingBulletKey === bKey;
                          const commitBullet = (nextRaw: string) => {
                            if (bulletCancelEditRef.current) {
                              bulletCancelEditRef.current = false;
                              return;
                            }
                            const trimmed = nextRaw.trim();
                            if (!trimmed) {
                              const nextBullets = parsed.bullets.filter((_, idx) => idx !== bi);
                              onUpdateYearGoalMeta(y.id, (prev) => ({
                                ...prev,
                                lastTouchedAt: today,
                                milestones: prev.milestones.map((x) =>
                                  x.id === ms.id
                                    ? { ...x, text: rebuildStepText(parsed.shortTitle || ms.text, nextBullets) }
                                    : x
                                ),
                              }));
                            } else {
                              const { cleanedText, detectedDueDate } = extractDetectedDueDate(trimmed, today);
                              const finalBullet = cleanedText || trimmed;
                              const nextBullets = parsed.bullets.map((oldB, idx) =>
                                idx === bi ? finalBullet : oldB
                              );
                              onUpdateYearGoalMeta(y.id, (prev) => ({
                                ...prev,
                                lastTouchedAt: today,
                                milestones: prev.milestones.map((x) =>
                                  x.id === ms.id
                                    ? {
                                        ...x,
                                        text: rebuildStepText(parsed.shortTitle || ms.text, nextBullets),
                                        ...(detectedDueDate ? { dueDate: detectedDueDate } : {}),
                                      }
                                    : x
                                ),
                              }));
                            }
                            setEditingBulletKey(null);
                            setEditingBulletText('');
                          };

                          return (
                            <li key={bi} className="group/bullet flex items-start gap-2 break-words">
                              <span
                                style={{ color: accentColor, fontSize: '11.5px', opacity: 0.85 }}
                                className="shrink-0 leading-snug select-none"
                              >
                                ◊
                              </span>
                              {isBulletEditing ? (
                                <input
                                  type="text"
                                  autoFocus
                                  value={editingBulletText}
                                  onChange={(e) => setEditingBulletText(e.target.value)}
                                  onClick={(e) => e.stopPropagation()}
                                  onFocus={(e) => e.currentTarget.select()}
                                  onBlur={() => commitBullet(editingBulletText)}
                                  onKeyDown={(e) => {
                                    e.stopPropagation();
                                    if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                                      e.preventDefault();
                                      commitBullet(editingBulletText);
                                    } else if (e.key === 'Escape') {
                                      e.preventDefault();
                                      bulletCancelEditRef.current = true;
                                      setEditingBulletKey(null);
                                      setEditingBulletText('');
                                    }
                                  }}
                                  className="inp flex-1 min-w-0 !py-0.5 !px-1.5 !text-[13px] bg-white dark:bg-[#181C22] border-[#6488B4]"
                                />
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => {
                                    bulletCancelEditRef.current = false;
                                    setEditingBulletKey(bKey);
                                    setEditingBulletText(b);
                                  }}
                                  title="Bấm để sửa chi tiết"
                                  className="flex-1 min-w-0 text-left cursor-pointer hover:text-[#1E2530] dark:hover:text-[#F3F4F6] break-words"
                                >
                                  {b}
                                </button>
                              )}
                            </li>
                          );
                        })}
                        </ul>
                      )}
                      <input
                        type="text"
                        value={bulletAddInputs[ms.id] || ''}
                        placeholder="+ Thêm chi tiết (tự nhận hạn DD/MM), Enter…"
                        onChange={(e) =>
                          setBulletAddInputs((prev) => ({
                            ...prev,
                            [ms.id]: e.target.value,
                          }))
                        }
                        onClick={(e) => e.stopPropagation()}
                        onKeyDown={(e) => {
                          e.stopPropagation();
                          if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                            e.preventDefault();
                            const raw = (bulletAddInputs[ms.id] || '').trim();
                            if (!raw) return;
                            const { cleanedText, detectedDueDate } = extractDetectedDueDate(raw, today);
                            const nextBullets = [...parsed.bullets, cleanedText || raw];
                            onUpdateYearGoalMeta(y.id, (prev) => ({
                              ...prev,
                              lastTouchedAt: today,
                              milestones: prev.milestones.map((x) =>
                                x.id === ms.id
                                  ? {
                                      ...x,
                                      text: rebuildStepText(parsed.shortTitle || ms.text, nextBullets),
                                      ...(detectedDueDate ? { dueDate: detectedDueDate } : {}),
                                    }
                                  : x
                              ),
                            }));
                            setBulletAddInputs((prev) => ({ ...prev, [ms.id]: '' }));
                          } else if (e.key === 'Escape') {
                            e.preventDefault();
                            setExpandedSteps((prev) => ({ ...prev, [ms.id]: false }));
                          }
                        }}
                        className="inp w-full !py-1 !px-2 !text-[12px] bg-white/85 dark:bg-[#181C22]/70 border-[#E2E5EA] dark:border-[#333B47]"
                      />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* Slim Bottom Quick-add Action Step Bar */}
        <div className="relative mt-2.5 flex items-center gap-2 min-w-0 group/action-input">
          <input
            className="inp flex-1 min-w-0 !py-1.5 !px-3 !text-[13px] bg-[#F7F5F0]/60 dark:bg-[#181C22]/60 border-[#E2E5EA] dark:border-[#333B47]"
            placeholder="+ Thêm bước hành động, nhấn Enter…"
            value={msInputs[y.id] || ''}
            onChange={(e) =>
              setMsInputs((prev) => ({
                ...prev,
                [y.id]: e.target.value,
              }))
            }
            onClick={(e) => e.stopPropagation()}
            onKeyDown={(e) => {
              e.stopPropagation();
              if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                e.preventDefault();
                submitAddActionStep(false);
              }
            }}
          />
          {!(msInputs[y.id] || '').trim() && (
            <span
              aria-hidden="true"
              style={{
                position: 'absolute',
                right: '12px',
                color: '#C9C0B2',
                pointerEvents: 'none',
              }}
              className="group-focus-within/action-input:hidden"
            >
              ·
            </span>
          )}
        </div>
        </div>

        {/* Accent Pastel Color Picker Portal Popover */}
        {isAccentOpen &&
          openAccentPicker &&
          typeof document !== 'undefined' &&
          createPortal(
            <div
              data-goal-accent-popover={y.id}
              style={{
                position: 'fixed',
                top: openAccentPicker.top,
                bottom: openAccentPicker.bottom,
                left: openAccentPicker.left,
              }}
              className="z-50 w-[236px] rounded-xl border border-[#E2E5EA] dark:border-[#333B47] bg-white dark:bg-[#21262E] shadow-xl p-3 space-y-2.5 text-[12px]"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-[#182230] dark:text-[#F3F4F6]">
                  Màu nhấn mục tiêu
                </span>
                {meta.accentColor && (
                  <button
                    type="button"
                    onClick={() => {
                      onUpdateYearGoalMeta(y.id, (prev) => ({
                        ...prev,
                        accentColor: undefined,
                      }));
                      setOpenAccentPicker(null);
                    }}
                    className="text-[11.5px] text-[#526071] hover:text-[#111827] dark:hover:text-white cursor-pointer"
                  >
                    Tự động
                  </button>
                )}
              </div>
              <div className="grid grid-cols-6 gap-2">
                {GOAL_ACCENT_PALETTE.map((swatch) => {
                  const isSelected =
                    accentColor.toUpperCase() === swatch.hex.toUpperCase();
                  return (
                    <button
                      key={swatch.hex}
                      type="button"
                      onClick={() => {
                        onUpdateYearGoalMeta(y.id, (prev) => ({
                          ...prev,
                          accentColor: swatch.hex,
                        }));
                        setOpenAccentPicker(null);
                      }}
                      title={swatch.label}
                      aria-label={swatch.label}
                      style={{ backgroundColor: swatch.hex }}
                      className={`w-6 h-6 rounded-full cursor-pointer flex items-center justify-center transition-transform hover:scale-110 ${
                        isSelected
                          ? 'ring-2 ring-offset-2 ring-[#334155] dark:ring-offset-[#21262E] dark:ring-white'
                          : 'border border-black/10'
                      }`}
                    >
                      {isSelected && <Check className="w-3 h-3 text-white stroke-[3]" />}
                    </button>
                  );
                })}
              </div>
            </div>,
            document.body
          )}

        {/* Cover Picker Portal Popover */}
        {isCoverOpen &&
          openCoverPicker &&
          typeof document !== 'undefined' &&
          createPortal(
            <div
              data-goal-cover-popover={y.id}
              style={{
                position: 'fixed',
                top: openCoverPicker.top,
                bottom: openCoverPicker.bottom,
                left: openCoverPicker.left,
              }}
              className="z-50 w-[280px] rounded-xl border border-[#E2E5EA] dark:border-[#333B47] bg-white dark:bg-[#21262E] shadow-xl p-3 space-y-2.5 text-[12px]"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-[#1F2937] dark:text-[#F3F4F6]">
                  Chọn ảnh từ Vision Board {activeYear}
                </span>
                {meta.coverImage && (
                  <button
                    type="button"
                    onClick={() => {
                      onUpdateYearGoalMeta(y.id, (prev) => ({ ...prev, coverImage: undefined }));
                      setOpenCoverPicker(null);
                    }}
                    className="text-[11.5px] text-[#526071] hover:text-rose-500 cursor-pointer"
                  >
                    Mặc định
                  </button>
                )}
              </div>
              {visionImgChoices.length > 0 ? (
                <div className="grid grid-cols-4 gap-1.5 max-h-48 overflow-y-auto">
                  {visionImgChoices.map((v, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => {
                        onUpdateYearGoalMeta(y.id, (prev) => ({ ...prev, coverImage: v.img }));
                        setOpenCoverPicker(null);
                      }}
                      title={v.cap || v.manifest || `Ảnh #${idx + 1}`}
                      className={`aspect-[4/3] rounded-[6px] overflow-hidden border cursor-pointer transition ${
                        displayCoverImg === v.img
                          ? 'border-[#6488B4] ring-2 ring-[#6488B4]/40'
                          : 'border-[#E2E5EA] dark:border-[#333B47] hover:border-[#6488B4]'
                      }`}
                    >
                      <img
                        src={v.img}
                        alt={v.cap || ''}
                        loading="lazy"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    </button>
                  ))}
                </div>
              ) : (
                <p className="text-[11.5px] text-[#526071] dark:text-[#A0AEC0]">
                  Chưa có ảnh nào trong Vision Board {activeYear}.
                </p>
              )}
            </div>,
            document.body
          )}

        {isMenuOpen &&
          openMenu &&
          typeof document !== 'undefined' &&
          createPortal(
            <div
              data-goal-menu-popover={y.id}
              style={{
                position: 'fixed',
                top: openMenu.top,
                bottom: openMenu.bottom,
                right: openMenu.right,
              }}
              className="z-50 w-80 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 shadow-xl p-3.5 space-y-3 text-[12px] text-zinc-700 dark:text-zinc-200"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11.5px] text-zinc-500">Cấp độ</span>
                <div className="inline-flex rounded-md border border-zinc-200 dark:border-zinc-700 overflow-hidden bg-zinc-50 dark:bg-zinc-800">
                  {(['major', 'minor'] as const).map((lv) => {
                    const active = level === lv;
                    return (
                      <button
                        key={lv}
                        type="button"
                        onClick={() => {
                          onUpdateYearGoalMeta(y.id, (prev) => ({
                            ...prev,
                            level: lv,
                            parentGoalId: lv === 'major' ? undefined : prev.parentGoalId,
                          }));
                          if (lv === 'minor') {
                            store.years.forEach((other) => {
                              if (other.id !== y.id && getMeta(other.id).parentGoalId === y.id) {
                                onUpdateYearGoalMeta(other.id, (prev) => ({
                                  ...prev,
                                  parentGoalId: undefined,
                                }));
                              }
                            });
                          }
                        }}
                        className={`px-2.5 py-0.5 text-[11.5px] cursor-pointer transition ${
                          active
                            ? 'bg-[#DCE7F3] text-[#284A70] font-semibold dark:bg-[#7CA0CC]/25 dark:text-[#DCE8F5]'
                            : 'text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-100'
                        }`}
                      >
                        {lv === 'major' ? 'Chính' : 'Nhỏ'}
                      </button>
                    );
                  })}
                </div>
              </div>

              {isMinor && parentCandidates.length > 0 && (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11.5px] text-zinc-500 shrink-0">Mục tiêu cha</span>
                  <select
                    value={
                      meta.parentGoalId && parentCandidates.some((p) => p.id === meta.parentGoalId)
                        ? meta.parentGoalId
                        : ''
                    }
                    onChange={(e) => {
                      const pid = e.target.value || undefined;
                      onUpdateYearGoalMeta(y.id, (prev) => ({ ...prev, parentGoalId: pid }));
                    }}
                    className="inp !py-1 !px-2 !text-[11.5px] w-44 cursor-pointer"
                  >
                    <option value="">↳ Độc lập</option>
                    {parentCandidates.map((p) => (
                      <option key={p.id} value={p.id}>
                        ↳ {p.t}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="flex items-center justify-between gap-2">
                <span className="text-[11.5px] text-zinc-500 shrink-0">Trạng thái</span>
                <select
                  value={meta.status}
                  onChange={(e) => {
                    const nextStatus = e.target.value as YearGoalStatus;
                    onUpdateYearGoalMeta(y.id, (prev) => ({ ...prev, status: nextStatus }));
                  }}
                  className="inp !py-1 !px-2 !text-[11.5px] w-44 cursor-pointer"
                >
                  {(Object.keys(STATUS_LABEL) as YearGoalStatus[]).map((st) => (
                    <option key={st} value={st}>
                      {STATUS_LABEL[st]}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center justify-between gap-2">
                <span className="text-[11.5px] text-zinc-500 shrink-0">Đổi lĩnh vực</span>
                <select
                  value={getArea(store.areas, y.area).id}
                  onChange={(e) => {
                    const nextAreaId = e.target.value;
                    onChangeYearGoalArea(y.id, nextAreaId);
                    if (meta.parentGoalId) {
                      onUpdateYearGoalMeta(y.id, (prev) => ({ ...prev, parentGoalId: undefined }));
                    }
                    store.years.forEach((other) => {
                      if (other.id !== y.id && getMeta(other.id).parentGoalId === y.id) {
                        onUpdateYearGoalMeta(other.id, (prev) => ({
                          ...prev,
                          parentGoalId: undefined,
                        }));
                      }
                    });
                  }}
                  className="inp !py-1 !px-2 !text-[11.5px] w-44 cursor-pointer"
                >
                  {store.areas.map((ar) => (
                    <option key={ar.id} value={ar.id}>
                      {ar.ic} {ar.n}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center justify-between gap-2">
                <span className="text-[11.5px] text-zinc-500 shrink-0">Hạn mục tiêu</span>
                <input
                  type="date"
                  value={meta.deadline || ''}
                  onChange={(e) => {
                    const nextVal = e.target.value || undefined;
                    onUpdateYearGoalMeta(y.id, (prev) => ({
                      ...prev,
                      deadline: nextVal,
                    }));
                  }}
                  className="inp !py-1 !px-2 !text-[11.5px] w-44 cursor-pointer tabular-nums"
                />
              </div>

              <div className="flex items-center justify-between gap-2">
                <span className="text-[11.5px] text-zinc-500 shrink-0">Ảnh bìa</span>
                <button
                  type="button"
                  data-goal-cover-trigger={y.id}
                  onClick={(e) => {
                    const el = e.currentTarget;
                    setOpenMenu(null);
                    toggleCoverPicker(y.id, el);
                  }}
                  className="inline-flex items-center justify-center gap-1.5 w-44 px-2.5 py-1 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 hover:border-[#6488B4] text-[11.5px] font-medium text-zinc-700 dark:text-zinc-200 cursor-pointer transition"
                >
                  <ImageIcon className="w-4 h-4 text-[#6488B4]" />
                  <span>{displayCoverImg ? 'Đổi ảnh bìa' : 'Chọn ảnh bìa'}</span>
                </button>
              </div>

              <div className="flex items-center justify-between gap-2">
                <span className="text-[11.5px] text-zinc-500 shrink-0">Gắn thói quen</span>
                <select
                  className="inp !py-1 !px-2 !text-[11.5px] w-44 cursor-pointer"
                  value={meta.linkedHabitId || ''}
                  onChange={(e) => {
                    const hid = e.target.value;
                    onUpdateYearGoalMeta(y.id, (prev) => ({ ...prev, linkedHabitId: hid }));
                  }}
                >
                  <option value="">— không gắn —</option>
                  {store.habits.map((h) => (
                    <option key={h.id} value={h.id}>
                      {h.icon || '✨'} {h.n} ({countDoneInYear(h, activeYear)} ngày)
                    </option>
                  ))}
                </select>
              </div>

              <div className="pt-2 border-t border-zinc-200/70 dark:border-zinc-800 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11.5px] text-zinc-500">Kiểu đo</span>
                  <div className="inline-flex rounded-md border border-zinc-200 dark:border-zinc-700 overflow-hidden bg-zinc-50 dark:bg-zinc-800">
                    {(['checklist', 'counter', 'habit'] as TrackingMode[]).map((modeOpt) => {
                      const active = getYearTrackingMode(meta) === modeOpt;
                      return (
                        <button
                          key={modeOpt}
                          type="button"
                          onClick={() =>
                            onUpdateYearGoalMeta(y.id, (prev) => ({
                              ...prev,
                              trackingMode: modeOpt,
                            }))
                          }
                          className={`px-2 py-0.5 text-[11.5px] cursor-pointer transition ${
                            active
                              ? 'bg-[#DCE7F3] text-[#284A70] font-semibold dark:bg-[#7CA0CC]/25 dark:text-[#DCE8F5]'
                              : 'text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-100'
                          }`}
                        >
                          {TRACKING_MODE_LABELS[modeOpt]}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {getYearTrackingMode(meta) === 'habit' && (
                  <div className="space-y-1">
                    <div className="text-[11.5px] text-zinc-500">Liên kết thói quen (chọn nhiều)</div>
                    <div className="max-h-28 overflow-y-auto space-y-0.5 pr-1">
                      {store.habits.map((h) => {
                        const curIds = getYearLinkedHabitIds(meta);
                        const checked = curIds.includes(h.id);
                        return (
                          <label
                            key={h.id}
                            className="flex items-center gap-1.5 px-1.5 py-1 rounded hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer text-[11.5px]"
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => {
                                const nextIds = checked
                                  ? curIds.filter((id) => id !== h.id)
                                  : [...curIds, h.id];
                                onUpdateYearGoalMeta(y.id, (prev) => ({
                                  ...prev,
                                  trackingMode: 'habit',
                                  linkedHabitIds: nextIds,
                                  linkedHabitId: nextIds[0] || '',
                                }));
                              }}
                              className="accent-indigo-600 cursor-pointer"
                            />
                            <span className="truncate flex-1">{h.n}</span>
                            <span className="text-[11.5px] text-zinc-400 tabular-nums shrink-0">
                              {countDoneInYear(h, activeYear)}d
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                )}

                {getYearTrackingMode(meta) === 'counter' && (
                  <div className="space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="text-[11.5px] text-zinc-500">Số đo</span>
                      {(meta.metricCurrent !== undefined ||
                        meta.metricTarget !== undefined ||
                        meta.metricUnit) && (
                        <button
                          type="button"
                          onClick={() => {
                            onUpdateYearGoalMeta(y.id, (prev) => ({
                              ...prev,
                              metricCurrent: undefined,
                              metricTarget: undefined,
                              metricUnit: undefined,
                            }));
                          }}
                          className="text-[11.5px] text-zinc-400 hover:text-rose-500 cursor-pointer"
                        >
                          Xóa số đo
                        </button>
                      )}
                    </div>
                    <div className="flex items-center gap-1">
                      <input
                        type="number"
                        step="any"
                        className="inp !py-1 !px-1.5 !text-[11.5px] w-16 tabular-nums"
                        placeholder="Hiện tại"
                        value={meta.metricCurrent ?? ''}
                        onChange={(e) => {
                          const raw = e.target.value;
                          const val = raw === '' ? undefined : Number(raw);
                          onUpdateYearGoalMeta(y.id, (prev) => ({
                            ...prev,
                            trackingMode: 'counter',
                            metricCurrent: val !== undefined && Number.isFinite(val) ? val : undefined,
                            lastTouchedAt: today,
                          }));
                        }}
                      />
                      <span className="text-zinc-400">/</span>
                      <input
                        type="number"
                        step="any"
                        className="inp !py-1 !px-1.5 !text-[11.5px] w-16 tabular-nums"
                        placeholder="Đích"
                        value={meta.metricTarget ?? ''}
                        onChange={(e) => {
                          const raw = e.target.value;
                          const val = raw === '' ? undefined : Number(raw);
                          onUpdateYearGoalMeta(y.id, (prev) => ({
                            ...prev,
                            trackingMode: 'counter',
                            metricTarget:
                              val !== undefined && Number.isFinite(val) && val > 0 ? val : undefined,
                          }));
                        }}
                      />
                      <input
                        type="text"
                        className="inp !py-1 !px-1.5 !text-[11.5px] flex-1 min-w-0"
                        placeholder="đơn vị"
                        value={meta.metricUnit ?? ''}
                        onChange={(e) => {
                          const unit = e.target.value;
                          onUpdateYearGoalMeta(y.id, (prev) => ({ ...prev, metricUnit: unit }));
                        }}
                      />
                    </div>
                  </div>
                )}
              </div>

              <div className="pt-2 border-t border-zinc-200/70 dark:border-zinc-800">
                <button
                  type="button"
                  onClick={() => {
                    setOpenMenu(null);
                    onDeleteYearGoal(y.id);
                  }}
                  className="w-full text-left px-2 py-1.5 rounded-lg text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 font-medium cursor-pointer transition"
                >
                  Xóa mục tiêu
                </button>
              </div>
            </div>,
            document.body
          )}
      </div>
    );
  };

  const normalizedQuery = normalizeSearchText(searchQuery);

  const studyBricks = React.useMemo(() => {
    const IELTS_KEYWORDS = [
      'ielts',
      'speaking',
      'listening',
      'reading',
      'writing',
      'english',
      'vocab',
      'read',
    ];
    const HSK_KEYWORDS = ['hsk', 'hanzi', 'chinese'];

    const ieltsGoal =
      yearGoalsForActive.find((y) => /ielts/i.test(y.t || '')) ||
      store.years.find((y) => /ielts/i.test(y.t || ''));
    const hskGoal =
      yearGoalsForActive.find((y) => /hsk/i.test(y.t || '')) ||
      store.years.find((y) => /hsk/i.test(y.t || ''));

    const ieltsColor = (ieltsGoal ? getMeta(ieltsGoal.id).accentColor : undefined) || '#6488B4';
    const hskColor = (hskGoal ? getMeta(hskGoal.id).accentColor : undefined) || '#C29B61';

    const monthById = new Map(store.months.map((m) => [m.id, m]));
    const weekById = new Map(store.weeks.map((w) => [w.id, w]));
    const weeklyTaskBySyncId = new Map<string, WeeklyPlanTask>();
    if (weeklyPlanningNotes) {
      for (const note of Object.values(weeklyPlanningNotes)) {
        if (!note) continue;
        const lists = [
          ...(note.inbox || []),
          ...(note.matrix?.A || []),
          ...(note.matrix?.B || []),
          ...(note.matrix?.C || []),
          ...(note.matrix?.D || []),
        ];
        for (const item of lists) {
          if (item.syncId) weeklyTaskBySyncId.set(item.syncId, item);
          if (item.id) weeklyTaskBySyncId.set(item.id, item);
        }
      }
    }

    const parseHMToMins = (val?: string): number | null => {
      if (!val || typeof val !== 'string') return null;
      const m = val.trim().match(/^(\d{1,2}):(\d{2})$/);
      if (!m) return null;
      const hh = Number(m[1]);
      const mm = Number(m[2]);
      if (!Number.isFinite(hh) || !Number.isFinite(mm)) return null;
      return hh * 60 + mm;
    };

    const list: Array<{
      id: string;
      title: string;
      dateKey: string;
      ddmm: string;
      durationMinutes: number;
      widthPx: number;
      color: string;
    }> = [];

    for (const t of store.daily) {
      if (!t.done || (pendingDoneIds && pendingDoneIds[t.id] !== undefined)) continue;

      const baseSyncId = t.syncId ? getBaseWeeklySyncId(t.syncId) : '';
      const matchedWeekly = baseSyncId ? weeklyTaskBySyncId.get(baseSyncId) : undefined;
      const legacyWeek = t.wid ? weekById.get(t.wid) : undefined;
      const resolvedMid =
        t.mid || matchedWeekly?.linkedMonthGoalId || legacyWeek?.mid || '';
      const mg = resolvedMid ? monthById.get(resolvedMid) : undefined;
      const parentYearGoalId =
        t.linkedGoalId || matchedWeekly?.linkedGoalId || mg?.yid || mg?.linkedGoalId || '';

      let group: 'ielts' | 'hsk' | null = null;
      if (ieltsGoal && (parentYearGoalId === ieltsGoal.id || t.mid === ieltsGoal.id)) {
        group = 'ielts';
      } else if (hskGoal && (parentYearGoalId === hskGoal.id || t.mid === hskGoal.id)) {
        group = 'hsk';
      } else if (!parentYearGoalId) {
        const lower = (t.t || '').toLowerCase();
        if (HSK_KEYWORDS.some((kw) => lower.includes(kw))) {
          group = 'hsk';
        } else if (IELTS_KEYWORDS.some((kw) => lower.includes(kw))) {
          group = 'ielts';
        }
      }

      if (!group) continue;

      let durMins = 45;
      if (typeof t.durationMinutes === 'number' && Number.isFinite(t.durationMinutes) && t.durationMinutes > 0) {
        durMins = t.durationMinutes;
      } else {
        const sm = parseHMToMins(t.start || t.startTime);
        const em = parseHMToMins(t.end);
        if (sm !== null && em !== null && em > sm) {
          durMins = em - sm;
        }
      }

      const widthPx = durMins >= 90 ? 18 : durMins >= 45 ? 13 : 9;
      const dateKey = typeof t.date === 'string' ? t.date : '';
      const ddmm = /^\d{4}-\d{2}-\d{2}$/.test(dateKey)
        ? `${dateKey.slice(8, 10)}/${dateKey.slice(5, 7)}`
        : dateKey;

      list.push({
        id: t.id,
        title: t.t,
        dateKey,
        ddmm,
        durationMinutes: durMins,
        widthPx,
        color: group === 'ielts' ? ieltsColor : hskColor,
      });
    }

    list.sort((a, b) => a.dateKey.localeCompare(b.dateKey));
    return list;
  }, [
    store.daily,
    store.months,
    store.weeks,
    store.years,
    yearGoalsForActive,
    weeklyPlanningNotes,
    yearlyExtra,
    yearlyExtras,
    activeYear,
    pendingDoneIds,
  ]);

  const matchesGoalOrSteps = (y: YearGoal): boolean => {
    if (!normalizedQuery) return true;
    const meta = getMeta(y.id);
    if (normalizeSearchText(y.t).includes(normalizedQuery)) return true;
    return meta.milestones.some((ms) => normalizeSearchText(ms.text).includes(normalizedQuery));
  };

  const renderAllTasksContent = () => {
    const rows: Array<{
      ms: YearMilestone;
      goal: YearGoal;
      area: StoreState['areas'][number];
    }> = [];

    yearGoalsForActive.forEach((yg) => {
      const meta = getMeta(yg.id);
      const area = getArea(store.areas, yg.area);
      const goalMatches =
        !normalizedQuery || normalizeSearchText(yg.t).includes(normalizedQuery);
      meta.milestones.forEach((ms) => {
        if (
          !normalizedQuery ||
          goalMatches ||
          normalizeSearchText(ms.text).includes(normalizedQuery)
        ) {
          rows.push({ ms, goal: yg, area });
        }
      });
    });

    const doneCount = rows.filter((r) => r.ms.done).length;
    const todayStr = T0();

    return (
      <div className="rounded-[14px] border border-[#E2E5EA] dark:border-[#333B47] bg-[#F7F5F0]/75 dark:bg-[#181C22]/55 p-4 space-y-3 min-w-0">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#E2E5EA]/85 dark:border-[#333B47]">
          <span className="text-[13.5px] font-semibold text-[#1F2937] dark:text-[#F3F4F6]">
            Tất cả bước hành động
          </span>
          <span className="text-[12.5px] font-medium text-[#526071] dark:text-[#A0AEC0] tabular-nums">
            {doneCount}/{rows.length} hoàn thành
          </span>
        </div>

        {rows.length === 0 ? (
          <p className="text-[13px] text-[#526071] dark:text-[#A0AEC0] italic py-4 text-center">
            {normalizedQuery
              ? 'Không tìm thấy bước hành động phù hợp.'
              : `Chưa có bước hành động nào trong ACTION PLAN năm ${activeYear}.`}
          </p>
        ) : (
          <div className="space-y-2">
            {rows.map(({ ms, goal, area }) => {
              const isPinnedFocus =
                activeFocusTask?.sourceType === 'goal_step' &&
                activeFocusTask?.id === ms.id;
              const pomoCount = ms.pomodoroCount || 0;
              return (
                <div
                  key={`${goal.id}-${ms.id}`}
                  className="group flex flex-wrap sm:flex-nowrap items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-[10px] border border-[#E2E5EA] dark:border-[#333B47] bg-[#FFFFFF] dark:bg-[#21262E] min-w-0"
                >
                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateYearGoalMeta(goal.id, (prev) => ({
                          ...prev,
                          lastTouchedAt: todayStr,
                          milestones: prev.milestones.map((x) => {
                            if (x.id !== ms.id) return x;
                            const nextDone = !x.done;
                            return {
                              ...x,
                              done: nextDone,
                              doneMonth: nextDone ? currentMonth1 : undefined,
                              ...(Array.isArray(x.subtasks) && x.subtasks.length > 0
                                ? {
                                    subtasks: x.subtasks.map((st) => ({
                                      ...st,
                                      done: nextDone,
                                    })),
                                  }
                                : {}),
                            };
                          }),
                        }))
                      }
                      title={ms.done ? 'Bỏ hoàn thành bước' : 'Đánh dấu hoàn thành bước'}
                      aria-label={ms.done ? 'Bỏ hoàn thành bước' : 'Đánh dấu hoàn thành bước'}
                      className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 cursor-pointer transition ${
                        ms.done
                          ? 'bg-[#6488B4] border-[#6488B4] text-white'
                          : 'bg-white dark:bg-[#21262E] border-[#CBD5E1] dark:border-[#475569] hover:border-[#6488B4]'
                      }`}
                    >
                      {ms.done && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                    </button>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline gap-1.5 flex-wrap">
                        <span
                          className={`text-[13.5px] font-medium break-words leading-snug ${
                            ms.done
                              ? 'line-through text-[#526071] dark:text-[#A0AEC0]'
                              : 'text-[#1F2937] dark:text-[#F3F4F6]'
                          }`}
                        >
                          {ms.text}
                        </span>
                        {pomoCount > 0 && (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-[6px] bg-[#EEF2F6] dark:bg-[#2A323D] text-[#526071] dark:text-[#A0AEC0] text-[11.5px] font-medium tabular-nums whitespace-nowrap shrink-0">
                            {pomoCount} phiên
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setViewMode('goals');
                          window.setTimeout(() => {
                            document
                              .getElementById(`goal-${goal.id}`)
                              ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                          }, 60);
                        }}
                        className="mt-1 inline-flex items-center gap-1.5 text-[12px] text-[#526071] dark:text-[#A0AEC0] hover:text-[#6488B4] cursor-pointer max-w-full text-left"
                      >
                        <AreaDot areas={store.areas} areaId={area.id} />
                        <span className="whitespace-normal break-words">{goal.t}</span>
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0 ml-6 sm:ml-0">
                    {onPinFocusTask && (
                      <button
                        type="button"
                        onClick={() =>
                          onPinFocusTask({
                            sourceType: 'goal_step',
                            id: ms.id,
                            parentId: goal.id,
                            yearKey: String(activeYear),
                            title: ms.text,
                          })
                        }
                        title={
                          isPinnedFocus
                            ? 'Đang ghim vào bộ đếm 25:00 — bấm để bỏ ghim'
                            : 'Ghim vào bộ đếm 25:00'
                        }
                        aria-label="Ghim vào bộ đếm 25:00"
                        className={`p-1 rounded shrink-0 cursor-pointer transition ${
                          isPinnedFocus
                            ? 'text-[#6488B4] dark:text-[#7CA0CC] bg-[#E6EEF7] dark:bg-[#7CA0CC]/20'
                            : 'text-[#526071] dark:text-[#A0AEC0] hover:text-[#6488B4] opacity-75 group-hover:opacity-100'
                        }`}
                      >
                        <Clock className="w-4 h-4" />
                      </button>
                    )}

                    <InlineDueDateChip
                      value={ms.dueDate || undefined}
                      activeYear={activeYear}
                      title="Chọn hoặc sửa hạn ngày"
                      buttonClassName={`px-2.5 py-0.5 rounded-full text-[12px] tabular-nums whitespace-nowrap cursor-pointer transition hover:opacity-85 ${
                        ms.dueDate
                          ? 'bg-[#E6EEF7] text-[#3E5A7E] dark:bg-[#7CA0CC]/20 dark:text-[#9EC0E2] font-medium'
                          : 'bg-[#EEF2F6] dark:bg-[#2A323D] text-[#526071] dark:text-[#A0AEC0]'
                      }`}
                      formattedDisplay={renderDdMm(ms.dueDate)}
                      placeholderLabel="Chưa đặt hạn"
                      onChange={(nextDate) =>
                        onUpdateYearGoalMeta(goal.id, (prev) => ({
                          ...prev,
                          lastTouchedAt: T0(),
                          milestones: prev.milestones.map((x) =>
                            x.id === ms.id ? { ...x, dueDate: nextDate } : x
                          ),
                        }))
                      }
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  };

  const renderQuartersContent = () => {
    const quarterSubtitle: Record<QuarterKey, string> = {
      Q1: 'Tháng 1 – 3',
      Q2: 'Tháng 4 – 6',
      Q3: 'Tháng 7 – 9',
      Q4: 'Tháng 10 – 12',
    };

    const renderQuarterBlock = (
      key: string,
      title: string,
      subtitle: string,
      goalsInBlock: YearGoal[],
      idPrefix: string
    ) => {
      let stepDone = 0;
      let stepTotal = 0;
      let goalDone = 0;
      goalsInBlock.forEach((yg) => {
        const meta = getMeta(yg.id);
        stepTotal += meta.milestones.length;
        stepDone += meta.milestones.filter((m) => m.done).length;
        if (meta.status === 'done' || getGoalPct(yg) === 100) goalDone++;
      });
      const ratioText =
        stepTotal > 0 ? `${stepDone}/${stepTotal}` : `${goalDone}/${goalsInBlock.length}`;

      return (
        <section
          key={key}
          className="w-full min-w-0 rounded-[14px] border border-[#E2E5EA] dark:border-[#333B47] bg-[#F7F5F0]/75 dark:bg-[#181C22]/55 p-4 space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-[#E2E5EA]/85 dark:border-[#333B47]">
            <div className="flex items-center gap-2.5">
              <span className="inline-flex items-center px-3 py-0.5 rounded-full bg-[#DCE7F3] text-[#284A70] dark:bg-[#7CA0CC]/25 dark:text-[#DCE8F5] text-[13px] font-semibold tracking-wide">
                {title}
              </span>
              <span className="text-[12.5px] text-[#526071] dark:text-[#A0AEC0]">{subtitle}</span>
            </div>
            <span className="px-3 py-0.5 rounded-full bg-[#EEF2F6] dark:bg-[#2A323D] text-[12.5px] font-semibold text-[#1F2937] dark:text-[#F3F4F6] tabular-nums">
              {ratioText}
            </span>
          </div>

          {goalsInBlock.length === 0 ? (
            <p className="text-[12.5px] text-[#526071] dark:text-[#A0AEC0] italic py-1">
              {normalizedQuery
                ? 'Không có mục tiêu khớp từ khóa trong quý này.'
                : 'Chưa có mục tiêu nào được gán vào quý này.'}
            </p>
          ) : (
            <div className="min-w-0">
              {goalsInBlock.map((yg, idx) => {
                const area = getArea(store.areas, yg.area);
                const areaMajors = yearGoalsForActive.filter(
                  (g) => getArea(store.areas, g.area).id === area.id && getGoalLevel(getMeta(g.id)) === 'major'
                );
                return renderGoalCard(yg, area, areaMajors, false, idx, idPrefix);
              })}
            </div>
          )}
        </section>
      );
    };

    const unassignedGoals = yearGoalsForActive.filter(
      (y) => {
        const meta = getMeta(y.id);
        const derived = deriveQuarterFromDeadline(meta.deadline);
        if (derived) return false;
        const qList = meta.quarters || [];
        return qList.length === 0 && matchesGoalOrSteps(y);
      }
    );

    return (
      <div className="w-full min-w-0 space-y-4">
        {QUARTERS.map((q) => {
          const qGoals = yearGoalsForActive.filter((y) => {
            if (!matchesGoalOrSteps(y)) return false;
            const meta = getMeta(y.id);
            const derived = deriveQuarterFromDeadline(meta.deadline);
            if (derived) return derived === q;
            const qList = meta.quarters || [];
            return qList.includes(q);
          });
          return renderQuarterBlock(q, q, quarterSubtitle[q], qGoals, `${q}-`);
        })}
        {unassignedGoals.length > 0 &&
          renderQuarterBlock(
            'unassigned',
            'Chưa chọn hạn tháng / Quý',
            'Đặt hạn tháng (ví dụ 30/03) để tự xếp vào quý',
            unassignedGoals,
            'unassigned-'
          )}
      </div>
    );
  };

  return (
    <div>
      <div className="editorial-masthead-row relative mb-3 min-w-0 max-w-full">
        <div className="relative z-[1] min-w-0 flex-1 max-w-full">
          <div
            aria-hidden="true"
            className="watercolor-wash"
            style={{ background: '#D5E2F0' }}
          />
          <div className="relative z-[1] flex flex-wrap items-center gap-2.5">
            <h1 className="page-title editorial-masthead text-[#1E2530] dark:text-zinc-100">{activeYear}&apos;s Goals</h1>
          </div>
          <p className="relative z-[1] text-[13px] text-[#566170] dark:text-[#A0AEC0] whitespace-normal break-words max-w-full mt-1">Tầm nhìn và mục tiêu năm — kim chỉ nam cho mọi thứ bên dưới.</p>
        </div>
        <div className="relative z-[1] flex flex-wrap items-center gap-3 max-w-full">
          <button
            type="button"
            className="btn !text-[12.5px] font-medium whitespace-normal break-words max-w-full"
            onClick={() => setReviewOpen(true)}
          >
            Nhìn lại cả năm (Year in Review)
          </button>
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
            <path d="M8 34 C24 24, 44 18, 64 12" />
            <path d="M20 26 C15 22, 16 14, 23 16 C25 20, 23 24, 20 26 Z" />
            <path d="M30 22 C33 15, 40 12, 41 18 C38 22, 34 23, 30 22 Z" />
            <path d="M42 18 C38 12, 41 6, 48 9 C49 13, 46 17, 42 18 Z" />
            <path d="M27 25 C28 31, 35 33, 37 27 C34 24, 30 24, 27 25 Z" />
            <path d="M47 17 C51 22, 58 22, 59 16 C55 13, 51 14, 47 17 Z" />
          </svg>
        </div>
      </div>
      <div
        aria-hidden="true"
        style={{
          display: 'flex',
          alignItems: 'center',
          margin: '4px 24px 12px',
          pointerEvents: 'none',
        }}
      >
        <span
          style={{
            width: '3px',
            height: '3px',
            border: '1px solid #D4CBBB',
            borderRadius: '999px',
            flexShrink: 0,
          }}
        />
        <span style={{ flex: 1, height: '1px', background: '#E6DFD3' }} />
        <span
          style={{
            width: '3px',
            height: '3px',
            border: '1px solid #D4CBBB',
            borderRadius: '999px',
            flexShrink: 0,
          }}
        />
      </div>

      <GoalCountdownStrip
        store={store}
        yearlyExtras={yearlyExtras ?? { [String(activeYear)]: yearlyExtra }}
        onSelectGoal={(target) => {
          if (onJumpToParent) {
            onJumpToParent(target);
          } else {
            setViewMode('goals');
            setSearchQuery('');
            window.setTimeout(() => {
              document.getElementById(`goal-${target.id}`)?.scrollIntoView({
                behavior: 'smooth',
                block: 'center',
              });
            }, 70);
          }
        }}
        className="mb-4"
      />

      {/* 1. Top row: Vision Board 2027 (2 columns: 300px left + 6x2 uniform photo grid right) */}
      <div
        className={`relative grid grid-cols-1 ${
          visionOpen ? 'lg:grid-cols-[300px_minmax(0,1fr)]' : ''
        } gap-5 items-stretch mb-4`}
      >
        <div aria-hidden="true" className="vision-washi-strip vision-washi-tl" />
        <div aria-hidden="true" className="vision-washi-strip vision-washi-tr" />
        {/* Left Column */}
        <div
          style={{
            outline: '1px solid #DFD7C8',
            outlineOffset: '-6px',
            position: 'relative',
          }}
          className="card flex flex-col h-full gap-3.5 min-w-0 dark:![outline-color:#333B47]"
        >
          <div
            aria-hidden="true"
            style={{
              position: 'absolute',
              top: 0,
              bottom: 0,
              left: '50%',
              width: '14px',
              transform: 'translateX(-50%)',
              background:
                'linear-gradient(to right, transparent, rgba(130, 118, 102, 0.045), transparent)',
              pointerEvents: 'none',
              zIndex: 3,
            }}
          />
          <span
            aria-hidden="true"
            style={{
              position: 'absolute',
              right: '40px',
              bottom: '13px',
              fontFamily: '"Playfair Display", Georgia, serif',
              fontStyle: 'italic',
              fontSize: '11px',
              color: '#C7BCAE',
              opacity: 0.65,
              pointerEvents: 'none',
              userSelect: 'none',
            }}
          >
            /
          </span>
          <div
            aria-hidden="true"
            style={{
              position: 'absolute',
              right: '10px',
              bottom: '8px',
              width: '26px',
              height: '26px',
              borderRadius: '999px',
              border: '1px dashed #CEC5B6',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontFamily: '"Playfair Display", Georgia, serif',
              fontStyle: 'italic',
              fontSize: '11px',
              color: '#8A8175',
              opacity: 0.55,
              pointerEvents: 'none',
              userSelect: 'none',
            }}
            className="dark:!border-[#475264] dark:!text-[#A0AEC0]"
          >
            27
          </div>
          <div className="flex items-center justify-between gap-2">
            <h2 className="page-title text-xl font-semibold text-[#1F2937] dark:text-[#F3F4F6]">
              Vision Board {activeYear}
            </h2>
            <span className="text-[12px] text-[#526071] dark:text-[#A0AEC0] tabular-nums shrink-0">
              {visionForActive.filter((v) => v.img).length}/12 ảnh
            </span>
          </div>

          <div className="space-y-1">
            <label className="text-[12px] font-medium text-[#526071] dark:text-[#A0AEC0]">
              Từ khóa của năm {activeYear}
            </label>
            <input
              className="inp yearly-keyword-card"
              placeholder="vd: Best Version of Me · Kỷ luật · Bứt phá…"
              value={yearlyExtra.keyword || ''}
              onChange={(e) => onUpdateYearlyKeyword(e.target.value)}
            />
          </div>

          <div className="space-y-1 flex flex-col flex-1 min-h-0">
            <label className="text-[12px] font-medium text-[#526071] dark:text-[#A0AEC0]">
              Gửi mình, (lời nhắc đầu năm)
            </label>
            <textarea
              className="vision-reflection-textarea inp !py-2 !text-[13px] font-normal resize-y min-h-[76px] flex-1 leading-relaxed"
              placeholder="Viết vài dòng tâm sự, lời nhắc nhở cho bản thân trong năm nay..."
              value={yearlyExtra.notes || ''}
              onChange={(e) => onUpdateYearlyNotes(e.target.value)}
            />
          </div>

          <div className="mt-auto pt-2.5 border-t border-[#E2E5EA] dark:border-[#333B47]">
            <button
              type="button"
              onClick={() => setVisionOpen((prev) => !prev)}
              className="btn !py-1.5 !px-3 !text-[12.5px] w-full text-center"
            >
              {visionOpen ? 'Thu gọn Vision Board' : 'Mở rộng Vision Board'}
            </button>
          </div>
        </div>

        {/* Right Column: Uniform 6x2 Collage Grid */}
        {visionOpen && (
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-2.5 min-w-0">
            {visionForActive.map((v, i) => {
              const linkedGoal = v.linkedGoalId
                ? yearGoalsForActive.find((yg) => yg.id === v.linkedGoalId)
                : undefined;

              const polaroidAngles = ['-1.6deg', '1.2deg', '-0.9deg', '1.5deg'];
              const tilt = polaroidAngles[i % polaroidAngles.length];
              return (
                <div
                  key={i}
                  style={{
                    transform: `rotate(${tilt})`,
                  }}
                  className={`vision-polaroid group aspect-[3/4] flex flex-col ${
                    i === 11 ? 'vision-slot-12' : ''
                  }`}
                >
                  <div
                    onClick={() => {
                      if (linkedGoal) {
                        const el = document.getElementById(`goal-${linkedGoal.id}`);
                        if (el) {
                          el.scrollIntoView({ behavior: 'smooth', block: 'center' });
                          el.classList.add('ring-2', 'ring-[#6488B4]', 'transition-all', 'duration-300');
                          setTimeout(() => {
                            el.classList.remove('ring-2', 'ring-[#6488B4]');
                          }, 1500);
                        }
                      } else {
                        onEditVision(i);
                      }
                    }}
                    className="w-full h-full cursor-pointer relative block overflow-hidden"
                  >
                    {v.img ? (
                      <img
                        src={v.img}
                        alt={v.cap || v.manifest || `Vision ${i + 1}`}
                        loading="lazy"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover block group-hover:scale-[1.03] transition-transform duration-300"
                        onError={(e) => {
                          (e.currentTarget as HTMLImageElement).style.opacity = '0.2';
                        }}
                      />
                    ) : (
                      <div className="flex flex-col items-center justify-center w-full h-full text-[#526071] p-3 bg-[#EEF2F6]/60 dark:bg-[#2A323D]/50 hover:bg-[#EEF2F6] dark:hover:bg-[#2A323D] transition">
                        <span className="text-xl mb-1">+</span>
                        <span className="text-[11.5px] text-[#526071] dark:text-[#A0AEC0]">Ảnh {i + 1}</span>
                      </div>
                    )}

                    {Boolean(v.img) && (
                      <>
                        <span
                          aria-hidden="true"
                          style={{
                            position: 'absolute',
                            top: 0,
                            left: 0,
                            width: 0,
                            height: 0,
                            borderStyle: 'solid',
                            borderWidth: '9px 9px 0 0',
                            borderColor: 'rgba(234, 227, 213, 0.9) transparent transparent transparent',
                            pointerEvents: 'none',
                            zIndex: 2,
                          }}
                        />
                        <span
                          aria-hidden="true"
                          style={{
                            position: 'absolute',
                            bottom: 0,
                            right: 0,
                            width: 0,
                            height: 0,
                            borderStyle: 'solid',
                            borderWidth: '0 0 9px 9px',
                            borderColor: 'transparent transparent rgba(234, 227, 213, 0.9) transparent',
                            pointerEvents: 'none',
                            zIndex: 2,
                          }}
                        />
                      </>
                    )}

                    {linkedGoal && (
                      <>
                        <div
                          className="absolute top-1.5 left-1.5 z-10 pointer-events-none flex items-center justify-center rounded-full ring-2 ring-white/95 dark:ring-[#21262E]/95 shadow-xs"
                          title={`${getArea(store.areas, linkedGoal.area).n}: ${linkedGoal.t}`}
                        >
                          <AreaDot areas={store.areas} areaId={linkedGoal.area} />
                        </div>
                        <div className="absolute inset-x-0 bottom-0 p-2 bg-gradient-to-t from-black/80 via-black/50 to-transparent text-white opacity-0 group-hover:opacity-100 transition-opacity duration-150 flex items-center justify-between gap-1">
                          <span className="text-[11.5px] font-medium truncate">
                            🎯 {linkedGoal.t}
                          </span>
                          <span className="text-[11.5px] bg-[#6488B4] text-white px-1.5 py-0.5 rounded shrink-0">
                            Xem
                          </span>
                        </div>
                      </>
                    )}

                    {!linkedGoal && v.manifest && (
                      <div className="absolute inset-x-0 bottom-0 p-1.5 bg-gradient-to-t from-black/75 to-transparent text-white text-[11.5px] font-medium truncate">
                        {v.manifest}
                      </div>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onEditVision(i);
                    }}
                    className="absolute top-1.5 right-1.5 w-7 h-7 rounded-lg bg-black/60 text-white flex items-center justify-center text-[12px] opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer hover:bg-black/80"
                    title="Chỉnh sửa ảnh"
                    aria-label="Chỉnh sửa ảnh"
                  >
                    ✎
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* 2. Lower row: Wheel of Life & Stacked Horizontal Area Bands */}
      <WheelOfLifeCard
        store={store}
        activeYear={activeYear}
        yearlyExtra={yearlyExtra}
        onOpenAreaMgr={onOpenAreaMgr}
        renderGoalsControls={(summary) => (
          <>
            <GoalViewModeBar
              viewMode={viewMode}
              onChangeMode={setViewMode}
              searchQuery={searchQuery}
              onChangeSearch={setSearchQuery}
              extraBadge={
                <span className="inline-flex flex-wrap items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#EEF2F6] dark:bg-[#2A323D] text-[#3E5A7E] dark:text-[#9EC0E2] text-[13px] font-semibold tabular-nums whitespace-normal break-words leading-snug max-w-full">
                  <span>🎯 Mục tiêu năm:</span>
                  <span>
                    {summary.yearGoalDone}/{summary.yearGoalTotal} hoàn thành
                  </span>
                </span>
              }
            />
            <div
              aria-label="Bản đồ ô gạch buổi học"
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '10px',
                minHeight: '22px',
                margin: '8px 0 12px',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '3px',
                  flexWrap: 'nowrap',
                  overflowX: 'auto',
                  height: '18px',
                  flex: 1,
                  minWidth: 0,
                  padding: '2px 0',
                }}
              >
                <span
                  aria-hidden="true"
                  style={{
                    width: '5px',
                    height: '5px',
                    borderRadius: '999px',
                    border: '1px solid #C8BFAE',
                    flexShrink: 0,
                  }}
                />
                {studyBricks.length > 0
                  ? studyBricks.map((brick, bIdx) => (
                      <button
                        key={brick.id}
                        type="button"
                        onClick={() => brick.dateKey && onOpenDailyDate?.(brick.dateKey)}
                        title={`${brick.title} · ${brick.ddmm}`}
                        aria-label={`${brick.title} · ${brick.ddmm}`}
                        style={{
                          width: `${brick.widthPx}px`,
                          height: '12px',
                          borderRadius: '3px',
                          ...(bIdx === studyBricks.length - 1
                            ? { borderTopRightRadius: '2px' }
                            : {}),
                          backgroundColor: brick.color,
                          boxShadow: `0 2px 0 color-mix(in srgb, ${brick.color || '#6488B4'} 18%, transparent)`,
                          ...(brick.durationMinutes >= 90
                            ? {
                                backgroundImage:
                                  'linear-gradient(120deg, transparent 30%, rgba(255, 255, 255, 0.28) 50%, transparent 70%)',
                              }
                            : {}),
                          flexShrink: 0,
                        }}
                        className="border-0 p-0 cursor-pointer transition-transform hover:scale-y-110 hover:brightness-105"
                      />
                    ))
                  : Array.from({ length: 6 }, (_, idx) => (
                      <span
                        key={idx}
                        aria-hidden="true"
                        style={{
                          width: '13px',
                          height: '12px',
                          borderRadius: '3px',
                          border: '1px dashed #D6DCE4',
                          background: 'transparent',
                          flexShrink: 0,
                        }}
                      />
                    ))}
              </div>
            </div>
          </>
        )}
        customGoalsContent={
          viewMode === 'tasks' ? renderAllTasksContent() : undefined
        }
        renderAreaHeaderRight={(areaId) => (
          <div className="flex items-center gap-1.5 min-w-0">
            <input
              className="inp flex-1 min-w-0 !py-1.5 !px-3 !text-[12.5px] bg-white dark:bg-[#21262E]"
              placeholder={`+ Mục tiêu ${activeYear}, Enter…`}
              value={inputs[areaId] || ''}
              onChange={(e) => setInputs((prev) => ({ ...prev, [areaId]: e.target.value }))}
              onClick={(e) => e.stopPropagation()}
              onKeyDown={(e) => {
                e.stopPropagation();
                if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  submitAddGoal(areaId);
                }
              }}
            />
            <button
              type="button"
              onClick={() => submitAddGoal(areaId)}
              title="Thêm mục tiêu mới vào lĩnh vực này"
              aria-label="Thêm mục tiêu mới"
              className="shrink-0 w-8 h-8 rounded-lg border border-[#E2E5EA] dark:border-[#333B47] bg-white dark:bg-[#21262E] hover:bg-[#6488B4]/15 hover:border-[#6488B4] hover:text-[#6488B4] flex items-center justify-center text-base font-medium leading-none cursor-pointer transition"
            >
              +
            </button>
          </div>
        )}
        renderAreaFooter={(areaId) => {
          const a = store.areas.find((x) => x.id === areaId);
          if (!a) return null;
          const allInArea = yearGoalsForActive.filter(
            (y) => getArea(store.areas, y.area).id === a.id
          );
          const ys = allInArea.filter(matchesGoalOrSteps);
          const allMajors = allInArea.filter((y) => getGoalLevel(getMeta(y.id)) === 'major');
          const renderHierarchical = (list: YearGoal[], startColorIdx = 0) => {
            const listIds = new Set(list.map((g) => g.id));
            const majors = list.filter((g) => getGoalLevel(getMeta(g.id)) === 'major');
            const minors = list.filter((g) => getGoalLevel(getMeta(g.id)) === 'minor');
            const renderedMinorIds = new Set<string>();
            const nodes: React.ReactNode[] = [];
            let cIdx = startColorIdx;

            majors.forEach((mg) => {
              const myIdx = cIdx++;
              nodes.push(renderGoalCard(mg, a, allMajors, false, myIdx));
              minors
                .filter((mn) => getMeta(mn.id).parentGoalId === mg.id)
                .forEach((mn) => {
                  renderedMinorIds.add(mn.id);
                  nodes.push(renderGoalCard(mn, a, allMajors, true, myIdx));
                });
            });

            minors.forEach((mn) => {
              if (!renderedMinorIds.has(mn.id)) {
                const pid = getMeta(mn.id).parentGoalId;
                const hasParentVisible = Boolean(pid && listIds.has(pid));
                nodes.push(renderGoalCard(mn, a, allMajors, hasParentVisible, cIdx++));
              }
            });

            return nodes;
          };

          const activeYs = ys.filter((y) => getMeta(y.id).status !== 'paused');
          const pausedYs = ys.filter((y) => getMeta(y.id).status === 'paused');
          const activeMajorCount = activeYs.filter((y) => getGoalLevel(getMeta(y.id)) === 'major').length;

          return (
            <div className="min-w-0">
              {activeYs.length === 0 && pausedYs.length === 0 && (
                <p className="text-[12.5px] text-[#526071] dark:text-[#A0AEC0] italic py-1">
                  {normalizedQuery && allInArea.length > 0
                    ? 'Không có mục tiêu khớp từ khóa trong lĩnh vực này.'
                    : 'Chưa có mục tiêu nào trong lĩnh vực này. Nhập tên mục tiêu ở góc trên bên phải và nhấn Enter.'}
                </p>
              )}
              {renderHierarchical(activeYs, 0)}
              {pausedYs.length > 0 && (
                <div className="pt-2 mt-2 border-t border-dashed border-[#E2E5EA] dark:border-[#333B47]">
                  <div className="text-[11.5px] font-semibold uppercase tracking-wide text-[#526071] dark:text-[#A0AEC0] mb-2">
                    Tạm dừng ({pausedYs.length})
                  </div>
                  {renderHierarchical(pausedYs, activeMajorCount)}
                </div>
              )}
            </div>
          );
        }}
      />

      {/* Minimalist Wishlist Strip */}
      {(() => {
        const unboughtWishlist = wishlistItems.filter((item) => !item.bought);
        const boughtWishlist = wishlistItems.filter((item) => item.bought);

        const submitWishlistAdd = () => {
          const clean = wishlistDraft.trim();
          if (!clean) return;
          onAddWishlistItem?.(clean);
          setWishlistDraft('');
        };

        const commitWishlistEdit = (item: WishlistItem) => {
          if (wishlistCancelEditRef.current) {
            wishlistCancelEditRef.current = false;
            setEditingWishlistId(null);
            return;
          }
          const trimmed = editingWishlistTitle.trim();
          if (trimmed && trimmed !== item.title) {
            onUpdateWishlistItem?.(item.id, trimmed);
          }
          setEditingWishlistId(null);
        };

        return (
          <section className="mt-7 pt-5 pb-5 border-t border-b border-[#EAE2D4] dark:border-[#333B47]">
            <div className="flex flex-wrap items-baseline justify-between gap-2 mb-3">
              <div className="flex items-baseline gap-2.5">
                <h3 className="font-serif italic text-[16px] font-semibold text-[#1E2530] dark:text-[#F3F4F6] tracking-[-0.01em] m-0">
                  Wishlist
                </h3>
                <span
                  style={{ fontVariantNumeric: 'tabular-nums' }}
                  className="text-[12px] text-[#566170] dark:text-[#A0AEC0]"
                >
                  {unboughtWishlist.length} điều
                </span>
              </div>
            </div>

            <div className="mb-3">
              <input
                type="text"
                value={wishlistDraft}
                onChange={(e) => setWishlistDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                    e.preventDefault();
                    submitWishlistAdd();
                  }
                }}
                placeholder="+ Thêm điều muốn mua hoặc trải nghiệm, nhấn Enter..."
                aria-label="Thêm điều muốn mua hoặc trải nghiệm"
                className="w-full py-2 px-1 text-[13px] text-[#1E2530] dark:text-[#F3F4F6] placeholder:text-[#8E8579] dark:placeholder:text-[#7E8A9B] bg-transparent border-0 border-b border-dashed border-[#D6DCE4] dark:border-[#3A4352] focus:border-[#6488B4] dark:focus:border-[#7CA0CC] rounded-none outline-none transition-colors"
              />
            </div>

            {unboughtWishlist.length > 0 && (
              <ul className="list-none m-0 p-0 divide-y divide-[#EAE2D4]/55 dark:divide-[#333B47]/55">
                {unboughtWishlist.map((item) => {
                  const isEditing = editingWishlistId === item.id;
                  return (
                    <li
                      key={item.id}
                      className="group flex items-center gap-3 py-2 min-w-0"
                    >
                      <input
                        type="checkbox"
                        checked={false}
                        onChange={() => onToggleWishlistItem?.(item.id)}
                        aria-label={`Đánh dấu đã có: ${item.title}`}
                        style={{ accentColor: '#6488B4' }}
                        className="w-[15px] h-[15px] shrink-0 cursor-pointer"
                      />
                      <div className="flex-1 min-w-0">
                        {isEditing ? (
                          <input
                            type="text"
                            autoFocus
                            value={editingWishlistTitle}
                            onChange={(e) => setEditingWishlistTitle(e.target.value)}
                            onBlur={() => commitWishlistEdit(item)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                                e.preventDefault();
                                commitWishlistEdit(item);
                              } else if (e.key === 'Escape') {
                                wishlistCancelEditRef.current = true;
                                setEditingWishlistId(null);
                              }
                            }}
                            className="w-full py-0.5 px-0 text-[13px] text-[#1E2530] dark:text-[#F3F4F6] bg-transparent border-0 border-b border-dashed border-[#6488B4] rounded-none outline-none"
                          />
                        ) : (
                          <span
                            role="button"
                            tabIndex={0}
                            onClick={() => {
                              wishlistCancelEditRef.current = false;
                              setEditingWishlistId(item.id);
                              setEditingWishlistTitle(item.title);
                            }}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                wishlistCancelEditRef.current = false;
                                setEditingWishlistId(item.id);
                                setEditingWishlistTitle(item.title);
                              }
                            }}
                            title="Bấm để sửa"
                            className="block text-[13px] leading-relaxed text-[#1E2530] dark:text-[#F3F4F6] break-words cursor-text"
                          >
                            {item.title}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-3 shrink-0 opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 max-sm:opacity-100 transition-opacity">
                        <button
                          type="button"
                          onClick={() => onPushWishlistToToday?.(item)}
                          className="text-[11.5px] text-[#566170] dark:text-[#A0AEC0] hover:text-[#284A70] dark:hover:text-[#93B4DC] bg-transparent border-0 p-0 cursor-pointer transition-colors whitespace-nowrap"
                        >
                          Sang hôm nay
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteWishlistItem?.(item.id)}
                          aria-label={`Xóa ${item.title}`}
                          title="Xóa"
                          className="text-[11.5px] text-[#566170] dark:text-[#A0AEC0] hover:text-rose-500 bg-transparent border-0 px-1 py-0 cursor-pointer transition-colors leading-none"
                        >
                          ×
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}

            {boughtWishlist.length > 0 && (
              <div className="mt-3 pt-2.5 border-t border-dashed border-[#EAE2D4] dark:border-[#333B47]">
                <button
                  type="button"
                  onClick={() => setWishlistBoughtOpen((prev) => !prev)}
                  className="text-[11.5px] font-medium text-[#566170] dark:text-[#A0AEC0] hover:text-[#1E2530] dark:hover:text-[#F3F4F6] bg-transparent border-0 p-0 cursor-pointer transition-colors"
                >
                  {wishlistBoughtOpen
                    ? `Thu gọn Đã có (${boughtWishlist.length})`
                    : `Đã có (${boughtWishlist.length})`}
                </button>
                {wishlistBoughtOpen && (
                  <ul className="list-none m-0 mt-2 p-0 divide-y divide-[#EAE2D4]/45 dark:divide-[#333B47]/45">
                    {boughtWishlist.map((item) => (
                      <li
                        key={item.id}
                        className="group flex items-center gap-3 py-1.5 min-w-0"
                      >
                        <input
                          type="checkbox"
                          checked={true}
                          onChange={() => onToggleWishlistItem?.(item.id)}
                          aria-label={`Bỏ đánh dấu đã có: ${item.title}`}
                          style={{ accentColor: '#B5ABA0' }}
                          className="w-[15px] h-[15px] shrink-0 cursor-pointer"
                        />
                        <span className="flex-1 min-w-0 text-[13px] leading-relaxed break-words task-strike-done">
                          {item.title}
                        </span>
                        <button
                          type="button"
                          onClick={() => onDeleteWishlistItem?.(item.id)}
                          aria-label={`Xóa ${item.title}`}
                          title="Xóa"
                          className="text-[11.5px] text-[#566170] dark:text-[#A0AEC0] hover:text-rose-500 bg-transparent border-0 px-1 py-0 cursor-pointer opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 max-sm:opacity-100 transition-opacity leading-none"
                        >
                          ×
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </section>
        );
      })()}

      <YearInReviewModal
        open={reviewOpen}
        year={activeYear}
        store={store}
        monthlyExtras={monthlyExtras}
        yearlyExtra={yearlyExtra}
        weeklyPlanningNotes={weeklyPlanningNotes}
        onRolloverNewYear={onRolloverNewYear}
        onClose={() => setReviewOpen(false)}
      />

      {(() => {
        const targetGoal = momentGoalId
          ? yearGoalsForActive.find((g) => g.id === momentGoalId)
          : undefined;
        const targetMoments: GoalMoment[] = targetGoal
          ? getMeta(targetGoal.id).moments || []
          : [];
        return (
          <MomentPinModal
            open={Boolean(targetGoal)}
            goalTitle={targetGoal?.t || ''}
            defaultMonth={currentMonth1}
            activeYear={activeYear}
            visionItems={visionForActive}
            moments={targetMoments}
            onAddMoment={(moment) => {
              if (!targetGoal) return;
              onUpdateYearGoalMeta(targetGoal.id, (prev) => ({
                ...prev,
                lastTouchedAt: T0(),
                moments: [moment, ...(prev.moments || [])],
              }));
            }}
            onDeleteMoment={(mId) => {
              if (!targetGoal) return;
              onUpdateYearGoalMeta(targetGoal.id, (prev) => {
                const next = (prev.moments || []).filter((x) => x.id !== mId);
                return {
                  ...prev,
                  moments: next.length > 0 ? next : undefined,
                };
              });
            }}
            onClose={() => setMomentGoalId(null)}
          />
        );
      })()}

      <div className="mt-8 pt-4 pb-2 border-t border-[#E8E2D5] dark:border-[#2E3642] flex items-center justify-between text-[11.5px] text-[#A39988] select-none pointer-events-none">
        <div className="flex items-center gap-2">
          <span
            style={{
              fontFamily: '"Playfair Display", Georgia, serif',
              fontStyle: 'italic',
              fontSize: '11.5px',
              letterSpacing: '0.14em',
              color: '#B8AFA2',
              marginRight: '10px',
              userSelect: 'none',
              pointerEvents: 'none',
            }}
          >
            i · h
          </span>
          <span>🌿 2027 Year Planner</span>
        </div>
        <span className="font-serif italic text-[11.5px]">tr. 01</span>
      </div>
    </div>
  );
};
