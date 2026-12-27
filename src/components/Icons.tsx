import {
  BookOpen,
  CalendarCheck,
  CalendarClock,
  CloudSun,
  Coffee,
  CircleCheck,
  Compass,
  Dumbbell,
  Flame,
  Flower2,
  Layers,
  LayoutGrid,
  Leaf,
  Palette,
  Sparkles,
  Star,
  SunMedium,
  Sunrise,
  Sunset,
  Telescope,
  Trophy,
  Waves,
  MoonStar,
  Zap,
  type LucideIcon,
  type LucideProps,
} from "lucide-react";
import type { DomainId, TimeSlotId } from "../types";

const DOMAIN_ICONS: Record<string, LucideIcon> = {
  dumbbell: Dumbbell,
  "book-open": BookOpen,
  compass: Compass,
  palette: Palette,
  leaf: Leaf,
};

const ACHIEVEMENT_ICONS: Record<string, LucideIcon> = {
  sparkles: Sparkles,
  flame: Flame,
  "calendar-check": CalendarCheck,
  trophy: Trophy,
  zap: Zap,
  star: Star,
  "layout-grid": LayoutGrid,
  "circle-check": CircleCheck,
  layers: Layers,
  "flower-2": Flower2,
};

const AURA_ICONS: Record<string, LucideIcon> = {
  sunrise: Sunrise,
  telescope: Telescope,
  waves: Waves,
  sparkles: Sparkles,
  leaf: Leaf,
};

const TIME_SLOT_ICONS: Record<string, LucideIcon> = {
  wakeup: Sunrise,
  morning: SunMedium,
  noon: Coffee,
  afternoon: CloudSun,
  evening: Sunset,
  night: MoonStar,
};

export function DomainIcon({ domain, ...props }: { domain: DomainId | string } & LucideProps) {
  const Icon = DOMAIN_ICONS[
    domain === "fitness" ? "dumbbell"
    : domain === "study" ? "book-open"
    : domain === "discipline" ? "compass"
    : domain === "creative" ? "palette"
    : "leaf"
  ] ?? Sparkles;
  return <Icon aria-hidden="true" {...props} />;
}

export function DomainIconByKey({ icon, ...props }: { icon: string } & LucideProps) {
  const Icon = DOMAIN_ICONS[icon] ?? Sparkles;
  return <Icon aria-hidden="true" {...props} />;
}

export function AchievementIcon({ icon, ...props }: { icon: string } & LucideProps) {
  const Icon = ACHIEVEMENT_ICONS[icon] ?? Trophy;
  return <Icon aria-hidden="true" {...props} />;
}

export function AuraIcon({ glyph, ...props }: { glyph: string } & LucideProps) {
  const Icon = AURA_ICONS[glyph] ?? Sparkles;
  return <Icon aria-hidden="true" {...props} />;
}

export function TimeSlotIcon({ slot, ...props }: { slot: TimeSlotId | string } & LucideProps) {
  const Icon = TIME_SLOT_ICONS[slot] ?? CalendarClock;
  return <Icon aria-hidden="true" {...props} />;
}
