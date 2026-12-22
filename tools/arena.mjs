// Plays Blue against simple opponents to check it really is stronger. Usage: npm run arena [battles]
import { startBattle, legalChoices, visibleTo } from '../src/engine/game.js';
import { makeTeams } from '../src/engine/teams.js';
import { Scout } from '../src/engine/scout.js';
import { think, pick, roughDamage } from '../src/engine/brain.js';

const any = (o) => o[Math.floor(Math.random() * o.length)];
export const rivals = {
  random: (b) => any(legalChoices(b.sides[0].activeRequest)),
  strongest: (b) => {
    const o = legalChoices(b.sides[0].activeRequest); const [me, foe] = [b.sides[0].active[0], b.sides[1].active[0]];
    const m = o.filter((x) => x.kind === 'move').map((x) => ({ ...x, d: roughDamage(me, foe, x.id) })).sort((x, y) => y.d - x.d);
    return m[0] || any(o);
  },
};
export function match(level, rival, kind = 'random', limitMs = 250) {
  const b = startBattle(makeTeams(kind)), scout = new Scout();
  let at = 0, slow = 0, bad = 0;
  while (!b.ended && b.turn < 300) {
    scout.watch(visibleTo('p2', b.log.slice(at))); at = b.log.length;
    const [r, l] = b.sides; let mine, yours;
    if (l.activeRequest && !l.activeRequest.wait) { const t = Date.now(); mine = pick(think(b, scout, level, limitMs), level); slow = Math.max(slow, Date.now() - t); }
    if (r.activeRequest && !r.activeRequest.wait) yours = rival(b);
    if (mine && !b.choose('p2', mine.choice)) { bad++; b.choose('p2', 'default'); }
    if (yours && !b.choose('p1', yours.choice)) b.choose('p1', 'default');
  }
  return { won: b.winner === 'Blue', turns: b.turn, slow, bad };
}
if (process.argv[1]?.endsWith('arena.mjs')) {
  const n = Number(process.argv[2]) || 20;
  const only = process.argv[3];
  for (const level of only ? [only] : ['easy', 'medium', 'hard']) for (const [name, rival] of Object.entries(rivals)) {
    const r = Array.from({ length: n }, () => match(level, rival));
    console.log(`${level} vs ${name}: won ${r.filter((x) => x.won).length}/${n}, ${Math.round(r.reduce((a, x) => a + x.turns, 0) / n)} turns, slowest ${Math.max(...r.map((x) => x.slow))} ms, refused ${r.reduce((a, x) => a + x.bad, 0)}`);
  }
}
