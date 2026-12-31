import React, { useMemo, useState } from 'react';
import { Camera, Sparkles } from 'lucide-react';
import type { GoalMoment, StoreState } from '../types';
import { P2, countDoneInYear, getLogLegendItems } from '../utils/date';
import { findMoodHabits } from '../utils/mood';
import { getArea, getAreaColorSpec, getItemYear, getVisionForYear } from '../utils/storage';
import { calcMonthGoalProgress, calcYearGoalProgress } from '../utils/tracking';
import type { WeeklyPlanningNotesStore } from '../utils/weeklyPlanning';
import {
  monthKeyOf,
  totalPomoForYear,
  type MonthlyPlanningExtrasStore,
  type YearlyGoalsExtra,
} from '../utils/planningExtras';

interface YearInReviewModalProps {
  open: boolean;
  year: number;
  store: StoreState;
  monthlyExtras: MonthlyPlanningExtrasStore;
  yearlyExtra: YearlyGoalsExtra;
  weeklyPlanningNotes?: WeeklyPlanningNotesStore;
  onRolloverNewYear?: (targetYear: number, selectedGoalIds: string[]) => void;
  onClose: () => void;
}

interface MonthJourneyCardData {
  month: number;
  imageUrl: string;
  imageAlt: string;
  isMomentImage: boolean;
  momentCount: number;
  note: string;
  sourceGoalTitle: string;
  completedCount: number;
  completedDetail: string;
  topMood: { label: string; color: string; days: number } | null;
}

export const YearInReviewModal: React.FC<YearInReviewModalProps> = ({
  open,
  year,
  store,
  monthlyExtras,
  yearlyExtra,
  weeklyPlanningNotes,
  onRolloverNewYear,
  onClose,
}) => {
  const nextYear = year + 1;
  const [rolloverOpen, setRolloverOpen] = useState(false);
  const [selectedCarryIds, setSelectedCarryIds] = useState<Record<string, boolean>>({});

  const visionForYear = useMemo(() => getVisionForYear(store, year), [store, year]);

  const stats = useMemo(() => {
    const totalHabitDots = store.habits.reduce((acc, h) => acc + countDoneInYear(h, year), 0);
    const totalPomo = totalPomoForYear(monthlyExtras, year);

    const byMonth: Record<number, { goalTitle: string; areaIcon: string; quarter: string; text: string }[]> = {};
    let totalDoneMilestones = 0;

    const yearGoals = store.years.filter((yg) => getItemYear(yg) === year);
    const yearGoalById = new Map(yearGoals.map((yg) => [yg.id, yg]));

    yearGoals.forEach((yg) => {
      const meta = yearlyExtra.byGoalId[yg.id];
      if (!meta || !meta.milestones.length) return;
      const area = getArea(store.areas, yg.area);
      meta.milestones.forEach((ms) => {
        if (!ms.done) return;
        totalDoneMilestones++;
        const fallbackMonth =
          ms.quarter === 'Q1' ? 1 : ms.quarter === 'Q2' ? 4 : ms.quarter === 'Q3' ? 7 : 10;
        const m = ms.doneMonth && ms.doneMonth >= 1 && ms.doneMonth <= 12 ? ms.doneMonth : fallbackMonth;
        (byMonth[m] = byMonth[m] || []).push({
          goalTitle: yg.t,
          areaIcon: area.ic,
          quarter: ms.quarter,
          text: ms.text,
        });
      });
    });

    const unfinishedGoals = yearGoals
      .map((yg) => {
        const meta = yearlyExtra.byGoalId[yg.id];
        const prog = calcYearGoalProgress(store, yg, meta, year, weeklyPlanningNotes);
        return { yg, pct: prog.pct, label: prog.label, isDone: meta?.status === 'done' || prog.pct >= 100 };
      })
      .filter((x) => !x.isDone);

    const activeMonths = Object.keys(byMonth)
      .map(Number)
      .sort((a, b) => a - b);

    // Collect all moments across YearGoals, MonthGoals, and MonthlyFocusItems for this year
    const allMomentsWithSource: Array<GoalMoment & { goalTitle: string }> = [];
    yearGoals.forEach((yg) => {
      const ms = yearlyExtra.byGoalId[yg.id]?.moments || [];
      ms.forEach((m) => {
        allMomentsWithSource.push({ ...m, goalTitle: yg.t });
      });
    });

    const monthGoalsForYear = store.months.filter((mg) => getItemYear(mg) === year);
    monthGoalsForYear.forEach((mg) => {
      (mg.moments || []).forEach((m) => {
        allMomentsWithSource.push({ ...m, goalTitle: mg.t });
      });
    });

    for (let mNum = 1; mNum <= 12; mNum++) {
      const mk = monthKeyOf(year, mNum);
      (monthlyExtras[mk]?.focusGoals || []).forEach((fg) => {
        (fg.moments || []).forEach((m) => {
          allMomentsWithSource.push({ ...m, goalTitle: fg.text });
        });
      });
    }

    const moodHabits = findMoodHabits(store.habits);

    const getYearGoalCover = (ygId?: string): string => {
      if (!ygId) return '';
      const metaCover = yearlyExtra.byGoalId[ygId]?.coverImage;
      if (metaCover && metaCover.trim()) return metaCover;
      const visionMatch = visionForYear.find((v) => v.linkedGoalId === ygId && v.img?.trim());
      return visionMatch?.img || '';
    };

    const journeyMonths: MonthJourneyCardData[] = Array.from({ length: 12 }, (_, idx) => {
      const mNum = idx + 1;
      const monthMoments = allMomentsWithSource
        .filter((mm) => mm.month === mNum)
        .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));

      const momentWithImg = monthMoments.find((mm) => Boolean(mm.imageUrl?.trim()));
      const momentWithNote = monthMoments.find((mm) => Boolean(mm.note?.trim()));

      // Monthly goals + focus goals + milestones for this month
      const mGoals = monthGoalsForYear.filter((mg) => mg.m === mNum);
      const existingTitles = new Set(mGoals.map((mg) => mg.t.trim().toLowerCase()));
      const mk = monthKeyOf(year, mNum);
      const fGoals = (monthlyExtras[mk]?.focusGoals || []).filter(
        (fg) => !existingTitles.has(fg.text.trim().toLowerCase())
      );

      let completedGoalsCount = 0;
      let completedStepsCount = 0;

      const coverCandidates: Array<{ score: number; title: string; image: string }> = [];

      mGoals.forEach((mg) => {
        const prog = calcMonthGoalProgress(store, mg, weeklyPlanningNotes);
        if (mg.done || prog.pct >= 100) completedGoalsCount++;
        const doneSubtasks = (mg.subtasks || []).filter((st) => st.done).length;
        completedStepsCount += doneSubtasks;
        const cover = (mg.coverImage || '').trim() || getYearGoalCover(mg.yid);
        coverCandidates.push({
          score: mg.done ? 100 : prog.pct,
          title: mg.t,
          image: cover,
        });
      });

      fGoals.forEach((fg) => {
        if (fg.done) completedGoalsCount++;
        const cover = getYearGoalCover(fg.fromYearGoalId);
        coverCandidates.push({
          score: fg.done ? 100 : 0,
          title: fg.text,
          image: cover,
        });
      });

      const doneMilestonesInM = byMonth[mNum] || [];
      completedStepsCount += doneMilestonesInM.length;

      // Also include year goals whose milestones completed in this month as cover candidates
      yearGoals.forEach((yg) => {
        const meta = yearlyExtra.byGoalId[yg.id];
        if (!meta?.milestones?.length) return;
        const hasDoneInM = meta.milestones.some((ms) => {
          if (!ms.done) return false;
          const fb =
            ms.quarter === 'Q1' ? 1 : ms.quarter === 'Q2' ? 4 : ms.quarter === 'Q3' ? 7 : 10;
          const targetM = ms.doneMonth && ms.doneMonth >= 1 && ms.doneMonth <= 12 ? ms.doneMonth : fb;
          return targetM === mNum;
        });
        if (!hasDoneInM) return;
        const ygProg = calcYearGoalProgress(store, yg, meta, year, weeklyPlanningNotes);
        coverCandidates.push({
          score: meta.status === 'done' ? 100 : ygProg.pct,
          title: yg.t,
          image: getYearGoalCover(yg.id),
        });
      });

      // Pick highest completion cover candidate (prefer items that actually have an image, then highest score)
      const sortedWithImage = coverCandidates
        .filter((c) => Boolean(c.image))
        .sort((a, b) => b.score - a.score);
      const topGoalOverall = [...coverCandidates].sort((a, b) => b.score - a.score)[0];
      const topFallbackWithImage =
        sortedWithImage.find((c) => c.score > 0) || sortedWithImage[0];

      const fallbackImage = topFallbackWithImage?.image || '';
      const chosenImage = momentWithImg?.imageUrl || fallbackImage;

      const fallbackNote =
        doneMilestonesInM[0]?.text ||
        (topGoalOverall && topGoalOverall.score > 0 ? topGoalOverall.title : '') ||
        '';
      const chosenNote = momentWithNote?.note || monthMoments[0]?.note || fallbackNote;
      const sourceGoalTitle =
        momentWithImg?.goalTitle ||
        momentWithNote?.goalTitle ||
        monthMoments[0]?.goalTitle ||
        topFallbackWithImage?.title ||
        topGoalOverall?.title ||
        '';

      // Dominant original Mood in month mNum of selectedYear
      const monthPrefix = `${year}-${P2(mNum)}-`;
      const moodCounts = new Map<string, { label: string; color: string; days: number }>();
      moodHabits.forEach((mh) => {
        Object.entries(mh.log || {}).forEach(([dateStr, val]) => {
          if (!dateStr.startsWith(monthPrefix)) return;
          const items = getLogLegendItems(mh, val);
          items.forEach((it) => {
            const key = `${it.id}::${it.color}`;
            const cur = moodCounts.get(key);
            if (cur) {
              cur.days += 1;
            } else {
              moodCounts.set(key, {
                label: it.label || it.id,
                color: it.color || '#6488B4',
                days: 1,
              });
            }
          });
        });
      });

      let topMood: { label: string; color: string; days: number } | null = null;
      moodCounts.forEach((entry) => {
        if (!topMood || entry.days > topMood.days) {
          topMood = entry;
        }
      });

      const completedCount = completedGoalsCount + completedStepsCount;
      const completedDetail = `${completedGoalsCount} mục tiêu · ${completedStepsCount} bước`;

      return {
        month: mNum,
        imageUrl: chosenImage,
        imageAlt: chosenNote || sourceGoalTitle || `Tháng ${mNum}`,
        isMomentImage: Boolean(momentWithImg?.imageUrl),
        momentCount: monthMoments.length,
        note: chosenNote,
        sourceGoalTitle,
        completedCount,
        completedDetail,
        topMood,
      };
    });

    const totalMomentsCount = allMomentsWithSource.length;

    return {
      totalHabitDots,
      totalPomo,
      totalDoneMilestones,
      totalMomentsCount,
      byMonth,
      activeMonths,
      unfinishedGoals,
      journeyMonths,
      yearGoalById,
    };
  }, [monthlyExtras, store, visionForYear, weeklyPlanningNotes, year, yearlyExtra.byGoalId]);

  if (!open) return null;

  const openRollover = () => {
    const initial: Record<string, boolean> = {};
    stats.unfinishedGoals.forEach((g) => {
      initial[g.yg.id] = true;
    });
    setSelectedCarryIds(initial);
    setRolloverOpen(true);
  };

  const selectedCount = Object.values(selectedCarryIds).filter(Boolean).length;

  return (
    <div
      className="fixed inset-0 z-40 bg-slate-900/45 backdrop-blur-sm flex items-start justify-center p-4 pt-6 sm:pt-8 overflow-y-auto"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          setRolloverOpen(false);
          onClose();
        }
      }}
    >
      <div
        className={`w-full ${
          rolloverOpen ? 'max-w-2xl' : 'max-w-5xl'
        } rounded-[18px] border border-[#E2E5EA] dark:border-[#333B47] bg-[#F7F5F0] dark:bg-[#181C22] p-5 sm:p-6 space-y-5 shadow-2xl`}
      >
        {/* Modal Header */}
        <div className="flex items-start justify-between gap-3 border-b border-[#E2E5EA] dark:border-[#333B47] pb-3.5">
          <div>
            <h2
              className="text-xl sm:text-2xl font-semibold italic text-[#1F2937] dark:text-[#F3F4F6]"
              style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
            >
              {rolloverOpen ? `Chuyển sang năm mới ${nextYear}` : `Nhìn lại cả năm ${year}`}
            </h2>
            <p className="text-xs text-[#526071] dark:text-[#A0AEC0] mt-0.5">
              {rolloverOpen
                ? `Giữ nguyên toàn bộ dữ liệu năm ${year} ở chế độ lưu trữ, sao chép danh mục, ${store.habits.length} thói quen (gồm Mood) và cấu hình Vision Board sang ${nextYear}.`
                : 'Đối chiếu 12 dự định đầu năm trên Vision Board với dải hành trình T1 → T12 thực tế.'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setRolloverOpen(false);
              onClose();
            }}
            aria-label="Đóng"
            className="w-8 h-8 rounded-lg flex items-center justify-center text-[#526071] hover:text-[#1F2937] dark:text-[#A0AEC0] dark:hover:text-[#F3F4F6] hover:bg-[#EEF2F6] dark:hover:bg-[#2A323D] text-xl leading-none cursor-pointer transition"
          >
            ×
          </button>
        </div>

        {rolloverOpen ? (
          <div className="space-y-3">
            <div className="rounded-xl bg-[#E6EEF7] dark:bg-[#6488B4]/15 border border-[#6488B4]/30 p-3 text-xs text-[#3E5A7E] dark:text-[#9EC0E2] space-y-1">
              <div>• Toàn bộ dữ liệu năm <b>{year}</b> được giữ nguyên — có thể chọn lại trên dropdown năm bất cứ lúc nào.</div>
              <div>• Sao chép danh mục ({store.areas.length}), toàn bộ thói quen ({store.habits.length}, giữ nguyên <b>Mood</b>) với bộ đếm sạch cho năm {nextYear} và khung ảnh Vision Board.</div>
            </div>

            <div className="space-y-2 max-h-[42vh] overflow-y-auto pr-1">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-[#1F2937] dark:text-[#E5E7EB]">
                  Mục tiêu {year} chưa đạt 100% ({stats.unfinishedGoals.length})
                </span>
                {stats.unfinishedGoals.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      const allSelected = selectedCount === stats.unfinishedGoals.length;
                      const next: Record<string, boolean> = {};
                      stats.unfinishedGoals.forEach((g) => {
                        next[g.yg.id] = !allSelected;
                      });
                      setSelectedCarryIds(next);
                    }}
                    className="text-[#6488B4] dark:text-[#7CA0CC] hover:underline cursor-pointer"
                  >
                    {selectedCount === stats.unfinishedGoals.length ? 'Bỏ chọn tất cả' : 'Chọn tất cả'}
                  </button>
                )}
              </div>

              {stats.unfinishedGoals.length > 0 ? (
                stats.unfinishedGoals.map(({ yg, pct }) => {
                  const area = getArea(store.areas, yg.area);
                  const checked = Boolean(selectedCarryIds[yg.id]);
                  return (
                    <label
                      key={yg.id}
                      className={`flex items-center gap-2.5 px-3 py-2 rounded-xl border text-sm cursor-pointer transition ${
                        checked
                          ? 'border-[#6488B4] bg-[#E6EEF7]/60 dark:border-[#7CA0CC] dark:bg-[#6488B4]/15'
                          : 'border-[#E2E5EA] dark:border-[#333B47] bg-[#FFFFFF] dark:bg-[#21262E] opacity-75'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setSelectedCarryIds((prev) => ({
                            ...prev,
                            [yg.id]: !prev[yg.id],
                          }))
                        }
                        className="accent-[#6488B4] cursor-pointer shrink-0"
                      />
                      <span className="text-xs shrink-0">{area.ic}</span>
                      <span className="flex-1 min-w-0 truncate text-[#1F2937] dark:text-[#F3F4F6]">
                        {yg.t}
                      </span>
                      <span className="text-xs text-[#526071] dark:text-[#A0AEC0] tabular-nums shrink-0">{pct}%</span>
                    </label>
                  );
                })
              ) : (
                <p className="text-xs text-[#526071] dark:text-[#A0AEC0] italic py-4 text-center">
                  Không có mục tiêu dở dang nào trong năm {year}. Bạn vẫn có thể mở năm {nextYear} với bộ dữ liệu sạch.
                </p>
              )}
            </div>

            <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#E2E5EA] dark:border-[#333B47]">
              <button
                type="button"
                className="btn text-xs"
                onClick={() => setRolloverOpen(false)}
              >
                ← Quay lại
              </button>
              <button
                type="button"
                className="px-3.5 py-2 rounded-lg bg-[#6488B4] hover:bg-[#5375A0] text-white text-xs font-medium cursor-pointer transition"
                onClick={() => {
                  const carryIds = Object.entries(selectedCarryIds)
                    .filter(([, v]) => v)
                    .map(([k]) => k);
                  onRolloverNewYear?.(nextYear, carryIds);
                  setRolloverOpen(false);
                  onClose();
                }}
              >
                Tạo năm {nextYear} ({selectedCount} mục tiêu mang tiếp)
              </button>
            </div>
          </div>
        ) : (
          <>
            {/* Top 4 KPI summary tiles */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div className="rounded-[12px] bg-[#FFFFFF] dark:bg-[#21262E] border border-[#E2E5EA] dark:border-[#333B47] p-3">
                <div className="text-[11px] text-[#526071] dark:text-[#A0AEC0]">Tổng chấm thói quen</div>
                <div className="text-xl font-semibold tabular-nums text-[#1F2937] dark:text-[#F3F4F6] mt-0.5">
                  {stats.totalHabitDots}
                </div>
              </div>
              <div className="rounded-[12px] bg-[#FFFFFF] dark:bg-[#21262E] border border-[#E2E5EA] dark:border-[#333B47] p-3">
                <div className="text-[11px] text-[#526071] dark:text-[#A0AEC0]">Phiên tập trung 25:00</div>
                <div className="text-xl font-semibold tabular-nums text-[#6488B4] dark:text-[#7CA0CC] mt-0.5">
                  {stats.totalPomo}
                  <span className="text-[11px] font-normal text-[#526071] dark:text-[#A0AEC0] ml-1.5">
                    ({stats.totalPomo * 25}p)
                  </span>
                </div>
              </div>
              <div className="rounded-[12px] bg-[#FFFFFF] dark:bg-[#21262E] border border-[#E2E5EA] dark:border-[#333B47] p-3">
                <div className="text-[11px] text-[#526071] dark:text-[#A0AEC0]">Cột mốc năm hoàn thành</div>
                <div className="text-xl font-semibold tabular-nums text-[#1F2937] dark:text-[#F3F4F6] mt-0.5">
                  {stats.totalDoneMilestones}
                </div>
              </div>
              <div className="rounded-[12px] bg-[#FFFFFF] dark:bg-[#21262E] border border-[#E2E5EA] dark:border-[#333B47] p-3">
                <div className="text-[11px] text-[#526071] dark:text-[#A0AEC0]">Khoảnh khắc đã ghim</div>
                <div className="text-xl font-semibold tabular-nums text-[#6488B4] dark:text-[#7CA0CC] mt-0.5">
                  {stats.totalMomentsCount}
                </div>
              </div>
            </div>

            {/* 12 Vision Board Start-of-Year Reference Strip */}
            <div className="rounded-[14px] bg-[#FFFFFF] dark:bg-[#21262E] border border-[#E2E5EA] dark:border-[#333B47] p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[#1F2937] dark:text-[#F3F4F6]">
                  <Sparkles className="w-3.5 h-3.5 text-[#6488B4]" />
                  <span>12 ảnh Vision Board đầu năm {year} (Dự định)</span>
                </div>
                <span className="text-[11px] text-[#526071] dark:text-[#A0AEC0] tabular-nums">
                  {visionForYear.filter((v) => v.img?.trim()).length}/12 ô đã gắn ảnh
                </span>
              </div>

              <div className="grid grid-cols-6 sm:grid-cols-12 gap-1.5">
                {visionForYear.map((v, idx) => {
                  const linkedYg = v.linkedGoalId ? stats.yearGoalById.get(v.linkedGoalId) : undefined;
                  const areaId = linkedYg?.area || v.area;
                  const areaDot = areaId ? getAreaColorSpec(store.areas, areaId).dotHex : '';
                  const tooltip = [
                    v.cap || v.manifest || `Ô Vision #${idx + 1}`,
                    linkedYg ? `Mục tiêu: ${linkedYg.t}` : '',
                  ]
                    .filter(Boolean)
                    .join(' · ');

                  return (
                    <div
                      key={idx}
                      title={tooltip}
                      className="group relative aspect-square rounded-[8px] overflow-hidden border border-[#E2E5EA] dark:border-[#333B47] bg-[#EEF2F6] dark:bg-[#2A323D]"
                    >
                      {v.img && v.img.trim() ? (
                        <img
                          src={v.img}
                          alt={v.cap || v.manifest || `Vision ${idx + 1}`}
                          loading="lazy"
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-[10px] font-medium text-[#526071] dark:text-[#A0AEC0] tabular-nums">
                          {idx + 1}
                        </div>
                      )}
                      {areaDot && (
                        <span
                          aria-hidden="true"
                          className="absolute top-1 left-1 w-2 h-2 rounded-full ring-1 ring-white dark:ring-[#21262E]"
                          style={{ backgroundColor: areaDot }}
                        />
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Horizontal Journey Strip T1 -> T12 */}
            <div className="rounded-[14px] bg-[#FFFFFF] dark:bg-[#21262E] border border-[#E2E5EA] dark:border-[#333B47] p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[#1F2937] dark:text-[#F3F4F6]">
                  <Camera className="w-3.5 h-3.5 text-[#6488B4]" />
                  <span>Hành trình thực tế T1 → T12 ({year})</span>
                </div>
                <span className="text-[11px] text-[#526071] dark:text-[#A0AEC0]">
                  Cuộn ngang để xem từng tháng
                </span>
              </div>

              <div
                className="scroll-smooth pb-2"
                style={{
                  display: 'grid',
                  gridAutoFlow: 'column',
                  gridAutoColumns: '210px',
                  gap: '12px',
                  overflowX: 'auto',
                }}
              >
                {stats.journeyMonths.map((card) => (
                  <div
                    key={card.month}
                    className="rounded-[12px] border border-[#E2E5EA] dark:border-[#333B47] bg-[#F7F5F0]/65 dark:bg-[#181C22]/70 overflow-hidden flex flex-col justify-between"
                  >
                    {/* Month Cover / Pinned Moment Photo */}
                    <div className="relative h-[118px] bg-[#EEF2F6] dark:bg-[#2A323D] border-b border-[#E2E5EA] dark:border-[#333B47] overflow-hidden">
                      {card.imageUrl ? (
                        <img
                          src={card.imageUrl}
                          alt={card.imageAlt}
                          loading="lazy"
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="w-full h-full flex flex-col items-center justify-center gap-1 text-[#526071] dark:text-[#A0AEC0]">
                          <span
                            className="text-xl italic font-semibold text-[#6488B4] dark:text-[#7CA0CC] tabular-nums"
                            style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
                          >
                            T{card.month}
                          </span>
                          <span className="text-[10px] opacity-75">Chưa có ảnh tháng</span>
                        </div>
                      )}

                      <div className="absolute top-2 left-2 px-2 py-0.5 rounded-md bg-[#FFFFFF]/92 dark:bg-[#21262E]/92 border border-[#E2E5EA] dark:border-[#333B47] text-[11px] font-semibold text-[#1F2937] dark:text-[#F3F4F6] tabular-nums">
                        T{card.month}
                      </div>

                      {card.momentCount > 0 && (
                        <div
                          title={`${card.momentCount} khoảnh khắc đã ghim trong tháng ${card.month}`}
                          className="absolute top-2 right-2 px-1.5 py-0.5 rounded-md bg-[#6488B4] text-white text-[10px] font-medium tabular-nums inline-flex items-center gap-1"
                        >
                          <Camera className="w-2.5 h-2.5" />
                          <span>{card.momentCount}</span>
                        </div>
                      )}
                    </div>

                    {/* Month Content: 1-line note, completed count, dominant Mood color */}
                    <div className="p-2.5 space-y-2 flex-1 flex flex-col justify-between">
                      <div>
                        <p
                          className={`text-xs leading-snug truncate ${
                            card.note
                              ? 'text-[#1F2937] dark:text-[#F3F4F6] font-medium'
                              : 'text-[#526071] dark:text-[#A0AEC0] italic'
                          }`}
                          title={
                            card.note
                              ? card.sourceGoalTitle
                                ? `${card.note} (${card.sourceGoalTitle})`
                                : card.note
                              : 'Chưa có ghi chú khoảnh khắc'
                          }
                        >
                          {card.note || 'Chưa có ghi chú'}
                        </p>
                      </div>

                      <div className="space-y-1.5 pt-1 border-t border-[#E2E5EA]/80 dark:border-[#333B47]">
                        <div
                          className="flex items-center justify-between text-[11px] text-[#526071] dark:text-[#A0AEC0] tabular-nums"
                          title={card.completedDetail}
                        >
                          <span>Đã xong</span>
                          <span className="font-semibold text-[#1F2937] dark:text-[#F3F4F6]">
                            {card.completedCount} mục tiêu/bước
                          </span>
                        </div>

                        <div className="flex items-center gap-1.5 text-[11px] min-w-0">
                          {card.topMood ? (
                            <>
                              <span
                                aria-hidden="true"
                                className="w-3 h-3 rounded-[4px] shrink-0 border border-black/10 dark:border-white/15"
                                style={{ backgroundColor: card.topMood.color }}
                              />
                              <span
                                className="truncate text-[#1F2937] dark:text-[#E5E7EB] flex-1"
                                title={`Mood nổi bật: ${card.topMood.label} (${card.topMood.days} ngày)`}
                              >
                                {card.topMood.label}
                              </span>
                              <span className="text-[10px] text-[#526071] dark:text-[#A0AEC0] tabular-nums shrink-0">
                                {card.topMood.days}n
                              </span>
                            </>
                          ) : (
                            <>
                              <span
                                aria-hidden="true"
                                className="w-3 h-3 rounded-[4px] shrink-0 bg-[#EEF2F6] dark:bg-[#2A323D] border border-[#E2E5EA] dark:border-[#333B47]"
                              />
                              <span className="truncate text-[#526071] dark:text-[#A0AEC0] opacity-75">
                                Chưa ghi Mood
                              </span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Completed Milestones by Month */}
            <div className="space-y-2.5 max-h-[28vh] overflow-y-auto pr-1">
              <div className="text-xs font-semibold uppercase tracking-wide text-[#526071] dark:text-[#A0AEC0]">
                Cột mốc năm đã tick hoàn thành theo tháng
              </div>
              {stats.activeMonths.length > 0 ? (
                stats.activeMonths.map((m) => (
                  <div
                    key={m}
                    className="rounded-[12px] border border-[#E2E5EA] dark:border-[#333B47] bg-[#FFFFFF] dark:bg-[#21262E] p-3"
                  >
                    <div className="text-xs font-semibold text-[#1F2937] dark:text-[#F3F4F6] mb-1.5 tabular-nums">
                      Tháng {m}
                    </div>
                    <div className="space-y-1">
                      {stats.byMonth[m].map((item, idx) => (
                        <div key={idx} className="flex items-start gap-2 text-sm">
                          <span className="text-[#6488B4] shrink-0">✓</span>
                          <div className="min-w-0 flex-1">
                            <span className="font-medium text-[#1F2937] dark:text-[#F3F4F6] break-words">
                              {item.text}
                            </span>
                            <div className="text-[11px] text-[#526071] dark:text-[#A0AEC0] truncate">
                              {item.areaIcon} {item.goalTitle} · {item.quarter}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ))
              ) : (
                <p className="text-sm text-[#526071] dark:text-[#A0AEC0] italic py-3 text-center">
                  Chưa có cột mốc quý nào được tick hoàn thành trong năm {year}.
                </p>
              )}
            </div>

            {/* Footer Actions */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#E2E5EA] dark:border-[#333B47]">
              {onRolloverNewYear && nextYear <= 2035 ? (
                <button
                  type="button"
                  className="px-3 py-1.5 rounded-lg border border-[#6488B4]/50 bg-[#FFFFFF] dark:bg-[#21262E] text-xs font-medium text-[#3E5A7E] dark:text-[#9EC0E2] hover:bg-[#E6EEF7] dark:hover:bg-[#6488B4]/15 cursor-pointer transition"
                  onClick={openRollover}
                >
                  Chuyển sang năm mới ({nextYear}) →
                </button>
              ) : (
                <span />
              )}
              <button
                type="button"
                className="px-4 py-1.5 rounded-lg bg-[#6488B4] hover:bg-[#5375A0] text-white text-xs font-medium cursor-pointer transition"
                onClick={onClose}
              >
                Đóng
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
