// config.js — every tuning number and colour of Orbit Guard in one place.

export const VIEW = {
  width: 960,
  height: 720,
  centerX: 480,
  centerY: 368,
};

export const PLANET = {
  radius: 50,
  maxHull: 3,
  // A cleared wave patches one hull plate back every third wave.
  repairEveryWaves: 3,
};

export const SHIELD = {
  orbitRadius: 96,
  arcHalfAngle: 0.6, // radians of arc on each side of the shield's heading
  bandInner: 84, // radial collision band around the orbit ring
  bandOuter: 110,
  followRate: 22, // how fast the arc swings toward its target (per second)
  keyTurnRate: 3.4, // radians per second from the keyboard
};

export const METEOR_KINDS = {
  rock: { radius: 15, speed: 1, score: 10, color: '#c98d5f', dark: '#7a4b2a' },
  swift: { radius: 9, speed: 1.65, score: 15, color: '#ffd94d', dark: '#a87f14' },
  splitter: { radius: 18, speed: 0.85, score: 30, color: '#b48ce8', dark: '#5f3d99' },
  ember: { radius: 12, speed: 1.3, score: 20, color: '#ff7a3c', dark: '#93300d' },
};

// Which kinds may spawn from a given wave on, and their relative weights.
export function meteorWeights(wave) {
  const weights = { rock: 10, swift: 0, splitter: 0, ember: 0 };
  if (wave >= 2) weights.swift = 4;
  if (wave >= 4) weights.splitter = 3;
  if (wave >= 5) weights.ember = 4;
  return weights;
}

export function wavePlan(wave) {
  return {
    count: 5 + wave * 3,
    spawnInterval: Math.max(0.34, 1.08 - wave * 0.075),
    baseSpeed: 128 + wave * 17,
    clearBonus: 50 + wave * 25,
  };
}

// Combo chain length -> score multiplier. Risk pays: long chains multiply.
export function comboMultiplier(chain) {
  if (chain >= 25) return 6;
  if (chain >= 17) return 4;
  if (chain >= 10) return 3;
  if (chain >= 5) return 2;
  return 1;
}

export const COLORS = {
  spaceTop: '#060a1c',
  spaceBottom: '#0b1030',
  nebulaA: 'rgba(64, 48, 140, 0.20)',
  nebulaB: 'rgba(16, 92, 120, 0.16)',
  nebulaC: 'rgba(140, 40, 90, 0.10)',
  orbitRing: 'rgba(120, 180, 255, 0.13)',
  shield: '#6ee7ff',
  shieldCore: '#e8fbff',
  shieldGhost: 'rgba(110, 231, 255, 0.16)',
  planetOcean: '#2f7fe0',
  planetDeep: '#123f7d',
  planetLand: '#39c98a',
  planetIce: '#dff4ff',
  atmosphere: 'rgba(96, 178, 255, 0.35)',
  hullFull: '#5df2a6',
  hullEmpty: 'rgba(255, 255, 255, 0.18)',
  textMain: '#f2f7ff',
  textDim: '#93a7c9',
  textAccent: '#ffd94d',
  danger: '#ff5470',
};
