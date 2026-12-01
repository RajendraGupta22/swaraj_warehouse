# AI usage

**Tool**: Claude Code (Anthropic) as a coding agent, driven by the candidate's brief and style rules
(PEP 8, type hints, class-based code, factory pattern where useful).

**Tasks supported**: scaffolding both apps, the Django models/services/permissions, the React pages, the
Playwright tests and these documents.

**Verification performed**
- API: 16 Django tests (`python manage.py test tests`) covering roles, validation, conflicts, history. All pass.
- UI: `tsc --noEmit` and `vite build` pass.
- Seed command run twice on a fresh SQLite DB: 3 users / 9 pallets / 7 snapshots both times (idempotent).
- Playwright: see README "Test results" for what has actually been executed.

**Remaining uncertainty**: hosted deployment and the cross-browser/mobile appearance have not been
visually reviewed by the candidate yet. Candidate must review every file before submission and update this
file with corrections they actually made.
