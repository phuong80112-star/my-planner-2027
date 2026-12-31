import React, { useMemo, useState } from 'react';
import type { StoreState } from '../types';
import { T0, addDays, inferHabitArea, isCompletionLike } from '../utils/date';
import { DEFAULT_YEAR, getArea, getAreaColorSpec, getItemYear, yPct } from '../utils/storage';
import {
  calcQuantPct,
  getGoalWeight,
  hasQuantMetric,
  type YearlyGoalsExtra,
} from '../utils/planningExtras';

interface WheelOfLifeCardProps {
  store: StoreState;
  activeYear?: number;
  yearlyExtra?: YearlyGoalsExtra;
  onOpenAreaMgr?: () => void;
  renderAreaHeaderRight?: (areaId: string) => React.ReactNode;
  renderAreaFooter?: (areaId: string) => React.ReactNode;
  renderGoalsControls?: (summary: { yearGoalDone: number; yearGoalTotal: number }) => React.ReactNode;
  customGoalsContent?: React.ReactNode;
}

type PeriodKey = 'month' | '30d' | 'year';

interface AreaMetric {
  id: string;
  name: string;
  icon: string;
  colorKey: string;
  hex: string;
  colClass: string;
  gradClass: string;
  doneUnits: number;
  totalUnits: number;
  score: number; // 0..100 completion quality
  share: number; // 0..100 share of all done actions
  taskDone: number;
  taskTotal: number;
  habitDone: number;
  goalDone: number;
  goalTotal: number;
  yearGoalDone: number;
  yearGoalTotal: number;
  yearStepsDone: number;
  yearStepsTotal: number;
  yearStepsPct: number;
  quantCount: number;
  quantAvgPct: number;
}

export const WheelOfLifeCard: React.FC<WheelOfLifeCardProps> = ({
  store,
  activeYear = DEFAULT_YEAR,
  yearlyExtra,
  onOpenAreaMgr,
  renderAreaHeaderRight,
  renderAreaFooter,
  renderGoalsControls,
  customGoalsContent,
}) => {
  const period = '30d' as PeriodKey;
  const [hoverId, setHoverId] = useState<string | null>(null);

  const today = T0();

  const { metrics, totalCompletedAll, strongest, weakest } = useMemo(() => {
    const startStr =
      period === '30d'
        ? addDays(today, -29)
        : period === 'month'
          ? `${today.slice(0, 7)}-01`
          : `${activeYear}-01-01`;
    const endStr = period === 'year' ? `${activeYear}-12-31` : today;
    const curMonth = +today.slice(5, 7);

    const raw = store.areas.map((a) => {
      const tasks = store.daily.filter(
        (d) =>
          getArea(store.areas, d.area).id === a.id &&
          d.date >= startStr &&
          d.date <= endStr
      );
      const taskDone = tasks.filter((d) => d.done).length;
      const taskTotal = tasks.length;

      let habitDone = 0;
      store.habits.forEach((h) => {
        if (inferHabitArea(h, store.areas) !== a.id) return;
        Object.entries(h.log || {}).forEach(([d, v]) => {
          if (d >= startStr && d <= endStr && isCompletionLike(h, v)) {
            habitDone++;
          }
        });
      });

      const goals = store.months.filter((m) => {
        if (getItemYear(m) !== activeYear) return false;
        if (getArea(store.areas, m.area).id !== a.id) return false;
        return period === 'year' ? true : m.m === curMonth;
      });
      const goalDone = goals.filter((m) => m.done).length;
      const goalTotal = goals.length;

      const allAreaYearGoals = store.years.filter(
        (y) => getItemYear(y) === activeYear && getArea(store.areas, y.area).id === a.id
      );
      const getYearPct = (yId: string): number => {
        const meta = yearlyExtra?.byGoalId?.[yId];
        if (meta?.status === 'done') return 100;
        if (hasQuantMetric(meta)) return calcQuantPct(meta);
        const ms = meta?.milestones || [];
        if (ms.length > 0) {
          return Math.round((ms.filter((x) => x.done).length / ms.length) * 100);
        }
        return yPct(store, yId);
      };

      const yearGoalTotal = allAreaYearGoals.length;
      let yearStepsTotal = 0;
      let yearStepsDone = 0;
      let yearGoalDone = 0;

      allAreaYearGoals.forEach((y) => {
        const meta = yearlyExtra?.byGoalId?.[y.id];
        const ms = meta?.milestones || [];
        const isGoalCheckedDone = meta?.status === 'done';
        if (ms.length > 0) {
          const doneMs = ms.filter((x) => x.done).length;
          yearStepsTotal += ms.length;
          yearStepsDone += doneMs;
          if (isGoalCheckedDone || doneMs === ms.length) {
            yearGoalDone++;
          }
        } else {
          yearStepsTotal += 1;
          if (isGoalCheckedDone) {
            yearStepsDone += 1;
            yearGoalDone++;
          }
        }
      });
      const yearStepsPct =
        yearStepsTotal > 0 ? Math.round((yearStepsDone / yearStepsTotal) * 100) : 0;

      const activeAreaYearGoals = allAreaYearGoals.filter((y) => {
        const meta = yearlyExtra?.byGoalId?.[y.id];
        return meta?.status !== 'paused';
      });
      let yearWeightedDone = 0;
      let yearWeightedTotal = 0;
      let quantCount = 0;
      let quantRatioSum = 0;

      activeAreaYearGoals.forEach((y) => {
        const meta = yearlyExtra?.byGoalId?.[y.id];
        const w = getGoalWeight(meta);
        const p = getYearPct(y.id);
        yearWeightedDone += (p / 100) * w;
        yearWeightedTotal += w;
        if (hasQuantMetric(meta)) {
          quantCount++;
          quantRatioSum += p / 100;
        }
      });
      const quantAvgPct = quantCount > 0 ? Math.round((quantRatioSum / quantCount) * 100) : 0;

      const doneUnits = taskDone + habitDone + goalDone + yearWeightedDone;
      const totalUnits = taskTotal + habitDone + goalTotal + yearWeightedTotal;

      // Blend task/goal completion rate with habit momentum and weighted yearly goals (Chính×2, Nhỏ×1)
      const score = totalUnits > 0 ? Math.round((doneUnits / totalUnits) * 100) : 0;

      const spec = getAreaColorSpec(store.areas, a.id);

      return {
        id: a.id,
        name: a.n,
        icon: a.ic,
        colorKey: a.c,
        hex: spec.dotHex,
        colClass: spec.colClass,
        gradClass: spec.gradClass,
        doneUnits: Math.round(doneUnits * 10) / 10,
        totalUnits,
        score,
        share: 0,
        taskDone,
        taskTotal,
        habitDone,
        goalDone,
        goalTotal,
        yearGoalDone,
        yearGoalTotal,
        yearStepsDone,
        yearStepsTotal,
        yearStepsPct,
        quantCount,
        quantAvgPct,
      } satisfies AreaMetric;
    });

    const totalCompletedAll =
      Math.round(raw.reduce((s, r) => s + r.doneUnits, 0) * 10) / 10;
    raw.forEach((r) => {
      r.share = totalCompletedAll > 0 ? Math.round((r.doneUnits / totalCompletedAll) * 100) : 0;
    });

    let strongest: AreaMetric | null = null;
    let weakest: AreaMetric | null = null;
    if (totalCompletedAll > 0 && raw.length >= 2) {
      const sorted = [...raw].sort((a, b) => b.doneUnits - a.doneUnits || b.score - a.score);
      strongest = sorted[0];
      weakest = sorted[sorted.length - 1];
      if (weakest.id === strongest.id) weakest = null;
    }

    return { metrics: raw, totalCompletedAll, strongest, weakest };
  }, [activeYear, period, store.areas, store.daily, store.habits, store.months, store.years, yearlyExtra, today]);

  // SVG radar math
  const size = 240;
  const cx = size / 2;
  const cy = size / 2;
  const maxR = 82;
  const n = Math.max(3, metrics.length);

  const pointAt = (index: number, ratio: number) => {
    const angle = (Math.PI * 2 * index) / n - Math.PI / 2;
    const r = maxR * Math.max(0.06, Math.min(1, ratio));
    return { x: cx + Math.cos(angle) * r, y: cy + Math.sin(angle) * r };
  };

  // Scale radar polygon by completion score when area has activity, so balanced growth pops nicely
  const polygonPoints = metrics
    .map((m, i) => {
      const ratio = totalCompletedAll > 0 ? Math.max(0.08, m.score / 100) : 0.12;
      const p = pointAt(i, ratio);
      return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
    })
    .join(' ');

  const sharePolygonPoints = metrics
    .map((m, i) => {
      const maxShare = Math.max(...metrics.map((x) => x.share), 1);
      const ratio = totalCompletedAll > 0 ? Math.max(0.06, m.share / maxShare) : 0.08;
      const p = pointAt(i, ratio);
      return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
    })
    .join(' ');

  return (
    <div className="card mb-8 !p-0 overflow-hidden min-w-0 max-w-full">
      <div
        style={
          renderAreaFooter
            ? { display: 'block', width: '100%', minWidth: 0 }
            : undefined
        }
        className={
          renderAreaFooter
            ? 'p-5'
            : 'p-5 grid grid-cols-1 lg:grid-cols-[minmax(220px,240px)_minmax(0,1fr)] gap-6 items-start'
        }
      >
          {/* Native SVG Wheel of Life Radar (hidden on 2027's Goals single-column view) */}
          {!renderAreaFooter && (
          <div className="min-w-0 flex flex-col items-center">
            <div className="flex flex-col items-center min-w-0">
              <svg
                viewBox={`0 0 ${size} ${size}`}
                className="w-48 h-48 sm:w-52 sm:h-52 overflow-visible"
                aria-label="Biểu đồ cân bằng cuộc sống"
              >
              {/* Concentric rings */}
              {[0.25, 0.5, 0.75, 1].map((r) => (
                <polygon
                  key={r}
                  points={Array.from({ length: n }, (_, i) => {
                    const p = pointAt(i, r);
                    return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
                  }).join(' ')}
                  fill="none"
                  className="stroke-zinc-200 dark:stroke-zinc-800"
                  strokeWidth={r === 1 ? 1.2 : 0.8}
                  strokeDasharray={r === 1 ? undefined : '2 3'}
                />
              ))}

              {/* Axis lines */}
              {metrics.map((m, i) => {
                const end = pointAt(i, 1);
                return (
                  <line
                    key={`ax-${m.id}`}
                    x1={cx}
                    y1={cy}
                    x2={end.x}
                    y2={end.y}
                    className="stroke-zinc-200 dark:stroke-zinc-800"
                    strokeWidth={0.9}
                  />
                );
              })}

              {/* Relative attention share polygon */}
              {metrics.length >= 3 && (
                <polygon
                  points={sharePolygonPoints}
                  fill="rgba(20, 184, 166, 0.14)"
                  stroke="rgba(20, 184, 166, 0.6)"
                  strokeWidth={1.2}
                  strokeDasharray="3 3"
                />
              )}

              {/* Completion score polygon */}
              {metrics.length >= 3 && (
                <polygon
                  points={polygonPoints}
                  fill="rgba(99, 102, 241, 0.22)"
                  stroke="#6366f1"
                  strokeWidth={2}
                  strokeLinejoin="round"
                />
              )}

              {/* Data nodes + labels */}
              {metrics.map((m, i) => {
                const ratio = totalCompletedAll > 0 ? Math.max(0.08, m.score / 100) : 0.12;
                const pt = pointAt(i, ratio);
                const lbl = pointAt(i, 1.24);
                const isHl = hoverId === m.id;
                return (
                  <g
                    key={m.id}
                    onMouseEnter={() => setHoverId(m.id)}
                    onMouseLeave={() => setHoverId(null)}
                    className="cursor-pointer"
                  >
                    <circle
                      cx={pt.x}
                      cy={pt.y}
                      r={isHl ? 6 : 4.2}
                      fill={m.hex}
                      stroke="white"
                      strokeWidth={1.5}
                      className="transition-all"
                    />
                    <text
                      x={lbl.x}
                      y={lbl.y}
                      textAnchor="middle"
                      dominantBaseline="middle"
                      className={`text-[14px] select-none ${isHl ? 'opacity-100' : 'opacity-90'}`}
                    >
                      {m.icon}
                    </text>
                  </g>
              );
              })}
            </svg>
              <div className="flex flex-wrap items-center justify-center gap-3 text-[13.5px] text-[#526071] dark:text-[#A0AEC0] mt-1">
                <span className="flex items-center gap-1">
                  <i className="inline-block w-2.5 h-2 rounded-sm bg-[#6488B4]/40 border border-[#6488B4]" />
                  Tỷ lệ hoàn thành
                </span>
                <span className="flex items-center gap-1">
                  <i className="inline-block w-2.5 h-2 rounded-sm bg-teal-500/20 border border-dashed border-teal-500" />
                  Tỷ trọng phân bổ
                </span>
              </div>
              <div className="mt-3 inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#EEF2F6] dark:bg-[#2A323D] text-[#6488B4] dark:text-[#7CA0CC] text-[14.5px] font-semibold tabular-nums shadow-xs">
                <span>🎯 Mục tiêu năm:</span>
                <span>
                  {metrics.reduce((acc, m) => acc + m.yearGoalDone, 0)}/
                  {metrics.reduce((acc, m) => acc + m.yearGoalTotal, 0)} hoàn thành
                </span>
              </div>
            </div>

            {renderAreaFooter && (
              <div className="w-full space-y-2 min-w-0 md:block xl:hidden">
                {metrics.map((m) => (
                  <div key={m.id} className="space-y-1">
                    <div className="flex items-center justify-between gap-2 text-[14.5px]">
                      <span className="font-medium text-[#1F2937] dark:text-[#F3F4F6] whitespace-normal break-words">
                        {m.icon} {m.name}
                      </span>
                      <span className="text-[#526071] dark:text-[#A0AEC0] tabular-nums shrink-0 font-semibold">
                        {m.yearStepsPct}
                        <span
                          style={{
                            fontFamily: '"Playfair Display", Georgia, serif',
                            fontStyle: 'italic',
                            fontWeight: 400,
                            marginLeft: '1px',
                          }}
                        >
                          %
                        </span>
                      </span>
                    </div>
                    <div className="w-full h-1.5 rounded-full bg-[#EEF2F6] dark:bg-[#2A323D] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#6488B4] dark:bg-[#7CA0CC] transition-all duration-300"
                        style={{ width: `${m.yearStepsPct}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
          )}

          {/* Stacked Full-Width Area Bands or Custom View / Breakdown Bars */}
          {renderAreaFooter ? (
            <div className="w-full min-w-0 space-y-4">
              {renderGoalsControls && (
                <div className="w-full min-w-0">
                  {renderGoalsControls({
                    yearGoalDone: metrics.reduce((acc, m) => acc + m.yearGoalDone, 0),
                    yearGoalTotal: metrics.reduce((acc, m) => acc + m.yearGoalTotal, 0),
                  })}
                </div>
              )}
              {customGoalsContent !== undefined && customGoalsContent !== null ? (
                customGoalsContent
              ) : (
                <div className="goals-areas-columns w-full min-w-0">
                  {metrics.map((m, idx) => {
                    const isHl = hoverId === m.id;
                    return (
                      <section
                        key={m.id}
                        onMouseEnter={() => setHoverId(m.id)}
                        onMouseLeave={() => setHoverId(null)}
                        className={`w-full min-w-0 rounded-[14px] border border-[#E2E5EA] dark:border-[#333B47] bg-[#F7F5F0]/75 dark:bg-[#181C22]/55 p-3.5 space-y-3 transition ${
                          isHl ? 'ring-1 ring-[#6488B4]/60' : ''
                        }`}
                      >
                        <div
                          style={{
                            padding: '10px 12px',
                            borderRadius: '10px',
                            backgroundColor: /học|study|learn/i.test(m.name)
                              ? '#F6EBD8'
                              : /bản thân|personal|self|sức khỏe|health/i.test(m.name)
                                ? '#E3EFE6'
                                : '#E3ECF5',
                          }}
                          className="flex flex-wrap items-center justify-between gap-[6px] min-w-0 dark:!bg-[#242A34] dark:border-b dark:border-[#333B47]"
                        >
                          <div className="flex flex-wrap items-center gap-[6px] min-w-0 w-full">
                            <span
                              aria-hidden="true"
                              style={{
                                fontFamily: '"Playfair Display", Georgia, serif',
                                fontStyle: 'italic',
                                fontSize: '22px',
                                lineHeight: 1,
                                color: 'rgba(45, 58, 74, 0.55)',
                                marginRight: '2px',
                                fontVariantNumeric: 'tabular-nums',
                                userSelect: 'none',
                              }}
                              className="dark:!text-[#94A3B8]/60 shrink-0"
                            >
                              {String(idx + 1).padStart(2, '0')}
                            </span>
                            <span
                              className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[16.5px] font-semibold whitespace-normal break-words max-w-full ${m.colClass}`}
                            >
                              <span
                                className="w-2.5 h-2.5 rounded-full shrink-0"
                                style={
                                  {
                                    '--domain-color': m.hex,
                                    background:
                                      'radial-gradient(circle at 32% 30%, rgba(255, 255, 255, 0.85) 0%, var(--domain-color) 56%, rgba(31, 41, 55, 0.18) 100%)',
                                    boxShadow: '0 1px 2px rgba(31, 41, 55, 0.12)',
                                  } as React.CSSProperties
                                }
                              />
                              <span>{m.icon} {m.name}</span>
                            </span>
                            <span className="text-[16.5px] font-bold text-[#1F2937] dark:text-[#F3F4F6] tabular-nums shrink-0 ml-auto">
                              {m.yearStepsPct}
                              <span
                                style={{
                                  fontFamily: '"Playfair Display", Georgia, serif',
                                  fontStyle: 'italic',
                                  fontWeight: 400,
                                  marginLeft: '1px',
                                }}
                              >
                                %
                              </span>
                            </span>
                          </div>

                          <div className="flex flex-wrap items-center gap-[6px] min-w-0 w-full">
                            <div className="w-16 h-1.5 rounded-full bg-[#EEF2F6] dark:bg-[#2A323D] overflow-hidden shrink-0">
                              <div
                                className="h-full rounded-full bg-[#6488B4] dark:bg-[#7CA0CC] transition-all duration-300"
                                style={{ width: `${m.yearStepsPct}%` }}
                              />
                            </div>
                            <span className="text-[13.5px] text-[#526071] dark:text-[#A0AEC0] tabular-nums whitespace-normal break-words">
                              {m.yearGoalDone}/{m.yearGoalTotal} mục tiêu · {m.yearStepsDone}/
                              {m.yearStepsTotal} mốc
                            </span>
                          </div>

                          {renderAreaHeaderRight && (
                            <div className="w-full min-w-0 pt-0.5">
                              {renderAreaHeaderRight(m.id)}
                            </div>
                          )}
                        </div>

                        <div className="w-full min-w-0">{renderAreaFooter(m.id)}</div>
                      </section>
                    );
                  })}
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-3 min-w-0">
              {metrics.map((m) => {
                const isHl = hoverId === m.id;
                return (
                  <div
                    key={m.id}
                    onMouseEnter={() => setHoverId(m.id)}
                    onMouseLeave={() => setHoverId(null)}
                    className={`p-2.5 rounded-xl border border-transparent transition ${
                      isHl ? '!bg-zinc-50 dark:!bg-zinc-800/60' : ''
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[14.5px] mb-1">
                      <div className="flex flex-wrap items-center gap-2 min-w-0">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full font-medium shrink-0 ${m.colClass}`}
                        >
                          <span
                            className="w-2 h-2 rounded-full shrink-0"
                            style={
                              {
                                '--domain-color': m.hex,
                                background:
                                  'radial-gradient(circle at 32% 30%, rgba(255, 255, 255, 0.85) 0%, var(--domain-color) 56%, rgba(31, 41, 55, 0.18) 100%)',
                                boxShadow: '0 1px 2px rgba(31, 41, 55, 0.12)',
                              } as React.CSSProperties
                            }
                          />
                          <span>{m.icon} {m.name}</span>
                        </span>
                        <span className="text-[13.5px] text-[#526071] dark:text-[#A0AEC0] whitespace-normal break-words hidden sm:inline">
                          {m.taskDone}/{m.taskTotal} việc · {m.habitDone} thói quen
                          {m.yearGoalTotal > 0
                            ? ` · ${m.yearGoalDone}/${m.yearGoalTotal} MT`
                            : m.goalTotal > 0
                              ? ` · ${m.goalDone}/${m.goalTotal} MT`
                              : ''}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 shrink-0 tabular-nums">
                        <span className="text-[13.5px] text-[#526071] dark:text-[#A0AEC0]">
                          {m.share}% quỹ
                        </span>
                        <span className="font-semibold text-zinc-800 dark:text-zinc-100 w-10 text-right">
                          {m.score}%
                        </span>
                      </div>
                    </div>
                    <div className="w-full h-2 rounded-full bg-[#EEF2F6] dark:bg-[#2A323D] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#6488B4] dark:bg-[#7CA0CC] transition-all duration-300"
                        style={{ width: `${m.score}%` }}
                      />
                    </div>
                  </div>
                );
              })}

              {totalCompletedAll === 0 ? (
                <div className="text-[14px] text-[#526071] dark:text-[#A0AEC0] pt-1">
                  Chưa có hoạt động nào hoàn thành trong giai đoạn này. Khi bạn đánh dấu việc Daily,
                  thói quen hoặc mục tiêu tháng, vòng tròn cân bằng sẽ tự động cập nhật.
                </div>
              ) : (
                <div className="flex flex-wrap gap-2 pt-2 border-t border-zinc-200/70 dark:border-zinc-800 text-[14px]">
                  {strongest && (
                    <span className="px-3 py-1 rounded-full bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
                      ✨ Nổi bật: <b>{strongest.icon} {strongest.name}</b> ({strongest.doneUnits})
                    </span>
                  )}
                  {weakest && weakest.doneUnits < (strongest?.doneUnits || 0) && (
                    <span className="px-3 py-1 rounded-full bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300">
                      🌱 Cần chăm chút: <b>{weakest.icon} {weakest.name}</b> ({weakest.doneUnits})
                    </span>
                  )}
                </div>
              )}
            </div>
          )}
      </div>
    </div>
  );
};
