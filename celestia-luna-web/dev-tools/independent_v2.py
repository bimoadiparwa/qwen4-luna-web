"""Independent re-verification, default gameplay camera only (theta=pi, phi=1.05, dist=12).
Normal play: real WASD + real key casts. debug only to place beside a mob and
for render info / giveExp (level-up). Timed burst captures for projectiles."""
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

BASE = "http://127.0.0.1:8002/"
OUT = Path("shots/independent-v2"); OUT.mkdir(parents=True, exist_ok=True)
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

def place_near_mob(page, dx=2, dz=2):
    page.evaluate(f"""() => {{ const g=window.__game; const m=g.monsters.mobs.find(m=>m.alive);
      if(m) g.debug.setPos(m.group.position.x+({dx}), m.group.position.z+({dz})); }}""")
    page.wait_for_timeout(500)

def burst(page, prefix, n=10, dt=120):
    for i in range(n):
        shot(page, f"{prefix}-{i:02d}"); page.wait_for_timeout(dt)

def main():
    with sync_playwright() as pw:
        b = pw.chromium.launch(args=["--use-gl=swiftshader", "--no-sandbox"])
        page = b.new_page(viewport={"width": 1280, "height": 720})
        page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
        page.on("pageerror", lambda e: errors.append(str(e)))
        try:
            # 0. Creation screen (hair-picker removal) — preview only for this criterion
            page.goto(BASE, wait_until="networkidle"); page.evaluate("localStorage.clear()")
            page.reload(wait_until="networkidle")
            page.wait_for_selector("#title-screen:not(.hidden)")
            page.click("#btn-new-game"); page.wait_for_selector("#create-screen:not(.hidden)")
            page.wait_for_timeout(1200)
            shot(page, "00-creation-screen")
            # 1. Fighter: idle / walk / attack, hair + face
            create(page, "fighter", "human", "Fighter2")
            shot(page, "01-fighter-idle")
            page.keyboard.down("w"); page.wait_for_timeout(1100); page.keyboard.up("w")
            shot(page, "02-fighter-walk")
            place_near_mob(page)
            page.keyboard.press("1"); burst(page, "03-fighter-slash", 5, 130)
            page.wait_for_timeout(300)
            page.keyboard.press("2"); burst(page, "04-fighter-whirl", 5, 130)
            print("combat info:", page.evaluate("window.__game.debug.info()"))
            page.evaluate("window.__game.debug.giveExp(500)"); burst(page, "05-fighter-levelup", 6, 200)
            # 2. Rogue Elf: idle + walk (ears)
            create(page, "rogue", "elf", "RogueElf2")
            shot(page, "10-rogue-elf-idle")
            page.keyboard.down("w"); page.wait_for_timeout(1100); page.keyboard.up("w")
            shot(page, "11-rogue-elf-walk")
            place_near_mob(page)
            page.keyboard.press("1"); burst(page, "12-rogue-thrust", 4, 130)
            # 3. Mage Majin: idle (horns/gem front), walk (back/tail), then fireball/spark bursts
            create(page, "mage", "majin", "MageMajin2")
            shot(page, "20-mage-majin-idle")
            page.keyboard.down("w"); page.wait_for_timeout(900); page.keyboard.up("w")
            shot(page, "21-mage-majin-walk")
            place_near_mob(page, -6, -6)
            page.keyboard.press("1"); burst(page, "22-mage-fireball", 12, 110)
            page.wait_for_timeout(300)
            page.keyboard.press("3"); burst(page, "23-mage-spark", 9, 110)
            page.wait_for_timeout(300)
            page.keyboard.press("2"); burst(page, "24-mage-mend", 5, 160)
            page.keyboard.press("4"); burst(page, "25-mage-nova", 5, 140)
            print("combat(mage) info:", page.evaluate("window.__game.debug.info()"))
            # 4. NPC plaza (all five, same default camera)
            create(page, "fighter", "human", "Plaza2")
            page.evaluate("window.__game.debug.setPos(-6.5, 10.5)"); page.wait_for_timeout(900)
            shot(page, "30-plaza-miran")
            page.evaluate("window.__game.debug.setPos(-11.5, 7.5)"); page.wait_for_timeout(900)
            shot(page, "31-plaza-rhea")
            page.evaluate("window.__game.debug.setPos(-7, 0)"); page.wait_for_timeout(900)
            shot(page, "32-plaza-dohan")
            page.evaluate("window.__game.debug.setPos(10, 4.5)"); page.wait_for_timeout(900)
            shot(page, "33-plaza-elowen")
            page.evaluate("window.__game.debug.setPos(28, 4.5)"); page.wait_for_timeout(900)
            shot(page, "34-plaza-marina")
            print("plaza info:", page.evaluate("window.__game.debug.info()"))
            # 5. Occlusion: walk north into house row
            page.evaluate("window.__game.debug.setPos(-14, 10)"); page.wait_for_timeout(300)
            page.keyboard.down("w"); page.wait_for_timeout(1800); page.keyboard.up("w")
            shot(page, "40-occlusion-behind-house")
            page.wait_for_timeout(300); shot(page, "41-occlusion-behind-house2")
        finally:
            b.close()
    print("CONSOLE_ERRORS:", len(errors))
    for e in errors: print("  ERR:", e[:300])
    print("shots:", len(list(OUT.glob("*.png"))))

if __name__ == "__main__":
    sys.exit(main() or 0)
