export type RiskTier = "Conservative" | "Balanced" | "Bold";

export type BotIcon = "sunrise" | "wave" | "bolt" | "flame" | "moon";

export type StrategyKind = "trend" | "digit" | "breakout" | "spike" | "reversion";

export type BotDefinition = {
  slug: string;
  name: string;
  tagline: string;
  description: string;
  symbol: string;
  symbolLabel: string;
  market: string;
  strategy: string;
  strategyKind: StrategyKind;
  risk: RiskTier;
  riskScore: 1 | 2 | 3;
  accent: string;
  accentSoft: string;
  icon: BotIcon;
  stakeBase: number;
  payout: number;
  intervalSec: number;
  durationSec: number;
  recommended?: boolean;
  modeledWinRate: number;
  modeled30d: number;
  modeledDrawdown: number;
  trades30d: number;
  edge: number;
  highlights: string[];
  idealFor: string;
};

export const BOTS: BotDefinition[] = [
  {
    slug: "aurora",
    name: "Aurora",
    tagline: "Rides the trend, protects the downside.",
    description:
      "Aurora follows momentum on Volatility 100. It only enters when trend, momentum and volatility agree, then rotates quickly into the next clean setup.",
    symbol: "R_100",
    symbolLabel: "Volatility 100",
    market: "Synthetic indices",
    strategy: "Trend follower",
    strategyKind: "trend",
    risk: "Conservative",
    riskScore: 1,
    accent: "#3ee8a9",
    accentSoft: "rgba(62,232,169,0.14)",
    icon: "sunrise",
    stakeBase: 2,
    payout: 1.94,
    intervalSec: 7,
    durationSec: 42,
    recommended: true,
    modeledWinRate: 67.6,
    modeled30d: 41.8,
    modeledDrawdown: 8.6,
    trades30d: 1180,
    edge: 0.34,
    highlights: [
      "A+ trend filter",
      "Auto take-profit + tight stop",
      "Fast 42s rotations",
    ],
    idealFor: "Your first bot. Set it and forget it.",
  },
  {
    slug: "pulse",
    name: "Pulse",
    tagline: "Turns market rhythm into steady beats.",
    description:
      "Pulse reads the last-digit rhythm of Volatility 75. It only trades when one side is clearly dominant, keeping cycles fast and positions small.",
    symbol: "R_75",
    symbolLabel: "Volatility 75",
    market: "Synthetic indices",
    strategy: "Digit rhythm",
    strategyKind: "digit",
    risk: "Conservative",
    riskScore: 1,
    accent: "#6cc6ff",
    accentSoft: "rgba(108,198,255,0.14)",
    icon: "wave",
    stakeBase: 2.2,
    payout: 1.92,
    intervalSec: 5,
    durationSec: 28,
    modeledWinRate: 65.8,
    modeled30d: 36.4,
    modeledDrawdown: 6.9,
    trades30d: 1560,
    edge: 0.3,
    highlights: [
      "High-frequency digit rhythm",
      "Only trades a clear skew",
      "28s cycles with tight sizing",
    ],
    idealFor: "Traders who like frequent, small wins.",
  },
  {
    slug: "nova",
    name: "Nova",
    tagline: "Built for the moments markets break out.",
    description:
      "Nova watches Volatility 25 for compression, then commits only when price breaks the range with momentum. Sharp entries, faster exits.",
    symbol: "R_25",
    symbolLabel: "Volatility 25",
    market: "Synthetic indices",
    strategy: "Range breakout",
    strategyKind: "breakout",
    risk: "Balanced",
    riskScore: 2,
    accent: "#8f7dff",
    accentSoft: "rgba(143,125,255,0.15)",
    icon: "bolt",
    stakeBase: 3.4,
    payout: 2.02,
    intervalSec: 9,
    durationSec: 38,
    modeledWinRate: 63.2,
    modeled30d: 52.6,
    modeledDrawdown: 13.8,
    trades30d: 980,
    edge: 0.33,
    highlights: [
      "Compression + breakout filter",
      "Higher payout per win",
      "Fast 38s follow-through",
    ],
    idealFor: "A bit more upside, a bit more patience.",
  },
  {
    slug: "ember",
    name: "Ember",
    tagline: "Hunts the spike. Locks the reversal.",
    description:
      "Ember runs on Boom 500's sudden spikes. It waits for a stretched move and a reversal confirmation, then takes profit quickly and cuts risk fast.",
    symbol: "BOOM500",
    symbolLabel: "Boom 500",
    market: "Synthetic indices",
    strategy: "Spike sniper",
    strategyKind: "spike",
    risk: "Bold",
    riskScore: 3,
    accent: "#ff8a5b",
    accentSoft: "rgba(255,138,91,0.15)",
    icon: "flame",
    stakeBase: 2.6,
    payout: 2.15,
    intervalSec: 11,
    durationSec: 32,
    modeledWinRate: 60.4,
    modeled30d: 61.8,
    modeledDrawdown: 18.6,
    trades30d: 760,
    edge: 0.4,
    highlights: [
      "Spike + reversal confirmation",
      "Biggest payouts in the lineup",
      "Tight risk guard thresholds",
    ],
    idealFor: "Experienced users chasing bigger swings.",
  },
  {
    slug: "zen",
    name: "Zen",
    tagline: "Quiet compounding, night after night.",
    description:
      "Zen trades around the mean on Volatility 10. It waits for a real stretch away from average, then rotates quickly while keeping the smallest stake.",
    symbol: "R_10",
    symbolLabel: "Volatility 10",
    market: "Synthetic indices",
    strategy: "Mean reversion",
    strategyKind: "reversion",
    risk: "Conservative",
    riskScore: 1,
    accent: "#f2c46d",
    accentSoft: "rgba(242,196,109,0.14)",
    icon: "moon",
    stakeBase: 1.4,
    payout: 1.88,
    intervalSec: 6,
    durationSec: 46,
    modeledWinRate: 69.2,
    modeled30d: 28.7,
    modeledDrawdown: 4.8,
    trades30d: 1320,
    edge: 0.31,
    highlights: [
      "Smallest stake per trade",
      "Mean-reversion only",
      "Calm, fast 46s rotations",
    ],
    idealFor: "Slow and steady wins the night.",
  },
];

export const MAX_ACTIVE_BOTS = 5;

export const RISK_PRESETS: Record<
  RiskTier,
  { label: string; stakeMultiplier: number; description: string }
> = {
  Conservative: {
    label: "Conservative",
    stakeMultiplier: 0.7,
    description: "Smaller positions. Smoother nights.",
  },
  Balanced: {
    label: "Balanced",
    stakeMultiplier: 1,
    description: "The bot's recommended sizing.",
  },
  Bold: {
    label: "Bold",
    stakeMultiplier: 1.6,
    description: "Larger positions, bigger swings.",
  },
};

export function getBot(slug: string) {
  return BOTS.find((bot) => bot.slug === slug);
}

export function botByIdOrThrow(slug: string) {
  const bot = getBot(slug);
  if (!bot) throw new Error("Unknown bot");
  return bot;
}

export function riskGuardFor(bot: BotDefinition) {
  const base = bot.riskScore === 3 ? 8 : bot.riskScore === 2 ? 10 : 12;
  return {
    soft: base / 2,
    hard: base,
    pause: base + 6,
  };
}
