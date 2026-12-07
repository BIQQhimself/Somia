# Somnia

**Your money works the night shift.**

Somnia is a mobile-first, installable trading-bot experience built for Deriv. Five hand-tuned bots run on synthetic indices around the clock, with automatic risk reduction, live charts, and a calm "while you slept" dashboard.

> Demo trading is the default. Real-money execution is opt-in after connecting a Deriv account with an API token or OAuth. Trading carries risk; never invest money you cannot afford to lose. Modeled performance is illustrative, not a forecast or financial advice.

## Stack

- Next.js 15 (App Router) + React 19 + TypeScript
- Tailwind CSS v4 + Framer Motion
- TradingView Lightweight Charts for live prices
- SQLite via Node's built-in `node:sqlite` (Node 24+) for local persistence
- Web Push (VAPID) + a custom service worker for installable PWA support

## Getting started

```bash
npm install
npm run dev        # http://localhost:3000
npm run build
npm run start
```

A demo account is one tap away from the login screen. Local data lives in `.data/` (ignored by git). Delete that directory to reset all accounts, bots, and settings.

### First account is the owner

On a fresh deployment, the first account created with a password becomes the **super admin**. Demo sessions never claim ownership. Existing databases without an owner promote their earliest password account on startup. Sign up immediately after the site is live, then open `/admin` to review users, risk controls, audit logs and platform settings. The super admin cannot be suspended, demoted or password-reset by other admins.

## Deploy on Railway

See [RAILWAY.md](./RAILWAY.md). The short version: use the included Dockerfile, run Node 24, mount a persistent volume at `/data`, set `SOMNIA_DB_PATH=/data/somnia.db`, and keep the service at one replica.

## Environment

Somnia practice mode works without Deriv credentials. To trade Deriv demo or real, connect a Deriv API token in Profile; OAuth is optional.

Copy `.env.example` to `.env.local`. API token connections work with the default App ID; set `DERIV_APP_ID` for your own Deriv app. The full list lives in `.env.example`.

| Variable | Purpose |
| --- | --- |
| `DERIV_APP_ID` | App ID sent with API token (PAT) requests. Defaults to `1089`. |
| `DERIV_CLIENT_ID` | Optional App ID from a Deriv OAuth app. OAuth is not required for token connections. |
| `DERIV_OAUTH_REDIRECT_URI` | Must exactly match the redirect URL registered on Deriv. Use `/api/deriv/oauth/callback`. |
| `DERIV_OAUTH_CLIENT_SECRET` | Only for a confidential client. Public PKCE clients leave it blank. |
| `DERIV_SCOPES` | Defaults to `trade`. Do not request withdrawal or payment scopes. |
| `DERIV_GLOBAL_KILL_SWITCH` | `1` blocks every live order without stopping the UI. |
| `DERIV_MIN_STAKE`, `DERIV_MAX_STAKE`, `DERIV_MAX_STAKE_PCT` | Server-side live stake limits. Defaults: `0.35`, `50`, `0.05`. |
| `SOMNIA_PUBLIC_ORIGIN` | Public HTTPS origin used in OAuth redirects. |
| `TOKEN_ENCRYPTION_KEY` | Key used to encrypt Deriv tokens. Falls back to a generated local key in `.data/enc.key`. |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` | Web Push keys and contact. Generated locally when omitted. |
| `SOMNIA_DB_PATH` | Override the SQLite database path. |

For production, set `TOKEN_ENCRYPTION_KEY`, `SOMNIA_PUBLIC_ORIGIN`, and stable VAPID keys so tokens, redirects, and push subscriptions survive restarts.

### Connect Deriv with an API token

1. Open the Deriv developer dashboard → **Applications** and use a PAT-type app.
2. Create a token with **Read** and **Trade** enabled. Do not enable withdrawal or payment scopes.
3. In Somnia, open **Profile → Deriv accounts**, paste the token and the app's **App ID**, then tap **Connect with API token**.
4. Demo accounts are enabled immediately. Real accounts require the typed confirmation and remain off until enabled.

The token is validated against Deriv before it is stored, then encrypted with AES-256-GCM. PAT requests send `Authorization: Bearer` plus `Deriv-App-ID` from the token form, falling back to `DERIV_APP_ID`, then `DERIV_CLIENT_ID`, then `1089`. The App ID must belong to the same Deriv application that created the token. Disconnect deletes the stored token and stops live bots.

### Optional: OAuth

1. Create an OAuth application at <https://developers.deriv.com/dashboard>.
2. Register `https://YOUR_HOST/api/deriv/oauth/callback` as a redirect URL.
3. Request the `trade` scope.
4. Put `DERIV_CLIENT_ID` and `DERIV_OAUTH_REDIRECT_URI` in `.env.local` and restart.

OAuth access tokens expire (currently 30 days). Deriv does not issue refresh tokens, so Somnia marks the connection as needing reconnect when the token expires or a call returns `401`.

## What is inside

- **Auth** — email/password signup, login, demo access, 30-day HTTP-only cookie sessions, bcrypt hashing, and login rate limits.
- **Deriv connection** — API token (PAT) validation plus optional OAuth 2.0 PKCE, AES-256-GCM encryption at rest, demo and real account discovery, explicit real-money opt-in, reconnect guidance, and one-tap disconnect.
- **Broker execution** — demo and live contracts use Deriv's WebSocket trading API with an OTP per account. Server-side stake caps, fresh balance checks, a global kill switch, duplicate-order protection, and auto-stop after repeated broker failures.
- **Five bots** — Aurora, Pulse, Nova, Ember, and Zen, each with its own market, strategy, risk profile, and copy. Maximum of five active bots.
- **Beginner onboarding** — four questions shown only before the first bot starts. Answers tune position sizing and Risk Guard.
- **Risk Guard** — when a run enters drawdown it cuts position size to 70%, then 45%, then pauses the bot and explains why in a notification. It applies to both simulated and live runs.
- **Live experience** — SSE tick feed, premium price charts, a swipeable 3D card deck with the portfolio and every running bot, activity history, in-app notifications, streaks, and trophy badges.
- **Local money** — balances and bot P&L show a dim, secondary equivalent in the user's detected currency, with a persisted on/off switch, manual picker, live rates, a six-hour cache, and safe fallbacks.
- **Shareable results** — public trade replays with a polished options-style chart, a large profit figure, and a scannable Code 128 barcode on every card. The barcode opens a short `/s/<code>` link that resolves to the signed share page.
- **PWA** — manifest, generated maskable icons, offline page, service worker caching, installable iPhone support, push notifications.

## Project map

```
src/app/                 routes, API handlers, manifest, service worker
src/components/app/      app shell, header, tab bar, notification sheet
src/components/charts/   portfolio + live TradingView-style charts
src/components/bots/     bot controls and start sheet
src/lib/                 auth, db, engine, Deriv client, market feed, risk logic
public/icons/            app icons, favicon, Apple touch icon
.data/                   local SQLite database and encryption key (ignored)
```

## Security notes

- Deriv API tokens and OAuth tokens are encrypted with AES-256-GCM and never returned to the client or logged.
- Somnia requests only `trade`; it never asks for withdrawal or payment scopes.
- Real accounts stay disabled until an explicit typed confirmation. Every live order re-checks the account state, the global kill switch, a fresh Deriv balance, and server-side stake caps.
- Live execution auto-stops after three consecutive broker failures and sends a notification. Disconnecting Deriv stops live bots and leaves open contracts to settle on Deriv.
- Passwords use bcrypt; sessions are random server-side tokens in HTTP-only, SameSite=Lax cookies.
- All mutating API routes validate same-origin requests. Auth, signup, and demo routes are rate limited.
- Security headers include `X-Content-Type-Options`, `X-Frame-Options: DENY`, a referrer policy, and a restrictive permissions policy.
- The market stream and all user data endpoints require an authenticated session.

## Tests

```bash
npm test
```

The suite covers PKCE/OAuth helpers, REST headers and error handling, stake/opt-in/kill-switch safety, WebSocket reconnects, and Deriv persistence.
