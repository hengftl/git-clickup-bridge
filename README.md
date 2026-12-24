# Git-ClickUp Bridge (GCB)

<p align="center">
  <img src="https://img.shields.io/badge/License-MIT-blue.svg" alt="License: MIT">
  <img src="https://img.shields.io/badge/TypeScript-5.7-blue.svg" alt="TypeScript">
  <img src="https://img.shields.io/badge/NestJS-10.4-red.svg" alt="NestJS">
  <img src="https://img.shields.io/badge/ClickUp-API%20v2-7b68ee.svg" alt="ClickUp">
  <img src="https://img.shields.io/badge/Docker-Ready-2496ED.svg" alt="Docker">
  <img src="https://img.shields.io/badge/Open%20Source-Free%20to%20Use-brightgreen.svg" alt="Open Source">
</p>

> **"Code more. Manage less."**

**Git-ClickUp Bridge (GCB)** is a free, open-source, AI-powered automation platform that automatically turns your GitHub activities (commits, pull requests, and file diffs) into structured, context-rich ClickUp tasks.

Developers focus on coding without spending time manually logging tasks, while engineering managers get clean, real-time visibility into development progress.

---

## 📖 Table of Contents
1. [Why Git-ClickUp Bridge?](#-why-git-clickup-bridge)
2. [Prerequisites](#-prerequisites)
3. [Quick Setup (Option 1: Docker Compose - Recommended)](#-quick-setup-option-1-docker-compose---recommended)
4. [Manual Local Setup (Option 2: Without Docker)](#-manual-local-setup-option-2-without-docker)
5. [Getting Your API Credentials](#-getting-your-api-credentials)
   - [ClickUp Personal API Token](#1-clickup-personal-api-token)
   - [OpenAI API Key (Optional)](#2-openai-api-key-optional)
6. [Configuring GitHub Webhooks](#-configuring-github-webhooks)
7. [Operating Modes: Automatic vs. Review](#-operating-modes-automatic-vs-review)
8. [Linking Commits to ClickUp Tasks](#-linking-commits-to-clickup-tasks)
9. [Free Hosting ($0/mo) & Production Deployment](#-free-hosting-0mo--production-deployment)
10. [Architecture Overview](#-architecture-overview)
11. [Contributing & License](#-contributing--license)

---

## 🌟 Why Git-ClickUp Bridge?

- 🧠 **AI-Powered Understanding**: Doesn't just copy commit messages. It analyzes the commit message, branch name, file changes, and code diff to understand *what* was built and *why*.
- 🎯 **Intelligent Decision Engine**: Prevents task spam. It classifies changes into:
  - `CREATE_TASK`: New feature or independent fix.
  - `UPDATE_TASK`: Incremental work matching an existing task.
  - `ADD_ACTIVITY`: Minor typo, comment, or small fix posted as a task comment.
  - `IGNORE`: Generated files, dependency lockfiles, or noise.
- 🛡️ **Zero-Leak Secret Redactor**: Strips passwords, API tokens, AWS keys, and private keys from diffs before sending to AI providers.
- ⚖️ **Task Review Center**: Keep total control. Run in **Review Mode** to approve or edit tasks before they touch ClickUp, or switch to **Automatic Mode** for hands-free automation.
- 🆓 **100% Free & Open Source**: Self-host it on your own server, Docker, or free-tier cloud.

---

## 📋 Prerequisites

Before running GCB, ensure you have:
- **Node.js** (v20.x or higher) & **npm**
- **Docker & Docker Compose** (Recommended for 1-click startup)
- A **ClickUp Account** (Free or Paid)
- A **GitHub Account** with repository admin access

---

## 🚀 Quick Setup (Option 1: Docker Compose - Recommended)

The fastest way to get started:

### 1. Clone the repository
```bash
git clone https://github.com/your-username/git-clickup-bridge.git
cd git-clickup-bridge
```

### 2. Configure environment variables
Copy the example environment file:
```bash
cp .env.example .env
```
Open `.env` and fill in your ClickUp API Token:
```env
CLICKUP_API_TOKEN="pk_your_clickup_token_here"
OPENAI_API_KEY="" # Optional: Leave empty to use built-in deterministic heuristic engine
```

### 3. Launch all services
```bash
docker compose up -d --build
```

That's it! Your services are now running:
- **Developer Dashboard**: [http://localhost:4200](http://localhost:4200)
- **Backend API**: [http://localhost:3000/api](http://localhost:3000/api)
- **Swagger API Documentation**: [http://localhost:3000/api/docs](http://localhost:3000/api/docs)

---

## 💻 Manual Local Setup (Option 2: Without Docker)

If you prefer to run services locally without Docker:

### 1. Start a local PostgreSQL and Redis instance
Ensure PostgreSQL is running on port `5432` and Redis on port `6379`.

### 2. Setup the Backend
```bash
cd backend
npm install
cp ../.env.example .env
# Edit .env with your local DATABASE_URL and CLICKUP_API_TOKEN

# Apply the Prisma migrations to create database tables
npx prisma migrate deploy

# Start the NestJS backend
npm run start:dev
```

### 3. Setup the Frontend
In a new terminal:
```bash
cd frontend
npm install
npm run dev
```
Open [http://localhost:4200](http://localhost:4200) in your browser.

---

## 🔑 Getting Your API Credentials

### 1. ClickUp Personal API Token
1. Log in to [ClickUp](https://app.clickup.com).
2. Click your avatar in the lower-left or upper-right corner and select **Settings**.
3. Under the **Apps** or **Integrations** section, find **API Token**.
4. Click **Generate** (or copy your existing token).
5. The token starts with `pk_...`. Paste it into your `.env` or enter it directly in the GCB Dashboard under **ClickUp Setup**.

### 2. OpenAI API Key (Optional)
GCB includes a **built-in deterministic heuristic engine** that works completely offline for free without any AI API key.
- If you want deeper semantic reasoning with GPT-4o-mini, add your OpenAI key in `.env`:
  ```env
  OPENAI_API_KEY="sk-..."
  OPENAI_MODEL="gpt-4o-mini"
  ```
- Compatible with any OpenAI-compatible provider (Azure OpenAI, Ollama, Groq, vLLM, DeepSeek).

**Who pays for AI when several people use one server?** Each commit is analyzed with the key of the person who **added the repository**:
- **Their own key:** anyone who signs in with GitHub can save a Gemini, OpenAI, Claude or Qwen key under **Settings → My AI Keys**. It is stored encrypted and never shown again. If it fails, the free built-in engine is used, never the server's key.
- **The first 3 commits:** without a key of their own, a user's first 3 commits are analyzed with the server's default AI (`GEMINI_API_KEY` / `OPENAI_API_KEY`, or the built-in engine if neither is set). After that they must save a key to continue. New commits wait, and are analyzed once the key is saved. Commits that name a ClickUp task (`CU-<id>`) need no AI and never wait.
- **Admins:** repositories added by an admin use the server's keys without a limit. Set `SHARE_SERVER_AI_KEYS=true` to do the same for everyone.

Users' own Claude and Qwen keys use `claude-opus-5-6` and `qwen3.8-flash`; set `CLAUDE_MODEL` or `QWEN_MODEL` on the server to change that. Qwen keys must come from Alibaba Cloud Model Studio in the Singapore or Beijing region.

---

## 🔗 Configuring GitHub Webhooks

To connect your GitHub repository to GCB:

### Local Testing with Webhooks
If running locally, use a tunnel like [ngrok](https://ngrok.com) or [Cloudflare Tunnels](https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/):
```bash
ngrok http 3000
```
Copy your forwarding HTTPS URL (e.g., `https://abc123.ngrok-free.app`).

### Add a Repository (recommended)
1. Sign in to the dashboard with GitHub.
2. Under **Settings** &rarr; **My GitHub Accounts**, click **Grant repo access**.
3. Under **Repositories** &rarr; **Add from GitHub**, click **Add** next to the repository. GCB creates the webhook with the right URL, events and a unique secret.
4. Push a commit. The repository's card shows **Last webhook received**.

If the repository shows **Needs admin**, click it for a message to send to one of its GitHub admins.

### Add the Webhook by Hand
Use this only when nobody with GitHub admin access to the repository can use **Add from GitHub**.

1. A GCB admin opens **Repositories** &rarr; **Register Manually**, enters `owner/repo` exactly as on GitHub, and clicks **Generate secret**. Register first: GitHub sends a test event as soon as the webhook exists.
2. GCB then shows the values to enter. A GitHub admin of the repository adds them under **Settings** &rarr; **Webhooks** &rarr; **Add webhook**:
   - **Payload URL:** `https://<your-backend>/api/webhooks/github`
   - **Content type:** `application/json`
   - **Secret:** the generated secret
   - **Events:** **Pushes** and **Pull requests**

For local development without a secret, the server accepts unsigned events unless `NODE_ENV=production`.

---

## ⚙️ Operating Modes: Automatic vs. Review

You can customize how GCB behaves per repository:

| Mode | Behavior | Best Used For |
|---|---|---|
| **AUTOMATIC** | Analyzes commits and instantly creates or updates ClickUp tasks, with no manual review. Needs a target ClickUp list to create tasks. | Trusted main/master branches, solo developers, fast teams. |
| **REVIEW** | AI generates the task proposal, objective, and description, but holds it in the **Task Review Center** for 1-click human approval. | Client projects, large teams, QA staging branches. |

You can switch modes anytime from the **📦 Repositories** dashboard.

---

## 🔗 Linking Commits to ClickUp Tasks

Mention a ClickUp task in a commit message (or a pull request's title or description) and GCB posts the commit to **that task** as a comment, instead of asking the AI to guess:

```bash
git commit -m "fix(auth): rotate refresh tokens CU-86b2x1y3z"
git commit -m "Add rate limiting (https://app.clickup.com/t/86b2x1y3z)"
```

- **Formats:** `CU-<task id>` (any letter case) or a task link `https://app.clickup.com/t/<task id>`. The task ID is at the end of the task's URL in ClickUp.
- **No AI call:** the comment lists the commit message and the changed files, so it costs no AI quota and is never wrong about which task it belongs to.
- **Modes:** in AUTOMATIC mode the comment is posted right away; in REVIEW mode it waits in the Task Review Center like any other suggestion.
- **No list needed:** updating an existing task works even if the repository has no target list.
- **Several references:** the first task that exists and your ClickUp token can access is updated.
- **Not found:** if no referenced task is accessible (wrong ID, or another workspace), the commit goes through normal AI analysis instead.
- **Not supported:** custom task IDs such as `DEV-123`, and `#abc123`, because `#12` already means a GitHub issue or pull request.

---

## ☁️ Free Hosting ($0/mo) & Production Deployment

GCB is designed to be self-hosted at **$0 cost**. Because webhooks are processed in-process (`setImmediate`), **you do not need Redis** to deploy—only PostgreSQL, the NestJS backend, and the Vite static frontend.

> ⚠️ **Important:** Do **not** deploy the backend to pure serverless functions (e.g., Vercel Functions / AWS Lambda). Background webhook processing runs after returning HTTP `200 OK`, and serverless runtimes freeze immediately after responding.

### Recommended $0/Month Hosting Options

| Option | Stack | Credit Card Needed? | Best For |
| :--- | :--- | :--- | :--- |
| **1. Free Cloud Stack (Easiest)** | **Neon** (PostgreSQL) + **Render** (Backend) + **Vercel** (Frontend) + **cron-job.org** (keep-alive) | No | Fastest setup for trying out or personal repos |
| **2. Free Always-On VPS** | **Oracle Cloud Always Free** ARM VM + **DuckDNS** + Docker & Caddy HTTPS | Verification only ($0 billed) | Zero cold starts, always-on production performance |
| **3. Self-Hosted at Home** | Your PC / Raspberry Pi + Docker + **Cloudflare Tunnel (`cloudflared`)** | No | Full local control with free HTTPS ingress |

#### Quick Start: Option 1 ($0 Cloud Stack)
1. **Database:** Create a free PostgreSQL database on [Neon](https://neon.tech) and copy the `DATABASE_URL`.
2. **Backend:** Deploy `backend/` to [Render](https://render.com) (Free Web Service):
   - **Build:** `npm install --include=dev && npx prisma generate && npm run build`
   - **Start:** `npx prisma migrate deploy && node dist/main`
   - Add a free 10-minute `GET` ping to `https://<your-backend>.onrender.com/api/health/live` via [cron-job.org](https://cron-job.org) so Render stays awake and GitHub webhooks never time out.
3. **Frontend:** Deploy `frontend/` to [Vercel](https://vercel.com) with a `frontend/vercel.json` rewrite proxying `/api/:path*` to your Render URL.
4. **AI (Free):** Use a free [Google Gemini API key](https://aistudio.google.com/app/apikey), or leave AI keys empty to run the built-in offline heuristic engine at $0.

📖 **See the full step-by-step guide (including `vercel.json`, Docker + Caddy HTTPS VPS setup, and security checklist) in [DEPLOYMENT.md](./DEPLOYMENT.md).**

---

## 🧩 Architecture Overview

```
GitHub Push / PR
       │
       ▼ (HMAC SHA-256 Verified)
[POST /api/webhooks/github]
       │
       ▼
[Secret Redaction Filter] ──> Strips passwords, JWTs, AWS & API keys
       │
       ▼
[AI Analysis Engine] ────────> Extracts objectives, modules, category, priority
       │
       ▼
[Intelligent Decision Engine]
  ├── Automatic Mode ──> [ClickUp API v2] ──> Creates/Updates Task
  └── Review Mode ─────> [Task Review Center] ──> Awaiting User Approval
```

---

## 🤝 Contributing

Contributions, issues, and feature requests are welcome!
1. Fork the Project
2. Create your Feature Branch (`git checkout -b feature/AmazingFeature`)
3. Commit your Changes (`git commit -m 'feat: Add AmazingFeature'`)
4. Push to the Branch (`git push origin feature/AmazingFeature`)
5. Open a Pull Request

---

## 📄 License

Distributed under the **MIT License**. See `LICENSE` for more information. Free for personal and commercial use.
