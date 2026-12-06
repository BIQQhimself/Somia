export type PlatformSettings = {
  signupEnabled: boolean;
  demoEnabled: boolean;
  maintenanceMode: boolean;
  maintenanceMessage: string;
  maxBotsPerUser: number;
  startingBalance: number;
  minPayout: number;
  shareEnabled: boolean;
};

export const DEFAULT_PLATFORM_SETTINGS: PlatformSettings = {
  signupEnabled: true,
  demoEnabled: true,
  maintenanceMode: false,
  maintenanceMessage: "Somnia is getting a quick tune-up. Bots and balances are safe.",
  maxBotsPerUser: 5,
  startingBalance: 1000,
  minPayout: 1.9,
  shareEnabled: true,
};

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function numeric(value: unknown, fallback: number) {
  if (value === null || value === undefined || value === "") return fallback;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export function normalizePlatformSettings(
  input: Partial<PlatformSettings> | null | undefined
): PlatformSettings {
  const merged = { ...DEFAULT_PLATFORM_SETTINGS, ...(input ?? {}) };
  return {
    signupEnabled: Boolean(merged.signupEnabled),
    demoEnabled: Boolean(merged.demoEnabled),
    maintenanceMode: Boolean(merged.maintenanceMode),
    maintenanceMessage:
      typeof merged.maintenanceMessage === "string" && merged.maintenanceMessage.trim()
        ? merged.maintenanceMessage.trim().slice(0, 240)
        : DEFAULT_PLATFORM_SETTINGS.maintenanceMessage,
    maxBotsPerUser: Math.round(clamp(numeric(merged.maxBotsPerUser, 5), 1, 5)),
    startingBalance: Math.round(clamp(numeric(merged.startingBalance, 1000), 100, 100_000)),
    minPayout: Math.round(clamp(numeric(merged.minPayout, 1.9), 1.9, 5) * 100) / 100,
    shareEnabled: Boolean(merged.shareEnabled),
  };
}
