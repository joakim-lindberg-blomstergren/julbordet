#!/usr/bin/env bash
# The one Claude Code hook shim ada needs. .claude/settings.json wires this
# same file to every event -- SessionStart, UserPromptSubmit, PostToolUse
# (Bash) and Stop -- and it does one thing: find the binary and hand the
# event payload to `ada hook`, which reads the event name out of the payload
# and does whatever that event calls for. Everything that used to be a shim
# per event (recall.sh, protocol.sh, toc.sh, tool_recall.sh, compact_nudge.sh,
# memory_check.sh, memory_lib.sh) lives in the binary now, so a new ada
# release changes what the hooks do the moment `ada update` swaps the binary,
# with no commit in this repo.
#
# Silent and exit 0 whenever anything is missing: a broken hook must never
# break a session, and a clone with no ada pays nothing. The one thing it
# says on its own is the block at the bottom, when the `ada` it found is too
# old to know `hook`. Exit 2 is clap's "unknown command" -- the only exit
# code that means version skew rather than an ordinary failure -- and without
# the block, long-term memory would stop working machine-wide with no signal
# at all (measured 2026-08-16: a binary from earlier the same day answered a
# newer subcommand with "unrecognized subcommand", and the hook turned that
# into silence).
set -uo pipefail

# The scaffold generation this shim belongs to. The binary compares it with
# its own and says, once per project, when the two disagree.
export ADA_SCAFFOLD_GEN=5

# Work from the project root, whichever directory the hook process happened to
# start in. Claude Code does not promise that is the project, and everything
# below assumes it: the binary picks its note store from the nearest ancestor
# holding a .git, and the search below prefers a ./target/release build. A hook
# that ran elsewhere would read and write some other project's memory, or run
# some other project's binary, and say nothing about either (found from CPRF,
# 2026-09-08).
#
# This file's own path is the answer, and the only one that cannot be wrong:
# ada.sh always sits at <root>/.claude/hooks/ada.sh, so two levels up from $0
# IS the project root, in every topology, with nothing to consult and nothing
# to rank. Generation 4 asked the environment instead -- CLAUDE_PROJECT_DIR,
# else `git rev-parse --show-toplevel` -- and that is exactly backwards in a
# multi-repo session: a Claude Code cloud container with two repos cloned side
# by side under /workspace sets CLAUDE_PROJECT_DIR to that *parent*, which is
# neither a git repo nor holds a .claude, so `${VAR:-fallback}` took it and
# the git fallback never ran. Measured 2026-09-14 in such a container: the
# whole session silent -- no digest, no recall, no tool-time recall, no Stop
# nudge -- and the note store still empty afterwards. Each spelling is
# correct in exactly one topology, which is why this consults neither.
#
# Staying put is still the right last resort -- a hook must never break a
# session over a directory it could not resolve.
root="$(CDPATH= cd -- "$(dirname -- "$0")/../.." 2>/dev/null && pwd)"
if [ -n "$root" ]; then
  cd "$root" 2>/dev/null || true
fi

# A repo-local release build first, so the ada repo tests its own binary;
# otherwise whatever `ada` is on PATH.
bin=""
for c in ./target/release/ada.exe ./target/release/ada; do
  if [ -x "$c" ]; then
    bin="$c"
    break
  fi
done
if [ -z "$bin" ]; then
  bin="$(command -v ada 2>/dev/null)" || exit 0
  [ -n "$bin" ] || exit 0
fi

# Read the payload once: the binary gets it unread, and on a stale binary the
# event name inside it decides whether the warning may be printed at all.
payload="$(cat)"
printf '%s' "$payload" | "$bin" hook 2>/dev/null
rc=$?
[ "$rc" = "2" ] || exit 0

# PostToolUse stdout must be one JSON document or nothing; a warning there
# would only be discarded as unparseable, or mask the JSON. The next prompt's
# UserPromptSubmit call says it instead.
case "$payload" in *PostToolUse*) exit 0 ;; esac

# Once per distinct binary version, so a machine that cannot be fixed right
# now is not nagged on every single turn.
stamp="$("$bin" --version 2>/dev/null)"
[ -n "$stamp" ] || stamp="unknown (it could not even report a version)"
marker="${TMPDIR:-${TEMP:-/tmp}}/ada-stale-hook-warned"
if [ -r "$marker" ] && [ "$(cat "$marker" 2>/dev/null)" = "$stamp" ]; then
  exit 0
fi
printf '%s' "$stamp" >"$marker" 2>/dev/null || true

cat <<EOF
## ADA long-term memory is not running

The \`ada\` this hook found does not understand \`ada hook\`, so it is older
than the hook installed in this project. Recall and the memory nudges are
doing nothing at all until it is replaced -- silently, which is why this
message exists.

  binary:  $bin
  version: $stamp

Fix it with \`ada update\` if this ada understands that command (releases
from 0.3.0 on; it installs the newest release with your GitHub credential),
else rebuild and copy that build over the one on PATH:

  cargo build --release && cp target/release/ada.exe "$bin"

Stop any warm daemon first if the copy is refused -- see \`ada memory serve --stop\`.
EOF
exit 0
