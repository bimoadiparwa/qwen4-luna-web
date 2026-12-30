"""Phase 2 fix: harbor water+boat in frame at default zoom; plaza re-capture."""
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

BASE = "http://127.0.0.1:8765/"
OUT = Path(__file__).resolve().parent.parent / "shots" / "phase2"
OUT.mkdir(parents=True, exist_ok=True)
errors = []

def shot(page, name):
    page.screenshot(path=str(OUT / name)); print("shot", name)

def create(page):
    page.goto(BASE, wait_until="networkidle")
    page.evaluate("localStorage.clear()"); page.reload(wait_until="networkidle")
    page.wait_for_selector("#title-screen:not(.hidden)")
    page.click("#btn-new-game")
    page.wait_for_selector("#create-screen:not(.hidden)")
    page.click('#class-row .pick-card[data-class="fighter"]')
    page.click('#race-row .pick-card[data-race="human"]')
    page.fill("#inp-name", "Phase2")
    page.click("#btn-start")
    page.wait_for_function("window.__game && window.__game.mode === 'play'")
    page.wait_for_timeout(2000)

def main():
    with sync_playwright() as pw:
        b = pw.chromium.launch(args=["--use-gl=swiftshader", "--no-sandbox"])
        page = b.new_page(viewport={"width":1280,"height":720})
        page.on("console", lambda m: errors.append(m.text) if m.type=="error" else None)
        page.on("pageerror", lambda e: errors.append(str(e)))
        try:
            create(page)
            page.evaluate("window.__game.debug.setQuality('low')")
            page.wait_for_timeout(300)
            # Harbor: player at dock tip (36,0). Camera south-west of player (theta=-2.6)
            # looks north-east: sea (x>26) fills the right, boat at (36.5,5) in-frame.
            page.evaluate("window.__game.debug.setPos(36, 0); window.__game.debug.setCam(-2.6, 0.66, 24)")
            page.wait_for_timeout(500); shot(page, "05-harbor.png")
            page.wait_for_timeout(900); shot(page, "05-harbor-water.png")  # water animated + boat bobbing
            print("harbor pos:", page.evaluate("window.__game.debug.state().pos"))
            # Plaza re-capture last (after any world.js fade fix lands on disk).
            page.evaluate("window.__game.time = 0")
            page.evaluate("window.__game.debug.setPos(0, 14); window.__game.debug.setCam(3.14159, 0.66, 24)")
            page.wait_for_timeout(400); shot(page, "01-plaza-center.png")
            page.evaluate("window.__game.time = 150")
            page.evaluate("window.__game.debug.setPos(0, 14); window.__game.debug.setCam(3.14159, 0.66, 24)")
            page.wait_for_timeout(400); shot(page, "09-plaza-dusk.png")
            print("FPS swiftshader:", page.evaluate("""() => new Promise(res => { let n=0; const t0=performance.now();
              function f(){ n++; if (performance.now()-t0 < 2000) requestAnimationFrame(f); else res(Math.round(n/2)); } requestAnimationFrame(f); })"""))
        finally:
            b.close()
    print("CONSOLE_ERRORS:", len(errors))
    for e in errors: print("  ERR:", e[:300])

if __name__ == "__main__":
    sys.exit(main() or 0)
