export type AreaColor = 'blue' | 'green' | 'amber' | 'violet' | 'rose' | 'cyan';

export interface AreaItem {
  id: string;
  n: string;
  ic: string;
  c: AreaColor | string;
}

export interface VisionItem {
  img: string;
  cap: string;
  area?: string;
  manifest?: string;
  linkedGoalId?: string;
}

export interface YearGoal {
  id: string;
  t: string;
  area: string;
  year?: number;
}

export type TrackingMode = 'counter' | 'checklist' | 'habit';

export type FocusTaskSourceType =
  | 'daily'
  | 'weekly'
  | 'goal_step'
  | 'monthly_step'
  | 'monthly_goal'
  | 'monthly_focus';

export interface ActiveFocusTask {
  sourceType: FocusTaskSourceType;
  id: string;
  title: string;
  parentId?: string;
  weekKey?: string;
  monthKey?: string;
  yearKey?: string;
}

export interface RibbonBookmark {
  type: 'task' | 'reflection';
  targetId: string;
  dateKey: string;
  label: string;
}

export interface RibbonHighlightTarget {
  type: 'task' | 'reflection';
  targetId: string;
  dateKey: string;
  nonce: number;
}

export interface GoalMoment {
  id: string;
  month: number;
  imageUrl: string;
  note: string;
  createdAt: string;
}

export interface MonthGoalSubtask {
  id: string;
  t: string;
  done: boolean;
  due?: string;
  pomodoroCount?: number;
  weekIndex?: number;
  weekKey?: string;
}

export interface MonthGoal {
  id: string;
  m: number;
  t: string;
  area: string;
  yid: string;
  due?: string;
  done: boolean;
  year?: number;
  nextStep?: string;
  coverImage?: string;
  subtasks?: MonthGoalSubtask[];
  trackingMode?: TrackingMode;
  metricCurrent?: number;
  metricTarget?: number;
  metricUnit?: string;
  linkedHabitIds?: string[];
  lastTouchedAt?: string;
  pomodoroCount?: number;
  linkedGoalId?: string;
  sourceActionId?: string;
  createdFromActionPlan?: boolean;
  assignedWeeks?: string[];
  moments?: GoalMoment[];
}

export interface WeekTask {
  id: string;
  t: string;
  area: string;
  mid: string;
  m: number;
  w: number;
  done: boolean;
  year?: number;
}

export interface DailySubtask {
  id: string;
  t: string;
  done: boolean;
}

export interface DailyTask {
  id: string;
  t: string;
  area: string;
  wid: string;
  mid: string;
  done: boolean;
  mit: boolean;
  date: string;
  start?: string;
  end?: string;
  startTime?: string;
  durationMinutes?: number;
  blockColor?: string;
  googleEventId?: string;
  subtasks?: DailySubtask[];
  matrixTag?: 'A' | 'B' | 'C' | 'D';
  rescheduleCount?: number;
  quadrant?: 'A' | 'B' | 'C' | 'D';
  syncId?: string;
  pomodoroCount?: number;
  scheduleMode?: 'fixed' | 'flexible';
  weeklyTarget?: number;
  order?: number;
  linkedGoalId?: string;
  linkedActionStepId?: string;
  createdAt?: number;
  updatedAt?: number;
  manualArea?: boolean;
  isStarredToday?: boolean;
  starredAt?: number;
  seriesId?: string;
}

export type LegendEffect = 'add' | 'half' | 'freeze' | 'none' | 'neg_half' | 'neg_one';

export interface HabitLegendItem {
  id: string;
  label: string;
  color: string; // hex color e.g. '#14b8a6'
  points?: number; // 1, 0.5, 0, -0.5, -1
  effect?: LegendEffect; // 'add' (1pt), 'half' (0.5pt keeps streak), 'freeze' (rest day freezes streak), 'none', 'neg_half' (-0.5pt), 'neg_one' (-1pt)
  keepStreak?: boolean; // true only on the unified 0-point level
  builtin?: boolean;
}

export type HabitLogValue = 1 | string;

export interface HabitItem {
  id: string;
  n: string;
  icon?: string;
  color?: string; // primary done color hex override
  area?: string; // linked area id
  restLimitPerWeek?: number; // max rest days/week protecting streak (default 2)
  legend?: HabitLegendItem[];
  hiddenBuiltins?: string[];
  log: Record<string, HabitLogValue>;
}

export interface StoreState {
  theme: 'light' | 'dark' | null;
  lastExport?: number;
  lastBackup?: number;
  sbc?: boolean;
  areas: AreaItem[];
  vision: VisionItem[];
  visionByYear?: Record<string, VisionItem[]>;
  years: YearGoal[];
  months: MonthGoal[];
  weeks: WeekTask[];
  daily: DailyTask[];
  habits: HabitItem[];
  refl: Record<string, string>;
  habSeed?: boolean;
  archiveYears?: Record<string, { archivedAt: number; rolledOverTo?: number }>;
}

export type TabId = 'goals' | 'monthly' | 'weekly' | 'daily' | 'habits' | 'calendar';

export interface GoogleRawEvent {
  id: string;
  status?: string;
  summary?: string;
  htmlLink?: string;
  location?: string;
  colorId?: string;
  start?: { date?: string; dateTime?: string };
  end?: { date?: string; dateTime?: string };
}

export interface CalendarMergedItem {
  t: string;
  app: boolean;
  area: string;
  done: boolean;
  allDay: boolean;
  date: string;
  start?: string;
  end?: string;
  unsynced?: boolean;
  gid: string;
  taskId?: string;
  colorId?: string;
  link: string;
  loc: string;
  sm?: number;
  em?: number;
  col?: number;
  n?: number;
}

export interface WishlistItem {
  id: string;
  title: string;
  note?: string;
  createdDateKey: string;
  bought: boolean;
}

