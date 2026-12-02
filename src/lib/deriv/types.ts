export type DerivAccountType = "demo" | "real";

export type DerivConnectionStatus =
  | "connected"
  | "reconnect_required"
  | "revoked"
  | "error";

export type DerivTradingAccount = {
  accountId: string;
  accountType: DerivAccountType;
  currency: string;
  balance: number;
  status: "active" | "inactive" | string;
  group: string;
};

export type DerivOAuthToken = {
  access_token: string;
  token_type: "Bearer" | string;
  expires_in: number;
  scope?: string;
};

export type DerivApiErrorBody = {
  errors?: Array<{ status?: number; code?: string; message?: string }>;
  error?: { code?: string; message?: string };
};

export type DerivWebSocketMessage = {
  msg_type?: string;
  req_id?: number;
  error?: { code?: string; message?: string };
  subscription?: { id?: string };
  echo_req?: Record<string, unknown>;
  [key: string]: unknown;
};

export type DerivProposal = {
  id: string;
  ask_price: number;
  payout: number;
  spot?: number;
  spot_time?: number;
  longcode?: string;
  date_expiry?: number;
};

export type DerivBuyReceipt = {
  balance_after: number;
  buy_price: number;
  contract_id: number;
  longcode: string;
  payout: number;
  purchase_time: number;
  shortcode: string;
  start_time: number;
  transaction_id: number;
};

export type DerivOpenContract = {
  contract_id: number;
  contract_type: string;
  underlying_symbol: string;
  buy_price: string;
  payout: string;
  profit: string;
  status: string | null;
  is_expired: number;
  is_sold: number;
  is_valid_to_sell: number;
  sell_price: string | null;
  entry_spot: string | null;
  exit_spot: string | null;
  current_spot: string | null;
  date_start: number;
  date_expiry: number;
  purchase_time: number;
  longcode: string;
};

export type DerivPortfolioContract = {
  contract_id: number;
  contract_type: string;
  underlying_symbol: string;
  buy_price: number;
  payout: number;
  date_start: number;
  expiry_time: number;
  longcode: string;
  shortcode: string;
  currency: string;
};

export type DerivDiagnosticStep = {
  step: "config" | "account" | "dns" | "rest" | "otp" | "websocket";
  ok: boolean;
  message: string;
  code?: string;
};

export type DerivDiagnostic = {
  ok: boolean;
  checkedAt: number;
  steps: DerivDiagnosticStep[];
};
