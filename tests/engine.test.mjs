import test from 'node:test';
import assert from 'node:assert/strict';
import { copyBattle, legalChoices, startBattle, visibleTo } from '../src/engine/game.js';
import { describeTeam, makeTeams } from '../src/engine/teams.js';
import { Scout } from '../src/engine/scout.js';
import { closeCalls, pick, think } from '../src/engine/brain.js';
import { match, rivals } from '../tools/arena.mjs';

test('both kinds of team have six Pokémon with moves', () => {
  for (const kind of ['classic', 'random']) for (const team of Object.values(makeTeams(kind))) {
    assert.equal(team.length, 6);
    for (const p of describeTeam(team)) assert.ok(p.sprite && p.types.length && p.moves.length >= 1 && p.moves.every(Boolean), p.species);
  }
});

test('you see exact HP for your side and percentages for Blue', () => {
  const log = ['|split|p2', '|-damage|p2a: Gyarados|120/331', '|-damage|p2a: Gyarados|37/100', '|debug|x', '|turn|2'];
  assert.deepEqual(visibleTo('p1', log), ['|-damage|p2a: Gyarados|37/100', '|turn|2']);
  assert.deepEqual(visibleTo('p2', log), ['|-damage|p2a: Gyarados|120/331', '|turn|2']);
});

test('thinking never changes the real battle', () => {
  const b = startBattle(makeTeams('classic')), scout = new Scout();
  scout.watch(visibleTo('p2', b.log));
  const before = JSON.stringify(b.toJSON());
  think(b, scout, 'hard', 200);
  assert.equal(JSON.stringify(b.toJSON()), before);
});

test('a copy rolls different dice from the real battle', () => {
  const b = startBattle(makeTeams('classic'));
  assert.notEqual(copyBattle(b).prng.getSeed(), b.prng.getSeed());
});

test('Blue does not know moves, items or team members he has not seen', () => {
  const b = startBattle(makeTeams('classic')), scout = new Scout();
  scout.watch(visibleTo('p2', b.log));
  const guess = scout.disguise(copyBattle(b)).sides[0].pokemon;
  assert.equal(guess[0].item, '');
  assert.ok(!guess[0].moveSlots.some((m) => m.id === 'irontail' || m.id === 'quickattack'));
  assert.ok(scout.knows(b.sides[0].pokemon[0]));
  assert.ok(!scout.knows(b.sides[0].pokemon[1]));
  scout.watch(['|move|p1a: Pikachu|Iron Tail|p2a: Pidgeot']);
  assert.ok(scout.disguise(copyBattle(b)).sides[0].pokemon[0].moveSlots.some((m) => m.id === 'irontail'));
});

test('Blue takes an obvious knockout', () => {
  const b = startBattle(makeTeams('classic')), scout = new Scout();
  b.makeChoices('switch 5', 'switch 5'); // Charizard against Gyarados
  b.sides[0].active[0].sethp(240);
  scout.watch(visibleTo('p2', b.log));
  assert.equal(think(b, scout, 'medium', 400)[0].name, 'Waterfall');
  // Hard may find setting up just as good, but the knockout must be among its best ideas.
  assert.ok(think(b, scout, 'hard', 800).slice(0, 2).some((o) => o.name === 'Waterfall'));
});

test('easier levels slip, Hard never does', () => {
  const ranked = [{ score: 2 }, { score: 1.98 }, { score: 0 }];
  assert.equal(pick(ranked, 'hard', () => 0), ranked[0]);
  assert.notEqual(pick(ranked, 'easy', () => 0), ranked[0]);
  assert.deepEqual(closeCalls(ranked, 'hard'), ranked.slice(0, 2));
});

test('whole battles finish with only legal choices, and Blue beats random play', () => {
  const games = [...Array(3)].map(() => match('medium', rivals.random, 'random', 60)).concat(match('easy', rivals.strongest, 'classic', 60));
  assert.ok(games.every((g) => g.turns < 300));
  assert.ok(games.slice(0, 3).filter((g) => g.won).length >= 2);
});

test('a trapped Pokémon is offered no switches', () => {
  const r = { active: [{ trapped: true, moves: [{ move: 'Tackle', id: 'tackle' }] }], side: { pokemon: [{ active: true, condition: '10/10', details: 'A' }, { condition: '10/10', details: 'B' }] } };
  assert.deepEqual(legalChoices(r).map((c) => c.choice), ['move 1']);
});
