import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../src/server/index.js';
import { buildPrompt, checkTurn, cleanReply } from '../src/server/blue.js';

const turn = { turn: 4, blueLeft: 5, redLeft: 6, blue: { name: 'Gyarados', hp: 62 }, red: { name: 'Charizard', hp: 81 }, events: ["Gyarados used Waterfall!"], options: ['Use Waterfall', 'Use Dragon Dance'], recent: [], said: 'hi' };
const env = (over = {}) => ({ LIMIT: { limit: async () => ({ success: true }) }, AI: { run: async () => ({ response: '{"pick":2,"line":"Smell ya later!"}' }) }, ASSETS: { fetch: async () => new Response('page') }, ...over });
const post = (body, headers = {}) => new Request('https://x.test/api/blue', { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: typeof body === 'string' ? body : JSON.stringify(body) });

test('a good turn gets a pick and a line', async () => {
  const r = await worker.fetch(post(turn), env());
  assert.equal(r.status, 200); assert.deepEqual(await r.json(), { pick: 2, line: 'Smell ya later!' });
});
test('bad requests are refused before the model is used', async () => {
  const no = env({ AI: { run: () => assert.fail('model was called') } });
  assert.equal((await worker.fetch(post('nope'), no)).status, 400);
  assert.equal((await worker.fetch(post({ turn: 'x' }), no)).status, 400);
  assert.equal((await worker.fetch(post(turn, { origin: 'https://elsewhere.test' }), no)).status, 403);
  assert.equal((await worker.fetch(new Request('https://x.test/api/blue'), no)).status, 405);
  assert.equal((await worker.fetch(post(turn), { ...no, LIMIT: { limit: async () => ({ success: false }) } })).status, 429);
});
test('a failing or rambling model gives an error the page can handle', async () => {
  assert.equal((await worker.fetch(post(turn), env({ AI: { run: async () => { throw new Error('busy'); } } }))).status, 503);
  assert.equal((await worker.fetch(post(turn), env({ AI: { run: async () => ({ response: 'uh' }) } }))).status, 502);
});
test('input is trimmed and flattened', () => {
  const t = checkTurn({ ...turn, said: `a\n${'b'.repeat(500)}`, events: Array(50).fill('e'), options: Array(9).fill('o') });
  assert.equal(t.said.length, 140); assert.ok(!t.said.includes('\n')); assert.equal(t.events.length, 8); assert.equal(t.options.length, 3);
  assert.match(buildPrompt(t)[1].content, /Red says to you/);
});
test('replies are cleaned', () => {
  assert.deepEqual(cleanReply('```json\n{"pick": 9, "line": "Ha! 😂"}\n```', 2), { pick: 0, line: 'Ha!' });
  assert.equal(cleanReply('{"pick":0,"line":"what the fuck"}', 2), null);
  assert.equal(cleanReply('{broken', 2), null);
  assert.ok(cleanReply(JSON.stringify({ pick: 1, line: 'word '.repeat(80) }), 1).line.length <= 140);
});
