import sys
from pathlib import Path
from playwright.sync_api import sync_playwright
BASE="http://127.0.0.1:8002/"; OUT=Path("shots/retest"); errors=[]
def shot(p,n): p.screenshot(path=str(OUT/f"{n}.png")); print("shot",n)
def create(p,cls,race,name):
    p.goto(BASE,wait_until="networkidle"); p.evaluate("localStorage.clear()"); p.reload(wait_until="networkidle")
    p.wait_for_selector("#title-screen:not(.hidden)"); p.click("#btn-new-game"); p.wait_for_selector("#create-screen:not(.hidden)")
    p.click(f'#class-row .pick-card[data-class="{cls}"]'); p.click(f'#race-row .pick-card[data-race="{race}"]')
    p.fill("#inp-name",name); p.click("#btn-start")
    p.wait_for_function("window.__game && window.__game.mode === 'play'"); p.wait_for_timeout(2500)
    p.evaluate("window.__game.debug.setCam(Math.PI,1.05,12)"); p.wait_for_timeout(400)
def place(p, mx, mz, px, pz, face=True):
    p.evaluate("""() => { const g=window.__game;
      const keep=g.monsters.mobs.find(m=>m.alive&&m.type==='slime')||g.monsters.mobs.find(m=>m.alive);
      if(!keep) return;
      for(const m of g.monsters.mobs){ if(m!==keep) m.group.position.set(px-(px-mx)*3,0,pz-(pz-mz)*3); }
      keep.group.position.set(mx,0,mz); keep.state='wander'; keep.attackCd=2.0;
      g.debug.setPos(px,pz);
      if(face) g.debug.face(mx,mz);
      for(const m of g.monsters.mobs) m.stunUntil=g.time+30;
    }""", ) if False else p.evaluate("""([mx,mz,px,pz,face]) => { const g=window.__game;
      const keep=g.monsters.mobs.find(m=>m.alive&&m.type==='slime')||g.monsters.mobs.find(m=>m.alive);
      if(!keep) return;
      for(const m of g.monsters.mobs){ if(m!==keep) m.group.position.set(px-(px-mx)*3,0,pz-(pz-mz)*3); }
      keep.group.position.set(mx,0,mz); keep.state='wander'; keep.attackCd=2.0;
      g.debug.setPos(px,pz);
      if(face) g.debug.face(mx,mz);
      for(const m of g.monsters.mobs) m.stunUntil=g.time+30;
    }""", [mx,mz,px,pz,face])
    p.wait_for_timeout(400)
    p.evaluate("window.__game.debug.setCam(Math.PI,1.05,12)"); p.wait_for_timeout(300)
def burst(p,pre,n=8,dt=160):
    for i in range(n): shot(p,f"{pre}-{i:02d}"); p.wait_for_timeout(dt)
with sync_playwright() as pw:
    b=pw.chromium.launch(args=["--use-gl=swiftshader","--no-sandbox"])
    p=b.new_page(viewport={"width":1280,"height":720})
    p.on("console",lambda m: errors.append(m.text) if m.type=="error" else None)
    p.on("pageerror",lambda e: errors.append(str(e)))
    # solo kill: longer, open ground south of town
    create(p,"fighter","human","SoloKill")
    place(p, 6,-28, 6,-25)
    p.keyboard.press("1"); p.wait_for_timeout(500); shot(p,"solo2-01")
    p.keyboard.press("1"); p.wait_for_timeout(500); shot(p,"solo2-02")
    p.keyboard.press("1"); p.wait_for_timeout(500); shot(p,"solo2-03")
    p.keyboard.press("1"); p.wait_for_timeout(500); shot(p,"solo2-04")
    p.keyboard.press("1"); p.wait_for_timeout(900); shot(p,"solo2-05-kill")
    print("SOLO2:", p.evaluate("window.__game.debug.state()"))
    # slow-mo fighter
    create(p,"fighter","human","SlowFighter2"); p.evaluate("window.__game.debug.setTimescale(0.25)")
    place(p, 6,-28, 6,-25); p.keyboard.press("1"); burst(p,"open-slash")
    place(p, 6,-28, 6,-25); p.keyboard.press("2"); burst(p,"open-whirl")
    place(p, 6,-28, 6,-25); p.keyboard.press("3"); burst(p,"open-charge")
    place(p, 6,-28, 6,-25); p.keyboard.press("4"); burst(p,"open-earthbreak")
    # rogue
    create(p,"rogue","human","SlowRogue2"); p.evaluate("window.__game.debug.setTimescale(0.25)")
    place(p, 6,-28, 6,-25); p.keyboard.press("2"); burst(p,"open-dash")
    place(p, 6,-28, 6,-25); p.keyboard.press("4"); burst(p,"open-shadowstep")
    place(p, 6,-28, 6,-25); p.keyboard.press("3"); burst(p,"open-mark")
    # mage mend
    create(p,"mage","human","SlowMage2"); p.evaluate("window.__game.debug.setTimescale(0.25)")
    place(p, 6,-28, 6,-25); p.keyboard.press("2"); burst(p,"open-mend")
    b.close()
print("CONSOLE_ERRORS:",len(errors)); [print(" ERR:",e[:200]) for e in errors]
