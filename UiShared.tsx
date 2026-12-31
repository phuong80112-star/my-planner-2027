import React from 'react';
import { Search, X } from 'lucide-react';
import type { AreaItem } from '../types';
import { COL, COLL, getArea, getAreaColorSpec } from '../utils/storage';
import { gState } from '../utils/googleCalendar';
import type { BreadcrumbItem, CrossTierJumpTarget } from '../utils/navigation';

export type GoalViewMode = 'goals' | 'tasks';

export const normalizeSearchText = (input: string): string =>
  (input || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase()
    .trim();

export const GoalViewModeBar: React.FC<{
  viewMode: GoalViewMode;
  onChangeMode: (mode: GoalViewMode) => void;
  searchQuery: string;
  onChangeSearch: (value: string) => void;
  placeholder?: string;
  extraBadge?: React.ReactNode;
  className?: string;
}> = ({
  viewMode,
  onChangeMode,
  searchQuery,
  onChangeSearch,
  placeholder = 'Tìm mục tiêu, việc...',
  extraBadge,
  className = '',
}) => {
  const modes: Array<{ key: GoalViewMode; label: string }> = [
    { key: 'goals', label: 'Mục tiêu' },
    { key: 'tasks', label: 'Tất cả việc' },
  ];

  return (
    <div
      className={`flex flex-wrap items-center justify-between gap-2.5 min-w-0 max-w-full ${className}`}
    >
      <div className="flex flex-wrap items-center gap-2 min-w-0 max-w-full">
        <div
          role="tablist"
          aria-label="Chế độ xem mục tiêu"
          style={{
            boxShadow: '0 3px 0 -2px #F7F5F0, 0 4px 0 -2px #DFD7C8',
          }}
          className="inline-flex flex-wrap items-center gap-1.5 max-w-full"
        >
          {modes.map((m) => {
            const active = viewMode === m.key;
            return (
              <button
                key={m.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onChangeMode(m.key)}
                className={`px-4 py-1.5 rounded-full text-[15px] whitespace-normal break-words max-w-full cursor-pointer transition-colors ${
                  active
                    ? 'bg-[#DCE7F3] text-[#284A70] font-semibold dark:bg-[#7CA0CC]/25 dark:text-[#DCE8F5]'
                    : 'bg-[#EEF2F6] dark:bg-[#2A323D] text-[#526071] dark:text-[#A0AEC0] font-medium hover:bg-[#E2E8F0] dark:hover:bg-[#333B47]'
                }`}
              >
                {m.label}
              </button>
            );
          })}
        </div>
        {extraBadge}
      </div>

      <div
        style={{
          backgroundImage:
            'radial-gradient(circle at 50% 0, #F7F5F0 0 4px, transparent 4.5px)',
          ...(searchQuery.length > 0
            ? { boxShadow: 'inset 0 0 0 1px rgba(255, 253, 248, 0.95)' }
            : {}),
        }}
        className="relative flex items-center w-full sm:w-72 min-w-0 max-w-full rounded-full bg-[#FFFFFF] dark:bg-[#21262E] border border-[#E2E5EA] dark:border-[#333B47] focus-within:border-[#6488B4] dark:focus-within:border-[#7CA0CC] px-3.5 py-1.5 transition-colors"
      >
        <Search className="w-4 h-4 text-[#526071] dark:text-[#A0AEC0] shrink-0 mr-2" />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => onChangeSearch(e.target.value)}
          placeholder={placeholder}
          aria-label={placeholder}
          className="flex-1 min-w-0 bg-transparent text-[15px] text-[#1F2937] dark:text-[#F3F4F6] placeholder:text-[#526071]/70 dark:placeholder:text-[#A0AEC0]/70 outline-none"
        />
        {searchQuery && (
          <button
            type="button"
            onClick={() => onChangeSearch('')}
            title="Xóa tìm kiếm"
            aria-label="Xóa tìm kiếm"
            className="ml-1 p-0.5 rounded-full text-[#526071] dark:text-[#A0AEC0] hover:text-[#1F2937] dark:hover:text-[#F3F4F6] hover:bg-[#EEF2F6] dark:hover:bg-[#2A323D] cursor-pointer transition-colors shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
    </div>
  );
};

export const SHARED_CARD_SURFACE =
  'bg-[#FFFFFF] dark:bg-[#21262E] border rounded-[14px] transition-all duration-300';

export const sharedCardBorderClass = (highlighted = false): string =>
  highlighted
    ? 'border-[#6488B4] ring-2 ring-[#6488B4]/45 dark:border-[#7CA0CC] dark:ring-[#7CA0CC]/45'
    : 'border-[#E2E5EA] dark:border-[#333B47]';

export const AreaDot: React.FC<{
  areas: AreaItem[];
  areaId?: string;
  dotHex?: string;
  title?: string;
  className?: string;
}> = ({ areas, areaId, dotHex, title, className = '' }) => {
  const area = areaId ? getArea(areas, areaId) : areas[0];
  const color = dotHex || getAreaColorSpec(areas, area?.id).dotHex;
  return (
    <span
      title={title || area?.n}
      aria-hidden="true"
      className={`inline-block w-2 h-2 rounded-full shrink-0 ${className}`}
      style={
        {
          '--domain-color': color,
          background:
            'radial-gradient(circle at 32% 30%, rgba(255, 255, 255, 0.85) 0%, var(--domain-color) 56%, rgba(31, 41, 55, 0.18) 100%)',
          boxShadow: '0 1px 2px rgba(31, 41, 55, 0.12)',
        } as React.CSSProperties
      }
    />
  );
};

export const SegmentedProgressBar: React.FC<{
  pct: number;
  segments?: number;
  heightClass?: string;
  className?: string;
  colorHex?: string;
}> = ({ pct, segments = 10, heightClass = 'h-1.5', className = '', colorHex }) => {
  const clamped = Math.max(0, Math.min(100, Number.isFinite(pct) ? pct : 0));
  const segSpan = 100 / segments;

  return (
    <div
      className={`w-full grid gap-[2px] ${heightClass} ${className}`}
      style={{ gridTemplateColumns: `repeat(${segments}, minmax(0, 1fr))` }}
      role="progressbar"
      aria-valuenow={Math.round(clamped)}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      {Array.from({ length: segments }, (_, i) => {
        const segStart = i * segSpan;
        const fillPct = Math.max(0, Math.min(100, ((clamped - segStart) / segSpan) * 100));
        return (
          <div
            key={i}
            className="h-full rounded-[2px] bg-[#EEF2F6] dark:bg-[#2A323D] overflow-hidden"
          >
            {fillPct > 0 && (
              <div
                className="h-full rounded-[2px] transition-all duration-300"
                style={{
                  width: `${fillPct}%`,
                  background: `linear-gradient(90deg, ${colorHex || '#6488B4'} 0%, color-mix(in srgb, ${colorHex || '#6488B4'} 86%, #FFFFFF) 100%)`,
                }}
              />
            )}
          </div>
        );
      })}
    </div>
  );
};

export const ParentBreadcrumb: React.FC<{
  items: BreadcrumbItem[];
  onJump?: (target: Omit<CrossTierJumpTarget, 'nonce'>) => void;
  className?: string;
}> = ({ items, onJump, className = '' }) => {
  if (!items || items.length === 0) return null;
  return (
    <nav
      aria-label="Chuỗi liên kết mục tiêu cha"
      className={`flex items-center gap-1.5 flex-wrap text-[13.5px] leading-snug text-[#526071] dark:text-[#A0AEC0] min-w-0 ${className}`}
    >
      {items.map((item, idx) => (
        <React.Fragment key={`${item.target.kind}-${item.target.id}-${idx}`}>
          {idx > 0 && (
            <span className="opacity-60 select-none shrink-0" aria-hidden="true">
              ›
            </span>
          )}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onJump?.(item.target);
            }}
            title={item.title || item.label}
            className="whitespace-normal break-words max-w-[240px] text-left hover:text-[#6488B4] dark:hover:text-[#7CA0CC] hover:underline underline-offset-2 cursor-pointer transition-colors"
          >
            {item.label}
          </button>
        </React.Fragment>
      ))}
    </nav>
  );
};

export interface SharedCardShellProps
  extends Omit<React.HTMLAttributes<HTMLDivElement>, 'title'> {
  highlighted?: boolean;
  head?: React.ReactNode;
  body: React.ReactNode;
  tail?: React.ReactNode;
  footer?: React.ReactNode;
  rowClassName?: string;
}

export const SharedCardShell: React.FC<SharedCardShellProps> = ({
  highlighted = false,
  head,
  body,
  tail,
  footer,
  className = '',
  rowClassName = 'flex items-start gap-3',
  ...rest
}) => (
  <div
    {...rest}
    className={`${SHARED_CARD_SURFACE} ${sharedCardBorderClass(highlighted)} ${className}`}
  >
    <div className={rowClassName}>
      {head && <div className="shrink-0">{head}</div>}
      <div className="flex-1 min-w-0">{body}</div>
      {tail && <div className="shrink-0">{tail}</div>}
    </div>
    {footer}
  </div>
);

export const ProgressBar: React.FC<{ pct: number; grad?: string }> = ({ pct }) => (
  <SegmentedProgressBar pct={pct} segments={10} heightClass="h-1.5" />
);

export const AreaBadge: React.FC<{ areas: AreaItem[]; areaId: string }> = ({ areas, areaId }) => {
  const a = getArea(areas, areaId);
  const spec = getAreaColorSpec(areas, areaId);
  return (
    <span
      title={a.n}
      className={`inline-flex items-center gap-1 text-[13.5px] px-2 py-0.5 rounded-full whitespace-nowrap ${
        spec.colClass || COL[a.c] || COL.blue
      }`}
    >
      <span
        className="w-2 h-2 rounded-full shrink-0"
        style={
          {
            '--domain-color': spec.dotHex,
            background:
              'radial-gradient(circle at 32% 30%, rgba(255, 255, 255, 0.85) 0%, var(--domain-color) 56%, rgba(31, 41, 55, 0.18) 100%)',
            boxShadow: '0 1px 2px rgba(31, 41, 55, 0.12)',
          } as React.CSSProperties
        }
      />
      <span>{a.ic}</span>
    </span>
  );
};

export const areaBorderClass = (areas: AreaItem[], areaId: string): string => {
  const a = getArea(areas, areaId);
  const spec = getAreaColorSpec(areas, areaId);
  return `border-l-2 pl-1.5 ${COLL[spec.key] || COLL[a.c] || COLL.denim}`;
};

export const GooglePill: React.FC<{
  onClick: () => void;
  onReconnect?: () => void;
  tick?: number;
}> = ({ onClick, onReconnect }) => {
  const s = gState();
  const handleClick = () => {
    if (s.needsReconnect && onReconnect) {
      onReconnect();
      return;
    }
    onClick();
  };
  return (
    <button
      onClick={handleClick}
      title={
        s.needsReconnect
          ? 'Phiên Google đã hết hạn — bấm để kết nối lại'
          : 'Cài đặt Google Calendar'
      }
      className={`text-[14px] px-3 py-1.5 rounded-full border whitespace-nowrap shrink-0 cursor-pointer transition ${s.cls}`}
    >
      📅 Google: {s.txt}
    </button>
  );
};
