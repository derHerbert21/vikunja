# syntax=docker/dockerfile:1

# Vikunja mit den K4-Anpassungen dieses Branches (Filterleiste für Kanban, Liste und Tabelle).
#
# Gebaut wird aus dem ausgecheckten Code. Aufruf über k4/build.sh, der Build-Kontext ist der
# Hauptordner des Repos. Ausgelegt auf kleine Server (2 GB RAM, kein Swap): Node und Go
# bekommen Speichergrenzen, Go baut ein Paket nach dem anderen.

# Versionsnummer, zum Beispiel v2.8.0+k4.7faab45. Wird von k4/build.sh gesetzt.
ARG VERSION=dev

# --- Frontend bauen -----------------------------------------------------------------------
FROM node:24.21.0-alpine AS frontend
WORKDIR /build
ENV PNPM_CACHE_FOLDER=.cache/pnpm/ \
	PUPPETEER_SKIP_DOWNLOAD=true \
	CYPRESS_INSTALL_BINARY=0 \
	NODE_OPTIONS=--max-old-space-size=1024
COPY frontend/package.json frontend/pnpm-lock.yaml frontend/pnpm-workspace.yaml ./
RUN npm install -g corepack && corepack enable && pnpm install --frozen-lockfile
COPY frontend/ ./
ARG VERSION
RUN echo "{\"VERSION\": \"${VERSION}\"}" > src/version.json \
	&& pnpm run build

# --- Server bauen (mit eingebettetem Frontend) ---------------------------------------------
FROM golang:1.27-alpine AS api
# Vikunja braucht CGO (SQLite-Treiber, auch wenn PostgreSQL genutzt wird). Gelinkt wird
# statisch gegen musl, damit die Binary wie im offiziellen Image ohne Bibliotheken läuft.
RUN apk add --no-cache build-base
WORKDIR /go/src/code.vikunja.io/api
# Die Go-Werkzeuge räumen ab hier früher auf, statt den Speicher auszureizen.
ENV GOMEMLIMIT=900MiB \
	CGO_ENABLED=1
COPY go.mod go.sum ./
RUN go mod download
COPY . ./
COPY --from=frontend /build/dist ./frontend/dist
ARG VERSION
# Anzahl parallel gebauter Pakete. 1 hält den Speicherbedarf am kleinsten.
ARG GO_BUILD_JOBS=1
RUN go build \
		-p "${GO_BUILD_JOBS}" \
		-trimpath \
		-buildvcs=false \
		-tags "osusergo netgo" \
		-ldflags "-s -w -linkmode external -extldflags '-static' -X 'code.vikunja.io/api/pkg/version.Version=${VERSION}' -X 'main.Tags=osusergo netgo'" \
		-o /out/vikunja . \
	&& mkdir -p /out/tmp && chmod 1777 /out/tmp

# --- Laufzeit-Image (wie das offizielle) ----------------------------------------------------
FROM scratch

LABEL org.opencontainers.image.title='Vikunja (K4)' \
	org.opencontainers.image.description='Vikunja mit Filterleiste für Kanban, Liste und Tabelle' \
	org.opencontainers.image.source='https://github.com/derHerbert21/vikunja/tree/k4' \
	org.opencontainers.image.url='https://vikunja.io' \
	org.opencontainers.image.licenses='AGPL-3.0-or-later'

WORKDIR /app/vikunja
ENTRYPOINT [ "/app/vikunja/vikunja" ]
EXPOSE 3456

COPY --from=api --chown=1000:1000 --chmod=1777 /out/tmp /tmp

USER 1000

ENV VIKUNJA_SERVICE_ROOTPATH=/app/vikunja/
ENV VIKUNJA_DATABASE_PATH=/db/vikunja.db
# Übernommen aus dem offiziellen Image (Schutz vor einem Kernel-Fehler bei MPTCP).
ENV GODEBUG=multipathtcp=0

COPY --from=api /out/vikunja vikunja
COPY --from=api /etc/ssl/certs/ca-certificates.crt /etc/ssl/certs/
