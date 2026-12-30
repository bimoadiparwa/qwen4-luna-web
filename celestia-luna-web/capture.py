import asyncio, json, sys
from playwright.async_api import async_playwright

BASE = "http://127.0.0.1:8123/index.html"
OUT = "shots"

async def main():
    errors, logs = [], []
    async with async_playwright() as pw:
        b = await pw.chromium.launch(args=["--use-gl=swiftshader", "--enable-unsafe-swiftshader"])
        pg = await b.new_page(viewport={"width": 900, "height": 700})
        pg.on("console", lambda m: logs.append(f"{m.type}: {m.text}"))
        pg.on("pageerror", lambda e: errors.append(str(e)))
        await pg.goto(BASE)
        await pg.wait_for_timeout(2500)
        # start a fresh fighter right away
        await pg.evaluate("""() => window.__game.startCreate({name:'Luna', race:'human', className:'fighter', hair:'#8a4a2a', outfit:'#4a7bb0'})""")
        await pg.wait_for_timeout(1500)
        state = await pg.evaluate("() => window.__game.debug.state()")
        print("state:", state)
        # face/outline/band close-up: creation preview faces the camera
        await pg.evaluate("() => window.__game.startNew()")
        await pg.wait_for_timeout(800)
        await pg.wait_for_timeout(400)
        await pg.screenshot(path=f"{OUT}/vis-closeup.webp", type="webp", quality=90)
        await pg.wait_for_timeout(600)
        await pg.screenshot(path=f"{OUT}/vis-closeup2.webp", type="webp", quality=90)
        await pg.evaluate("""() => window.__game.startCreate({name:'Luna', race:'human', className:'fighter', hair:'#8a4a2a', outfit:'#4a7bb0'})""")
        await pg.wait_for_timeout(1000)
        print("info:", await pg.evaluate("() => window.__game.debug.info()"))

        # idle: 4 frames
        for i in range(1, 5):
            await pg.wait_for_timeout(450)
            await pg.screenshot(path=f"{OUT}/vis-idle-{i}.webp", type="webp", quality=90)
        # walk: hold W
        await pg.evaluate("() => { window.__game.debug.input.f = true; }")
        await pg.wait_for_timeout(300)
        for i in range(1, 5):
            await pg.wait_for_timeout(300)
            await pg.screenshot(path=f"{OUT}/vis-walk-{i}.webp", type="webp", quality=90)
        await pg.evaluate("() => { window.__game.debug.input.f = false; }")
        # jump: squash frame then air frames
        await pg.evaluate("() => { window.__game.debug.input.jumpQueued = true; }")
        await pg.wait_for_timeout(70)
        await pg.screenshot(path=f"{OUT}/vis-jump-1.webp", type="webp", quality=90)
        for i in range(2, 5):
            await pg.wait_for_timeout(180)
            await pg.screenshot(path=f"{OUT}/vis-jump-{i}.webp", type="webp", quality=90)
        await pg.wait_for_timeout(500)
        # attack: teleport near a slime, basic attack
        await pg.evaluate("""() => {
          const m = window.__game.monsters.mobs.find(m => m.alive && m.type === 'slime');
          if (m) { window.__game.debug.setPos(m.group.position.x, m.group.position.z + 2); m.group.position.y = 0; }
        }""")
        await pg.wait_for_timeout(300)
        await pg.evaluate("""() => {
          const m = window.__game.monsters.mobs.find(m => m.alive && m.type === 'slime');
          window.__game.combat.basicAttack(m);
        }""")
        for i in range(1, 5):
            await pg.wait_for_timeout(120)
            await pg.screenshot(path=f"{OUT}/vis-attack-{i}.webp", type="webp", quality=90)
        # hit: force player takeDamage
        await pg.evaluate("() => window.__game.player.takeDamage(20)")
        for i in range(1, 4):
            await pg.wait_for_timeout(90)
            await pg.screenshot(path=f"{OUT}/vis-hit-{i}.webp", type="webp", quality=90)
        # slime hop: watch a slime close up (camera on it, not player)
        await pg.evaluate("""() => {
          const m = window.__game.monsters.mobs.find(m => m.alive && m.type === 'slime');
          if (m) { m.group.rotation.y = 0; window.__game.debug.setPos(m.group.position.x, m.group.position.z - 2.2); window.__game.debug.setCam(0, 1.1, 4.5); }
        }""")
        for i in range(1, 5):
            await pg.wait_for_timeout(200)
            await pg.screenshot(path=f"{OUT}/vis-slime-{i}.webp", type="webp", quality=90)
        # NPC gesture: open dialog with nearest NPC via click raycast fallback — call dialog open directly
        await pg.evaluate("""() => {
          const n = window.__game.npcs[0];
          window.__game.debug.setPos(n.group.position.x, n.group.position.z + 2); window.__game.debug.setCam(0, 1.25, 7.5);
          window.__game.activeNpc = n.id;
          window.__game.dialogOpen = true;
          window.__game.ui.openDialog(window.__game.debug.getDialog(n.id));
        }""")
        await pg.wait_for_timeout(200)
        for i in range(1, 5):
            await pg.wait_for_timeout(300)
            await pg.screenshot(path=f"{OUT}/vis-npc-{i}.webp", type="webp", quality=90)
        print("errors:", errors)
        print("console:", [l for l in logs if "error" in l.lower() or "warning" in l.lower()][:20])
        await b.close()

asyncio.run(main())
