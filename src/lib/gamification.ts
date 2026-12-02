export type BadgeDef = {
  id: string;
  name: string;
  description: string;
  hint: string;
  accent: string;
  icon: "sparkles" | "trophy" | "moon" | "flame" | "crown" | "shield" | "coins" | "layers";
};

export const BADGES: BadgeDef[] = [
  {
    id: "first_light",
    name: "First Light",
    description: "Closed your first simulated trade.",
    hint: "Start any bot",
    accent: "#3ee8a9",
    icon: "sparkles",
  },
  {
    id: "first_win",
    name: "First Win",
    description: "Your first winning trade landed.",
    hint: "Win one trade",
    accent: "#6cc6ff",
    icon: "trophy",
  },
  {
    id: "night_owl",
    name: "Night Owl",
    description: "Profited between midnight and 5am.",
    hint: "Let a bot work overnight",
    accent: "#b9a6ff",
    icon: "moon",
  },
  {
    id: "streak_3",
    name: "On a Roll",
    description: "Three winning days in a row.",
    hint: "Win 3 days straight",
    accent: "#f2c46d",
    icon: "flame",
  },
  {
    id: "streak_7",
    name: "Unbroken",
    description: "A full week of winning days.",
    hint: "Win 7 days straight",
    accent: "#ffb26b",
    icon: "crown",
  },
  {
    id: "guardian",
    name: "Guardian",
    description: "Risk Guard stepped in to protect you.",
    hint: "Hit your first drawdown",
    accent: "#8f7dff",
    icon: "shield",
  },
  {
    id: "profit_25",
    name: "$25 Club",
    description: "$25 in simulated profit, banked.",
    hint: "Reach $25 profit",
    accent: "#3ee8a9",
    icon: "coins",
  },
  {
    id: "full_house",
    name: "Full House",
    description: "Five bots running at once.",
    hint: "Run all five bots",
    accent: "#ff617f",
    icon: "layers",
  },
];

export function badgeById(id: string) {
  return BADGES.find((badge) => badge.id === id);
}

export type RiskGuardState = {
  level: number;
  active: boolean;
  factor: number;
  label: string;
  detail: string;
  paused: boolean;
};

export const GUARD_FACTORS = [1, 0.7, 0.45, 0];

export function guardState(run: {
  risk_level: number;
  guard_paused_until: number;
  max_drawdown: number;
  stake: number;
  guard_note?: string;
}): RiskGuardState {
  const level = run.risk_level;
  const paused = run.guard_paused_until > Date.now();
  if (paused) {
    return {
      level: 3,
      active: true,
      factor: 0,
      label: "Cooling off",
      detail: "Trading paused briefly to let volatility settle.",
      paused: true,
    };
  }
  const label = run.guard_note?.startsWith("Profit lock")
    ? "Profit lock"
    : run.guard_note?.startsWith("Daily shield") || run.guard_note?.startsWith("Weekly shield")
      ? "Loss shield"
      : level >= 2
        ? "Defensive"
        : "Shielding";
  if (level >= 2) {
    return {
      level,
      active: true,
      factor: GUARD_FACTORS[level] ?? 0.45,
      label,
      detail: run.guard_note || "Position size cut by 55% while the bot recovers.",
      paused: false,
    };
  }
  if (level === 1) {
    return {
      level,
      active: true,
      factor: 0.7,
      label,
      detail: run.guard_note || "Position size reduced by 30% during drawdown.",
      paused: false,
    };
  }
  return {
    level: 0,
    active: false,
    factor: 1,
    label: "Protected",
    detail: "Full sizing. Daily and weekly shields standing by.",
    paused: false,
  };
}
