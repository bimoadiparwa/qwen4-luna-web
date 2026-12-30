# AGENTS.md — verification loop

Copy this file to the root of each project repo. It makes the agent verify its
own work with external evidence instead of claiming success.

## Verification loop (mandatory)

- After every code change, run the project's test suite, build, and linter
  before reporting anything as done. Discover the commands from the repo
  (package.json, pyproject.toml, Makefile, README); if none exist, say so
  explicitly instead of inventing a pass.
- Never claim a feature works without running it or tracing its full code
  path end to end. "Should work" is not a result.
- If tests fail, fix and re-run. Iterate until green or 5 attempts, then
  report exactly what still fails, with the error output. Do not silently
  lower the bar: never delete, skip, or weaken a failing test to get green.
- Before finishing any task, spawn the advisor role to review the diff:
  bugs, placeholders, TODOs, stubbed systems, dead code, and claims in your
  report that the code does not support. Address every finding, or reject it
  explicitly with a reason. The advisor is a different model on purpose —
  do not review your own diff and call it done.
- No placeholder, TODO, draft-then-patch, or "revised implementation" left
  in the final state. One clean implementation per system.
- For web/UI work: load the page in a headless browser, gate on zero
  console errors, and screenshot the result. A blank or broken render is a
  failure even if the code looks right.
- Keep a short DEVLOG.md entry per task: what changed, what was verified and
  how, what is known-broken or unverified. Honesty about the unverified part
  is required, not optional.

## Working rules

- Make reasonable decisions autonomously; do not stop to ask about details
  the repo or this file already answers. Record decisions in DEVLOG.md.
- Smallest change that solves the problem. Do not refactor unrelated code
  inside a task unless the task is the refactor.
- Match the existing code style, naming, and structure of the repo.
- If a requirement conflicts with reality (missing API, impossible spec),
  state the conflict and the resolution you chose — never silently bend it.
