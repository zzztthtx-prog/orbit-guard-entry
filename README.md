# Orbit Guard

An original arcade game for the make.fun "Make the best arcade game" bounty.

You are the last shield of a small blue planet. Meteors rain in from deep
space on every side; all that stands between them and the surface is one
orbital shield arc that you swing around the planet. Block every rock you
can, chain blocks to raise the combo multiplier, and hold the line wave
after wave.

## Play

Open `game/index.html` in a desktop browser (or serve `game/` with any
static file server). No network, no build step.

- **Mouse** — the shield follows your pointer around the planet
- **← → / A D** — rotate the shield from the keyboard
- **P / Esc** — pause, **M** — mute, **Enter / click** — start and restart

Blocking a meteor scores points times the combo multiplier; a meteor that
reaches the planet costs one hull plate and resets the combo. Clear a wave
for a bonus, and every third wave cleared patches one hull plate back.
Survive as many waves as you can.

## Layout

- `main.ts` — the hand-in program: copies `game/` and `screenshots/` to the
  output directory and writes `dossier.json` with the vendored library
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged
- `game/` — the game itself: `index.html`, `style.css`, and ES modules under
  `game/src/` (`config`, `random`, `sound`, `world`, `input`, `render`,
  `shots`, `main` — one job each)
- `screenshots/` — four renders of the game taken from its own code
- `shots.json` — the deterministic scenes the screenshots were taken from

## Hand in

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

MIT licensed, © 2026 James.
