import React from 'react';
import { Check } from 'lucide-react';
import type { HabitItem } from '../types';
import {
  DEFAULT_DONE_COLOR,
  dm,
  getLogLegendItems,
  parseLogStatusIds,
} from '../utils/date';
import { buildMoodColorBackground, isLightHexColor } from '../utils/mood';

interface HabitMatrixCellProps {
  habit: HabitItem;
  date: string;
  isToday?: boolean;
  bounced?: boolean;
  onMouseEnter?: (el: HTMLElement) => void;
  onMouseLeave?: () => void;
  onClick: (el: HTMLElement) => void;
}

export const HabitMatrixCell: React.FC<HabitMatrixCellProps> = ({
  habit,
  date,
  isToday = false,
  bounced = false,
  onMouseEnter,
  onMouseLeave,
  onClick,
}) => {
  const rawVal = habit.log[date];
  const rawIds = parseLogStatusIds(rawVal);
  const matchedItems = getLogLegendItems(habit, rawVal);

  const primaryId = rawIds[0] || null;
  const resolved = matchedItems[0] || null;
  const isMulti = matchedItems.length >= 2;

  const isBuiltinDone = !isMulti && primaryId === 'done';
  const isBuiltinHalf = !isMulti && primaryId === 'min';
  const isBuiltinRest = !isMulti && primaryId === 'rest';

  let style: React.CSSProperties | undefined;
  let cls =
    'habit-grid-cell w-full h-[34px] rounded-[7px] flex items-center justify-center text-[12px] font-semibold transition-all cursor-pointer select-none ';

  if (isMulti) {
    const bg = buildMoodColorBackground(matchedItems);
    const firstLight = isLightHexColor(matchedItems[0].color);
    style = {
      background: bg,
      borderColor: '#6488B4',
      color: firstLight ? '#1F2937' : '#FFFFFF',
    };
    cls += 'border shadow-xs ';
  } else if (isBuiltinDone) {
    const doneBg = resolved?.color || habit.color || DEFAULT_DONE_COLOR;
    const isDefaultDenim = doneBg.toUpperCase() === '#6488B4' || doneBg.toUpperCase() === '#14B8A6';
    const finalBg = isDefaultDenim ? '#6488B4' : doneBg;
    style = {
      backgroundColor: finalBg,
      borderColor: finalBg,
      color: isLightHexColor(finalBg) ? '#1F2937' : '#FFFFFF',
    };
    cls += 'border shadow-xs ';
  } else if (isBuiltinHalf) {
    const customHalf =
      resolved?.color &&
      resolved.color.toUpperCase() !== '#DCE6F2' &&
      resolved.color.toUpperCase() !== '#5EEAD4'
        ? resolved.color
        : '#DCE6F2';
    style = {
      backgroundColor: customHalf,
      borderColor: '#6488B4',
      color: isLightHexColor(customHalf) ? '#3E5A7E' : '#FFFFFF',
    };
    cls += 'border-[1.5px] font-bold ';
  } else if (isBuiltinRest) {
    const customRest =
      resolved?.color &&
      resolved.color.toUpperCase() !== '#F3EFE6' &&
      resolved.color.toUpperCase() !== '#CBD5E1'
        ? resolved.color
        : '#F3EFE6';
    style = {
      backgroundColor: customRest,
      borderColor: '#C9BFA9',
      color: isLightHexColor(customRest) ? '#6B5E45' : '#FFFFFF',
    };
    cls += 'border-[1.5px] border-dashed ';
  } else if (resolved) {
    style = {
      backgroundColor: resolved.color,
      borderColor: resolved.color,
      color: isLightHexColor(resolved.color) ? '#1F2937' : '#FFFFFF',
    };
    cls += 'border shadow-xs ';
  } else {
    cls +=
      'bg-[#EEF2F6] dark:bg-[#2A323D] border border-[#E2E5EA] dark:border-[#333B47] text-transparent hover:border-[#6488B4]/55 hover:bg-[#E6EEF7]/70 dark:hover:bg-[#333B47] ';
  }

  const isPlusOne =
    Boolean(resolved && (resolved.effect === 'add' || resolved.points === 1)) ||
    isBuiltinDone;

  const isScoredCell = Boolean(isMulti || isBuiltinDone || isBuiltinHalf || isBuiltinRest || resolved);

  if (isScoredCell && style) {
    style = {
      ...style,
      borderRadius: '7px',
      borderBottomWidth: '2px',
      borderBottomColor: 'rgba(31, 41, 55, 0.11)',
    };
  }

  if (isPlusOne && style) {
    style = {
      ...style,
      boxShadow: 'inset 0 0 0 1px rgba(255, 255, 255, 0.72)',
    };
  }

  const now = new Date();
  const todayLocalKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const isFutureEmpty = !isMulti && !isBuiltinDone && !isBuiltinHalf && !isBuiltinRest && !resolved && date > todayLocalKey;
  const isNegScore =
    !isMulti &&
    Boolean(
      resolved &&
        (resolved.effect === 'neg_half' ||
          resolved.effect === 'neg_one' ||
          (resolved.points ?? 0) < 0)
    );

  if (isFutureEmpty) {
    style = {
      ...style,
      backgroundColor: '#FAF7F0',
    };
  }

  if (isNegScore) {
    style = {
      ...style,
      opacity: 0.88,
    };
  }

  if (isToday) {
    if (isMulti) {
      style = {
        ...style,
        background: `linear-gradient(225deg, rgba(100, 136, 180, 0.35) 0 4px, transparent 4px), ${buildMoodColorBackground(matchedItems)}`,
      };
    } else {
      style = {
        ...style,
        ...(!isScoredCell ? { backgroundColor: 'rgba(100, 136, 180, 0.11)' } : {}),
        backgroundImage: 'linear-gradient(225deg, rgba(100, 136, 180, 0.35) 0 4px, transparent 4px)',
      };
    }
    if (!isBuiltinDone && !resolved && !isMulti) {
      cls += 'ring-1 ring-[#6488B4]/45 ';
    }
  }
  if (bounced) {
    cls += 'ink-absorb-cell tick-bounce ';
  }

  const labelsText = matchedItems.map((x) => x.label).join(', ');
  const isCheckEffect = resolved?.effect === 'add' || isMulti || Boolean(resolved && !isBuiltinHalf && !isBuiltinRest);

  return (
    <button
      type="button"
      data-hab-dot="1"
      aria-label={labelsText ? `${habit.n} · ${dm(date)} · ${labelsText}` : `${habit.n} · ${dm(date)}`}
      title={
        labelsText
          ? `${habit.n} · ${dm(date)} · ${labelsText}`
          : `${habit.n} · ${dm(date)} · Bấm để đánh dấu`
      }
      onMouseEnter={onMouseEnter ? (e) => onMouseEnter(e.currentTarget) : undefined}
      onMouseLeave={onMouseLeave}
      onClick={(e) => {
        e.stopPropagation();
        onClick(e.currentTarget);
      }}
      style={style}
      className={cls}
    >
      {isMulti ? (
        <span className="inline-flex items-center gap-0.5 text-[11.5px] font-bold drop-shadow-[0_1px_1px_rgba(0,0,0,0.2)]">
          <Check className="w-3.5 h-3.5 stroke-[2.5]" />
          <span>{matchedItems.length}</span>
        </span>
      ) : isBuiltinHalf ? (
        <span className="text-[12px] leading-none">½</span>
      ) : isBuiltinRest ? (
        <span className="text-[11.5px] leading-none font-medium">—</span>
      ) : isCheckEffect && resolved ? (
        <Check className="w-4 h-4 stroke-[2.5]" />
      ) : null}
    </button>
  );
};
