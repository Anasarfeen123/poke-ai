// Runs the battle and Blue's thinking away from the page, so nothing ever stutters.
import { Dex } from '@pkmn/sim';
import { Protocol } from '@pkmn/protocol';
import { LogFormatter } from '@pkmn/view';
import { legalChoices, startBattle, visibleTo } from './engine/game.js';
import { describeTeam, makeTeams } from './engine/teams.js';
import { Scout } from './engine/scout.js';
import { closeCalls, pick, think } from './engine/brain.js';
import { cannedLine } from './engine/lines.js';

let teams, battle, scout, format, blueFormat, level, seenByRed, seenByBlue, plan, events = [], recent = [], game = 0, lastTalk = 0;
const send = (type, data) => postMessage({ type, game, ...data });

onmessage = ({ data }) => {
  if (data.type === 'teams') { teams = makeTeams(data.kind); send('teams', { red: describeTeam(teams.p1), blue: describeTeam(teams.p2) }); }
  if (data.type === 'start') start(data);
  if (data.type === 'choose') choose(data.choice);
  if (data.type === 'say') say(data.text);
};

function start({ lead = 0, difficulty }) {
  game++;
  level = difficulty; events = []; recent = []; lastTalk = 0; seenByRed = 0; seenByBlue = 0;
  const p1 = [teams.p1[lead], ...teams.p1.filter((_, i) => i !== lead)];
  battle = startBattle({ p1, p2: teams.p2 });
  scout = new Scout();
  format = new LogFormatter('p1'); blueFormat = new LogFormatter('p2');
  advance();
}

/** Sends the page everything that happened, then starts Blue thinking about the next choice. */
function advance(line = '') {
  const opening = seenByRed === 0;
  const lines = visibleTo('p1', battle.log.slice(seenByRed));
  seenByRed = battle.log.length;
  const blueLines = visibleTo('p2', battle.log.slice(seenByBlue));
  scout.watch(blueLines);
  seenByBlue = battle.log.length;
  const steps = lines.map((l) => read(l, format));
  events = blueLines.map((l) => read(l, blueFormat).text).filter((t) => t && !/^=+|^Turn \d/.test(t))
    .map((t) => t.replace(/\s*\n\s*/g, ' ').replace(/\bthe opposing /gi, "Red's "));
  const moment = battle.ended ? (battle.winner === 'Blue' ? 'win' : battle.winner ? 'loss' : 'tie') : momentOf(steps);
  send('update', { steps, line: opening ? speak(cannedLine('start')) : battle.ended ? speak(cannedLine(moment)) : line, request: redRequest(), over: battle.ended ? { winner: battle.winner || '' } : null });
  if (battle.ended) return;
  plan = prepare(moment);
}

/** One battle line as data, plus the sentence the games would show for it. */
function read(line, formatter) {
  const { args, kwArgs } = Protocol.parseBattleLine(line);
  let text = '';
  try { text = formatter.formatText(args, kwArgs).replace(/\*\*/g, '').trim(); } catch { /* a line with nothing to say */ }
  return { args: args.map(String), from: kwArgs.from || '', text };
}

function momentOf(steps) {
  const has = (cmd, side) => steps.some((s) => s.args[0] === cmd && s.args[1]?.startsWith(side));
  if (has('faint', 'p1')) return 'blueKO';
  if (has('faint', 'p2')) return 'redKO';
  if (has('-supereffective', 'p1')) return 'blueSuper';
  if (has('-supereffective', 'p2')) return 'redSuper';
  return '';
}

const speak = (l) => { if (l) recent = [...recent, l].slice(-3); return l; };
const percent = (p) => (p && !p.fainted ? { name: p.species.name, hp: Math.max(1, Math.round((p.hp / p.maxhp) * 100)) } : null);
const left = (s) => s.pokemon.filter((p) => !p.fainted).length;
const facts = () => ({
  turn: battle.turn, blue: percent(battle.sides[1].active[0]), red: percent(battle.sides[0].active[0]),
  blueLeft: left(battle.sides[1]), redLeft: left(battle.sides[0]), events: events.slice(-8), recent,
});

async function ask(body) {
  const r = await fetch('/api/blue', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(7000) });
  if (!r.ok) throw new Error(String(r.status));
  return r.json();
}

/** Blue decides while you do. Resolves to the choice and the line to say once the turn plays out. */
function prepare(moment) {
  const request = battle.sides[1].activeRequest;
  if (!request || request.wait) return { ready: Promise.resolve(), choice: 'default', line: '' };
  const p = { choice: 'default', line: '' };
  p.ready = new Promise((resolve) => setTimeout(() => {
    const ranked = think(battle, scout, level);
    const mine = pick(ranked, level);
    if (mine) p.choice = mine.choice;
    const close = closeCalls(ranked, level);
    const options = mine && close.length > 1 && close.includes(mine) ? close : [];
    // The free AI allowance is shared by everyone, so Blue speaks when there's something to say.
    const talk = moment || options.length || battle.turn - lastTalk >= 3;
    if (!talk) return resolve(p);
    lastTalk = battle.turn;
    const label = (o) => (o.kind === 'move' ? `Use ${o.name}` : `Switch to ${o.name}`);
    p.voice = ask({ ...facts(), options: options.map(label) })
      .then((a) => { if (a.pick) p.choice = options[a.pick - 1].choice; p.line = a.line; })
      .catch(() => { p.line = cannedLine(moment, recent.at(-1)); });
    resolve(p);
  }, 0));
  return p;
}

async function choose(choice) {
  const now = game;
  if (!battle || battle.ended) return;
  // Who has to act is settled first: the last choice in plays the turn out at once.
  const need = (s) => !!s.activeRequest && !s.activeRequest.wait;
  const [redActs, blueActs] = battle.sides.map(need);
  if (redActs && !battle.choose('p1', choice || 'default')) {
    return send('refused', { why: battle.sides[0].choice.error.replace(/^\[[^\]]*\]\s*/, ''), request: redRequest() });
  }
  if (blueActs) {
    send('thinking', {});
    const mine = plan;
    await mine.ready;
    // Give the model a moment if it's still talking, but never hold up the game for long.
    if (mine.voice) await Promise.race([mine.voice, new Promise((r) => setTimeout(r, 2500))]);
    if (now !== game) return;
    if (!battle.choose('p2', mine.choice)) battle.choose('p2', 'default');
    return advance(speak(mine.line));
  }
  advance();
}

async function say(text) {
  if (!battle) return;
  const now = game;
  let line;
  try { line = (await ask({ ...facts(), options: [], said: text })).line; } catch { /* use a stock answer */ }
  if (now === game) send('line', { line: speak(line || cannedLine('said', recent.at(-1))) });
}

/** What the page needs to draw your buttons. */
function redRequest() {
  const r = battle.sides[0].activeRequest;
  if (battle.ended || !r) return null;
  const choices = legalChoices(r);
  const foe = battle.sides[1].active[0];
  const seenTypes = foe && !foe.fainted ? foe.getTypes() : null;
  const team = r.side.pokemon.map((p, i) => {
    const s = Dex.species.get(p.details.split(',')[0]);
    const [hp, status] = p.condition.split(' ');
    const [now, max] = hp.split('/').map(Number);
    return { name: s.name, sprite: s.spriteid, animated: s.gen <= 5 && !s.forme, types: s.types, active: p.active, hp: status === 'fnt' ? 0 : now, max: max || 0, status: status === 'fnt' ? '' : status || '', choice: choices.find((c) => c.kind === 'switch' && c.index === i)?.choice || '' };
  });
  const moves = r.active ? r.active[0].moves.map((m, i) => {
    const d = Dex.moves.get(m.id);
    let hint = '';
    if (d.category !== 'Status' && seenTypes && !d.damage) {
      if (!d.ignoreImmunity && !Dex.getImmunity(d.type, seenTypes)) hint = 'No effect';
      else { const e = Dex.getEffectiveness(d.type, seenTypes); hint = e > 0 ? 'Super effective' : e < 0 ? 'Not very effective' : ''; }
    }
    return { name: m.move, type: d.type, category: d.category, power: d.basePower || 0, accuracy: d.accuracy === true ? 0 : d.accuracy, about: d.shortDesc || d.desc || '', pp: m.pp, max: m.maxpp, hint, choice: choices.find((c) => c.kind === 'move' && c.index === i)?.choice || '' };
  }) : [];
  return { wait: !!r.wait, force: !!r.forceSwitch, trapped: !!r.active?.[0].trapped, moves, team };
}
