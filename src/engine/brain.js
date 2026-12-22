// How Blue decides: try each option on a copy of the battle against your likely replies,
// and score how things look afterwards.
import { Dex } from '@pkmn/sim';
import { copyBattle, legalChoices } from './game.js';

const STATUS = { brn: 0.08, par: 0.1, psn: 0.06, tox: 0.12, slp: 0.18, frz: 0.25 };
const LEVELS = {
  easy: { samples: 1, replies: 1, ahead: 0, slip: 0.3 },
  medium: { samples: 2, replies: 2, ahead: 0, slip: 0.06 },
  hard: { samples: 3, replies: 3, ahead: 2, slip: 0 },
};
const stage = (n) => (n >= 0 ? (2 + n) / 2 : 2 / (2 - n));

/** Rough share of the target's full HP a move takes off. */
export function roughDamage(user, target, id) {
  const move = Dex.moves.get(id);
  if (move.category === 'Status' || !target) return 0;
  if (!move.ignoreImmunity && !Dex.getImmunity(move.type, target.types)) return 0;
  if (move.type === 'Ground' && target.ability === 'levitate') return 0;
  if (move.damage) return Math.min(1, (move.damage === 'level' ? user.level : move.damage) / target.maxhp);
  let power = move.basePower || 60;
  if (Array.isArray(move.multihit)) power *= 3; else if (move.multihit) power *= move.multihit;
  const physical = move.category === 'Physical';
  const atk = user.storedStats[physical ? 'atk' : 'spa'] * stage(user.boosts[physical ? 'atk' : 'spa']);
  const def = target.storedStats[physical ? 'def' : 'spd'] * stage(target.boosts[physical ? 'def' : 'spd']);
  const burn = physical && user.status === 'brn' ? 0.5 : 1;
  const stab = user.types.includes(move.type) ? 1.5 : 1;
  const hit = move.accuracy === true ? 1 : move.accuracy / 100;
  const dmg = (((2 * user.level) / 5 + 2) * power * (atk / def)) / 50 + 2;
  return Math.min(1.5, (dmg * 0.92 * burn * stab * hit * 2 ** Dex.getEffectiveness(move.type, target.types)) / target.maxhp);
}

const bestHit = (user, target) => Math.max(0, ...user.moveSlots.filter((m) => m.pp > 0).map((m) => roughDamage(user, target, m.id)));

function sideScore(side, foe) {
  let total = 0;
  for (const p of side.pokemon) {
    if (p.fainted || !p.hp) continue;
    total += 0.45 + 0.55 * (p.hp / p.maxhp) - (STATUS[p.status] || 0);
  }
  const alive = side.pokemon.filter((p) => !p.fainted && p.hp).length;
  const c = side.sideConditions;
  total -= Math.max(0, alive - 1) * ((c.stealthrock ? 0.05 : 0) + (c.spikes ? 0.035 * (c.spikes.layers || 1) : 0) + (c.toxicspikes ? 0.03 : 0) + (c.stickyweb ? 0.03 : 0));
  total += (c.reflect ? 0.08 : 0) + (c.lightscreen ? 0.08 : 0) + (c.auroraveil ? 0.14 : 0);
  const me = side.active[0], them = foe.active[0];
  if (me && !me.fainted && them && !them.fainted) {
    const faster = me.storedStats.spe * stage(me.boosts.spe) > them.storedStats.spe * stage(them.boosts.spe);
    const hit = bestHit(me, them), left = them.hp / them.maxhp;
    total += 0.3 * Math.min(1, hit / Math.max(left, 0.05)) + (faster && hit >= left ? 0.15 : 0);
    total += (me.hp / me.maxhp) * 0.03 * (me.boosts.def + me.boosts.spd);
    if (me.volatiles.leechseed) total -= 0.08;
    if (me.volatiles.confusion) total -= 0.05;
    if (me.volatiles.substitute) total += 0.1;
  }
  return total;
}

/** Positive is good for Blue. */
export function evaluate(battle) {
  if (battle.ended) return battle.winner === 'Blue' ? 8 : battle.winner === 'Red' ? -8 : 0;
  return sideScore(battle.sides[1], battle.sides[0]) - sideScore(battle.sides[0], battle.sides[1]);
}

/** Quick ordering of a side's options, used for guessing replies and playing ahead. */
function rank(side, foe, allowed = () => true) {
  const me = side.active[0], them = foe.active[0];
  return legalChoices(side.activeRequest).filter((o) => o.kind === 'move' || allowed(side.pokemon[o.index])).map((o) => {
    if (o.kind === 'move') {
      const d = roughDamage(me, them, o.id);
      return { ...o, score: Math.min(d, (them?.hp || 0) / (them?.maxhp || 1) + 0.1) + (Dex.moves.get(o.id).category === 'Status' ? 0.2 : 0) };
    }
    const p = side.pokemon[o.index];
    const risk = them && !them.fainted ? bestHit(them, p) : 0;
    const now = me && !me.fainted && them && !them.fainted ? bestHit(them, me) : 1;
    return { ...o, score: (p.hp / p.maxhp) * 0.3 + bestHit(p, them || p) * 0.4 - risk * 0.5 + (side.activeRequest.forceSwitch ? 0 : (now - risk) * 0.3 - 0.35) };
  }).sort((a, b) => b.score - a.score);
}

function play(battle, blueChoice, redChoice) {
  const [red, blue] = battle.sides;
  // Decide who has to act before anyone does: the last choice in plays the turn out at once.
  const need = (s) => !!s.activeRequest && !s.activeRequest.wait;
  const [redActs, blueActs] = [need(red), need(blue)];
  if (blueActs && !battle.choose('p2', blueChoice || 'default')) battle.choose('p2', 'default');
  if (redActs && !battle.choose('p1', redChoice || 'default')) battle.choose('p1', 'default');
}

function settle(battle, known) {
  for (let i = 0; i < 4 && !battle.ended && battle.requestState === 'switch'; i++) {
    play(battle, rank(battle.sides[1], battle.sides[0])[0]?.choice, (rank(battle.sides[0], battle.sides[1], known)[0] || {}).choice);
  }
}

/** Scores every option Blue has. Best first; `score` is how good the position is expected to be. */
export function think(battle, scout, level = 'medium', limitMs = 900) {
  const cfg = LEVELS[level] || LEVELS.medium;
  const options = legalChoices(battle.sides[1].activeRequest);
  if (options.length <= 1) return options.map((o) => ({ ...o, score: 0 }));
  const known = (p) => scout.knows(p);
  const seenBy = scout.disguise(copyBattle(battle));
  if (seenBy.requestState === 'move') seenBy.makeRequest('move');
  const red = seenBy.sides[0].activeRequest && !seenBy.sides[0].activeRequest.wait
    ? rank(seenBy.sides[0], seenBy.sides[1], known).slice(0, cfg.replies) : [];
  const replies = red.length ? red.map((r, i) => ({ choice: r.choice, weight: [0.6, 0.25, 0.15][i] })) : [{ choice: '', weight: 1 }];
  const tally = options.map((o) => ({ ...o, sum: 0, weight: 0 }));
  const end = Date.now() + limitMs;
  for (let s = 0; s < cfg.samples; s++) {
    for (const r of replies) {
      for (const o of tally) {
        if (s && Date.now() > end) break;
        const trial = copyBattle(seenBy);
        try {
          play(trial, o.choice, r.choice);
          settle(trial, known);
          for (let a = 0; a < cfg.ahead && !trial.ended; a++) {
            play(trial, rank(trial.sides[1], trial.sides[0])[0]?.choice, rank(trial.sides[0], trial.sides[1], known)[0]?.choice);
            settle(trial, known);
          }
          o.sum += evaluate(trial) * r.weight;
          o.weight += r.weight;
        } catch { /* a position the copy can't play out: leave this sample out */ }
      }
    }
  }
  return tally.map(({ sum, weight, ...o }) => ({ ...o, score: weight ? sum / weight : -99 })).sort((a, b) => b.score - a.score);
}

/** Picks from the ranked options. Easier levels sometimes take a lesser one. */
export function pick(ranked, level = 'medium', roll = Math.random) {
  const { slip } = LEVELS[level] || LEVELS.medium;
  if (ranked.length > 1 && roll() < slip) return ranked[1 + Math.floor(roll() * Math.min(2, ranked.length - 1))];
  return ranked[0];
}

/** Options so close that personality can decide. */
export function closeCalls(ranked, level = 'medium') {
  const margin = { easy: 0.3, medium: 0.12, hard: 0.04 }[level] ?? 0.12;
  return ranked.filter((o) => ranked[0].score - o.score <= margin).slice(0, 3);
}
