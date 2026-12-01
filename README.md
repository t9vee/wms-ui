# Warehouse Management System: UI

React + TypeScript single-page app for a 5x5 warehouse: live floor map, pallet load/unload, shuttle
status, auditor dashboard and user administration. It talks to a Django REST Framework API.

| | |
| --- | --- |
| **UI repository** | `https://github.com/t9vee/wms-ui` (this repo) |
| **API repository** | `https://github.com/t9vee/wms-api` (setup README at its root) |
| **Hosted UI** | `https://wms-ui-tau.vercel.app` |
| **Hosted API** | `https://wms-api-lzi0.onrender.com` (health check: `/health/`) |
| **Browser login** | `https://wms-ui-tau.vercel.app/login` |

More documentation: [DESIGN.md](DESIGN.md) (decisions and trade-offs) and [AI_USAGE.md](AI_USAGE.md).

## Demo accounts

| Role | Username | Can do |
| --- | --- | --- |
| Admin | `demo_admin` | everything, including user administration |
| Auditor | `demo_auditor` | read-only map + dashboard |
| Technician | `demo_technician` | load and unload pallets |

Hosted passwords are supplied separately and are not stored in this repository.

## Runtimes

- **Node.js 20.19+** (developed on 22) and npm 10+.
- **Python 3.11-3.13** for the API (see the API repo).
- Stack: Vite 8, React 19, TypeScript, Tailwind CSS 4, React Router 7, Recharts, Playwright.

## Run it locally

Start the API first (details in the API repo's README), seeded with demo accounts:

```bash
# in the API repo
python -m venv .venv && source .venv/bin/activate && pip install -r requirements.txt
export EVAL_ADMIN_PASSWORD='change-me-admin-pass'        # placeholders: choose your own, 12-128 chars, no spaces
export EVAL_AUDITOR_PASSWORD='change-me-auditor-pass'
export EVAL_TECHNICIAN_PASSWORD='change-me-technician-pass'
python manage.py migrate --noinput
python manage.py seed_demo
python manage.py runserver 127.0.0.1:8000 --noreload
```

Then the UI:

```bash
npm install
npm start            # http://127.0.0.1:5173, honours HOST and PORT
```

`npm run build` makes a static production build in `dist/`; `npm run typecheck` and `npm run lint` are also available.

## Environment variables

| Variable | Used by | Purpose |
| --- | --- | --- |
| `HOST`, `PORT` | `npm start` | dev-server bind address (default `127.0.0.1:5173`) |
| `VITE_API_BASE_URL` / `REACT_APP_API_BASE_URL` / `API_BASE_URL` | build + dev server | API origin, first one set wins (default `http://127.0.0.1:8000`); baked in at build time |
| `UI_BASE_URL` / `BASE_URL` | Playwright | where the running UI is (default `http://127.0.0.1:5173`) |
| `API_BASE_URL` | Playwright | where the running API is (used for test setup/teardown) |
| `EVAL_{ADMIN,AUDITOR,TECHNICIAN}_{USERNAME,PASSWORD}` | Playwright | demo credentials; **passwords are required**, usernames default to `demo_*` |
| `PLAYWRIGHT_JSON_OUTPUT_FILE` | Playwright | full JSON report path (default `test-results/results.json`) |
| `PLAYWRIGHT_CHROMIUM_EXECUTABLE` | Playwright | optional: use an installed Chrome instead of Playwright's Chromium |

See `.env.example` for placeholders.

## Tests (Playwright, Chromium)

```bash
npx playwright install chromium     # once
# UI and API must already be running, with the demo accounts seeded
export EVAL_ADMIN_PASSWORD=... EVAL_AUDITOR_PASSWORD=... EVAL_TECHNICIAN_PASSWORD=...   # same values the seed used
npm test
```

`npm test` is non-interactive, uses the list + full JSON reporters, and exits non-zero on failure. There is no
`webServer` block: it tests whatever is running at `UI_BASE_URL` / `API_BASE_URL`.

**What is covered (14 tests, one worker, one shared warehouse):** sign-in/out and route protection; map rendering
(25 cells, A1, text labels, legend); load/unload happy path with client validation and count updates; duplicate pallet,
duplicate barcode and occupied-destination rejection; a race where another session takes the destination first;
auditor and technician restrictions checked in the UI **and** directly against the API (403/401); cross-session
live update within 5 s; dashboard counts, 7-day history ending at today, pallet search; shuttle values match the
database; full user-admin lifecycle (create, role change, password reset, deactivate, remove) with effects verified on
the backend; admin-account protection; mobile-width layout, tap targets and a dashboard that fits a phone screen.

**Design of the suite:** tests create only `E2E-`-prefixed pallets in cells the seed leaves free and unload them
afterwards (before and after each test), so runs are repeatable and demo data is untouched.

**Recorded result** (local run, Nov 2026): `14 passed (35.5s)`, 0 failed, 0 skipped. API unit tests: `python manage.py test` ->
44 passed.

> Honest note on the run environment: the sandbox where this was developed could not download Playwright's
> Chromium, so the recorded run used an installed Google Chrome via `PLAYWRIGHT_CHROMIUM_EXECUTABLE`. The committed
> config uses Playwright's bundled Chromium unless that variable is set. Re-run `npm test` on your own machine to confirm.
> Not covered: Firefox/WebKit, real multi-user concurrency under load, the hosted deployment.

## Known limitations

- Session token is kept in `localStorage` (XSS-exposed by design; see DESIGN.md).
- Map updates by polling every 3 s, not WebSockets.
- Shuttle values are read-only; there is no UI to change status or battery (editable in Django admin).
- Free-tier hosting sleeps when idle: the first request can take up to a minute (the login page tells the user).
- The 7-day chart for earlier days is derived from synthetic seeded timestamps; only "today" is live.
- No password-change screen for users themselves (admins reset passwords).
- Admin accounts cannot be created or modified through the app, by design.

## Project layout

```
src/            React app (pages/, components/, context/, lib/ for API client, polling hook, types)
e2e/            Playwright specs and helpers
vite.config.ts  dev server (HOST/PORT) + API base URL injection
```
