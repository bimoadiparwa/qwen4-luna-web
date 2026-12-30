import asyncio, http.server, socket, subprocess, threading, time
from functools import partial
from pathlib import Path
from playwright.async_api import async_playwright

GAME_DIR = Path(__file__).resolve().parent
def free_port():
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0)); return s.getsockname()[1]

async def main():
    port = free_port()
    srv = subprocess.Popen(["python3","-m","http.server",str(port),"--bind","127.0.0.1"], cwd=GAME_DIR, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    time.sleep(1)
    errs=[]
    async with async_playwright() as pw:
        b=await pw.chromium.launch(args=["--use-gl=swiftshader","--enable-unsafe-swiftshader"])
        pg=await b.new_page(viewport={"width":1280,"height":720})
        pg.on("console", lambda m: errs.append(m.text) if m.type=="error" else None)
        pg.on("pageerror", lambda e: errs.append(str(e)))
        await pg.goto(f"http://127.0.0.1:{port}/index.html"); await pg.wait_for_timeout(2200)
        await pg.evaluate("()=>window.__game.startCreate({name:'Luna',race:'human',className:'fighter',hair:'#8a4a2a',outfit:'#4a7bb0'})")
        await pg.wait_for_timeout(900)
        # A: from south, high angle, player at plaza edge so fountain+stalls+houses fill frame
        await pg.evaluate("()=>{window.__game.debug.setCamLocked(0,1,0,0,0.9,22);}")
        await pg.wait_for_timeout(600)
        await pg.screenshot(path="shots/g5-plaza-A.webp", type="webp", quality=90)
        # B: angled from southeast
        await pg.evaluate("()=>{window.__game.debug.setCamLocked(0,1,0,Math.PI*0.75,1.0,20);}")
        await pg.wait_for_timeout(600)
        await pg.screenshot(path="shots/g5-plaza-B.webp", type="webp", quality=90)
        # fountain close-up
        await pg.evaluate("()=>{window.__game.debug.setCamLocked(0,1,0,Math.PI/2,1.1,7);}")
        await pg.wait_for_timeout(400)
        await pg.screenshot(path="shots/g5-fountain.webp", type="webp", quality=90)
        # signboard close-up (potion sign at -11,5)
        await pg.evaluate("()=>{window.__game.debug.setCamLocked(-11,1,5,0,1.2,4.5);}")
        await pg.wait_for_timeout(400)
        await pg.screenshot(path="shots/g5-signboard.webp", type="webp", quality=90)
        await pg.evaluate("()=>{window.__game.debug.setCamLocked(0,1.3,0,Math.PI,1.05,12);}")
        await pg.wait_for_timeout(600)
        print("info:", await pg.evaluate("()=>window.__game.debug.info()"))
        print("errors:", errs)
        await b.close()
    srv.terminate()
asyncio.run(main())
