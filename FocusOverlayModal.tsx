import React, { useEffect } from 'react';
import { Check, Pause, Play, X } from 'lucide-react';
import type { ActiveFocusTask, AreaItem } from '../types';
import { P2 } from '../utils/date';
import { AreaDot } from './UiShared';

interface FocusOverlayModalProps {
  open: boolean;
  task: ActiveFocusTask | null;
  areas: AreaItem[];
  areaId?: string;
  parentGoalTitle?: string;
  coverImage?: string;
  pomodoroCount?: number;
  pomoSec: number;
  pomoRunning: boolean;
  onToggleTimer: () => void;
  onComplete: () => void;
  onClose: () => void;
}

export const FocusOverlayModal: React.FC<FocusOverlayModalProps> = ({
  open,
  task,
  areas,
  areaId,
  parentGoalTitle,
  coverImage,
  pomodoroCount = 0,
  pomoSec,
  pomoRunning,
  onToggleTimer,
  onComplete,
  onClose,
}) => {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open || !task) return null;

  const mm = P2(Math.floor(pomoSec / 60));
  const ss = P2(pomoSec % 60);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Chế độ tập trung: ${task.title}`}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 60,
      }}
      className="bg-[#F7F5F0] dark:bg-[#14171C] flex flex-col items-center justify-center p-6 sm:p-10 select-none"
    >
      {/* Centered minimal focus content */}
      <div className="w-full max-w-2xl flex flex-col items-center text-center gap-6">
        {/* Area color dot + Parent goal name (if available) */}
        {(areaId || parentGoalTitle) && (
          <div className="inline-flex items-center justify-center gap-2 px-3.5 py-1.5 rounded-full bg-[#EEF2F6] dark:bg-[#2A323D] text-sm font-medium text-[#526071] dark:text-[#CBD5E1] max-w-full">
            {areaId && <AreaDot areas={areas} areaId={areaId} />}
            {parentGoalTitle && <span className="truncate">{parentGoalTitle}</span>}
          </div>
        )}

        {/* Single focused task title in large Playfair Display italic */}
        <h1 className="font-serif italic font-semibold text-3xl sm:text-5xl leading-tight text-[#1F2937] dark:text-[#F3F4F6] break-words max-w-xl">
          {task.title}
        </h1>

        {/* Synced 25:00 Timer */}
        <div className="flex flex-col items-center gap-1.5 my-2">
          <div
            className={`text-6xl sm:text-8xl font-semibold tabular-nums tracking-tight leading-none transition-colors ${
              pomoRunning
                ? 'text-[#6488B4] dark:text-[#7CA0CC]'
                : 'text-[#1F2937] dark:text-[#F3F4F6]'
            }`}
          >
            {mm}:{ss}
          </div>
          {pomodoroCount > 0 && (
            <span className="text-xs font-medium text-[#526071] dark:text-[#A0AEC0] tabular-nums">
              {pomodoroCount} phiên
            </span>
          )}
        </div>

        {/* 3 Clean Action Buttons */}
        <div className="flex items-center justify-center gap-3 flex-wrap pt-2">
          <button
            type="button"
            onClick={onToggleTimer}
            className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-[#6488B4] hover:brightness-95 text-white text-sm font-semibold shadow-sm cursor-pointer transition whitespace-nowrap"
          >
            {pomoRunning ? (
              <>
                <Pause className="w-4 h-4 shrink-0" />
                <span>Tạm dừng</span>
              </>
            ) : (
              <>
                <Play className="w-4 h-4 shrink-0" />
                <span>Bắt đầu</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onComplete}
            className="inline-flex items-center gap-2 px-5 py-3 rounded-full bg-[#FFFFFF] dark:bg-[#21262E] border border-[#E2E5EA] dark:border-[#333B47] hover:border-[#6488B4] text-[#1F2937] dark:text-[#F3F4F6] text-sm font-medium shadow-xs cursor-pointer transition whitespace-nowrap"
          >
            <Check className="w-4 h-4 text-[#6488B4] shrink-0" />
            <span>Đánh dấu đã xong</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1.5 px-5 py-3 rounded-full bg-[#EEF2F6] dark:bg-[#2A323D] hover:bg-[#E2E5EA] dark:hover:bg-[#333B47] text-[#526071] dark:text-[#CBD5E1] text-sm font-medium cursor-pointer transition whitespace-nowrap"
          >
            <X className="w-4 h-4 shrink-0" />
            <span>Thoát</span>
          </button>
        </div>
      </div>

      {/* Subtle Vision Board / Cover thumbnail at bottom-right (hidden when unlinked) */}
      {coverImage && (
        <div
          style={{
            width: 112,
            height: 112,
            borderRadius: '28px 28px 16px 28px',
          }}
          className="hidden sm:block fixed bottom-7 right-7 overflow-hidden border-[3px] border-[#FFFFFF] dark:border-[#333B47] shadow-[var(--shadow-soft)] bg-[#EEF2F6]"
        >
          <img
            src={coverImage}
            alt={parentGoalTitle || task.title}
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
        </div>
      )}
    </div>
  );
};
