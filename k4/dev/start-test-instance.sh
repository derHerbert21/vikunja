#!/usr/bin/env bash
# Startet ein Wegwerf-Vikunja (offizielles Image, SQLite in /tmp des Containers) auf
# 127.0.0.1:3456 und füllt es mit Testdaten. Nur für lokale Tests, nie produktiv nutzen.
set -euo pipefail
cd "$(dirname "$0")"

VIKUNJA_VERSION="${VIKUNJA_VERSION:-v2.8.0}"

if [[ ! -f test-credentials.env ]]; then
	printf 'TEST_USER=filtertest\nTEST_PASSWORD=%s\nTEST_USER2=anna\nTEST_PASSWORD2=%s\n' \
		"$(openssl rand -hex 12)" "$(openssl rand -hex 12)" > test-credentials.env
fi

docker rm -f vikunja-filter-test >/dev/null 2>&1 || true
docker run -d --name vikunja-filter-test -p 127.0.0.1:3456:3456 \
	-e VIKUNJA_SERVICE_PUBLICURL=http://localhost:4173/ \
	-e VIKUNJA_SERVICE_ENABLEREGISTRATION=true \
	-e VIKUNJA_SERVICE_TIMEZONE=Europe/Berlin \
	-e VIKUNJA_DEFAULTSETTINGS_LANGUAGE=de-DE \
	-e VIKUNJA_DEFAULTSETTINGS_TIMEZONE=Europe/Berlin \
	-e VIKUNJA_DATABASE_TYPE=sqlite -e VIKUNJA_DATABASE_PATH=/tmp/vikunja.db \
	-e VIKUNJA_FILES_BASEPATH=/tmp/files \
	"vikunja/vikunja:${VIKUNJA_VERSION#v}" >/dev/null

for _ in $(seq 1 30); do
	curl -sf http://127.0.0.1:3456/api/v1/info >/dev/null && break
	sleep 1
done

python3 -I seed_test_instance.py
echo "Test-Vikunja läuft. Zugangsdaten stehen in dev/test-credentials.env."
