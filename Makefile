# Warehouse management: run and test API + UI, separately or together.
# Usage: make help
SHELL := /bin/bash
API_DIR := api
UI_DIR  := ui
PY      := $(abspath $(API_DIR))/.venv/bin/python
API_URL := http://127.0.0.1:8000
UI_URL  := http://127.0.0.1:3000
# Load api/.env (EVAL_* credentials etc.) into the environment of a recipe line.
LOADENV := set -a; source $(abspath $(API_DIR))/.env; set +a

# Optional: point at a Node install that is not on PATH, e.g.
#   make e2e NODE_HOME=/ms/dist/ossjs/PROJ/node/24.22.1
ifdef NODE_HOME
export PATH := $(NODE_HOME)/bin:$(NODE_HOME):$(PATH)
endif

.DEFAULT_GOAL := help
.PHONY: check-node check-api-env help install install-api install-ui db api ui dev \
        test test-api typecheck test-e2e e2e clean-db build serve demo demo-api demo-ui demo-start demo-stop demo-status demo-logs demo-check

help: ## Show this help
	@grep -E '^[a-z0-9-]+:.*##' $(MAKEFILE_LIST) | awk -F':.*## ' '{printf "  make %-14s %s\n", $$1, $$2}'

check-node:
	@command -v node >/dev/null && command -v npm >/dev/null || { \
	  echo "ERROR: node/npm not found on PATH."; \
	  echo "  Load Node first (e.g. 'module load' for Node 18+), or run:"; \
	  echo "  make $(MAKECMDGOALS) NODE_HOME=/path/to/node"; exit 127; }
check-api-env:
	@test -x $(PY) || { echo "ERROR: API venv missing. Run: make install-api"; exit 1; }
	@test -f $(API_DIR)/.env || { echo "ERROR: api/.env missing. Run: cp api/.env.example api/.env and set EVAL_*_PASSWORD"; exit 1; }

install: install-api install-ui ## Install API + UI dependencies and Chromium
install-api: ## Create API venv and install requirements
	cd $(API_DIR) && { test -d .venv || python3 -m venv .venv; } && .venv/bin/pip install -q -r requirements.txt
install-ui: check-node ## npm install + Playwright Chromium
	cd $(UI_DIR) && npm install && npx playwright install chromium

db: ## Migrate and seed demo users
	cd $(API_DIR) && $(PY) manage.py migrate --noinput && $(PY) manage.py seed_demo

api: check-api-env db ## Run API on :8000
	cd $(API_DIR) && exec $(PY) manage.py runserver 127.0.0.1:8000 --noreload
ui: check-node ## Run UI on :3000
	cd $(UI_DIR) && VITE_API_BASE_URL=$(API_URL) exec npm start

dev: check-node check-api-env db ## Run API and UI together in parallel (Ctrl-C stops both)
	@$(MAKE) -j2 --no-print-directory api-only ui

.PHONY: api-only
api-only:
	cd $(API_DIR) && exec $(PY) manage.py runserver 127.0.0.1:8000 --noreload

test-api: ## Django tests
	cd $(API_DIR) && $(PY) manage.py test
typecheck: check-node ## UI type check
	cd $(UI_DIR) && npm run typecheck
test: test-api typecheck ## API tests + UI typecheck (no servers needed)

test-e2e: check-node ## Playwright only (API and UI must already be running)
	$(LOADENV); cd $(UI_DIR) && API_BASE_URL=$(API_URL) UI_BASE_URL=$(UI_URL) npm test

# Start both servers in the background, wait until ready, run Playwright, always clean up.
e2e: check-node check-api-env db ## Start API+UI, run Playwright, stop servers
	@$(LOADENV); \
	cd $(abspath $(API_DIR)) && setsid $(PY) manage.py runserver 127.0.0.1:8000 --noreload >/tmp/ware_api.log 2>&1 & API_PID=$$!; disown $$API_PID; \
	cd $(abspath $(UI_DIR)) && VITE_API_BASE_URL=$(API_URL) setsid npm start >/tmp/ware_ui.log 2>&1 & UI_PID=$$!; disown $$UI_PID; \
	trap 'kill -TERM -- -$$API_PID -$$UI_PID 2>/dev/null; kill $$API_PID $$UI_PID 2>/dev/null' EXIT; \
	for i in $$(seq 1 60); do \
	  curl -fsS --noproxy '*' $(API_URL)/health/ >/dev/null 2>&1 && curl -fsS --noproxy '*' $(UI_URL) >/dev/null 2>&1 && break; \
	  kill -0 $$API_PID 2>/dev/null || { echo "API exited early:"; tail -n 15 /tmp/ware_api.log; exit 1; }; \
	  kill -0 $$UI_PID 2>/dev/null || { echo "UI exited early:"; tail -n 15 /tmp/ware_ui.log; exit 1; }; \
	  sleep 1; test $$i -eq 60 && { echo "servers not ready; see /tmp/ware_*.log"; exit 1; }; \
	done; \
	cd $(abspath $(UI_DIR)) && API_BASE_URL=$(API_URL) UI_BASE_URL=$(UI_URL) npm test

clean-db: ## Delete api/db.sqlite3 (re-run `make db` afterwards)
	rm -f $(API_DIR)/db.sqlite3

build: check-node ## Production build of the UI into ui/dist (set VITE_API_BASE_URL for the target API)
	cd $(UI_DIR) && npm run build

serve: check-api-env ## Run the API the production way (collectstatic, migrate, seed, gunicorn on :8000)
	cd $(API_DIR) && $(PY) manage.py collectstatic --noinput && $(PY) manage.py migrate --noinput \
	  && $(PY) manage.py seed_demo && exec $(abspath $(API_DIR))/.venv/bin/gunicorn config.wsgi \
	  --bind 0.0.0.0:$${PORT:-8000} --workers $${WEB_CONCURRENCY:-2}

# Settings remembered by demo-start, so demo-check/status/stop need no arguments.
# Command-line values still win.
-include .demo/vars.mk

# Public-IP demo: build the UI against this server's address, then run API (gunicorn)
# and UI (vite preview) together. Usage: make demo PUBLIC_HOST=203.0.113.10
# Ports can be changed: DEMO_API_PORT (default 8000), DEMO_UI_PORT (default 3000).
DEMO_API_PORT ?= 8000
DEMO_UI_PORT  ?= 3000
DEMO_DIR      := .demo
DEMO_ENV = DJANGO_ALLOWED_HOSTS=$(PUBLIC_HOST),127.0.0.1,localhost \
           CORS_ALLOWED_ORIGINS=http://$(PUBLIC_HOST):$(DEMO_UI_PORT)

demo: check-node check-api-env ## Build + run API and UI together on a public IP (needs PUBLIC_HOST=<ip>)
	@test -n "$(PUBLIC_HOST)" || { echo "ERROR: pass the server's public IP: make demo PUBLIC_HOST=<ip>"; exit 1; }
	@case "$(PUBLIC_HOST)" in 127.*|localhost|0.0.0.0|::1) \
	  if [ "$(ALLOW_LOOPBACK)" != "1" ]; then echo "ERROR: PUBLIC_HOST=$(PUBLIC_HOST) points at this machine. Browsers elsewhere would call THEIR OWN localhost, so the UI could not reach the API."; echo "  Use the server's public IP (or ALLOW_LOOPBACK=1 to test on this machine only)."; exit 1; fi;; esac
	cd $(UI_DIR) && VITE_API_BASE_URL=http://$(PUBLIC_HOST):$(DEMO_API_PORT) npm run build
	@echo "UI:      http://$(PUBLIC_HOST):$(DEMO_UI_PORT)"
	@echo "API:     http://$(PUBLIC_HOST):$(DEMO_API_PORT)   (docs: /api/docs/)"
	@$(MAKE) -j2 --no-print-directory demo-api demo-ui

demo-api:
	cd $(API_DIR) && $(DEMO_ENV) $(PY) manage.py collectstatic --noinput \
	  && $(DEMO_ENV) $(PY) manage.py migrate --noinput && $(DEMO_ENV) $(PY) manage.py seed_demo \
	  && $(DEMO_ENV) exec .venv/bin/gunicorn config.wsgi --bind 0.0.0.0:$(DEMO_API_PORT) --workers 2

demo-ui:
	cd $(UI_DIR) && HOST=0.0.0.0 PORT=$(DEMO_UI_PORT) exec npx vite preview

# Background mode: survives logout. Logs: .demo/demo.log, PID file: .demo/demo.pid
demo-start: ## Start the demo in the background (needs PUBLIC_HOST=<ip>)
	@test -n "$(PUBLIC_HOST)" || { echo "ERROR: PUBLIC_HOST is required (the server address browsers will use)."; echo "  Example: make demo-start PUBLIC_HOST=203.0.113.10"; echo "  This server's addresses: $$(hostname -I 2>/dev/null)"; exit 1; }
	@case "$(PUBLIC_HOST)" in 127.*|localhost|0.0.0.0|::1) \
	  if [ "$(ALLOW_LOOPBACK)" != "1" ]; then echo "ERROR: PUBLIC_HOST=$(PUBLIC_HOST) points at this machine. Browsers elsewhere would call THEIR OWN localhost, so the UI could not reach the API."; echo "  Use the server's public IP (or ALLOW_LOOPBACK=1 to test on this machine only)."; exit 1; fi;; esac
	@mkdir -p $(DEMO_DIR)
	@if [ -f $(DEMO_DIR)/demo.pid ] && kill -0 $$(cat $(DEMO_DIR)/demo.pid) 2>/dev/null; then \
	  echo "Already running (pid $$(cat $(DEMO_DIR)/demo.pid)). Not changing anything. To restart: make demo-stop, then demo-start."; exit 1; fi
	@printf 'PUBLIC_HOST ?= %s\nDEMO_API_PORT ?= %s\nDEMO_UI_PORT ?= %s\n' '$(PUBLIC_HOST)' '$(DEMO_API_PORT)' '$(DEMO_UI_PORT)' > $(DEMO_DIR)/vars.mk
	@setsid -f bash -c 'echo $$$$ > $(DEMO_DIR)/demo.pid; exec $(MAKE) --no-print-directory demo \
	  PUBLIC_HOST=$(PUBLIC_HOST) DEMO_API_PORT=$(DEMO_API_PORT) DEMO_UI_PORT=$(DEMO_UI_PORT) $(if $(NODE_HOME),NODE_HOME=$(NODE_HOME))' \
	  >$(DEMO_DIR)/demo.log 2>&1 < /dev/null
	@sleep 1
	@echo "Started in background (pid $$(cat $(DEMO_DIR)/demo.pid)); the build takes ~20 s."
	@echo "Follow progress: make demo-logs     Check: make demo-status"
	@echo "UI: http://$(PUBLIC_HOST):$(DEMO_UI_PORT)   API: http://$(PUBLIC_HOST):$(DEMO_API_PORT)"

demo-stop: ## Stop the background demo (API and UI)
	@if [ -f $(DEMO_DIR)/demo.pid ]; then \
	  PID=$$(cat $(DEMO_DIR)/demo.pid); kill -TERM -- -$$PID 2>/dev/null || kill $$PID 2>/dev/null; \
	  rm -f $(DEMO_DIR)/demo.pid; echo "Stopped."; else echo "Not running (no pid file)."; fi

demo-status: ## Show whether the background demo is up
	@if [ -f $(DEMO_DIR)/demo.pid ] && kill -0 $$(cat $(DEMO_DIR)/demo.pid) 2>/dev/null; then echo "Running (pid $$(cat $(DEMO_DIR)/demo.pid))"; else echo "Not running"; fi
	@curl -s --noproxy '*' -o /dev/null -w "API :$(DEMO_API_PORT) /health/ -> %{http_code}\n" http://127.0.0.1:$(DEMO_API_PORT)/health/ || true
	@curl -s --noproxy '*' -o /dev/null -w "UI  :$(DEMO_UI_PORT) -> %{http_code}\n" http://127.0.0.1:$(DEMO_UI_PORT)/ || true

demo-logs: ## Follow the background demo's log
	@tail -n 40 -f $(DEMO_DIR)/demo.log

demo-check: ## Diagnose "UI can't reach API" (uses the address saved by demo-start)
	@test -n "$(PUBLIC_HOST)" || { echo "ERROR: no saved address. Run make demo-start PUBLIC_HOST=<ip> first, or pass PUBLIC_HOST=<ip>"; exit 1; }
	@echo "1. UI build must contain the API address http://$(PUBLIC_HOST):$(DEMO_API_PORT):"
	@if grep -qs "http://$(PUBLIC_HOST):$(DEMO_API_PORT)" $(UI_DIR)/dist/assets/*.js; then echo "     OK"; \
	  else echo "     MISMATCH or no build: re-run make demo-stop && make demo-start PUBLIC_HOST=$(PUBLIC_HOST)"; fi
	@echo "2. API on this server (localhost):"
	@curl -s --noproxy '*' -m 5 -o /dev/null -w "     /health/ -> %{http_code}\n" http://127.0.0.1:$(DEMO_API_PORT)/health/ || echo "     not reachable: API is not running, see make demo-logs"
	@echo "3. API via the public address, from this server (000 = not routed/blocked, 400 = host not allowed):"
	@curl -s --noproxy '*' -m 5 -o /dev/null -w "     /health/ -> %{http_code}\n" http://$(PUBLIC_HOST):$(DEMO_API_PORT)/health/ || echo "     failed: check the firewall for port $(DEMO_API_PORT)"
	@echo "4. CORS header for the UI origin http://$(PUBLIC_HOST):$(DEMO_UI_PORT):"
	@H=$$(curl -s --noproxy '*' -m 5 -D - -o /dev/null -H "Origin: http://$(PUBLIC_HOST):$(DEMO_UI_PORT)" http://127.0.0.1:$(DEMO_API_PORT)/health/ | grep -i "access-control-allow-origin"); \
	  if [ -n "$$H" ]; then echo "     OK: $$H"; else echo "     MISSING: restart with make demo-stop && make demo-start PUBLIC_HOST=$(PUBLIC_HOST)"; fi
	@echo "5. UI on this server:"
	@curl -s --noproxy '*' -m 5 -o /dev/null -w "     / -> %{http_code}\n" http://127.0.0.1:$(DEMO_UI_PORT)/ || echo "     not reachable"
	@echo "Also: open the UI at exactly http://$(PUBLIC_HOST):$(DEMO_UI_PORT), and open ports $(DEMO_API_PORT) and $(DEMO_UI_PORT) in the cloud firewall."
