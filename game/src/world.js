// world.js — the whole simulation of Orbit Guard: planet, shield, meteors,
// particles, waves, combo and score. It knows nothing about the DOM; input
// arrives as plain data and sound is an optional sink, so screenshot scenes
// can step the same world deterministically.

import {
  VIEW,
  PLANET,
  SHIELD,
  METEOR_KINDS,
  meteorWeights,
  wavePlan,
  comboMultiplier,
} from './config.js';
import { angleDelta, angleLerp, clamp } from './random.js';

export const GameState = {
  TITLE: 'title',
  PLAYING: 'playing',
  GAMEOVER: 'gameover',
};

const BEST_KEY = 'orbitGuardBest';
const SPAWN_DISTANCE = 660;
const DESPAWN_DISTANCE = 820;

export function createWorld(rng) {
  return {
    rng,
    state: GameState.TITLE,
    paused: false,
    time: 0,
    score: 0,
    best: loadBest(),
    chain: 0,
    hull: PLANET.maxHull,
    wave: 0,
    planet: { spin: 0, hitFlash: 0, wrecked: false },
    shield: { angle: -Math.PI / 2, target: -Math.PI / 2, angVel: 0, blockPulse: 0, trail: [] },
    meteors: [],
    particles: [],
    popups: [],
    shockwaves: [],
    spawnTimer: 0,
    spawnedThisWave: 0,
    betweenTimer: 0,
    banner: null,
    shake: 0,
    redFlash: 0,
    ambientTimer: 1,
    stats: { blocked: 0, bestChain: 0 },
  };
}

export function startRun(world, sound) {
  world.state = GameState.PLAYING;
  world.paused = false;
  world.score = 0;
  world.chain = 0;
  world.hull = PLANET.maxHull;
  world.planet.wrecked = false;
  world.meteors.length = 0;
  world.particles.length = 0;
  world.popups.length = 0;
  world.shockwaves.length = 0;
  world.stats = { blocked: 0, bestChain: 0 };
  beginWave(world, 1, sound);
  sound?.start();
}

export function beginWave(world, wave, sound) {
  world.wave = wave;
  const plan = wavePlan(wave);
  world.spawnedThisWave = 0;
  world.spawnTimer = 0.7;
  world.betweenTimer = 0;
  const warnings = {
    2: 'SWIFT ROCKS INBOUND',
    4: 'SPLITTERS INBOUND',
    5: 'EMBERS INBOUND',
  };
  showBanner(world, `WAVE ${wave}`, warnings[wave] ?? pickWaveMotto(world.rng, wave), 1.6);
  sound?.waveStart();
}

function pickWaveMotto(rng, wave) {
  const mottos = ['HOLD THE LINE', 'THEY KEEP COMING', 'STAY ON THE SHIELD', 'NO WAY THROUGH', 'FOR THE BLUE DOT'];
  return mottos[Math.floor(rng.next() * mottos.length)] ?? mottos[0];
}

export function showBanner(world, text, sub, dur) {
  world.banner = { text, sub, t: 0, dur };
}

export function stepWorld(world, dt, input, sound) {
  world.time += dt;
  world.planet.spin += dt * 0.05;
  if (world.planet.hitFlash > 0) world.planet.hitFlash = Math.max(0, world.planet.hitFlash - dt * 2.4);
  if (world.shield.blockPulse > 0) world.shield.blockPulse = Math.max(0, world.shield.blockPulse - dt * 5);
  if (world.redFlash > 0) world.redFlash = Math.max(0, world.redFlash - dt * 1.8);
  if (world.shake > 0) world.shake = Math.max(0, world.shake - dt * 1.7);
  if (world.banner !== null) {
    world.banner.t += dt;
    if (world.banner.t >= world.banner.dur) world.banner = null;
  }
  stepShield(world, dt, input);
  stepFx(world, dt);
  if (world.paused) return;

  if (world.state === GameState.TITLE) {
    stepAmbient(world, dt);
    stepMeteors(world, dt, sound, true);
    return;
  }
  if (world.state !== GameState.PLAYING) {
    stepMeteors(world, dt, sound, true);
    return;
  }

  const plan = wavePlan(world.wave);
  if (world.betweenTimer > 0) {
    world.betweenTimer -= dt;
    if (world.betweenTimer <= 0) beginWave(world, world.wave + 1, sound);
  } else if (world.spawnedThisWave < plan.count) {
    world.spawnTimer -= dt;
    if (world.spawnTimer <= 0) {
      spawnMeteor(world);
      world.spawnedThisWave += 1;
      world.spawnTimer = plan.spawnInterval * world.rng.range(0.72, 1.28);
    }
  }
  stepMeteors(world, dt, sound, false);

  const waveDone =
    world.betweenTimer <= 0 &&
    world.spawnedThisWave >= plan.count &&
    !world.meteors.some((m) => !m.deflected);
  if (waveDone && world.state === GameState.PLAYING) clearWave(world, sound);
}

function stepShield(world, dt, input) {
  const shield = world.shield;
  if (world.state === GameState.TITLE) {
    shield.target = -Math.PI / 2 + Math.sin(world.time * 0.4) * 0.9;
  } else if (input.turn !== 0) {
    shield.target += input.turn * SHIELD.keyTurnRate * dt;
  } else if (input.pointerAngle !== null) {
    shield.target = input.pointerAngle;
  }
  const before = shield.angle;
  const blend = 1 - Math.exp(-SHIELD.followRate * dt);
  shield.angle = angleLerp(shield.angle, shield.target, blend);
  shield.angVel = dt > 0 ? angleDelta(before, shield.angle) / dt : 0;
  shield.trail.unshift(shield.angle);
  if (shield.trail.length > 9) shield.trail.pop();
}

function spawnMeteor(world) {
  const rng = world.rng;
  const kind = pickKind(rng, world.wave);
  const spec = METEOR_KINDS[kind];
  const plan = wavePlan(world.wave);
  const heading = rng.range(0, Math.PI * 2);
  const x = VIEW.centerX + Math.cos(heading) * SPAWN_DISTANCE;
  const y = VIEW.centerY + Math.sin(heading) * SPAWN_DISTANCE;
  // Aim at the planet with a small spread: most rocks are a real threat, a
  // few shave past the limb and must be left alone or taken for points.
  const aimX = VIEW.centerX + rng.range(-24, 24);
  const aimY = VIEW.centerY + rng.range(-24, 24);
  const dx = aimX - x;
  const dy = aimY - y;
  const len = Math.hypot(dx, dy) || 1;
  const speed = plan.baseSpeed * spec.speed * rng.range(0.88, 1.16);
  world.meteors.push({
    x, y,
    vx: (dx / len) * speed,
    vy: (dy / len) * speed,
    kind,
    radius: spec.radius * rng.range(0.85, 1.2),
    spin: rng.range(0, Math.PI * 2),
    spinRate: rng.range(-1.6, 1.6),
    deflected: false,
    life: 0,
    seed: Math.floor(rng.next() * 1e9),
    trail: [],
  });
}

function pickKind(rng, wave) {
  const weights = meteorWeights(wave);
  let total = 0;
  for (const key of Object.keys(weights)) total += weights[key];
  let roll = rng.next() * total;
  for (const [key, weight] of Object.entries(weights)) {
    roll -= weight;
    if (roll <= 0) return key;
  }
  return 'rock';
}

// Decorative passers-by for the title screen: aimed wide of the planet.
function stepAmbient(world, dt) {
  world.ambientTimer -= dt;
  if (world.ambientTimer <= 0 && world.meteors.length < 3) {
    world.ambientTimer = world.rng.range(1.4, 2.6);
    const rng = world.rng;
    const heading = rng.range(0, Math.PI * 2);
    const x = VIEW.centerX + Math.cos(heading) * SPAWN_DISTANCE;
    const y = VIEW.centerY + Math.sin(heading) * SPAWN_DISTANCE;
    const miss = rng.range(240, 330) * (rng.chance(0.5) ? 1 : -1);
    const tx = VIEW.centerX + Math.cos(heading + Math.PI / 2) * miss;
    const ty = VIEW.centerY + Math.sin(heading + Math.PI / 2) * miss;
    const dx = tx - x;
    const dy = ty - y;
    const len = Math.hypot(dx, dy) || 1;
    const speed = rng.range(60, 95);
    world.meteors.push({
      x, y, vx: (dx / len) * speed, vy: (dy / len) * speed,
      kind: 'rock', radius: rng.range(9, 14),
      spin: rng.range(0, 6), spinRate: rng.range(-1, 1),
      deflected: true, life: 99, seed: Math.floor(rng.next() * 1e9), trail: [],
    });
  }
}

function stepMeteors(world, dt, sound, harmless) {
  const cx = VIEW.centerX;
  const cy = VIEW.centerY;
  for (const m of world.meteors) {
    m.x += m.vx * dt;
    m.y += m.vy * dt;
    m.spin += m.spinRate * dt;
    if (m.kind === 'ember' && !m.deflected) {
      m.trail.push({ x: m.x, y: m.y, life: 0.32 });
      if (m.trail.length > 14) m.trail.shift();
    }
    for (const t of m.trail) t.life -= dt;
    m.trail = m.trail.filter((t) => t.life > 0);
    if (m.deflected) {
      m.life -= dt;
      continue;
    }
    if (harmless) continue;
    const dx = m.x - cx;
    const dy = m.y - cy;
    const dist = Math.hypot(dx, dy) || 0.001;
    // Shield contact: inside the orbit band and within the arc's sweep.
    if (dist <= SHIELD.bandOuter + m.radius && dist >= SHIELD.bandInner - m.radius) {
      const spread = Math.abs(angleDelta(Math.atan2(dy, dx), world.shield.angle));
      const reach = SHIELD.arcHalfAngle + Math.atan2(m.radius, dist);
      if (spread <= reach) {
        blockMeteor(world, m, dist, sound);
        continue;
      }
    }
    if (dist <= PLANET.radius + m.radius * 0.45) {
      hitPlanet(world, m, sound);
    }
  }
  world.meteors = world.meteors.filter((m) => {
    if (m.gone) return false;
    if (m.deflected && m.life <= 0) return false;
    const dx = m.x - cx;
    const dy = m.y - cy;
    return Math.hypot(dx, dy) <= DESPAWN_DISTANCE;
  });
}

function blockMeteor(world, m, dist, sound) {
  const cx = VIEW.centerX;
  const cy = VIEW.centerY;
  const nx = (m.x - cx) / dist;
  const ny = (m.y - cy) / dist;
  const incoming = Math.hypot(m.vx, m.vy);
  const tangentialKick = world.shield.angVel * SHIELD.orbitRadius * 0.55;
  m.vx = nx * Math.max(250, incoming * 0.95) + -ny * tangentialKick;
  m.vy = ny * Math.max(250, incoming * 0.95) + nx * tangentialKick;
  m.deflected = true;
  m.life = 1.15;
  world.shield.blockPulse = 1;
  world.stats.blocked += 1;
  world.chain += 1;
  world.stats.bestChain = Math.max(world.stats.bestChain, world.chain);
  const multiplier = comboMultiplier(world.chain);
  const gained = METEOR_KINDS[m.kind].score * multiplier;
  world.score += gained;
  addPopup(world, m.x, m.y - m.radius - 6, multiplier > 1 ? `+${gained} x${multiplier}` : `+${gained}`, multiplier >= 3 ? '#ffd94d' : '#bfe9ff');
  burst(world, m.x, m.y, METEOR_KINDS[m.kind].color, 13, 190);
  if (m.kind === 'splitter') {
    splitMeteor(world, m);
    sound?.split();
  } else {
    sound?.block(world.chain);
  }
}

function splitMeteor(world, m) {
  const rng = world.rng;
  for (const side of [-1, 1]) {
    const angle = Math.atan2(m.vy, m.vx) + side * rng.range(0.7, 1.1);
    const speed = rng.range(220, 320);
    world.meteors.push({
      x: m.x, y: m.y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      kind: 'rock', radius: 7.5,
      spin: rng.range(0, 6), spinRate: rng.range(-4, 4),
      deflected: true, life: 0.9, seed: Math.floor(rng.next() * 1e9), trail: [],
    });
  }
}

function hitPlanet(world, m, sound) {
  m.gone = true;
  world.hull -= 1;
  world.chain = 0;
  world.shake = 0.75;
  world.redFlash = 0.85;
  world.planet.hitFlash = 1;
  burst(world, m.x, m.y, '#ff9a5c', 24, 260);
  burst(world, m.x, m.y, '#ffd94d', 10, 150);
  world.shockwaves.push({ x: VIEW.centerX, y: VIEW.centerY, r: PLANET.radius + 6, life: 1 });
  addPopup(world, VIEW.centerX, VIEW.centerY - PLANET.radius - 26, 'HULL BREACH', '#ff5470');
  sound?.planetHit();
  if (world.hull <= 0) {
    world.state = GameState.GAMEOVER;
    world.planet.wrecked = true;
    world.shake = 1;
    burst(world, VIEW.centerX, VIEW.centerY, '#ffb37a', 60, 380);
    burst(world, VIEW.centerX, VIEW.centerY, '#6ee7ff', 30, 260);
    world.shockwaves.push({ x: VIEW.centerX, y: VIEW.centerY, r: PLANET.radius, life: 1.4 });
    if (world.score > world.best) {
      world.best = world.score;
      saveBest(world.best);
    }
    sound?.gameOver();
  }
}

function clearWave(world, sound) {
  const plan = wavePlan(world.wave);
  world.score += plan.clearBonus;
  addPopup(world, VIEW.centerX, VIEW.centerY - 120, `WAVE BONUS +${plan.clearBonus}`, '#5df2a6');
  if (world.wave % PLANET.repairEveryWaves === 0 && world.hull < PLANET.maxHull) {
    world.hull += 1;
    showBanner(world, 'HULL PATCHED', '+1 HULL PLATE RESTORED', 1.4);
    sound?.repair();
  }
  world.betweenTimer = 1.6;
}

function burst(world, x, y, color, count, speed) {
  const rng = world.rng;
  for (let i = 0; i < count; i++) {
    const angle = rng.range(0, Math.PI * 2);
    const v = rng.range(speed * 0.25, speed);
    world.particles.push({
      x, y,
      vx: Math.cos(angle) * v,
      vy: Math.sin(angle) * v,
      life: rng.range(0.3, 0.8),
      maxLife: 0.8,
      size: rng.range(1.4, 3.4),
      color,
    });
  }
}

function addPopup(world, x, y, text, color) {
  world.popups.push({ x, y, text, color, life: 0.95 });
}

function stepFx(world, dt) {
  for (const p of world.particles) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= Math.exp(-2.6 * dt);
    p.vy *= Math.exp(-2.6 * dt);
    p.life -= dt;
  }
  world.particles = world.particles.filter((p) => p.life > 0);
  for (const p of world.popups) {
    p.y -= 36 * dt;
    p.life -= dt;
  }
  world.popups = world.popups.filter((p) => p.life > 0);
  for (const s of world.shockwaves) {
    s.r += 300 * dt;
    s.life -= dt * 1.15;
  }
  world.shockwaves = world.shockwaves.filter((s) => s.life > 0);
}

export function currentMultiplier(world) {
  return comboMultiplier(world.chain);
}

export function loadBest() {
  try {
    return Number(localStorage.getItem(BEST_KEY) ?? 0) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // A private window may refuse storage; the best score is a nicety.
  }
}

export { clamp };
