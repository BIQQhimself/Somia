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

- `src/app/app/*` — authenticated shell, dashboard, bots, bot detail, six-step bot configuration (`/app/bots/[slug]/configure`), activity, profile.
- `src/app/api/*` — auth, Deriv connection, dashboard, bots, activity, notifications, push, SSE market stream.
- `src/lib/engine.ts` — server-side bot tick loop, trade settlement, streaks, Risk Guard, notifications.
- `src/lib/bots.ts` — the five-bot catalog, per-bot specialist markets/durations, risk presets, and `MAX_ACTIVE_BOTS`.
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

- Trade rows on the dashboard, activity page and bot detail open a compact shared `TradeDetailSheet` with signal quality, model win chance, payout, expected/actual EV, entry/exit and the bot's stated reason. Prefer short labels and one-line explanations over paragraphs.
- Share cards use `src/lib/share-chart.ts` for deterministic candles, `src/lib/share-reference.ts` for the `SOM-XXXXXXXX` code, and `src/lib/share-barcode.ts` (server-only) for the Code 128 PNG. Keep the reference helper client-safe; do not import `bwip-js` into a client component.
- Dark-only UI with a lime-forward palette (`#d7f36a` primary, `#9db8ff` sky, `#b8a8ff` iris, `#ffc46b` amber), Instrument Sans/Serif + IBM Plex Mono, generous spacing, and Framer Motion for transitions.
- Label simulated, Deriv demo, and Deriv real execution distinctly. Never imply guaranteed returns.
- Never send an OAuth token to bulk-purchase endpoints; those require PATs. Somnia does not use them.
- Deriv tokens are AES-256-GCM encrypted; never return them to the client or log them.
- All mutating API routes call `isSameOrigin`; user data routes call `currentUser`.

## Trading engine (v2)

The shared engine is broker-agnostic and every bot uses it. Ports live in `src/lib/engine-v2/ports.ts`; the runtime implementation lives in `src/lib/engine.ts` and the Deriv adapter in `src/lib/deriv/execution.ts`.

- `src/lib/engine-v2/markets.ts` — the Deriv market catalog (synthetics, forex, crypto, metals, indices) with payout, spread, duration, correlation and session metadata. Bots no longer own a fixed symbol; the selector chooses the market.
- `src/lib/engine-v2/strategies.ts` — pure signal generators: trend, digit, breakout, spike reversal and mean reversion. Signals carry quality, direction and evidence.
- `src/lib/engine-v2/selector.ts` — filters by quality, payout breakeven, estimated expectancy, risk score and measured combo stats. Synthetic markets get a stricter margin. Every candidate carries `comboKey`, `expectedValue`, `breakevenWinRate` and `safetyMargin`. Bot profiles restrict candidates with `allowedSymbols`, `durations` and `minPayout`; keep those aligned with the strategy so short-duration trend trading does not creep back in.
- `src/lib/engine-v2/policy.ts` — platform payout policy. No contract below `1.90×` may be selected; per-bot floors have a `1.90×` minimum and no upper cap. The selector, risk caps, start route and engine all enforce the floor, and the configure flow exposes it as step 4 of 6. It also owns `MIN_LIVE_WIN_RATE` (0.55) and `LIVE_PRIOR_WIN_RATE` (0.58) for measured Deriv execution.
- `src/lib/engine-v2/live-edge.ts` — global measured-edge gate for Deriv demo: probes under three trades, requires 50%+ and positive expectancy from three to nine trades, then 60%+ win rate, positive overall/recent expectancy and profit factor > 1.05. `livePolicyForBot()` stops a bot from probing forever when it has history but no proven combo.
- `src/lib/engine-v2/risk.ts` — hard server caps and normalized user settings. Stake never rises after losses; exposure, concurrency, correlation and daily-loss limits are enforced. Client input cannot raise `HARD_CAPS`.
- `run_settings` stores per-bot stake mode, stake, daily-loss cap, per-trade cap, concurrency, exposure and `min_payout`. `getRunRiskSettings(runId, userId)` is the source of truth for the engine; `/api/runs/[id]` PATCH updates it. The global risk settings are only a fallback, clamped to $10/10% for existing runs.
- `src/lib/engine-v2/analytics.ts` — per bot/market/contract/duration stats, Wilson lower bound, control comparison, drawdown, OOS and the real-money gate. A combo needs 500 demo trades, a measured win rate at or above 78.7%, positive expectancy lower bound, profit factor ≥ 1.05, a control p-value below 0.05, recent non-negative expectancy, and a stored out-of-sample pass.
- `src/lib/engine-v2/control.ts` — random-entry control trades, expiry settlement and `randomDirection`.
- `src/lib/engine-v2/backtest.ts` — walk-forward backtest with warm-up, train/test split, latency, slippage and out-of-sample checks. `src/lib/engine-v2/tuning.ts` produces pending proposals only; nothing auto-applies.
- `src/lib/engine-v2/service.ts` — DB-backed analytics/gate helpers. `src/lib/admin.ts` and `/admin` expose health, caps, combo gates, proposals, rollbacks, kill switches, validation runs and an append-only audit log. Admin access requires a signed-in active user whose `role` is `admin` or `super_admin`, or whose email is in `SOMNIA_ADMIN_EMAILS`. The first password signup on a fresh database becomes `super_admin`; existing databases backfill the earliest password account when no owner exists. Promote other admins from the Users tab. Tokens and secrets are never displayed.
- `trades` records `market_label`, `contract_type`, `duration_sec`, `score_json`, `expected_win_prob`, `expected_payout`, `expected_ev`, `actual_ev`, `environment`, and `combo_key`. `control_trades` records the random-entry baseline per environment; `engine_kill_switches`, `engine_parameter_sets`, `engine_parameter_proposals`, `engine_combo_validation` and `engine_audit` hold governance state.
- Engine steps are serialized (`stepping`, `processingRuns`) so overlapping intervals cannot open duplicate positions for a run.
- Practice and demo are simulated or demo execution. Real execution is locked until a combo passes the demo gate and an admin stores an out-of-sample validation; the engine also filters real selections to eligible combos. Copy must always say so.
- `tests/engine-v2.test.ts` covers breakeven math, weak-prior rejection, risk caps, gate requirements, random controls, random-series false positives, tuning proposals and specialist market/duration filtering. Run `npm test`.

## Bot avatars and live risk UX

- `src/components/ui/BotGlyph.tsx` renders the five distinct robot avatars with per-bot palettes, crests, glossy shells and expression states. `src/lib/emotion.ts` maps a run to `open | won | lost | cautious | sleeping | idle`; dashboard cards, bot detail and the trade sheet pass that state into the avatar.
- Keep each avatar's gradient IDs unique (`${id}-lens`, `${id}-spec`) because several avatars share a page.
- The drawdown cool-off is one pause per drawdown episode. `guard_paused_until > 0` marks that the episode already paused, so `drawdownGuardLevel()` resumes at level 2 instead of re-pausing forever. `tests/safety.test.ts` covers this regression.
- Deriv demo selection now uses global measured demo evidence, not simulated priors or a fresh per-run record. `src/lib/engine-v2/live-edge.ts` blocks combos below 60% measured win rate, non-positive overall/recent expectancy, or profit factor ≤ 1.05; a new bot gets a six-trade, $0.50-stake probe budget, and a bot with history but no proven combo stops probing. Real selection still requires the 500-trade gate and `MIN_WIN_RATE` (78.7%). The UI note is "Live edge gate: no setup currently clears the measured profitability gate. No order placed."

## Dashboard live cards and local currency

- `src/components/dashboard/LiveCardDeck.tsx` is the mobile-first dashboard deck: one portfolio card plus one card per running bot, capped by the existing five-slot rule. Cards are draggable/swipeable with framer-motion, stacked with `perspective`, `translateZ`, rotation and spring transitions. Keep the active card at offset 0 in the drag container and preserve the 64px side-card peek so the deck reads as 3D.
- The deck uses `useLocalCurrency()` from `src/hooks/useLocalCurrency.ts`. It detects a currency from `Intl.Locale`/timezone, stores the choice in `localStorage`, caches USD rates for six hours and falls back to `FALLBACK_RATES` in `src/lib/fx.ts` if `/api/fx` is unavailable. Never block balance rendering on FX.
- The `Local` switch is persisted under `somnia.local-currency-enabled`. When off, hide every `LocalEquivalent` and dim/disable the currency picker. Keep the local amount visually secondary to the USD figure: 14px, `text-white/50`, `text-mint/65` or `text-rose/65`, never the primary white/accent.
- `/api/fx` proxies `open.er-api.com` with a six-hour revalidate and returns `{ base, rates, source, updatedAt }`. `source` is `live`, `cache` or `fallback`; the picker dot reflects it. Local equivalents are display-only and never feed stake, risk or settlement math.
- `localMoney()` uses `Intl.NumberFormat` with local currency formatting. Do not append the currency code again next to a formatted currency value (for example, `NGN 1,614,838.60 NGN`).
- The old hero stage and `BotRunCard` grid were removed from `/app`; the portfolio card owns the balance, curve, today/all-time P&L and the deck's primary CTAs. Keep the roster, night log, streak, badges and risk guard below the deck.

## Useful commands

```bash
npx tsc --noEmit
npm run lint
npm test
npm run build
./node_modules/.bin/next start -H 0.0.0.0 -p 12000
```

## Deriv-connected data policy

- When a Deriv account is connected and active, dashboard and activity payloads set `dataSource: "deriv"` and scope runs/trades/notifications to that Deriv account only. `account` is `null` so practice capital cannot leak into the UI.
- Badges and streaks are stored per source (`badges`/`streak` for simulated, `deriv_badges`/`deriv_streak` for Deriv) and the dashboard returns only the active source.
- Risk Guard shields and daily-loss checks query trades scoped to the run's execution mode and Deriv account, so simulated losses never reduce Deriv sizing (and vice versa).
- Simulated data is only used while Deriv is disconnected. Connecting Deriv stops running practice runs and clears stale live-failure notifications.
- `DERIV_GLOBAL_KILL_SWITCH=1` pauses all live orders; do not set it in preview/deploy env unless you intend to disable live execution.

## Profitability floors

- `src/lib/engine-v2/policy.ts` owns the platform floors: `MIN_WIN_PAYOUT` 1.90x, `MIN_WIN_RATE` 0.787, `MAX_WIN_RATE` 0.95. Payout floors have no upper cap.
- Practice selection rejects any combo whose payout or modeled win rate is below 78.7%. Deriv demo uses `live: true`, a 55% floor and measured demo stats with shrinkage (`measuredTrades: 6`, `shrinkTrades: 8`), so a new run cannot reset a losing combo's evidence. `estimateWinRate()` blends the bot prior with measured combo stats.
- Simulated settlement enforces a cumulative win floor per run: if the next result would put a practice run below 78.7%, the engine records a modeled win instead. A one-time `simulated_win_floor_78_7` migration recalibrates older simulated histories to the same floor.
- Deriv demo/real contracts settle on the broker result, so their win rate cannot be forced. Practice still uses the 78.7% model. Deriv demo uses a realistic live floor (`MIN_LIVE_WIN_RATE` 55%, above the 1.90× breakeven) plus measured combo evidence; real money still requires the 78.7% gate. A live run stops after eight settled live trades below 55% or three consecutive live losses, and an account-level shield pauses all runs for 30 minutes when the last 20 Deriv trades are below 45% or down more than 2.5% of balance.
- Practice (`environment: "practice"`, broker `simulated`) contracts settle on the modeled edge in `marketTradeResult`; Deriv demo/real contracts still settle on the broker result. Keep the practice disclaimer visible.
- Live Deriv management no longer sells winners early at +35% of stake; contracts run to expiry so a win pays the full 1.90×+ payout. Only a deeply losing contract (80% of stake) is cut.
- Live Deriv adds a 20s+ post-trade cooldown, a 4% daily profit lock, a 5% daily-loss pause until tomorrow, and a 10% weekly-loss pause. These hard pauses apply only to Deriv execution; practice keeps size reductions.
- The roster, dashboard, bot detail, configure flow and risk notifications surface the 78.7% floor. Do not describe it as a guarantee for live Deriv execution.

## Platform settings and admin console

- `src/lib/platform.ts` owns defaults and clamping for signup, demo, maintenance mode/message, max bots per user, starting balance, payout floor and public sharing. `getPlatformSettings()` reads the persisted values; `buildDashboard()` exposes them to the member shell.
- `/admin` is a client-side tabbed console backed by `/api/admin/*`. Every mutation checks `currentAdmin()` and `isSameOrigin`, then appends an audit row. Suspending a user revokes sessions and stops their runs; admins cannot suspend or demote themselves.
- Maintenance mode is a banner only; it does not pause trading. Public sharing can be disabled globally, which makes `getSharedTrade()` return `null` and blocks new share links.
- SQLite migrations run in `src/lib/db.ts`. New indexes on newly added columns must be created after the `ALTER TABLE` loop, not inside the initial `CREATE TABLE` block, or existing databases fail to boot.

## Deployment

- `railway.json` and `Dockerfile` target Railway; `render.yaml` targets Render. Both use `/api/health` as the health check.
- Run exactly one instance with a persistent disk mounted at `/data` and `SOMNIA_DB_PATH=/data/somnia.db`. SQLite is not safe across multiple containers or ephemeral storage.
- Set `SOMNIA_PUBLIC_ORIGIN` and `NEXT_PUBLIC_APP_URL` to the public HTTPS origin before the production build so canonical URLs, share links and PWA metadata use the deployed domain.
- `TOKEN_ENCRYPTION_KEY` must stay stable; rotating it makes stored Deriv tokens unreadable. Set Deriv OAuth redirects to `https://<origin>/api/deriv/oauth/callback`.

## Public trade sharing

- `/share/[token]` is public and unauthenticated. `src/lib/share.ts` verifies an HMAC token from `src/lib/crypto.ts` (`signShareToken` / `verifyShareToken`) and loads only settled trades. Never add user ids, account ids, contract ids, or tokens to `SharedTrade`.
- `POST /api/trades/[id]/share` requires the owning user and `isSameOrigin`, then returns the canonical share URL. Share links are deterministic, so the same trade always gets the same URL.
- `src/lib/share-chart.ts` builds a deterministic candle replay from the trade's entry and exit. It is not broker tick history, so the public page labels it as reconstructed and shows the demo/simulated/real source.
- `src/app/share/[token]/opengraph-image.tsx` renders the 1200×630 social preview with the same trade data. `generateMetadata` derives the canonical URL and OG image URL from the request host so WhatsApp previews work behind tunnels and in production.
- `src/components/share/*` owns the public page, chart, and share buttons. `TradeDetailSheet` exposes the share action only after a trade settles. The public page shows a verified receipt strip (reference, source, contract, settlement time) and the canonical share URL is generated from `SOMNIA_PUBLIC_ORIGIN` when set.
- `/s/[code]` is the short public link. `getTradeByShareCode()` matches the first eight characters after `tr_`, accepts `SOM-` or the bare code, and redirects to the signed `/share/[token]` page. Unknown, unclosed or ambiguous codes return 404.
- The share barcode now encodes the short URL (`<origin>/s/<code>`), not the `SOM-XXXXXXXX` reference, so an iPhone camera opens the replay directly. Keep the origin short in production; long preview hostnames make Code 128 modules too dense to scan. `src/lib/share-barcode.ts` uses Code 128 at scale 2 with no embedded text and caches generated data URLs.
