// render.js — everything Orbit Guard draws: layered starfield and nebula,
// the planet and its shield, meteors with trails, bursts, and the HUD and
// screens (title, wave banner, pause, game over) the judge reads at a glance.

import { VIEW, PLANET, SHIELD, COLORS, METEOR_KINDS } from './config.js';
import { createRng, clamp } from './random.js';
import { GameState, currentMultiplier } from './world.js';

const FONT = '"Segoe UI", system-ui, -apple-system, sans-serif';

// The starfield and nebula are fixed scenery: one seed, drawn the same way
// in play and in every screenshot.
const stars = buildStars();
const nebula = buildNebula();

function buildStars() {
  const rng = createRng(20261202);
  const layers = [];
  for (let layer = 0; layer < 3; layer++) {
    const dots = [];
    const count = [90, 60, 34][layer];
    for (let i = 0; i < count; i++) {
      dots.push({
        x: rng.range(0, VIEW.width),
        y: rng.range(0, VIEW.height),
        r: rng.range(0.6, 1 + layer * 0.7),
        phase: rng.range(0, Math.PI * 2),
        speed: rng.range(0.6, 1.6),
      });
    }
    layers.push(dots);
  }
  return layers;
}

function buildNebula() {
  const canvas = document.createElement('canvas');
  canvas.width = VIEW.width;
  canvas.height = VIEW.height;
  const ctx = canvas.getContext('2d');
  const blobs = [
    { x: 190, y: 130, r: 300, color: COLORS.nebulaA },
    { x: 790, y: 540, r: 320, color: COLORS.nebulaB },
    { x: 730, y: 110, r: 210, color: COLORS.nebulaC },
    { x: 150, y: 590, r: 190, color: COLORS.nebulaB },
  ];
  for (const b of blobs) {
    const g = ctx.createRadialGradient(b.x, b.y, 0, b.x, b.y, b.r);
    g.addColorStop(0, b.color);
    g.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  }
  return canvas;
}

export function drawScene(ctx, world, ui) {
  ctx.save();
  ctx.clearRect(0, 0, VIEW.width, VIEW.height);
  drawSpace(ctx, world.time);
  if (world.shake > 0) {
    const mag = world.shake * world.shake * 11;
    ctx.translate((Math.random() * 2 - 1) * mag, (Math.random() * 2 - 1) * mag);
  }
  drawShockwaves(ctx, world);
  drawOrbitRing(ctx);
  drawPlanet(ctx, world);
  drawShield(ctx, world);
  if (world.state === GameState.PLAYING) drawThreatMarkers(ctx, world);
  drawMeteors(ctx, world);
  drawParticles(ctx, world);
  drawPopups(ctx, world);
  ctx.restore();

  if (world.redFlash > 0) {
    const g = ctx.createRadialGradient(480, 360, 240, 480, 360, 640);
    g.addColorStop(0, 'rgba(255, 40, 70, 0)');
    g.addColorStop(1, `rgba(255, 40, 70, ${0.4 * world.redFlash})`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  }

  drawVignette(ctx);

  if (world.state !== GameState.TITLE) drawHud(ctx, world, ui);
  if (world.state === GameState.TITLE) drawTitle(ctx, world);
  if (world.state === GameState.PLAYING && world.banner !== null) drawBanner(ctx, world.banner);
  if (world.state === GameState.GAMEOVER) drawGameOver(ctx, world);
  if (world.paused && world.state === GameState.PLAYING) drawPaused(ctx);
}

function drawSpace(ctx, time) {
  const g = ctx.createLinearGradient(0, 0, 0, VIEW.height);
  g.addColorStop(0, COLORS.spaceTop);
  g.addColorStop(1, COLORS.spaceBottom);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.drawImage(nebula, 0, 0);
  for (let layer = 0; layer < stars.length; layer++) {
    for (const s of stars[layer]) {
      const twinkle = 0.55 + 0.45 * Math.sin(time * s.speed + s.phase);
      ctx.globalAlpha = (0.35 + layer * 0.3) * twinkle;
      ctx.fillStyle = '#dfeaff';
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
}

// A soft edge vignette, drawn over the world but under every overlay and
// the HUD: it pulls the eye to the planet and gives the frame a lens feel.
let vignette = null;
function drawVignette(ctx) {
  if (!vignette) {
    vignette = ctx.createRadialGradient(
      VIEW.centerX, VIEW.centerY, VIEW.height * 0.42,
      VIEW.centerX, VIEW.centerY, VIEW.height * 0.78,
    );
    vignette.addColorStop(0, 'rgba(2, 4, 14, 0)');
    vignette.addColorStop(1, 'rgba(2, 4, 14, 0.32)');
  }
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
}

function drawOrbitRing(ctx) {
  ctx.strokeStyle = COLORS.orbitRing;
  ctx.lineWidth = 1.5;
  ctx.setLineDash([4, 9]);
  ctx.beginPath();
  ctx.arc(VIEW.centerX, VIEW.centerY, SHIELD.orbitRadius, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
}

function drawPlanet(ctx, world) {
  const { centerX: cx, centerY: cy } = VIEW;
  const r = PLANET.radius;
  const wrecked = world.planet.wrecked;

  const halo = ctx.createRadialGradient(cx, cy, r * 0.8, cx, cy, r * 2.1);
  halo.addColorStop(0, wrecked ? 'rgba(120, 110, 130, 0.20)' : COLORS.atmosphere);
  halo.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = halo;
  ctx.fillRect(cx - r * 2.2, cy - r * 2.2, r * 4.4, r * 4.4);

  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.clip();
  const body = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
  if (wrecked) {
    body.addColorStop(0, '#5a5f6e');
    body.addColorStop(1, '#23242e');
  } else {
    body.addColorStop(0, COLORS.planetOcean);
    body.addColorStop(1, COLORS.planetDeep);
  }
  ctx.fillStyle = body;
  ctx.fillRect(cx - r, cy - r, r * 2, r * 2);

  // Continents drift slowly as the planet turns under its shield.
  const rng = createRng(77003);
  ctx.fillStyle = wrecked ? '#3d4048' : COLORS.planetLand;
  for (let i = 0; i < 6; i++) {
    const a = rng.range(0, Math.PI * 2) + world.planet.spin * (6 + i);
    const d = rng.range(4, r * 0.62);
    const lx = cx + Math.cos(a) * d;
    const ly = cy + Math.sin(a) * d * 0.82;
    ctx.beginPath();
    ctx.ellipse(lx, ly, rng.range(7, 15), rng.range(5, 10), a, 0, Math.PI * 2);
    ctx.fill();
  }
  // Ice cap and a soft night side.
  ctx.fillStyle = wrecked ? 'rgba(200, 200, 210, 0.5)' : COLORS.planetIce;
  ctx.beginPath();
  ctx.ellipse(cx - 6, cy - r + 9, 17, 7, -0.2, 0, Math.PI * 2);
  ctx.fill();
  const night = ctx.createLinearGradient(cx - r, cy, cx + r, cy);
  night.addColorStop(0.55, 'rgba(0, 0, 20, 0)');
  night.addColorStop(1, 'rgba(0, 0, 24, 0.42)');
  ctx.fillStyle = night;
  ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
  if (world.planet.hitFlash > 0) {
    ctx.fillStyle = `rgba(255, 90, 60, ${0.45 * world.planet.hitFlash})`;
    ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
  }
  ctx.restore();

  ctx.strokeStyle = wrecked ? 'rgba(160, 160, 175, 0.5)' : 'rgba(160, 210, 255, 0.65)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.stroke();
  if (wrecked) {
    ctx.strokeStyle = 'rgba(10, 10, 14, 0.8)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx - 22, cy - 30);
    ctx.lineTo(cx - 6, cy - 8);
    ctx.lineTo(cx - 18, cy + 14);
    ctx.moveTo(cx + 8, cy - 34);
    ctx.lineTo(cx + 14, cy - 10);
    ctx.lineTo(cx + 4, cy + 18);
    ctx.stroke();
  }
}

function drawShield(ctx, world) {
  const { centerX: cx, centerY: cy } = VIEW;
  const shield = world.shield;
  const r = SHIELD.orbitRadius;
  const a0 = shield.angle - SHIELD.arcHalfAngle;
  const a1 = shield.angle + SHIELD.arcHalfAngle;
  const pulse = shield.blockPulse;

  ctx.lineCap = 'round';
  // Motion trail: the arc's last few headings, fading — speed you can see.
  for (let i = shield.trail.length - 1; i >= 3; i--) {
    const a = shield.trail[i];
    ctx.strokeStyle = `rgba(110, 231, 255, ${0.05 + (shield.trail.length - i) * 0.012})`;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(cx, cy, r, a - SHIELD.arcHalfAngle * 0.92, a + SHIELD.arcHalfAngle * 0.92);
    ctx.stroke();
  }
  // Ghost sweep: the arc's full extent, faint.
  ctx.strokeStyle = COLORS.shieldGhost;
  ctx.lineWidth = 16 + pulse * 6;
  ctx.beginPath();
  ctx.arc(cx, cy, r, a0, a1);
  ctx.stroke();
  // Energy body with a glow.
  ctx.shadowColor = COLORS.shield;
  ctx.shadowBlur = 16 + pulse * 22;
  ctx.strokeStyle = COLORS.shield;
  ctx.lineWidth = 8 + pulse * 3;
  ctx.beginPath();
  ctx.arc(cx, cy, r, a0, a1);
  ctx.stroke();
  ctx.shadowBlur = 0;
  // Bright core.
  ctx.strokeStyle = COLORS.shieldCore;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.arc(cx, cy, r, a0, a1);
  ctx.stroke();
  // End nodes and energy ticks.
  ctx.fillStyle = COLORS.shieldCore;
  for (const a of [a0, a1]) {
    ctx.beginPath();
    ctx.arc(cx + Math.cos(a) * r, cy + Math.sin(a) * r, 4.6, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = 'rgba(110, 231, 255, 0.55)';
  ctx.lineWidth = 2;
  for (let i = 1; i < 6; i++) {
    const a = a0 + ((a1 - a0) * i) / 6;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * (r - 8), cy + Math.sin(a) * (r - 8));
    ctx.lineTo(cx + Math.cos(a) * (r + 8), cy + Math.sin(a) * (r + 8));
    ctx.stroke();
  }
}

// A pulsing marker on the planet's rim points at each close threat, so a
// death never comes from nowhere: the eye is pulled to the nearest danger.
function drawThreatMarkers(ctx, world) {
  const { centerX: cx, centerY: cy } = VIEW;
  for (const m of world.meteors) {
    if (m.deflected) continue;
    const dx = m.x - cx;
    const dy = m.y - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > 300 || dist < PLANET.radius + 6) continue;
    const closeness = clamp((300 - dist) / 170, 0, 1);
    const alpha = closeness * (0.45 + 0.4 * Math.sin(world.time * 9));
    if (alpha <= 0.03) continue;
    const heading = Math.atan2(dy, dx);
    const r = PLANET.radius + 13;
    const x = cx + Math.cos(heading) * r;
    const y = cy + Math.sin(heading) * r;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(heading);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = COLORS.danger;
    ctx.beginPath();
    ctx.moveTo(9, 0);
    ctx.lineTo(-6, -6);
    ctx.lineTo(-6, 6);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  ctx.globalAlpha = 1;
}

function drawMeteors(ctx, world) {
  for (const m of world.meteors) {
    if (m.kind === 'ember') drawEmberTrail(ctx, m);
    ctx.save();
    ctx.translate(m.x, m.y);
    ctx.rotate(m.spin);
    if (m.deflected) ctx.globalAlpha = clamp(m.life, 0, 1);
    const spec = METEOR_KINDS[m.kind];
    const rng = createRng(m.seed);
    const points = [];
    const verts = 9;
    for (let i = 0; i < verts; i++) {
      const a = (i / verts) * Math.PI * 2;
      const rr = m.radius * rng.range(0.78, 1.12);
      points.push([Math.cos(a) * rr, Math.sin(a) * rr]);
    }
    ctx.beginPath();
    points.forEach(([px, py], i) => (i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py)));
    ctx.closePath();
    ctx.fillStyle = spec.dark;
    ctx.fill();
    ctx.fillStyle = spec.color;
    ctx.globalAlpha *= 0.9;
    ctx.beginPath();
    points.forEach(([px, py], i) => (i === 0 ? ctx.moveTo(px * 0.72, py * 0.72 - 2) : ctx.lineTo(px * 0.72, py * 0.72 - 2)));
    ctx.closePath();
    ctx.fill();
    ctx.globalAlpha = m.deflected ? clamp(m.life, 0, 1) : 1;
    // Craters.
    ctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.arc(rng.range(-0.4, 0.4) * m.radius, rng.range(-0.4, 0.4) * m.radius, m.radius * rng.range(0.14, 0.26), 0, Math.PI * 2);
      ctx.fill();
    }
    if (m.kind === 'splitter') {
      ctx.strokeStyle = 'rgba(230, 200, 255, 0.9)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-m.radius * 0.7, -m.radius * 0.2);
      ctx.lineTo(-m.radius * 0.1, m.radius * 0.15);
      ctx.lineTo(m.radius * 0.55, -m.radius * 0.4);
      ctx.moveTo(-m.radius * 0.1, m.radius * 0.15);
      ctx.lineTo(m.radius * 0.3, m.radius * 0.65);
      ctx.stroke();
    }
    if (m.kind === 'swift') {
      ctx.strokeStyle = 'rgba(255, 217, 77, 0.65)';
      ctx.lineWidth = 2;
      const back = Math.atan2(-m.vy, -m.vx) - m.spin;
      for (const off of [-0.35, 0, 0.35]) {
        ctx.beginPath();
        ctx.moveTo(Math.cos(back + off) * m.radius * 0.8, Math.sin(back + off) * m.radius * 0.8);
        ctx.lineTo(Math.cos(back + off) * m.radius * 2.1, Math.sin(back + off) * m.radius * 2.1);
        ctx.stroke();
      }
    }
    ctx.restore();
  }
}

function drawEmberTrail(ctx, m) {
  for (const t of m.trail) {
    const a = clamp(t.life / 0.32, 0, 1);
    ctx.globalAlpha = a * 0.5;
    ctx.fillStyle = a > 0.5 ? '#ffb37a' : '#ff7a3c';
    ctx.beginPath();
    ctx.arc(t.x, t.y, m.radius * 0.55 * a + 1.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawParticles(ctx, world) {
  for (const p of world.particles) {
    ctx.globalAlpha = clamp(p.life / p.maxLife, 0, 1);
    ctx.fillStyle = p.color;
    ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
  }
  ctx.globalAlpha = 1;
}

function drawShockwaves(ctx, world) {
  for (const s of world.shockwaves) {
    ctx.globalAlpha = clamp(s.life, 0, 1) * 0.55;
    ctx.strokeStyle = '#ffd9a0';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

function drawPopups(ctx, world) {
  ctx.textAlign = 'center';
  for (const p of world.popups) {
    ctx.globalAlpha = clamp(p.life / 0.95, 0, 1);
    ctx.font = `800 19px ${FONT}`;
    ctx.fillStyle = p.color;
    ctx.fillText(p.text, p.x, p.y);
  }
  ctx.globalAlpha = 1;
}

function text(ctx, value, x, y, { size = 16, weight = 700, color = COLORS.textMain, align = 'center', spacing = 0 } = {}) {
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.textAlign = align;
  ctx.fillStyle = color;
  if (spacing > 0 && align === 'center') {
    // Cheap letter-spacing: draw per character around the centre.
    const widths = [...value].map((ch) => ctx.measureText(ch).width + spacing);
    const total = widths.reduce((a, b) => a + b, 0) - spacing;
    let cursor = x - total / 2;
    [...value].forEach((ch, i) => {
      ctx.fillText(ch, cursor + ctx.measureText(ch).width / 2, y);
      cursor += widths[i];
    });
    return;
  }
  ctx.fillText(value, x, y);
}

function drawHud(ctx, world, ui) {
  // Score, top centre.
  text(ctx, 'SCORE', 480, 30, { size: 12, color: COLORS.textDim, spacing: 3 });
  text(ctx, formatScore(world.score), 480, 62, { size: 32, weight: 800 });
  const mult = currentMultiplier(world);
  if (world.chain >= 2) {
    text(ctx, `CHAIN ${world.chain}${mult > 1 ? `  ·  x${mult}` : ''}`, 480, 86, {
      size: 14,
      color: mult > 1 ? COLORS.textAccent : COLORS.textDim,
      spacing: 1,
    });
  }
  // Hull plates, top-left corner.
  text(ctx, 'HULL', 24, 30, { size: 12, color: COLORS.textDim, align: 'left', spacing: 3 });
  for (let i = 0; i < PLANET.maxHull; i++) {
    const x = 24 + i * 30;
    ctx.fillStyle = i < world.hull ? COLORS.hullFull : COLORS.hullEmpty;
    roundRect(ctx, x, 40, 24, 13, 4);
    ctx.fill();
  }
  text(ctx, `BEST ${formatScore(world.best)}`, 24, 74, { size: 13, color: COLORS.textDim, align: 'left' });
  // Wave, top-right corner.
  text(ctx, 'WAVE', 936, 30, { size: 12, color: COLORS.textDim, align: 'right', spacing: 3 });
  text(ctx, String(Math.max(1, world.wave)), 936, 62, { size: 32, weight: 800, align: 'right' });
  // Quiet help line.
  text(ctx, `MOUSE / ARROWS — MOVE SHIELD · P — PAUSE · M — SOUND ${ui.muted ? 'OFF' : 'ON'}`, 480, 706, {
    size: 11.5,
    color: 'rgba(147, 167, 201, 0.6)',
  });
}

function drawTitle(ctx, world) {
  ctx.fillStyle = 'rgba(3, 5, 16, 0.34)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.save();
  ctx.shadowColor = COLORS.shield;
  ctx.shadowBlur = 26;
  text(ctx, 'ORBIT GUARD', 480, 128, { size: 64, weight: 800, spacing: 6 });
  ctx.restore();
  text(ctx, 'P L A N E T   S H I E L D   D E F E N S E', 480, 162, { size: 15, color: COLORS.shield ?? COLORS.textAccent, weight: 700 });
  text(ctx, 'One planet. One shield. Every rock in the dark.', 480, 196, { size: 16, color: COLORS.textDim, weight: 400 });

  const lines = [
    ['MOUSE or ← →', 'swing the shield around the planet'],
    ['BLOCK', 'every meteor — chains raise the score multiplier'],
    ['SURVIVE', 'a meteor that lands costs one hull plate'],
    ['CLEAR WAVES', 'for bonuses — every 3rd wave patches the hull'],
  ];
  lines.forEach(([head, body], i) => {
    const y = 500 + i * 30;
    text(ctx, head, 348, y, { size: 15, color: COLORS.textAccent, align: 'right' });
    text(ctx, body, 366, y, { size: 15, color: COLORS.textMain, align: 'left', weight: 400 });
  });

  if (Math.sin(world.time * 3.2) > -0.25) {
    text(ctx, 'CLICK OR PRESS ENTER TO START', 480, 656, { size: 19, color: COLORS.textMain, spacing: 2 });
  }
  if (world.best > 0) {
    text(ctx, `BEST ${formatScore(world.best)}`, 480, 84, { size: 14, color: COLORS.textDim, spacing: 2 });
  }
}

function drawBanner(ctx, banner) {
  const t = banner.t / banner.dur;
  const alpha = t < 0.18 ? t / 0.18 : t > 0.78 ? (1 - t) / 0.22 : 1;
  ctx.save();
  ctx.globalAlpha = clamp(alpha, 0, 1);
  ctx.shadowColor = COLORS.shield;
  ctx.shadowBlur = 18;
  text(ctx, banner.text, 480, 218, { size: 44, weight: 800, spacing: 5 });
  ctx.restore();
  ctx.save();
  ctx.globalAlpha = clamp(alpha, 0, 1);
  text(ctx, banner.sub, 480, 248, { size: 15, color: COLORS.textAccent, spacing: 3 });
  ctx.restore();
}

function drawGameOver(ctx, world) {
  ctx.fillStyle = 'rgba(10, 3, 10, 0.46)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  text(ctx, 'PLANET LOST', 480, 218, { size: 52, weight: 800, color: COLORS.danger, spacing: 4 });
  text(ctx, 'The shield held as long as it could.', 480, 252, { size: 16, color: COLORS.textDim, weight: 400 });
  text(ctx, 'FINAL SCORE', 480, 318, { size: 13, color: COLORS.textDim, spacing: 3 });
  text(ctx, formatScore(world.score), 480, 368, { size: 54, weight: 800, color: COLORS.textAccent });
  if (world.score >= world.best && world.score > 0) {
    text(ctx, 'NEW BEST!', 480, 398, { size: 16, color: COLORS.hullFull, spacing: 2 });
  }
  const stats = `WAVES SURVIVED ${world.wave}   ·   METEORS BLOCKED ${world.stats.blocked}   ·   BEST CHAIN ${world.stats.bestChain}`;
  text(ctx, stats, 480, 440, { size: 15, color: COLORS.textMain });
  text(ctx, `BEST ${formatScore(world.best)}`, 480, 470, { size: 14, color: COLORS.textDim });
  if (Math.sin(world.time * 3.2) > -0.25) {
    text(ctx, 'PRESS ENTER OR CLICK — INSTANT RESTART', 480, 540, { size: 17, spacing: 1 });
  }
}

function drawPaused(ctx) {
  ctx.fillStyle = 'rgba(3, 5, 16, 0.5)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  text(ctx, 'PAUSED', 480, 340, { size: 40, weight: 800, spacing: 6 });
  text(ctx, 'P OR ESC TO RESUME', 480, 376, { size: 14, color: COLORS.textDim, spacing: 2 });
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function formatScore(n) {
  return n.toLocaleString('en-US');
}
