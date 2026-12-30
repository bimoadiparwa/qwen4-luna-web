import asyncio
from playwright.async_api import async_playwright

async def main():
    errs=[]
    async with async_playwright() as pw:
        b=await pw.chromium.launch(args=["--use-gl=swiftshader","--enable-unsafe-swiftshader"])
        pg=await b.new_page(viewport={"width":900,"height":700})
        pg.on("console", lambda m: errs.append(m.text) if m.type=="error" else None)
        pg.on("pageerror", lambda e: errs.append(str(e)))
        await pg.goto("http://127.0.0.1:8123/index.html"); await pg.wait_for_timeout(2200)
        await pg.evaluate("()=>window.__game.startCreate({name:'Luna',race:'human',className:'fighter',hair:'#8a4a2a',outfit:'#4a7bb0'})")
        await pg.wait_for_timeout(900)
        # face camera (theta 0, camera south), player faces +z
        await pg.evaluate("()=>{window.__game.debug.setPos(0,6);window.__game.debug.setCam(0,1.15,5.0);window.__game.player.group.rotation.y=0;}")
        await pg.wait_for_timeout(300)
        # idle: 4 frames
        for i in range(1,5):
            await pg.wait_for_timeout(450)
            await pg.screenshot(path=f"shots/g4-idle-{i}.webp", type="webp", quality=90)
        # walk: hold W (moves away from camera, face still visible briefly then back) — use theta PI so camera north, player walks toward camera
        await pg.evaluate("()=>{window.__game.debug.setPos(0,6);window.__game.debug.setCam(Math.PI,1.15,5.0);window.__game.debug.input.f=true;}")
        await pg.wait_for_timeout(350)
        for i in range(1,5):
            await pg.wait_for_timeout(280)
            await pg.screenshot(path=f"shots/g4-walk-{i}.webp", type="webp", quality=90)
        await pg.evaluate("()=>{window.__game.debug.input.f=false;}")
        # jump: squash then air
        await pg.evaluate("()=>{window.__game.debug.setPos(0,6);window.__game.debug.setCam(0,1.15,5.0);}")
        await pg.wait_for_timeout(300)
        await pg.evaluate("()=>{window.__game.debug.input.jumpQueued=true;}")
        await pg.wait_for_timeout(80)
        await pg.screenshot(path="shots/g4-jump-1.webp", type="webp", quality=90)
        for i in range(2,5):
            await pg.wait_for_timeout(170)
            await pg.screenshot(path=f"shots/g4-jump-{i}.webp", type="webp", quality=90)
        await pg.wait_for_timeout(500)
        # attack: place near slime, basicAttack, capture swing
        await pg.evaluate("""()=>{const m=window.__game.monsters.mobs.find(m=>m.alive&&m.type==='slime');
          window.__game.debug.setPos(m.group.position.x, m.group.position.z+2.2); window.__game.debug.setCam(0,1.1,5.5);}""")
        await pg.wait_for_timeout(300)
        await pg.evaluate("()=>{const m=window.__game.monsters.mobs.find(m=>m.alive&&m.type==='slime'); window.__game.combat.basicAttack(m);}")
        for i in range(1,5):
            await pg.wait_for_timeout(110)
            await pg.screenshot(path=f"shots/g4-attack-{i}.webp", type="webp", quality=90)
        # hit: red flash + squash
        await pg.evaluate("()=>window.__game.player.takeDamage(20)")
        for i in range(1,4):
            await pg.wait_for_timeout(90)
            await pg.screenshot(path=f"shots/g4-hit-{i}.webp", type="webp", quality=90)
        # slime hop: camera south of slime
        await pg.evaluate("""()=>{const m=window.__game.monsters.mobs.find(m=>m.alive&&m.type==='slime');
          window.__game.debug.setPos(m.group.position.x, m.group.position.z-2.2); window.__game.debug.setCam(0,1.1,4.5);}""")
        for i in range(1,5):
            await pg.wait_for_timeout(200)
            await pg.screenshot(path=f"shots/g4-slime-{i}.webp", type="webp", quality=90)
        # NPC gesture: dialog open, camera far, NPC faces player
        await pg.evaluate("""()=>{const n=window.__game.npcs[0];
          window.__game.debug.setPos(n.group.position.x, n.group.position.z+2);
          window.__game.debug.setCam(0,1.25,7.5);
          window.__game.activeNpc=n.id;
          window.__game.ui.openDialog(window.__game.debug.getDialog(n.id));}""")
        await pg.wait_for_timeout(200)
        for i in range(1,5):
            await pg.wait_for_timeout(300)
            await pg.screenshot(path=f"shots/g4-npc-{i}.webp", type="webp", quality=90)
        print("info:", await pg.evaluate("()=>window.__game.debug.info()"))
        print("errors:", errs)
        await b.close()
asyncio.run(main())
