import asyncio
from playwright.async_api import async_playwright

BASE = "http://127.0.0.1:8123/index.html"
OUT = "shots"

async def main():
    errors = []
    async with async_playwright() as pw:
        b = await pw.chromium.launch(args=["--use-gl=swiftshader", "--enable-unsafe-swiftshader"])
        pg = await b.new_page(viewport={"width": 1100, "height": 760})
        pg.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
        pg.on("pageerror", lambda e: errors.append(str(e)))
        await pg.goto(BASE)
        await pg.wait_for_timeout(2200)
        await pg.evaluate("() => window.__game.startCreate({name:'Luna', race:'human', className:'fighter', hair:'#8a4a2a', outfit:'#4a7bb0'})")
        await pg.wait_for_timeout(1200)
        print("mode:", await pg.evaluate("() => window.__game.debug.state().mode"))

        # --- town plaza, two angles (player at 0,6; camera snapped behind player then rotated)
        await pg.evaluate("() => { window.__game.debug.setPos(0, 6); window.__game.debug.setCam(Math.PI, 1.0, 11); }")
        await pg.wait_for_timeout(500)
        await pg.screenshot(path=f"{OUT}/audit-plaza-1.webp", type="webp", quality=90)
        await pg.evaluate("() => { window.__game.debug.setCam(0.6, 1.05, 11); }")
        await pg.wait_for_timeout(400)
        await pg.screenshot(path=f"{OUT}/audit-plaza-2.webp", type="webp", quality=90)

        # --- character close-up idle: creation preview (face toward camera)
        await pg.evaluate("() => window.__game.startNew()")
        await pg.wait_for_timeout(900)
        await pg.screenshot(path=f"{OUT}/audit-closeup-idle.webp", type="webp", quality=90)
        await pg.evaluate("() => window.__game.startCreate({name:'Luna', race:'human', className:'fighter', hair:'#8a4a2a', outfit:'#4a7bb0'})")
        await pg.wait_for_timeout(1000)

        # --- walking close-up: hold W, face camera via theta 0, dist 5
        await pg.evaluate("() => { window.__game.debug.setPos(0, 6); window.__game.debug.setCam(0, 1.15, 5.0); window.__game.debug.input.f = true; }")
        await pg.wait_for_timeout(700)
        await pg.screenshot(path=f"{OUT}/audit-closeup-walking.webp", type="webp", quality=90)
        await pg.evaluate("() => { window.__game.debug.input.f = false; }")
        await pg.wait_for_timeout(300)

        # --- NPC conversation: nearest NPC, player south of NPC, camera south (theta 0)
        await pg.evaluate("""() => {
          const n = window.__game.npcs[0];
          window.__game.debug.setPos(n.group.position.x, n.group.position.z + 2);
          window.__game.debug.setCam(0, 1.25, 7.5);
          window.__game.activeNpc = n.id;
          window.__game.ui.openDialog(window.__game.debug.getDialog(n.id));
        }""")
        await pg.wait_for_timeout(400)
        await pg.screenshot(path=f"{OUT}/audit-npc.webp", type="webp", quality=90)
        await pg.evaluate("() => window.__game.ui.closeDialog()")
        await pg.wait_for_timeout(200)

        # --- combat with slime: teleport player near a slime, basic attack
        await pg.evaluate("""() => {
          const m = window.__game.monsters.mobs.find(m => m.alive && m.type === 'slime');
          if (m) { window.__game.debug.setPos(m.group.position.x, m.group.position.z + 2); window.__game.debug.setCam(Math.PI, 1.1, 6); }
        }""")
        await pg.wait_for_timeout(300)
        await pg.evaluate("""() => {
          const m = window.__game.monsters.mobs.find(m => m.alive && m.type === 'slime');
          window.__game.combat.basicAttack(m);
        }""")
        await pg.wait_for_timeout(150)
        await pg.screenshot(path=f"{OUT}/audit-combat-slime.webp", type="webp", quality=90)
        await pg.wait_for_timeout(150)
        await pg.screenshot(path=f"{OUT}/audit-combat-slime-2.webp", type="webp", quality=90)

        # --- harbor/dock: player at dock edge, camera looking east (theta -PI/2 => camPos west? try both)
        await pg.evaluate("() => { window.__game.debug.setPos(28, 0); window.__game.debug.setCam(-Math.PI/2, 1.0, 11); }")
        await pg.wait_for_timeout(500)
        await pg.screenshot(path=f"{OUT}/audit-harbor.webp", type="webp", quality=90)

        print("info:", await pg.evaluate("() => window.__game.debug.info()"))
        print("errors:", errors)
        await b.close()

asyncio.run(main())
