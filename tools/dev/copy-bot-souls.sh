#!/usr/bin/env bash
# After the 9 factory bots exist (created in the Orca GUI — folder presence
# alone is not registration), copy their SOUL.md (+ avatar where present) and
# the Claude settings template into each bot home. Safe to rerun; skips bots
# that are not yet registered in `orca bot list`.
#
# Usage: bash tools/dev/copy-bot-souls.sh
set -uo pipefail
SRC="${FACTORY_SOURCE:-$HOME/orca-bot-factory}"
DEST="$HOME/.orca/bots"

# bot name as shown by `orca bot list` -> bot home folder under $DEST
declare -A MAP=(
  [Monica]=monica [Richard]=richard [Gavin]=gavin [Erlich]=erlich
  [Dinesh]=dinesh [Gilfoyle]=gilfoyle ["Big Head"]=big-head
  [Laurie]=laurie [Jared]=jared
)
# bot name -> source folder under $SRC/bots (Monica's source is monicai)
declare -A SRC_MAP=(
  [Monica]=monicai [Richard]=richard [Gavin]=gavin [Erlich]=erlich
  [Dinesh]=dinesh [Gilfoyle]=gilfoyle ["Big Head"]=big-head
  [Laurie]=laurie [Jared]=jared
)

listed="$(orca bot list 2>/dev/null)"
missing=0
for name in "${!MAP[@]}"; do
  src="$SRC/bots/${SRC_MAP[$name]}"
  [ -f "$src/SOUL.md" ] || { echo "missing source: $src/SOUL.md"; missing=1; continue; }
  if ! grep -q "bot:$name" <<<"$listed"; then
    echo "skip $name: not registered (create in Orca GUI first)"; continue
  fi
  # Bot home dir is the lowercase bot name; source folder for Monica is monicai.
  dir="${MAP[$name]}"
  mkdir -p "$DEST/$dir"
  cp "$src/SOUL.md" "$DEST/$dir/SOUL.md"
  for a in avatar.png avatar.svg; do
    [ -f "$src/$a" ] && cp "$src/$a" "$DEST/$dir/$a"
  done
  if [ -x "$(command -v claude)" ] || [ -n "${CLAUDE_HOME:-}" ]; then
    mkdir -p "$DEST/$dir/.claude"
    cp "$SRC/bots/claude-settings.json" "$DEST/$dir/.claude/settings.json"
    echo "copied $name -> $DEST/$dir (incl. .claude/settings.json; edit claudeMdExcludes path)"
  else
    echo "copied $name -> $DEST/$dir"
  fi
done
exit "$missing"
