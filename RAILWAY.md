# Deploy Somnia on Railway

This app uses `node:sqlite`, so Railway must run **Node 24** and keep the SQLite file on a **persistent volume**. Run exactly **one replica**: SQLite is not safe across multiple containers.

## 1. Create the service

1. Push this repository to GitHub.
2. In Railway choose **New Project → Deploy from GitHub repo**.
3. Select the repository and the branch to deploy.
4. Railway reads `railway.json` and builds the included `Dockerfile`.
5. Add a volume mounted at `/data`.

## 2. Required variables

| Variable | Value |
| --- | --- |
| `SOMNIA_DB_PATH` | `/data/somnia.db` |
| `TOKEN_ENCRYPTION_KEY` | `openssl rand -hex 32` |
| `SOMNIA_PUBLIC_ORIGIN` | `https://your-app.up.railway.app` |
| `NEXT_PUBLIC_APP_URL` | `https://your-app.up.railway.app` |
| `DERIV_APP_ID` | Your Deriv app ID, or `1089` for testing |
| `DERIV_SCOPES` | `trade` |
| `DERIV_GLOBAL_KILL_SWITCH` | `0` |

`TOKEN_ENCRYPTION_KEY` must stay stable. Changing it makes existing Deriv tokens unreadable, and users must reconnect.

`NEXT_PUBLIC_APP_URL` is inlined at build time. Set it before the first deploy, and redeploy after changing domains.

## 3. Generate the public domain

Open **Settings → Networking → Generate Domain**, then set:

```env
SOMNIA_PUBLIC_ORIGIN=https://your-app.up.railway.app
NEXT_PUBLIC_APP_URL=https://your-app.up.railway.app
```

Redeploy so the metadata and PWA URLs use the public domain.

## 4. Deriv connection

For API-token connections, set `DERIV_APP_ID` to the App ID that issued the token. `1089` is only a public test default.

For Deriv OAuth, register this exact callback in the Deriv developer dashboard:

```text
https://your-app.up.railway.app/api/deriv/oauth/callback
```

Then set:

```env
DERIV_CLIENT_ID=...
DERIV_OAUTH_REDIRECT_URI=https://your-app.up.railway.app/api/deriv/oauth/callback
DERIV_OAUTH_CLIENT_SECRET=...
```

`DERIV_OAUTH_CLIENT_SECRET` is only needed for a confidential OAuth client.

## 5. Push notifications

Generate VAPID keys:

```bash
npx web-push generate-vapid-keys
```

Set:

```env
VAPID_PUBLIC_KEY=...
VAPID_PRIVATE_KEY=...
VAPID_SUBJECT=mailto:you@example.com
```

In-app notifications work without VAPID. iOS web push requires iOS 16.4+, the PWA installed on the home screen, and permission requested after a user tap.

## 6. PWA installation

1. Open the Railway HTTPS URL in Safari on iPhone.
2. Tap **Share → Add to Home Screen**.
3. Open Somnia from the home screen.
4. Allow notifications when prompted.

Railway provides HTTPS automatically, which the service worker and PWA require.

## 7. Backups and scaling

- Keep the service at **1 replica**.
- Back up the volume regularly, for example with `sqlite3 /data/somnia.db ".backup '/data/somnia-backup.db'"` from a Railway shell.
- To migrate an existing database, copy `somnia.db` plus any `-wal` and `-shm` files, or checkpoint first.
- If you need horizontal scaling, migrate from SQLite to Postgres first.

## Troubleshooting

- `Cannot find module 'node:sqlite'` — the image is not Node 24. Rebuild with the included Dockerfile.
- Data resets after deploy — the volume is missing, or `SOMNIA_DB_PATH` does not point at it.
- Deriv tokens stop working — `TOKEN_ENCRYPTION_KEY` changed.
- OAuth redirect error — the URL in `DERIV_OAUTH_REDIRECT_URI` must exactly match the Deriv dashboard.
- 502 or healthcheck failure — check the deploy logs and confirm the container is listening on Railway's `PORT`.
