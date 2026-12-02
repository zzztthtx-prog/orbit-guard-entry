// shots.js — deterministic screenshot scenes. The game's page, opened with
// ?shot=<scene>&seed=<n>, builds one composed moment with a seeded world,
// renders it, and raises window.__shotReady so the maker's screenshot tool
// knows the frame is final. Same seed, same frame, every time.

import { createRng } from './random.js';
import { createWorld, startRun, stepWorld, showBanner, GameState } from './world.js';
import { METEOR_KINDS } from './config.js';

const FIXED_DT = 1 / 60;
const IDLE_INPUT = { pointerAngle: null, turn: 0 };

export function parseShotRequest(search) {
  const params = new URLSearchParams(search);
  const name = params.get('shot');
  if (name === null) return null;
  const seed = Number(params.get('seed') ?? 1) || 1;
  return { name, seed };
}

export function buildShotScene(name, seed) {
  switch (name) {
    case 'battle':
      return battleScene(seed);
    case 'wave':
      return waveScene(seed);
    case 'over':
      return gameOverScene(seed);
    case 'title':
    default:
      return titleScene(seed);
  }
}

function stepSeconds(world, seconds, input = IDLE_INPUT) {
  const steps = Math.round(seconds / FIXED_DT);
  for (let i = 0; i < steps; i++) stepWorld(world, FIXED_DT, input, null);
}

function titleScene(seed) {
  const world = createWorld(createRng(seed * 101 + 7));
  stepSeconds(world, 2.6);
  return world;
}

function battleScene(seed) {
  const world = createWorld(createRng(seed * 313 + 11));
  startRun(world, null);
  world.wave = 3;
  world.hull = 99; // the rehearsal cannot end the run mid-scene
  let heading = -0.6;
  for (let i = 0; i < 60 * 4; i++) {
    heading += 0.011;
    stepWorld(world, FIXED_DT, { pointerAngle: heading, turn: 0 }, null);
  }
  // Compose the money frame: a fresh block bursting on the shield.
  world.state = GameState.PLAYING;
  world.planet.wrecked = false;
  world.hull = 2;
  world.score = 1240;
  world.best = 5120;
  world.chain = 14;
  world.stats.blocked = 41;
  world.stats.bestChain = 14;
  world.banner = null;
  placeMeteor(world, world.shield.angle + 0.12, 150, 'rock');
  placeMeteor(world, world.shield.angle - 1.5, 290, 'swift');
  placeMeteor(world, world.shield.angle + 2.4, 380, 'ember');
  placeMeteor(world, world.shield.angle + 3.7, 330, 'rock');
  const burstAt = world.shield.angle;
  world.particles.push(...burstParticles(world, burstAt));
  world.popups.push({
    x: 480 + Math.cos(burstAt) * 150,
    y: 368 + Math.sin(burstAt) * 150 - 18,
    text: '+60 x3',
    color: '#ffd94d',
    life: 0.95,
  });
  stepSeconds(world, 0.12);
  world.popups[world.popups.length - 1].life = 0.95;
  return world;
}

function waveScene(seed) {
  const world = createWorld(createRng(seed * 719 + 3));
  startRun(world, null);
  world.wave = 4;
  world.score = 2310;
  world.best = 5120;
  world.chain = 8;
  world.hull = 3;
  world.stats.blocked = 63;
  world.spawnedThisWave = 0;
  placeMeteor(world, -2.2, 400, 'splitter');
  placeMeteor(world, 0.4, 430, 'rock');
  placeMeteor(world, 2.6, 460, 'splitter');
  placeMeteor(world, 1.5, 500, 'swift');
  world.shield.angle = -2.0;
  world.shield.target = -2.0;
  showBanner(world, 'WAVE 4', 'SPLITTERS INBOUND', 99);
  stepSeconds(world, 0.25);
  // Hold the banner mid-life at full strength for the frame: a normal
  // duration with the clock set where its fade envelope is flat.
  world.banner.dur = 1.6;
  world.banner.t = 0.55;
  return world;
}

function gameOverScene(seed) {
  const world = createWorld(createRng(seed * 157 + 5));
  startRun(world, null);
  world.state = GameState.GAMEOVER;
  world.planet.wrecked = true;
  world.hull = 0;
  world.wave = 6;
  world.score = 3860;
  world.best = 5120;
  world.chain = 0;
  world.stats = { blocked: 87, bestChain: 23 };
  world.banner = null;
  world.shockwaves.push({ x: 480, y: 368, r: 120, life: 0.8 });
  for (let i = 0; i < 34; i++) {
    const a = world.rng.range(0, Math.PI * 2);
    const d = world.rng.range(20, 90);
    world.particles.push({
      x: 480 + Math.cos(a) * d,
      y: 368 + Math.sin(a) * d,
      vx: Math.cos(a) * world.rng.range(20, 120),
      vy: Math.sin(a) * world.rng.range(20, 120),
      life: world.rng.range(0.4, 1.1),
      maxLife: 1.1,
      size: world.rng.range(1.6, 3.6),
      color: world.rng.pick(['#ffb37a', '#ffd94d', '#6ee7ff', '#c98d5f']),
    });
  }
  stepSeconds(world, 0.5);
  return world;
}

// A meteor on a collision course, placed by heading and distance so scenes
// read clearly: it aims at the planet like a real spawn.
function placeMeteor(world, heading, distance, kind) {
  const spec = METEOR_KINDS[kind];
  const x = 480 + Math.cos(heading) * distance;
  const y = 368 + Math.sin(heading) * distance;
  const speed = 170 * spec.speed;
  world.meteors.push({
    x, y,
    vx: -Math.cos(heading) * speed,
    vy: -Math.sin(heading) * speed,
    kind,
    radius: spec.radius,
    spin: heading * 2,
    spinRate: 0.8,
    deflected: false,
    life: 0,
    seed: Math.floor(world.rng.next() * 1e9),
    trail: kind === 'ember' ? emberTrail(x, y, heading) : [],
  });
}

function emberTrail(x, y, heading) {
  const trail = [];
  for (let i = 1; i <= 8; i++) {
    trail.push({ x: x + Math.cos(heading) * i * 9, y: y + Math.sin(heading) * i * 9, life: 0.32 - i * 0.03 });
  }
  return trail;
}

function burstParticles(world, heading) {
  const x = 480 + Math.cos(heading) * 96;
  const y = 368 + Math.sin(heading) * 96;
  const out = [];
  for (let i = 0; i < 16; i++) {
    const a = world.rng.range(0, Math.PI * 2);
    const v = world.rng.range(50, 230);
    out.push({
      x, y,
      vx: Math.cos(a) * v,
      vy: Math.sin(a) * v,
      life: world.rng.range(0.35, 0.8),
      maxLife: 0.8,
      size: world.rng.range(1.5, 3.4),
      color: world.rng.pick(['#6ee7ff', '#e8fbff', '#ffd94d']),
    });
  }
  return out;
}
