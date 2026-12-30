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
        # FRONT view: theta=0, camera +z, player faces +z
        await pg.evaluate("()=>{window.__game.debug.setPos(0,6);window.__game.debug.setCam(0,1.1,4.2);window.__game.player.group.rotation.y=0;}")
        await pg.wait_for_timeout(300)
        # IDLE front: 4 frames
        for i in range(1,5):
            await pg.wait_for_timeout(450)
            await pg.screenshot(path=f"shots/f4-idle-{i}.webp", type="webp", quality=90)
        # WALK side: camera +x (theta=PI/2), input.l walks +z across frame
        await pg.evaluate("()=>{window.__game.debug.setPos(0,6);window.__game.debug.setCam(Math.PI/2,1.15,5.0);window.__game.debug.input.l=true;}")
        await pg.wait_for_timeout(300)
        for i in range(1,5):
            await pg.wait_for_timeout(280)
            await pg.screenshot(path=f"shots/f4-walk-{i}.webp", type="webp", quality=90)
        await pg.evaluate("()=>{window.__game.debug.input.l=false;}")
        await pg.wait_for_timeout(200)
        # JUMP front: squash then air
        await pg.evaluate("()=>{window.__game.debug.setPos(0,6);window.__game.debug.setCam(0,1.1,4.2);}")
        await pg.wait_for_timeout(200)
        await pg.evaluate("()=>{window.__game.debug.input.jumpQueued=true;}")
        await pg.wait_for_timeout(80)
        await pg.screenshot(path="shots/f4-jump-1.webp", type="webp", quality=90)
        for i in range(2,5):
            await pg.wait_for_timeout(170)
            await pg.screenshot(path=f"shots/f4-jump-{i}.webp", type="webp", quality=90)
        await pg.wait_for_timeout(400)
        # ATTACK front: slime north of player, player faces +z toward it? place slime +z of player, camera south
        await pg.evaluate("""()=>{const m=window.__game.monsters.mobs.find(m=>m.alive&&m.type==='slime');
          window.__game.debug.setPos(m.group.position.x, m.group.position.z-2.2); window.__game.debug.setCam(0,1.1,5.5);}""")
        await pg.wait_for_timeout(250)
        await pg.evaluate("()=>{const m=window.__game.monsters.mobs.find(m=>m.alive&&m.type==='slime'); window.__game.combat.basicAttack(m);}")
        for i in range(1,5):
            await pg.wait_for_timeout(110)
            await pg.screenshot(path=f"shots/f4-attack-{i}.webp", type="webp", quality=90)
        # HIT front: take damage, capture fast
        await pg.evaluate("()=>{window.__game.debug.setPos(0,6);window.__game.debug.setCam(0,1.1,4.2);window.__game.player.takeDamage(25);}")
        for i in range(1,5):
            await pg.wait_for_timeout(70)
            await pg.screenshot(path=f"shots/f4-hit-{i}.webp", type="webp", quality=90)
        print("hp after hit:", await pg.evaluate("()=>window.__game.debug.state().hp"))
        # SLIME hop: camera south of slime
        await pg.evaluate("""()=>{const m=window.__game.monsters.mobs.find(m=>m.alive&&m.type==='slime');
          window.__game.debug.setPos(m.group.position.x, m.group.position.z-2.2); window.__game.debug.setCam(0,1.1,4.5);}""")
        for i in range(1,5):
            await pg.wait_for_timeout(200)
            await pg.screenshot(path=f"shots/f4-slime-{i}.webp", type="webp", quality=90)
        # NPC Marina (open dock area, no awning): player south, camera south
        await pg.evaluate("""()=>{const n=window.__game.npcs.find(n=>n.id==='marina');
          window.__game.debug.setPos(n.group.position.x, n.group.position.z+2);
          window.__game.debug.setCam(0,1.25,7.0);
          window.__game.activeNpc=n.id;
          window.__game.ui.openDialog(window.__game.debug.getDialog(n.id));}""")
        await pg.wait_for_timeout(200)
        for i in range(1,5):
            await pg.wait_for_timeout(300)
            await pg.screenshot(path=f"shots/f4-npc-{i}.webp", type="webp", quality=90)
        print("info:", await pg.evaluate("()=>window.__game.debug.info()"))
        print("errors:", errs)
        await b.close()
asyncio.run(main())
