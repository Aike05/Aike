export type DomainId = "fitness" | "study" | "discipline" | "creative" | "lifestyle";
export type AccentId = "coral" | "cobalt" | "moss" | "iris" | "amber";
export type AttributeId = "body" | "mind" | "focus" | "craft" | "spirit";
export type PlanStatus = "active" | "paused" | "archived";
export type TimeSlotId = "wakeup" | "morning" | "noon" | "afternoon" | "evening" | "night";
export type AuraGlyph = "sunrise" | "telescope" | "waves" | "sparkles" | "leaf";
export type AchievementTier = "bronze" | "silver" | "gold";

export interface TimeSlotDef {
  id: TimeSlotId;
  label: string;
  shortLabel: string;
  time: string;
  period: string;
  hint: string;
}

export interface AttributeDef {
  id: AttributeId;
  label: string;
  en: string;
  color: string;
}

export interface DomainDef {
  id: DomainId;
  label: string;
  en: string;
  tagline: string;
  attributeId: AttributeId;
  archetypeId: string;
  defaultTimeSlot: TimeSlotId;
  accent: AccentId;
  icon: string;
}

export interface ArchetypeDef {
  id: string;
  name: string;
  en: string;
  domainId: DomainId;
  glyph: AuraGlyph;
  color: string;
  tagline: string;
  description: string;
  quote: string;
}

export interface TemplateTaskDef {
  title: string;
  minutes: number;
}

export interface PlanTemplateDef {
  id: string;
  name: string;
  domainId: DomainId;
  blurb: string;
  why: string;
  weeks: number;
  daysOfWeek: number[];
  timeSlot: TimeSlotId;
  tasks: TemplateTaskDef[];
}

export interface AchievementDef {
  id: string;
  name: string;
  description: string;
  icon: string;
  tier: AchievementTier;
  metric: "checkins" | "bestStreak" | "xp" | "plansCreated" | "perfectDays" | "activePlans" | "attributes";
  target: number;
}

export interface Catalog {
  timeSlots: TimeSlotDef[];
  domains: DomainDef[];
  archetypes: ArchetypeDef[];
  attributes: AttributeDef[];
  templates: PlanTemplateDef[];
  achievements: AchievementDef[];
}

export interface PublicUser {
  id: string;
  name: string;
  email: string;
  archetypeId: string | null;
  motto: string;
  onboardingComplete: boolean;
  createdAt: string;
}

export interface Task {
  id: string;
  title: string;
  minutes: number;
  xp: number;
}

export interface Plan {
  id: string;
  title: string;
  domain: DomainId;
  why: string;
  startDate: string;
  weeks: number;
  daysOfWeek: number[];
  timeSlot: TimeSlotId;
  tasks: Task[];
  status: PlanStatus;
  createdAt: string;
  updatedAt: string;
}

export interface PlanTaskInput {
  title: string;
  minutes: number;
}

export interface PlanInput {
  title: string;
  domain: DomainId;
  why: string;
  startDate: string;
  weeks: number;
  daysOfWeek: number[];
  timeSlot?: TimeSlotId;
  tasks: PlanTaskInput[];
  status?: PlanStatus;
}

export interface Checkin {
  id: string;
  planId: string;
  taskId: string;
  date: string;
  xp: number;
  createdAt: string;
}

export interface LevelInfo {
  level: number;
  title: string;
  xp: number;
  currentLevelXp: number;
  nextLevelXp: number;
  progress: number;
  xpToNext: number;
}

export interface AttributeStat extends AttributeDef {
  xp: number;
  level: number;
  progress: number;
  xpToNext: number;
}

export interface AchievementStat extends AchievementDef {
  unlocked: boolean;
  progress: number;
  unlockedAt: string | null;
}

export interface AgendaTask {
  taskId: string;
  title: string;
  minutes: number;
  xp: number;
  done: boolean;
  checkinId: string | null;
}

export interface AgendaGroup {
  planId: string;
  planTitle: string;
  domain: DomainId;
  why: string;
  done: number;
  total: number;
  tasks: AgendaTask[];
}

export interface WeekDayStat {
  date: string;
  weekday: string;
  xp: number;
  count: number;
  planned: number;
  done: number;
  isToday: boolean;
  isFuture: boolean;
}

export interface DailyStat {
  xp: number;
  count: number;
}

export interface ActivityItem {
  id: string;
  planId: string;
  planTitle: string;
  taskId: string;
  taskTitle: string;
  date: string;
  xp: number;
  createdAt: string;
}

export interface PlanStat {
  planId: string;
  completionRate: number;
  checkedDays: number;
  scheduledDaysSoFar: number;
  scheduledDaysTotal: number;
  progressPercent: number;
  todayDone: number;
  todayTotal: number;
  totalXp: number;
  totalCheckins: number;
  isActiveToday: boolean;
}

export interface Stats {
  xp: number;
  levelInfo: LevelInfo;
  currentStreak: number;
  bestStreak: number;
  totalDays: number;
  totalCheckins: number;
  todayXp: number;
  weekXp: number;
  perfectDays: number;
  todayDone: number;
  todayTotal: number;
  todayProgress: number;
  todayChecked: boolean;
  attributes: AttributeStat[];
  achievements: AchievementStat[];
  week: WeekDayStat[];
  daily: Record<string, DailyStat>;
  agenda: AgendaGroup[];
  planStats: Record<string, PlanStat>;
  recentActivity: ActivityItem[];
}

export interface AppState {
  today: string;
  user: PublicUser;
  plans: Plan[];
  checkins: Checkin[];
  stats: Stats;
}

export interface CheckinEvent {
  action: "checked" | "unchecked";
  xpDelta: number;
  taskId: string;
  planId: string;
  date: string;
  leveledUp: boolean;
  levelBefore: number;
  levelAfter: number;
}

export interface AuthResponse {
  state: AppState;
}

export interface PlanResponse {
  state: AppState;
  plan: Plan;
}

export interface ToggleResponse {
  state: AppState;
  event: CheckinEvent;
}

export interface ApiErrorPayload {
  error: {
    code: string;
    message: string;
    fields?: Record<string, string>;
  };
}
