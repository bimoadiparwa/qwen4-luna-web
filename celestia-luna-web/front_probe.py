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
        # FRONT view: theta=0 -> camera at +z, player rotation.y=0 faces +z
        await pg.evaluate("()=>{window.__game.debug.setPos(0,6);window.__game.debug.setCam(0,1.1,4.2);window.__game.player.group.rotation.y=0;}")
        await pg.wait_for_timeout(500)
        await pg.screenshot(path="shots/g3-front-face.webp", type="webp", quality=90)
        # HEAD BAND: close front view
        await pg.evaluate("()=>{window.__game.debug.setCam(0,1.05,3.4);}")
        await pg.wait_for_timeout(300)
        await pg.screenshot(path="shots/g2-head-front.webp", type="webp", quality=90)
        print("errors:", errs)
        await b.close()
asyncio.run(main())
