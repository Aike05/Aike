import raw from "../../shared/catalog.json";
import type {
  AchievementDef,
  ArchetypeDef,
  AttributeDef,
  Catalog,
  DomainDef,
  DomainId,
  LevelInfo,
  Plan,
  PlanTemplateDef,
  Task,
  TimeSlotDef,
  TimeSlotId,
} from "../types";

export const catalog = raw as unknown as Catalog;
export const TIME_SLOTS = catalog.timeSlots;
export const DOMAINS = catalog.domains;
export const ARCHETYPES = catalog.archetypes;
export const ATTRIBUTES = catalog.attributes;
export const TEMPLATES = catalog.templates;
export const ACHIEVEMENTS = catalog.achievements;

const domainIndex = new Map<string, DomainDef>(DOMAINS.map((d) => [d.id, d]));
const slotIndex = new Map<string, TimeSlotDef>(TIME_SLOTS.map((slot) => [slot.id, slot]));
const archetypeIndex = new Map<string, ArchetypeDef>(ARCHETYPES.map((a) => [a.id, a]));
const attributeIndex = new Map<string, AttributeDef>(ATTRIBUTES.map((a) => [a.id, a]));
const templateIndex = new Map<string, PlanTemplateDef>(TEMPLATES.map((t) => [t.id, t]));
const achievementIndex = new Map<string, AchievementDef>(ACHIEVEMENTS.map((a) => [a.id, a]));

export function getDomain(id: DomainId | string | null | undefined): DomainDef {
  return domainIndex.get(id ?? "") ?? DOMAINS[0];
}

export function getTimeSlot(id: TimeSlotId | string | null | undefined): TimeSlotDef {
  return slotIndex.get(id ?? "") ?? TIME_SLOTS[0];
}

export function getDefaultTimeSlot(domainId: DomainId | string | null | undefined): TimeSlotId {
  return getDomain(domainId).defaultTimeSlot ?? "morning";
}

/** Resolve the slot for both new plans and legacy plans saved before timeSlot existed. */
export function resolvePlanTimeSlot(plan: Pick<Plan, "domain" | "timeSlot"> | null | undefined): TimeSlotId {
  if (plan?.timeSlot && slotIndex.has(plan.timeSlot)) return plan.timeSlot;
  return getDefaultTimeSlot(plan?.domain);
}

export function getTimeSlotIndex(id: TimeSlotId | string | null | undefined): number {
  return Math.max(0, TIME_SLOTS.findIndex((slot) => slot.id === id));
}

export function getArchetype(id: string | null | undefined): ArchetypeDef | null {
  return archetypeIndex.get(id ?? "") ?? null;
}

export function getAttribute(id: string | null | undefined): AttributeDef | null {
  return attributeIndex.get(id ?? "") ?? null;
}

export function getTemplate(id: string | null | undefined): PlanTemplateDef | null {
  return templateIndex.get(id ?? "") ?? null;
}

export function getAchievement(id: string): AchievementDef | null {
  return achievementIndex.get(id) ?? null;
}

export function templatesForArchetype(archetypeId: string | null | undefined): PlanTemplateDef[] {
  const archetype = getArchetype(archetypeId);
  if (!archetype) return [];
  return TEMPLATES.filter((t) => t.domainId === archetype.domainId);
}

export function taskXp(minutes: number): number {
  const safe = Number.isFinite(minutes) ? Math.max(0, minutes) : 0;
  return 10 + Math.min(3, Math.floor(safe / 20)) * 5;
}

export function taskXpFromTask(task: Task): number {
  return task.xp ?? taskXp(task.minutes);
}

export function totalTaskXp(tasks: Array<{ minutes: number }>): number {
  return tasks.reduce((sum, task) => sum + taskXp(task.minutes), 0);
}

export function levelStartXp(level: number): number {
  const n = Math.max(1, Math.floor(level));
  return 120 * (n - 1) + 30 * (n - 1) * (n - 2);
}

export function levelTitle(level: number): string {
  if (level <= 2) return "初行者";
  if (level <= 4) return "进阶者";
  if (level <= 6) return "探索者";
  if (level <= 9) return "领航者";
  return "传光者";
}

export function localLevelInfo(xp: number): LevelInfo {
  const safeXp = Math.max(0, Math.floor(xp));
  let level = 1;
  while (levelStartXp(level + 1) <= safeXp && level < 99) level += 1;
  const current = levelStartXp(level);
  const next = levelStartXp(level + 1);
  return {
    level,
    title: levelTitle(level),
    xp: safeXp,
    currentLevelXp: current,
    nextLevelXp: next,
    xpToNext: next - safeXp,
    progress: Math.max(0, Math.min(1, (safeXp - current) / (next - current))),
  };
}

export function levelBand(level: number): string {
  if (level <= 2) return "初行者";
  if (level <= 4) return "进阶者";
  if (level <= 6) return "探索者";
  if (level <= 9) return "领航者";
  return "传光者";
}

export const formatNumber = (n: number): string => new Intl.NumberFormat("zh-CN").format(Math.round(n));

export function formatMinutes(total: number): string {
  if (total < 60) return `${total} 分钟`;
  const h = Math.floor(total / 60);
  const m = total % 60;
  return m ? `${h} 小时 ${m} 分钟` : `${h} 小时`;
}

export function totalMinutes(tasks: Array<{ minutes: number }>): number {
  return tasks.reduce((sum, t) => sum + t.minutes, 0);
}

export const ROLE_GLYPHS: string[] = ARCHETYPES.map((a) => a.glyph);
