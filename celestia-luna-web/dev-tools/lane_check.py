import asyncio, http.server, threading
from functools import partial
from pathlib import Path
from playwright.async_api import async_playwright

GAME_DIR = Path(__file__).resolve().parent.parent
PORT = 8198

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
        await pg.wait_for_timeout(800)
        res = await pg.evaluate("""() => {
          const w = window.__game.world;
          const seg = (ax, az, bx, bz) => {
            const bad = [];
            for (let t = 0; t <= 1.0001; t += 0.01) {
              const x = ax + (bx - ax) * t, z = az + (bz - az) * t;
              if (!w.isWalkable(x, z)) bad.push([+x.toFixed(2), +z.toFixed(2)]);
            }
            return bad;
          };
          return {
            rhea: seg(0, 8, -12.5, 4.5),
            miran: seg(0, 8, -6.5, 7),
          };
        }""")
        print("rhea unwalkable pts:", res["rhea"])
        print("miran unwalkable pts:", res["miran"])
        # re-shoot gate vantage: player at plaza center, theta=pi, dist 24
        await pg.evaluate("() => { window.__game.debug.setPos(0, 0); window.__game.debug.setCam(Math.PI, 0.66, 24); }")
        await pg.wait_for_timeout(700)
        await pg.screenshot(path="shots/ev-gate-vantage.png")
        print("errors:", errs)
        await b.close()
    srv.shutdown()

asyncio.run(main())
