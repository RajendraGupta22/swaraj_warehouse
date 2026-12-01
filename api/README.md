# SwaRaj Warehouse API (Django REST Framework)

Backend for the warehouse management take-home. Project overview and the `make` commands: see the [root README](../README.md). UI docs: [`ui/README.md`](../ui/README.md).

- **Python**: 3.9 – 3.12 (developed on 3.9). Django 4.2 LTS, DRF 3.15.
- **Database**: SQLite locally (`SQLITE_PATH`, default `./db.sqlite3`); hosted may set `DATABASE_URL` (PostgreSQL).

## Setup

```bash
python -m venv .venv && . .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env   # edit: set EVAL_*_PASSWORD (12-128 chars, no spaces); loaded automatically (python-dotenv)
python manage.py migrate --noinput
python manage.py seed_demo
python manage.py runserver 127.0.0.1:8000 --noreload
```

`seed_demo` is idempotent: it upserts the three demo users from `EVAL_*` variables
(usernames default to `demo_admin`, `demo_auditor`, `demo_technician`), creates the shuttle,
9 sample pallets and 6 days of occupancy history **only if missing**. It never deletes data.
A user whose `*_PASSWORD` is unset is skipped with a warning. There is no destructive reset command.

`python manage.py snapshot_occupancy` stores today's count (optional; operations already do this).

## Environment variables

| Name | Purpose |
|---|---|
| `SQLITE_PATH` | SQLite file path (local) |
| `DATABASE_URL` | Hosted database (overrides SQLite) |
| `DJANGO_SECRET_KEY` | **Required when hosted** |
| `DJANGO_DEBUG` | `1` enables debug / permissive CORS when no origins set |
| `DJANGO_ENABLE_DOCS` | `1` serves Swagger at `/api/docs/` (also on when `DJANGO_DEBUG=1`) |
| `DJANGO_ALLOWED_HOSTS` | Comma separated hosts |
| `CORS_ALLOWED_ORIGINS` | Comma separated UI origins |
| `DJANGO_SECURE_PROXY` | `1` behind an HTTPS-terminating proxy |
| `EVAL_{ADMIN,AUDITOR,TECHNICIAN}_{USERNAME,PASSWORD}` | Demo accounts |

Values in `.env` never override variables already set in the shell.

`evaluation.json` runs `seed_demo` and uses `/health/` as the readiness path.

## Endpoints (all JSON, `Authorization: Token <key>`)

| Method & path | Roles |
|---|---|
| `GET /health/` | public |
| `POST /api/auth/login/`, `POST /api/auth/logout/`, `GET /api/auth/me/` | any / authenticated |
| `GET /api/map/`, `GET /api/shuttle/` | all roles |
| `POST /api/pallets/load/`, `POST /api/locations/<code>/unload/` | technician, admin |
| `GET /api/dashboard/` | auditor, admin |
| `GET/POST /api/users/`, `PATCH/DELETE /api/users/<id>/` | admin |

Errors: `{"detail": str, "code": str, "errors"?: {field: [msg]}}`. 400 validation, 401 unauthenticated,
403 forbidden, 409 conflict (`location_occupied`, `location_empty`, `duplicate_pallet`, `shuttle_unavailable`).

## Tests

```bash
python manage.py test tests
```

## Hosted vs local differences

Hosted uses PostgreSQL via `DATABASE_URL`, gunicorn (see `Procfile`) and WhiteNoise; local uses SQLite and
`runserver`. Free tiers sleep when idle, so the first request can be slow.
