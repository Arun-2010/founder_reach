# FounderReach

Find relevant Indian startup founders, review the evidence behind each match, and write personalized outreach in a local workspace.

The demo starts with six fictional founder records and a synthetic candidate. The local workspace starts empty and accepts researched records via CSV. Profiles, bookmarks, drafts, videos, and send history are isolated by workspace.

## Screenshots

The screenshots show the fictional demo workspace.

![FounderReach demo dashboard with match counts, outreach activity, and resume import](docs/screenshots/dashboard-desktop.png)

![FounderReach composer with a draft, match evidence, and the inline email quality check](docs/screenshots/composer-desktop.png)

[Landing page](docs/screenshots/landing-desktop.png) · [Mobile composer](docs/screenshots/composer-mobile.png)

## Run locally

Install Git, Python 3.12, and Node.js 24 (includes npm). The demo works with the built-in fallback. Follow [Run Local AI](#run-local-ai) to enable Ollama.

```bash
git clone https://github.com/Arun-2010/founder_reach.git
cd founder_reach
```

### Windows PowerShell

From the repository root:

```powershell
Set-Location backend
py -3.12 -m venv .venv
& .\.venv\Scripts\python.exe -m pip install -r requirements.txt
if (!(Test-Path .env)) { Copy-Item .env.example .env }
& .\.venv\Scripts\python.exe -m app.seed
& .\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```

From the repository root in a second terminal:

```powershell
Set-Location frontend
npm.cmd ci
npm.cmd run dev
```

### Linux or macOS

```bash
cd backend
python3.12 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
test -f .env || cp .env.example .env
.venv/bin/python -m app.seed
.venv/bin/python -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```

From the repository root in a second terminal:

```bash
cd frontend
npm ci
npm run dev
```

Open [FounderReach](http://127.0.0.1:5173), [Demo workspace](http://127.0.0.1:5173/app?workspace=demo), or [API health](http://127.0.0.1:8000/api/health).

For a single local server, run `npm run build` in `frontend` (or `npm.cmd run build` on Windows). Start FastAPI with the backend command above, then open [FounderReach on port 8000](http://127.0.0.1:8000). When using this mode, the Vite dev server can be stopped.

## Try the workflow

1. Select Explore demo to review ranked fictional founders. In your local workspace, select Import resume from Dashboard or My Profile to upload a text PDF or paste resume text, then review and save. Get started also supports manual profile entry.
2. Open a founder and review match coverage, source dates, and contact provenance. Bookmark if useful.
3. Open Compose email and generate a draft. Review the actual graph trace under Personalization details.
4. Edit the subject or body, then select Recheck in the inline quality card. Add an optional external project video in My Profile or in the composer.
5. Save the draft, reload it from Outreach, and preview the exact test subject and body. Test sending is disabled by default.

## Import researched records

To try the 20 researched founders on a fresh install, run `python -m app.seed --file data/curated-india.csv` from `backend` using the virtual environment. The reviewer CSV includes the company and founder sources. For your own records and contacts, copy `backend/data/curated-template.csv` into an ignored `backend/private` folder and populate one row per founder. Use allowed public sources, official company evidence, founder source URLs and ISO dates. Separate multiple tags with `|`. Use `email_ownership` values `founder`, `company` or `unknown`. Leave missing fields blank. Founder and company facts in the demo are fictional.

```powershell
# From backend
& .\.venv\Scripts\python.exe -m app.seed --file private/founders.csv
# Optional bounded MX lookup for the emails supplied in the CSV
& .\.venv\Scripts\python.exe -m app.seed --file private/founders.csv --check-dns
```

Imports update stable records transactionally. A domain collision or inconsistent repeated company row aborts the import. A DNS status describes routing for the domain. Mailbox status remains unknown.

## Run Local AI

Install [Ollama](https://ollama.com/download) and start the desktop app or run `ollama serve` in a separate terminal. Download the configured model and confirm it is available.

```bash
ollama pull qwen2.5:1.5b
ollama list
```

Open Settings to check whether the service and model are ready. The backend calls only loopback Ollama with bounded structured requests. On timeout, invalid JSON, or unavailable model, the UI labels any template or rule-based result.

```mermaid
flowchart TD
  S([Start]) --> C[Prepare context]
  C --> E[Select evidence and strategy]
  E --> D[Compose with Ollama or fallback]
  D --> V[Insert optional video]
  V --> X{Validate draft}
  X -->|Pass| Q[Assess email quality]
  X -->|Repairable, one pass available| R[Repair with conservative template]
  R --> V
  X -->|Exhausted| B[Needs attention]
  Q --> F[Ready for review]
  F -. Separate user action .-> U[Edit, save and preview]
  U --> T[Confirm test send]
```

See [graph wiring](backend/app/workflows/outreach_graph.py), [state](backend/app/workflows/outreach_state.py), and [nodes](backend/app/workflows/outreach_nodes.py). The graph only produces draft data. SQLite persists drafts after user action, and the separate transport receives the fixed configured test inbox. Tracing is disabled. No AI API keys are required.

## Optional test inbox

Start Mailpit with `docker compose up -d mailpit` from the root, set `MAIL_MODE=mailpit` in `backend/.env`, and restart the backend. The sample sender and recipient are reserved `.test` addresses. Inspect accepted messages in the [Mailpit inbox](http://127.0.0.1:8025).

For an authorized real self-test, set `MAIL_MODE="self-test SMTP"`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_FROM`, `SMTP_USERNAME`, `SMTP_PASSWORD`, and `TEST_EMAIL_TO` in the local env. Use an inbox you control. Port 465 uses implicit TLS, and other ports require STARTTLS. The transport sets only the fixed test recipient and prefixes the subject with `[TEST]`. An SMTP acceptance indicates the server accepted the message. For an uncertain submission, inspect the inbox before taking any further action.

## Tests

```powershell
# From backend
& .\.venv\Scripts\python.exe -m pip install -r requirements-test.txt
& .\.venv\Scripts\python.exe -m pytest -q
# From frontend
npm.cmd run typecheck
npm.cmd run build
npm.cmd test
$env:PLAYWRIGHT_CHANNEL = 'chrome'
npm.cmd run test:e2e
```

On Linux or macOS, use `.venv/bin/python` and `npm`. Set `PLAYWRIGHT_CHANNEL=chrome` when using an installed Chrome, or run `npx playwright install chromium` and leave the channel unset. Build the frontend before browser tests. Browser tests start a temporary SQLite workspace and a loopback SMTP capture on ports 8910 and 8926. They require neither Mailpit nor Ollama.

## Local storage and limitations

This is a single-user workspace. Bind it to loopback when entering personal data. PDF extraction is text-only and raw PDF bytes are discarded after parsing. Video links are external and only the candidate controls their sharing. Matching is a lexical heuristic and the email quality score is advisory. Inbox replies are marked manually.

The SQLite database is created on startup. For a schema reset, stop the server, back up `backend/founderreach.sqlite3`, move it out of the backend directory, and run the seed command again. Source records can be reimported from the original CSV.

See the [methodology](docs/methodology.md), [data dictionary](docs/data-dictionary.md), [demo script](docs/demo-script.md), and [implementation log](docs/implementation-log.md).
