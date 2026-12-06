import "server-only";
import { addNotification, getDb, newId, updateProfile } from "./db";
import { BOTS, RISK_PRESETS } from "./bots";
import { findMarket } from "./engine-v2/markets";

/** Gives a fresh demo account a believable history so the app feels alive instantly. */
export function seedDemoWorkspace(userId: string, startingBalance = 1000) {
  const db = getDb();
  const now = Date.now();
  const yesterday = new Date(now - 86_400_000);
  const lastDayKey = `${yesterday.getFullYear()}-${String(yesterday.getMonth() + 1).padStart(
    2,
    "0"
  )}-${String(yesterday.getDate()).padStart(2, "0")}`;

  updateProfile(userId, {
    onboarded: 1,
    experience: "New",
    goal: "Grow savings",
    risk_comfort: "Balanced",
    capital: startingBalance,
    starting_balance: startingBalance,
    streak: 4,
    longest_streak: 4,
    last_streak_day: lastDayKey,
    badges: JSON.stringify(["first_light", "first_win", "night_owl"]),
  });

  const demoLogin = `DMO${Math.floor(100000 + Math.random() * 899999)}`;
  db.prepare(
    `INSERT INTO deriv_accounts
      (user_id, loginid, currency, balance, is_virtual, mode, token_cipher, token_last4, connected_at)
     VALUES (?, ?, 'USD', ?, 1, 'demo', NULL, NULL, ?)
     ON CONFLICT(user_id) DO NOTHING`
  ).run(userId, demoLogin, 10000, now - 3 * 86_400_000);

  const plans = [
    { slug: "aurora", wins: 49, losses: 9, risk: "Balanced", hours: 164 },
    { slug: "zen", wins: 44, losses: 8, risk: "Balanced", hours: 148 },
    { slug: "pulse", wins: 41, losses: 10, risk: "Conservative", hours: 120 },
  ];

  for (const plan of plans) {
    const bot = BOTS.find((item) => item.slug === plan.slug)!;
    const runId = newId("run_");
    const startedAt = now - plan.hours * 3_600_000;
    const stake =
      Math.round(
        bot.stakeBase * RISK_PRESETS[plan.risk as keyof typeof RISK_PRESETS].stakeMultiplier * 100
      ) / 100;
    const totalTrades = plan.wins + plan.losses;

    const outcomes: boolean[] = [
      ...Array.from({ length: plan.wins }, () => true),
      ...Array.from({ length: plan.losses }, () => false),
    ].sort(() => Math.random() - 0.5);
    // Close the session on a high note so today's P/L is positive.
    for (let index = totalTrades - 4; index < totalTrades; index++) outcomes[index] = true;

    const entryReason =
      bot.strategyKind === "digit"
        ? "Digit rhythm: one side clearly dominated the last 40 ticks."
        : bot.strategyKind === "trend"
          ? "Clean trend: averages aligned and momentum agreed."
          : bot.strategyKind === "breakout"
            ? "Range compressed, then price broke with momentum."
            : bot.strategyKind === "spike"
              ? "Spike stretched price; reversal setup confirmed."
              : "Price stretched away from its average; reversion setup.";
    const insertTrade = db.prepare(
      `INSERT INTO trades
        (id, run_id, user_id, symbol, direction, stake, entry_price, exit_price, outcome, pnl, digit,
         entry_reason, exit_reason, signal_quality, remaining_stake, market_label, contract_type,
         duration_sec, score_json, expected_win_prob, expected_payout, expected_ev, actual_ev,
         environment, combo_key, opened_at, closes_at, closed_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );

    const equity: { t: number; v: number }[] = [];
    const pendingTrades: Array<{
      id: string;
      direction: string;
      entry: number;
      exit: number;
      outcome: string;
      pnl: number;
      digit: number;
      entryReason: string;
      exitReason: string;
      at: number;
    }> = [];
    let running = 0;
    let peak = 0;
    let maxDrawdown = 0;
    let wins = 0;
    let losses = 0;

    for (let index = 0; index < totalTrades; index++) {
      const isRecent = index >= totalTrades - 4;
      const at = isRecent
        ? now - (totalTrades - index) * 6 * 60_000
        : startedAt + Math.round(((now - startedAt - 25 * 60_000) * (index + 1)) / (totalTrades + 1));
      const win = outcomes[index];
      const pnl = win
        ? Math.round(stake * (bot.payout - 1) * 100) / 100
        : -stake;
      const base = findMarket(bot.symbol)?.base ?? 1600;
      const entry = base * (1 + (Math.random() - 0.5) * 0.006);
      pendingTrades.push({
        id: newId("tr_"),
        direction: win ? "Up" : "Down",
        entry: Math.round(entry * 100) / 100,
        exit: Math.round((entry + (win ? 1.2 : -1.1)) * 100) / 100,
        outcome: win ? "win" : "loss",
        pnl,
        digit: Math.floor(Math.random() * 10),
        entryReason,
        exitReason: win ? "Target hit — profit locked." : "Stop hit — loss cut early.",
        at,
      });

      running = Math.round((running + pnl) * 100) / 100;
      peak = Math.max(peak, running);
      maxDrawdown = Math.max(maxDrawdown, Math.round((peak - running) * 100) / 100);
      if (win) wins++;
      else losses++;
      equity.push({ t: at + bot.durationSec * 1000, v: running });
    }

    const sampled = equity.filter(
      (_, index) => index % Math.max(1, Math.ceil(equity.length / 40)) === 0 || index === equity.length - 1
    );

    db.prepare(
      `INSERT INTO bot_runs
        (id, user_id, bot_slug, status, risk_tier, stake, pnl, wins, losses, trades, peak_pnl,
         max_drawdown, risk_level, equity, started_at, stopped_at, last_trade_at, next_trade_at, guard_paused_until)
       VALUES (?, ?, ?, 'running', ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, NULL, ?, ?, 0)`
    ).run(
      runId,
      userId,
      plan.slug,
      plan.risk,
      stake,
      running,
      wins,
      losses,
      totalTrades,
      Math.round(peak * 100) / 100,
      maxDrawdown,
      JSON.stringify(sampled),
      startedAt,
      now - 3 * 60_000,
      now + 20_000 + Math.floor(Math.random() * 30_000)
    );

    const expectedWinProb = bot.modeledWinRate / 100;
    const contractType = (direction: string) => (direction === "Up" ? "CALL" : "PUT");
    const scoreJson = JSON.stringify({
      signalQuality: bot.modeledWinRate,
      reasons: [entryReason, `${bot.strategy} setup`, "specialist market filter"],
    });

    for (const trade of pendingTrades) {
      const contract = contractType(trade.direction);
      insertTrade.run(
        trade.id,
        runId,
        userId,
        bot.symbol,
        trade.direction,
        stake,
        trade.entry,
        trade.exit,
        trade.outcome,
        trade.pnl,
        trade.digit,
        trade.entryReason,
        trade.exitReason,
        bot.modeledWinRate,
        stake,
        bot.symbolLabel,
        contract,
        bot.durationSec,
        scoreJson,
        expectedWinProb,
        bot.payout,
        Math.round((expectedWinProb * bot.payout - 1) * 100000) / 100000,
        Math.round((trade.pnl / stake) * 100000) / 100000,
        "practice",
        `${bot.slug}:${bot.symbol}:${contract}:${bot.durationSec}`,
        trade.at,
        trade.at + bot.durationSec * 1000,
        trade.at + bot.durationSec * 1000
      );
    }
  }

  addNotification({
    userId,
    kind: "welcome",
    title: "Your night shift is live",
    body: "Aurora, Zen and Pulse are watching the market. We'll nudge you when something matters.",
    meta: { seeded: true },
  });
  addNotification({
    userId,
    kind: "win",
    title: "Aurora closed a win",
    body: "+$1.88 while you were away. Three bots are still on watch.",
    meta: { runId: "seeded" },
  });
  addNotification({
    userId,
    kind: "risk",
    title: "Risk Guard protected you",
    body: "Zen trimmed its position size during a short drawdown, then recovered.",
    meta: { runId: "seeded" },
  });

}
