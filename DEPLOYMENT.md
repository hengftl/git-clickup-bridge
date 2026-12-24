# Deployment & Free Hosting Guide

This guide covers how to deploy **Git-ClickUp Bridge (GCB)** at **$0/month** for personal and open-source use, as well as how to run a hardened production VPS setup.

---

## Before You Deploy: 2 Important Technical Notes

1. **Redis is NOT required to run GCB right now.**
   Although Redis is included in `docker-compose.yml` for future queue scaling, the backend currently processes webhooks asynchronously in-process (`setImmediate`). You only need **3 components**:
   - **Frontend** (static Vite build)
   - **Backend** (persistent Node.js server)
   - **PostgreSQL** (database)
   - **AI** (optional — Google Gemini has a free tier, or leave keys blank to use the built-in offline heuristic engine at $0)

2. **Do NOT deploy the backend to pure serverless functions** (e.g., Vercel Functions, AWS Lambda, Cloudflare Workers).
   The webhook endpoint (`POST /api/webhooks/github`) returns HTTP `200 OK` immediately and executes AI analysis + ClickUp sync in the background via `setImmediate()`. Serverless runtimes freeze the execution context right after returning the HTTP response, which terminates background syncs. Always host the backend on a **persistent Node.js process or container**.

---

## Option 1: $0/Month Cloud Stack (Recommended — No Credit Card)

Ideal for trying out GCB or running it for personal/open-source repositories completely free.

| Component | Provider | Free Tier Details |
| :--- | :--- | :--- |
| **PostgreSQL** | [Neon](https://neon.tech) | 0.5 GB storage, auto-wakes on query, never expires |
| **Backend (NestJS)** | [Render](https://render.com) | 750 hrs/mo Free Web Service (Node.js or Docker) |
| **Frontend (Vite)** | [Vercel](https://vercel.com) or [Cloudflare Pages](https://pages.cloudflare.com) | Unlimited static hosting with free HTTPS |
| **Keep-Alive Monitor** | [cron-job.org](https://cron-job.org) or [UptimeRobot](https://uptimerobot.com) | Prevents Render sleep timeouts for GitHub webhooks |
| **AI Provider** | [Google AI Studio (Gemini)](https://aistudio.google.com/app/apikey) or Built-in Engine | Free tier (or $0 offline heuristic engine) |

### Step 1: Provision PostgreSQL on Neon
1. Sign up at [neon.tech](https://neon.tech) and create a new project.
2. Copy your PostgreSQL connection string (`postgresql://user:password@ep-...neon.tech/neondb?sslmode=require`).

### Step 2: Deploy the Backend on Render
1. Go to [render.com](https://render.com) &rarr; **New +** &rarr; **Web Service** and connect your forked repository.
2. Configure the service:
   - **Root Directory:** `backend`
   - **Runtime:** `Node`
   - **Build Command:** `npm install --include=dev && npx prisma generate && npm run build`
   - **Start Command:** `npx prisma migrate deploy && node dist/main`
     *(applies the committed migrations in `backend/prisma/migrations/` that the database hasn't had yet, then starts the server; see [Database Schema Changes](#database-schema-changes-prisma-migrations). Already running a service that used `prisma db push`? Follow the [one-time cut-over](#one-time-cut-over-for-a-database-created-with-prisma-db-push) first.)*
   - **Instance Type:** `Free`
3. Add the following **Environment Variables**:
   ```env
   NODE_ENV=production
   DATABASE_URL=postgresql://... # From Neon
   CLICKUP_API_TOKEN=pk_your_clickup_token
   GEMINI_API_KEY= # Optional: free key from Google AI Studio, or leave blank
   GEMINI_MODEL=gemini-1.5-flash
   ENCRYPTION_KEY=replace_with_a_random_32_character_string
   GITHUB_WEBHOOK_SECRET=replace_with_a_strong_webhook_secret
   ```
   `GEMINI_API_KEY` is used for repositories added by an admin (`ADMIN_GITHUB_LOGINS`), and for the first 3 commits of everyone else who signs in. After that they must save their own Gemini, OpenAI, Claude or Qwen key under **Settings → My AI Keys**; until they do, their new commits wait. For a private team server, set `SHARE_SERVER_AI_KEYS=true` to share your key with every member.

   Keep `ENCRYPTION_KEY` unchanged: users' saved AI keys are encrypted with it, and changing it means everyone has to enter theirs again.
4. Deploy and copy your Render URL (e.g., `https://gcb-backend.onrender.com`).

### Step 3: Prevent GitHub Webhook Timeouts (Free Keep-Alive)
Render's free web services sleep after 15 minutes of inactivity and take ~30–50 seconds to cold-start. Because **GitHub webhooks time out after 10 seconds**, keep the service warm for free:

1. Create a free job on [cron-job.org](https://cron-job.org) or [UptimeRobot](https://uptimerobot.com).
2. Set it to send a `GET` request every **10 minutes** to:
   ```
   https://<your-backend>.onrender.com/api/health/live
   ```
   *(`/api/health/live` is a tiny response that keeps the Node server awake without touching the database, so it doesn't use Neon compute hours.)*

**Recovering webhooks missed while the service slept.** GitHub doesn't retry a failed delivery, so the push that wakes a sleeping service is usually lost. Set `GITHUB_TOKEN` (a fine-grained token with read-only **Contents** access to your repositories) and the backend runs a catch-up job: shortly after startup and then every 10 minutes it asks GitHub for recent commits on each monitored branch and processes any it hasn't seen. Commits are never processed twice. You can also trigger it from Swagger with `POST /api/webhooks/catch-up`.

| Variable | Default | Meaning |
|---|---|---|
| `GITHUB_CATCHUP_ENABLED` | on when `GITHUB_TOKEN` is set | `true` / `false` to force it on or off (public repos work without a token, but GitHub allows only 60 unauthenticated requests per hour) |
| `GITHUB_CATCHUP_INTERVAL_MINUTES` | `10` | How often it runs |
| `GITHUB_CATCHUP_LOOKBACK_HOURS` | `24` | How far back the first run after startup looks (never before the repository was registered) |
| `GITHUB_CATCHUP_MAX_COMMITS` | `50` | Most commits processed per run, to protect AI quota |

The catch-up covers exact branch names in a repository's branch filters (`main`, `develop`). Glob filters such as `release/*` rely on webhooks only.

**Failed webhook processing is retried automatically** after 1, 5, 30 and 120 minutes. After that the event stays failed until you retry it from the dashboard (`POST /api/webhooks/retry-pending`).

### Step 4: Deploy the Frontend on Vercel
The frontend calls `/api` by default. Add a `frontend/vercel.json` file to proxy `/api/*` requests to your Render backend:

```json
{
  "rewrites": [
    {
      "source": "/api/:path*",
      "destination": "https://<your-backend>.onrender.com/api/:path*"
    },
    {
      "source": "/(.*)",
      "destination": "/index.html"
    }
  ]
}
```

1. Import your repo on [vercel.com](https://vercel.com).
2. Set **Root Directory** to `frontend`.
3. Click **Deploy**.

### Step 5: Connect Repositories
Set up GitHub sign-in (Step 6) first, then:

1. Sign in to the dashboard with GitHub.
2. Under **Settings** &rarr; **My GitHub Accounts**, click **Grant repo access**.
3. Under **Repositories** &rarr; **Add from GitHub**, click **Add** next to the repository. GCB creates the webhook with the right URL, events and a unique secret.
4. Push a commit. The repository's card shows **Last webhook received**.

If the repository shows **Needs admin**, click it for a message to send to one of its GitHub admins.

#### Adding the webhook by hand
Use this only when nobody with GitHub admin access to the repository can use **Add from GitHub**.

1. A GCB admin opens **Repositories** &rarr; **Register Manually**, enters `owner/repo` exactly as on GitHub, and clicks **Generate secret**. Register first: GitHub sends a test event as soon as the webhook exists.
2. GCB then shows the values to enter. A GitHub admin of the repository adds them under **Settings** &rarr; **Webhooks** &rarr; **Add webhook**:
   - **Payload URL:** `https://<your-backend>/api/webhooks/github`
   - **Content type:** `application/json`
   - **Secret:** the generated secret
   - **Events:** **Pushes** and **Pull requests**

If a delivery fails, open the webhook's **Recent Deliveries** on GitHub. `401` means the secret doesn't match; a timeout usually means Render was asleep, so click **Redeliver**.

### Step 6: Let Your Team Sign In with GitHub
Anyone with a GitHub account can sign in to the dashboard. Their first sign-in registers them.

1. On GitHub: **Settings** &rarr; **Developer settings** &rarr; **OAuth Apps** &rarr; **New OAuth App**.
   - **Homepage URL:** `https://<your-app>.vercel.app`
   - **Authorization callback URL:** `https://<your-app>.vercel.app/api/auth/github/callback` (the Vercel address, not Render: the sign-in cookie must belong to the dashboard's domain)
2. Click **Generate a new client secret**.
3. On **Render** (never Vercel), add:
   - `GITHUB_OAUTH_CLIENT_ID` and `GITHUB_OAUTH_CLIENT_SECRET` from the OAuth App
   - `APP_URL` = `https://<your-app>.vercel.app`
   - `ADMIN_GITHUB_LOGINS` = your GitHub username (comma-separate several admins)
4. Redeploy, open the dashboard, and click **Continue with GitHub**.

| Role | Can do |
| --- | --- |
| **Viewer** | See the dashboard, repositories, suggestions and logs |
| **Developer** (default for new users) | Everything a Viewer can, plus edit, approve, reject and retry task suggestions, and add and manage their own repositories from linked GitHub accounts |
| **Admin** | Everything: repositories, ClickUp token and lists, webhooks, and team roles (**Settings &rarr; Team**) |

#### Several GitHub accounts per developer
A developer can link all the GitHub accounts they work with (for example `hengftl` and `hengloem`) under **Settings &rarr; My GitHub Accounts &rarr; Link another account**:
- They can sign in with any linked account.
- Commits by any of them appear under **Mine** in Task Review.
- **Repositories &rarr; Add from GitHub** lists each account's repositories. Adding one creates GCB's webhook on GitHub with a new secret. The developer manages the repositories they add: settings, pause, remove. Admins manage all repositories.

Linking asks GitHub for `repo` and `admin:repo_hook` access. The token is stored encrypted with `ENCRYPTION_KEY`, used to read diffs and catch up on missed commits for that account's repositories, and revoked when access is removed. A developer must be an admin of a repository to add it. Organizations that restrict third-party OAuth apps must approve the GCB OAuth App first.

The webhook URL is `WEBHOOK_BASE_URL`, else Render's own address (`RENDER_EXTERNAL_URL`, set automatically), else `APP_URL`, followed by `/api/webhooks/github`.

`API_AUTH_TOKEN` keeps working as an admin key for scripts (`Authorization: Bearer …`), but the sign-in page only offers GitHub. Once `GITHUB_OAUTH_CLIENT_ID` is set, the dashboard always requires a sign-in, even when `API_AUTH_TOKEN` is empty.

---

## Database Schema Changes (Prisma Migrations)

The schema is versioned with Prisma Migrate. Every change to `backend/prisma/schema.prisma` comes with a migration in `backend/prisma/migrations/<timestamp>_<name>/migration.sql`, committed alongside it. At startup, `npx prisma migrate deploy` applies the migrations the database hasn't had yet. It never drops, resets or diffs the live database, so you never need `--accept-data-loss` on Render.

`0_init` is the baseline: the whole schema as it was when migrations were introduced.

### Changing the schema

1. Start a local throwaway database. Never use Neon or another shared database here, because `migrate dev` may reset the database it points at:
   ```bash
   docker compose up -d postgres   # gcb_user / gcb_secret_password on localhost:5432
   ```
   Point `backend/.env` at it (`DATABASE_URL="postgresql://gcb_user:gcb_secret_password@localhost:5432/gcb_db?schema=public"`), or set `DATABASE_URL` in your shell for the commands below; a variable set in the shell takes precedence over `.env`.
2. Edit `schema.prisma`, then create the migration:
   ```bash
   cd backend
   npx prisma migrate dev --name add_user_slack_id
   ```
   This writes `prisma/migrations/<timestamp>_add_user_slack_id/migration.sql`, applies it locally and regenerates the client. Read the SQL. Prisma warns about anything that can fail on real data, for example adding a `@unique` constraint when existing rows could have duplicate values, or adding a required column without a default. Edit the SQL before you commit if needed, for example to backfill values first.
3. Commit the schema change and the new migration folder together. Never edit or delete a migration that has already been deployed: add a new one instead.
4. Push or merge to `main`. Render builds, then the start command runs `prisma migrate deploy`, which applies the new migration before the server starts. Check the deploy log for `All migrations have been successfully applied.` or `No pending migrations to apply.`

`npm run prisma:status` (`prisma migrate status`) shows which migrations a database has had, for whichever `DATABASE_URL` is set.

**If a migration fails on deploy:** `migrate deploy` stops, the new instance doesn't start, and the deploy fails. Prisma records the migration as failed and refuses to apply anything until you resolve it:
1. Fix the cause. For example, remove the duplicate rows that blocked a unique index, or correct that migration's SQL and commit the fix. Editing the migration is allowed here only because it never completed.
2. With `DATABASE_URL` set to the production database, run `npx prisma migrate resolve --rolled-back <migration_name>` if nothing from it was applied, or `--applied <migration_name>` if you finished it by hand.
3. Redeploy.

### One-time cut-over for a database created with `prisma db push`

Use this procedure for a service whose start command was still `npx prisma db push && node dist/main` (every deployment set up before migrations existed). Its database already has every table, so `migrate deploy` would stop with `P3005: The database schema is not empty` until the database is marked as already having `0_init`. Run these steps once, from your machine, against the production database. Use Neon's **direct** connection string; the pooled one has `-pooler` in the host name.

1. **Deploy the last `db push` version.** Make sure Render's last successful deploy is a commit whose `schema.prisma` is identical to the one in `0_init`, so the database already has exactly that schema.
2. **Check that the database matches the baseline.** This only reads:
   ```bash
   cd backend
   npx prisma migrate diff --from-url "<NEON_DIRECT_URL>" --to-schema-datamodel prisma/schema.prisma
   ```
   It must print `No difference detected.` If it lists changes, stop: the database and `0_init` disagree, so fix that first.
3. **Baseline.** This creates the `_prisma_migrations` table and records `0_init` as applied without running it. Tables and data are left untouched:
   ```powershell
   $env:DATABASE_URL = "<NEON_DIRECT_URL>"
   npx prisma migrate resolve --applied 0_init
   npx prisma migrate status    # expect: Database schema is up to date!
   Remove-Item Env:DATABASE_URL
   ```
   (In bash: `DATABASE_URL="<NEON_DIRECT_URL>" npx prisma migrate resolve --applied 0_init`.)
4. **Switch the start command.** In Render → the backend service → **Settings** → **Start Command**, set:
   ```
   npx prisma migrate deploy && node dist/main
   ```
5. **Deploy** the commit that contains `prisma/migrations/`. The log should show `1 migration found in prisma/migrations` and `No pending migrations to apply.`

Steps 3 and 4 are safe in either order relative to an old `db push` deploy: `db push` ignores the `_prisma_migrations` table. However, if `migrate deploy` runs before step 3, it fails with `P3005` and the deploy fails without changing anything; run step 3 and redeploy. Never go back to `db push` or `--accept-data-loss` on production after the cut-over.

---

## Option 2: $0/Month Always-On VPS (Oracle Cloud Always Free)

If you want zero sleep limits, zero cold starts, and full Docker control at **$0/month** *(requires a credit/debit card for identity verification only; Always Free resources are never billed)*:

1. Create an **Oracle Cloud Infrastructure (OCI) Always Free** account.
2. Launch an **Ampere A1 ARM VM** (Always Free allows up to 4 OCPUs, 24 GB RAM, 200 GB storage).
3. Open ports `80` and `443` in both the OCI Security List and the VM firewall (`ufw` / `iptables`).
4. If you don't own a domain, register a free subdomain at [DuckDNS](https://www.duckdns.org) (e.g., `my-gcb.duckdns.org`) and point it to your VM's public IP.
5. Follow the [Docker + Caddy Production VPS Setup](#option-4-production-vps-docker-compose--caddy-https) below.

---

## Option 3: $0/Month Self-Hosted (Home PC / Old Laptop / Raspberry Pi)

If you have an always-on machine at home or in the office:

1. Start GCB locally with Docker:
   ```bash
   cp .env.example .env
   # Edit .env with your credentials
   docker compose up -d --build
   ```
2. Expose your backend securely over HTTPS without port-forwarding or a static IP using [Cloudflare Tunnel (`cloudflared`)](https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/):
   ```bash
   # Quick temporary tunnel for testing:
   cloudflared tunnel --url http://localhost:3000
   ```
   For a permanent URL, create a free named Cloudflare Tunnel pointing to `http://localhost:3000` (or `http://localhost:4200` if routing through Nginx).

---

## Option 4: Production VPS (Docker Compose + Caddy HTTPS)

For any Linux VPS (Oracle Always Free, Hetzner, DigitalOcean, Linode, AWS Lightsail), run the entire stack behind **Caddy** for automatic Let's Encrypt SSL certificates and an internal Docker network so PostgreSQL is never exposed to the public internet.

### 1. Add Nginx Reverse Proxy Config (`frontend/nginx.conf`)
Ensures SPA client-side routing works and proxies `/api/` to the NestJS backend container while preserving raw request bodies for GitHub HMAC verification:

```nginx
server {
    listen 80;
    server_name localhost;

    location / {
        root /usr/share/nginx/html;
        index index.html index.htm;
        try_files $uri $uri/ /index.html;
    }

    location /api/ {
        proxy_pass http://backend:3000/api/;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_buffering off;
        client_max_body_size 25M;
    }
}
```

Include `COPY frontend/nginx.conf /etc/nginx/conf.d/default.conf` inside `Dockerfile.frontend`'s runner stage.

### 2. Create `Caddyfile`
```caddyfile
your-domain.com {
    reverse_proxy frontend:80
}
```

### 3. Create `docker-compose.prod.yml`
```yaml
services:
  caddy:
    image: caddy:2-alpine
    container_name: gcb-caddy
    restart: always
    ports:
      - "80:80"
      - "443:443"
    volumes:
      - ./Caddyfile:/etc/caddy/Caddyfile:ro
      - caddy_data:/data
      - caddy_config:/config
    depends_on:
      - frontend

  frontend:
    build:
      context: .
      dockerfile: Dockerfile.frontend
    container_name: gcb-frontend
    restart: always
    depends_on:
      - backend

  backend:
    build:
      context: ./backend
      dockerfile: ../Dockerfile.backend
    container_name: gcb-backend
    restart: always
    # The image applies pending Prisma migrations before starting (see Dockerfile.backend).
    depends_on:
      postgres:
        condition: service_healthy
    env_file:
      - .env.production
    environment:
      NODE_ENV: production
      PORT: 3000
      DATABASE_URL: postgresql://${POSTGRES_USER}:${POSTGRES_PASSWORD}@postgres:5432/${POSTGRES_DB}?schema=public

  postgres:
    image: postgres:16-alpine
    container_name: gcb-postgres
    restart: always
    environment:
      POSTGRES_USER: ${POSTGRES_USER:-gcb_admin}
      POSTGRES_PASSWORD: ${POSTGRES_PASSWORD}
      POSTGRES_DB: ${POSTGRES_DB:-gcb_db}
    volumes:
      - postgres_data:/var/lib/postgresql/data
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U ${POSTGRES_USER:-gcb_admin} -d ${POSTGRES_DB:-gcb_db}"]
      interval: 5s
      timeout: 5s
      retries: 5

volumes:
  postgres_data:
  caddy_data:
  caddy_config:
```

### 4. Generate Secrets & Launch
```bash
# Generate a 32-character encryption key and database password
openssl rand -base64 32
openssl rand -hex 16

# Configure firewall
sudo ufw allow OpenSSH
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
sudo ufw enable

# Start all services
docker compose -f docker-compose.prod.yml up -d --build
```

---

## Security Checklist Before Going Live

- [ ] Never commit real `.env` files, API tokens, or webhook secrets to Git.
- [ ] Replace default `ENCRYPTION_KEY`, `POSTGRES_PASSWORD`, and `GITHUB_WEBHOOK_SECRET` values with randomly generated secrets.
- [ ] Turn on **Sign in with GitHub** so the dashboard isn't open to anyone, and list only trusted people in `ADMIN_GITHUB_LOGINS`.
- [ ] Always configure a **GitHub Webhook Secret** so GCB verifies `X-Hub-Signature-256` HMAC headers on every incoming webhook.
- [ ] Restrict PostgreSQL to an internal network (do not publish port `5432` on `0.0.0.0` in production).
