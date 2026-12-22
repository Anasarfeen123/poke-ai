// One battle, run entirely on this device with Pokémon Showdown's rules.
import { Battle, PRNG } from '@pkmn/sim';

const FORMAT = 'gen9randombattle'; // ordinary singles rules; both teams are always supplied

export function startBattle(teams, seed) {
  return new Battle({
    formatid: FORMAT, seed: seed ?? undefined,
    p1: { name: 'Red', team: teams.p1 }, p2: { name: 'Blue', team: teams.p2 },
  });
}

/** Keeps only what `side` may see: exact HP for its own Pokémon, percentages for the other's. */
export function visibleTo(side, lines) {
  const out = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (line.startsWith('|split|')) {
      out.push(line.slice(7) === side ? lines[i + 1] : lines[i + 2]);
      i += 2;
    } else if (!line.startsWith('|debug|')) out.push(line);
  }
  return out.filter((l) => l && l !== '|');
}

/** Every choice the current request allows, as Showdown choice strings. */
export function legalChoices(request) {
  if (!request || request.wait || request.teamPreview) return [];
  const team = request.side.pokemon;
  const fainted = (p) => p.condition.endsWith(' fnt');
  const bench = (want) => team.map((p, i) => ({ p, i })).filter(({ p }) => !p.active && want(p))
    .map(({ p, i }) => ({ choice: `switch ${i + 1}`, kind: 'switch', index: i, name: p.details.split(',')[0] }));
  if (request.forceSwitch) {
    const reviving = team.some((p) => p.active && p.reviving);
    return bench(reviving ? fainted : (p) => !fainted(p));
  }
  const active = request.active[0];
  const moves = active.moves.map((m, i) => ({ choice: `move ${i + 1}`, kind: 'move', index: i, id: m.id, name: m.move, disabled: m.disabled }))
    .filter((m) => !m.disabled);
  return active.trapped ? moves : [...moves, ...bench((p) => !fainted(p))];
}

/** A copy to try things out on. New dice, so it can't foresee the real ones. */
export function copyBattle(battle) {
  const copy = Battle.fromJSON(JSON.stringify(battle.toJSON()));
  copy.prng = new PRNG();
  return copy;
}
