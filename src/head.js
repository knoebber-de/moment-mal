// life: a portrait above the CV, built from large black halftone dots.
// The dots sit on the curved face in 3D (see head-data.js), so the slightest
// turn shows depth. The face always looks at the viewer; it only gives way a
// little and springs back:
// - desktop: it turns towards the cursor
// - click / touch and drag: push it a bit, it returns when let go
// - scrolling the CV: it lowers its gaze a little, following the text
// - phone: tilting the phone tips it slightly (once the sensor was allowed)
// In snow mode (the asterisk in the corner) the head gets an orange Santa
// hat dropped on and its beard grows longer; both made of the same dots.

import { HEAD_STEP, HEAD_DOTS } from './head-data.js';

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
const XMAS_TIME = 1.1; // seconds for the hat to land and the beard to grow
const HAIR_LINE = -0.56; // originals above this disappear under the hat

// A click on the face makes it wink: its left eye (right as seen) closes
// for a moment. Inside the glasses the eye's dots turn to skin, except for
// a dark line along the closed lid, curved like a smile.
const EYE = { x: 0.22, y: -0.13, rx: 0.14, ry: 0.07 };
const LID = (x) => -0.124 + 0.03 * (1 - ((x - EYE.x) / EYE.rx) ** 2);
const WINK = { close: 0.08, hold: 0.14, open: 0.16 }; // seconds
const WINK_LEN = WINK.close + WINK.hold + WINK.open;

// size of each dot with the eye closed, or -1 where nothing changes
function closedEye(pts) {
  const out = new Float32Array(pts.length / 4).fill(-1);
  for (let i = 0; i < out.length; i++) {
    const x = pts[i * 4];
    const y = pts[i * 4 + 1];
    const e = ((x - EYE.x) / EYE.rx) ** 2 + ((y - EYE.y) / EYE.ry) ** 2;
    if (e > 1) continue;
    const onLid = Math.abs(y - LID(x)) < HEAD_STEP * 0.75 && Math.abs(x - EYE.x) < EYE.rx * 0.85;
    out[i] = onLid ? 0.86 - 0.3 * ((x - EYE.x) / EYE.rx) ** 2 : 0.3;
  }
  return out;
}

// The extra dots of snow mode, on the face's own square grid.
// Each: x, y, z, size, kind (0 beard, 1 hat), order (0..1, when it appears).
function xmasDots() {
  const out = [];
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const tone = (v) => [0.28, 0.48, 0.68, 0.86, 1][Math.max(0, Math.min(4, Math.round(v * 4)))];

  // the hat: a soft cone swept along a curve that flops over to the right,
  // a fur brim across the forehead and a bobble at the tip
  const C = (t) => [0.78 * t ** 1.8, -0.64 - 1.3 * t + 1.0 * t * t];
  const R = (t) => 0.52 * (1 - t) ** 1.3 + 0.035;
  const SAMPLES = Array.from({ length: 121 }, (_, i) => i / 120);
  const tip = C(1);
  const bob = [tip[0] + 0.03, tip[1] + 0.06];

  const J0 = Math.floor(-1.5 / HEAD_STEP);
  const J1 = Math.ceil(2.65 / HEAD_STEP);
  const K = Math.ceil(1.02 / HEAD_STEP);
  for (let j = J0; j <= J1; j++) {
    const y = -1 + j * HEAD_STEP;
    for (let k = -K; k <= K; k++) {
      const x = k * HEAD_STEP;

      // bobble
      const db = Math.hypot(x - bob[0], y - bob[1]);
      if (db < 0.105) {
        out.push(x, y, 0.32 + Math.sqrt(1 - (db / 0.105) ** 2) * 0.08, tone(0.85 + rnd() * 0.15), 1, 1);
        continue;
      }
      // brim: a rolled band, rounded at both ends
      const bw = 0.64;
      const by = HAIR_LINE - 0.06;
      const bh = 0.08;
      const ex = Math.max(0, Math.abs(x) - (bw - bh));
      if (Math.hypot(ex, y - by) < bh) {
        const z = 0.55 * Math.sqrt(Math.max(0, 1 - (x / (bw + 0.05)) ** 2)) + 0.08;
        out.push(x, y, z, tone(0.95 + rnd() * 0.1), 1, 0.15);
        continue;
      }
      // cone (above the brim only)
      if (y < by) {
        let best = null;
        for (const t of SAMPLES) {
          const [cx, cy] = C(t);
          const d = Math.hypot(x - cx, y - cy) / R(t);
          if (d < 1 && (!best || d < best.d)) best = { d, t };
        }
        if (best) {
          const { d, t } = best;
          // rounder towards the edges, a darker crease where it flops
          const crease = Math.max(0, 1 - Math.abs(t - 0.55) / 0.2) * 0.25;
          const v = 0.3 + d ** 3 * 0.5 + crease + (rnd() - 0.5) * 0.12;
          const z = 0.25 + (1 - t) * 0.2 + Math.sqrt(1 - d * d) * R(t) * 0.7;
          out.push(x, y, z, tone(v), 1, 0.15 + t * 0.8);
        }
        continue;
      }
      // beard: hangs below the chin and ends in a soft point
      if (y > 0.88) {
        const u = (y - 0.88) / 0.6; // 0 at the chin, 1 at the tip
        if (u > 1) continue;
        const half = 0.31 * Math.cos((u * Math.PI) / 2) ** 0.8 + 0.02;
        const e = Math.abs(x) / half;
        if (e > 1) continue;
        // frays out towards its edge and its tip, like the original beard
        const fray = Math.max(e, u) ** 3;
        if (fray > 0.35 && rnd() < fray * 0.5) continue;
        const v = 1 - fray * 0.75 + (rnd() - 0.5) * 0.12;
        const z = (0.2 - u * 0.12) * Math.sqrt(Math.max(0, 1 - e * e)) + 0.02;
        out.push(x, y, z, tone(v), 0, u);
      }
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
  let xmas = xmasOn() ? 1 : 0; // 0 plain, 1 hat on and beard grown
  let extra = null; // the dots of snow mode, made on first use
  let raf = 0;
  let last = 0;
  const shut = closedEye(pts);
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
    // ease the snow-mode change; the view widens to fit hat and beard
    const e = xmas * xmas * (3 - 2 * xmas);
    const span = 1 + 0.52 * e; // half the visible height, in face units
    // the face fills ~90% of the canvas height (or of its width, if narrower)
    const f = (Math.min(H, W * 1.2) * 0.45 * DIST) / span;
    const ox = W / 2;
    const oy = H / 2;
    const base = HEAD_STEP * DOT;
    ctx.clearRect(0, 0, W, H);
    const ink = new Path2D();
    const hat = new Path2D();
    const w = lid();
    for (let i = 0; i < n; i++) {
      const k = i * 4;
      const y = pts[k + 1];
      // the hair disappears under the hat
      let size = y < HAIR_LINE ? pts[k + 3] * Math.max(0, 1 - e * 1.6) : pts[k + 3];
      if (w > 0 && shut[i] >= 0) size += (shut[i] - size) * w;
      project(cy, sy, cp, sp, f, ox, oy, base, pts[k], y, pts[k + 2], size, ink);
    }
    if (xmas > 0) {
      if (!extra) extra = xmasDots();
      for (let k = 0; k < extra.length; k += 6) {
        const isHat = extra[k + 4] === 1;
        // the hat drops on from above; the beard grows downwards
        const g = Math.max(0, Math.min(1, (xmas * 1.6 - extra[k + 5] * 0.6) / 1));
        if (g <= 0) continue;
        const gg = g * g * (3 - 2 * g);
        const drop = isHat ? (1 - gg) * -0.35 : 0;
        project(cy, sy, cp, sp, f, ox, oy, base, extra[k], extra[k + 1] + drop, extra[k + 2], extra[k + 3] * gg, isHat ? hat : ink);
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
    const r = canvas.getBoundingClientRect();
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
