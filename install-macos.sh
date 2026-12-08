#!/bin/sh
# Installs or updates EDC Evolution in the Applications folder from the latest
# GitHub release, from Terminal:
#
#   curl -fsSL https://raw.githubusercontent.com/BugTraqPT-ori/EDC-Evolution/master/install-macos.sh | sh
#
# Files downloaded by curl carry no quarantine flag, so the app opens
# directly, without the "Open Anyway" step a browser download needs.
set -eu

REPO="BugTraqPT-ori/EDC-Evolution"
API="https://api.github.com/repos/$REPO/releases/latest"

URL=$(curl -fsSL "$API" \
  | grep -o '"browser_download_url": *"[^"]*macos-universal\.app\.tar\.gz"' \
  | head -1 | sed 's/.*"\(https[^"]*\)"/\1/')
if [ -z "$URL" ]; then
  echo "The latest EDC Evolution release has no macOS build yet: https://github.com/$REPO/releases/latest"
  exit 1
fi

TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT
echo "Downloading $URL"
curl -fL --progress-bar "$URL" -o "$TMP/EDC Evolution.app.tar.gz"
tar -xzf "$TMP/EDC Evolution.app.tar.gz" -C "$TMP"

DEST="/Applications"
if [ ! -w "$DEST" ]; then
  DEST="$HOME/Applications"
  mkdir -p "$DEST"
fi

if pgrep -x "EDC Evolution" >/dev/null 2>&1; then
  echo "Closing the running EDC Evolution..."
  pkill -x "EDC Evolution" || true
  sleep 1
fi
rm -rf "$DEST/EDC Evolution.app"
mv "$TMP/EDC Evolution.app" "$DEST/EDC Evolution.app"
echo "EDC Evolution installed in $DEST"
open "$DEST/EDC Evolution.app"
