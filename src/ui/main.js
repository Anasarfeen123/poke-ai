const $ = (id) => document.getElementById(id);
const worker = new Worker('/battle.js');
const SPRITES = 'https://play.pokemonshowdown.com/sprites';
const TYPES = { Normal: '#9099a1', Fire: '#f0803c', Water: '#4a90da', Electric: '#eec32d', Grass: '#5fb14e', Ice: '#6cc9bd', Fighting: '#ce4069', Poison: '#a765c5', Ground: '#d1743f', Flying: '#8aa4dd', Psychic: '#f2696f', Bug: '#8fb92a', Rock: '#b9a86c', Ghost: '#5469ac', Dragon: '#1b6cc3', Dark: '#5a5465', Steel: '#5a8ea2', Fairy: '#e683dc' };
const STATUS = { brn: 'Burned', par: 'Paralysed', psn: 'Poisoned', tox: 'Badly poisoned', slp: 'Asleep', frz: 'Frozen' };
const STATS = { atk: 'Attack', def: 'Defence', spa: 'Sp. Atk', spd: 'Sp. Def', spe: 'Speed', accuracy: 'Accuracy', evasion: 'Evasion' };
const FIELD = { raindance: 'Rain', primordialsea: 'Heavy rain', sunnyday: 'Harsh sun', desolateland: 'Extreme sun', sandstorm: 'Sandstorm', snow: 'Snow', snowscape: 'Snow', hail: 'Hail' };
const SIDE = { stealthrock: 'Stealth Rock', spikes: 'Spikes', toxicspikes: 'Toxic Spikes', stickyweb: 'Sticky Web', reflect: 'Reflect', lightscreen: 'Light Screen', auroraveil: 'Aurora Veil', tailwind: 'Tailwind' };
const id = (s = '') => s.replace(/^(move|ability|item): /, '').toLowerCase().replace(/[^a-z0-9]/g, '');
const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };

const store = { get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } } };
let team = [], roster = {}, lead = 0, view, request = null, game = 0, queue = Promise.resolve(), sound = store.get('sound', false), music;

/* ---------- pictures ---------- */
function picture(img, mon, back = false) {
  const still = `${SPRITES}/gen5${back ? '-back' : ''}/${mon.sprite}.png`;
  img.onerror = () => { img.onerror = () => { img.onerror = null; img.src = `${SPRITES}/gen5/0.png`; }; img.src = still; };
  img.src = mon.animated ? `${SPRITES}/gen5ani${back ? '-back' : ''}/${mon.sprite}.gif` : still;
}
const spriteOf = (species) => roster[species] || { sprite: species.toLowerCase().replace(/[^a-z0-9-]/g, ''), animated: false };

/* ---------- setup ---------- */
const chosen = (name) => document.querySelector(`input[name=${name}]:checked`).value;
function loadTeams() {
  $('start').disabled = true; $('start').textContent = 'Loading...';
  $('shuffle').hidden = chosen('kind') !== 'random';
  worker.postMessage({ type: 'teams', kind: chosen('kind') });
}
function drawTeam() {
  $('team').replaceChildren(...team.map((p, i) => {
    const b = el('button', { type: 'button', onclick: () => { lead = i; drawTeam(); $('team').children[i].focus(); } });
    b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', i === lead); b.setAttribute('aria-label', p.species); b.tabIndex = i === lead ? 0 : -1;
    b.onkeydown = (e) => { const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (d) { e.preventDefault(); lead = (i + d + team.length) % team.length; drawTeam(); $('team').children[lead].focus(); } };
    const img = el('img', { alt: '', loading: 'lazy' }); picture(img, p); b.append(img); return b;
  }));
  const p = team[lead];
  $('leadinfo').textContent = `${p.species}, ${p.types.join(' and ')}. ${p.moves.join(', ')}.`;
}
function drawRecord() {
  const r = store.get('record', { red: 0, blue: 0 });
  $('record').textContent = r.red + r.blue ? `So far: you ${r.red}, Blue ${r.blue}.` : '';
}
document.querySelectorAll('input[name=kind]').forEach((i) => { i.onchange = loadTeams; });
document.querySelectorAll('input[name=level]').forEach((i) => { i.onchange = () => { $('taunt').textContent = { easy: 'Easy? Fine, I\'ll battle with my eyes closed.', medium: 'Finally, a proper battle!', hard: 'You asked for it. No crying to Gramps!' }[i.value]; }; });
$('shuffle').onclick = loadTeams;
$('start').onclick = () => {
  view = { p1: side(), p2: side(), weather: '', field: new Set() };
  $('log').replaceChildren(); $('text').textContent = ''; $('result').hidden = true; $('line').hidden = true;
  for (const n of ['mine', 'foe']) { $(n).className = `mon ${n} out`; $(n).removeAttribute('src'); }
  $('controls').hidden = $('say').hidden = false; $('moves').replaceChildren(); $('bench').replaceChildren(); $('ask').textContent = 'Blue wants to battle!';
  $('setup').hidden = true; $('battle').hidden = false; scrollTo(0, 0);
  game++; queue = Promise.resolve(); setBusy(true); drawHuds(); playMusic();
  worker.postMessage({ type: 'start', lead, difficulty: chosen('level') });
};
const side = () => ({ name: '', species: '', hp: 100, text: '', status: '', boosts: {}, left: 6, conditions: new Set() });

/* ---------- messages from the battle ---------- */
worker.onerror = () => { $('start').textContent = 'Couldn\'t load. Refresh to try again'; };
worker.onmessage = ({ data }) => {
  if (data.type === 'teams') {
    team = data.red; lead = 0; roster = Object.fromEntries([...data.red, ...data.blue].map((p) => [p.species, p]));
    drawTeam(); $('start').disabled = false; $('start').textContent = 'Battle!'; return;
  }
  if (data.game !== game) return;
  if (data.type === 'update') queue = queue.then(() => playOut(data)).catch(console.error);
  if (data.type === 'thinking') { $('ask').textContent = 'Blue is thinking...'; }
  if (data.type === 'refused') { request = data.request; $('text').textContent = data.why; drawControls(); setBusy(false); }
  if (data.type === 'line') talk(data.line);
};
const wait = (ms) => new Promise((r) => setTimeout(r, document.hidden ? 0 : ms));

async function playOut({ steps, line, request: next, over }) {
  const now = game;
  if (line && !over) talk(line);
  for (const s of steps) {
    if (now !== game) return;
    const pause = show(s);
    if (s.text) for (const t of s.text.split('\n').filter((x) => x.trim())) write(t.trim());
    if (pause) await wait(pause);
  }
  if (now !== game) return;
  if (over) return finish(over.winner, line);
  request = next;
  if (request.wait) { setBusy(true); worker.postMessage({ type: 'choose', choice: '' }); return; }
  drawControls(); setBusy(false);
  if (keyboard && document.activeElement === document.body) $('controls').querySelector('button:not(:disabled):not([hidden] *)')?.focus();
}

/** Updates the scene for one battle event. Returns how long to pause on it. */
function show({ args, from, text }) {
  const [cmd, who = '', a = '', b = ''] = args;
  const key = who.slice(0, 2), mon = view[key], img = key === 'p1' ? $('mine') : $('foe');
  switch (cmd) {
    case 'turn': $('turn').textContent = `Turn ${who}`; return 0;
    case 'switch': case 'drag': case 'replace': {
      const species = a.split(',')[0];
      Object.assign(mon, { name: who.replace(/^p\d[a-c]?: /, ''), species, boosts: {} }); health(mon, b);
      img.alt = species; img.classList.add('out'); picture(img, spriteOf(species), key === 'p1');
      requestAnimationFrame(() => img.classList.remove('out', 'hit', 'lunge')); cry(species); drawHuds(); return 800;
    }
    case 'detailschange': case '-formechange': { const species = a.split(',')[0]; mon.species = species; picture(img, spriteOf(species), key === 'p1'); drawHuds(); return 600; }
    case '-transform': { const other = view[key === 'p1' ? 'p2' : 'p1']; picture(img, spriteOf(other.species), key === 'p1'); return 600; }
    case 'move': flash(img, 'lunge'); return 750;
    case '-damage': case '-sethp': health(mon, a); if (cmd === '-damage') flash(img, 'hit'); drawHuds(); return from ? 700 : 650;
    case '-heal': health(mon, a); drawHuds(); return 650;
    case 'faint': mon.hp = 0; mon.text = '0'; mon.left--; img.classList.add('out'); drawHuds(); return 950;
    case '-status': mon.status = a; drawHuds(); return 650;
    case '-curestatus': if (mon.name === who.replace(/^p\d[a-c]?: /, '')) mon.status = ''; drawHuds(); return 450;
    case '-cureteam': mon.status = ''; drawHuds(); return 450;
    case '-boost': mon.boosts[a] = Math.min(6, (mon.boosts[a] || 0) + +b); drawHuds(); return 500;
    case '-unboost': mon.boosts[a] = Math.max(-6, (mon.boosts[a] || 0) - +b); drawHuds(); return 500;
    case '-setboost': mon.boosts[a] = +b; drawHuds(); return 500;
    case '-clearboost': mon.boosts = {}; drawHuds(); return 400;
    case '-clearallboost': view.p1.boosts = {}; view.p2.boosts = {}; drawHuds(); return 400;
    case '-clearnegativeboost': for (const k in mon.boosts) if (mon.boosts[k] < 0) delete mon.boosts[k]; drawHuds(); return 400;
    case '-swapboost': [view.p1.boosts, view.p2.boosts] = [view.p2.boosts, view.p1.boosts]; drawHuds(); return 400;
    case '-weather': view.weather = who === 'none' ? '' : FIELD[id(who)] || who; drawField(); return text ? 500 : 0;
    case '-fieldstart': view.field.add(who.replace(/^move: /, '')); drawField(); return 500;
    case '-fieldend': view.field.delete(who.replace(/^move: /, '')); drawField(); return 400;
    case '-sidestart': if (SIDE[id(a)]) mon.conditions.add(SIDE[id(a)]); drawHuds(); return 500;
    case '-sideend': mon.conditions.delete(SIDE[id(a)]); drawHuds(); return 400;
    default: return text ? 550 : 0;
  }
}
function health(mon, condition) {
  const [hp, status = ''] = condition.split(' ');
  const [now, max = 100] = hp.split('/').map(Number);
  mon.hp = status === 'fnt' ? 0 : Math.max(now ? 1 : 0, (now / max) * 100);
  mon.status = status === 'fnt' ? '' : status;
  mon.text = mon === view.p1 ? `${now} / ${max}` : `${Math.ceil(mon.hp)}%`;
}
function flash(img, name) { img.classList.remove('hit', 'lunge'); void img.offsetWidth; img.classList.add(name); }

/* ---------- drawing ---------- */
const bar = (pct) => { const i = el('i', { className: pct <= 20 ? 'low' : pct <= 50 ? 'mid' : '' }); i.style.width = `${pct}%`; return i; };
function drawHuds() {
  for (const [key, node] of [['p1', $('minehud')], ['p2', $('foehud')]]) {
    const m = view[key];
    if (!m.name) { node.replaceChildren(); continue; }
    if (!node.firstChild) node.append(el('div', { className: 'top' }), el('div', { className: 'hp' }, bar(100)), el('div', { className: 'tags' }));
    const [top, hp, tags] = node.children;
    top.replaceChildren(el('span', { className: 'name', textContent: m.species }), el('span', { textContent: m.text }));
    hp.firstChild.style.width = `${m.hp}%`; hp.firstChild.className = bar(m.hp).className;
    const balls = el('span', { className: 'balls' }, ...Array.from({ length: 6 }, (_, i) => el('i', { className: i < m.left ? '' : 'gone' })));
    balls.setAttribute('role', 'img'); balls.setAttribute('aria-label', `${m.left} left`);
    tags.replaceChildren(balls,
      ...(m.status ? [el('span', { className: 'tag bad', textContent: STATUS[m.status] || m.status })] : []),
      ...Object.entries(m.boosts).filter(([, n]) => n).map(([k, n]) => el('span', { className: `tag ${n > 0 ? 'up' : 'bad'}`, textContent: `${STATS[k] || k} ${n > 0 ? '+' : '−'}${Math.abs(n)}` })),
      ...[...m.conditions].map((c) => el('span', { className: 'tag', textContent: c })));
  }
}
function drawField() { $('field').textContent = [view.weather, ...view.field].filter(Boolean).join(', '); }
function drawControls() {
  const { force, moves, team: mine, trapped } = request;
  $('ask').textContent = force ? 'Who goes in next?' : `What will ${mine.find((p) => p.active)?.name || 'you'} do?`;
  $('moves').hidden = force; $('about').hidden = force; $('about').textContent = '';
  $('benchhead').textContent = trapped ? 'Switch (trapped)' : 'Switch'; $('benchhead').hidden = force;
  $('moves').replaceChildren(...moves.map((m) => {
    const facts = [m.type, m.category === 'Status' ? 'Status' : m.power ? `${m.power} power` : m.category, m.accuracy && m.accuracy < 100 ? `${m.accuracy}% to hit` : '', `${m.pp}/${m.max} PP`].filter(Boolean).join(', ');
    const b = el('button', { type: 'button', className: 'move', disabled: !m.choice, onclick: () => choose(m.choice) }, el('b', { textContent: m.name }), el('small', { textContent: facts }), el('small', { className: 'hint', textContent: m.hint }));
    b.style.setProperty('--t', TYPES[m.type] || '#777');
    b.onmouseenter = b.onfocus = () => { $('about').textContent = m.about; };
    b.title = m.about; return b;
  }));
  $('bench').replaceChildren(...mine.map((p) => {
    const img = el('img', { alt: '' }); picture(img, { ...p, animated: false });
    const pct = p.max ? (p.hp / p.max) * 100 : 0;
    const b = el('button', { type: 'button', disabled: !p.choice, onclick: () => choose(p.choice) }, img, el('span', { textContent: p.name }), el('div', { className: 'hp' }, bar(pct)));
    b.setAttribute('aria-label', `${p.name}, ${p.active ? 'already out' : p.hp ? `${Math.round(pct)}% HP${p.status ? `, ${STATUS[p.status]}` : ''}` : 'fainted'}`);
    return b;
  }));
}
function setBusy(b) { $('controls').classList.toggle('busy', b); $('controls').inert = b; }
let keyboard = false;
function choose(choice) { keyboard = document.activeElement?.matches(':focus-visible') ?? false; setBusy(true); worker.postMessage({ type: 'choose', choice }); }
function write(t, cls = '') {
  const turn = /^=+\s*Turn (\d+)/i.exec(t);
  if (turn) { $('log').append(el('li', { className: 'turn', textContent: `Turn ${turn[1]}` })); return; }
  if (!cls) $('text').textContent = t;
  $('log').append(el('li', { className: cls, textContent: t })); $('log').scrollTop = $('log').scrollHeight;
}
let quiet;
function talk(line) {
  if (!line) return;
  $('line').textContent = line; $('line').hidden = false; write(`Blue: ${line}`, 'talked');
  clearTimeout(quiet); quiet = setTimeout(() => { $('line').hidden = true; }, 7000 + line.length * 40);
}
function finish(winner, line) {
  const r = store.get('record', { red: 0, blue: 0 });
  if (winner === 'Red') r.red++; if (winner === 'Blue') r.blue++;
  store.set('record', r); stopMusic(); setBusy(true); $('line').hidden = $('controls').hidden = $('say').hidden = true;
  $('result').replaceChildren(el('strong', { textContent: winner === 'Red' ? 'You beat Blue!' : winner === 'Blue' ? 'Blue wins' : 'It\'s a draw' }),
    el('p', { className: 'bubble', textContent: line }), el('p', { textContent: `You ${r.red}, Blue ${r.blue}` }),
    el('div', {}, el('button', { className: 'go', type: 'button', textContent: 'Rematch', onclick: rematch }), el('button', { className: 'plain', type: 'button', textContent: 'Change teams or level', onclick: leave })));
  write(`Blue: ${line}`, 'talked'); $('result').hidden = false; $('result').querySelector('.go').focus();
}
function rematch() { $('start').click(); }
function leave() { game++; stopMusic(); $('battle').hidden = true; $('setup').hidden = false; drawRecord(); loadTeams(); scrollTo(0, 0); }
let sure;
$('quit').onclick = () => {
  if ($('quit').textContent === 'Give up') { $('quit').textContent = 'Really give up?'; clearTimeout(sure); sure = setTimeout(() => { $('quit').textContent = 'Give up'; }, 3000); return; }
  $('quit').textContent = 'Give up';
  const r = store.get('record', { red: 0, blue: 0 }); r.blue++; store.set('record', r); leave();
};
$('say').onsubmit = (e) => {
  e.preventDefault(); const text = $('words').value.trim(); if (!text || !$('result').hidden) return;
  $('words').value = ''; write(`You: ${text}`, 'you'); worker.postMessage({ type: 'say', text });
};

/* ---------- sound, off until asked for ---------- */
const AUDIO = 'https://play.pokemonshowdown.com/audio';
function playMusic() { if (!sound) return; music ||= Object.assign(new Audio(`${AUDIO}/bw-rival.mp3`), { loop: true, volume: 0.25 }); music.play().catch(() => {}); }
function stopMusic() { if (music) { music.pause(); music.currentTime = 0; } }
function cry(species) { if (!sound || document.hidden) return; const a = new Audio(`${AUDIO}/cries/${spriteOf(species).sprite}.mp3`); a.volume = 0.35; a.play().catch(() => {}); }
function drawSound() { $('sound').textContent = `Sound: ${sound ? 'on' : 'off'}`; $('sound').setAttribute('aria-pressed', sound); }
$('sound').onclick = () => { sound = !sound; store.set('sound', sound); drawSound(); if (sound) playMusic(); else stopMusic(); };

drawSound(); drawRecord(); loadTeams();
