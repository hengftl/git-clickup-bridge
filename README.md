<p align="center">
  <img src="frontend/public/logo-transparent.png" width="120" alt="Git-ClickUp Bridge Logo" />
</p>

# Git-ClickUp Bridge (GCB)

> **"Code more. Manage less."**

Git-ClickUp Bridge (GCB) is an AI-powered developer automation platform that intelligently analyzes software development activities (commits, pull requests, file diffs) and converts them into structured, contextual ClickUp tasks.

Eliminate manual task tracking for developers while providing engineering managers with real-time, crystal-clear visibility into ongoing features, fixes, and architectural changes.

---

## 🌟 Key Features

1. **AI Commit & Diff Analysis Engine**
   - Ingests commit messages, branch names, file paths, and additions/deletions.
   - Synthesizes technical summaries, development objectives, affected modules, categories, and priority ratings.
   - Automatically redacts passwords, AWS keys, ClickUp tokens, and private keys before AI processing.

2. **Intelligent Decision Engine**
   - Eliminates task spam: commits are categorized into `CREATE_TASK`, `UPDATE_TASK`, `ADD_ACTIVITY`, or `IGNORE`.
   - Prevents duplicates by cross-referencing active tasks in the configured ClickUp list.
   - Operating modes:
     - **AUTOMATIC Mode**: Automatically creates/updates tasks when AI confidence exceeds the repository threshold (default 80%).
     - **REVIEW Mode**: Routes proposed tasks to the **Task Review Center** for developer approval.

3. **Official ClickUp API Integration**
   - Connect securely via ClickUp Personal API tokens (encrypted at rest using AES-256-GCM).
   - Target specific ClickUp Workspaces, Spaces, Folders, and Lists.
   - Auto-attaches commit hashes, branch links, author tags, and priority labels.

4. **Task Review Center**
   - Preview generated task titles and markdown descriptions.
   - Edit task parameters on the fly.
   - Approve, reject, or re-link tasks with one click.

5. **Security & Production Hardening**
   - Webhook signature verification (`X-Hub-Signature-256` HMAC-SHA256).
   - Idempotency via unique delivery IDs preventing duplicate runs.
   - AES-256-GCM credential encryption at rest.
   - Zero-leak credential redactor.

---

## 🛠️ Architecture & Tech Stack

- **Backend**: NestJS (TypeScript), Prisma ORM, PostgreSQL, Redis, Swagger/OpenAPI.
- **Frontend**: Single Page Application, Tailwind CSS, JetBrains Mono & Plus Jakarta Sans typography.
- **Deployment**: Docker, Docker Compose (PostgreSQL, Redis, Backend, Frontend).

---

## 🚀 Quick Start Guide (Docker)

### 1. Prerequisites
- Docker & Docker Compose installed.
- (Optional) OpenAI API key for extended LLM reasoning.

### 2. Configure Environment
Copy `.env.example` to `.env`:
```bash
cp .env.example .env
```
Ensure your ClickUp token and database credentials are set:
```env
CLICKUP_API_TOKEN="pk_282676290_GCSN2I4G8KKJ8SBA0GF6X11IM4N2B731"
OPENAI_API_KEY="" # Optional; falls back to deterministic rule engine if empty
```

### 3. Launch with Docker Compose
```bash
docker compose up -d --build
```
Services will be accessible at:
- **Developer Dashboard**: [http://localhost:4200](http://localhost:4200)
- **Backend REST API**: [http://localhost:3000/api](http://localhost:3000/api)
- **Swagger Documentation**: [http://localhost:3000/api/docs](http://localhost:3000/api/docs)

---

## 💻 Local Development Setup

### Backend
```bash
cd backend
npm install
npx prisma generate
npx prisma db push
npm run build
npm run start:dev
```

### Frontend
```bash
cd frontend
npm install
npm run dev
```

---

## 🔗 GitHub Webhook Configuration

1. In your GitHub repository, navigate to **Settings &rarr; Webhooks &rarr; Add webhook**.
2. **Payload URL**: `https://<YOUR-GCB-DOMAIN>/api/webhooks/github`
3. **Content type**: `application/json`
4. **Secret**: Enter the secret configured for your repository in GCB.
5. **Events**: Select **Just the push event** and **Pull requests**.
6. Save and push code! GCB will ingest and process the events in real time.

---

## 🧪 Testing

Run automated unit and integration tests:
```bash
cd backend
npm test
```
All tests check:
- AES-256-GCM encryption & decryption
- Zero-leak sensitive data redaction
- GitHub HMAC signature verification
- Decision Engine auto-approval, review routing, and branch filter rules
