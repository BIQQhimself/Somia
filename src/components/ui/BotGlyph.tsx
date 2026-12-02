import { Flame, MoonStar, Sunrise, Waves, Zap } from "lucide-react";
import type { BotDefinition } from "@/lib/bots";
import { cn } from "@/lib/utils";

const ICONS = {
  sunrise: Sunrise,
  wave: Waves,
  bolt: Zap,
  flame: Flame,
  moon: MoonStar,
};

export function BotGlyph({
  bot,
  size = 46,
  className,
  dim = false,
}: {
  bot: BotDefinition;
  size?: number;
  className?: string;
  dim?: boolean;
}) {
  const Icon = ICONS[bot.icon];
  return (
    <span
      className={cn(
        "relative grid shrink-0 place-items-center rounded-[15px] border",
        className
      )}
      style={{
        width: size,
        height: size,
        background: `linear-gradient(145deg, ${bot.accentSoft}, rgba(255,255,255,0.02))`,
        borderColor: `${bot.accent}30`,
        boxShadow: `inset 0 1px 0 rgba(255,255,255,0.09), 0 8px 26px -14px ${bot.accent}88`,
      }}
    >
      <Icon
        size={size * 0.44}
        strokeWidth={1.7}
        style={{ color: bot.accent, opacity: dim ? 0.5 : 1 }}
      />
      <span
        className="absolute inset-x-2 bottom-0 h-px"
        style={{ background: `linear-gradient(90deg, transparent, ${bot.accent}55, transparent)` }}
      />
    </span>
  );
}
