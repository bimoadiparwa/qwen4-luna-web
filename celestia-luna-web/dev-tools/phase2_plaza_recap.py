"""Plaza re-capture only: day + dusk at (0,14), theta=pi, dist 24."""
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

BASE = "http://127.0.0.1:8765/"
OUT = Path(__file__).resolve().parent.parent / "shots" / "phase2"
errors = []

def main():
    with sync_playwright() as pw:
        b = pw.chromium.launch(args=["--use-gl=swiftshader", "--no-sandbox"])
        page = b.new_page(viewport={"width":1280,"height":720})
        page.on("console", lambda m: errors.append(m.text) if m.type=="error" else None)
        page.on("pageerror", lambda e: errors.append(str(e)))
        try:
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
            page.evaluate("window.__game.debug.setQuality('low')")
            page.wait_for_timeout(300)
            page.evaluate("window.__game.time = 0")
            page.evaluate("window.__game.debug.setPos(0, 14); window.__game.debug.setCam(3.14159, 0.66, 24)")
            page.wait_for_timeout(400)
            page.screenshot(path=str(OUT / "01-plaza-center.png")); print("shot 01-plaza-center")
            page.evaluate("window.__game.time = 150")
            page.evaluate("window.__game.debug.setPos(0, 14); window.__game.debug.setCam(3.14159, 0.66, 24)")
            page.wait_for_timeout(400)
            page.screenshot(path=str(OUT / "09-plaza-dusk.png")); print("shot 09-plaza-dusk")
        finally:
            b.close()
    print("CONSOLE_ERRORS:", len(errors))
    for e in errors: print("  ERR:", e[:300])
    return 1 if errors else 0

if __name__ == "__main__":
    sys.exit(main())
