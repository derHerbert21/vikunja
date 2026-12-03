#!/usr/bin/env bash
# Baut das Vikunja-Image aus dem ausgecheckten Stand dieses Branches.
#
# Aufruf:   k4/build.sh
# Ergebnis: vikunja-k4:<version>-k4-<commit> und vikunja-k4:latest
set -euo pipefail
cd "$(dirname "$0")/.."

UPSTREAM_VERSION="$(tr -d '[:space:]' < k4/UPSTREAM_VERSION)"
COMMIT="$(git rev-parse --short=7 HEAD)"
# Nicht committete Änderungen landen mit im Image und sollen in der Version auffallen.
DIRTY=""
if [[ -n "$(git status --porcelain --untracked-files=no)" ]]; then
	DIRTY="-dirty"
fi
VERSION="${UPSTREAM_VERSION}+k4.${COMMIT}${DIRTY}"
IMAGE="${IMAGE:-vikunja-k4}"
TAG="${UPSTREAM_VERSION#v}-k4-${COMMIT}${DIRTY}"

echo "Baue ${IMAGE}:${TAG} (Version ${VERSION}) …"
start=$(date +%s)

docker build \
	--pull \
	--file k4/Dockerfile \
	--build-arg VERSION="${VERSION}" \
	--tag "${IMAGE}:${TAG}" \
	--tag "${IMAGE}:latest" \
	.

echo "Fertig nach $(( ($(date +%s) - start) / 60 )) Minuten: ${IMAGE}:${TAG} (auch als ${IMAGE}:latest)"
echo "Version im Image prüfen: docker run --rm ${IMAGE}:${TAG} version"
