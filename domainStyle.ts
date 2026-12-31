export type TaskDomainKey = 'learn' | 'work' | 'self';

export interface DomainBlockStyle {
  domain: TaskDomainKey;
  bg: string;
  border: string;
  accent: string;
  text: string;
  timeColor: string;
}

const DOMAIN_PRESETS: Record<TaskDomainKey, DomainBlockStyle> = {
  learn: {
    domain: 'learn',
    bg: '#FBF4E7',
    border: '#EADBBF',
    accent: '#C29B61',
    text: '#1E2530',
    timeColor: '#8A6D3B',
  },
  work: {
    domain: 'work',
    bg: '#EEF4FA',
    border: '#CFE0F0',
    accent: '#6488B4',
    text: '#1E2530',
    timeColor: '#3E628D',
  },
  self: {
    domain: 'self',
    bg: '#EFF6F1',
    border: '#CEE2D5',
    accent: '#7B9E87',
    text: '#1E2530',
    timeColor: '#4C7059',
  },
};

export const GOOGLE_EVENT_BLOCK_STYLE: DomainBlockStyle = {
  domain: 'work',
  bg: '#F3F1EC',
  border: '#E2DDD3',
  accent: '#B5ADA0',
  text: '#4B5563',
  timeColor: '#4B5563',
};

const normalizeHex = (hex?: string | null): string | null => {
  if (!hex) return null;
  const s = hex.trim();
  const full = /^#([0-9a-fA-F]{6})$/.exec(s);
  if (full) return `#${full[1].toUpperCase()}`;
  const short = /^#([0-9a-fA-F]{3})$/.exec(s);
  if (short) {
    const [r, g, b] = short[1].split('');
    return `#${r}${r}${g}${g}${b}${b}`.toUpperCase();
  }
  return null;
};

const mixHex = (hexA: string, hexB: string, ratioA: number): string => {
  const rA = parseInt(hexA.slice(1, 3), 16);
  const gA = parseInt(hexA.slice(3, 5), 16);
  const bA = parseInt(hexA.slice(5, 7), 16);
  const rB = parseInt(hexB.slice(1, 3), 16);
  const gB = parseInt(hexB.slice(3, 5), 16);
  const bB = parseInt(hexB.slice(5, 7), 16);
  const r = Math.round(rA * ratioA + rB * (1 - ratioA));
  const g = Math.round(gA * ratioA + gB * (1 - ratioA));
  const b = Math.round(bA * ratioA + bB * (1 - ratioA));
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`.toUpperCase();
};

export const inferTaskDomain = (areaName?: string | null, areaId?: string | null): TaskDomainKey => {
  const key = `${areaName || ''} ${areaId || ''}`;
  if (/học|study|learn/i.test(key)) return 'learn';
  if (/bản thân|personal|self|sức khỏe|health/i.test(key)) return 'self';
  return 'work';
};

/**
 * Shared pastel block style used by both Weekly Planner task cards and Daily
 * timeline blocks so the two tabs match 100%.
 * - If a parent goal `accentColor` (or explicit custom hex `blockColor`) is provided,
 *   mixes 11% over #FFFFFF for the background, 28% for the border, and uses the color
 *   for the 4px left accent stripe.
 */
export const getDomainBlockStyle = (params: {
  areaName?: string | null;
  areaId?: string | null;
  accentColor?: string | null;
  blockColor?: string | null;
}): DomainBlockStyle => {
  const domain = inferTaskDomain(params.areaName, params.areaId);
  const preset = DOMAIN_PRESETS[domain];
  const customHex = normalizeHex(params.blockColor) || normalizeHex(params.accentColor);
  if (!customHex) return preset;

  return {
    domain,
    bg: mixHex(customHex, '#FFFFFF', 0.11),
    border: mixHex(customHex, '#FFFFFF', 0.28),
    accent: customHex,
    text: '#1E2530',
    timeColor: mixHex(customHex, '#1E2530', 0.72),
  };
};
