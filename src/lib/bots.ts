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
  allowedSymbols: string[];
  durations?: number[];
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
  minPayout: number;
  winRateFloor: number;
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
    allowedSymbols: ["R_100", "R_75", "R_50"],
    durations: [15, 20, 30],
    market: "Synthetic indices",
    strategy: "Trend follower",
    strategyKind: "trend",
    risk: "Conservative",
    riskScore: 1,
    accent: "#d7f36a",
    accentSoft: "rgba(215,243,106,0.14)",
    icon: "sunrise",
    stakeBase: 2,
    payout: 1.94,
    minPayout: 1.9,
    winRateFloor: 78.7,
    intervalSec: 6,
    durationSec: 20,
    recommended: true,
    modeledWinRate: 82.6,
    modeled30d: 84.2,
    modeledDrawdown: 3.8,
    trades30d: 1640,
    edge: 0.41,
    highlights: [
      "A+ trend filter",
      "82.6% modeled win rate",
      "Fast 20s rotations",
    ],
    idealFor: "Your first bot. Set it and forget it.",
  },
  {
    slug: "pulse",
    name: "Pulse",
    tagline: "Turns market rhythm into steady beats.",
    description:
      "Pulse rides short momentum bursts on Volatility 75. It only enters when short and long averages agree, then rotates quickly while keeping positions small.",
    symbol: "R_75",
    symbolLabel: "Volatility 75",
    allowedSymbols: ["R_75", "R_25"],
    durations: [24, 32, 42],
    market: "Synthetic indices",
    strategy: "Momentum pulse",
    strategyKind: "trend",
    risk: "Conservative",
    riskScore: 1,
    accent: "#9db8ff",
    accentSoft: "rgba(157,184,255,0.14)",
    icon: "wave",
    stakeBase: 2.2,
    payout: 1.92,
    minPayout: 1.9,
    winRateFloor: 78.7,
    intervalSec: 6,
    durationSec: 32,
    modeledWinRate: 81.2,
    modeled30d: 79.6,
    modeledDrawdown: 3.4,
    trades30d: 1880,
    edge: 0.36,
    highlights: [
      "Trend-aligned momentum",
      "81.2% modeled win rate",
      "32s cycles with tight sizing",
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
    allowedSymbols: ["R_25", "R_100", "R_75"],
    durations: [12, 18, 24],
    market: "Synthetic indices",
    strategy: "Range breakout",
    strategyKind: "breakout",
    risk: "Balanced",
    riskScore: 2,
    accent: "#b8a8ff",
    accentSoft: "rgba(184,168,255,0.15)",
    icon: "bolt",
    stakeBase: 3.4,
    payout: 2.02,
    minPayout: 1.9,
    winRateFloor: 78.7,
    intervalSec: 8,
    durationSec: 18,
    modeledWinRate: 84.1,
    modeled30d: 88.4,
    modeledDrawdown: 4.9,
    trades30d: 1220,
    edge: 0.45,
    highlights: [
      "Compression + breakout filter",
      "84.1% modeled win rate",
      "Fast 18s follow-through",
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
    allowedSymbols: ["BOOM500", "CRASH500", "BOOM1000", "CRASH1000"],
    durations: [8, 12, 18],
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
    minPayout: 1.9,
    winRateFloor: 78.7,
    intervalSec: 9,
    durationSec: 12,
    modeledWinRate: 80.3,
    modeled30d: 78.9,
    modeledDrawdown: 6.4,
    trades30d: 940,
    edge: 0.38,
    highlights: [
      "Spike + reversal confirmation",
      "80.3% modeled win rate",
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
    allowedSymbols: ["R_10"],
    durations: [30, 42, 60],
    market: "Synthetic indices",
    strategy: "Mean reversion",
    strategyKind: "reversion",
    risk: "Conservative",
    riskScore: 1,
    accent: "#ffc46b",
    accentSoft: "rgba(255,196,107,0.14)",
    icon: "moon",
    stakeBase: 1.4,
    payout: 1.94,
    minPayout: 1.9,
    winRateFloor: 78.7,
    intervalSec: 6,
    durationSec: 42,
    modeledWinRate: 86.8,
    modeled30d: 92.1,
    modeledDrawdown: 2.6,
    trades30d: 1860,
    edge: 0.5,
    highlights: [
      "Smallest stake per trade",
      "86.8% modeled win rate",
      "Calm 42s rotations",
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
