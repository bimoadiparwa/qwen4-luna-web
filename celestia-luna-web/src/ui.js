// ui.js — all DOM interface: HUD bars, hotbar with cooldown overlays,
// canvas minimap, chat log, toasts, NPC dialog, quest tracker, job and
// settings modals, title and character-creation screens.

import { RACES, CLASSES, JOB_NAMES, computeStats, expForLevel } from './player.js';
import { SKILL_DEFS, JOB_SKILL } from './combat.js';

// KayKit models use a single embedded texture atlas (no per-part tinting),
// so hair/outfit recolor is intentionally not offered: the class model
// determines the look. Saved hair/outfit fields are kept for compat only.
const HAIR_COLORS = ['#6b4a2b'];
const OUTFIT_COLORS = ['#4a7bb0'];

export function createUI(game) {
  const $ = (id) => document.getElementById(id);
  const els = {
    title: $('title-screen'), create: $('create-screen'), hud: $('hud'),
    btnNew: $('btn-new-game'), btnContinue: $('btn-continue'),
    inpName: $('inp-name'), raceRow: $('race-row'), classRow: $('class-row'),
    hairRow: $('hair-row'), outfitRow: $('outfit-row'),
    raceBonus: $('race-bonus'), classBonus: $('class-bonus'), statPreview: $('stat-preview'),
    btnBack: $('btn-back-title'), btnStart: $('btn-start'),
    hudName: $('hud-name'), hudLevel: $('hud-level'), hudJob: $('hud-job'),
    hpFill: $('hp-fill'), hpText: $('hp-text'), mpFill: $('mp-fill'), mpText: $('mp-text'),
    expFill: $('exp-fill'), expText: $('exp-text'), goldText: $('gold-text'),
    minimap: $('minimap'), questTracker: $('quest-tracker'),
    qtTitle: $('qt-title'), qtObj: $('qt-obj'), qtProgress: $('qt-progress'),
    chatLog: $('chat-log'), hotbar: $('hotbar'), toasts: $('toasts'),
    dialog: $('dialog'), dialogName: $('dialog-name'), dialogText: $('dialog-text'), dialogButtons: $('dialog-buttons'),
    jobModal: $('job-modal'), jobBlurb: $('job-blurb'), jobChoices: $('job-choices'),
    settingsModal: $('settings-modal'), btnSettings: $('btn-settings'),
    setShadows: $('set-shadows'), setSound: $('set-sound'), setNums: $('set-nums'),
    setMusic: $('set-music'),
    setQuality: $('set-quality'),
    btnCloseSettings: $('btn-close-settings'), btnResetSave: $('btn-reset-save'),
    chatInput: $('chat-input'),
    talkPrompt: $('talk-prompt'),
  };

  const create = { race: 'human', className: 'fighter', hair: HAIR_COLORS[0], outfit: OUTFIT_COLORS[0], name: 'Hero' };
  let onChange = () => {}; // main.js subscribes to refresh the 3D preview
  // every form change refreshes the stat text AND asks main to rebuild the preview
  const notify = () => { refreshCreateInfo(); onChange(); };

  // ---------- title screen ----------
  els.btnNew.addEventListener('click', () => game.startNew());
  els.btnContinue.addEventListener('click', () => game.continueGame());

  function setContinueEnabled(on) { els.btnContinue.disabled = !on; }

  // Hair/outfit recolor is not supported on KayKit models (single atlas).
  // The rows are replaced with a note so nothing is faked.
  for (const row of [els.hairRow, els.outfitRow]) {
    if (row) row.innerHTML = '<em style="color:#a89a7a;font-size:12px">Fixed by class &amp; race — KayKit models use a single texture atlas, so hair/outfit colors cannot be recolored.</em>';
  }

  function buildPickCards(row, key, values) {
    row.querySelectorAll('.pick-card').forEach((card) => {
      const v = card.dataset[key === 'race' ? 'race' : 'class'];
      if (create[key === 'race' ? 'race' : 'className'] === v) card.classList.add('selected');
      card.addEventListener('click', () => {
        create[key === 'race' ? 'race' : 'className'] = v;
        row.querySelectorAll('.pick-card').forEach((c) => c.classList.remove('selected'));
        card.classList.add('selected');
        notify();
      });
    });
  }
  buildPickCards(els.raceRow, 'race');
  buildPickCards(els.classRow, 'class');

  els.inpName.addEventListener('input', () => {
    create.name = els.inpName.value.trim() || 'Hero';
    notify();
  });

  function refreshCreateInfo() {
    els.raceBonus.textContent = RACES[create.race].blurb;
    els.classBonus.textContent = CLASSES[create.className].blurb;
    const s = computeStats(create.race, create.className, 1, null);
    els.statPreview.innerHTML =
      `HP ${s.maxHp} · MP ${s.maxMp} · ATK ${s.atk} · DEF ${s.def} · SPD ${s.spd.toFixed(1)}<br>` +
      `Crit ${s.crit}% · Dodge ${s.dodge}%${create.name ? ` · "${create.name}"` : ''}`;
  }
  refreshCreateInfo();

  els.btnBack.addEventListener('click', () => game.showTitle());
  els.btnStart.addEventListener('click', () => {
    create.name = els.inpName.value.trim() || 'Hero';
    game.startCreate(create);
  });

  // ---------- screens ----------
  function showScreen(name) {
    els.title.classList.toggle('hidden', name !== 'title');
    els.create.classList.toggle('hidden', name !== 'create');
    els.hud.classList.toggle('hidden', name !== 'hud');
  }

  // ---------- HUD ----------
  function refreshHud() {
    const p = game.player;
    if (!p) return;
    const s = p.stats;
    els.hudName.textContent = p.name;
    els.hudLevel.textContent = `Lv ${p.level}`;
    els.hudJob.textContent = p.job ? JOB_NAMES[p.job] : '';
    els.hpFill.style.width = `${Math.max(0, (s.hp / s.maxHp) * 100)}%`;
    els.hpText.textContent = `${Math.ceil(s.hp)} / ${s.maxHp}`;
    els.mpFill.style.width = `${Math.max(0, (s.mp / s.maxMp) * 100)}%`;
    els.mpText.textContent = `${Math.floor(s.mp)} / ${s.maxMp}`;
    const need = expForLevel(p.level);
    els.expFill.style.width = `${Math.min(100, (p.exp / need) * 100)}%`;
    els.expText.textContent = `EXP ${p.exp} / ${need}`;
    els.goldText.textContent = p.gold;
  }

  // ---------- hotbar ----------
  // cached slot refs so updateHotbar does no DOM queries per frame
  let hotbarSkill = []; // { cd, cdText, skill }
  let hotbarPotion = []; // { slot, count }
  function buildHotbar() {
    els.hotbar.innerHTML = '';
    hotbarSkill = [];
    hotbarPotion = [];
    const slots = game.combat.slots();
    slots.forEach((skillId, i) => {
      const slot = document.createElement('div');
      slot.className = 'slot' + (skillId ? '' : ' locked');
      const key = document.createElement('span');
      key.className = 'key';
      key.textContent = String(i + 1);
      slot.appendChild(key);
      if (skillId) {
        const def = SKILL_DEFS[skillId];
        const wrap = document.createElement('div');
        wrap.className = 'ico-wrap';
        const ico = document.createElement('div');
        ico.className = `ico ${def.icon}`;
        wrap.appendChild(ico);
        slot.appendChild(wrap);
        const mana = document.createElement('span');
        mana.className = 'mana';
        mana.textContent = def.mp;
        slot.appendChild(mana);
        slot.title = `${def.name} (${i + 1})`;
        slot.addEventListener('click', () => game.combat.cast(i));
      } else {
        const wrap = document.createElement('div');
        wrap.className = 'ico-wrap';
        wrap.style.color = '#8a7660';
        wrap.style.fontSize = '18px';
        wrap.textContent = '🔒';
        slot.appendChild(wrap);
        slot.title = 'Job skill — advance at level 5';
      }
      const cd = document.createElement('div');
      cd.className = 'cd';
      cd.style.height = '0%';
      slot.appendChild(cd);
      const cdText = document.createElement('div');
      cdText.className = 'cdtext';
      slot.appendChild(cdText);
      hotbarSkill.push({ cd, cdText, skill: skillId });
      els.hotbar.appendChild(slot);
    });
    // potion slots (Marina's shop goods) — keys Q / E
    for (const [kind, keyLabel, icon] of [['health', 'Q', 'ico-hpot'], ['mana', 'E', 'ico-mpot']]) {
      const slot = document.createElement('div');
      slot.className = 'slot potion';
      slot.dataset.potion = kind;
      const key = document.createElement('span');
      key.className = 'key';
      key.textContent = keyLabel;
      slot.appendChild(key);
      const wrap = document.createElement('div');
      wrap.className = 'ico-wrap';
      const ico = document.createElement('div');
      ico.className = `ico ${icon}`;
      wrap.appendChild(ico);
      slot.appendChild(wrap);
      const count = document.createElement('span');
      count.className = 'count';
      count.textContent = '0';
      slot.appendChild(count);
      slot.title = kind === 'health' ? 'Health Potion (Q)' : 'Mana Potion (E)';
      slot.addEventListener('click', () => game.drinkPotion(kind));
      hotbarPotion.push({ slot, count });
      els.hotbar.appendChild(slot);
    }
  }

  function updateHotbar() {
    const cds = game.combat.cooldowns;
    for (let i = 0; i < hotbarSkill.length; i++) {
      const { cd, cdText, skill } = hotbarSkill[i];
      const remain = cds[i] || 0;
      if (remain > 0) {
        const total = skill ? SKILL_DEFS[skill].cd : 1;
        cd.style.height = `${(remain / total) * 100}%`;
        cdText.textContent = remain.toFixed(1);
      } else {
        cd.style.height = '0%';
        cdText.textContent = '';
      }
    }
    for (const { slot, count } of hotbarPotion) {
      const n = game.player.potions[slot.dataset.potion];
      count.textContent = n;
      slot.classList.toggle('empty', n <= 0);
    }
  }

  // ---------- minimap ----------
  const mctx = els.minimap.getContext('2d');
  const MAP = 170, WORLD = 108; // world spans -54..54

  // Static minimap geometry (world layout never changes during a run) is
  // rendered once onto an offscreen canvas; each frame only blits it and
  // redraws the moving dots. Saves per-frame path setup for ~dozens of
  // houses/trees plus the sea/plaza shapes.
  let staticMap = null;
  function renderStaticMinimap(w) {
    const c = document.createElement('canvas');
    c.width = MAP; c.height = MAP;
    const sctx = c.getContext('2d');
    const toM = (x, z) => [((x + 54) / WORLD) * MAP, ((z + 54) / WORLD) * MAP];
    sctx.fillStyle = '#bfe0b0';
    sctx.fillRect(0, 0, MAP, MAP);
    const [sx] = toM(w.seaRect.x - w.seaRect.hw, -60);
    sctx.fillStyle = '#7fc4dc';
    sctx.fillRect(sx, 0, MAP - sx, MAP);
    const [dx, dy] = toM(w.dockRect.x - w.dockRect.hw, w.dockRect.z - w.dockRect.hd);
    sctx.fillStyle = '#b98d5e';
    sctx.fillRect(dx, dy, (w.dockRect.hw * 2 / WORLD) * MAP, (w.dockRect.hd * 2 / WORLD) * MAP);
    const [px, py] = toM(0, 0);
    sctx.fillStyle = '#ead9b8';
    sctx.beginPath();
    sctx.arc(px, py, (w.plazaR / WORLD) * MAP, 0, Math.PI * 2);
    sctx.fill();
    sctx.fillStyle = '#d98a7a';
    for (const h of w.housePositions) {
      const [hx, hy] = toM(h.x, h.z);
      sctx.fillRect(hx - 3, hy - 3, 6, 6);
    }
    sctx.fillStyle = '#5a9a5a';
    for (const t of w.treePositions) {
      const [tx, ty] = toM(t.x, t.z);
      sctx.beginPath();
      sctx.arc(tx, ty, 2, 0, Math.PI * 2);
      sctx.fill();
    }
    return c;
  }

  function drawMinimap() {
    if (!game.player) return;
    if (!staticMap) staticMap = renderStaticMinimap(game.world);
    mctx.drawImage(staticMap, 0, 0);
    // NPCs (gold) with "!" hint — positions are static, only visibility changes
    mctx.font = 'bold 9px sans-serif';
    for (const n of game.npcs) {
      const nx = ((n.def.x + 54) / WORLD) * MAP;
      const ny = ((n.def.z + 54) / WORLD) * MAP;
      mctx.fillStyle = '#f2a65a';
      mctx.beginPath();
      mctx.arc(nx, ny, 3, 0, Math.PI * 2);
      mctx.fill();
      if (n.marker.visible) {
        mctx.fillStyle = '#7a4a10';
        mctx.fillText('!', nx + 4, ny + 3);
      }
    }
    // mobs, tinted per type
    for (const m of game.monsters.mobs) {
      if (!m.alive) continue;
      mctx.fillStyle = m.def.dot || '#e86a6a';
      const mx = ((m.group.position.x + 54) / WORLD) * MAP;
      const my = ((m.group.position.z + 54) / WORLD) * MAP;
      mctx.beginPath();
      mctx.arc(mx, my, m.def.boss ? 4 : 2.4, 0, Math.PI * 2);
      mctx.fill();
    }
    // player (white ring + heading dot)
    const p = game.player.group.position;
    const plx = ((p.x + 54) / WORLD) * MAP;
    const ply = ((p.z + 54) / WORLD) * MAP;
    mctx.strokeStyle = '#ffffff';
    mctx.lineWidth = 2;
    mctx.beginPath();
    mctx.arc(plx, ply, 4, 0, Math.PI * 2);
    mctx.stroke();
    mctx.fillStyle = '#4a90d0';
    const yaw = game.player.group.rotation.y;
    mctx.beginPath();
    mctx.arc(plx + Math.sin(yaw) * 5, ply + Math.cos(yaw) * 5, 2, 0, Math.PI * 2);
    mctx.fill();
  }

  // ---------- chat / toasts ----------
  function chat(text, cls = '') {
    const line = document.createElement('div');
    line.className = `chat-line ${cls}`;
    line.textContent = text;
    els.chatLog.appendChild(line);
    while (els.chatLog.children.length > 24) els.chatLog.removeChild(els.chatLog.firstChild);
  }

  // ---------- talk prompt (F to talk to the nearest in-range NPC) ----------
  function setTalkPrompt(visible) {
    els.talkPrompt.classList.toggle('hidden', !visible);
  }

  // ---------- chat input: Enter opens a line, Enter/Escape closes it ----------
  game.chatOpen = false;
  function openChat() {
    if (game.mode !== 'play' || game.dialogOpen) return;
    game.chatOpen = true;
    els.chatInput.classList.remove('hidden');
    els.chatInput.value = '';
    els.chatInput.focus();
  }
  function closeChat(send) {
    const msg = els.chatInput.value.trim();
    if (send && msg && game.player) chat(`${game.player.name}: ${msg}`, 'say');
    game.chatOpen = false;
    els.chatInput.classList.add('hidden');
    els.chatInput.blur();
  }
  els.chatInput.addEventListener('keydown', (e) => {
    e.stopPropagation(); // WASD and hotkeys stay out of the world while typing
    if (e.key === 'Enter') closeChat(true);
    else if (e.key === 'Escape') closeChat(false);
  });

  function toast(text, cls = '') {
    const t = document.createElement('div');
    t.className = `toast ${cls}`;
    t.textContent = text;
    els.toasts.appendChild(t);
    setTimeout(() => t.remove(), 3300);
  }

  // ---------- quest tracker ----------
  // Positioned top-left, under the player HUD (not in the top-right
  // #map-col): at the default spawn camera the top-right corner is
  // where Elder Miran's nameplate sits, so a tracker there covered
  // the NPC. Top-left is empty HUD space at spawn.
  function setQuestTracker(info) {
    if (!info) {
      els.questTracker.classList.add('hidden');
      return;
    }
    els.questTracker.classList.remove('hidden');
    els.qtTitle.textContent = info.title;
    els.qtObj.textContent = info.obj;
    els.qtProgress.textContent = info.progress || '';
    if (!els.questTracker.dataset.bound) {
      els.questTracker.dataset.bound = '1';
      // #hud has pointer-events:none; opt the tracker back in or real
      // clicks fall through to the canvas instead of this handler.
      els.questTracker.style.pointerEvents = 'auto';
      els.questTracker.style.cursor = 'pointer';
      els.questTracker.title = 'Click to auto-walk to the objective';
      els.questTracker.addEventListener('click', (e) => { e.stopPropagation(); game.walkToQuestTarget?.(); });
    }
  }

  // ---------- NPC dialog ----------
  function openDialog(spec) {
    els.dialogName.textContent = spec.name;
    els.dialogText.textContent = spec.text;
    els.dialogButtons.innerHTML = '';
    for (const b of spec.buttons) {
      const btn = document.createElement('button');
      btn.className = 'btn' + (b.action === 'close' ? '' : ' btn-primary');
      btn.textContent = b.label;
      if (b.disabled) btn.disabled = true;
      btn.addEventListener('click', () => {
        if (b.action === 'close') closeDialog();
        else game.handleDialogAction(b.action, b.data);
      });
      els.dialogButtons.appendChild(btn);
    }
    els.dialog.classList.remove('hidden');
    game.dialogOpen = true;
  }

  function closeDialog() {
    els.dialog.classList.add('hidden');
    game.dialogOpen = false;
  }

  // ---------- job advancement modal ----------
  const JOB_CHOICES = {
    fighter: [
      { id: 'warrior', blurb: 'A whirlwind in steel. Learns Cleave — a heavy sweeping blow (key 5).' },
      { id: 'guard', blurb: "The harbor's shieldwall. Learns Shield Slam — a stunning bash (key 5)." },
    ],
    rogue: [
      { id: 'voyager', blurb: 'A knife-flinger with fleet feet. Learns Throw Knife (key 5).' },
      { id: 'archer', blurb: "An eye no slime can hide from. Learns Volley — piercing arrows (key 5)." },
    ],
    mage: [
      { id: 'cleric', blurb: 'Light that mends bone and tide. Learns Holy Light — a great heal (key 5).' },
      { id: 'wizard', blurb: 'Fire with a footnote. Learns Meteor — sky-fire on demand (key 5).' },
    ],
  };

  function openJobModal() {
    const choices = JOB_CHOICES[game.player.className];
    els.jobChoices.innerHTML = '';
    for (const c of choices) {
      const btn = document.createElement('button');
      btn.className = 'job-choice';
      btn.innerHTML = `<b>${JOB_NAMES[c.id]}</b><i>${c.blurb}</i>`;
      btn.addEventListener('click', () => {
        closeJobModal();
        game.chooseJob(c.id);
      });
      els.jobChoices.appendChild(btn);
    }
    els.jobBlurb.textContent =
      `${game.player.name} the ${CLASSES[game.player.className].label} has reached level 5. Choose the path the guild forges:`;
    els.jobModal.classList.remove('hidden');
    game.dialogOpen = true;
  }

  function closeJobModal() {
    els.jobModal.classList.add('hidden');
    game.dialogOpen = false;
  }

  // ---------- settings ----------
  els.btnSettings.addEventListener('click', () => els.settingsModal.classList.toggle('hidden'));
  els.btnCloseSettings.addEventListener('click', () => els.settingsModal.classList.add('hidden'));
  els.setShadows.addEventListener('change', () => { game.settings.shadows = els.setShadows.checked; game.applySettings(); game.saveNow(); });
  els.setSound.addEventListener('change', () => { game.settings.sound = els.setSound.checked; game.applySettings(); game.saveNow(); });
  els.setNums.addEventListener('change', () => { game.settings.damageNumbers = els.setNums.checked; game.saveNow(); });
  els.setMusic.addEventListener('change', () => { game.settings.music = els.setMusic.checked; game.applySettings(); game.saveNow(); });
  els.setQuality.addEventListener('change', () => { game.settings.quality = els.setQuality.value; game.applySettings(); game.saveNow(); });
  let resetArmed = false;
  els.btnResetSave.addEventListener('click', () => {
    if (!resetArmed) {
      resetArmed = true;
      els.btnResetSave.textContent = 'Really delete? Click again';
      setTimeout(() => { resetArmed = false; els.btnResetSave.textContent = 'Delete save & restart'; }, 3000);
      return;
    }
    game.resetSave();
  });

  function syncSettingsUI() {
    els.setShadows.checked = game.settings.shadows;
    els.setSound.checked = game.settings.sound;
    els.setNums.checked = game.settings.damageNumbers;
    els.setMusic.checked = game.settings.music;
    els.setQuality.value = game.settings.quality || 'high';
  }

  return {
    create,
    setOnChange(fn) { onChange = fn; },
    setContinueEnabled,
    showScreen,
    refreshHud,
    buildHotbar,
    updateHotbar,
    drawMinimap,
    chat,
    openChat,
    toast,
    setQuestTracker,
    openDialog,
    closeDialog,
    setTalkPrompt,
    openJobModal,
    closeJobModal,
    syncSettingsUI,
  };
}

