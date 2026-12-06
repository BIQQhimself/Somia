# Deploy Somnia on Render

Somnia uses `node:sqlite` and a local database file. Run **one instance** with a **persistent disk** mounted at `/data`. SQLite is not safe across multiple containers or ephemeral filesystems.

## Option A — Blueprint

1. Push this repository to GitHub.
2. In Render choose **New → Blueprint**.
3. Select the repository. Render reads `render.yaml`.
4. Set the values marked `sync: false`:
   - `SOMNIA_PUBLIC_ORIGIN` — `https://your-service.onrender.com`
   - `NEXT_PUBLIC_APP_URL` — the same HTTPS origin
   - `SOMNIA_ADMIN_EMAILS` — comma-separated admin emails (optional; DB admin role also works)
   - `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` — optional, for iOS web push
5. Deploy. The blueprint creates a 1 GB disk at `/data` and sets `SOMNIA_DB_PATH=/data/somnia.db`.
6. After the first deploy, copy the service URL into both origin variables and redeploy so metadata, canonical URLs, share links and the PWA use the public domain.

`TOKEN_ENCRYPTION_KEY` is generated once by Render. Do not rotate it unless you want existing Deriv tokens to become unreadable.

## Option B — Manual Docker service

1. Create a **Web Service** from the repository.
2. Runtime: **Docker**. Dockerfile path: `Dockerfile`.
3. Instance type: **Starter** or larger. The free instance does not support persistent disks.
4. Add a **Disk**:
   - Mount path: `/data`
   - Size: 1 GB or more
5. Add environment variables:

| Variable | Value |
| --- | --- |
| `SOMNIA_DB_PATH` | `/data/somnia.db` |
| `TOKEN_ENCRYPTION_KEY` | `openssl rand -hex 32` |
| `SOMNIA_PUBLIC_ORIGIN` | `https://your-service.onrender.com` |
| `NEXT_PUBLIC_APP_URL` | `https://your-service.onrender.com` |
| `DERIV_APP_ID` | Your Deriv app ID, or `1089` for testing |
| `DERIV_SCOPES` | `trade` |
| `DERIV_GLOBAL_KILL_SWITCH` | `0` |

6. Health check path: `/api/health`.
7. Set **Auto-Deploy** to the branch you ship from.
8. Keep **one instance**. If Render asks for a scaling count, leave it at 1.

## Deriv connection

For API-token connections, `DERIV_APP_ID` must be the App ID that issued the token. `1089` is only a public test default.

For Deriv OAuth, register this exact callback in the Deriv developer dashboard:

```text
https://your-service.onrender.com/api/deriv/oauth/callback
```

Then set:

```env
DERIV_CLIENT_ID=...
DERIV_OAUTH_REDIRECT_URI=https://your-service.onrender.com/api/deriv/oauth/callback
DERIV_OAUTH_CLIENT_SECRET=...
```

## Push notifications

Generate VAPID keys:

```bash
npx web-push generate-vapid-keys
```

Set `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` and `VAPID_SUBJECT`. In-app notifications work without VAPID. iOS web push requires iOS 16.4+, the PWA installed to the home screen, and notification permission requested after a user tap.

## PWA install on iPhone

1. Open the Render HTTPS URL in Safari.
2. Tap **Share → Add to Home Screen**.
3. Open Somnia from the home screen.
4. Allow notifications when prompted.

Render provides HTTPS automatically, which the service worker and PWA require.

## Backups and operations

- Back up the disk regularly. From a Render shell:
  `sqlite3 /data/somnia.db ".backup '/data/somnia-backup.db'"`
- Copy `somnia.db` plus any `-wal` and `-shm` files when migrating, or checkpoint first.
- Keep one replica. Move to Postgres before scaling horizontally.
- Admin actions are recorded in the audit log. Admin access is granted by `SOMNIA_ADMIN_EMAILS` or the database `role = 'admin'`.

## Troubleshooting

- `Cannot find module 'node:sqlite'` — the image is not Node 24. Rebuild with the included Dockerfile.
- Data resets after deploy — the disk is missing, or `SOMNIA_DB_PATH` does not point into `/data`.
- Deriv tokens stop working — `TOKEN_ENCRYPTION_KEY` changed.
- OAuth redirect error — `DERIV_OAUTH_REDIRECT_URI` must exactly match the Deriv dashboard.
- Health check fails — confirm the container listens on Render's `PORT` and `/api/health` returns 200.
