"""Live run verification: boot, creation, world, WASD, zoom, NPC talk,
skill VFX, chat, jump, save/Continue. Default gameplay camera throughout."""
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

BASE = "http://127.0.0.1:8002/"
OUT = Path("shots/live-run"); OUT.mkdir(parents=True, exist_ok=True)
errors, warnings, logs = [], [], []

def shot(page, name):
    page.screenshot(path=str(OUT / f"{name}.png")); print("shot", name)

def state(page):
    return page.evaluate("window.__game.debug.state()")

def main():
    with sync_playwright() as pw:
        b = pw.chromium.launch(args=["--use-gl=swiftshader", "--no-sandbox"])
        page = b.new_page(viewport={"width": 1280, "height": 720})
        page.on("console", lambda m: (errors.append(m.text) if m.type == "error" else warnings.append(m.text) if m.type == "warning" else logs.append(m.text)))
        page.on("pageerror", lambda e: errors.append(str(e)))
        try:
            page.goto(BASE, wait_until="networkidle")
            page.wait_for_selector("#title-screen:not(.hidden)")
            shot(page, "01-title")
            # creation: Human Fighter
            page.click("#btn-new-game")
            page.wait_for_selector("#create-screen:not(.hidden)")
            page.click('#class-row .pick-card[data-class="fighter"]')
            page.click('#race-row .pick-card[data-race="human"]')
            page.fill("#inp-name", "LiveRun")
            page.wait_for_timeout(1500)
            shot(page, "02-creation-preview")
            page.click("#btn-start")
            page.wait_for_function("window.__game && window.__game.mode === 'play'")
            page.wait_for_timeout(2500)
            print("entered play:", state(page))
            shot(page, "03-world-spawn")
            # WASD: hold W 1.2s (camera-relative: theta=pi, so W should move -z? report vector)
            before = state(page)["pos"]
            page.keyboard.down("w"); page.wait_for_timeout(1200); page.keyboard.up("w")
            after = state(page)["pos"]
            print("WASD W:", before, "->", after, "delta:", after["x"]-before["x"], after["z"]-before["z"])
            shot(page, "04-walked")
            # zoom: wheel down (dist grows) then up
            d0 = page.evaluate("window.__game.debug.info()")
            page.mouse.move(640, 360); page.mouse.wheel(0, 400); page.wait_for_timeout(600)
            shot(page, "05-zoomed-out")
            page.mouse.wheel(0, -400); page.wait_for_timeout(600)
            shot(page, "06-zoomed-in")
            print("render info:", page.evaluate("window.__game.debug.info()"))
            # talk: teleport near Rhea, press F
            page.evaluate("window.__game.debug.setPos(-12.5, 6.5)"); page.wait_for_timeout(400)
            page.keyboard.press("f"); page.wait_for_timeout(700)
            print("dialog open:", state(page)["dialogOpen"])
            shot(page, "07-dialog-rhea")
            page.keyboard.press("Escape"); page.wait_for_timeout(300)
            # skill: place beside a slime, cast 1 (Slash) with face lock
            page.evaluate("""() => { const g=window.__game; const m=g.monsters.mobs.find(m=>m.alive);
              if(m){ g.debug.setPos(m.group.position.x+2.5, m.group.position.z+2.5); g.debug.face(m.group.position.x, m.group.position.z); } }""")
            page.wait_for_timeout(400)
            page.keyboard.press("1")
            for i in range(4):
                page.wait_for_timeout(130); shot(page, f"08-slash-{i}")
            # chat: Enter, type, Enter
            page.keyboard.press("Enter"); page.wait_for_timeout(300)
            shot(page, "09-chat-open")
            page.keyboard.type("hello luna harbor")
            page.keyboard.press("Enter"); page.wait_for_timeout(500)
            shot(page, "10-chat-echo")
            # jump: Space, capture mid-air
            page.keyboard.press(" "); page.wait_for_timeout(250)
            shot(page, "11-jump-midair")
            page.wait_for_timeout(700)
            shot(page, "12-landed")
            # save/Continue
            pre = state(page); print("pre-reload:", pre)
            page.reload(wait_until="networkidle")
            page.wait_for_selector("#title-screen:not(.hidden)")
            print("Continue enabled:", not page.is_disabled("#btn-continue"))
            page.click("#btn-continue")
            page.wait_for_function("window.__game && window.__game.mode === 'play'")
            page.wait_for_timeout(2500)
            post = state(page); print("post-Continue:", post)
            shot(page, "13-continue-restored")
        finally:
            b.close()
    print("CONSOLE_ERRORS:", len(errors))
    for e in errors: print("  ERR:", e[:300])
    print("WARNINGS:", len(warnings))
    for w in warnings[:10]: print("  WARN:", w[:200])
    print("shots:", sorted(p.name for p in OUT.glob("*.png")))

if __name__ == "__main__":
    sys.exit(main() or 0)
