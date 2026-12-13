const canvas = document.getElementById('cnv');
const ctx = canvas.getContext('2d');

const CELL_SIZE = 20;
const FONT_SIZE = 18;
const DEFAULT_COLOR = 'rgba(229, 229, 229, 0.25)';

let width = 0;
let height = 0;
let cols = 0;
let rows = 0;
let currentTime = 0;

function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  width = window.innerWidth;
  height = window.innerHeight;

  canvas.width = Math.floor(width * dpr);
  canvas.height = Math.floor(height * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  cols = Math.ceil(width / CELL_SIZE);
  rows = Math.ceil(height / CELL_SIZE);

  ctx.font = `${FONT_SIZE}px monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  draw(currentTime);
}

function draw(time = 0) {
  ctx.clearRect(0, 0, width, height);

  const offsetX = (width - cols * CELL_SIZE) / 2;
  const offsetY = (height - rows * CELL_SIZE) / 2;

  let lastColor = '';

  for (let r = 0; r < rows; r++) {
    const y = offsetY + (r + 0.5) * CELL_SIZE;
    for (let c = 0; c < cols; c++) {
      const { char, color = DEFAULT_COLOR } = pattern(c, r, time);
      if (!char || char === ' ') continue;

      if (color !== lastColor) {
        ctx.fillStyle = color;
        lastColor = color;
      }

      const x = offsetX + (c + 0.5) * CELL_SIZE;
      ctx.fillText(char, x, y);
    }
  }
}

function animate(timestamp) {
  currentTime = timestamp * 0.001;
  draw(currentTime);
  requestAnimationFrame(animate);
}

window.addEventListener('resize', resize);
resize();

if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
  requestAnimationFrame(animate);
}

const panelWrap = document.getElementById('panel-wrap');
const panelContainer = document.getElementById('panel');
const listButtons = document.querySelectorAll('#list .list-btn');
const panels = document.querySelectorAll('#panel .panel-content');

listButtons.forEach((btn) => {
  const targetId = `panel-${btn.dataset.target}`;
  const targetPanel = document.getElementById(targetId);
  if (!targetPanel) return;

  btn.addEventListener('click', () => {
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
  });
});
