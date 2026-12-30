import asyncio, http.server, threading
from functools import partial
from pathlib import Path
from playwright.async_api import async_playwright

GAME_DIR = Path(__file__).resolve().parent.parent
PORT = 8199

async def main():
    handler = partial(http.server.SimpleHTTPRequestHandler, directory=str(GAME_DIR))
    srv = http.server.ThreadingHTTPServer(("127.0.0.1", PORT), handler)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    async with async_playwright() as pw:
        b = await pw.chromium.launch(args=["--use-gl=swiftshader", "--enable-unsafe-swiftshader"])
        pg = await b.new_page(viewport={"width": 1280, "height": 800})
        errs = []
        pg.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
        pg.on("pageerror", lambda e: errs.append(str(e)))
        await pg.goto(f"http://127.0.0.1:{PORT}/index.html")
        await pg.wait_for_timeout(2500)
        await pg.evaluate("() => window.__game.startCreate({name:'Luna', race:'human', className:'fighter', hair:'#8a4a2a', outfit:'#4a7bb0'})")
        await pg.wait_for_function("window.__game.mode === 'play' && window.__game.monsters")
        await pg.wait_for_timeout(1000)
        # GATE vantage: player at plaza center (0,0), theta=pi, phi 0.66, dist 24
        await pg.evaluate("() => { window.__game.debug.setPos(0, 0); window.__game.debug.setCam(Math.PI, 0.66, 24); }")
        await pg.wait_for_timeout(600)
        await pg.screenshot(path="shots/ev-gate-vantage.png")
        # slime beside player at gameplay distance, default vantage, slime 3 away
        await pg.evaluate("""() => {
          const m = window.__game.monsters.mobs.find(m => m.alive && m.type === 'slime');
          if (m) { m.group.position.set(-2, 0, -35); window.__game.debug.setPos(0, -35); window.__game.debug.setCam(Math.PI, 0.66, 24); }
        }""")
        await pg.wait_for_timeout(600)
        await pg.screenshot(path="shots/ev-slime2.png")
        # gate leash: player inside plaza, slime north of gate
        await pg.evaluate("""() => {
          const m = window.__game.monsters.mobs.find(m => m.alive && m.type === 'slime');
          if (m) { m.group.position.set(0, 0, -24); m.home.set(0, 0, -38); m.state = 'chase'; }
          window.__game.debug.setPos(0, -14); window.__game.debug.setCam(Math.PI, 0.66, 24);
        }""")
        await pg.wait_for_timeout(3000)
        print("slime z after 3s:", await pg.evaluate("() => { const m = window.__game.monsters.mobs.find(m => m.type === 'slime'); return m ? m.group.position.z.toFixed(2) : 'none' }"))
        await pg.screenshot(path="shots/ev-gate2.png")
        # dock tip
        await pg.evaluate("() => { window.__game.debug.setPos(38, 0); window.__game.debug.setCam(Math.PI, 0.66, 24); }")
        await pg.wait_for_timeout(700)
        await pg.screenshot(path="shots/ev-dock2.png")
        print("info:", await pg.evaluate("() => window.__game.debug.info()"))
        print("errors:", errs)
        await b.close()
    srv.shutdown()

asyncio.run(main())
