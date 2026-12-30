// npc.js — the town's named NPCs: appearance, floating labels, "!" quest
// markers, idle animation, and dialog content driven by quest/level state.
// All names and lines are original to this project.

import * as THREE from 'three';
import { makeNameplate } from './player.js';
import { createKayKitRig } from './kaykit.js';

export const NPC_DEFS = [
  {
    id: 'miran', name: 'Elder Miran', x: -6.5, z: 7, yaw: 0.6,
    model: 'mage', scale: 1.35, race: 'human', prop: 'hat',
  },
  {
    id: 'dohan', name: 'Captain Dohan', x: -9, z: -3, yaw: 2.2,
    model: 'barbarian', scale: 1.65, race: 'majin', prop: 'beard',
  },
  {
    id: 'elowen', name: 'Scholar Elowen', x: 11.5, z: 1.5, yaw: -1.44,
    model: 'mage', scale: 1.3, race: 'elf', prop: 'glasses',
  },
  {
    id: 'rhea', name: 'Guildmaster Rhea', x: -12.5, z: 4.5, yaw: 1.92,
    model: 'knight', scale: 1.45, race: 'human', prop: 'sign',
  },
  {
    id: 'marina', name: 'Marina', x: 28, z: 1.5, yaw: -1.6,
    model: 'rogue_hooded', scale: 1.2, race: 'elf', prop: 'fishinghat',
  },
];

export async function createNpcs(game, world) {
  const npcs = [];
  for (const def of NPC_DEFS) {
    const rig = await createKayKitRig({
      className: def.model, race: def.race, scale: def.scale,
      hideWeapons: true, npcProp: def.prop,
    });
    const group = rig.group;
    group.position.set(def.x, 0, def.z);
    group.rotation.y = def.yaw;
    game.scene.add(group);

    const label = makeNameplate(def.name, '#fffbe8');
    label.position.y = 3.2; // clear of hats and hair
    group.add(label);

    const marker = makeMarker();
    marker.position.y = 3.7;
    marker.visible = false;
    group.add(marker);

    // soft collider that follows the NPC while it wanders its route
    const col = world.addCollider({ type: 'circle', x: def.x, z: def.z, r: 0.6 });

    npcs.push({
      id: def.id, def, group, label, marker, col, rig,
      phase: Math.random() * Math.PI * 2,
      walkPhase: 0,
      pauseT: 0,
      retargetIn: 2 + Math.random() * 3,
      target: { x: def.x, z: def.z },
      moving: false,

      update(dt, t) {
        const talking = game.activeNpc === this.id && game.dialogOpen;
        if (talking) {
          // turn to face the player and gesture while speaking
          const p = game.player.group.position;
          const targetYaw = Math.atan2(p.x - group.position.x, p.z - group.position.z);
          let dy = targetYaw - group.rotation.y;
          while (dy > Math.PI) dy -= Math.PI * 2;
          while (dy < -Math.PI) dy += Math.PI * 2;
          group.rotation.y += dy * Math.min(1, dt * 8);
          this.moving = false;
        } else if (this.pauseT > 0) {
          this.pauseT -= dt;
          this.moving = false;
        } else {
          this.retargetIn -= dt;
          if (this.retargetIn <= 0) {
            this.retargetIn = 4 + Math.random() * 5;
            // short route: a couple of metres around the home spot
            const a = Math.random() * Math.PI * 2;
            const r = 1.2 + Math.random() * 1.6;
            this.target = { x: def.x + Math.cos(a) * r, z: def.z + Math.sin(a) * r };
            this.pauseT = 0;
          }
          const dx = this.target.x - group.position.x;
          const dz = this.target.z - group.position.z;
          const d = Math.hypot(dx, dz);
          if (d < 0.25) {
            this.pauseT = 1.5 + Math.random() * 2.5;
            this.moving = false;
          } else {
            const step = 1.1 * dt;
            const nx = group.position.x + (dx / d) * step;
            const nz = group.position.z + (dz / d) * step;
            // ignore the NPC's own follow-collider: it sits under its feet,
            // so isWalkable(nx, nz) would always reject the step
            const sx = col.x, sz = col.z;
            col.x = 1e9; col.z = 1e9; // park it far away for the test only
            const free = world.isWalkable(nx, nz);
            col.x = sx; col.z = sz;
            if (free) {
              group.position.x = nx;
              group.position.z = nz;
              this.moving = true;
              const targetYaw = Math.atan2(dx, dz);
              let dy = targetYaw - group.rotation.y;
              while (dy > Math.PI) dy -= Math.PI * 2;
              while (dy < -Math.PI) dy += Math.PI * 2;
              group.rotation.y += dy * Math.min(1, dt * 8);
            } else {
              this.retargetIn = 0; // blocked: pick a new point next frame
            }
          }
        }
        if (this.moving) this.walkPhase += dt * 7;
        col.x = group.position.x;
        col.z = group.position.z;
        if (this.rig) {
          if (talking) this.rig.playClip('Interact', { loop: false, fade: 0.1 });
          this.rig.update(dt, { moving: this.moving, grounded: true, speed: this.moving ? 1.1 : 0 });
        }
        marker.position.y = 3.7 + Math.sin(t * 3 + this.phase) * 0.1;
        marker.visible = hasMarker(this.id, game);
      },
    });
  }
  return npcs;
}

function makeMarker() {
  const canvas = document.createElement('canvas');
  canvas.width = 64; canvas.height = 96;
  const ctx = canvas.getContext('2d');
  ctx.font = 'bold 72px "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 10;
  ctx.strokeStyle = '#7a4a10';
  ctx.strokeText('!', 32, 48);
  ctx.fillStyle = '#ffd94a';
  ctx.fillText('!', 32, 48);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
  sprite.scale.set(0.55, 0.82, 1);
  return sprite;
}

// Which NPCs currently show a "!" (actionable quest/advancement step)?
export function hasMarker(npcId, game) {
  const q = game.quests;
  if (npcId === 'rhea') {
    if (!q.chainDone && q.stage === 0) return true;   // offers Q1
    if (q.stage === 3) return true;                    // Q3 turn-in
    if (game.player.level >= 5 && !game.player.job) return true; // advancement
    return false;
  }
  if (npcId === 'miran') {
    if (q.stage === 1) return true;                    // Q1 turn-in
    if (q.stage === 2 && q.kills >= 5) return true;    // Q2 turn-in
    return false;
  }
  return false;
}

// Dialog content per NPC, driven by current game state.
// Buttons carry actions consumed by main.handleDialogAction().
export function getDialog(npcId, game) {
  const q = game.quests;
  const def = NPC_DEFS.find((d) => d.id === npcId);
  const name = def.name;
  const close = { label: 'Farewell', action: 'close' };

  switch (npcId) {
    case 'miran': {
      if (q.stage === 1) {
        return {
          name, text: "So you're the new Voyager Rhea told me about! The harbor breathes easier already.\nHere — take this and keep going. The slimes in the north fields are the next trouble; cull five of the green ones.",
          buttons: [
            { label: 'Complete "A Stranger at the Wharf"', action: 'complete', data: 'q1' },
            close,
          ],
        };
      }
      if (q.stage === 2) {
        if (q.kills >= 5) {
          return {
            name, text: "Five slimes popped? You made an elder proud! The Guild will want your report — Guildmaster Rhea keeps the ledgers. Go on, let her mark it down.",
            buttons: [
              { label: 'Complete "Slime Trouble"', action: 'complete', data: 'q2' },
              close,
            ],
          };
        }
        return {
          name, text: `The north-field slimes still roam. You have popped ${q.kills} of the 5 needed. The grass paths north of the plaza lead right to them.`,
          buttons: [close],
        };
      }
      if (q.stage === 3) {
        return { name, text: "Your report belongs to Guildmaster Rhea, dear. She stands by the cape-and-coin stall.", buttons: [close] };
      }
      if (q.chainDone) {
        return { name, text: "The harbor is bright again, thanks to you. Rest easy, Voyager — the lamp-glow is kinder with you around.", buttons: [close] };
      }
      return { name, text: "Welcome to Luna Harbor, young Voyager. Guildmaster Rhea has work for you, if you're seeking it. She stands near the west lamps.", buttons: [close] };
    }

    case 'rhea': {
      if (!q.chainDone && q.stage === 0) {
        return {
          name, text: "Hah! Fresh boots on the docks. I'm Rhea, guildmaster of this harbor branch. There's an elder I want you to meet first — Elder Miran, by the west lamps. Go on, introduce yourself.",
          buttons: [
            { label: 'Accept "A Stranger at the Wharf"', action: 'accept', data: 'q1' },
            { label: 'Not yet', action: 'close' },
          ],
        };
      }
      if (q.stage === 3) {
        return {
          name, text: "Word has spread — the slime trouble is ended! Let me ink your name in the guild ledger. This one's on the house.",
          buttons: [
            { label: 'Complete "Report to the Guild"', action: 'complete', data: 'q3' },
            close,
          ],
        };
      }
      if (game.player.level >= 5 && !game.player.job) {
        return {
          name, text: "Level five already? The guild can forge your path forward — pick a calling and I'll sharpen it. Choose well, Voyager.",
          buttons: [
            { label: 'Advance my job', action: 'openjob' },
            close,
          ],
        };
      }
      if (q.chainDone) {
        return { name, text: "A ledger name to trust. Come back anytime — the guild's door opens to heroes. (Perhaps the harbor has more work for you soon…)", buttons: [close] };
      }
      return { name, text: "Miran will square you up first. Then the ledgers, then the sea. Patience, Voyager.", buttons: [close] };
    }

    case 'dohan':
      return {
        name, text: "Captain Dohan, harbor watch. Slimes hit in waves — let one come to you, spin among them, and never trade blows while your guard is up. Boots first, blade second. That's all the wisdom I have.",
        buttons: [close],
      };

    case 'elowen':
      return {
        name, text: "I study the tides and the small green invaders. Five of them pop in a afternoon, they say. The northern fields beyond the plaza fence are their pasture. Come see the harbor lights at dusk — I pin their migrations to the board.",
        buttons: [close],
      };

    case 'marina': {
      const p = game.player;
      const poor = (cost) => p.gold < cost;
      return {
        name,
        text: "Coins for cures, friend. Health draught 30g, mana vial 25g — drink with Q and E. And if your purse runs deep: a whetstone that bites harder (+2 ATK), or a gull-cloak that turns blows (+4 DEF). Once apiece.",
        buttons: [
          { label: `Buy Health Potion — 30g (have ${p.potions.health})`, action: 'buy', data: 'hpPot', disabled: poor(30) },
          { label: `Buy Mana Potion — 25g (have ${p.potions.mana})`, action: 'buy', data: 'mpPot', disabled: poor(25) },
          p.equip.whetstone
            ? { label: 'Whetstone — owned', action: 'close', disabled: true }
            : { label: 'Buy Whetstone (+2 ATK) — 120g', action: 'buy', data: 'whetstone', disabled: poor(120) },
          p.equip.cloak
            ? { label: 'Gull Cloak — owned', action: 'close', disabled: true }
            : { label: 'Buy Gull Cloak (+4 DEF) — 120g', action: 'buy', data: 'cloak', disabled: poor(120) },
          close,
        ],
      };
    }
  }
  return { name, text: '…', buttons: [close] };
}