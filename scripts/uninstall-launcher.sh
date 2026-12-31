#!/usr/bin/env bash
# Stops the setlist server and removes the Setlist Controller app, the server's launchd job definitions and the releases
# the install script built. The logs in ~/Library/Logs/setlist-controller and the connections files stay.
set -euo pipefail

source "$(dirname "${BASH_SOURCE[0]}")/launcher-common.sh"

if stop_job; then
  echo "Stopped $LABEL."
else
  echo "$LABEL was not loaded."
fi

rm -rf "$APP" "$RELEASES"
rm -f "$PRODUCTION_PLIST" "$DEV_PLIST"
echo "Removed $APP, $RELEASES, $PRODUCTION_PLIST and $DEV_PLIST."
