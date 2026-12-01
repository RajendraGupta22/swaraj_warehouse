# SwaRaj Warehouse – UI

React + TypeScript front end for a 5×5 warehouse: live map, pallet load/unload, shuttle status,
auditor dashboard and user administration. It talks to a Django REST Framework API (the `api/` folder of this project).

| | |
|---|---|
| UI repository | `<UI_REPO_URL>` |
| API repository | `<API_REPO_URL>` (setup: its `README.md`) |
| Hosted UI | `<HOSTED_UI_URL>` |
| Hosted API | `<HOSTED_API_URL>` (health check: `/health/`) |
| Design / decisions | [DESIGN.md](DESIGN.md) |
| AI usage | [AI_USAGE.md](AI_USAGE.md) |

> Replace the `<...>` placeholders once the repositories and hosting exist. For the quickest local start,
> use `make dev` from the project root (see the [root README](../README.md)).
> Hosted free tiers sleep when idle: the first request after a pause can take a while.

## Demo users

| Role | Username | Can do |
|---|---|---|
| Admin | `demo_admin` | everything, including user administration |
| Auditor | `demo_auditor` | read-only map, shuttle, auditor dashboard |
| Technician | `demo_technician` | map, shuttle, load and unload pallets |

Passwords are never stored in the repositories. Locally they come from `EVAL_*` environment variables (below).

## Supported runtimes

- Node.js ≥ 18 (developed on 24), npm ≥ 9
- API: Python 3.9 – 3.12

## Stack

React 18, TypeScript (strict), Vite 5, MUI 5, React Router 6, Recharts, Playwright (Chromium).

## Quick start (local)

1. **API** (in the API repository; see its README for detail):

   ```bash
   python -m venv .venv && . .venv/bin/activate
   pip install -r requirements.txt
   export EVAL_ADMIN_PASSWORD='…' EVAL_AUDITOR_PASSWORD='…' EVAL_TECHNICIAN_PASSWORD='…'   # 12–128 chars, no spaces
   export CORS_ALLOWED_ORIGINS=http://127.0.0.1:3000
   python manage.py migrate --noinput
   python manage.py seed_demo
   python manage.py runserver 127.0.0.1:8000 --noreload
   ```

2. **UI** (this repository):

   ```bash
   npm install
   VITE_API_BASE_URL=http://127.0.0.1:8000 npm start      # http://127.0.0.1:3000
   ```

3. Sign in with a demo username and the password you exported.

Other useful scripts: `npm run typecheck`, `npm run build`.

## Environment variables

| Variable | Used by | Purpose |
|---|---|---|
| `HOST`, `PORT` | `npm start` | dev-server bind address (defaults `127.0.0.1`, `3000`, fails if the port is busy) |
| `VITE_API_BASE_URL` or `REACT_APP_API_BASE_URL` | app (build/dev time) | API base URL (default `http://127.0.0.1:8000`) |
| `API_BASE_URL` | Playwright | API used for test data set-up and cleanup |
| `UI_BASE_URL` / `BASE_URL` | Playwright | UI under test (default `http://127.0.0.1:3000`) |
| `EVAL_{ADMIN,AUDITOR,TECHNICIAN}_{USERNAME,PASSWORD}` | Playwright (and API seed) | demo credentials; usernames default to `demo_admin`, `demo_auditor`, `demo_technician` |
| `PLAYWRIGHT_JSON_OUTPUT_FILE` | Playwright | JSON report path (default `test-results/report.json`) |

`.env.example` lists placeholders only. `VITE_*`/`REACT_APP_*` values are compiled into the bundle, so they must
never contain secrets. The API base URL is the only one the app uses.

## Features at a glance

- **Map** – 25 labelled cells, legend, A1 shown as a dashed blue transfer point. Free = green with a check icon and
  the word "Free"; occupied = red with a cross icon, the word "Occupied" and the pallet number, so colour is
  never the only signal. Tapping an occupied cell shows pallet details; polling refreshes every 3 s while the tab is visible.
- **Load** (technician/admin) – dialog with pallet number, barcode, product, quantity and destination; server-side
  validation errors appear on the fields; success shows a toast and the map updates immediately.
  Tapping a free cell opens the dialog with that location preselected.
- **Unload** (technician/admin) – from the pallet details, with a confirmation step.
- **Shuttle** – identifier, status and battery from the database (read-only).
- **Dashboard** (auditor/admin) – occupied/free/utilisation/units, 7-day occupancy chart plus an accessible table,
  stock per product, pallet list, recent operations.
- **Users** (admin) – create, change role, reset password, remove/restore access.
- **Responsive** – works from 375 px wide phones up; the map scales, tables scroll inside their container.

## Tests (Playwright, Chromium)

The suite drives the real UI against a running API, and uses the API directly only to prepare data and clean up.
It does **not** start servers (no `webServer`); start the API and UI first.

```bash
npx playwright install chromium
API_BASE_URL=http://127.0.0.1:8000 UI_BASE_URL=http://127.0.0.1:3000 \
EVAL_ADMIN_PASSWORD='…' EVAL_AUDITOR_PASSWORD='…' EVAL_TECHNICIAN_PASSWORD='…' \
npm test
```

`npm test` is non-interactive, exits non-zero on failure and writes a full JSON report
(list + JSON reporters; `PLAYWRIGHT_JSON_OUTPUT_FILE` respected). Tests run serially in one worker because they
share one warehouse; every pallet a test loads is unloaded afterwards, and pallet numbers/barcodes carry a unique
per-run suffix so repeated runs never collide. Credentials are read only from `EVAL_*` variables.

| Area | What is asserted |
|---|---|
| Authentication | wrong password shows an error; unauthenticated users are redirected to `/login`; navigation tabs per role |
| Map | 25 cells, legend text, A1 is `transfer`, state is available as text |
| Load/unload | dialog → toast → cell becomes occupied → counts +1 → details → confirm unload → cell free → counts restored |
| Failures | duplicate pallet number, invalid quantity, location taken by another session after the form opened |
| Cross-session | a change made through the API appears in a second browser context within 5 s (both load and unload) |
| Permissions | auditor has no load/unload controls and gets 403 from the API; technician/auditor blocked from dashboard/users in UI and API |
| Shuttle & dashboard | UI values equal the API values; chart, 7-row history table, pallet and operation tables |
| Admin | create (with weak password rejected), login as new user, reset password revokes the old session, role change, remove access blocks login, cannot remove self |
| Mobile | 375 px viewport: no horizontal overflow, map cells large enough to tap |

### Test results

**Playwright: 20 passed** (`make e2e` from the project root, Chromium, serial, ~43 s).

If Chromium crashes on launch (`SIGTRAP`) in a restricted shell, run the tests from a normal terminal session
on a machine where Chromium starts.

Other checks that **were** run:

| Check | Result |
|---|---|
| API: `python manage.py test tests` | 16 passed |
| UI: `npm run typecheck` / `npm run build` | pass |
| Seed command run twice on a fresh SQLite DB | identical counts (3 users, 9 pallets, 7 snapshots) |

## Known limitations

- Mobile and visual appearance have only been checked by the automated 375 px layout test, not reviewed by eye.
- The auth token is stored in `localStorage` (simple, but exposed to XSS); there is no token expiry or login throttling.
- Updates use polling (3 s), not WebSockets; polling pauses while the tab is hidden.
- Day boundaries for history are UTC.
- The shuttle is read-only; no battery or status simulation.
- Hosted free tiers sleep when idle; cold starts are slow.
- No pagination: the grid holds at most 24 pallets, recent operations are capped at 15.
- The main JS bundle is above 500 kB (MUI + Recharts); no code-splitting was done.

More detail on assumptions and trade-offs is in [DESIGN.md](DESIGN.md).
