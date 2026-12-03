# Vikunja mit Filterleiste (Branch `k4`)

Dieser Branch ist das offizielle Vikunja **v2.8.0** plus eigene Anpassungen. Der einzige Unterschied zum Original: Filtern in Kanban, Liste und Tabelle geht per Klick statt über eine Abfragesprache.

## Was sich ändert

- **Oben rechts** neben den Ansichten: ein Suchfeld, das beim Tippen sucht, und „Erweitert“. Das ist der bisherige Abfrage-Editor für Sonderfälle.
- **Darunter** die Filterleiste: Personen, Labels, Fällig, Priorität, Erledigte ausblenden und Zurücksetzen.
- **Eine Regel:** Innerhalb eines Filters reicht ein Treffer (Bug *oder* Kunde A). Zwischen den Filtern muss alles zutreffen (Labels *und* Personen).
- **Sofort wirksam:** Es gibt keinen Knopf „Ergebnisse anzeigen“ mehr.
- **Teilbar:** Der Filter steht in der URL, wie bisher.
- **Nichts geht verloren:** Bedingungen aus dem Editor, für die es keinen Knopf gibt, erscheinen als Chip „Eigene Bedingung“ und bleiben erhalten.
- **Unverändert:** Server, Datenbank, API und Lizenzprüfung. Die Leiste erzeugt dieselben Abfragen, die Vikunja schon versteht.

## Aufbau

| Pfad | Zweck |
| --- | --- |
| `frontend/…` | Die Änderungen selbst, als normale Commits auf v2.8.0 |
| `k4/Dockerfile` | Baut das Image aus dem ausgecheckten Code |
| `k4/build.sh` | Startet den Build |
| `k4/UPSTREAM_VERSION` | Die Vikunja-Version, auf der der Branch aufsetzt |
| `k4/dev/` | Skripte zum lokalen Testen |

Alles Eigene außerhalb von `frontend/` liegt in `k4/`. So kollidiert es nie mit Änderungen von Vikunja.

## Auf dem Server bauen und umstellen

1. Branch auf den Server holen:

   ```bash
   git clone --depth 1 --branch k4 https://github.com/derHerbert21/vikunja.git /root/vikunja-k4
   ```

2. Image bauen:

   ```bash
   /root/vikunja-k4/k4/build.sh
   ```

   Getestet mit denselben Grenzen wie auf dem Server (1,7 GB RAM ohne Swap, 2 Kerne): Der Build läuft durch, schöpft den Speicher aber komplett aus. Sicherer ist es, dem Container für die Dauer des Builds mehr RAM zu geben. Das geht auf dem Proxmox-Host, wirkt sofort und braucht keinen Neustart. Die Container-ID ist vermutlich 126, so heißt jedenfalls sein Dateisystem:

   ```bash
   pct set 126 --memory 3072
   ```

   Danach wieder zurück:

   ```bash
   pct set 126 --memory 2048
   ```

   Rechne mit grob 10 bis 20 Minuten. Beim ersten Mal lädt Docker zusätzlich Basis-Images und Pakete; der Build-Cache belegt danach rund 5 GB. `docker builder prune -f` gibt ihn wieder frei, der nächste Build dauert dann aber wieder länger.

3. Prüfen, ob das Image die richtige Version meldet (erwartet: `v2.8.0+k4.` und die Commit-Kennung):

   ```bash
   docker run --rm vikunja-k4:latest version
   ```

4. Vorher die Datenbank sichern. Die Version bleibt gleich, es laufen also keine Migrationen, aber sicher ist sicher:

   ```bash
   cd /root && docker compose exec db pg_dump -U vikunja vikunja > /root/vikunja-backup-$(date +%F).sql
   ```

5. In `/root/.env` das Image eintragen:

   ```
   VIKUNJA_IMAGE=vikunja-k4:latest
   ```

6. In der Compose-Datei beim Dienst `vikunja` Watchtower abschalten. Das Image gibt es nur lokal, Watchtower würde sonst bei jedem Lauf vergeblich versuchen, es aus dem Internet zu laden:

   ```yaml
   labels:
     - "com.centurylinklabs.watchtower.enable=false"
   ```

7. Umstellen:

   ```bash
   cd /root && docker compose up -d vikunja
   ```

**Zurück zum Original:** `VIKUNJA_IMAGE=vikunja/vikunja:2.8.0` in `/root/.env` setzen und wieder `docker compose up -d vikunja`. Jeder Build bleibt außerdem unter seinem eigenen Tag erhalten (`docker image ls vikunja-k4`), du kannst also auch auf einen älteren Stand zurück.

## Neuen Stand des Branches einspielen

Wenn es neue Commits auf `k4` gibt, auf dem Server:

```bash
cd /root/vikunja-k4 && git fetch --depth 1 origin k4 && git reset --hard FETCH_HEAD && k4/build.sh
```

```bash
cd /root && docker compose up -d vikunja
```

## Neue Vikunja-Version übernehmen

Watchtower aktualisiert Vikunja nicht mehr automatisch. Eine neue Version (vor allem Sicherheitsupdates) holst du so in den Branch, zum Beispiel v2.9.0. Einmalig das offizielle Repo als `upstream` eintragen:

```bash
git remote add upstream https://github.com/go-vikunja/vikunja.git
```

Dann:

```bash
git fetch --no-tags upstream "refs/tags/v2.9.0:refs/tags/v2.9.0"
```

```bash
git switch k4 && git merge v2.9.0
```

Danach `k4/UPSTREAM_VERSION` auf `v2.9.0` setzen, committen und mit `git push origin k4` hochladen. Meldet Git beim Merge Konflikte, hat Vikunja dieselben Stellen geändert wie die Filterleiste; die müssen dann von Hand zusammengeführt werden. Anschließend auf dem Server wie oben den neuen Stand einspielen.

## Lokal weiterentwickeln

Voraussetzungen: Docker, Node 24 oder neuer, Python 3.

Frontend-Pakete einmalig installieren:

```bash
cd frontend && npx pnpm@12.16.1 install --frozen-lockfile
```

Ein Wegwerf-Vikunja mit Testdaten auf `127.0.0.1:3456` starten. Die Zugangsdaten landen in `k4/dev/test-credentials.env`, die Datei wird nicht committet:

```bash
k4/dev/start-test-instance.sh
```

Das Frontend dieses Branches auf <http://127.0.0.1:4173> starten. Änderungen am Code erscheinen sofort im Browser:

```bash
k4/dev/run-frontend.sh
```

Tests:

```bash
cd frontend && npx pnpm@12.16.1 exec vitest run --dir ./src
```

Hochladen geht über HTTPS mit der GitHub CLI. Einmalig einrichten:

```bash
gh auth setup-git
```

## Hinweise

- **Lizenz:** Vikunja steht unter der AGPL. Wer die geänderte Version nutzt, hat Anspruch auf den geänderten Quellcode. Dieser öffentliche Fork erfüllt das.
- **Lizenzschlüssel:** `VIKUNJA_LICENSE_KEY` gehört wie die anderen Secrets nach `/root/.env`, nicht in die Compose-Datei und nie in dieses Repo.
