"""Independent VFX gate re-check. Default gameplay camera only (theta=pi,
phi=1.05, dist=12). Normal play: real WASD + real key casts; debug.face used
only to aim the intended target (same as regression), setPos only to stand
beside a mob. Bursts sampled at 110ms so flight/impact frames exist."""
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

BASE = "http://127.0.0.1:8002/"
OUT = Path("shots/independent-v3"); OUT.mkdir(parents=True, exist_ok=True)
errors = []

def shot(page, name):
    page.screenshot(path=str(OUT / f"{name}.png")); print("shot", name)

def burst(page, prefix, n, dt):
    for i in range(n):
        shot(page, f"{prefix}-{i:02d}"); page.wait_for_timeout(dt)

def create(page, cls, race, name):
    page.goto(BASE, wait_until="networkidle")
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

def metrics(page, label):
    d = page.evaluate("""() => { const g=window.__game;
      return { info: g.debug.info(), quarks: g.fx._quarks(),
        pointLights: (()=>{let n=0; g.scene.traverse(o=>{if(o.isPointLight&&o.visible&&o.intensity>0)n++}); return n})() }; }""")
    print(label, d); return d

def aim_at_mob(page, dx=2.5, dz=2.5):
    return page.evaluate(f"""() => {{ const g=window.__game; const m=g.monsters.mobs.find(m=>m.alive);
      if(!m) return null; g.debug.setPos(m.group.position.x+{dx}, m.group.position.z+{dz});
      g.debug.face(m.group.position.x, m.group.position.z); return {{x:m.group.position.x, z:m.group.position.z}}; }}""")

def main():
    with sync_playwright() as pw:
        b = pw.chromium.launch(args=["--use-gl=swiftshader", "--no-sandbox"])
        page = b.new_page(viewport={"width": 1280, "height": 720})
        page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
        page.on("pageerror", lambda e: errors.append(str(e)))
        try:
            # 0. Bloom on/off comparison, same spot
            create(page, "fighter", "human", "BloomCheck")
            page.evaluate("window.__game.debug.setQuality('high')"); page.wait_for_timeout(600)
            shot(page, "00-bloom-high")
            page.evaluate("window.__game.debug.setQuality('medium')"); page.wait_for_timeout(600)
            shot(page, "01-bloom-off")
            metrics(page, "bloom-off plaza")
            # 1. Fighter: Slash / Whirl / level-up
            aim_at_mob(page)
            page.keyboard.press("1"); burst(page, "10-slash", 5, 130); metrics(page, "slash")
            page.wait_for_timeout(200)
            aim_at_mob(page)
            page.keyboard.press("2"); burst(page, "11-whirl", 5, 130); metrics(page, "whirl")
            page.wait_for_timeout(200)
            page.evaluate("window.__game.debug.giveExp(500)"); burst(page, "12-levelup", 6, 200)
            # 2. Mage: Fireball flight+impact, Spark bolt, Mend, Nova
            create(page, "mage", "majin", "MageVfx")
            aim_at_mob(page, -5, -5)
            page.keyboard.press("1"); burst(page, "20-fireball", 12, 110); metrics(page, "fireball")
            page.wait_for_timeout(300)
            aim_at_mob(page, 2.5, 2.5)
            page.keyboard.press("3"); burst(page, "21-spark", 8, 110); metrics(page, "spark")
            page.wait_for_timeout(300)
            page.keyboard.press("2"); burst(page, "22-mend", 5, 160); metrics(page, "mend")
            page.wait_for_timeout(300)
            aim_at_mob(page, 2.5, 2.5)
            page.keyboard.press("4"); burst(page, "23-nova", 5, 140); metrics(page, "nova")
            # 3. Occlusion
            create(page, "fighter", "human", "Occl2")
            page.evaluate("window.__game.debug.setPos(-14, 10)"); page.wait_for_timeout(300)
            page.keyboard.down("w"); page.wait_for_timeout(1800); page.keyboard.up("w")
            shot(page, "30-occlusion-house")
            page.wait_for_timeout(300); shot(page, "31-occlusion-house2")
            page.keyboard.down("a"); page.wait_for_timeout(1200); page.keyboard.up("a")
            shot(page, "32-occlusion-side")
        finally:
            b.close()
    print("CONSOLE_ERRORS:", len(errors))
    for e in errors: print("  ERR:", e[:300])
    print("shots:", len(list(OUT.glob("*.png"))))

if __name__ == "__main__":
    sys.exit(main() or 0)
