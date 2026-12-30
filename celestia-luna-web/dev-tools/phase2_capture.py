"""Phase 2 gate evidence capture: gameplay camera, default zoom, SwiftShader."""
import subprocess, sys, time
from pathlib import Path
from playwright.sync_api import sync_playwright

BASE = "http://127.0.0.1:8765/"
OUT = Path(__file__).resolve().parent.parent / "shots" / "phase2"
OUT.mkdir(parents=True, exist_ok=True)
errors = []

def shot(page, name):
    page.screenshot(path=str(OUT / f"{name}.png")); print("shot", name)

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

def place(page, x, z, theta=3.14159, phi=0.66, dist=24):
    page.evaluate(f"window.__game.debug.setPos({x},{z}); window.__game.debug.setCam({theta},{phi},{dist})")
    page.wait_for_timeout(400)

def pos(page): return page.evaluate("window.__game.debug.state().pos")

def main():
    with sync_playwright() as pw:
        b = pw.chromium.launch(args=["--use-gl=swiftshader", "--no-sandbox"])
        page = b.new_page(viewport={"width":1280,"height":720})
        page.on("console", lambda m: errors.append(m.text) if m.type=="error" else None)
        page.on("pageerror", lambda e: errors.append(str(e)))
        try:
            create(page)
            page.evaluate("window.__game.debug.setQuality('low')")  # composer off: renderer.info = scene draws
            page.wait_for_timeout(400)
            # 1 plaza centre (hero lantern at 5,9.5; player south, camera default)
            place(page, 0, 14); shot(page, "01-plaza-center")
            # 2 two yaws: east-ish and west-ish
            place(page, 0, 14, theta=0.6); shot(page, "02-plaza-yaw-a")
            place(page, 0, 14, theta=2.5); shot(page, "02-plaza-yaw-b")
            page.wait_for_timeout(600); print("INFO plaza:", page.evaluate("window.__game.debug.info()"))
            # 3 town street: between houses at r~15.5
            place(page, 9, 9, theta=2.4); shot(page, "03-street")
            # 4 north gate + field combat (slimes/boars, no boss spawned)
            place(page, 0, -20, theta=0.0); shot(page, "04-north-gate")
            page.evaluate("window.__game.debug.setPos(0,-34); window.__game.debug.setCam(0,0.66,24)")
            page.wait_for_timeout(600); shot(page, "04-field-combat")
            print("INFO combat:", page.evaluate("window.__game.debug.info()"))
            print("MOBS:", page.evaluate("[...window.__game.monsters.mobs].map(m=>({t:m.type,alive:m.alive,boss:!!m.def.boss,x:+m.group.position.x.toFixed(1),z:+m.group.position.z.toFixed(1)}) )"))
            # 5 harbor: camera west of dock looking east over water
            place(page, 24, 1.5, theta=-1.5708); shot(page, "05-harbor")
            page.wait_for_timeout(600); shot(page, "05-harbor-water2")
            # 6 click-to-move: click ground below centre, track arrival
            place(page, 0, 14)
            before = pos(page); print("clickmove before", before)
            page.mouse.click(640, 600)
            page.wait_for_timeout(300)
            if page.evaluate("window.__game.debug.state().dialogOpen"):
                page.evaluate("window.__game.ui.closeDialog()"); page.wait_for_timeout(300)
                print("closed stray dialog")
            for i in range(3):
                page.wait_for_timeout(1200); shot(page, f"06-clickmove-{i+1}")
                print("clickmove", i, pos(page), page.evaluate("window.__game.debug.lastClick"))
            print("clickmove after", pos(page))
            # 7 click-target attack on a slime (slow-mo)
            page.evaluate("window.__game.debug.setTimescale(0.25)")
            page.evaluate("window.__game.debug.teleportMob(0,-34)")
            place(page, 0, -31, theta=0.0)
            page.evaluate("window.__game.debug.face(0,-34)")
            page.wait_for_timeout(300)
            hit = False
            for yy in (300, 360, 420, 280, 480):
                for xx in (640, 600, 680, 560, 720):
                    page.mouse.click(xx, yy); page.wait_for_timeout(350)
                    lc = page.evaluate("window.__game.debug.lastClick")
                    print("attack click", xx, yy, lc)
                    if lc and lc.get("kind") == "mob": hit = True; break
                if hit: break
            print("attack click hit:", hit)
            for i in range(3):
                page.wait_for_timeout(900); shot(page, f"07-attack-{i+1}")
                print("attack", i, page.evaluate("window.__game.debug.state().pos"), page.evaluate("window.__game.debug.lastClick"))
            page.evaluate("window.__game.debug.setTimescale(1)")
            # 8 quest auto-walk: accept q1 from Rhea, click tracker
            create(page)
            place(page, -12.5, 6.5)
            page.evaluate("window.__game.ui.openDialog(window.__game.debug.getDialog('rhea'))")
            page.wait_for_timeout(300); shot(page, "08-quest-dialog")
            page.locator("#dialog-buttons button").first.click()
            page.wait_for_timeout(400)
            page.locator("#dialog-buttons button").last.click()  # Close (accept refreshes dialog)
            page.wait_for_timeout(400)
            print("dialogOpen after close:", page.evaluate("window.__game.debug.state().dialogOpen"))
            print("quest state:", page.evaluate("window.__game.debug.state()"))
            page.evaluate("window.__game.debug.setPos(0, 12)")
            page.evaluate("document.querySelector('#quest-tracker').click()")
            for i in range(3):
                page.wait_for_timeout(1200); shot(page, f"08-quest-walk-{i+1}")
                print("quest walk", i, pos(page))
            # 9 day vs dusk, same spot
            page.evaluate("window.__game.time = 0"); place(page, 0, 14); page.wait_for_timeout(300); shot(page, "09-plaza-day")
            page.evaluate("window.__game.time = 150"); page.wait_for_timeout(400); shot(page, "09-plaza-dusk")
            # fps probe (SwiftShader): sample rAF over 2s
            fps = page.evaluate("""() => new Promise(res => { let n=0; const t0=performance.now();
              function f(){ n++; if (performance.now()-t0 < 2000) requestAnimationFrame(f); else res(Math.round(n/2)); } requestAnimationFrame(f); })""")
            print("FPS swiftshader:", fps)
        finally:
            b.close()
    print("CONSOLE_ERRORS:", len(errors))
    for e in errors: print("  ERR:", e[:300])

if __name__ == "__main__":
    sys.exit(main() or 0)
