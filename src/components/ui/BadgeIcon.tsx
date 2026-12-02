import {
  Coins,
  Crown,
  Flame,
  Layers,
  MoonStar,
  ShieldCheck,
  Sparkles,
  Trophy,
} from "lucide-react";
import type { BadgeDef } from "@/lib/gamification";

const ICONS = {
  sparkles: Sparkles,
  trophy: Trophy,
  moon: MoonStar,
  flame: Flame,
  crown: Crown,
  shield: ShieldCheck,
  coins: Coins,
  layers: Layers,
};

export function BadgeIcon({ badge, size = 16 }: { badge: BadgeDef; size?: number }) {
  const Icon = ICONS[badge.icon];
  return <Icon size={size} />;
}
