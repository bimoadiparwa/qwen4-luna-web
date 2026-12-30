"""Gameplay-camera refix capture: Fireball/Spark mid-effect with a lone
mob guaranteed in front of the player (teleportMob + face), plus the
standard idle/level-up/NPC sweep. Debug hooks only place/face the actor;
casts are real keyboard presses, screenshots are the default camera.
"""
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

BASE = "http://127.0.0.1:8002/"
OUT = Path("shots/refix"); OUT.mkdir(parents=True, exist_ok=True)
errors = []

def shot(page, name):
    page.screenshot(path=str(OUT / f"{name}.png")); print("shot", name)

def create(page, cls, race, name):
    page.goto(BASE, wait_until="networkidle")
    page.evaluate("localStorage.clear()")
    page.reload(wait_until="networkidle")
    page.wait_for_selector("#title-screen:not(.hidden)")
    page.click("#btn-new-game")
    page.wait_for_selector("#create-screen:not(.hidden)")
    page.click(f'#class-row .pick-card[data-class="{cls}"]')
    page.click(f'#race-row .pick-card[data-race="{race}"]')
    page.fill("#inp-name", name)
    page.click("#btn-start")
    page.wait_for_function("window.__game && window.__game.mode === 'play'")
    page.wait_for_timeout(2500)
    page.evaluate("window.__game.debug.setCam(Math.PI, 1.05, 12)")
    page.wait_for_timeout(400)

def main():
    with sync_playwright() as pw:
        b = pw.chromium.launch(args=["--use-gl=swiftshader", "--no-sandbox"])
        page = b.new_page(viewport={"width": 1280, "height": 720})
        page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
        page.on("pageerror", lambda e: errors.append(str(e)))
        try:
            # --- Fighter: hair + face, walk, attack ---
            create(page, "fighter", "human", "FighterH")
            shot(page, "01-fighter-idle")
            page.keyboard.down("w"); page.wait_for_timeout(1200); page.keyboard.up("w")
            shot(page, "02-fighter-walk")
            page.evaluate("""() => { const g=window.__game; g.debug.setPos(-4, -30); g.debug.face(-12, -26); g.debug.teleportMob(-12, -26); }""")
            page.wait_for_timeout(400)
            shot(page, "03-fighter-near-slime")
            page.keyboard.press("1"); page.wait_for_timeout(250)
            shot(page, "04-fighter-slash")
            page.wait_for_timeout(400)
            page.keyboard.press("2"); page.wait_for_timeout(300)
            shot(page, "06-fighter-whirl")
            print("combat(whirl) info:", page.evaluate("window.__game.debug.info()"))
            page.evaluate("window.__game.debug.giveExp(500)"); page.wait_for_timeout(350)
            shot(page, "07-fighter-levelup")

            # --- Rogue Elf ---
            create(page, "rogue", "elf", "RogueElf")
            shot(page, "10-rogue-elf-idle")
            page.keyboard.down("w"); page.wait_for_timeout(1000); page.keyboard.up("w")
            shot(page, "11-rogue-elf-walk")
            page.evaluate("""() => { const g=window.__game; g.debug.setPos(-4, -30); g.debug.face(-12, -26); g.debug.teleportMob(-12, -26); }""")
            page.wait_for_timeout(400)
            page.keyboard.press("1"); page.wait_for_timeout(200)
            shot(page, "12-rogue-thrust")
            page.wait_for_timeout(300)
            page.keyboard.press("2"); page.wait_for_timeout(150)
            shot(page, "13-rogue-dash")
            page.wait_for_timeout(400)
            page.keyboard.press("3"); page.wait_for_timeout(300)
            shot(page, "14-rogue-mark")

            # composer on/off comparison at the same spot
            page.evaluate("window.__game.debug.setQuality('high')"); page.wait_for_timeout(300)
            shot(page, "50-composer-on")
            page.evaluate("window.__game.debug.setQuality('medium')"); page.wait_for_timeout(300)
            shot(page, "51-composer-off")
            # --- Mage Majin: lone mob 6 units SOUTH of the player in the
            # north fields (x=0 keeps the north path tree-free). Player at
            # (0,-30), mob at (0,-24): mob between player and camera.
            create(page, "mage", "majin", "MageMajin")
            shot(page, "20-mage-majin-idle")
            page.keyboard.down("w"); page.wait_for_timeout(1000); page.keyboard.up("w")
            shot(page, "21-mage-majin-walk")
            page.evaluate("""() => { const g=window.__game; g.debug.setPos(-4, -30); g.debug.face(-12, -26); g.debug.teleportMob(-12, -26); }""")
            page.wait_for_timeout(400)
            page.keyboard.press("1")  # Fireball, speed 16 -> ~0.38s to target
            page.wait_for_timeout(240)
            shot(page, "22-fireball-flight")
            page.wait_for_timeout(130)
            shot(page, "22-fireball-explosion")
            page.wait_for_timeout(800)
            # Spark, speed 20 -> ~0.30s; re-place in case the mob died
            page.evaluate("""() => { const g=window.__game; g.debug.setPos(-4, -30); g.debug.face(-12, -26); g.debug.teleportMob(-12, -26); }""")
            page.wait_for_timeout(400)
            page.keyboard.press("3")
            page.wait_for_timeout(190)
            shot(page, "23-spark-bolt")
            page.wait_for_timeout(140)
            shot(page, "23-spark-impact")
            print("combat(mage) info:", page.evaluate("window.__game.debug.info()"))
            page.wait_for_timeout(600)
            page.evaluate("""() => { const g=window.__game; g.debug.setPos(-4, -30); g.debug.face(-12, -26); }""")
            page.wait_for_timeout(200)
            page.keyboard.press("2"); page.wait_for_timeout(260)
            shot(page, "24-mage-mend")

            # --- NPC plaza sweep ---
            create(page, "fighter", "human", "PlazaCheck")
            for name, pos in [("30-plaza-miran", (-6.5, 10.5)), ("31-plaza-rhea", (-11.5, 7.5)),
                             ("32-plaza-dohan", (-7, 0)), ("33-plaza-elowen", (10, 4.5)),
                             ("34-plaza-marina", (28, 4.5))]:
                page.evaluate(f"window.__game.debug.setPos({pos[0]}, {pos[1]})")
                page.wait_for_timeout(900)
                shot(page, name)
            print("plaza info:", page.evaluate("window.__game.debug.info()"))
        finally:
            b.close()
    print("CONSOLE_ERRORS:", len(errors))
    for e in errors: print("  ERR:", e[:300])

if __name__ == "__main__":
    sys.exit(main() or 0)
