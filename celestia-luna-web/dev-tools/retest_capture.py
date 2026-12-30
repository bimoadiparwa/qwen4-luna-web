"""Blocker-4 evidence: solo slime kill + pack fight at real timescale,
then slow-mo captures (debug.setTimescale(0.25)) of every short skill
effect from the default gameplay camera. Debug hooks place/face only;
casts and movement are real key presses."""
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

BASE = "http://127.0.0.1:8002/"
OUT = Path("shots/retest"); OUT.mkdir(parents=True, exist_ok=True)
errors = []

def shot(page, name):
    page.screenshot(path=str(OUT / f"{name}.png")); print("shot", name)

def create(page, cls, race, name, url=BASE):
    page.goto(url, wait_until="networkidle")
    page.evaluate("localStorage.clear()")
    page.reload(wait_until="networkidle")
    page.wait_for_selector("#title-screen:not(.hidden)")
    page.click("#btn-new-game")
    page.wait_for_selector("#create-screen:not(.hidden)")
    page.click(f'#class-row .pick-card[data-class="{cls}"]')
    page.click(f'#race-row .pick-card[data-race="{race}"]')
    page.fill("#inp-name", name)
    page.click("#btn-start")
    page.wait_for_function("window.__game && window.__game.mode === 'play'")
    page.wait_for_timeout(2500)
    page.evaluate("window.__game.debug.setCam(Math.PI, 1.05, 12)")
    page.wait_for_timeout(400)

def lone_mob(page, dx=2.5, dz=2.5):
    """One live slime, others parked far behind; player faces it."""
    return page.evaluate(f"""() => {{
      const g = window.__game;
      const alive = g.monsters.mobs.filter(m => m.alive);
      if (!alive.length) return null;
      const keep = alive[0];
      const p = g.player.group.position;
      const tx = keep.group.position.x + {dx}, tz = keep.group.position.z + {dz};
      for (const m of alive) if (m !== keep) m.group.position.set(p.x - (p.x - tx) * 2.5, 0, p.z - (p.z - tz) * 2.5);
      keep.group.position.set(tx, 0, tz);
      keep.state = 'wander'; keep.attackCd = 1.2;
      g.debug.setPos(tx, tz + 2.2);  // stand 2.2 south of the slime (attackR 1.7, aggro 4.5)
      g.debug.face(tx, tz);
      return {{x: tx, z: tz}}; }}""")

def slow(page, prefix, n=10, dt=180):
    for i in range(n):
        shot(page, f"{prefix}-{i:02d}"); page.wait_for_timeout(dt)

def main():
    with sync_playwright() as pw:
        b = pw.chromium.launch(args=["--use-gl=swiftshader", "--no-sandbox"])
        page = b.new_page(viewport={"width": 1280, "height": 720})
        page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
        page.on("pageerror", lambda e: errors.append(str(e)))
        try:
            # ---------- solo kill (real speed, Fighter) ----------
            create(page, "fighter", "human", "SoloFighter")
            lone_mob(page)
            # step forward into attack range with real WASD (theta=pi: W moves +z)
            page.keyboard.down("w"); page.wait_for_timeout(700); page.keyboard.up("w")
            page.wait_for_timeout(300)
            shot(page, "solo-01-approach")
            for k in range(4):
                page.keyboard.press("1")  # Slash
                page.wait_for_timeout(450)
                shot(page, f"solo-02-slash-{k}")
                page.keyboard.press(" ")  # step back via jump? no: small walk
                page.keyboard.down("s"); page.wait_for_timeout(250); page.keyboard.up("s")
                page.wait_for_timeout(300)
            page.wait_for_timeout(800)
            shot(page, "solo-03-after")
            st = page.evaluate("window.__game.debug.state()")
            print("SOLO state:", st)
            # ---------- pack fight: 3 slimes around player ----------
            page.evaluate("""() => { const g = window.__game;
              const sl = g.monsters.mobs.filter(m => m.alive && m.type === 'slime').slice(0, 3);
              const p = g.player.group.position;
              sl.forEach((m, i) => { const a = i * 2.1; m.group.position.set(p.x + Math.cos(a)*2.4, 0, p.z + Math.sin(a)*2.4); m.state = 'chase'; m.attackCd = 0.4; }); }""")
            page.wait_for_timeout(600)
            shot(page, "pack-01-contact")
            for k in range(3):
                page.keyboard.press("2")  # Whirl
                page.wait_for_timeout(500)
                shot(page, f"pack-02-whirl-{k}")
                page.wait_for_timeout(1500)
            st = page.evaluate("window.__game.debug.state()")
            print("PACK state:", st)
            shot(page, "pack-03-survived")
            # ---------- slow-mo: Fighter skills ----------
            create(page, "fighter", "human", "SlowFighter")
            page.evaluate("window.__game.debug.setTimescale(0.25)")
            lone_mob(page)
            page.keyboard.press("1"); slow(page, "slow-slash", 8)
            page.wait_for_timeout(300)
            page.keyboard.press("2"); slow(page, "slow-whirl", 8)
            page.wait_for_timeout(300)
            page.keyboard.press("3"); slow(page, "slow-charge", 8)
            page.wait_for_timeout(300)
            page.keyboard.press("4"); slow(page, "slow-earthbreak", 8)
            # ---------- slow-mo: Rogue skills ----------
            create(page, "rogue", "human", "SlowRogue")
            page.evaluate("window.__game.debug.setTimescale(0.25)")
            lone_mob(page)
            page.keyboard.press("1"); slow(page, "slow-thrust", 8)
            page.wait_for_timeout(300)
            page.keyboard.press("2"); slow(page, "slow-dash", 8)
            page.wait_for_timeout(300)
            page.keyboard.press("3"); slow(page, "slow-mark", 8)
            page.wait_for_timeout(300)
            page.keyboard.press("4"); slow(page, "slow-shadowstep", 8)
            # ---------- slow-mo: Mage skills ----------
            create(page, "mage", "human", "SlowMage")
            page.evaluate("window.__game.debug.setTimescale(0.25)")
            lone_mob(page, 5, 5)
            page.keyboard.press("1"); slow(page, "slow-fireball", 12)
            page.wait_for_timeout(300)
            lone_mob(page, 2.5, 2.5)
            page.keyboard.press("3"); slow(page, "slow-spark", 10)
            page.wait_for_timeout(300)
            page.keyboard.press("2"); slow(page, "slow-mend", 8)
            page.wait_for_timeout(300)
            page.keyboard.press("4"); slow(page, "slow-nova", 8)
            # level-up pillar (normal speed is fine; capture early frames)
            page.evaluate("window.__game.debug.giveExp(500)")
            for i in range(4):
                shot(page, f"slow-levelup-{i:02d}"); page.wait_for_timeout(250)
            print("info:", page.evaluate("window.__game.debug.info()"))
        finally:
            b.close()
    print("CONSOLE_ERRORS:", len(errors))
    for e in errors: print("  ERR:", e[:300])
    print("shots:", len(list(OUT.glob("*.png"))))

if __name__ == "__main__":
    sys.exit(main() or 0)
