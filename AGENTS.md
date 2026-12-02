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
- `src/lib/deriv/*` — OAuth (PKCE + state), REST client, WebSocket/OTP manager, safety checks, execution, persistence, and DTOs.
- `src/components/deriv/*` — Deriv OAuth connection card, account controls, mode badge, and official wordmark.
- `tests/*.test.ts` — `node:test` suites run with `tsx`; no network calls.

## Deriv connection and execution model

- OAuth 2.0 Authorization Code + PKCE: `GET /api/deriv/oauth/start` stores a hashed, single-use state and encrypted verifier; `GET /api/deriv/oauth/callback` exchanges the code and syncs accounts.
- `deriv_connections` stores the encrypted access token and expiry. `deriv_trading_accounts` stores per-account balance, `enabled`, and `real_opt_in_at`. `profiles.active_deriv_account_id` selects the active account.
- `POST /api/deriv/accounts/{id}/enable` requires `ENABLE REAL TRADING` for real accounts; disabling an account settles its live runs where possible, stops them, and moves the active pointer to another enabled account or clears it.
- `POST /api/deriv/accounts/{id}/active` only selects enabled accounts. `POST /api/deriv/accounts/sync` refreshes balances, disables accounts missing from Deriv, and falls back from a disabled active account.
- The UI sends `accountId: "simulated"` explicitly when practice is selected; do not rely on an omitted account id, because omission resolves to the active Deriv account.
- Bots store `execution_mode` (`simulated` or `deriv`) and `deriv_account_id`. The start route rejects a live start when config, account state, opt-in, or stake validation fails.
- Live orders go through `src/lib/deriv/execution.ts`: OTP WebSocket, proposal, buy, duplicate client-order protection, fresh REST balance, and sell-at-target/stop management. `reconcileStoppedLiveTrades()` settles contracts that outlive a stopped run every 20 seconds.
- Request only the `trade` OAuth scope. OAuth access tokens do not need `Deriv-App-ID`; set `DERIV_SEND_APP_ID_HEADER=1` only for PAT-style auth.
- `POST /api/deriv/disconnect` stops live runs and removes tokens/accounts but keeps `deriv_orders` as an audit trail.
- Deriv has no refresh token. Treat expiry or a `401` as `reconnect_required`; never silently fall back to simulated execution for a live run.
- Demo trading is the default. Real execution is opt-in and must remain explicit in copy and UI.

## Data and testing

- Local state lives in `.data/` (`somnia.db`, `enc.key`, WAL files). Delete `.data/` to reset.
- A demo account is created by the login page's demo action or `POST /api/auth/demo`.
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

- Every bot is always looking for an A+ setup: trend uses EMA alignment + momentum + ATR, digit uses an even/odd skew z-score, breakout requires compression + a confirmed range break, spike waits for a stretched reversal, and reversion trades a stretch away from the mean.
- Entries carry `signal_quality`; size scales with quality (`effectiveStake`) and the Risk Guard level. Risk Guard levels cut size to 70% / 45%, and level 3 pauses for 8 minutes.
- A user-level shield runs across all bots: daily/weekly loss limits (2.5% / 5% daily, 6% / 10% weekly) reduce size or require stronger setups, and a profit lock at +5% / +10% daily protects gains. Bots keep running at reduced size.
- Trades use short holds (28–46s) with a 5–11s reset, an early partial at target (50% locked), a wider protective stop (loss cut to 70%), and a trailing target for the remainder. `entry_reason`, `exit_reason`, `partial_reason`, `signal_quality`, and `peak/trough_price` are persisted for transparency.
- UI surfaces reasons in bot detail, activity, dashboard recent trades, and open-trade state. Keep copy beginner-friendly: "setup", "target", "stop", "shield" rather than indicator jargon.
