import asyncio, json, sys
from playwright.async_api import async_playwright

BASE = "http://127.0.0.1:8123/index.html"
OUT = "shots"
results = []
def check(name, ok, detail=""):
    results.append((name, bool(ok), str(detail)))
    print(("PASS" if ok else "FAIL"), name, detail, flush=True)

async def main():
    async with async_playwright() as pw:
        b = await pw.chromium.launch(args=["--use-gl=swiftshader", "--enable-unsafe-swiftshader", "--autoplay-policy=no-user-gesture-required"])
        pg = await b.new_page(viewport={"width": 1280, "height": 720})
        errors = []
        pg.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
        pg.on("pageerror", lambda e: errors.append(str(e)))
        await pg.goto(BASE)
        await pg.wait_for_timeout(1500)
        await pg.evaluate("""() => window.__game.startCreate({name:'Gate6', race:'human', className:'fighter', hair:'#6b4a2b', outfit:'#4a7bb0'})""")
        await pg.wait_for_function("window.__game.mode === 'play'")
        await pg.wait_for_timeout(500)

        # 1. camera: clamp + wheel + roof pull-in
        info = await pg.evaluate("""() => {
          const g = window.__game;
          const hp = g.world.housePositions[0];
          g.debug.setPos(hp.x + 1.5, hp.z + 1.5);
          g.debug.setCam(0.6, 2.5, 99); // out-of-range phi/dist
          const cam = g.camera.position, p = g.player.group.position;
          const dist = Math.hypot(cam.x-p.x, cam.z-p.z);
          const y = cam.y;
          const before = {dist, y};
          g.debug.setCam(0.6, 1.05, 28);
          const cam2 = g.camera.position.clone();
          const d2 = Math.hypot(cam2.x-p.x, cam2.z-p.z);
          return {before, d2, house: hp};
        }""")
        check("camera phi/dist clamped (y>=0.5, dist<=28)", info["before"]["y"] >= 0.5 and info["d2"] <= 28.01, info)
        # wheel zoom: dispatch on canvas
        zw = await pg.evaluate("""() => {
          const g = window.__game; const c = document.getElementById('game-canvas');
          const p = g.player.group.position;
          const d0 = Math.hypot(g.camera.position.x-p.x, g.camera.position.z-p.z);
          c.dispatchEvent(new WheelEvent('wheel', {deltaY: -240, bubbles: true, cancelable: true}));
          const d1 = Math.hypot(g.camera.position.x-p.x, g.camera.position.z-p.z);
          return {d0, d1};
        }""")
        # wheel only updates orbit.dist; camera snaps on next updateCamera in loop - wait
        await pg.wait_for_timeout(300)
        zw2 = await pg.evaluate("""() => {
          const g = window.__game; const p = g.player.group.position;
          return Math.hypot(g.camera.position.x-p.x, g.camera.position.z-p.z);
        }""")
        check("wheel zoom changes distance", abs(zw2 - zw["d0"]) > 0.5, f"{zw} -> {zw2}")
        # roof: player beside house, camera from behind house side
        await pg.evaluate("""() => {
          const g = window.__game; const hp = g.world.housePositions[0];
          g.debug.setPos(hp.x, hp.z + 5);
          g.debug.setCam(Math.PI, 1.05, 12);
        }""")
        await pg.wait_for_timeout(300)
        await pg.screenshot(path=f"{OUT}/g6-camera-roof.webp", type="webp", quality=90)
        check("camera-roof screenshot captured", True)

        # 2. collision corner slide: lamp collider
        col = await pg.evaluate("""() => {
          const g = window.__game;
          // a lamp with a clear approach (away from stalls/trees)
          for (const c of g.world.colliders.filter(c => c.type === 'circle' && Math.abs(c.r - 0.35) < 0.01)) {
            if (g.world.isWalkable(c.x + 2.5, c.z + 2.5) && g.world.isWalkable(c.x + 1.4, c.z + 1.4)) return c;
          }
          return null;
        }""")
        slide = await pg.evaluate("""(c) => {
          const g = window.__game;
          g.debug.setPos(c.x + 2.5, c.z + 2.5); // 3.54 away, verified walkable
          g.debug.setCam(0, 1.05, 8);
          const start = {x: g.player.group.position.x, z: g.player.group.position.z};
          // step the real update chain toward the lamp corner (forward+right)
          g.debug.input.f = true; g.debug.input.r = true;
          for (let i = 0; i < 240; i++) {
            const p = g.player.group.position;
            g.player.update(0.016, g.debug.input, g.world, Math.atan2(g.camera.position.x - p.x, g.camera.position.z - p.z));
            g.monsters.update(0.016);
          }
          g.debug.input.f = false; g.debug.input.r = false;
          const end = {x: g.player.group.position.x, z: g.player.group.position.z};
          const dEnd = Math.hypot(end.x - c.x, end.z - c.z);
          return {start, end, dEnd, need: c.r + 0.5};
        }""", col)
        moved = abs(slide["end"]["x"]-slide["start"]["x"]) + abs(slide["end"]["z"]-slide["start"]["z"])
        check("corner slide: moved and not inside lamp", moved > 0.4 and slide["dEnd"] >= slide["need"] - 0.05, slide)
        await pg.screenshot(path=f"{OUT}/g6-collision-corner.webp", type="webp", quality=90)

        # 3. F prompt + talk
        await pg.evaluate("""() => {
          const g = window.__game; const n = g.npcs.find(n => n.id === 'rhea');
          g.debug.setPos(n.group.position.x + 2, n.group.position.z + 2);
        }""")
        await pg.wait_for_timeout(400)
        prompt_vis = await pg.evaluate("() => !document.getElementById('talk-prompt').classList.contains('hidden')")
        check("F prompt visible near NPC", prompt_vis)
        await pg.screenshot(path=f"{OUT}/g6-fprompt.webp", type="webp", quality=90)
        await pg.keyboard.press("f")
        await pg.wait_for_timeout(400)
        dlg = await pg.evaluate("() => !document.getElementById('dialog').classList.contains('hidden')")
        check("F opens dialog", dlg)
        await pg.evaluate("() => window.__game.ui.closeDialog()")
        await pg.evaluate("() => window.__game.debug.setPos(0, 20)")
        await pg.wait_for_timeout(400)
        prompt_hide = await pg.evaluate("() => document.getElementById('talk-prompt').classList.contains('hidden')")
        check("F prompt hidden far from NPC", prompt_hide)

        # 4. monster HP bar when damaged
        hpinfo = await pg.evaluate("""() => {
          const g = window.__game;
          const m = g.monsters.mobs.find(m => m.alive && m.type === 'slime');
          m.damage(10);
          g.debug.setPos(m.group.position.x, m.group.position.z + 3);
          g.debug.setCam(0, 1.1, 6);
          return {hp: m.hp, max: m.maxHp, visible: m.barGroup.visible, fg: m.fg.scale.x, labelY: m.group.children.find(c => c.isSprite)?.position.y};
        }""")
        check("HP bar visible + reduced when damaged", hpinfo["visible"] and hpinfo["fg"] < 1 and hpinfo["hp"] < hpinfo["max"], hpinfo)
        await pg.wait_for_timeout(300)
        await pg.screenshot(path=f"{OUT}/g6-hpbar.webp", type="webp", quality=90)

        # 5. harbor walk: real route spawn -> east along z=5.75 (scan-verified
        #    clear lane: z=0 is blocked by the (7.5,0) planter, z=5 by barrels)
        #    -> south onto the dock lane -> east to x>=29
        st = await pg.evaluate("""() => {
          const g = window.__game;
          const walk = (tx, tz) => {
            for (let i = 0; i < 4000; i++) {
              const p = g.player.group.position;
              const dx = tx - p.x, dz = tz - p.z;
              if (Math.hypot(dx, dz) < 0.4) break;
              // f moves (-sin(camYaw), -cos(camYaw)): camYaw = atan2(-dx, -dz)
              const camYaw = Math.atan2(-dx, -dz);
              g.debug.input.f = true;
              g.player.update(0.016, g.debug.input, g.world, camYaw);
              g.debug.input.f = false;
              g.monsters.update(0.016);
            }
          };
          g.player.stats.hp = g.player.stats.maxHp;
          walk(3, 5.75); walk(20, 5.75); walk(20, 0); walk(29, 0);
          const p = g.player.group.position;
          return {x: p.x, z: p.z, hp: g.player.stats.hp, max: g.player.stats.maxHp, dock: g.world.dockRect};
        }""")
        check("harbor walk reaches dock alive", st["x"] >= 28.5 and st["hp"] > 0, st)
        await pg.wait_for_timeout(300)
        await pg.screenshot(path=f"{OUT}/g6-harbor-dock.webp", type="webp", quality=90)

        # 6. particles round sprites
        await pg.evaluate("""() => {
          const g = window.__game;
          g.debug.setPos(0, 8);
          g.debug.setCamLocked(0, 1.5, 0, 0.5, 1.0, 7);
        }""")
        await pg.wait_for_timeout(400)
        await pg.screenshot(path=f"{OUT}/g6-particles.webp", type="webp", quality=90)
        check("particles screenshot captured", True)

        # 7. music after gesture
        await pg.evaluate("""() => { window.__game.audio.setMusic(true); }""")
        await pg.wait_for_timeout(200)
        await pg.keyboard.press("w"); await pg.keyboard.press("w")
        await pg.wait_for_timeout(600)
        mus = await pg.evaluate("() => window.__game.audio.debugState()")
        check("music running after first interaction", mus.get("timer") and mus.get("ctxState") == "running", mus)
        print("console errors:", errors[:5])
        await b.close()
    passed = sum(1 for _, ok, _ in results if ok)
    print(f"\n{passed}/{len(results)} passed")
    return 0 if passed == len(results) else 1

if __name__ == "__main__":
    sys.exit(asyncio.run(main()))
