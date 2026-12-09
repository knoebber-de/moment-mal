// life: a portrait above the CV, built from large black halftone dots.
// The dots sit on the curved face in 3D (see head-data.js), so the slightest
// turn shows depth. The face always looks at the viewer; it only gives way a
// little and springs back:
// - desktop: it turns towards the cursor
// - click / touch and drag: push it a bit, it returns when let go
// - scrolling the CV: it lowers its gaze a little, following the text
// - phone: tilting the phone tips it slightly (once the sensor was allowed)
// In snow mode (the asterisk in the corner) a Santa hat drops onto the head:
// flat orange cloth, white fur brim and bobble shaded in the same halftone;
// every dot of it lies just above the head's surface, so it turns with it.

import { HEAD_STEP, HEAD_DOTS, HEAD_WINK } from './head-data.js';

const FOLLOW = { yaw: 0.3, pitch: 0.22 }; // max turn towards the cursor (radians)
const DRAG = 0.0035; // radians per pixel of dragging
const DRAG_LIMIT = 0.22;
const SCROLL_LOOK = 0.24; // radians the face looks down when the CV is scrolled
const SENSOR_GAIN = 0.35;
const SENSOR_LIMIT = 0.18;
const LIMIT = 0.4; // never more than this, all together
const STIFF = 55; // spring towards the target
const DAMP = 11;
const DIST = 8; // camera distance in face units (face = 2 high); far enough that the front view keeps the portrait's proportions
const DOT = 0.56; // dot radius at full size, share of the dot spacing

const ORANGE = '#ff5a14';
const XMAS_TIME = 1.1; // seconds for the hat to land

// A click on the face makes it wink: its left eye (right as seen) closes for
// a moment, the closed eye taken from a winking portrait (HEAD_WINK).
const WINK = { close: 0.08, hold: 0.22, open: 0.16 }; // seconds
const WINK_LEN = WINK.close + WINK.hold + WINK.open;

// The Santa hat, in face units (y down). It sits a little askew; its cloth
// rises from a fur brim across the forehead and flops over to the right,
// where the bobble hangs beside the head.
const HAT = {
  tilt: -0.08, // radians, around the brim's centre
  pivot: [0, -0.62],
  brimY: -0.62, // brim centre line at the front
  brimArch: 0.05, // how much lower it sits at the sides
  brimW: 0.68, // half width (in the hat's own units, before scale)
  brimH: 0.08, // half height
  bobble: 0.1,
  scale: 0.82, // the whole hat, around the pivot
};
// the canvas reaches this share of the head's height above it, room for the hat
// (see .head canvas in style.css)
const ROOM = 0.14;
// the cloth's spine: straight up, then a crisp bend over to the bobble
const SPINE = [
  [0, -0.66],
  [0.06, -1.36],
  [0.56, -1.14],
];
const spineAt = (t) => {
  const [p, q, r] = SPINE;
  const u = 1 - t;
  return [u * u * p[0] + 2 * u * t * q[0] + t * t * r[0], u * u * p[1] + 2 * u * t * q[1] + t * t * r[1]];
};
const clothR = (t) => 0.62 * (1 - t) + 0.035;
const CLOTH_INK = 0.78; // the cloth is one flat tone
const SPINE_PTS = Array.from({ length: 161 }, (_, i) => {
  const t = i / 160;
  return [t, ...spineAt(t)];
});
const LIGHT = (() => {
  const l = [-0.55, -0.6, 0.6];
  const m = Math.hypot(...l);
  return l.map((v) => v / m);
})();

// fluffy fur: the edge wobbles a little
const fluff = (a, b) => 0.016 * Math.sin(a * 41 + b * 17) + 0.011 * Math.sin(a * 93 - b * 29 + 1.3);

// From face space to the hat's own (untilted) space
function toHat(x, y) {
  const c = Math.cos(-HAT.tilt);
  const s = Math.sin(-HAT.tilt);
  const dx = x - HAT.pivot[0];
  const dy = y - HAT.pivot[1];
  return [HAT.pivot[0] + (dx * c - dy * s) / HAT.scale, HAT.pivot[1] + (dx * s + dy * c) / HAT.scale];
}
const brimLine = (hx) => HAT.brimY + HAT.brimArch * (hx / HAT.brimW) ** 2;

// What of the hat lies at face point x, y: null, or
// { kind: 1 cloth | 2 fur, ink: 0..1, z (height above the head), order }
function hatAt(x, y) {
  const [hx, hy] = toHat(x, y);
  const lam = (n) => Math.max(0, n[0] * LIGHT[0] + n[1] * LIGHT[1] + n[2] * LIGHT[2]);

  // bobble
  const tip = SPINE[2];
  const bc = [tip[0] + 0.03, tip[1] + 0.06];
  const bdx = hx - bc[0];
  const bdy = hy - bc[1];
  const br = Math.hypot(bdx, bdy) / (HAT.bobble + fluff(bdx * 3, bdy * 3) * 1.4);
  if (br < 1) {
    const nz = Math.sqrt(1 - br * br);
    const n = [(bdx / HAT.bobble) * 0.9, (bdy / HAT.bobble) * 0.9, nz];
    const shade = 1 - lam(n);
    return { kind: 2, ink: 0.04 + 0.32 * shade ** 1.8, z: 0.06 + nz * 0.06, order: 1 };
  }

  // brim: a rolled band of fur, its ends rounded
  const yb = brimLine(hx);
  const v = (hy - yb) / (HAT.brimH + fluff(hx, hy > yb ? 1 : -1));
  const ex = Math.max(0, Math.abs(hx) - (HAT.brimW - HAT.brimH)) / HAT.brimH;
  const rb = Math.hypot(ex, v);
  if (rb < 1) {
    const nz = Math.sqrt(1 - rb * rb);
    const n = [Math.sign(hx) * ex * 0.8, v, nz];
    const shade = 1 - lam(n);
    const z = 0.04 + nz * 0.04;
    return { kind: 2, ink: 0.04 + 0.34 * shade ** 1.8, z, order: 0.15 };
  }

  // cloth: a soft tube along the spine, above the brim only
  if (hy > yb || (hy > yb - 0.3 && Math.abs(hx) > HAT.brimW - 0.02)) return null;
  let best = null;
  for (const [t, cx, cy] of SPINE_PTS) {
    const d = Math.hypot(hx - cx, hy - cy) / clothR(t);
    if (d < 1 && (!best || d < best.d)) best = { d, t, cx, cy };
  }
  if (!best) return null;
  const { t } = best;
  return { kind: 1, ink: CLOTH_INK, z: 0.04, order: 0.15 + t * 0.8 };
}

// is a dot of the face hidden under the hat?
function underHat(x, y) {
  if (hatAt(x, y)) return true;
  const [hx, hy] = toHat(x, y);
  return hy < brimLine(hx) && Math.abs(hx) < HAT.brimW;
}

// The hat's dots on the face's square grid.
// Each: x, y, z, size, kind (1 cloth, 2 fur), order (0..1, when it lands).
function hatDots() {
  const out = [];
  // the head's surface depth around a point, so the hat sits on it when turned
  const headZ = (x, y) => {
    let sw = 0;
    let sz = 0;
    let near = Infinity;
    let nz = 0;
    for (let i = 0; i < HEAD_DOTS.length; i += 4) {
      const d2 = (HEAD_DOTS[i] - x) ** 2 + (HEAD_DOTS[i + 1] - y) ** 2;
      if (d2 < near) {
        near = d2;
        nz = HEAD_DOTS[i + 2];
      }
      if (d2 < 0.0625) {
        const w = Math.exp(-d2 / 0.0072);
        sw += w;
        sz += w * HEAD_DOTS[i + 2];
      }
    }
    return sw > 1e-3 ? sz / sw : nz;
  };
  const J0 = Math.floor(-1.1 / HEAD_STEP);
  const J1 = Math.ceil(0.75 / HEAD_STEP);
  const K = Math.ceil(1.1 / HEAD_STEP);
  for (let j = J0; j <= J1; j++) {
    const y = -1 + j * HEAD_STEP;
    for (let k = -K; k <= K; k++) {
      const x = k * HEAD_STEP;
      const h = hatAt(x, y);
      if (!h) continue;
      // a touch of grain in the fur; the cloth stays flat
      const grain = Math.sin(x * 311.7 + y * 157.3) * 43758.5453;
      const noise = h.kind === 2 ? (grain - Math.floor(grain) - 0.5) * 0.1 : 0;
      const ink = Math.max(0, Math.min(1, h.ink + noise));
      out.push(x, y, headZ(x, y) + h.z, Math.sqrt(ink) * 1.05, h.kind, h.order);
    }
  }
  return Float32Array.from(out);
}

const page = document.querySelector('.page-life');
const holder = page && page.querySelector('.head');
const canvas = holder && holder.querySelector('canvas');
if (canvas) init();

function init() {
  const pts = Float32Array.from(HEAD_DOTS);
  const n = pts.length / 4;
  const ctx = canvas.getContext('2d');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const still = () => reducedMotion.matches;
  const fine = window.matchMedia('(pointer: fine)');
  const clamp = (v, l) => Math.max(-l, Math.min(l, v));

  let W = 0;
  let H = 0;
  let dpr = 1;
  const follow = { yaw: 0, pitch: 0 };
  const drag = { yaw: 0, pitch: 0 };
  const sensor = { yaw: 0, pitch: 0 };
  const scroll = { pitch: 0 }; // looks down along with the reader
  const cur = { yaw: 0, pitch: 0, vy: 0, vp: 0 };
  let grab = null;
  const festiveButton = document.getElementById('festive');
  const xmasOn = () => festiveButton?.getAttribute('aria-pressed') === 'true';
  let xmas = xmasOn() ? 1 : 0; // 0 plain, 1 hat on
  let extra = null; // the hat's dots, made on first use
  let hidden = null; // the face's dots under the hat
  let raf = 0;
  let last = 0;
  // size of each dot with the eye closed, or -1 where nothing changes
  const shut = new Float32Array(n).fill(-1);
  for (let k = 0; k < HEAD_WINK.length; k += 2) shut[HEAD_WINK[k]] = HEAD_WINK[k + 1];
  let wink = -1; // seconds since the wink began; < 0: eyes open
  let winks = 0;
  const lid = () => {
    if (wink < 0) return 0;
    if (wink < WINK.close) return wink / WINK.close;
    if (wink < WINK.close + WINK.hold) return 1;
    const o = Math.min(1, (wink - WINK.close - WINK.hold) / WINK.open);
    return 1 - o * o * (3 - 2 * o);
  };

  function resize() {
    const r = canvas.getBoundingClientRect();
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = Math.max(1, Math.round(r.width * dpr));
    H = Math.max(1, Math.round(r.height * dpr));
    canvas.width = W;
    canvas.height = H;
    draw();
  }

  function project(cy, sy, cp, sp, f, ox, oy, base, x, y, z, size, path) {
    const x1 = x * cy + z * sy;
    const z1 = -x * sy + z * cy;
    const y2 = y * cp - z1 * sp;
    const z2 = y * sp + z1 * cp;
    const s = f / (DIST - z2);
    const r = size * base * s;
    if (r < 0.05) return;
    const px = ox + x1 * s;
    const py = oy + y2 * s;
    path.moveTo(px + r, py);
    path.arc(px, py, r, 0, 6.2832);
  }

  function draw() {
    if (!W) return;
    const cy = Math.cos(cur.yaw);
    const sy = Math.sin(cur.yaw);
    const cp = Math.cos(cur.pitch);
    const sp = Math.sin(cur.pitch);
    // the head keeps its place and size; the canvas reaches up above it
    const Hh = H / (1 + ROOM);
    // the face fills ~90% of the head's height (or of its width, if narrower)
    const f = Math.min(Hh, W * 1.2) * 0.45 * DIST;
    const ox = W / 2;
    const oy = H - Hh / 2;
    const base = HEAD_STEP * DOT;
    ctx.clearRect(0, 0, W, H);
    const ink = new Path2D();
    const hat = new Path2D();
    const w = lid();
    if (xmas > 0 && !extra) {
      extra = hatDots();
      // when the hat covers a dot of the face: the order of the part on top
      hidden = new Float32Array(n).fill(-1);
      for (let i = 0; i < n; i++) {
        const x = pts[i * 4];
        const y = pts[i * 4 + 1];
        if (underHat(x, y)) hidden[i] = hatAt(x, y)?.order ?? 0.15;
      }
    }
    for (let i = 0; i < n; i++) {
      const k = i * 4;
      // a dot under the hat goes only once that part of the hat has landed
      let size = pts[k + 3];
      if (xmas > 0 && hidden[i] >= 0) {
        const g = xmas * 1.6 - hidden[i] * 0.6;
        size *= 1 - Math.max(0, Math.min(1, (g - 0.85) / 0.15));
      }
      if (w > 0 && shut[i] >= 0) size += (shut[i] - size) * w;
      project(cy, sy, cp, sp, f, ox, oy, base, pts[k], pts[k + 1], pts[k + 2], size, ink);
    }
    if (xmas > 0) {
      for (let k = 0; k < extra.length; k += 6) {
        // the hat drops on from above, the brim first
        const g = Math.max(0, Math.min(1, xmas * 1.6 - extra[k + 5] * 0.6));
        if (g <= 0) continue;
        const gg = g * g * (3 - 2 * g);
        const drop = (1 - gg) * -0.35;
        const cloth = extra[k + 4] === 1;
        project(cy, sy, cp, sp, f, ox, oy, base, extra[k], extra[k + 1] + drop, extra[k + 2], extra[k + 3] * gg, cloth ? hat : ink);
      }
    }
    ctx.fillStyle = getComputedStyle(canvas).color || '#000';
    ctx.fill(ink);
    ctx.fillStyle = ORANGE;
    ctx.fill(hat);
  }

  function target() {
    return {
      yaw: clamp(follow.yaw + drag.yaw + sensor.yaw, LIMIT),
      pitch: clamp(follow.pitch + drag.pitch + sensor.pitch + scroll.pitch, LIMIT),
    };
  }

  function step(now) {
    raf = 0;
    if (page.hidden) {
      last = 0;
      return;
    }
    const dt = last ? Math.min((now - last) / 1000, 0.05) : 1 / 60;
    last = now;
    const t = target();
    if (still()) {
      cur.yaw = t.yaw;
      cur.pitch = t.pitch;
      cur.vy = cur.vp = 0;
    } else {
      // a soft spring: it lags behind and settles with a hint of overshoot
      cur.vy += ((t.yaw - cur.yaw) * STIFF - cur.vy * DAMP) * dt;
      cur.vp += ((t.pitch - cur.pitch) * STIFF - cur.vp * DAMP) * dt;
      cur.yaw += cur.vy * dt;
      cur.pitch += cur.vp * dt;
    }
    const want = xmasOn() ? 1 : 0;
    if (still()) xmas = want;
    else if (xmas !== want) {
      const d = dt / XMAS_TIME;
      xmas = want > xmas ? Math.min(want, xmas + d) : Math.max(want, xmas - d);
    }
    holder.dataset.xmas = String(xmas);
    if (wink >= 0) {
      wink += dt;
      if (wink >= WINK_LEN) wink = -1;
    }
    holder.dataset.winks = String(winks);
    draw();
    const settled =
      wink < 0 &&
      xmas === want &&
      Math.abs(t.yaw - cur.yaw) < 1e-4 &&
      Math.abs(t.pitch - cur.pitch) < 1e-4 &&
      Math.abs(cur.vy) < 1e-3 &&
      Math.abs(cur.vp) < 1e-3;
    if (!settled) request();
    else last = 0;
  }

  function request() {
    if (!raf && !page.hidden) raf = requestAnimationFrame(step);
  }

  /* desktop: the face turns very slightly towards the cursor */
  window.addEventListener('pointermove', (e) => {
    if (page.hidden || grab || e.pointerType !== 'mouse' || !fine.matches) return;
    const r = holder.getBoundingClientRect();
    // distance from the face's centre, in face widths; eases out far away
    const dx = (e.clientX - (r.left + r.width / 2)) / r.width;
    const dy = (e.clientY - (r.top + r.height / 2)) / r.height;
    follow.yaw = Math.tanh(dx * 1.1) * FOLLOW.yaw;
    follow.pitch = -Math.tanh(dy * 1.1) * FOLLOW.pitch;
    request();
  });
  document.documentElement.addEventListener('pointerleave', () => {
    follow.yaw = follow.pitch = 0;
    request();
  });

  /* click / touch and drag: push it a little; it springs back */
  canvas.addEventListener('pointerdown', (e) => {
    if (grab || (e.pointerType === 'mouse' && e.button !== 0)) return;
    grab = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now(), moved: 0 };
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch {
      // works without capture as well
    }
    holder.classList.add('is-dragging');
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!grab || e.pointerId !== grab.id) return;
    // the further it is pushed, the harder it gets (soft limit)
    grab.moved = Math.max(grab.moved, Math.hypot(e.clientX - grab.x, e.clientY - grab.y));
    const soft = (d) => DRAG_LIMIT * Math.tanh((d * DRAG) / DRAG_LIMIT);
    drag.yaw = soft(e.clientX - grab.x);
    drag.pitch = -soft(e.clientY - grab.y);
    request();
  });
  const end = (e) => {
    if (!grab || e.pointerId !== grab.id) return;
    // a click (not a push): a wink
    const click = e.type === 'pointerup' && grab.moved < 8 && performance.now() - grab.t < 500;
    if (click && wink < 0) {
      wink = still() ? WINK.close : 0; // reduced motion: shut, then open, no blink animation
      winks++;
    }
    grab = null;
    drag.yaw = drag.pitch = 0;
    holder.classList.remove('is-dragging');
    request();
  };
  canvas.addEventListener('pointerup', end);
  canvas.addEventListener('pointercancel', end);

  /* the start page takes every wheel turn and arrow key for the type band;
     on this page they scroll the CV */
  page.addEventListener('wheel', (e) => e.stopPropagation(), { passive: true });

  /* scrolling down the CV: the face lowers its gaze a little, as if reading along */
  const onScroll = () => {
    scroll.pitch = -Math.min(page.scrollTop / (innerHeight * 0.8), 1) * SCROLL_LOOK;
    request();
  };
  page.addEventListener('scroll', onScroll, { passive: true });
  page.addEventListener('keydown', (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'PageUp', 'PageDown', 'Home', 'End', ' '].includes(e.key))
      e.stopPropagation();
  });

  /* phone tilt (iOS: works once the start page got the permission) */
  let neutral = null;
  const rad = Math.PI / 180;
  if (window.matchMedia('(pointer: coarse)').matches) {
    window.addEventListener('deviceorientation', (e) => {
      if (e.beta === null || e.gamma === null || page.hidden || still()) return;
      const angle = (screen.orientation && screen.orientation.angle) || window.orientation || 0;
      let fb = e.beta;
      let lr = e.gamma;
      if (angle === 90) [fb, lr] = [-e.gamma, e.beta];
      else if (angle === -90 || angle === 270) [fb, lr] = [e.gamma, -e.beta];
      else if (angle === 180) [fb, lr] = [-e.beta, -e.gamma];
      if (!neutral) neutral = { fb, lr };
      const y = clamp((lr - neutral.lr) * rad * SENSOR_GAIN, SENSOR_LIMIT);
      const p = clamp(-(fb - neutral.fb) * rad * SENSOR_GAIN, SENSOR_LIMIT);
      if (Math.abs(y - sensor.yaw) < 0.004 && Math.abs(p - sensor.pitch) < 0.004) return;
      sensor.yaw = y;
      sensor.pitch = p;
      request();
    });
  }

  /* run only while the page is open */
  new MutationObserver(() => {
    if (page.hidden) return;
    neutral = null;
    onScroll();
    resize();
    request();
  }).observe(page, { attributes: true, attributeFilter: ['hidden'] });
  new ResizeObserver(resize).observe(canvas);
  reducedMotion.addEventListener('change', request);
  if (festiveButton)
    new MutationObserver(request).observe(festiveButton, { attributes: true, attributeFilter: ['aria-pressed'] });
  resize();
}
