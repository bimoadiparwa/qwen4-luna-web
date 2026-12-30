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
        await pg.wait_for_timeout(1000)
        await pg.evaluate("()=>window.__game.startNew()"); await pg.wait_for_timeout(800)
        await pg.screenshot(path="shots/g1-close.webp", type="webp", quality=90)
        await pg.evaluate("()=>window.__game.startCreate({name:'Luna',race:'human',className:'fighter',hair:'#8a4a2a',outfit:'#4a7bb0'})")
        await pg.wait_for_timeout(800)
        await pg.evaluate("()=>{window.__game.debug.setPos(0,6);window.__game.debug.setCam(0,1.15,5.0);}")
        await pg.wait_for_timeout(400)
        await pg.screenshot(path="shots/g1-near.webp", type="webp", quality=90)
        await pg.evaluate("()=>window.__game.debug.setCam(0,1.05,14);")
        await pg.wait_for_timeout(400)
        await pg.screenshot(path="shots/g1-far.webp", type="webp", quality=90)
        print("info:", await pg.evaluate("()=>window.__game.debug.info()"))
        print("errors:", errs)
        await b.close()
asyncio.run(main())
