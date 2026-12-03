// photo, graphic and life: each page grows out of the orange dot in the
// centre until it fills the screen, also when switching from one page to
// another (the new one grows over the old). Header and navigation stay on
// top and take the page's ink. Closing shrinks the page back into the dot.
// photo and graphic are still empty: each opening sets a fresh
// work-in-progress poster on them.

import { drawPoster, sheetLayout, COLORS, WIP } from './poster.js';

const GROW = 620; // ms
const { black, cream, orange } = COLORS;

// sheet colours of the pages; ink/bullet: header and navigation on them
const LOOK = {
  photo: { bg: orange, fg: black, accent: cream, ink: black, bullet: cream },
  graphic: { bg: black, fg: cream, accent: orange, ink: cream, bullet: orange, mode: 'smoke' },
  life: { bg: cream, fg: black, accent: orange, ink: black, bullet: orange },
};

export function createPages({ dot, reducedMotion, onClose }) {
  const layers = new Map([...document.querySelectorAll('.page[data-page]')].map((p) => [p.dataset.page, p]));
  const root = document.documentElement;
  let current = null;
  let covering = false;
  let timer = 0;
  let inkTimer = 0;
  let seeds = {};

  const still = () => reducedMotion.matches;
  const circle = (r) => {
    const d = dot();
    return `circle(${r}px at ${d.x}px ${d.y}px)`;
  };
  const full = () => {
    const d = dot();
    return Math.hypot(Math.max(d.x, innerWidth - d.x), Math.max(d.y, innerHeight - d.y)) + 2;
  };
  const ink = (name) => {
    root.style.setProperty('--ink', LOOK[name].ink);
    root.style.setProperty('--bullet', LOOK[name].bullet);
  };

  function paint(name) {
    const canvas = layers.get(name).querySelector('canvas.wip');
    if (!canvas) return;
    const { W, H, frame, reserve } = sheetLayout();
    const look = LOOK[name];
    drawPoster(canvas, seeds[name], W, H, Math.min(devicePixelRatio, 2), frame, reserve, {
      content: WIP,
      palette: look,
      mode: look.mode || (Math.random() < 0.5 ? 'bands' : 'none'),
    });
  }

  function open(name) {
    if (!layers.has(name) || name === current) return;
    clearTimeout(timer);
    clearTimeout(inkTimer);
    const layer = layers.get(name);
    const below = current && layers.get(current);
    current = name;
    covering = false;
    seeds[name] = (Math.random() * 2 ** 32) >>> 0;
    // the newest page always lies on top
    layer.parentNode.append(layer);
    layer.hidden = false;
    layer.scrollTop = 0;
    paint(name);
    layer.style.transition = 'none';
    layer.style.clipPath = circle(dot().r);
    void layer.offsetWidth;
    layer.style.transition = still() ? 'none' : `clip-path ${GROW}ms cubic-bezier(.7,0,.2,1)`;
    layer.style.clipPath = circle(full());
    layer.classList.remove('is-shown');
    inkTimer = setTimeout(() => ink(name), still() ? 0 : GROW * 0.55);
    timer = setTimeout(() => {
      covering = true;
      layer.style.clipPath = 'none';
      layer.classList.add('is-shown');
      for (const [k, p] of layers) if (k !== name) p.hidden = true;
      if (below) below.classList.remove('is-shown');
      layer.focus({ preventScroll: true });
    }, still() ? 0 : GROW);
  }

  function close() {
    if (!current) return;
    clearTimeout(timer);
    clearTimeout(inkTimer);
    const layer = layers.get(current);
    current = null;
    covering = false;
    onClose(); // the orbit runs again underneath while the page shrinks
    for (const p of layers.values()) if (p !== layer) p.hidden = true;
    layer.classList.remove('is-shown');
    root.style.removeProperty('--ink');
    root.style.removeProperty('--bullet');
    layer.style.transition = 'none';
    layer.style.clipPath = circle(full());
    void layer.offsetWidth;
    layer.style.transition = still() ? 'none' : `clip-path ${GROW * 0.8}ms cubic-bezier(.7,0,.2,1)`;
    layer.style.clipPath = circle(dot().r);
    timer = setTimeout(() => {
      layer.hidden = true;
    }, still() ? 0 : GROW * 0.8);
  }

  addEventListener('resize', () => {
    if (!current) return;
    paint(current);
    if (!covering) layers.get(current).style.clipPath = circle(full());
  });

  return {
    open,
    close,
    has: (name) => layers.has(name),
    get isOpen() {
      return !!current;
    },
    get covering() {
      return covering;
    },
    get current() {
      return current;
    },
  };
}
