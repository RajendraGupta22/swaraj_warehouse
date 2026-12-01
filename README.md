# SwaRaj Warehouse

A 5×5 warehouse floor: map, pallet load/unload, shuttle status, auditor dashboard and user admin.

| Part | Folder | Stack | Docs |
|---|---|---|---|
| API | [`api/`](api/README.md) | Django 4.2, Django REST Framework, SQLite (PostgreSQL when hosted) | [`api/README.md`](api/README.md) |
| UI | [`ui/`](ui/README.md) | React 18, TypeScript, Vite, MUI, Playwright | [`ui/README.md`](ui/README.md), [`ui/DESIGN.md`](ui/DESIGN.md) |

## Quick start

Requires Python 3.9–3.12, Node ≥ 18, and GNU make.

```bash
cp api/.env.example api/.env     # then edit: set the three EVAL_*_PASSWORD values (12–128 chars, no spaces)
make install                     # API venv + requirements, npm install, Playwright Chromium
make dev                         # migrate + seed, then API :8000 and UI :3000 in parallel
```

Open <http://127.0.0.1:3000> and sign in as one of the demo users below, using the password you set in `api/.env`.

`api/.env` is loaded automatically by Django (python-dotenv). Variables already set in your shell win over the file.
Never commit it.

## Demo users

| Role | Username | Can do |
|---|---|---|
| Admin | `demo_admin` | everything, including user administration |
| Auditor | `demo_auditor` | read-only map, shuttle and dashboard |
| Technician | `demo_technician` | map, shuttle, load and unload pallets |

## What to run

Run `make help` for the list. All commands run from this folder.

| I want to… | Command |
|---|---|
| install everything (first time) | `make install` |
| run **API and UI together** (Ctrl-C stops both) | `make dev` |
| run the **API only** (`:8000`) | `make api` |
| run the **UI only** (`:3000`, expects the API on `:8000`) | `make ui` |
| migrate and seed demo data only | `make db` |
| test the **API only** (Django tests) | `make test-api` |
| type-check the **UI only** | `make typecheck` |
| run API tests and the UI type check (no servers needed) | `make test` |
| run **Playwright** against servers I already started | `make test-e2e` |
| run **everything end to end**: start both servers, run Playwright, stop them | `make e2e` |
| demo both on a public IP | `make demo PUBLIC_HOST=<ip>` (foreground) or `make demo-start PUBLIC_HOST=<ip>` (background) |
| build the UI for production (`ui/dist`) | `make build` |
| run the API the production way (gunicorn) | `make serve` |
| wipe the local database | `make clean-db`, then `make db` |

Typical workflows:

- **Day-to-day development:** `make dev` in one terminal, then `make test` in another.
- **Before pushing:** `make test && make e2e`.
- **Debugging a UI test:** `make dev` in one terminal. In another, `cd ui && set -a && source ../api/.env && set +a && npx playwright test --headed`.

### Notes on `make e2e` and `make test-e2e`

- `make e2e` starts its own API and UI, so nothing else may be using ports 8000 or 3000. Stop any running `make dev` first.
  Server logs go to `/tmp/ware_api.log` and `/tmp/ware_ui.log`.
- `make test-e2e` expects both servers to be running already (for example from `make dev`).
- The suite is serial, because all tests share one warehouse. Each test removes the pallets it loads.
- Playwright reads credentials from the `EVAL_*` variables. The Makefile loads them from `api/.env`.
- Failure artifacts (screenshots, traces) are in `ui/test-results/`. Open a trace with `npx playwright show-trace <trace.zip>`.
- If Chromium crashes on launch (`browserType.launch … SIGTRAP`), the machine is missing browser libraries or blocks the
  sandbox. Run `cd ui && npx playwright install-deps chromium`, or run the tests from a normal desktop session.

## Deploying to a cloud server

The API and the UI deploy separately.

**API (gunicorn).** Gunicorn is in `requirements.txt`. The `api/Procfile` is the production start command, for Heroku-style
hosts (Render, Railway, Heroku and similar). It runs `collectstatic`, `migrate` and `seed_demo`, then starts gunicorn on `$PORT`:

```bash
make serve        # the same sequence on a plain server; listens on 0.0.0.0:${PORT:-8000}
```

Set these environment variables on the host (there is no `.env` file in production):

| Variable | Value |
|---|---|
| `DJANGO_SECRET_KEY` | **Required.** A long random string. If unset, Django falls back to an insecure built-in key. |
| `DJANGO_DEBUG` | `0` |
| `DJANGO_ALLOWED_HOSTS` | Your API hostname, e.g. `api.example.com` |
| `CORS_ALLOWED_ORIGINS` | Your UI origin, e.g. `https://app.example.com` |
| `DATABASE_URL` | PostgreSQL URL. Without it the API uses a local SQLite file, which is lost on most cloud hosts. |
| `DJANGO_SECURE_PROXY` | `1` when a proxy terminates HTTPS |
| `EVAL_{ADMIN,AUDITOR,TECHNICIAN}_PASSWORD` | Demo user passwords |
| `DJANGO_ENABLE_DOCS` | `1` only if you want Swagger public |

Check it with `curl https://<api-host>/health/`. Gunicorn doesn't serve HTTPS itself. Put it behind the platform's
load balancer or a reverse proxy such as nginx.

**UI (static files).** The UI is a static single-page app. The API URL is compiled in at build time:

```bash
VITE_API_BASE_URL=https://api.example.com make build     # output: ui/dist
```

Upload `ui/dist` to any static host (Netlify, S3 plus CDN, nginx). Configure it to serve `index.html` for unknown
paths, because the app uses client-side routes such as `/dashboard`. Then add the UI's origin to the API's
`CORS_ALLOWED_ORIGINS`.

### Quick demo on a public IP (no DNS, no HTTPS)

For a hackathon demo, one command builds the UI and runs both servers on the machine:

```bash
# copy the project to the server, then, in its folder:
cp api/.env.example api/.env            # set the three EVAL_*_PASSWORD values
make install
make demo PUBLIC_HOST=<server public IP>
```

Then open `http://<server public IP>:3000` (UI). The API is at `http://<server public IP>:8000`, with Swagger at
`/api/docs/`. Details:

- **Open ports 3000 and 8000** in the cloud firewall / security group. Without this the page won't load from outside.
- `PUBLIC_HOST` is baked into the UI build as the API address, and is added to the API's allowed hosts and CORS origins.
  If the server's IP changes, run `make demo` again with the new one.
- The API uses gunicorn. The UI uses `vite preview`, which is fine for a demo but not meant for real traffic.
- `make demo` runs in the foreground (Ctrl-C stops both). To keep it running after you log out, use the
  background commands below.
- Plain HTTP only. Passwords and tokens travel unencrypted, so use only demo data.
- Data is in the SQLite file `api/db.sqlite3` unless you set `DATABASE_URL`.

**Run in the background** (survives logout, no `tmux` needed):

```bash
make demo-start PUBLIC_HOST=<server public IP>   # builds, then starts API + UI; ready in ~20-40 s
make demo-status                                 # running? plus a health check of both servers
make demo-logs                                   # follow the log (Ctrl-C leaves the demo running)
make demo-stop                                   # stop both
```

**UI loads but can't reach the API?** Run `make demo-check PUBLIC_HOST=<ip>`. It checks the compiled API address, the API
locally and via the public IP, the CORS header, and the UI. Most often the cause is port 8000 closed in the firewall, or
opening the UI at a different address than `PUBLIC_HOST`.

The log is `.demo/demo.log`. If it isn't working, check it: a "port in use" error means something else holds
port 8000 or 3000 (for example `make dev`). Use other ports with `DEMO_API_PORT=8124 DEMO_UI_PORT=3124`, and pass the
same values to `demo-status` and `demo-stop`. Open those ports in the firewall instead of 3000 and 8000.

## API documentation (Swagger)

With the API running, open:

- <http://127.0.0.1:8000/api/docs/>: Swagger UI
- <http://127.0.0.1:8000/api/redoc/>: ReDoc
- <http://127.0.0.1:8000/api/schema/>: raw OpenAPI file

The docs routes exist only when `DJANGO_DEBUG=1` or `DJANGO_ENABLE_DOCS=1` is set. Leave both off on any hosted deployment
that should not publish them.

To call protected endpoints from Swagger:

1. Run `POST /api/auth/login/` with a demo username and password. Copy `token` from the response.
2. Click **Authorize** and enter the full header value: `Token <your key>`. That is the word `Token`, a space, then the key.
   Pasting only the key gives "Authentication credentials were not provided".

## Troubleshooting

| Symptom | Cause and fix |
|---|---|
| `Skipping demo_admin: EVAL_ADMIN_PASSWORD is not set` | The password is missing from `api/.env`, or the file doesn't exist. Copy `api/.env.example` and fill it in. |
| Browser shows CORS errors | `CORS_ALLOWED_ORIGINS` in `api/.env` must include `http://127.0.0.1:3000`. Restart the API after editing. |
| `/api/` returns 404 | Expected: there is no index page. Use `/api/docs/`. |
| `/api/docs/` returns 404 | Set `DJANGO_ENABLE_DOCS=1` (or `DJANGO_DEBUG=1`) in `api/.env` and restart. |
| Swagger returns 401 after Authorize | The value must start with `Token `. The token is also revoked by logout or a password change, so log in again. |
| `npm: command not found` / `node/npm not found on PATH` | Node isn't loaded in this shell. Load it (e.g. `module load`), or pass it: `make e2e NODE_HOME=/ms/dist/ossjs/PROJ/node/24.22.1`. |
| `make e2e` fails with "address already in use" or servers not ready | Another API or UI is already on port 8000 or 3000. Stop it first. |
| Use `127.0.0.1`, not `localhost` | The Playwright config bypasses the corporate proxy for `127.0.0.1`, and CORS is configured for it. |
