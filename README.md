# Tidebound Banner

[![make.fun · best-turn-based-tactics-game-20261213-1600](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/AryFlows/best-turn-based-tactics-game-20261213-1600/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/AryFlows/best-turn-based-tactics-game-20261213-1600/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)

A complete turn-based tactics game: six banner-knight classes (Blade, Lance, Archer, Mage, Cleric, Scout) fight ember raiders across three campaign missions — rout them at the ford, seize the banner fort, hold the high road.

- **Grid + terrain:** 12×9 battlefield; forest (+20% cover), hills (+1 range, +10% hit), fort (+30% cover), river/walls block movement and sight, bridges and roads.
- **Readable decisions:** blue movement overlay with terrain costs, red attack range, path preview, damage preview with named modifiers, counterattack warnings, and combat-log reasons for every miss.
- **Telegraphed enemies:** intent bubbles (⚔ target / ➜ advance), initiative turn-order strip, danger-zone toggle; AI hunts the wounded, uses cover, fears counters; boss war-cry splash.
- **Combinable abilities:** Mark→Volley, Shove→Storm Blast, Rally→charge, Mend, Brace, Pierce, Ember Hex, Venom, Dash — AP costs and cooldowns.
- **Polish:** animations, particles, floating damage, screen shake, WebAudio bleeps with mute, undo, win/lose screens with stars, keyboard + mouse.

## Run

Open `game/index.html` in a browser (or serve `game/` statically). No build step, no network, no external assets.

Screenshot staging: `?shot=cover|ranges|mission|victory`. Scripted full-battle validation: `?auto=1`.

Entrypoint: `node main.ts` copies `game/` + `screenshots/` to `MAKEFUN_OUTPUT_DIR` (or `/output`) and writes `dossier.json`.
