from playwright.sync_api import sync_playwright
errors=[]
with sync_playwright() as pw:
    b=pw.chromium.launch(args=["--use-gl=swiftshader","--no-sandbox"])
    p=b.new_page(viewport={"width":1280,"height":720})
    p.on("console",lambda m: errors.append(m.text) if m.type=="error" else None)
    p.on("pageerror",lambda e: errors.append(str(e)))
    p.goto("http://127.0.0.1:8002/",wait_until="networkidle"); p.evaluate("localStorage.clear()"); p.reload(wait_until="networkidle")
    p.wait_for_selector("#title-screen:not(.hidden)"); p.click("#btn-new-game"); p.wait_for_selector("#create-screen:not(.hidden)")
    p.click('#class-row .pick-card[data-class="fighter"]'); p.fill("#inp-name","SoloKill2"); p.click("#btn-start")
    p.wait_for_function("window.__game && window.__game.mode === 'play'"); p.wait_for_timeout(2500)
    p.evaluate("window.__game.debug.setCam(Math.PI,1.05,12)"); p.wait_for_timeout(400)
    # open ground far south, slime at (6,-30), player at (6,-27.8) facing north (-z)
    p.evaluate("""() => { const g=window.__game;
      const keep=g.monsters.mobs.find(m=>m.alive&&m.type==='slime');
      for(const m of g.monsters.mobs){ if(m!==keep){ m.group.position.set(40,0,40); m.stunUntil=g.time+60; } }
      keep.group.position.set(6,0,-30); keep.state='wander'; keep.attackCd=2.0; keep.stunUntil=0;
      g.debug.setPos(6,-27.8); g.debug.face(6,-30);
    }""")
    p.wait_for_timeout(500); p.evaluate("window.__game.debug.setCam(Math.PI,1.05,12)"); p.wait_for_timeout(400)
    p.screenshot(path="shots/retest/solo3-01-before.png")
    print("before:", p.evaluate("""() => { const g=window.__game; const m=g.monsters.mobs.find(m=>m.alive&&m.type==='slime');
      return {mobHp:m.hp, mobPos:[m.group.position.x,m.group.position.z], player: g.debug.state()}; }"""))
    for k in range(7):
        p.keyboard.press("1"); p.wait_for_timeout(500)
        p.screenshot(path=f"shots/retest/solo3-0{k+2}.png")
        hp=p.evaluate("window.__game.debug.state().hp")
        print(f"hit {k+1} playerHp={hp}")
    p.wait_for_timeout(1000)
    print("after:", p.evaluate("""() => { const g=window.__game; const m=g.monsters.mobs.find(m=>m.alive&&m.type==='slime');
      return {mobAlive:m.alive, mobHp:m.hp, state: g.debug.state()}; }"""))
    p.screenshot(path="shots/retest/solo3-08-after.png")
    b.close()
print("CONSOLE_ERRORS:",len(errors)); [print(" ERR:",e[:200]) for e in errors]
