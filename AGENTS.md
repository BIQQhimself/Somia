# Somnia — repository guide

Somnia is a dark, mobile-first Deriv bot experience. See `README.md` for product and setup.

## Commands

```bash
npm run dev
npm run build
npm run start
npm run lint
npx tsc --noEmit
```

The app is served from `http://localhost:3000`. After `npm run build`, restart `next start` so new chunks are served.

## Architecture

- `src/app/app/*` — authenticated shell, dashboard, bots, bot detail, activity, profile.
- `src/app/api/*` — auth, Deriv connection, dashboard, bots, activity, notifications, push, SSE market stream.
- `src/lib/engine.ts` — server-side bot tick loop, trade settlement, streaks, Risk Guard, notifications.
- `src/lib/bots.ts` — the five-bot catalog, risk presets, and `MAX_ACTIVE_BOTS`.
- `src/lib/demo.ts` — demo account seed with believable stats and trade history.
- `src/components/ui/*` — design tokens and primitives; `globals.css` holds the visual system.
- `src/lib/account.ts` — account DTOs, practice account creation, and `accountType` helpers.
- `src/lib/deriv/*` — API token (PAT) and OAuth (PKCE + state) connections, REST client, WebSocket/OTP manager, safety checks, execution, persistence, and DTOs.
- `src/components/deriv/*` — Deriv token/OAuth connection card, account controls, mode badge, and official wordmark.
- `tests/*.test.ts` — `node:test` suites run with `tsx`; no network calls.

## Deriv connection and execution model

- API token (PAT): `POST /api/deriv/connect` validates the pasted token against Deriv REST, encrypts it, stores `auth_method='pat'`, and syncs accounts. PAT calls send `Authorization: Bearer` plus `Deriv-App-ID`; the App ID comes from `DERIV_APP_ID`, then `DERIV_CLIENT_ID`, then `1089`.
- OAuth 2.0 Authorization Code + PKCE: `GET /api/deriv/oauth/start` stores a hashed, single-use state and encrypted verifier; `GET /api/deriv/oauth/callback` exchanges the code and syncs accounts. OAuth is optional when API token connection is available.
- `deriv_connections` stores the encrypted access token, expiry, and `auth_method` (`oauth` or `pat`). `deriv_trading_accounts` stores per-account balance, `enabled`, and `real_opt_in_at`. `profiles.active_deriv_account_id` selects the active account.
- `POST /api/deriv/accounts/{id}/enable` requires `ENABLE REAL TRADING` for real accounts; disabling an account settles its live runs where possible, stops them, and moves the active pointer to another enabled account or clears it.
- `POST /api/deriv/accounts/{id}/active` only selects enabled accounts. `POST /api/deriv/accounts/sync` refreshes balances, disables accounts missing from Deriv, and falls back from a disabled active account.
- The UI sends `accountId: "simulated"` explicitly when practice is selected; do not rely on an omitted account id, because omission resolves to the active Deriv account.
- Bots store `execution_mode` (`simulated` or `deriv`) and `deriv_account_id`. The start route rejects a live start when config, account state, opt-in, or stake validation fails.
- Live orders go through `src/lib/deriv/execution.ts`: OTP WebSocket, proposal, buy, duplicate client-order protection, fresh REST balance, and sell-at-target/stop management. `reconcileStoppedLiveTrades()` settles contracts that outlive a stopped run every 20 seconds.
- Request only the `trade` OAuth scope. OAuth access tokens do not need `Deriv-App-ID`; PAT connections always send it. `DERIV_SEND_APP_ID_HEADER=1` forces the header for OAuth too.
- `POST /api/deriv/disconnect` stops live runs and removes tokens/accounts but keeps `deriv_orders` as an audit trail.
- Deriv has no refresh token. Treat expiry or a `401` as `reconnect_required`; never silently fall back to simulated execution for a live run.
- Demo trading is the default. Real execution is opt-in and must remain explicit in copy and UI.

## Data and testing

- Local state lives in `.data/` (`somnia.db`, `enc.key`, WAL files). Delete `.data/` to reset.
- Signup creates a Somnia practice account immediately so first-bot onboarding never asks for Deriv. Onboarding capital updates that practice balance only before the first run. The login page's demo action or `POST /api/auth/demo` seeds a separate demo workspace.
- For browser tests, use `playwright-core` with `/usr/bin/chromium --no-sandbox`.
- Sessions are HTTP-only cookies named `somnia_session`; `/app` redirects to `/login` without one.
- The engine starts lazily via `ensureEngine()`. Market ticks are synthetic and shared through `src/lib/market.ts`.
- Dashboard totals use the active Deriv account only when at least one live run is trading on that account; otherwise they show the Somnia practice portfolio so simulated bot cards and the hero balance agree.

## Conventions

- Dark-only UI with mint/violet/gold accents, generous spacing, and Framer Motion for transitions.
- Label simulated, Deriv demo, and Deriv real execution distinctly. Never imply guaranteed returns.
- Never send an OAuth token to bulk-purchase endpoints; those require PATs. Somnia does not use them.
- Deriv tokens are AES-256-GCM encrypted; never return them to the client or log them.
- All mutating API routes call `isSameOrigin`; user data routes call `currentUser`.

## Trading engine (v2)

The shared engine is broker-agnostic and every bot uses it. Ports live in `src/lib/engine-v2/ports.ts`; the runtime implementation lives in `src/lib/engine.ts` and the Deriv adapter in `src/lib/deriv/execution.ts`.

- `src/lib/engine-v2/markets.ts` — the Deriv market catalog (synthetics, forex, crypto, metals, indices) with payout, spread, duration, correlation and session metadata. Bots no longer own a fixed symbol; the selector chooses the market.
- `src/lib/engine-v2/strategies.ts` — pure signal generators: trend, digit, breakout, spike reversal and mean reversion. Signals carry quality, direction and evidence.
- `src/lib/engine-v2/selector.ts` — filters by quality, payout breakeven, estimated expectancy, risk score and measured combo stats. Synthetic markets get a stricter margin. Every candidate carries `comboKey`, `expectedValue`, `breakevenWinRate` and `safetyMargin`.
- `src/lib/engine-v2/risk.ts` — hard server caps and normalized user settings. Stake never rises after losses; exposure, concurrency, correlation and daily-loss limits are enforced. Client input cannot raise `HARD_CAPS`.
- `src/lib/engine-v2/analytics.ts` — per bot/market/contract/duration stats, Wilson lower bound, control comparison, drawdown, OOS and the real-money gate. A combo needs 500 demo trades, positive expectancy lower bound, profit factor ≥ 1.05, a control p-value below 0.05, recent non-negative expectancy, and a stored out-of-sample pass.
- `src/lib/engine-v2/control.ts` — random-entry control trades, expiry settlement and `randomDirection`.
- `src/lib/engine-v2/backtest.ts` — walk-forward backtest with warm-up, train/test split, latency, slippage and out-of-sample checks. `src/lib/engine-v2/tuning.ts` produces pending proposals only; nothing auto-applies.
- `src/lib/engine-v2/service.ts` — DB-backed analytics/gate helpers. `src/lib/admin.ts` and `/admin` expose health, caps, combo gates, proposals, rollbacks, kill switches, validation runs and an append-only audit log. Set `SOMNIA_ADMIN_EMAILS` to enable it; tokens and secrets are never displayed.
- `trades` records `market_label`, `contract_type`, `duration_sec`, `score_json`, `expected_win_prob`, `expected_payout`, `expected_ev`, `actual_ev`, `environment`, and `combo_key`. `control_trades` records the random-entry baseline per environment; `engine_kill_switches`, `engine_parameter_sets`, `engine_parameter_proposals`, `engine_combo_validation` and `engine_audit` hold governance state.
- Engine steps are serialized (`stepping`, `processingRuns`) so overlapping intervals cannot open duplicate positions for a run.
- Practice and demo are simulated or demo execution. Real execution is locked until a combo passes the demo gate and an admin stores an out-of-sample validation; the engine also filters real selections to eligible combos. Copy must always say so.
- `tests/engine-v2.test.ts` covers breakeven math, weak-prior rejection, risk caps, gate requirements, random controls, random-series false positives and tuning proposals. Run `npm test`.

## Useful commands

```bash
npx tsc --noEmit
npm run lint
npm test
npm run build
./node_modules/.bin/next start -H 0.0.0.0 -p 12000
```
