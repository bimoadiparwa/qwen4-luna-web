# Solo-survival proof for gate item 4: Lv1 and Lv2 fighter solo-kills one
# field slime with real key presses, printing the player HP trace.
from playwright.sync_api import sync_playwright

errors = []
with sync_playwright() as pw:
    b = pw.chromium.launch(args=["--use-gl=swiftshader", "--no-sandbox"])
    p = b.new_page(viewport={"width": 1280, "height": 720})
    p.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
    p.on("pageerror", lambda e: errors.append(str(e)))
    p.goto("http://127.0.0.1:8002/", wait_until="networkidle")
    p.evaluate("localStorage.clear()")
    p.reload(wait_until="networkidle")
    p.wait_for_selector("#title-screen:not(.hidden)")
    p.click("#btn-new-game")
    p.wait_for_selector("#create-screen:not(.hidden)")
    p.click('#class-row .pick-card[data-class="fighter"]')
    p.fill("#inp-name", "SoloSurv")
    p.click("#btn-start")
    p.wait_for_function("window.__game && window.__game.mode === 'play'")
    p.wait_for_timeout(2500)

    def stage(level):
        # One live slime at (6,-30), everything else parked far away.
        p.evaluate("""(lvl) => { const g = window.__game;
          const slimes = g.monsters.mobs.filter(m => m.alive && m.type === 'slime');
          const keep = slimes[lvl === 1 ? 0 : Math.min(1, slimes.length - 1)];
          for (const m of g.monsters.mobs) {
            if (m === keep) continue;
            m.group.position.set(40, 0, 40); m.stunUntil = g.time + 60;
          }
          keep.group.position.set(6, 0, -30); keep.state = 'wander';
          keep.attackCd = 2.0; keep.stunUntil = 0;
          g.debug.setPos(6, -27.8); g.debug.face(6, -30);
        }""", level)
        p.wait_for_timeout(600)
        p.evaluate("window.__game.debug.setCam(Math.PI, 1.05, 12)")
        p.wait_for_timeout(400)
        trace = []
        for k in range(7):
            p.keyboard.press("1")
            p.wait_for_timeout(500)
            trace.append(p.evaluate("""() => { const g = window.__game;
              const m = g.monsters.mobs.find(m => m.alive && m.type === 'slime' &&
                Math.abs(m.group.position.x - 6) < 1);
              return { hp: g.debug.state().hp, mobHp: m ? m.hp : 0 }; }"""))
        p.wait_for_timeout(800)
        fin = p.evaluate("""() => { const g = window.__game;
          const m = g.monsters.mobs.find(m => m.type === 'slime' &&
            Math.abs(m.group.position.x - 6) < 1);
          return { playerHp: g.debug.state().hp, level: g.debug.state().level,
                   mobAlive: m ? m.alive : false }; }""")
        print(f"Lv{level} trace:", trace)
        print(f"Lv{level} final:", fin)
        return fin

    f1 = stage(1)
    p.evaluate("window.__game.debug.giveExp(40)")  # Lv1 0/40 -> Lv2
    p.wait_for_timeout(800)
    f2 = stage(2)
    p.screenshot(path="shots/retest/solo-survival-after.png")
    b.close()

ok = f1["playerHp"] > 0 and f1["mobAlive"] is False and f2["playerHp"] > 0 and f2["mobAlive"] is False
print("SOLO_SURVIVAL:", "PASS" if ok else "FAIL", f1, f2)
print("CONSOLE_ERRORS:", len(errors))
for e in errors:
    print(" ERR:", e[:200])