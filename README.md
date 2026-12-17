# ApplyDeck

**A self-hosted, AI-powered workspace for running your entire job search from one place.**

ApplyDeck combines a structured application tracker with an AI assistant that can score job fits, review and tailor resumes, write cover letters, save notes and add jobs from a posting — all on your own server, with your data staying under your control.

## Highlights

- **Application tracker** — jobs, companies, locations, sources, stages, timeline, statuses, contacts, notes and tasks.
- **AI assistant chat** — docked chat panel with tool calling. It can fetch a job posting URL, add a job with an approval card, review a resume, match a job against a resume, generate a tailored CV, write an English + Ukrainian cover-letter pair, and read/add/edit notes on the current job.
- **Master CV → tailored CV** — one click on a job generates a role-specific resume from your master/default resume, saves it as a new resume and links it to that job.
- **Resumes & cover letters** — structured resume builder, PDF/DOCX import with AI extraction, styled PDF export, copy/default resume management, cover-letter variants and PDF export with Cyrillic support.
- **Job discovery** — scheduled automations over ATS boards and job portals, relevance ranking, AI fit matching, deduplication and a discovered-jobs review queue.
- **Interview preparation** — prep packs per stage, question bank, STAR mapping, mock interviews and a live interview copilot with switchable speech-to-text.
- **Knowledge & retrieval** — local corpus indexing over profile, resumes, postings, notes and question bank for assistant and interview context.
- **MCP server** — connect external AI agents to add/update jobs, questions, resume reviews and match results through scoped access tokens.
- **Backup & restore** — export the whole workspace as a zip, import it elsewhere and roll back.
- **Self-hosted by design** — one Next.js app, SQLite database, Docker Compose stack, optional OpenCode runtime and local Whisper server. No hosted service required.

## Tech stack

| Layer | Technology |
|---|---|
| App | Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS 4, shadcn/ui + Radix |
| Data | Prisma ORM, SQLite |
| Auth | NextAuth v5 (credentials, JWT sessions) |
| AI | Vercel AI SDK, Ollama, OpenAI, DeepSeek, Google Gemini, OpenRouter, OpenCode server runtime |
| Documents | TipTap, `@react-pdf/renderer`, `unpdf`, Mammoth, bundled DejaVu fonts |
| Automations | Node cron, Greenhouse / Lever / Ashby ATS APIs, portal providers, Playwright sidecar |
| Speech | Local Whisper sidecar, OpenAI / Deepgram options |
| Integrations | Model Context Protocol (MCP) server with scoped tokens |
| Observability | Optional OpenTelemetry traces/logs, built-in AI usage tracking |
| Quality | Vitest, Testing Library, Playwright E2E, ESLint, promptfoo evals |

## Quick start

### Full stack with Docker Compose (recommended)

Requires Docker with the Compose plugin.

```sh
git clone https://github.com/sviniabanditka/apply-deck.git
cd apply-deck
cp .env.example .env
# Set AUTH_SECRET, ENCRYPTION_KEY and OPENCODE_PASSWORD in .env
docker compose up -d --build
```

Open [http://localhost:3737](http://localhost:3737), create an account and configure a model in **Settings → AI Settings**.

The Compose stack runs four services:

| Service | Purpose | Default port |
|---|---|---|
| `app` | Next.js application and SQLite database volume | `3737` |
| `opencode` | OpenCode server used as an optional agent runtime | `4096` |
| `whisper` | Local speech-to-text server for the interview copilot | `8080` |
| `browser` | Headless Chromium sidecar for pages that need JS rendering | `3099` |

Data is stored in Docker volumes (`app-data`, `opencode-data`, `opencode-config`, `opencode-workspace`, `whisper-cache`). The Whisper model downloads on first start.

Stop with `docker compose down` (add `-v` to also remove volumes).

### Local development

Requires Node.js 22+ and npm.

```sh
npm install
cp .env.example .env
# Set DATABASE_URL="file:./dev.db" (or another path) and a stable ENCRYPTION_KEY
npx prisma generate
npx prisma migrate dev
npm run dev
```

The app runs at [http://localhost:3737](http://localhost:3737).

## Configuration

Provider API keys can be entered in **Settings → AI Settings / API Keys** and are encrypted in the database with `ENCRYPTION_KEY`. Environment variables can also provide defaults:

| Variable | Description |
|---|---|
| `DATABASE_URL` | SQLite database path (`file:/data/dev.db` in Compose). |
| `NEXTAUTH_URL` | Public URL of the app. |
| `AUTH_SECRET` | Session encryption secret. Auto-generated in the container when omitted, but set it for persistent sessions. |
| `AUTH_TRUST_HOST` | Set `true` behind a reverse proxy or non-localhost host. |
| `ENCRYPTION_KEY` | Stable key encrypting stored provider API keys. Never change it after saving keys. |
| `TZ` | Timezone for activities, goals and scheduling (e.g. `Europe/Kyiv`). |
| `MCP_ENABLED` | Enable/disable the MCP endpoint (`/api/mcp`). |
| `NEXT_PUBLIC_GITHUB_REPO` | Optional `owner/repo` for the update check and repository link. |
| `OLLAMA_BASE_URL` | Ollama base URL (`http://host.docker.internal:11434` in Compose). |
| `OPENCODE_BASE_URL`, `OPENCODE_PASSWORD`, `OPENCODE_API_KEY` | OpenCode server connection and optional Go subscription key. |
| `WHISPER_SERVER_URL`, `BROWSER_FETCH_URL` | Internal URLs of the speech and browser sidecars. |
| `OTEL_EXPORTER_OTLP_ENDPOINT`, `OTEL_EXPORTER_OTLP_HEADERS`, `OTEL_SERVICE_NAME`, `OTEL_CAPTURE_CONTENT` | Optional OpenTelemetry export. Disabled when no endpoint is set. |

### Using OpenCode as the agent runtime

The Compose stack includes an OpenCode server. Sign in to that server with an OpenCode subscription or configure providers there, then select the OpenCode runtime/model in **Settings → AI Settings** or under **Workflows**. A direct API key for any supported provider also works without OpenCode.

### MCP integration

1. Open **Settings → MCP Access** and generate a token (name it after the client, pick an expiry).
2. Copy one of the generated snippets into your MCP client:
   - Streamable HTTP clients (`url: http://<your-host>/api/mcp`, header `Authorization: Bearer <token>`).
   - Clients that only support local stdio servers (e.g. via `mcp-remote`).

The MCP server is scoped to the token owner and exposes job, question and resume-review tools. Tokens can be revoked at any time.

## AI assistant tools

The in-app assistant works on the page you are viewing:

| Tool | What it does |
|---|---|
| `fetch_job_url` | Fetches a public job posting URL and returns readable posting text. |
| `add_job` | Creates a job application after user confirmation; resolves/creates company, title, location, source. |
| `get_resume` | Reads a resume (named, page-current, or default). |
| `review_resume` | Generates and saves a scored resume review. |
| `match_job` | Scores the current job against a resume and saves the match analysis to the job. |
| `generate_cover_letter` | Writes an English cover letter + Ukrainian translation, saves both and links them to the job. |
| `generate_cv` | Tailors the master/default CV to the current job, saves a new resume and links it to the job. |
| `get_notes`, `add_note`, `update_note` | Read and edit notes on the current job (edits require approval). |

The assistant has a deliberately narrow data scope: it can read the user's resumes and the job currently open, plus that job's notes, and never executes model-invented job or resume IDs.

## Project structure

```text
src/
  app/                 Next.js App Router pages and API routes (chat, MCP, documents, resume export, version)
  actions/             Server actions grouped by domain (jobs, documents, profile, automations, notes, settings)
  components/          UI: myjobs, profile, documents, automations, agent chat, settings, dashboard
  lib/
    agent/             Assistant prompt, runtime adapters (built-in, OpenCode), nested generation, agent tools
    ai/                Providers, prompts, resume import/review/match, document workflows
    scraper/           Portals, ATS providers, automation runner, matching and notifications
    documents/, jobs/, backup/, email/, retrieval/, telemetry/, aiUsage/
    workflows/         Workflow registry and prompt/runner contracts
prisma/                Schema and migrations (SQLite)
services/              Docker sidecars: browser-fetch (Playwright), whisper-server (STT)
k8s/                   Example Kubernetes manifests (replace registry/domain placeholders)
evals/                 promptfoo evaluation suites for agent and AI workflows
e2e/                   Playwright end-to-end tests
scripts/               Local smoke-test utilities for OpenCode and portal providers
```

## Development

```sh
npm run dev          # Next.js dev server on :3737
npm run build        # production build
npm run lint         # ESLint
npx tsc --noEmit     # TypeScript check
npm test             # Vitest unit/integration suite
npm run test:e2e     # Playwright E2E (requires local app + seeded test account)
```

Run `npx prisma generate` after schema changes and `npx prisma migrate dev --name <change>` to create a migration.

AI prompt evaluations live in `evals/` and run with promptfoo:

```sh
npm --prefix evals install
npm run eval:agent-chat
npm run eval:cover-letter   # via evals/package.json scripts, see package.json for all suites
```

## Deployment

### Docker

```sh
docker build -t applydeck .
docker run -p 3737:3737 \
  -e NEXTAUTH_URL=http://localhost:3737 \
  -e AUTH_SECRET="$(openssl rand -base64 32)" \
  -e ENCRYPTION_KEY="$(openssl rand -base64 32)" \
  -e MCP_ENABLED=true \
  -v applydeck-data:/data \
  applydeck
```

The entrypoint applies Prisma migrations automatically before starting the server.

### Kubernetes

Example manifests for a single-node k3s-style cluster are in `k8s/` (app + OpenCode + Whisper + browser fetch + PVCs + Ingress). They use `registry.example.com` and `applydeck.example.com` placeholders; replace them with your registry and domain (or let `.github/workflows/deploy.yml` do it from repository secrets).

The optional GitHub Actions deployment workflow expects these repository secrets:

`REGISTRY_HOST`, `REGISTRY_USERNAME`, `REGISTRY_PASSWORD`, `SSH_HOST`, `SSH_PRIVATE_KEY`, `SSH_KNOWN_HOSTS`, `INGRESS_HOST`.

## Security and privacy

- Everything runs on your infrastructure; no analytics or hosted backend calls exist unless you enable optional OpenTelemetry export.
- Stored provider API keys are encrypted with AES-256-GCM derived from `ENCRYPTION_KEY`.
- MCP access uses hashed, scoped tokens with rate limiting.
- Use HTTPS in front of the app for any network-exposed deployment and keep backups of the SQLite database and `/data` volume.
- Backup import replaces local data; review the preflight preview before confirming.

## Contributing

Issues and pull requests are welcome. See [CONTRIBUTING.md](./CONTRIBUTING.md) and [CODE_OF_CONDUCT.md](./CODE_OF_CONDUCT.md).

## License

[MIT](./LICENSE)
