<div align="center">

# Rival Battle

Battle Blue, a Pokémon rival who thinks for himself and trash-talks you the whole way. It runs in your browser, with no account and nothing to install.

[![Play it here](https://img.shields.io/badge/Play%20it%20here-a84b00?style=for-the-badge)](https://rival-battle.mobius-api-monitor.workers.dev)

[![Tests](https://github.com/Anasarfeen123/poke-ai/actions/workflows/test.yml/badge.svg)](https://github.com/Anasarfeen123/poke-ai/actions/workflows/test.yml) [![Licence: MIT](https://img.shields.io/badge/licence-MIT-59636e)](LICENSE)

![A battle in progress: Blue's Pokémon on the far side, yours in front, and Blue taunting you in a speech bubble](docs/battle.png)

</div>

## Playing

You're Red. Choose the classic teams (Red's and Blue's own) or six random Pokémon each, pick who goes first, and pick how good Blue is:

| Level | How Blue plays |
|---|---|
| Easy | Tries each move once, and often takes a worse one |
| Medium | Tries every option against your two likeliest replies |
| Hard | Tries every option against three replies, then plays two more turns ahead |

Type in the box to talk back to Blue. He answers.

## How Blue works

1. **He tests his options.** The battle runs on [Pokémon Showdown's](https://github.com/smogon/pokemon-showdown) rules, in your browser. Blue copies the battle, plays each option out against what you might do, and scores the result.
2. **He doesn't peek.** Before thinking, he swaps your real team for what he has seen so far. Moves, items, abilities and stats you haven't shown are replaced with ordinary guesses. His copies use different dice, so he can't foresee critical hits or misses either.
3. **A language model gives him a voice.** When two or three options are about equally good, Gemma 4 picks the one that suits his style. It also writes his lines. If it's slow, unavailable or over the free daily limit, the game carries on with his own choice and some stock lines.

`npm run arena` plays Blue against simple opponents, so you can check that a change really makes him stronger.

## Running it yourself

You need Node 22 or newer. Blue's voice uses Cloudflare Workers AI, so `npm run dev` asks you to sign in to Cloudflare; put your own account ID in `wrangler.jsonc` first.

```
npm install
npm run dev      # play at http://localhost:8787
npm test
npm run deploy
```

| Path | What's there |
|---|---|
| `src/engine/` | Rules, teams, what Blue has seen, and how he decides |
| `src/battle.worker.js` | Runs a battle in the background of the page |
| `src/server/` | The small server that asks the language model |
| `src/ui/` | The page |

## The first version

This began as a Python bot that played on a bundled Showdown server, where only one person could play at a time. It's kept under the [`python-version`](https://github.com/Anasarfeen123/poke-ai/tree/python-version) tag.

## Credits

The code is under the [MIT licence](LICENSE). Battle rules come from Pokémon Showdown through the [@pkmn](https://github.com/pkmn/ps) packages, also MIT. Sprites and sounds load from Pokémon Showdown and aren't part of this repo. The fonts are Pixelify Sans and Atkinson Hyperlegible Next.

This is an unofficial fan project. Pokémon belongs to Nintendo, Game Freak and The Pokémon Company, who have nothing to do with it.
