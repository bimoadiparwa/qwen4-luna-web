import asyncio, http.server, threading
from functools import partial
from pathlib import Path
from playwright.async_api import async_playwright

GAME_DIR = Path(__file__).resolve().parent.parent
PORT = 8197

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
        # auto-walk (0,8) -> Rhea via the game's own entry point
        # click Rhea's projected screen position through the real handler
        pt = await pg.evaluate("""() => {
          window.__game.debug.setPos(0, 8);
          const n = window.__game.npcs.find(n => n.id === 'rhea');
          const v = new (Object.getPrototypeOf(window.__game.camera.position).constructor)(n.group.position.x, 1, n.group.position.z);
          v.project(window.__game.camera);
          return { x: (v.x * 0.5 + 0.5) * window.innerWidth, y: (-v.y * 0.5 + 0.5) * window.innerHeight,
                   rhea: [n.group.position.x, n.group.position.z] };
        }""")
        print("click at", pt)
        await pg.mouse.click(pt["x"], pt["y"])
        await pg.wait_for_timeout(200)
        print("autoWalk after click:", await pg.evaluate("() => window.__game.debug.autoWalk()"))
        if not await pg.evaluate("() => window.__game.debug.autoWalk().active"):
            # second click, as suggested
            await pg.mouse.click(pt["x"], pt["y"])
            await pg.wait_for_timeout(200)
            print("autoWalk after 2nd click:", await pg.evaluate("() => window.__game.debug.autoWalk()"))
        for i in range(12):
            await pg.wait_for_timeout(1000)
            st = await pg.evaluate("""() => {
              const p = window.__game.player.group.position;
              const n = window.__game.npcs.find(n => n.id === 'rhea');
              return { pos: [p.x.toFixed(2), p.z.toFixed(2)],
                       dist: Math.hypot(p.x - n.group.position.x, p.z - n.group.position.z).toFixed(2),
                       active: window.__game.debug.autoWalk().active };
            }""")
            print(i, st)
            if not st["active"]:
                break
        print("errors:", errs)
        await b.close()
    srv.shutdown()

asyncio.run(main())
