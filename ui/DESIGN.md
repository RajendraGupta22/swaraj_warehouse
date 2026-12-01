# Design

## 1. Interpretation of the brief

- The floor is a 5×5 grid, columns A–E, rows 1–5. **A1 is the transfer point** and never stores a pallet, which
  leaves **24 storage locations**. All capacity numbers use 24.
- Operations complete immediately. "Load" means palletise at A1 and move to the chosen location in one step;
  "Unload" moves the pallet from its location to A1 **and removes it from stock** in one step. A1 therefore
  has no state of its own and is always drawn as the transfer point.
- One shuttle exists. It is a database row that everyone can read; nothing edits it from the application.
- A pallet is removed from stock, not deleted: its record stays (status `unloaded`, location cleared) so the
  operation history and dashboard remain auditable.
- Roles are exclusive (one role per user): `admin`, `auditor`, `technician`. Admins have every capability.

## 2. Architecture

```
Browser (React + TS, MUI)  ──HTTPS/JSON, Authorization: Token──▶  Django REST Framework  ──▶  SQLite (local) / PostgreSQL (hosted)
   ApiClient · AuthContext · usePolling                           views → services → models
```

### API (separate repository)

| Layer | Responsibility |
|---|---|
| `accounts` | custom `User` with `role`; `UserFactory` (create/upsert); `PermissionFactory` builds `IsAdminRole`, `CanOperateStock`, `CanViewDashboard`; login/logout/me; admin user endpoints |
| `warehouse.grid` | `WarehouseGrid`: the only place that knows the grid shape, transfer point and valid codes |
| `warehouse.models` | `Pallet`, `OperationLog`, `Shuttle`, `OccupancySnapshot` |
| `warehouse.services` | `WarehouseService` (validate + load/unload in a transaction), `OccupancyHistory`, `ShuttleService`, `DashboardService` |
| `warehouse.exceptions` | `DomainError` subclasses carrying an HTTP status and stable `code`; one exception handler turns every error into `{detail, code, errors?}` |
| `warehouse.views` | thin class-based `APIView`s: parse request, call a service, serialise |

Code style: PEP 8, type hints throughout, class-based views and services. Patterns used where they earn their
place: a **factory** for permission classes (one table of role sets instead of several near-identical classes)
and for user creation (seeding and the admin API apply the same rules). Nothing else is patterned for its own sake.

### UI (this repository)

| Piece | Responsibility |
|---|---|
| `api/client.ts` (`ApiClient`, `ApiError`) | the only code that calls `fetch`; attaches the token, maps error bodies to `ApiError`, triggers logout on a 401 |
| `auth/AuthContext` | current user, `login`, `logout`, `hasRole`; restores the session from the stored token |
| `components/RoleRoute` | route guard (login, then optional role list); shows a "no permission" notice instead of the page |
| `hooks/usePolling` | fetch now, then every N ms while the tab is visible; refetches when the tab becomes visible again |
| `components/WarehouseMap`, `LoadDialog`, `PalletDialog`, `Layout` | presentation and the load/unload interactions |
| `pages/*` | Map, Shuttle, Dashboard, Users, Login |

The UI hides controls a role cannot use, but this is cosmetic: every restriction is enforced by the API.

## 3. Data model

```
User(role) 1───* Pallet.loaded_by / unloaded_by
           1───* OperationLog.performed_by
Pallet 1───* OperationLog           Shuttle (single row)           OccupancySnapshot(date unique)
```

- `Pallet`: pallet number, barcode, product name, quantity, `location` (nullable), `status`
  (`in_stock`/`unloaded`), loaded/unloaded timestamps and users.
- **The map is derived** from in-stock pallets; there is no separate "location" table, so a location can never
  disagree with its pallet.
- **Database constraints** (partial unique indexes, only for `status = in_stock`): one pallet per location, unique
  pallet number, unique barcode; plus `quantity ≥ 1`. Pallet number and barcode become reusable after unload.
  Because the database enforces this, two simultaneous loads to the same location cannot both succeed: the loser
  gets an `IntegrityError`, which is returned as a 409 conflict.
- `OperationLog` is append-only: action, location, pallet, user, timestamp. It feeds "recent operations".
- `OccupancySnapshot`: one row per UTC date with `occupied` and `capacity`.

## 4. Permissions (enforced in the API, mirrored in the UI)

| Capability | Technician | Auditor | Admin |
|---|:-:|:-:|:-:|
| Login, view map, pallet details, shuttle | ✔ | ✔ | ✔ |
| Load / unload | ✔ | ✘ (403) | ✔ |
| Auditor dashboard | ✘ (403) | ✔ | ✔ |
| User administration | ✘ (403) | ✘ (403) | ✔ |

Unauthenticated requests get 401 on everything except `/health/` and login.

## 5. Workflows

**Load**: technician opens the dialog (or taps a free cell, which preselects it) → `POST /api/pallets/load/` →
the service validates input, checks the shuttle is available, then in one transaction checks the location,
pallet number and barcode, creates the pallet, writes an `OperationLog` row and updates today's snapshot →
response carries a message and fresh counts → the UI toasts, closes the dialog and refreshes the map.

**Unload**: tap an occupied cell → details → Unload → confirmation → `POST /api/locations/<code>/unload/` →
the pallet row is locked (`select_for_update`), marked `unloaded`, location cleared, logged, snapshot updated.

**Cross-session updates**: every client polls `/api/map/` every 3 s while its tab is visible (and immediately
when it becomes visible), so another session's change shows up in ≤ ~3 s, inside the 5 s requirement. If a pallet's
details are open and another session unloads it, the dialog closes with a notice.

**User administration**: create (auditor/technician only), change role, reset password, remove/restore access.
Password reset and removal delete the user's token, so existing sessions end on their next request.

## 6. Validation and failure handling

| Case | Behaviour |
|---|---|
| Missing / blank fields | 400, per-field messages shown under each field |
| Pallet number, barcode | 3+ chars from letters, digits, `.`, `_`, `-`; no spaces; max 32 / 64 |
| Product name | 1–120 characters |
| Quantity | whole number 1–100 000 (rejects 0, negatives, decimals, text, booleans) |
| Location | case-insensitive; must be B1–E5; `A1` gets a specific "transfer point" message |
| Occupied location | 409 `location_occupied`; nothing written |
| Duplicate pallet number / barcode in stock | 409 `duplicate_pallet`, message names the field |
| Unload an empty location | 409 `location_empty` (e.g. another session already unloaded it) |
| Unload `A1` or an unknown code | 400 |
| Shuttle `offline` | load/unload refused with 409 `shuttle_unavailable`; other statuses and battery level do not block |
| Race between two sessions | database constraint decides; loser gets 409, UI shows the message in the dialog |
| Network failure | UI shows "Cannot reach the server"; the dialog stays open so input is not lost |
| Expired/revoked token | any 401 clears the session and returns to login |
| Wrong password | 401 with a generic message (does not reveal whether the user exists) |

Each load/unload is a single transaction, so a failure never leaves a half-applied change.
Admin-account safety: only `auditor`/`technician` can be assigned; admin accounts and one's own account cannot be
modified or removed through the API, preventing accidental lock-out. "Remove access" deactivates the account
(history keeps the username) and can be undone with Restore. Passwords need 12+ characters.

## 7. Auditor dashboard and the occupancy chart

- **Definition of a daily value**: the number of occupied storage locations at the **end of that UTC day**;
  free = 24 − occupied. The two bars stack to 24.
- **How it is produced**: every load/unload upserts today's snapshot, so the last operation of a day leaves that
  day's final value. `python manage.py snapshot_occupancy` can also be scheduled. **Today's bar is always computed
  live** from current stock, so the chart's last bar always equals the headline counts.
- **Gaps**: a day without a snapshot carries the previous day's value forward (stock cannot change without an
  operation, and operations write snapshots).
- **Sample history**: `seed_demo` creates snapshots for the six days before today – 4, 7, 10, 8, 12, 9 occupied
  (oldest first) – only where missing. The seeded stock is 9 pallets, so yesterday's 9 joins up with the starting
  state. This history is synthetic: it is not derived from operations and is not reproduced by the operation log.
- The dashboard also lists stock per product, every in-stock pallet (location, barcode, quantity, loaded time) and
  the 15 most recent operations. The chart has a table alongside it for accessibility.

## 8. Authentication choice

DRF token authentication: simple, stateless for the UI, easy to revoke (delete the token). The token lives in
`localStorage`, which keeps the exercise simple but is readable by injected scripts; a production design would
use short-lived tokens or HTTP-only cookies with CSRF protection. CORS is restricted to the configured UI origin.

## 9. UI and accessibility decisions

- Map state uses colour **and** an icon **and** a word; A1 additionally uses a dashed border and the word "Transfer".
- Cells are buttons with descriptive `aria-label`s; errors use `role="alert"`, success toasts `role="status"`.
- Layout is mobile-first: the grid uses equal-fraction columns with square cells, the tab bar scrolls horizontally,
  tables scroll inside their container, dialogs are full-width on small screens.
- The load destination is a native `<select>` listing all storage locations, with occupied ones disabled and
  labelled; it is reliable on touch devices and the server still re-checks the choice.

## 10. Testing approach

Playwright (Chromium) exercises the running UI and API end to end; the API is also used directly to prepare data and
to assert that restricted calls return 403. Tests run serially against one warehouse, use unique identifiers and clean
up what they create, and read credentials from `EVAL_*` variables. A separate Django test suite (16 tests) covers
permissions, validation, conflicts, history and the user lifecycle at API level. See the README for the current
execution status of the Playwright suite.

## 11. Trade-offs and deferred work

- Polling instead of WebSockets/SSE: simplest thing that meets the 5 s requirement, at the cost of constant light load.
- UTC days instead of a configurable warehouse timezone.
- No login throttling, token expiry, password-change self-service or audit of failed logins.
- No pagination, search or filtering on lists (bounded by 24 pallets / 15 operations).
- A single `role` per user; no per-location or per-shift permissions.
- No code-splitting of the UI bundle.
- Shuttle status and battery are static data; no simulation, no hardware communication (out of scope).
- Hosted deployment details (provider, database) are documented in the README once chosen; local and hosted differ only
  in database (SQLite vs PostgreSQL via `DATABASE_URL`), server (`runserver` vs gunicorn) and environment variables.
