// Blue's voice. The page sends what just happened and Blue's closest options;
// a language model picks one and says a line. The page plays on without it if this fails.
import { buildPrompt, checkTurn, cleanReply } from './blue.js';

const MODEL = '@cf/google/gemma-4-26b-a4b-it';

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname !== '/api/blue') return env.ASSETS.fetch(request);
    if (request.method !== 'POST') return reply({ error: 'POST only' }, 405);
    const from = request.headers.get('origin');
    if (from && from !== url.origin) return reply({ error: 'Not allowed from this page' }, 403);
    if (Number(request.headers.get('content-length')) > 4000) return reply({ error: 'Too long' }, 413);

    let turn;
    try { turn = checkTurn(await request.json()); } catch { turn = null; }
    if (!turn) return reply({ error: 'That is not a battle turn' }, 400);
    const { success } = await env.LIMIT.limit({ key: request.headers.get('cf-connecting-ip') || 'local' });
    if (!success) return reply({ error: 'Blue needs a breather' }, 429);

    try {
      const out = await env.AI.run(MODEL, {
        messages: buildPrompt(turn), max_tokens: 120, temperature: 0.9, chat_template_kwargs: { enable_thinking: false },
      }, { signal: AbortSignal.timeout(8000) });
      const text = out?.response ?? out?.choices?.[0]?.message?.content;
      const answer = cleanReply(text, turn.options.length);
      return answer ? reply(answer) : reply({ error: 'Blue mumbled something' }, 502);
    } catch (e) {
      console.error('model failed:', String(e).slice(0, 200));
      return reply({ error: 'Blue is lost for words' }, 503);
    }
  },
};

const reply = (body, status = 200) => Response.json(body, { status, headers: { 'cache-control': 'no-store' } });
