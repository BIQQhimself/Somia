import type { RunDTO } from "./types";

export type BotEmotion =
  | "idle"
  | "focused"
  | "happy"
  | "cautious"
  | "sleeping"
  | "open"
  | "won"
  | "lost";

export type BotMood = BotEmotion;

const RECENT_MS = 14_000;

export function emotionForRun(run?: RunDTO | null, now = Date.now()): BotEmotion {
  if (!run) return "idle";
  if (run.openTrade) return "open";

  const last = run.lastTrade;
  const recent = Boolean(last && now - last.closedAt <= RECENT_MS);

  if (run.status !== "running") {
    if (recent && last?.outcome === "win") return "won";
    if (recent && last?.outcome === "loss") return "lost";
    return last?.outcome === "loss" ? "cautious" : "sleeping";
  }

  if (recent && last) return last.outcome === "win" ? "won" : "lost";
  if (run.guard.level >= 2) return "cautious";
  return "idle";
}
