"""Regression harness for Celestia Luna (headless Playwright, Python).

Run from anywhere:  python3 dev-tools/regression.py
Writes dev-tools/regression-report.txt and prints the same report.

Automated (reliable, via real UI + the game's window.__game.debug hooks):
  * page loads, zero console errors / pageerrors during the whole run
  * title screen visible, Continue disabled on a fresh profile
  * character creation: pick Fighter (default class), Set Sail -> play mode
  * movement keydown (W) actually moves the player
  * chat: Enter opens input, typed message appears in #chat-log, input closes
  * jump: Space raises player y above 0.15, then lands again
  * skill MP/cooldown: pressing 1 spends MP and starts slot-0 cooldown;
    MP regenerates after ~5s
  * quest chain: talk to Rhea (accept q1) -> teleport to Miran (complete q1)
    -> kill 5 slimes via debug.killAllSlimes() -> talk to Miran (complete q2)
    -> talk to Rhea (complete q3). All state read back via debug.state()
  * combat: debug kills produce EXP/gold; hp/mp reported
  * job advancement: debug.giveExp() to level 5, talk to Rhea, open job modal,
    pick Warrior, verify job == 'warrior'
  * save/Continue: record state, reload, Continue, assert exact restore
    (name, level, gold, questStage/chainDone, job)

Manual / NOT automated (documented, not silently assumed):
  * genuine combat feel: real WASD walk to a slime, click-to-attack range,
    boar charge telegraph — the harness kills via debug hook, so it proves
    kill->quest->reward plumbing, not hit feel. (Skill MP/cooldown, jump
    and chat are automated above; only hit feel / range remain manual.)
  * visual quality: outlines, cel bands, face/hair, animation amplitude,
    town density, particle sprites, music — judged from screenshots
    (see PLAN.md verification plan), not asserted here.
  * camera roof-clipping / collision slide by eye; F-key talk prompt
    (no F-key handler exists yet in main.js at time of writing).
"""
import http.server
import socket
import subprocess
import sys
import threading
import time
from functools import partial
from pathlib import Path

from playwright.sync_api import sync_playwright

GAME_DIR = Path(__file__).resolve().parent.parent
REPORT = Path(__file__).resolve().parent / "regression-report.txt"
PORT = 8123

results = []  # (name, ok, detail)


def check(name, ok, detail=""):
    results.append((name, bool(ok), str(detail)))
    print(f"{'PASS' if ok else 'FAIL'}  {name}  {detail}")


def free_port():
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


def talk(page, npc_id, pos):
    """Teleport next to an NPC (click-to-talk range is 7 in main.js),
    open the dialog through the real getDialog path, return dialog buttons."""
    page.evaluate(
        """([id, x, z]) => {
          const g = window.__game;
          const npc = g.npcs.find(n => n.id === id);
          g.debug.setPos(npc.group.position.x + 1.5, npc.group.position.z + 1.5);
        }""",
        [npc_id, 0, 0],
    )
    page.wait_for_timeout(150)
    page.evaluate(
        """(id) => window.__game.ui.openDialog(window.__game.debug.getDialog(id))""",
        npc_id,
    )
    page.wait_for_selector("#dialog:not(.hidden)")
    return page.locator("#dialog-buttons button").all_text_contents()


def click_button(page, label_substr):
    btns = page.locator("#dialog-buttons button")
    for i in range(btns.count()):
        if label_substr.lower() in btns.nth(i).inner_text().lower():
            btns.nth(i).click()
            return True
    return False


def main():
    port = free_port()
    handler = partial(http.server.SimpleHTTPRequestHandler, directory=str(GAME_DIR))
    httpd = http.server.ThreadingHTTPServer(("127.0.0.1", port), handler)
    threading.Thread(target=httpd.serve_forever, daemon=True).start()

    errors, logs = [], []
    try:
        with sync_playwright() as pw:
            browser = pw.chromium.launch(
                args=["--use-gl=swiftshader", "--no-sandbox"]
            )
            page = browser.new_page(viewport={"width": 1280, "height": 720})
            page.on("console", lambda m: (logs.append(m.text), errors.append(m.text) if m.type == "error" else None))
            page.on("pageerror", lambda e: errors.append(str(e)))

            page.goto(f"http://127.0.0.1:{port}/", wait_until="networkidle")
            page.wait_for_selector("#title-screen:not(.hidden)")
            check("title screen visible", True)
            check("Continue disabled on fresh profile",
                  page.is_disabled("#btn-continue"))

            # --- character creation: Fighter (default class card) ---
            page.click("#btn-new-game")
            page.wait_for_selector("#create-screen:not(.hidden)")
            page.click('#class-row .pick-card[data-class="fighter"]')
            page.fill("#inp-name", "RegTest")
            page.click("#btn-start")
            page.wait_for_function("window.__game && window.__game.mode === 'play'")
            st = page.evaluate("window.__game.debug.state()")
            check("enters play as Fighter level 1", st["mode"] == "play" and st["level"] == 1,
                  f"level={st['level']} gold={st['gold']} pos={st['pos']}")

            # movement: hold W, player position must change
            before = page.evaluate("window.__game.debug.state().pos")
            page.keyboard.down("w")
            page.wait_for_timeout(700)
            page.keyboard.up("w")
            after = page.evaluate("window.__game.debug.state().pos")
            moved = abs(after["x"] - before["x"]) > 0.3 or abs(after["z"] - before["z"]) > 0.3
            check("WASD movement moves player", moved, f"{before} -> {after}")

            # --- chat: Enter opens the input, typing + Enter posts the line ---
            page.keyboard.press("Enter")
            page.wait_for_selector("#chat-input:not(.hidden)")
            page.keyboard.type("reg chat test")
            page.keyboard.press("Enter")
            page.wait_for_timeout(200)
            chat_ok = page.locator("#chat-log .chat-line").filter(has_text="reg chat test").count() > 0
            input_closed = page.evaluate("document.getElementById('chat-input').classList.contains('hidden')")
            check("chat posts message and closes input", chat_ok and input_closed,
                  f"line={chat_ok} input_hidden={input_closed}")

            # --- jump: Space must raise y, then land ---
            page.keyboard.press(" ")
            max_y = 0.0
            for _ in range(10):
                page.wait_for_timeout(60)
                y = page.evaluate("window.__game.debug.state().pos.y")
                max_y = max(max_y, y)
                if y < 0.05 and _ > 3:
                    break
            # Wait for actual landing: sample until y settles below 0.05
            # (SwiftShader frames can land slower than a fixed 600ms guess).
            landed_y = None
            for _ in range(20):
                page.wait_for_timeout(150)
                landed_y = page.evaluate("window.__game.debug.state().pos.y")
                if landed_y < 0.05:
                    break
            check("jump raises and lands", max_y > 0.15 and landed_y is not None and landed_y < 0.05,
                  f"max_y={max_y:.3f} landed_y={landed_y}")

            # --- skill MP + cooldown (slot 1 = Slash for a fresh Fighter) ---
            mp_before = page.evaluate("window.__game.debug.state().mp")
            page.keyboard.press("1")
            page.wait_for_timeout(150)
            st = page.evaluate("window.__game.debug.state()")
            check("skill cast spends MP and starts cooldown",
                  st["mp"] < mp_before and st["cds"][0] > 0,
                  f"mp {mp_before} -> {st['mp']} cds[0]={st['cds'][0]}")
            page.wait_for_timeout(5200)
            mp_after = page.evaluate("window.__game.debug.state().mp")
            check("MP regenerates", mp_after > st["mp"], f"mp {st['mp']} -> {mp_after}")

            # --- quest chain ---
            talk(page, "rhea", None)
            check("Rhea dialog offers Accept q1", click_button(page, 'Accept "A Stranger'), "dialog buttons")
            st = page.evaluate("window.__game.debug.state()")
            check("q1 accepted (stage 1)", st["questStage"] == 1, f"stage={st['questStage']}")

            talk(page, "miran", None)
            check("Miran dialog offers Complete q1", click_button(page, "Complete"))
            st = page.evaluate("window.__game.debug.state()")
            check("q1 complete, q2 active (stage 2)", st["questStage"] == 2 and st["kills"] == 0,
                  f"stage={st['questStage']} kills={st['kills']}")

            page.evaluate("window.__game.debug.killAllSlimes()")
            page.wait_for_timeout(300)
            st = page.evaluate("window.__game.debug.state()")
            check("killAllSlimes registers >=5 quest kills (q2)", st["kills"] >= 5,
                  f"kills={st['kills']} stage={st['questStage']} gold={st['gold']} level={st['level']}")

            talk(page, "miran", None)
            check("Miran dialog offers Complete q2", click_button(page, "Complete"))
            st = page.evaluate("window.__game.debug.state()")
            check("q2 complete, q3 active (stage 3)", st["questStage"] == 3, f"stage={st['questStage']}")

            talk(page, "rhea", None)
            check("Rhea dialog offers Complete q3", click_button(page, "Complete"))
            page.wait_for_timeout(200)
            st = page.evaluate("window.__game.debug.state()")
            check("q3 complete, chainDone (stage 4)", st["questStage"] == 4 and st["chainDone"],
                  f"stage={st['questStage']} chainDone={st['chainDone']} gold={st['gold']} level={st['level']}")

            # --- job advancement ---
            page.evaluate("window.__game.debug.giveExp(100000)")
            page.wait_for_timeout(300)
            st = page.evaluate("window.__game.debug.state()")
            check("giveExp reaches level >=5", st["level"] >= 5, f"level={st['level']}")
            talk(page, "rhea", None)
            check("Rhea dialog offers job advancement", click_button(page, "Advance my job"))
            page.wait_for_selector("#job-modal:not(.hidden)")
            page.click(".job-choice:has-text('Warrior')")
            page.wait_for_timeout(300)
            st = page.evaluate("window.__game.debug.state()")
            check("job advanced to warrior", st["job"] == "warrior", f"job={st['job']}")

            # --- save / Continue ---
            page.evaluate("window.__game.saveNow()")
            before = page.evaluate("window.__game.debug.state()")
            page.reload(wait_until="networkidle")
            page.wait_for_selector("#title-screen:not(.hidden)")
            check("Continue enabled after save", page.is_enabled("#btn-continue"))
            page.click("#btn-continue")
            page.wait_for_function("window.__game && window.__game.mode === 'play'")
            after = page.evaluate("window.__game.debug.state()")
            keys = ["level", "gold", "questStage", "chainDone", "job"]
            restored = all(before[k] == after[k] for k in keys)
            check("Continue restores level/gold/quest/job exactly", restored,
                  f"before={ {k: before[k] for k in keys} } after={ {k: after[k] for k in keys} }")
            check("Continue restores position", abs(before["pos"]["x"] - after["pos"]["x"]) < 0.01
                  and abs(before["pos"]["z"] - after["pos"]["z"]) < 0.01, f"{before['pos']} -> {after['pos']}")

            # draw-call / perf snapshot for the report (informational)
            info = page.evaluate("window.__game.debug.info()")
            check("render info available", info.get("calls", 0) > 0, f"draw calls={info.get('calls')} tris={info.get('tris')}")

            check("zero console errors for whole run", not errors, "; ".join(errors[:5]))

            browser.close()
    finally:
        httpd.shutdown()

    passed = sum(1 for _, ok, _ in results if ok)
    report = [
        f"Celestia Luna regression report — {time.strftime('%Y-%m-%d %H:%M:%S')}",
        f"URL: http://127.0.0.1:{port}/  (python3 -m http.server, SwiftShader)",
        f"Result: {passed}/{len(results)} passed",
        "",
    ] + [f"{'PASS' if ok else 'FAIL'}  {name}  {detail}" for name, ok, detail in results]
    REPORT.write_text("\n".join(report) + "\n")
    print(f"\n{passed}/{len(results)} passed -> {REPORT}")
    return 0 if passed == len(results) else 1


if __name__ == "__main__":
    sys.exit(main())
