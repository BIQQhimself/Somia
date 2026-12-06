import {
  addNotification,
  getTradeByClientOrderId,
  getTradeByContractId,
  listActiveRuns,
  openTrade,
  type RunRow,
  type TradeRow,
} from "@/lib/db";
import type { BotDefinition } from "@/lib/bots";
import type { Selection } from "@/lib/engine-v2/types";
import { gateForCombo } from "@/lib/engine-v2/service";
import { getBot } from "@/lib/bots";
import { logDerivEvent } from "./logging";
import { DerivRestError } from "./rest";
import { DerivSocketError } from "./ws";
import { connectionForAccount, accountForTrade, requireDerivConfig, restForUser } from "./service";
import { assertAccountEnabled, assertGlobalKillSwitch, DerivSafetyError, validateStake } from "./safety";
import {
  createDerivOrder,
  getDerivOrder,
  listPendingDerivOrders,
  updateDerivAccountBalance,
  updateDerivOrder,
} from "./store";
import type { DerivBuyReceipt, DerivOpenContract, DerivProposal } from "./types";

export type ExecutionSignal = {
  direction: "Up" | "Down" | "Even" | "Odd";
  quality: number;
  reason: string;
  durationSec: number;
};

export type LiveSettleResult = {
  exitPrice: number;
  pnl: number;
  outcome: "win" | "loss";
  exitReason: string;
  digit: number;
  brokerStatus: string;
  balanceAfter?: number;
};

export function contractTypeFor(direction: ExecutionSignal["direction"]) {
  if (direction === "Even") return "DIGITEVEN";
  if (direction === "Odd") return "DIGITODD";
  return direction === "Up" ? "CALL" : "PUT";
}

export function durationFor(bot: BotDefinition, signal: ExecutionSignal) {
  if (bot.strategyKind === "digit") return { duration: 1, unit: "t" as const };
  return { duration: Math.max(15, signal.durationSec), unit: "s" as const };
}

export function liveClientOrderId(run: RunRow, signal: ExecutionSignal, selection?: Selection) {
  return `${run.id}:${run.next_trade_at}:${selection?.comboKey ?? signal.direction}`.slice(0, 120);
}

export async function placeLiveOrder(input: {
  run: RunRow;
  bot: BotDefinition;
  signal: ExecutionSignal;
  stake: number;
  quote: number;
  selection?: Selection;
}) {
  const { run, bot, signal, stake, selection } = input;
  if (!run.deriv_account_id) {
    throw new DerivSafetyError("account_missing", "This bot has no Deriv account attached.");
  }
  const config = requireDerivConfig(run.user_id);
  assertGlobalKillSwitch(config.globalKillSwitch);
  const account = accountForTrade(run.user_id, run.deriv_account_id);
  assertAccountEnabled({
    enabled: Boolean(account.enabled),
    accountType: account.account_type,
    realOptInAt: account.real_opt_in_at,
  });
  if (selection) {
    const gate = gateForCombo(selection.comboKey, "demo");
    if (account.account_type === "real" && !gate.eligible) {
      throw new DerivSafetyError(
        "combo_not_validated",
        `Real trading is locked for ${selection.market.label} ${selection.contractType}: ${gate.reasons.join("; ")}.`
      );
    }
  } else if (account.account_type === "real") {
    throw new DerivSafetyError("selection_required", "Real trading needs a validated market and contract selection.");
  }

  const fresh = (await restForUser(run.user_id).listAccounts()).find(
    (item) => item.accountId === account.account_id
  );
  if (!fresh) {
    throw new DerivSafetyError("account_missing", "That Deriv account is no longer available.");
  }
  account.balance = fresh.balance;
  updateDerivAccountBalance(run.user_id, account.account_id, fresh.balance);
  const stakeCheck = validateStake({ stake, balance: account.balance, config });
  if (!stakeCheck.ok) throw new DerivSafetyError("stake_rejected", stakeCheck.reason);

  const clientOrderId = liveClientOrderId(run, signal, selection);
  const existing = getTradeByClientOrderId(clientOrderId);
  if (existing) return { tradeId: existing.id, contractId: existing.contract_id, duplicate: true };
  const pending = listPendingDerivOrders(run.user_id, account.account_id).find(
    (order) => order.run_id === run.id
  );
  if (pending) {
    logDerivEvent("warn", "live_order_pending", { runId: run.id, orderId: pending.id });
    return { tradeId: null, contractId: pending.contract_id, duplicate: true };
  }

  const contractType = selection?.contractType ?? contractTypeFor(signal.direction);
  const duration = selection
    ? { duration: selection.durationSec, unit: selection.durationUnit }
    : durationFor(bot, signal);
  const symbol = selection?.market.symbol ?? bot.symbol;
  const request = {
    amount: stakeCheck.stake,
    basis: "stake",
    contract_type: contractType,
    currency: account.currency,
    underlying_symbol: symbol,
    duration: duration.duration,
    duration_unit: duration.unit,
    _entryPrice: input.quote,
    _durationSec: selection?.durationSec ?? signal.durationSec,
    _direction: signal.direction,
  };
  const order = createDerivOrder({
    id: clientOrderId,
    userId: run.user_id,
    accountId: account.account_id,
    runId: run.id,
    request,
  });
  if (order.status !== "pending") {
    return { tradeId: getTradeByClientOrderId(order.id)?.id ?? null, contractId: order.contract_id, duplicate: true };
  }

  const { connection } = connectionForAccount(run.user_id, account.account_id);
  try {
    const proposal = await connection.request<{ proposal?: DerivProposal }>({
      proposal: 1,
      amount: stakeCheck.stake,
      basis: "stake",
      contract_type: contractType,
      currency: account.currency,
      underlying_symbol: symbol,
      duration: duration.duration,
      duration_unit: duration.unit,
      passthrough: { clientOrderId, runId: run.id },
    });
    const proposalId = proposal.proposal?.id;
    const askPrice = Number(proposal.proposal?.ask_price ?? 0);
    if (!proposalId || !Number.isFinite(askPrice) || askPrice <= 0) {
      throw new DerivSocketError("invalid_proposal", "Deriv did not return a valid price.");
    }

    const buy = await connection.request<{ buy?: DerivBuyReceipt }>({
      buy: proposalId,
      price: askPrice,
      passthrough: { clientOrderId, runId: run.id },
    });
    const receipt = buy.buy;
    if (!receipt?.contract_id) {
      throw new DerivSocketError("invalid_buy", "Deriv did not confirm the contract.");
    }

    updateDerivOrder(order.id, {
      contract_id: receipt.contract_id,
      status: "open",
      response_json: JSON.stringify(receipt),
    });
    updateDerivAccountBalance(run.user_id, account.account_id, Number(receipt.balance_after ?? account.balance));

    const tradeId = openTrade({
      runId: run.id,
      userId: run.user_id,
      symbol,
      direction: signal.direction,
      stake: Number(receipt.buy_price ?? stakeCheck.stake),
      entryPrice: input.quote,
      closesAt: Date.now() + duration.duration * 1000,
      marketLabel: selection?.market.label ?? bot.symbolLabel,
      contractType,
      durationSec: selection?.durationSec ?? signal.durationSec,
      scoreJson: selection ? JSON.stringify(selection.score) : null,
      expectedWinProb: selection?.estimatedWinRate ?? null,
      expectedPayout: selection?.payout ?? null,
      expectedEv: selection?.expectedValue ?? null,
      environment: account.account_type === "real" ? "real" : "demo",
      comboKey: selection?.comboKey ?? null,
      entryReason: signal.reason,
      signalQuality: signal.quality,
      broker: "deriv",
      accountId: account.account_id,
      contractId: receipt.contract_id,
      clientOrderId: order.id,
      brokerStatus: "open",
      brokerPayload: JSON.stringify({
        contract_type: contractType,
        payout: receipt.payout,
        longcode: receipt.longcode,
        transaction_id: receipt.transaction_id,
      }),
    });
    logDerivEvent("info", "live_order_placed", {
      userId: run.user_id,
      accountId: account.account_id,
      runId: run.id,
      contractId: receipt.contract_id,
    });
    return { tradeId, contractId: receipt.contract_id, duplicate: false };
  } catch (error) {
    const code = error instanceof Error && "code" in error ? String(error.code) : "order_failed";
    updateDerivOrder(order.id, { status: "failed", error: code });
    logDerivEvent("warn", "live_order_failed", { runId: run.id, code });
    throw error;
  }
}

export async function manageLiveTrade(input: {
  run: RunRow;
  trade: TradeRow;
}): Promise<LiveSettleResult | null> {
  const { run, trade } = input;
  if (!run.deriv_account_id || !trade.contract_id) return null;
  const { connection } = connectionForAccount(run.user_id, run.deriv_account_id);
  const response = await connection.request<{ proposal_open_contract?: DerivOpenContract }>({
    proposal_open_contract: 1,
    contract_id: trade.contract_id,
  });
  const contract = response.proposal_open_contract;
  if (!contract) return null;
  const profit = Number(contract.profit ?? 0);
  const buyPrice = Number(contract.buy_price ?? trade.entry_price);
  const exitPrice = Number(contract.exit_spot ?? contract.current_spot ?? trade.entry_price);
  const digit = Number(String(exitPrice).replace(/\D/g, "").slice(-1) || 0);
  const status = String(contract.status ?? "");
  const closed = Boolean(contract.is_expired) || Boolean(contract.is_sold) || ["won", "lost", "sold"].includes(status);

  if (closed) {
    const pnl = Math.round(profit * 100) / 100;
    return {
      exitPrice,
      pnl,
      outcome: pnl >= 0 ? "win" : "loss",
      exitReason:
        status === "won"
          ? "Deriv contract won at expiry."
          : status === "lost"
            ? "Deriv contract lost at expiry."
            : "Deriv contract closed.",
      digit,
      brokerStatus: status || "closed",
    };
  }

  // Binary contracts pay the full 1.9x only at expiry. Selling a winner early
  // truncates the payout and turns a positive-edge trade into a thin one, so
  // only cut a deeply losing contract.
  const stop = -Math.max(0.02, Number(trade.stake) * 0.8);
  const shouldSell = contract.is_valid_to_sell && profit <= stop;
  if (shouldSell) {
    const sell = await connection.request<{
      sell?: { sold_for?: number; balance_after?: number };
    }>({ sell: trade.contract_id, price: 0 });
    const soldFor = Number(sell.sell?.sold_for ?? 0);
    if (soldFor > 0) {
      const balanceAfter = Number(sell.sell?.balance_after ?? 0);
      if (balanceAfter > 0) updateDerivAccountBalance(run.user_id, run.deriv_account_id, balanceAfter);
      const pnl = Math.round((soldFor - buyPrice) * 100) / 100;
      return {
        exitPrice: soldFor,
        pnl,
        outcome: pnl >= 0 ? "win" : "loss",
        exitReason: "Live stop hit — sold on Deriv.",
        digit,
        brokerStatus: "sold",
        balanceAfter: balanceAfter > 0 ? balanceAfter : undefined,
      };
    }
  }
  return null;
}

export async function closeLiveTrade(run: RunRow, trade: TradeRow) {
  if (!run.deriv_account_id || !trade.contract_id) return null;
  const { connection } = connectionForAccount(run.user_id, run.deriv_account_id);
  const current = await connection.request<{ proposal_open_contract?: DerivOpenContract }>({
    proposal_open_contract: 1,
    contract_id: trade.contract_id,
  });
  const contract = current.proposal_open_contract;
  if (!contract) return null;
  if (!contract.is_valid_to_sell) {
    addNotification({
      userId: run.user_id,
      kind: "risk",
      title: "Deriv position left open",
      body: "The bot stopped, but this contract cannot be sold right now. It will settle at expiry on Deriv.",
      meta: { runId: run.id, contractId: trade.contract_id },
    });
    return null;
  }
  const sell = await connection.request<{ sell?: { sold_for?: number; balance_after?: number } }>({
    sell: trade.contract_id,
    price: 0,
  });
  const soldFor = Number(sell.sell?.sold_for ?? 0);
  if (!soldFor) return null;
  const balanceAfter = Number(sell.sell?.balance_after ?? 0);
  if (balanceAfter > 0) updateDerivAccountBalance(run.user_id, run.deriv_account_id, balanceAfter);
  const pnl = Math.round((soldFor - Number(contract.buy_price ?? trade.entry_price)) * 100) / 100;
  return {
    exitPrice: soldFor,
    pnl,
    outcome: pnl >= 0 ? ("win" as const) : ("loss" as const),
    exitReason: "Bot stopped — live contract sold on Deriv.",
    digit: 0,
    brokerStatus: "sold",
    balanceAfter: balanceAfter > 0 ? balanceAfter : undefined,
  };
}

export async function reconcileLiveRuns() {
  const runs = listActiveRuns().filter((run) => run.execution_mode === "deriv" && run.deriv_account_id);
  const byAccount = new Map<string, RunRow[]>();
  for (const run of runs) {
    const key = `${run.user_id}:${run.deriv_account_id}`;
    byAccount.set(key, [...(byAccount.get(key) ?? []), run]);
  }
  for (const group of byAccount.values()) {
    const run = group[0];
    if (!run.deriv_account_id) continue;
    try {
      const { rest } = connectionForAccount(run.user_id, run.deriv_account_id);
      const portfolio = await rest.listAccounts();
      const account = portfolio.find((item) => item.accountId === run.deriv_account_id);
      if (account) updateDerivAccountBalance(run.user_id, run.deriv_account_id, account.balance);
      for (const item of group) {
        const open = listPendingDerivOrders(item.user_id, run.deriv_account_id);
        for (const order of open) {
          if (order.status === "pending" && Date.now() - order.created_at > 120_000 && !order.contract_id) {
            updateDerivOrder(order.id, { status: "unknown", error: "No contract confirmed after reconnect." });
            addNotification({
              userId: item.user_id,
              kind: "risk",
              title: "Deriv order needs review",
              body: "A previous order was not confirmed by Deriv. Somnia paused that trade rather than placing a duplicate.",
              meta: { runId: item.id, orderId: order.id },
            });
          }
          if (order.contract_id && !getTradeByContractId(order.account_id, order.contract_id)) {
            ensureTradeForOrder(item, order);
          }
        }
      }
    } catch (error) {
      const code = error instanceof Error && "code" in error ? String(error.code) : "reconcile_failed";
      logDerivEvent("warn", "live_reconcile_failed", { accountId: run.deriv_account_id, code });
    }
  }
}

function ensureTradeForOrder(run: RunRow, order: ReturnType<typeof getDerivOrder> & object) {
  if (!order?.contract_id || !run.deriv_account_id) return;
  if (getTradeByContractId(run.deriv_account_id, order.contract_id)) return;
  const bot = getBot(run.bot_slug);
  if (!bot) return;
  let request: Record<string, unknown> = {};
  try {
    request = JSON.parse(order.request_json) as Record<string, unknown>;
  } catch {
    /* ignore */
  }
  const contractType = String(request.contract_type ?? "");
  const direction = String(
    request._direction ??
      (contractType === "DIGITEVEN"
        ? "Even"
        : contractType === "DIGITODD"
          ? "Odd"
          : contractType === "CALL"
            ? "Up"
            : "Down")
  );
  openTrade({
    runId: run.id,
    userId: run.user_id,
    symbol: bot.symbol,
    direction,
    stake: Number(request.amount ?? 0),
    entryPrice: Number(request._entryPrice ?? 0),
    closesAt: Date.now() + Number(request._durationSec ?? bot.durationSec) * 1000,
    entryReason: "Recovered from Deriv after reconnect.",
    signalQuality: 70,
    broker: "deriv",
    accountId: run.deriv_account_id,
    contractId: order.contract_id,
    clientOrderId: order.id,
    brokerStatus: "open",
  });
}

export function isLiveError(error: unknown) {
  return error instanceof DerivRestError || error instanceof DerivSocketError || error instanceof DerivSafetyError;
}

export function safeLiveError(error: unknown) {
  if (error instanceof DerivRestError) return error.safeMessage;
  if (error instanceof DerivSocketError) return error.safeMessage;
  if (error instanceof DerivSafetyError) return error.safeMessage;
  return "Deriv could not place the trade. The bot will retry.";
}

