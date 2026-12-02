// main.js — boots Orbit Guard: wires canvas, input, sound and world into the
// frame loop, and owns the state transitions the world leaves to the shell
// (starting, pausing, restarting). Opened with ?shot=<scene>&seed=<n> it
// instead builds one deterministic frame for the maker's screenshots.

import { VIEW } from './config.js';
import { createWorld, startRun, stepWorld, GameState } from './world.js';
import { liveRng } from './random.js';
import { Input } from './input.js';
import { SoundEngine } from './sound.js';
import { drawScene } from './render.js';
import { parseShotRequest, buildShotScene } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

const shot = parseShotRequest(window.location.search);
if (shot !== null) {
  const world = buildShotScene(shot.name, shot.seed);
  drawScene(ctx, world, { muted: false });
  requestAnimationFrame(() => {
    drawScene(ctx, world, { muted: false });
    window.__shotReady = true;
  });
} else {
  runGame();
}

function runGame() {
  const sound = new SoundEngine();
  const input = new Input(canvas);
  const world = createWorld(liveRng());
  let last = performance.now();
  let accumulator = 0;
  const STEP = 1 / 120;

  const frame = (now) => {
    requestAnimationFrame(frame);
    let elapsed = (now - last) / 1000;
    last = now;
    if (elapsed > 0.25) elapsed = 0.25;
    accumulator += elapsed;

    handleShellKeys(world, input, sound);
    const record = input.frame();
    while (accumulator >= STEP) {
      stepWorld(world, STEP, record, sound);
      accumulator -= STEP;
    }
    drawScene(ctx, world, { muted: sound.muted });
    input.endFrame();
  };
  requestAnimationFrame(frame);
}

function handleShellKeys(world, input, sound) {
  if (input.wasPressed('KeyM')) sound.toggleMuted();

  if (world.state === GameState.TITLE) {
    if (input.wasPressed('Enter') || input.wasPressed('Space') || input.takeClick()) {
      sound.unlock();
      startRun(world, sound);
    }
    return;
  }
  if (world.state === GameState.GAMEOVER) {
    if (input.wasPressed('Enter') || input.wasPressed('Space') || input.takeClick()) {
      sound.unlock();
      startRun(world, sound);
    }
    return;
  }
  // Playing.
  if (input.wasPressed('KeyP') || input.wasPressed('Escape')) {
    world.paused = !world.paused;
  }
  if (input.takeClick()) sound.unlock();
}
