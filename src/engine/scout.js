// What Blue has actually seen of your team. Anything not seen is guessed, so Blue can't cheat.
import { Dex } from '@pkmn/sim';

const COMMON = {
  Normal: ['bodyslam', 'hypervoice'], Fire: ['flareblitz', 'flamethrower'], Water: ['waterfall', 'surf'], Electric: ['wildcharge', 'thunderbolt'],
  Grass: ['seedbomb', 'energyball'], Ice: ['iciclecrash', 'icebeam'], Fighting: ['closecombat', 'aurasphere'], Poison: ['poisonjab', 'sludgebomb'],
  Ground: ['earthquake', 'earthpower'], Flying: ['bravebird', 'airslash'], Psychic: ['zenheadbutt', 'psychic'], Bug: ['xscissor', 'bugbuzz'],
  Rock: ['stoneedge', 'powergem'], Ghost: ['shadowclaw', 'shadowball'], Dragon: ['dragonclaw', 'dragonpulse'], Dark: ['crunch', 'darkpulse'],
  Steel: ['ironhead', 'flashcannon'], Fairy: ['playrough', 'moonblast'],
};

export class Scout {
  constructor() { this.seen = new Map(); }

  entry(ident) {
    const name = ident.replace(/^p1[a-c]?: /, '');
    if (!this.seen.has(name)) this.seen.set(name, { moves: new Set(), item: false, ability: false });
    return this.seen.get(name);
  }

  /** Reads battle lines that are visible to Blue. */
  watch(lines) {
    for (const line of lines) {
      const [, cmd, who = '', what = ''] = line.split('|');
      if (line.includes('[of] p1')) {
        const of = line.match(/\[of\] (p1[a-c]?: [^|]+)/)[1];
        if (line.includes('[from] ability:')) this.entry(of).ability = true;
        if (line.includes('[from] item:')) this.entry(of).item = true;
      }
      if (!who.startsWith('p1')) continue;
      const mon = this.entry(who);
      if (cmd === 'move' && !line.includes('[from]')) mon.moves.add(Dex.toID(what));
      if (cmd === '-item' || cmd === '-enditem') mon.item = true;
      if (cmd === '-ability') mon.ability = true;
      if (!line.includes('[of]')) {
        if (line.includes('[from] item:')) mon.item = true;
        if (line.includes('[from] ability:')) mon.ability = true;
      }
    }
  }

  knows(pokemon) { return this.seen.has(pokemon.name); }

  /** Rewrites your side of a copied battle to hold only what Blue knows, plus sensible guesses. */
  disguise(copy) {
    for (const p of copy.sides[0].pokemon) {
      const seen = this.seen.get(p.name) || { moves: new Set(), item: false, ability: false };
      const base = p.species.baseStats;
      const physical = base.atk >= base.spa;
      const kept = p.baseMoveSlots.filter((m) => seen.moves.has(m.id));
      const ids = new Set(kept.map((m) => m.id));
      for (const type of p.species.types) {
        if (kept.length >= 4) break;
        const id = (COMMON[type] || COMMON.Normal)[physical ? 0 : 1];
        if (ids.has(id) || kept.some((m) => { const k = Dex.moves.get(m.id); return k.type === type && k.basePower >= 60; })) continue;
        const move = Dex.moves.get(id);
        ids.add(id);
        kept.push({ move: move.name, id, pp: 16, maxpp: 16, target: move.target, disabled: false, disabledSource: '', used: false });
      }
      p.baseMoveSlots = kept;
      if (!p.transformed) p.moveSlots = kept.map((m) => ({ ...m }));
      if (!seen.item) { p.item = ''; p.itemState = { id: '', effectOrder: 0 }; }
      if (!seen.ability && !p.transformed) {
        const usual = Dex.toID(p.species.abilities[0]);
        if (p.ability !== usual) { p.ability = usual; p.baseAbility = usual; p.abilityState = { id: usual, effectOrder: 0, target: p }; }
      }
      // An even spread in place of the real one.
      const even = copy.spreadModify(base, { ...p.set, nature: 'Serious', evs: { hp: 84, atk: 84, def: 84, spa: 84, spd: 84, spe: 84 } });
      if (!p.transformed) for (const k of ['atk', 'def', 'spa', 'spd', 'spe']) { p.baseStoredStats[k] = even[k]; p.storedStats[k] = even[k]; }
      p.speed = p.storedStats.spe;
    }
    return copy;
  }
}
