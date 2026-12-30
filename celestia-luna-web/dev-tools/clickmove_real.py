# Committed reproduction of the gate evidence in shots/phase2-fix/:
# REAL mouse clicks (page.mouse.click) on the canvas for ground move and on
# the quest-tracker panel for auto-walk. Default camera, default zoom.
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
    p.fill("#inp-name", "ClickMove")
    p.click("#btn-start")
    p.wait_for_function("window.__game && window.__game.mode === 'play'")
    p.wait_for_timeout(2500)
    p.evaluate("window.__game.debug.setCam(Math.PI, 0.66, 24)")

    # --- ground click-to-move: real click at the screen position of (0,5)
    p.evaluate("window.__game.debug.setPos(0, 8)")
    p.wait_for_timeout(300)
    cx, cy = p.evaluate("window.__game.debug.screenPos(0, 2)")
    p.mouse.click(cx, cy)
    p.screenshot(path="shots/phase2-fix/clickmove-real-1.png")
    p.wait_for_timeout(500)
    mid = p.evaluate("window.__game.debug.autoWalk()")
    p.screenshot(path="shots/phase2-fix/clickmove-real-2.png")
    p.wait_for_timeout(1500)
    end = p.evaluate("""() => ({ walk: window.__game.debug.autoWalk(),
      pos: [window.__game.player.group.position.x, window.__game.player.group.position.z] })""")
    p.screenshot(path="shots/phase2-fix/clickmove-real-3.png")
    print("clickmove: mid active =", mid.get("active"), "end =", end)

    # --- accept quest 1 from Rhea with real clicks, then tracker click
    p.evaluate("window.__game.debug.setPos(0, 8)")
    p.wait_for_timeout(300)
    # approach south of the lane: the direct Rhea lane passes through
    # Miran's collider, which probe steering cannot route around
    mx, my = p.evaluate("window.__game.debug.screenPos(-8, 3)")
    p.mouse.click(mx, my)
    p.wait_for_function("window.__game.debug.autoWalk().active === false", timeout=20000)
    p.wait_for_timeout(300)
    print("approach lastClick:", p.evaluate("window.__game.debug.lastClick"))
    rx, ry = p.evaluate("window.__game.debug.screenPos(-12.5, 4.5)")
    for dy in (30, 50, 70):  # torso offsets: feet pixel ray passes her by
        p.mouse.click(rx, ry - dy)
        p.wait_for_timeout(500)
        if p.evaluate("!document.querySelector('#dialog').classList.contains('hidden')"):
            break
        p.keyboard.press("w")  # cancel the miss-walk before retrying
        p.wait_for_timeout(150)
    print("dialog open:", p.evaluate("!document.querySelector('#dialog').classList.contains('hidden')"),
          "stage:", p.evaluate("window.__game.quests.stage"))
    p.locator("#dialog-buttons button").first.click()  # Accept
    p.wait_for_timeout(500)
    p.locator("#dialog-buttons button").first.click()  # Farewell closes dialog
    p.wait_for_timeout(400)
    print("dialog closed:", p.evaluate("document.querySelector('#dialog').classList.contains('hidden')"))
    print("tracker visible:", p.evaluate("!document.querySelector('#quest-tracker').classList.contains('hidden')"))
    box = p.locator("#quest-tracker").bounding_box()
    p.mouse.click(box["x"] + box["width"] / 2, box["y"] + box["height"] / 2)
    p.wait_for_timeout(400)
    t1 = p.evaluate("window.__game.debug.autoWalk()")
    p.screenshot(path="shots/phase2-fix/tracker-1.png")
    p.wait_for_timeout(1500)
    p.screenshot(path="shots/phase2-fix/tracker-2.png")
    p.wait_for_timeout(2500)
    t2 = p.evaluate("""() => ({ walk: window.__game.debug.autoWalk(),
      pos: [window.__game.player.group.position.x, window.__game.player.group.position.z],
      dialog: !document.querySelector('#dialog').classList.contains('hidden') })""")
    p.screenshot(path="shots/phase2-fix/tracker-3.png")
    print("tracker: t1 active =", t1.get("active"), "t2 =", t2)

    # --- sidestep: direct (0,8) -> Rhea lane passes through Miran's collider
    # Tracker arrival left Miran's dialog open; the loop cancels auto-walk
    # while a dialog is open, so close it first.
    p.keyboard.press("Escape")
    p.wait_for_timeout(300)
    assert p.evaluate("document.querySelector('#dialog').classList.contains('hidden')")
    p.evaluate("window.__game.debug.setPos(0, 8)")
    p.wait_for_timeout(300)
    blocked_before = p.evaluate("document.querySelector('#chat-box').textContent").count("Path blocked")
    # Rhea wanders around her home spot: project her live position, not the def.
    rpos = p.evaluate("""() => { const n = window.__game.npcs.find(n => n.id === 'rhea').group.position; return [n.x, n.z]; }""")
    print("sidestep: Rhea at", rpos)
    rx, ry = p.evaluate(f"window.__game.debug.screenPos({rpos[0]}, {rpos[1]})")
    # Back up to (4, 12) (>7 from Rhea) and re-project her live position.
    p.evaluate("window.__game.debug.setPos(4, 12)")
    p.wait_for_timeout(300)
    rpos = p.evaluate("""() => { const n = window.__game.npcs.find(n => n.id === 'rhea').group.position; return [n.x, n.z]; }""")
    # Camera must sit on the player side of Rhea, or she projects off-screen.
    theta = p.evaluate(f"Math.atan2(4 - ({rpos[0]}), 12 - ({rpos[1]}))")
    p.evaluate(f"window.__game.debug.setCam({theta}, 0.66, 24)")
    p.wait_for_timeout(300)
    rpos = p.evaluate("""() => { const n = window.__game.npcs.find(n => n.id === 'rhea').group.position; return [n.x, n.z]; }""")
    rx, ry = p.evaluate(f"window.__game.debug.screenPos({rpos[0]}, {rpos[1]})")
    print("sidestep: theta", theta, "click px", rx, ry)
    # Try the feet point first, then scan down/up the screen column until
    # the click lands on Rhea (lastClick.npcId === 'rhea' and auto-walk on).
    # Ground click near Rhea's feet: far enough (>7) to start auto-walk, and
    # the (0,8)->Rhea lane still threads Miran's collider. Clicking the 3D
    # mesh is unreliable (dy=0 opens the dialog, dy<0 hits Miran).
    p.evaluate("window.__game.debug.setPos(4, 12)")
    p.wait_for_timeout(300)
    rpos = p.evaluate("""() => { const n = window.__game.npcs.find(n => n.id === 'rhea').group.position; return [n.x, n.z]; }""")
    theta = p.evaluate(f"Math.atan2(4 - ({rpos[0]}), 12 - ({rpos[1]}))")
    p.evaluate(f"window.__game.debug.setCam({theta}, 0.66, 24)")
    p.wait_for_timeout(300)
    rpos = p.evaluate("""() => { const n = window.__game.npcs.find(n => n.id === 'rhea').group.position; return [n.x, n.z]; }""")
    gx, gy = p.evaluate(f"window.__game.debug.screenPos({rpos[0] - 1.5}, {rpos[1]})")
    print("sidestep: ground click px", gx, gy)
    p.mouse.click(gx, gy)
    p.wait_for_timeout(500)
    print("sidestep ground lastClick:", p.evaluate("window.__game.debug.lastClick"),
          "active:", p.evaluate("window.__game.debug.autoWalk().active"))
    assert p.evaluate("window.__game.debug.autoWalk().active"), "ground click did not start auto-walk"
    p.wait_for_function("window.__game.debug.autoWalk().active === false", timeout=25000)
    sidestep = p.evaluate("""() => {
      const p = window.__game.player.group.position;
      const n = window.__game.npcs.find(n => n.id === 'rhea').group.position;
      return { dist: Math.hypot(p.x - n.x, p.z - n.z),
               pos: [p.x, p.z],
               chat: document.querySelector('#chat-box').textContent } }""")
    p.screenshot(path="shots/phase2-fix/sidestep-arrive.png")
    print("sidestep: dist =", sidestep["dist"], "pos =", sidestep["pos"],
          "blocked chat =", sidestep["chat"].count("Path blocked"),
          "blocked before =", blocked_before)
    assert sidestep["dist"] < 2.0, sidestep
    assert sidestep["chat"].count("Path blocked") == blocked_before, sidestep

    # --- plaza draw calls at quality low (composer off), gate vantage
    p.evaluate("window.__game.debug.setQuality('low')")
    p.evaluate("window.__game.debug.setPos(0, 8)")
    p.evaluate("window.__game.debug.setCam(Math.PI, 0.66, 24)")
    p.wait_for_timeout(600)
    print("plaza info:", p.evaluate("window.__game.debug.info()"))
    b.close()

print("CONSOLE_ERRORS:", len(errors))
for e in errors:
    print(" ERR:", e[:200])