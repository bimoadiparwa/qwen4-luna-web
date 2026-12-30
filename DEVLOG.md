
## 2026-12-30 — Orca Bot Factory setup (partial)

- Repo: `bimoadiparwa/qwen4-luna-web` (SHA-1; old SHA-256 repo deleted/recreated
  by owner). gh active account switched to `bimoadiparwa`.
- Factory installed: `~/orca-bot-factory/install.sh --line dev .` (engine d80b22c).
  Adapted: `factory/config.sh` (title, Asia/Jakarta, Indonesian, app=celestia-luna-web,
  shared target off, VM image off, release-since today), `factory/stations.tsv`
  (removed `codex:` from all chains — no Codex; dropped release/liaison stations).
  Added `tools/dev/verify.sh`, `docs/product/GOALS.md`, `.github/ISSUE_TEMPLATE/factory.md`.
  `bash tools/dev/verify.sh` → OK.
- Known-broken / unverified (host is Linux, git 2.25.1, no `lockf`, no Codex):
  factory test suite fails on `git init -b` (git 2.25) and `lockf` usage — suite
  targets macOS. Not patched: factory is upstream-managed via update.sh.
- `factory/bin/setup-github.sh` NOT run: active `gh` account lacks `project` scope
  (`gh auth refresh -s project` needed) and branch protection needs a Mac/Orca flow.
- Bots NOT created: Orca desktop GUI needed (Monica/Dinesh/…); `orca bot list` has none.
- Bot Metrics plugin NOT installed: `orca plugin install` returns
  "Plugin installs are not available on this runtime" (headless). Cloned and
  `orca plugin validate` OK; fingerprint `263b4ce639125adcfef2da9f43f5caaa2e8d90fed7927292da27f4a1f23909c8`.
  Install on Orca desktop: `orca plugin install ngoclinh93qt/orca-bot-metrics --approve <fingerprint>`.
- Next: on macOS: refresh gh scope, setup-github.sh, create 9 bots, setup-bots.sh.

## 2026-12-30 — Fix-up after review

- `tools/dev/verify.sh` now runs the real browser gate:
  `celestia-luna-web/dev-tools/regression.py` (headless Playwright, zero
  console errors). Verified: 25/25 passed, exit 0 (~60s).
- `FACTORY_APP="chromium"` (was a folder name; QA loads index.html in
  headless Chromium — no desktop app).
- Bot Metrics plugin: still BLOCKED, not installed. `orca --version` is
  1.4.312 (meets >=1.4.248), but `orca plugin install` returns
  "Plugin installs are not available on this runtime" on this headless
  runtime. Run in the desktop app:
  `orca plugin install ngoclinh93qt/orca-bot-metrics` then
  `orca plugin install ... --approve 263b4ce639125adcfef2da9f43f5caaa2e8d90fed7927292da27f4a1f23909c8`.
- Factory tests on this host: 3 pass / 42 fail — root cause is platform:
  git 2.25.1 lacks `git init -b` (used by every test fixture) and there is
  no `lockf` (BSD). Suite targets macOS; not a per-test regression.
  Re-run on macOS before relying on it.
- Factory merged to `main` so `origin/main` (read by gate.sh/nhip.sh/
  ledger.sh) carries it.

## 2026-12-30 — setup-github.sh succeeded (Linux workarounds, no factory patches)

Root cause of the earlier failure was the host, not the factory scripts:
git 2.25.1 rejects `git rev-parse --path-format=absolute` (added in 2.31),
and `lockf` is BSD-only. Fixed at the environment layer, factory untouched
(update.sh would wipe bin/ patches anyway):
- `conda install git=2.47` (conda-forge) → git 2.47.1 on PATH.
- `~/.local/bin/lockf`: BSD lockf(1) shim over `flock` (-k/-t/-n/-x/-s).
  Note: scripts hard-coding `/usr/bin/lockf` (tick.sh, bot-workspace.sh,
  disk-sweep.sh) still fail — symlink /usr/bin/lockf on the Mac or run
  Nhịp on macOS, where lockf is native.
- `gh auth refresh -s project` (user ran it; active account bimoadiparwa
  now has the project scope).
- `factory/bin/setup-github.sh` → rc 0: 39 factory labels, Project #3
  with Stage field, digest issue #1, branch protection on main
  (required check: factory/checks, no force-push/deletion, admins exempt).
  Digest title renamed from the Puff default to "qwen4-luna-web · Factory digest".
- Still pending: create 9 bots in Orca desktop, install Bot Metrics plugin
  (desktop app), then `factory/bin/setup-bots.sh`.
