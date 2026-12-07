export type FxSnapshot = {
  base: "USD";
  rates: Record<string, number>;
  source: "live" | "fallback";
  updatedAt: number;
};

export const CURRENCY_OPTIONS = [
  "USD",
  "EUR",
  "GBP",
  "NGN",
  "ZAR",
  "KES",
  "GHS",
  "INR",
  "AUD",
  "CAD",
  "JPY",
  "CHF",
  "AED",
  "SAR",
  "BRL",
  "MXN",
  "PHP",
  "IDR",
  "MYR",
  "SGD",
  "TRY",
  "PLN",
  "SEK",
  "NOK",
  "DKK",
  "NZD",
  "HKD",
  "KRW",
  "THB",
  "VND",
] as const;

export const FALLBACK_RATES: Record<string, number> = {
  USD: 1,
  EUR: 0.92,
  GBP: 0.79,
  NGN: 1480,
  ZAR: 18.4,
  KES: 129,
  GHS: 12.5,
  INR: 83.2,
  AUD: 1.52,
  CAD: 1.36,
  JPY: 149,
  CHF: 0.88,
  AED: 3.67,
  SAR: 3.75,
  BRL: 5.05,
  MXN: 17.1,
  PHP: 56.5,
  IDR: 15800,
  MYR: 4.7,
  SGD: 1.34,
  TRY: 32.5,
  PLN: 3.95,
  SEK: 10.5,
  NOK: 10.7,
  DKK: 6.9,
  NZD: 1.64,
  HKD: 7.82,
  KRW: 1330,
  THB: 36,
  VND: 25400,
};

const REGION_CURRENCY: Record<string, string> = {
  US: "USD",
  GB: "GBP",
  IE: "EUR",
  DE: "EUR",
  FR: "EUR",
  ES: "EUR",
  IT: "EUR",
  NL: "EUR",
  BE: "EUR",
  AT: "EUR",
  PT: "EUR",
  FI: "EUR",
  GR: "EUR",
  LU: "EUR",
  SK: "EUR",
  SI: "EUR",
  EE: "EUR",
  LV: "EUR",
  LT: "EUR",
  MT: "EUR",
  CY: "EUR",
  NG: "NGN",
  ZA: "ZAR",
  KE: "KES",
  GH: "GHS",
  IN: "INR",
  AU: "AUD",
  CA: "CAD",
  JP: "JPY",
  CH: "CHF",
  AE: "AED",
  SA: "SAR",
  BR: "BRL",
  MX: "MXN",
  PH: "PHP",
  ID: "IDR",
  MY: "MYR",
  SG: "SGD",
  TR: "TRY",
  PL: "PLN",
  SE: "SEK",
  NO: "NOK",
  DK: "DKK",
  NZ: "NZD",
  HK: "HKD",
  KR: "KRW",
  TH: "THB",
  VN: "VND",
};

const TIMEZONE_CURRENCY: Record<string, string> = {
  "Europe/London": "GBP",
  "Europe/Dublin": "EUR",
  "Europe/Berlin": "EUR",
  "Europe/Paris": "EUR",
  "Europe/Madrid": "EUR",
  "Europe/Rome": "EUR",
  "Europe/Amsterdam": "EUR",
  "Europe/Brussels": "EUR",
  "Europe/Lisbon": "EUR",
  "Africa/Lagos": "NGN",
  "Africa/Johannesburg": "ZAR",
  "Africa/Nairobi": "KES",
  "Africa/Accra": "GHS",
  "Asia/Kolkata": "INR",
  "Asia/Calcutta": "INR",
  "Australia/Sydney": "AUD",
  "Australia/Melbourne": "AUD",
  "America/Toronto": "CAD",
  "America/Vancouver": "CAD",
  "Asia/Tokyo": "JPY",
  "Asia/Dubai": "AED",
  "Asia/Riyadh": "SAR",
  "America/Sao_Paulo": "BRL",
  "America/Mexico_City": "MXN",
  "Asia/Manila": "PHP",
  "Asia/Jakarta": "IDR",
  "Asia/Kuala_Lumpur": "MYR",
  "Asia/Singapore": "SGD",
  "Europe/Istanbul": "TRY",
  "Europe/Warsaw": "PLN",
  "Europe/Stockholm": "SEK",
  "Europe/Oslo": "NOK",
  "Europe/Copenhagen": "DKK",
  "Pacific/Auckland": "NZD",
  "Asia/Hong_Kong": "HKD",
  "Asia/Seoul": "KRW",
  "Asia/Bangkok": "THB",
  "Asia/Ho_Chi_Minh": "VND",
};

export function currencyForLocale(locale?: string, timezone?: string) {
  try {
    const parsed = locale ? new Intl.Locale(locale) : null;
    const region = parsed?.region;
    if (region && REGION_CURRENCY[region]) return REGION_CURRENCY[region];
  } catch {
    const region = locale?.split("-")[1]?.toUpperCase();
    if (region && REGION_CURRENCY[region]) return REGION_CURRENCY[region];
  }

  if (timezone && TIMEZONE_CURRENCY[timezone]) return TIMEZONE_CURRENCY[timezone];
  return "USD";
}

export function convertCurrency(
  amount: number,
  from: string,
  to: string,
  rates: Record<string, number>
) {
  if (!Number.isFinite(amount)) return Number.NaN;
  const source = from.toUpperCase();
  const target = to.toUpperCase();
  if (source === target) return amount;

  const sourceRate = rates[source];
  const targetRate = rates[target];
  if (!sourceRate || !targetRate) return Number.NaN;
  return (amount / sourceRate) * targetRate;
}

const ZERO_DECIMAL = new Set(["JPY", "KRW", "VND", "IDR", "CLP", "HUF", "ISK"]);

export function localMoney(value: number, currency: string, signed = false) {
  const formatter = new Intl.NumberFormat(undefined, {
    style: "currency",
    currency,
    minimumFractionDigits: ZERO_DECIMAL.has(currency) ? 0 : 2,
    maximumFractionDigits: ZERO_DECIMAL.has(currency) ? 0 : 2,
  });
  const formatted = formatter.format(Math.abs(value));
  if (signed) return `${value < 0 ? "−" : "+"}${formatted}`;
  return value < 0 ? `−${formatted}` : formatted;
}

export async function fetchUsdRates(): Promise<FxSnapshot> {
  try {
    const response = await fetch("https://open.er-api.com/v6/latest/USD", {
      next: { revalidate: 21600 },
      signal: AbortSignal.timeout(4500),
    });
    if (!response.ok) throw new Error("fx_unavailable");
    const payload = (await response.json()) as {
      result?: string;
      rates?: Record<string, number>;
      time_last_update_unix?: number;
    };
    if (payload.result !== "success" || !payload.rates) throw new Error("fx_invalid");

    const rates: Record<string, number> = { ...FALLBACK_RATES };
    for (const [code, value] of Object.entries(payload.rates)) {
      if (/^[A-Z]{3}$/.test(code) && Number.isFinite(value) && value > 0) rates[code] = value;
    }
    rates.USD = 1;

    return {
      base: "USD",
      rates,
      source: "live",
      updatedAt: (payload.time_last_update_unix ?? Date.now() / 1000) * 1000,
    };
  } catch {
    return { base: "USD", rates: FALLBACK_RATES, source: "fallback", updatedAt: Date.now() };
  }
}
