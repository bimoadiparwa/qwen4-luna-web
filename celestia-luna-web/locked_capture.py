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
        # WALK: lock camera at (0,1.3,9) looking -z; player walks +z toward it,
        # camera at theta=PI/2 (x=+5.5) = SIDE view of the walk.
        await pg.evaluate("()=>{window.__game.debug.setPos(0,4);window.__game.debug.setCamLocked(0,1.3,9,Math.PI/2,1.15,5.5);window.__game.debug.input.f=true;}")
        await pg.wait_for_timeout(350)
        for i in range(1,5):
            await pg.wait_for_timeout(400)
            await pg.screenshot(path=f"shots/f4-walk-{i}.webp", type="webp", quality=90)
        await pg.evaluate("()=>{window.__game.debug.input.f=false;window.__game.debug.setCamLocked(null);}")
        # NPC gesture: lock camera at Marina's position looking -x (east of her,
        # she faces the player to her east... place player east, camera east)
        await pg.evaluate("""()=>{const n=window.__game.npcs.find(n=>n.id==='marina');
          window.__game.debug.setPos(n.group.position.x+2, n.group.position.z);
          window.__game.debug.setCamLocked(n.group.position.x, 1.3, n.group.position.z, Math.PI/2, 1.2, 6.0);
          window.__game.activeNpc=n.id;
          window.__game.ui.openDialog(window.__game.debug.getDialog(n.id));}""")
        await pg.wait_for_timeout(200)
        for i in range(1,5):
            await pg.wait_for_timeout(300)
            await pg.screenshot(path=f"shots/f4-npc-{i}.webp", type="webp", quality=90)
        await pg.evaluate("()=>{window.__game.debug.setCamLocked(null);}")
        print("info:", await pg.evaluate("()=>window.__game.debug.info()"))
        print("errors:", errs)
        await b.close()
asyncio.run(main())
