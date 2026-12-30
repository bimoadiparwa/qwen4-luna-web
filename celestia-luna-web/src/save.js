// save.js — localStorage persistence with explicit version migration.
// One save slot; the whole run state lives in a plain JSON object.

export const SAVE_KEY = 'celestia-luna-web:save';
export const SAVE_VERSION = 1;

export function loadSave() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw);
    return migrate(data);
  } catch (e) {
    console.warn('save: could not load', e);
    return null;
  }
}

export function writeSave(data) {
  try {
    data.version = SAVE_VERSION;
    data.savedAt = Date.now();
    localStorage.setItem(SAVE_KEY, JSON.stringify(data));
  } catch (e) {
    console.warn('save: could not write', e);
  }
}

export function clearSave() {
  try { localStorage.removeItem(SAVE_KEY); } catch (e) { /* private mode etc. */ }
}

// Migrate older save shapes forward. Each step is additive; unknown future
// versions are rejected so we never silently corrupt a newer save.
function migrate(data) {
  if (!data || typeof data !== 'object') return null;
  if (data.version > SAVE_VERSION) {
    console.warn('save: version newer than game, ignoring');
    return null;
  }
  // v0 (pre-release shape) -> v1: nothing shipped with v0 yet, but keep the
  // hook honest: fill anything missing with defaults.
  const defaults = {
    name: 'Hero', race: 'human', className: 'fighter',
    hair: '#6b4a2b', outfit: '#4a7bb0',
    level: 1, exp: 0, gold: 0,
    questStage: 0, questKills: 0, chainDone: false, job: null,
    potions: { health: 0, mana: 0 },
    equip: { whetstone: false, cloak: false },
    pos: { x: 0, z: 8 },
    settings: { shadows: true, sound: true, damageNumbers: true, music: true },
  };
  for (const k of Object.keys(defaults)) {
    if (data[k] === undefined) data[k] = defaults[k];
  }
  // deep-fill nested shapes: a partial object (older or hand-edited save)
  // must not leak undefined counts into the HUD
  for (const k of ['potions', 'equip', 'settings']) {
    if (data[k] === null || typeof data[k] !== 'object') data[k] = { ...defaults[k] };
    else for (const sk of Object.keys(defaults[k])) {
      if (data[k][sk] === undefined) data[k][sk] = defaults[k][sk];
    }
  }
  if (!data.pos || typeof data.pos.x !== 'number') data.pos = { ...defaults.pos };
  return data;
}

// Build the persistent snapshot from live game state.
export function snapshot(game) {
  return {
    name: game.player.name,
    race: game.player.race,
    className: game.player.className,
    job: game.player.job,
    hair: game.player.hairColor,
    outfit: game.player.outfitColor,
    level: game.player.level,
    exp: game.player.exp,
    gold: game.player.gold,
    potions: { ...game.player.potions },
    equip: { ...game.player.equip },
    questStage: game.quests.stage,
    questKills: game.quests.kills,
    chainDone: game.quests.chainDone,
    pos: { x: game.player.group.position.x, z: game.player.group.position.z },
  };
}