import type { ContractType, MarketInfo } from "./types";

const SYNTHETIC_CONTRACTS: ContractType[] = [
  "CALL",
  "PUT",
  "DIGITEVEN",
  "DIGITODD",
  "MULTUP",
  "MULTDOWN",
];

const OPTION_CONTRACTS: ContractType[] = ["CALL", "PUT", "MULTUP", "MULTDOWN"];

function market(input: Omit<MarketInfo, "source" | "synthetic" | "contracts" | "payouts"> & {
  contracts?: ContractType[];
  payouts?: Partial<Record<ContractType, number>>;
  synthetic?: boolean;
}): MarketInfo {
  const contracts = input.contracts ?? (input.marketClass === "synthetic" ? SYNTHETIC_CONTRACTS : OPTION_CONTRACTS);
  return {
    ...input,
    synthetic: input.synthetic ?? input.marketClass === "synthetic",
    contracts,
    payouts: input.payouts ?? {
      CALL: 1.94,
      PUT: 1.94,
      DIGITEVEN: 1.92,
      DIGITODD: 1.92,
    },
    source: "catalog",
  };
}

export const MARKET_CATALOG: MarketInfo[] = [
  market({
    symbol: "R_10",
    label: "Volatility 10",
    marketClass: "synthetic",
    volatility: 0.00013,
    base: 6421.512,
    decimals: 3,
  }),
  market({
    symbol: "R_25",
    label: "Volatility 25",
    marketClass: "synthetic",
    volatility: 0.00034,
    base: 2716.845,
    decimals: 3,
  }),
  market({
    symbol: "R_50",
    label: "Volatility 50",
    marketClass: "synthetic",
    volatility: 0.00055,
    base: 248.63,
    decimals: 4,
  }),
  market({
    symbol: "R_75",
    label: "Volatility 75",
    marketClass: "synthetic",
    volatility: 0.00082,
    base: 104823.72,
    decimals: 2,
  }),
  market({
    symbol: "R_100",
    label: "Volatility 100",
    marketClass: "synthetic",
    volatility: 0.00108,
    base: 1633.47,
    decimals: 2,
  }),
  market({
    symbol: "BOOM500",
    label: "Boom 500",
    marketClass: "synthetic",
    volatility: 0.00042,
    base: 9427.63,
    decimals: 2,
  }),
  market({
    symbol: "CRASH500",
    label: "Crash 500",
    marketClass: "synthetic",
    volatility: 0.00042,
    base: 8642.11,
    decimals: 2,
  }),
  market({
    symbol: "BOOM1000",
    label: "Boom 1000",
    marketClass: "synthetic",
    volatility: 0.0003,
    base: 15782.4,
    decimals: 2,
  }),
  market({
    symbol: "CRASH1000",
    label: "Crash 1000",
    marketClass: "synthetic",
    volatility: 0.0003,
    base: 13421.8,
    decimals: 2,
  }),
  market({
    symbol: "frxEURUSD",
    label: "EUR/USD",
    marketClass: "forex",
    volatility: 0.00008,
    base: 1.0842,
    decimals: 5,
    session: { openHour: 0, closeHour: 23, weekdaysOnly: true },
    payouts: { CALL: 1.88, PUT: 1.88 },
  }),
  market({
    symbol: "frxGBPUSD",
    label: "GBP/USD",
    marketClass: "forex",
    volatility: 0.00009,
    base: 1.2671,
    decimals: 5,
    session: { openHour: 0, closeHour: 23, weekdaysOnly: true },
    payouts: { CALL: 1.87, PUT: 1.87 },
  }),
  market({
    symbol: "frxUSDJPY",
    label: "USD/JPY",
    marketClass: "forex",
    volatility: 0.00009,
    base: 149.32,
    decimals: 3,
    session: { openHour: 0, closeHour: 23, weekdaysOnly: true },
    payouts: { CALL: 1.88, PUT: 1.88 },
  }),
  market({
    symbol: "frxXAUUSD",
    label: "Gold/USD",
    marketClass: "commodity",
    volatility: 0.00018,
    base: 2034.5,
    decimals: 2,
    session: { openHour: 1, closeHour: 22, weekdaysOnly: true },
    payouts: { CALL: 1.9, PUT: 1.9 },
  }),
  market({
    symbol: "cryBTCUSD",
    label: "Bitcoin/USD",
    marketClass: "crypto",
    volatility: 0.0007,
    base: 43250,
    decimals: 2,
    payouts: { CALL: 1.86, PUT: 1.86 },
  }),
  market({
    symbol: "cryETHUSD",
    label: "Ethereum/USD",
    marketClass: "crypto",
    volatility: 0.0009,
    base: 2280,
    decimals: 2,
    payouts: { CALL: 1.85, PUT: 1.85 },
  }),
  market({
    symbol: "OTC_SPC",
    label: "US 500",
    marketClass: "index",
    volatility: 0.00012,
    base: 4780,
    decimals: 2,
    session: { openHour: 0, closeHour: 23, weekdaysOnly: true },
    payouts: { CALL: 1.9, PUT: 1.9 },
  }),
  market({
    symbol: "OTC_NDX",
    label: "US Tech 100",
    marketClass: "index",
    volatility: 0.00016,
    base: 16820,
    decimals: 2,
    session: { openHour: 0, closeHour: 23, weekdaysOnly: true },
    payouts: { CALL: 1.89, PUT: 1.89 },
  }),
];

export const LIVE_CONTRACT_TYPES: ContractType[] = ["CALL", "PUT", "DIGITEVEN", "DIGITODD"];

export function findMarket(symbol: string) {
  return MARKET_CATALOG.find((item) => item.symbol === symbol);
}

export function marketUniverse() {
  return MARKET_CATALOG;
}

export function isMarketOpen(market: MarketInfo, date = new Date()) {
  if (!market.session) return true;
  const day = date.getUTCDay();
  if (market.session.weekdaysOnly && (day === 0 || day === 6)) return false;
  const hour = date.getUTCHours();
  if (market.session.openHour <= market.session.closeHour) {
    return hour >= market.session.openHour && hour < market.session.closeHour;
  }
  return hour >= market.session.openHour || hour < market.session.closeHour;
}

export function correlationGroup(symbol: string) {
  if (symbol.startsWith("R_")) return "volatility-index";
  if (symbol.startsWith("BOOM") || symbol.startsWith("CRASH")) return "boom-crash";
  if (symbol === "frxXAUUSD") return "metals";
  if (symbol.startsWith("frx")) return "forex-major";
  if (symbol.startsWith("cry")) return "crypto";
  if (symbol.startsWith("OTC_")) return "us-index";
  return symbol;
}

export function contractsForDirection(direction: string, contracts: ContractType[]) {
  if (direction === "Up") return contracts.filter((item) => item === "CALL" || item === "MULTUP");
  if (direction === "Down") return contracts.filter((item) => item === "PUT" || item === "MULTDOWN");
  if (direction === "Even") return contracts.filter((item) => item === "DIGITEVEN");
  if (direction === "Odd") return contracts.filter((item) => item === "DIGITODD");
  return [];
}
