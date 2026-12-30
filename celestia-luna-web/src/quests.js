// quests.js — the three-link quest chain (talk -> cull 5 slimes -> report),
// quest tracker state, EXP/gold rewards, and level-up orchestration.

export const QUESTS = {
  q1: { title: 'A Stranger at the Wharf', obj: 'Speak with Elder Miran by the west lamps.', reward: { exp: 60, gold: 25 } },
  q2: { title: 'Slime Trouble', obj: 'Pop 5 slimes in the north fields.', reward: { exp: 160, gold: 60 } },
  q3: { title: 'Report to the Guild', obj: 'Return to Guildmaster Rhea.', reward: { exp: 240, gold: 100 } },
};

export function createQuests(game) {
  const quests = {
    stage: 0,      // 0 none | 1 q1 active | 2 q2 active | 3 q3 active | 4 chain done
    kills: 0,
    chainDone: false,

    restore(save) {
      this.stage = save.questStage || 0;
      this.kills = save.questKills || 0;
      this.chainDone = !!save.chainDone;
      this.refreshTracker();
    },

    activeQuestId() {
      return this.stage >= 1 && this.stage <= 3 ? `q${this.stage}` : null;
    },

    accept(id) {
      if (id === 'q1' && this.stage === 0 && !this.chainDone) {
        this.stage = 1;
        game.ui.chat('Quest accepted: A Stranger at the Wharf — speak with Elder Miran.', 'sys');
        game.ui.toast('Quest accepted!', '');
        game.audio.play('quest');
        game.saveNow();
      }
      this.refreshTracker();
    },

    complete(id) {
      const q = QUESTS[id];
      if (!q) return;
      if (id === 'q1' && this.stage === 1) {
        this.stage = 2;
        this.kills = 0;
        this.giveReward(q, 'q2');
      } else if (id === 'q2' && this.stage === 2 && this.kills >= 5) {
        this.stage = 3;
        this.giveReward(q, 'q3');
      } else if (id === 'q3' && this.stage === 3) {
        this.stage = 4;
        this.chainDone = true;
        this.giveReward(q, null);
      }
      this.refreshTracker();
    },

    giveReward(q, nextId) {
      game.player.addGold(q.reward.gold);
      game.ui.chat(`${q.title} complete! +${q.reward.exp} EXP, +${q.reward.gold} gold.`, 'loot');
      game.ui.toast(`${q.title} complete!`, 'gold-toast');
      game.audio.play('quest');
      const gained = game.player.addExp(q.reward.exp);
      game.onLevelGained(gained);
      if (nextId) {
        game.ui.chat(`New quest: ${QUESTS[nextId].title} — ${QUESTS[nextId].obj}`, 'sys');
      }
      game.saveNow();
    },

    onMobKilled(mob) {
      // Q2 asks for slimes specifically; boars are a later-iteration threat
      if (this.stage === 2 && mob.type === 'slime') {
        this.kills++;
        if (this.kills === 5) {
          game.ui.chat('All 5 slimes popped! Return to Elder Miran.', 'sys');
          game.ui.toast('Objective complete!', '');
          game.audio.play('quest');
        }
        this.refreshTracker();
        game.saveNow();
      }
    },

    refreshTracker() {
      const id = this.activeQuestId();
      if (!id) {
        game.ui.setQuestTracker(null);
        return;
      }
      const q = QUESTS[id];
      let progress = '';
      if (id === 'q2') progress = `Slimes popped: ${Math.min(this.kills, 5)}/5`;
      game.ui.setQuestTracker({ title: q.title, obj: q.obj, progress });
    },
  };

  return quests;
}