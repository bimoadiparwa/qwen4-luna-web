#!/usr/bin/env bash
# gate.sh entry: build + smoke-test the static site. Exits non-zero on failure.
set -euo pipefail
cd "$(dirname "$0")/../.."

# 1. JS syntax of all shipped sources.
for f in celestia-luna-web/src/*.js celestia-luna-web/vendor/*.js; do
  node --check "$f"
done

# 2. index.html + style.css present, and no dangling local refs.
test -f celestia-luna-web/index.html
test -f celestia-luna-web/style.css
python3 - <<'PY'
import pathlib, re, sys
root = pathlib.Path("celestia-luna-web")
html = (root / "index.html").read_text()
refs = re.findall(r'(?:src|href)="(\./[^"]+)"', html)
missing = [r for r in refs if not (root / r[2:]).exists()]
if missing:
    print("missing refs:", missing); sys.exit(1)
print(f"ok: {len(refs)} local refs resolve")
PY

# 3. Python dev-tools compile (they are the project's test harness).
python3 -m py_compile celestia-luna-web/*.py celestia-luna-web/dev-tools/*.py

# 4. Real browser gate (AGENTS.md): headless Playwright, zero console errors.
python3 celestia-luna-web/dev-tools/regression.py

echo "verify: OK"
