#!/usr/bin/env bash
# Startet das Frontend dieses Branches auf http://127.0.0.1:4173 und leitet /api an das
# Test-Vikunja aus k4/dev/start-test-instance.sh weiter.
# Einmalig vorher: (cd frontend && npx pnpm@12.16.1 install --frozen-lockfile)
set -euo pipefail
cd "$(dirname "$0")/../../frontend"
DEV_PROXY="${DEV_PROXY:-http://127.0.0.1:3456}" npx --yes pnpm@12.16.1 dev --host 127.0.0.1 --port 4173 --strictPort
