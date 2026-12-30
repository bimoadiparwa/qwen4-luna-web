"""Independent playtester: default gameplay camera only (theta=pi, phi=1.05, dist=12).
Normal play: real key presses, real cast via keyboard, real clicks. debug hooks
only used for: fresh spawn placement, camera re-assert (setCam to defaults),
render info, giveExp for level-up pillar. Screenshots saved to shots/independent/.
"""
import sys, json
from pathlib import Path
from playwright.sync_api import sync_playwright

BASE = "http://127.0.0.1:8002/"
OUT = Path("shots/independent"); OUT.mkdir(parents=True, exist_ok=True)
errors = []
fps = []

def shot(page, name):
    page.screenshot(path=str(OUT / f"{name}.png"))
    print("shot", name)

def info(page, label):
    d = page.evaluate("window.__game.debug.info()")
    print(label, d); return d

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
    page.wait_for_timeout(2500)  # model load + idle turn to camera
    page.evaluate("window.__game.debug.setCam(Math.PI, 1.05, 12)")
    page.wait_for_timeout(400)

def cast(page, slot, wait=350):
    page.keyboard.press(str(slot)); page.wait_for_timeout(wait)

def main():
    with sync_playwright() as pw:
        b = pw.chromium.launch(args=["--use-gl=swiftshader", "--no-sandbox"])
        page = b.new_page(viewport={"width": 1280, "height": 720})
        page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
        page.on("pageerror", lambda e: errors.append(str(e)))
        try:
            # ---------- 1. Fighter idle / walk / attack (human) ----------
            create(page, "fighter", "human", "FighterH")
            shot(page, "01-fighter-idle")
            page.keyboard.down("w"); page.wait_for_timeout(1200); page.keyboard.up("w")
            shot(page, "02-fighter-walk")
            # move near a slime via real walk is unreliable; use debug only to place
            # beside a live slime, then attack via real key 1 and basic via debug.basicAttack
            placed = page.evaluate("""() => { const g=window.__game; const m=g.monsters.mobs.find(m=>m.alive);
              if(!m) return null; g.debug.setPos(m.group.position.x+2, m.group.position.z+2); return {x:m.group.position.x, z:m.group.position.z}; }""")
            page.wait_for_timeout(600)
            shot(page, "03-fighter-near-slime")
            page.keyboard.press("1"); page.wait_for_timeout(250)  # Slash mid-cast
            shot(page, "04-fighter-slash")
            page.wait_for_timeout(400)
            page.evaluate("window.__game.debug.basicAttack()"); page.wait_for_timeout(200)
            shot(page, "05-fighter-basic")
            page.wait_for_timeout(400)
            page.keyboard.press("2"); page.wait_for_timeout(300)  # Whirl ring
            shot(page, "06-fighter-whirl")
            info(page, "combat(whirl) info:")
            # level-up pillar
            page.evaluate("window.__game.debug.giveExp(500)"); page.wait_for_timeout(350)
            shot(page, "07-fighter-levelup")
            page.wait_for_timeout(300)

            # ---------- 2. Rogue: Elf race identity ----------
            create(page, "rogue", "elf", "RogueElf")
            shot(page, "10-rogue-elf-idle")
            page.keyboard.down("w"); page.wait_for_timeout(1000); page.keyboard.up("w")
            shot(page, "11-rogue-elf-walk")
            page.evaluate("""() => { const g=window.__game; const m=g.monsters.mobs.find(m=>m.alive);
              if(m) g.debug.setPos(m.group.position.x+2, m.group.position.z+2); }""")
            page.wait_for_timeout(500)
            page.keyboard.press("1"); page.wait_for_timeout(200)  # Thrust
            shot(page, "12-rogue-thrust")
            page.wait_for_timeout(400)
            page.keyboard.press("2"); page.wait_for_timeout(150)  # Dash
            shot(page, "13-rogue-dash")
            page.wait_for_timeout(400)
            page.keyboard.press("3"); page.wait_for_timeout(300)  # Mark
            shot(page, "14-rogue-mark")
            page.evaluate("window.__game.debug.basicAttack()"); page.wait_for_timeout(200)
            shot(page, "15-rogue-basic")
            page.wait_for_timeout(300)

            # ---------- 3. Mage: Majin race identity + all skills ----------
            create(page, "mage", "majin", "MageMajin")
            shot(page, "20-mage-majin-idle")
            page.keyboard.down("w"); page.wait_for_timeout(1000); page.keyboard.up("w")
            shot(page, "21-mage-majin-walk")
            page.evaluate("""() => { const g=window.__game; const m=g.monsters.mobs.find(m=>m.alive);
              if(m) g.debug.setPos(m.group.position.x-6, m.group.position.z-6); }""")
            page.wait_for_timeout(500)
            page.keyboard.press("1"); page.wait_for_timeout(220)  # Fireball mid-flight
            shot(page, "22-mage-fireball")
            page.wait_for_timeout(600)
            page.keyboard.press("3"); page.wait_for_timeout(220)  # Spark
            shot(page, "23-mage-spark")
            page.wait_for_timeout(500)
            page.keyboard.press("2"); page.wait_for_timeout(300)  # Mend sparkles/hearts
            shot(page, "24-mage-mend")
            page.wait_for_timeout(400)
            page.keyboard.press("4"); page.wait_for_timeout(300)  # Flame Nova
            shot(page, "25-mage-nova")
            info(page, "combat(mage) info:")
            page.evaluate("window.__game.debug.basicAttack()"); page.wait_for_timeout(200)
            shot(page, "26-mage-basic")
            page.wait_for_timeout(300)

            # ---------- 4. NPC plaza (Fighter, default cam, idle facing) ----------
            create(page, "fighter", "human", "PlazaCheck")
            page.evaluate("window.__game.debug.setPos(-6.5, 10.5)")  # near Miran plaza
            page.wait_for_timeout(900)
            shot(page, "30-plaza-miran")
            info(page, "plaza info:")
            page.evaluate("window.__game.debug.setPos(-11.5, 7.5)")
            page.wait_for_timeout(900)
            shot(page, "31-plaza-rhea")
            page.evaluate("window.__game.debug.setPos(-7, 0)")
            page.wait_for_timeout(900)
            shot(page, "32-plaza-dohan")
            page.evaluate("window.__game.debug.setPos(10, 4.5)")
            page.wait_for_timeout(900)
            shot(page, "33-plaza-elowen")
            page.evaluate("window.__game.debug.setPos(28, 4.5)")
            page.wait_for_timeout(900)
            shot(page, "34-plaza-marina")
            # mid-dialog with Rhea (real F-key talk)
            page.evaluate("window.__game.debug.setPos(-12.5, 6)")
            page.wait_for_timeout(400)
            page.keyboard.press("f"); page.wait_for_timeout(600)
            shot(page, "35-dialog-rhea")
            page.keyboard.press("Escape"); page.wait_for_timeout(300)
            # chat input works
            page.keyboard.press("Enter"); page.wait_for_timeout(300)
            shot(page, "36-chat-open")
            page.keyboard.type("/help"); page.keyboard.press("Enter")
            page.wait_for_timeout(300)
            shot(page, "37-chat-sent")

            # ---------- 5. Occlusion: walk behind house/stall ----------
            page.evaluate("window.__game.debug.setPos(-14, 10)")
            page.wait_for_timeout(300)
            # walk north toward house row via real WASD
            page.keyboard.down("w"); page.wait_for_timeout(1800); page.keyboard.up("w")
            shot(page, "40-occlusion-behind-house")
            page.wait_for_timeout(300)
            shot(page, "41-occlusion-behind-house2")
            page.keyboard.down("a"); page.wait_for_timeout(1200); page.keyboard.up("a")
            shot(page, "42-occlusion-side")
        finally:
            b.close()
    print("CONSOLE_ERRORS:", len(errors))
    for e in errors: print("  ERR:", e[:300])
    print("shots:", sorted(p.name for p in OUT.glob("*.png")))

if __name__ == "__main__":
    sys.exit(main() or 0)
