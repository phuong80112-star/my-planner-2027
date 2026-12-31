import React, { useEffect, useRef, useState } from 'react';
import { Calendar, X } from 'lucide-react';
import { T0, dm, dmFull, resolveNearestDueDate, toIsoDateValue } from '../utils/date';

interface InlineDueDateChipProps {
  value?: string;
  activeYear?: number;
  placeholderLabel?: React.ReactNode;
  displayPrefix?: string;
  formattedDisplay?: React.ReactNode;
  buttonClassName?: string;
  buttonStyle?: React.CSSProperties;
  title?: string;
  onChange: (nextIsoDate: string | undefined) => void;
}

export const InlineDueDateChip: React.FC<InlineDueDateChipProps> = ({
  value,
  activeYear = 2027,
  placeholderLabel,
  displayPrefix = '',
  formattedDisplay,
  buttonClassName = '',
  buttonStyle,
  title = 'Bấm để nhập hoặc chọn hạn ngày',
  onChange,
}) => {
  const [editing, setEditing] = useState(false);
  const [draftDateText, setDraftDateText] = useState('');
  const wrapperRef = useRef<HTMLSpanElement | null>(null);
  const textInputRef = useRef<HTMLInputElement | null>(null);
  const cancelledRef = useRef(false);

  useEffect(() => {
    if (!editing) return;
    const id = window.requestAnimationFrame(() => {
      textInputRef.current?.focus();
      textInputRef.current?.select();
    });
    return () => window.cancelAnimationFrame(id);
  }, [editing]);

  const startEditing = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    cancelledRef.current = false;
    const today = T0();
    const iso = value ? toIsoDateValue(value, activeYear) : '';
    let initialDraft = '';
    if (iso) {
      const shortDm = dm(iso);
      const nearestForShort = resolveNearestDueDate(shortDm, today);
      initialDraft = nearestForShort === iso ? shortDm : dmFull(iso);
    } else if (value) {
      initialDraft = dm(value);
    }
    setDraftDateText(initialDraft);
    setEditing(true);
  };

  const commitDraft = () => {
    if (cancelledRef.current) {
      cancelledRef.current = false;
      setEditing(false);
      return;
    }
    const trimmed = draftDateText.trim();
    if (!trimmed) {
      if (value) onChange(undefined);
      setEditing(false);
      return;
    }
    const resolved = resolveNearestDueDate(trimmed, T0());
    if (resolved) {
      onChange(resolved);
    }
    setEditing(false);
  };

  if (!editing) {
    return (
      <button
        type="button"
        onClick={startEditing}
        style={buttonStyle}
        title={title}
        className={buttonClassName}
      >
        {value ? (
          <>
            {displayPrefix}
            {formattedDisplay ?? dm(value)}
          </>
        ) : (
          placeholderLabel ?? '+ Hạn'
        )}
      </button>
    );
  }

  const isoValue = value ? toIsoDateValue(value, activeYear) : '';

  return (
    <span
      ref={wrapperRef}
      onClick={(e) => e.stopPropagation()}
      onMouseDown={(e) => e.stopPropagation()}
      className="inline-flex items-center gap-1 rounded-md border border-[#6488B4] dark:border-[#7CA0CC] bg-white dark:bg-[#21262E] px-1.5 py-0.5 shadow-xs shrink-0 opacity-100"
    >
      <input
        ref={textInputRef}
        type="text"
        inputMode="numeric"
        value={draftDateText}
        placeholder="DD/MM"
        aria-label="Nhập ngày hạn DD/MM hoặc DD/MM/YYYY"
        onChange={(e) => setDraftDateText(e.target.value)}
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => {
          e.stopPropagation();
          if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
            e.preventDefault();
            commitDraft();
          } else if (e.key === 'Escape') {
            e.preventDefault();
            cancelledRef.current = true;
            setEditing(false);
          }
        }}
        onBlur={(e) => {
          const next = e.relatedTarget as Node | null;
          if (next && wrapperRef.current?.contains(next)) return;
          commitDraft();
        }}
        className="w-[74px] bg-transparent border-0 outline-none text-[13.5px] font-medium tabular-nums text-[#1E2530] dark:text-[#F3F4F6] placeholder:text-[#8E8579]"
      />
      <span
        className="relative inline-flex items-center justify-center w-5 h-5 rounded hover:bg-[#EEF2F6] dark:hover:bg-[#2A323D] text-[#566170] dark:text-[#A0AEC0] hover:text-[#6488B4] shrink-0 cursor-pointer"
        title="Chọn ngày/năm trực tiếp trên lịch"
      >
        <Calendar className="w-3.5 h-3.5 pointer-events-none" />
        <input
          type="date"
          value={isoValue}
          onClick={(e) => {
            e.stopPropagation();
            try {
              (e.currentTarget as HTMLInputElement & { showPicker?: () => void }).showPicker?.();
            } catch {
              // ignore browsers without showPicker
            }
          }}
          onKeyDown={(e) => {
            e.stopPropagation();
            if (e.key === 'Escape') {
              e.preventDefault();
              cancelledRef.current = true;
              setEditing(false);
            }
          }}
          onChange={(e) => {
            const nextIso = e.target.value || undefined;
            cancelledRef.current = false;
            onChange(nextIso);
            setEditing(false);
          }}
          onBlur={(e) => {
            const next = e.relatedTarget as Node | null;
            if (next && wrapperRef.current?.contains(next)) return;
            setEditing(false);
          }}
          aria-label="Chọn ngày hạn trên lịch"
          className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
        />
      </span>
      {value && (
        <button
          type="button"
          onMouseDown={(e) => {
            e.preventDefault();
            e.stopPropagation();
          }}
          onClick={(e) => {
            e.stopPropagation();
            cancelledRef.current = false;
            onChange(undefined);
            setEditing(false);
          }}
          title="Xóa hạn ngày"
          aria-label="Xóa hạn ngày"
          className="inline-flex items-center justify-center w-4 h-4 rounded text-[#8E8579] hover:text-rose-500 cursor-pointer shrink-0"
        >
          <X className="w-3 h-3" />
        </button>
      )}
    </span>
  );
};
