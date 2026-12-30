import asyncio, http.server, threading, socket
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
        await pg.wait_for_timeout(1200)
        # plaza: default camera, player at spawn (0,6)
        await pg.screenshot(path="shots/ev-plaza.png")
        # slime next to player: teleport player beside a slime, keep default cam
        await pg.evaluate("""() => {
          const m = window.__game.monsters.mobs.find(m => m.alive && m.type === 'slime');
          if (m) window.__game.debug.setPos(m.group.position.x, m.group.position.z + 2.2);
        }""")
        await pg.wait_for_timeout(600)
        await pg.screenshot(path="shots/ev-slime.png")
        # gate: player inside plaza near gate, slime chasing from north
        await pg.evaluate("""() => {
          const m = window.__game.monsters.mobs.find(m => m.alive && m.type === 'slime');
          if (m) { m.group.position.set(0, 0, -24); m.home.set(0, 0, -38); }
          window.__game.debug.setPos(0, -18);
        }""")
        await pg.wait_for_timeout(2500)
        await pg.screenshot(path="shots/ev-gate.png")
        # dock tip: player at dock end
        await pg.evaluate("() => window.__game.debug.setPos(38, 0)")
        await pg.wait_for_timeout(800)
        await pg.screenshot(path="shots/ev-dock.png")
        print("drawcalls:", await pg.evaluate("() => window.__game.renderer.info.render.calls"))
        print("errors:", errs)
        await b.close()
    srv.shutdown()

asyncio.run(main())
