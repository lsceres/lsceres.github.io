const canvas = document.getElementById('cnv');
const ctx = canvas.getContext('2d');

const BASE_CELL_SIZE = 20;
const MIN_CELL_SIZE = 10;
const FONT_RATIO = 18 / 20;
const SCALE_BREAKPOINT = 720;
const DEFAULT_COLOR = 'rgba(229, 229, 229, 0.25)';

let width = 0;
let height = 0;
let cellSize = BASE_CELL_SIZE;
let fontSize = Math.round(BASE_CELL_SIZE * FONT_RATIO);
let cols = 0;
let rows = 0;
let currentTime = 0;

function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  width = window.innerWidth;
  height = window.innerHeight;

  const scale = Math.min(1, Math.min(width, height) / SCALE_BREAKPOINT);
  cellSize = Math.max(MIN_CELL_SIZE, Math.round(BASE_CELL_SIZE * scale));
  fontSize = Math.round(cellSize * FONT_RATIO);

  canvas.width = Math.floor(width * dpr);
  canvas.height = Math.floor(height * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  cols = Math.ceil(width / cellSize);
  rows = Math.ceil(height / cellSize);

  ctx.font = `${fontSize}px monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  draw(currentTime);
}

function draw(time = 0) {
  ctx.clearRect(0, 0, width, height);

  const offsetX = (width - cols * cellSize) / 2;
  const offsetY = (height - rows * cellSize) / 2;

  let lastColor = '';

  for (let r = 0; r < rows; r++) {
    const y = offsetY + (r + 0.5) * cellSize;
    for (let c = 0; c < cols; c++) {
      const { char, color = DEFAULT_COLOR } = pattern(c, r, time);
      if (!char || char === ' ') continue;

      if (color !== lastColor) {
        ctx.fillStyle = color;
        lastColor = color;
      }

      const x = offsetX + (c + 0.5) * cellSize;
      ctx.fillText(char, x, y);
    }
  }
}

function animate(timestamp) {
  currentTime = timestamp * 0.001;
  draw(currentTime);
  requestAnimationFrame(animate);
}

const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function clientToNorm(clientX, clientY) {
  const offsetX = (width - cols * cellSize) / 2;
  const offsetY = (height - rows * cellSize) / 2;
  const col = (clientX - offsetX) / cellSize - 0.5;
  const row = (clientY - offsetY) / cellSize - 0.5;
  return {
    x: col / Math.max(1, cols),
    y: row / Math.max(1, rows),
  };
}

function elementCenterToNorm(el) {
  const rect = el.getBoundingClientRect();
  return clientToNorm(rect.left + rect.width / 2, rect.top + rect.height / 2);
}

window.addEventListener('resize', resize);
resize();

let pointerInside = false;

if (!prefersReducedMotion) {
  requestAnimationFrame(animate);

  window.addEventListener('pointermove', (e) => {
    pointerInside = true;
    const { x, y } = clientToNorm(e.clientX, e.clientY);
    setPatternPointer(x, y, true, e.buttons > 0);
  }, { passive: true });

  window.addEventListener('pointerdown', (e) => {
    pointerInside = true;
    const { x, y } = clientToNorm(e.clientX, e.clientY);
    setPatternPointer(x, y, true, true);

    if (!(e.target instanceof Element && e.target.closest('.list-btn'))) {
      triggerPatternPulse(x, y, {
        strength: 0.55,
        speed: 0.52,
        width: 0.075,
        duration: 1.8,
        polarity: 1,
      });
    }
  }, { passive: true });

  window.addEventListener('pointerup', (e) => {
    const isTouch = e.pointerType === 'touch';
    if (isTouch) pointerInside = false;
    const { x, y } = clientToNorm(e.clientX, e.clientY);
    setPatternPointer(x, y, !isTouch, false);
  }, { passive: true });

  window.addEventListener('pointercancel', () => {
    pointerInside = false;
    setPatternPointer(null, null, false, false);
  }, { passive: true });

  document.documentElement.addEventListener('pointerleave', () => {
    pointerInside = false;
    setPatternPointer(null, null, false, false);
  });

  window.addEventListener('blur', () => {
    pointerInside = false;
    setPatternPointer(null, null, false, false);
  });
}

const panelWrap = document.getElementById('panel-wrap');
const panelContainer = document.getElementById('panel');
const listButtons = document.querySelectorAll('#list .list-btn');
const panels = document.querySelectorAll('#panel .panel-content');

listButtons.forEach((btn) => {
  const targetId = `panel-${btn.dataset.target}`;
  const targetPanel = document.getElementById(targetId);
  if (!targetPanel) return;

  btn.addEventListener('click', (e) => {
    const isActive = btn.classList.contains('is-active');

    listButtons.forEach((other) => {
      other.classList.remove('is-active');
      other.setAttribute('aria-expanded', 'false');
    });
    panels.forEach((panel) => {
      panel.hidden = true;
    });
    if (panelWrap) panelWrap.classList.remove('is-open');

    if (!isActive) {
      btn.classList.add('is-active');
      btn.setAttribute('aria-expanded', 'true');
      targetPanel.hidden = false;
      if (panelWrap) panelWrap.classList.add('is-open');
      if (panelContainer) panelContainer.scrollTop = 0;
    }

    if (!prefersReducedMotion) {
      const origin = e.detail > 0
        ? clientToNorm(e.clientX, e.clientY)
        : elementCenterToNorm(btn);

      triggerPatternPulse(origin.x, origin.y, {
        strength: isActive ? 0.7 : 1.0,
        speed: isActive ? 0.48 : 0.56,
        width: isActive ? 0.085 : 0.095,
        duration: isActive ? 1.9 : 2.3,
        polarity: isActive ? -1 : 1,
      });
    }
  });

  if (!prefersReducedMotion) {
    btn.addEventListener('focus', () => {
      if (!btn.matches(':focus-visible')) return;
      const { x, y } = elementCenterToNorm(btn);
      setPatternPointer(x, y, true, false);
    });

    btn.addEventListener('blur', () => {
      if (!pointerInside) {
        setPatternPointer(null, null, false, false);
      }
    });
  }
});
