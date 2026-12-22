# Poké AI

Battle a language model at Pokémon. You play in your browser against **Blue**, a cocky rival who picks each move with an AI model and trash-talks you in the chat.

It runs its own copy of [Pokémon Showdown](https://github.com/smogon/pokemon-showdown), so battles use the full competitive rules.

## How Blue decides

1. A rules-based ranker scores every legal move and switch, looking at things like type matchups, entry hazards, setup moves and recovery.
2. The ranked options and the state of the battle go to the language model.
3. The model picks one, explains why in a sentence and adds a line in character.

You choose easy, medium or hard before a battle, and can ask for a rematch afterwards.

## Run it

You need Python 3.10+ and Node.js 22.

```bash
git clone https://github.com/Anasarfeen123/poke-ai.git
cd poke-ai

python -m venv venv
source venv/bin/activate
pip install -r requirements.txt

cd pokemon-showdown
npm install
node build
cd ..
```

Then [choose a model](#choose-a-model) and start it, for example with Ollama:

```bash
ollama pull qwen2.5:7b
python play.py --provider ollama
```

Your browser opens at <http://localhost:8000>. Choose a name, pick a difficulty and accept Blue's challenge.

### With Docker

```bash
docker build -t poke-ai .
docker run -p 8000:8000 poke-ai
```

The container uses Puter, so read the note below first.

## Choose a model

| Provider | Command | What it needs |
|---|---|---|
| Ollama | `python play.py --provider ollama --model qwen2.5:7b` | [Ollama](https://ollama.com) running on your computer |
| Gemini | `python play.py --provider gemini` | `GEMINI_API_KEY` set in your environment |
| Puter (default) | `python play.py` | See the note below |

> [!WARNING]
> The Puter address this project uses stopped responding (last checked December 2026), so choose Ollama or Gemini. When no model answers, Blue still plays, but just uses the first move available unless the ranker finds an obvious choice.

To change the battle format, Blue's team and other settings, run `python play.py --wizard`.

## How it's organised

| File | What it does |
|---|---|
| `play.py` | Opens the browser and starts everything |
| `AI.py` | Starts the Showdown server and runs battles and rematches |
| `assistant_player.py` | Blue: reads the battle, chooses actions and chats |
| `battle_hybrid.py` | The rules-based ranker |
| `prompt_builder.py` | Describes the battle to the model |
| `llm_client.py` | Connects to Gemini, Ollama and Puter |
| `config_manager.py` | Teams, settings and the setup wizard |
| `pokemon-showdown/` | A copy of the Showdown server, under its own MIT licence |

## Credits

Built on [Pokémon Showdown](https://github.com/smogon/pokemon-showdown) and [poke-env](https://github.com/hsahovic/poke-env). This is an unofficial fan project, not affiliated with Nintendo, Game Freak or The Pokémon Company.
