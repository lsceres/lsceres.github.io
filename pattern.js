// Pure ASCII monochrome geospatial terrain — shaded heightmap with crisp topographic contour lines

const FILL_CHARS = [' ', '.', '.', ':', '-', '=', '+', '*'];
const LINE_CHARS = ['.', ':', '-', '=', '+', '*', '#', '%'];

// Strictly monochrome #e5e5e5 palette: soft shaded terrain fill + brighter contour lines
const FILL_COLORS = [
  'rgba(229, 229, 229, 0.00)',
  'rgba(229, 229, 229, 0.05)',
  'rgba(229, 229, 229, 0.075)',
  'rgba(229, 229, 229, 0.10)',
  'rgba(229, 229, 229, 0.13)',
  'rgba(229, 229, 229, 0.16)',
  'rgba(229, 229, 229, 0.19)',
  'rgba(229, 229, 229, 0.23)',
];

const LINE_COLORS = [
  'rgba(229, 229, 229, 0.15)',
  'rgba(229, 229, 229, 0.19)',
  'rgba(229, 229, 229, 0.24)',
  'rgba(229, 229, 229, 0.28)',
  'rgba(229, 229, 229, 0.33)',
  'rgba(229, 229, 229, 0.38)',
  'rgba(229, 229, 229, 0.43)',
  'rgba(229, 229, 229, 0.48)',
];

const EMPTY = { char: ' ', color: FILL_COLORS[0] };
const CONTOUR_FREQ = 2.2;
const MAX_RIPPLES = 8;

// Drifting terrain features: [homeX, homeY, amplitude (+peak / -dip), sigma, fx, fy, phaseX, phaseY]
const FEATURE_DEFS = [
  [0.18, 0.32,  1.25, 0.19, 0.19, 0.27, 0.4, 1.2], // peak
  [0.48, 0.52,  1.35, 0.21, 0.23, 0.18, 2.1, 0.5], // peak
  [0.80, 0.34,  1.20, 0.18, 0.17, 0.25, 3.8, 2.7], // peak
  [0.34, 0.74,  1.15, 0.17, 0.29, 0.21, 1.3, 4.1], // peak
  [0.66, 0.72,  1.15, 0.18, 0.21, 0.31, 4.9, 1.8], // peak
  [0.28, 0.46, -1.20, 0.19, 0.22, 0.19, 2.8, 3.4], // dip
  [0.62, 0.30, -1.25, 0.20, 0.18, 0.28, 0.9, 5.2], // dip
  [0.76, 0.68, -1.15, 0.18, 0.26, 0.22, 4.2, 0.7], // dip
];

// Pooled feature state updated once per animation frame
const activeFeatures = FEATURE_DEFS.map(() => ({
  x: 0,
  y: 0,
  amp: 0,
  invS2: 0,
  inv2S2: 0,
}));

// Interactive pointer terrain state (normalized 0..1 coordinates)
const pointerState = {
  targetX: 0.5,
  targetY: 0.5,
  x: 0.5,
  y: 0.5,
  initialized: false,
  active: false,
  pressed: false,
  strength: 0,
  pressBlend: 0,
  speed: 0,
  // Precomputed per-frame terrain-space parameters
  tx: 0,
  ty: 0,
  amp: 0,
  invS2: 0,
  inv2S2: 0,
  enabled: false,
};

// Expanding topographic ripple pool
const ripples = [];
const activeRipples = [];

let cachedTime = NaN;
let cachedCols = 0;
let cachedRows = 0;
let cachedAspect = 1.6;
let cachedWaveT = 0;

function setPatternPointer(normX, normY, active = true, pressed = pointerState.pressed) {
  if (typeof normX === 'number' && typeof normY === 'number') {
    if (!pointerState.initialized) {
      pointerState.x = normX;
      pointerState.y = normY;
      pointerState.initialized = true;
    }
    pointerState.targetX = normX;
    pointerState.targetY = normY;
  }
  pointerState.active = active;
  pointerState.pressed = active ? Boolean(pressed) : false;
}

function triggerPatternPulse(normX, normY, options = {}) {
  const {
    strength = 0.65,
    speed = 0.52,
    width = 0.08,
    duration = 2.0,
    polarity = 1,
  } = options;

  const startTime = Number.isFinite(cachedTime) ? cachedTime : 0;
  if (ripples.length >= MAX_RIPPLES) {
    ripples.shift();
  }

  ripples.push({
    normX,
    normY,
    startTime,
    strength,
    speed,
    width,
    duration,
    polarity,
  });
}

function updateTerrain(time, gridCols, gridRows) {
  const dt = Number.isFinite(cachedTime) ? Math.max(0, Math.min(0.1, time - cachedTime)) : 0;

  cachedTime = time;
  cachedCols = gridCols;
  cachedRows = gridRows;
  cachedAspect = gridCols / Math.max(1, gridRows);

  const t = time * 0.55;
  cachedWaveT = t * 0.22;

  for (let i = 0; i < FEATURE_DEFS.length; i++) {
    const [hx, hy, amp, sig, fx, fy, px, py] = FEATURE_DEFS[i];

    const cx =
      (hx + 0.18 * Math.sin(t * fx + px) + 0.06 * Math.cos(t * fy * 1.4 + py)) *
      cachedAspect;
    const cy =
      hy + 0.22 * Math.cos(t * fy + py) + 0.05 * Math.sin(t * fx * 1.3 + px);
    const s = sig * (1 + 0.12 * Math.sin(t * 0.45 + px));
    const s2 = s * s;

    const f = activeFeatures[i];
    f.x = cx;
    f.y = cy;
    f.amp = amp;
    f.invS2 = 1 / s2;
    f.inv2S2 = 0.5 / s2;
  }

  // Smoothly update interactive pointer influence
  if (dt > 0) {
    const posLerp = 1 - Math.exp(-dt * 12);
    const prevX = pointerState.x;
    const prevY = pointerState.y;
    pointerState.x += (pointerState.targetX - pointerState.x) * posLerp;
    pointerState.y += (pointerState.targetY - pointerState.y) * posLerp;

    const instSpeed = Math.hypot(
      (pointerState.x - prevX) * cachedAspect,
      pointerState.y - prevY
    ) / dt;
    const speedLerp = 1 - Math.exp(-dt * 8);
    pointerState.speed += (Math.min(instSpeed, 2.5) - pointerState.speed) * speedLerp;

    const targetStrength = pointerState.active ? 1 : 0;
    const strengthRate = pointerState.active ? 9 : 3.2;
    pointerState.strength +=
      (targetStrength - pointerState.strength) * (1 - Math.exp(-dt * strengthRate));

    const targetPress = pointerState.pressed ? 1 : 0;
    pointerState.pressBlend +=
      (targetPress - pointerState.pressBlend) * (1 - Math.exp(-dt * 14));
  }

  if (pointerState.strength > 0.004) {
    // Gentle peak on hover, smoothly inverting into a tactile basin when pressed
    const hoverAmp = 0.72 + pointerState.speed * 0.16;
    const pressAmp = -0.95;
    const amp = (hoverAmp * (1 - pointerState.pressBlend) + pressAmp * pointerState.pressBlend) * pointerState.strength;
    const sigma = 0.135 + pointerState.speed * 0.015 + pointerState.pressBlend * 0.02;
    const s2 = sigma * sigma;

    pointerState.tx = pointerState.x * cachedAspect;
    pointerState.ty = pointerState.y;
    pointerState.amp = amp;
    pointerState.invS2 = 1 / s2;
    pointerState.inv2S2 = 0.5 / s2;
    pointerState.enabled = Math.abs(amp) > 0.004;
  } else {
    pointerState.enabled = false;
  }

  // Update active ripples and prune expired ones
  activeRipples.length = 0;
  for (let i = ripples.length - 1; i >= 0; i--) {
    const rip = ripples[i];
    const age = time - rip.startTime;
    if (age >= rip.duration) {
      ripples.splice(i, 1);
      continue;
    }
    if (age < 0) continue;

    const progress = age / rip.duration;
    const fadeIn = Math.min(1, age / 0.08);
    const decay = Math.pow(1 - progress, 1.55) * fadeIn;
    const amp = rip.strength * rip.polarity * decay;
    if (Math.abs(amp) < 0.004) continue;

    const radius = age * rip.speed;
    const w = rip.width * (1 + progress * 0.45);
    const w2 = w * w;
    const band = 3.5 * w;
    const minR = Math.max(0, radius - band);
    const maxR = radius + band;

    activeRipples.push({
      x: rip.normX * cachedAspect,
      y: rip.normY,
      radius,
      amp,
      invW2: 1 / w2,
      inv2W2: 0.5 / w2,
      k: 1.55 / w,
      minR2: minR * minR,
      maxR2: maxR * maxR,
    });
  }
}

function pattern(col, row, time = 0) {
  const gridCols = typeof cols === 'number' && cols > 0 ? cols : 76;
  const gridRows = typeof rows === 'number' && rows > 0 ? rows : 40;

  if (time !== cachedTime || gridCols !== cachedCols || gridRows !== cachedRows) {
    updateTerrain(time, gridCols, gridRows);
  }

  const x = (col / gridCols) * cachedAspect;
  const y = row / gridRows;

  // Evaluate elevation z and analytical gradient (gx, gy)
  let z = 0;
  let gx = 0;
  let gy = 0;

  for (let i = 0; i < activeFeatures.length; i++) {
    const f = activeFeatures[i];
    const dx = x - f.x;
    const dy = y - f.y;
    const g = f.amp * Math.exp(-(dx * dx + dy * dy) * f.inv2S2);

    z += g;
    const factor = g * f.invS2;
    gx -= dx * factor;
    gy -= dy * factor;
  }

  // Interactive pointer Gaussian contribution
  if (pointerState.enabled) {
    const dx = x - pointerState.tx;
    const dy = y - pointerState.ty;
    const g = pointerState.amp * Math.exp(-(dx * dx + dy * dy) * pointerState.inv2S2);

    z += g;
    const factor = g * pointerState.invS2;
    gx -= dx * factor;
    gy -= dy * factor;
  }

  // Expanding topographic ripple rings
  for (let i = 0; i < activeRipples.length; i++) {
    const rip = activeRipples[i];
    const dx = x - rip.x;
    const dy = y - rip.y;
    const r2 = dx * dx + dy * dy;
    if (r2 > rip.maxR2 || r2 < rip.minR2) continue;

    const r = Math.sqrt(r2);
    const dr = r - rip.radius;
    const env = Math.exp(-(dr * dr) * rip.inv2W2);
    const u = rip.k * dr;
    const cosU = Math.cos(u);
    const sinU = Math.sin(u);

    z += rip.amp * env * cosU;

    if (r > 1e-5) {
      const dzdr = rip.amp * env * (-dr * rip.invW2 * cosU - rip.k * sinU);
      const factor = dzdr / r;
      gx += dx * factor;
      gy += dy * factor;
    }
  }

  const wavePhase = x * 1.6 + y * 1.1 + cachedWaveT;
  const waveSlope = 0.16 * Math.cos(wavePhase);
  z += 0.16 * Math.sin(wavePhase);
  gx += waveSlope * 1.6;
  gy += waveSlope * 1.1;

  // Crisp topographic contour line layer
  const scaled = z * CONTOUR_FREQ;
  const level = Math.round(scaled);
  const dist = Math.abs(scaled - level);
  const gradCell = Math.hypot(gx, gy) * (CONTOUR_FREQ / gridRows);
  const cellDist = dist / Math.max(gradCell, 0.025);

  if (cellDist < 0.42) {
    const idx = Math.max(0, Math.min(LINE_CHARS.length - 1, level + 3));
    return {
      char: LINE_CHARS[idx],
      color: LINE_COLORS[idx],
    };
  }

  // Shaded heightmap fill layer (gets denser and brighter at higher elevations)
  const norm = Math.max(0, Math.min(1, (z + 0.85) / 2.35));
  const idx = Math.min(FILL_CHARS.length - 1, Math.floor(norm * FILL_CHARS.length));
  if (idx === 0) return EMPTY;

  return {
    char: FILL_CHARS[idx],
    color: FILL_COLORS[idx],
  };
}
