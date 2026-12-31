#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
BUILD="${TMPDIR:-/tmp}/usaf-worker-build"

rm -rf "$BUILD"
mkdir -p "$BUILD/public"
cd "$ROOT"
cp index.html about.html mission-vision.html history.html experience.html \
   leaders.html news.html photos.html retirement-leave.html "$BUILD/public/"
cp -r assets images "$BUILD/public/"
cp "$ROOT/worker/wrangler.toml" "$ROOT/worker/worker.js" "$BUILD/"

cd "$BUILD"
wrangler deploy