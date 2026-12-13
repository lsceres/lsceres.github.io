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

let cachedTime = NaN;
let cachedCols = 0;
let cachedRows = 0;
let cachedAspect = 1.6;
let cachedWaveT = 0;

function updateTerrain(time, gridCols, gridRows) {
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
