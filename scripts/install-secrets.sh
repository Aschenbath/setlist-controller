#!/usr/bin/env bash
# The install script's secrets step: the leader secret, the producer secret and the Planning Center token file, from
# setlist-controller/local.env in the maintainer's secrets repo, which SOPS_ENV_DIR names or which is cloned at
# ~/.config/sops/envs. With no such file, as in a contributor's clone, it prints one line and changes nothing, and the
# server goes on making its own secrets. With it, sops exec-env decrypts the file into the environment of one fixed
# command, src/install/write-secrets.ts, which checks all four values before it writes any file, and prints each file as
# changed or unchanged, never a value. No value comes from the shell the script runs in. install-launcher.sh runs it
# after the release is built and before it stops the server, so a failed step leaves the server running and
# releases/current as they were.
set -euo pipefail

source "$(dirname "${BASH_SOURCE[0]}")/launcher-common.sh"

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
FILE="${SOPS_ENV_DIR:-$HOME/.config/sops/envs}/setlist-controller/local.env"

if [[ ! -e "$FILE" ]]; then
  echo "There is no SOPS file at $FILE, so the install writes no secrets, and the server keeps the ones it made itself."
  exit 0
fi
if ! command -v sops >/dev/null; then
  echo "$FILE exists, but sops is not on PATH, so no secret was written. Nothing else was installed, and the server still runs as it did. Install sops, and run this again." >&2
  exit 1
fi

# sops exec-env adds the file's names to the environment it was given, so a name exported in the installing shell would
# stand in for one the file lacks, and the install would write the shell's value. Without them, each value comes from the
# file or the writer refuses. The four are SECRET_NAMES in src/install/secrets.ts.
unset LEADER_SECRET PRODUCER_SECRET PCO_CLIENT_ID PCO_SECRET

# The inner command is one fixed string: this node and the writer, each by its absolute path, quoted for the shell sops
# runs it in. The values reach it only through the environment.
exec sops exec-env "$FILE" "$(printf '%q %q' "$(command -v node)" "$REPO_ROOT/src/install/write-secrets.ts")"
