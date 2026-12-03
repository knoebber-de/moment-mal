// Snowfall of asterisks. Each flake is the '*' of a different Google Font,
// with all its arms. Flakes drift down slowly, sway and turn gently; small
// ones are fainter and softer, which reads as depth.

// Faces with characterful asterisks. They are bundled with the site
// (Fontsource builds of the Google Fonts, under the SIL Open Font License),
// so no request goes to Google; the files are only fetched on the first
// snowfall.
import abrilFatface from '@fontsource/abril-fatface/files/abril-fatface-latin-400-normal.woff2?url';
import archivoBlack from '@fontsource/archivo-black/files/archivo-black-latin-400-normal.woff2?url';
import bodoniModa from '@fontsource/bodoni-moda/files/bodoni-moda-latin-700-normal.woff2?url';
import bricolage from '@fontsource/bricolage-grotesque/files/bricolage-grotesque-latin-800-normal.woff2?url';
import dmSerif from '@fontsource/dm-serif-display/files/dm-serif-display-latin-400-normal.woff2?url';
import fraunces from '@fontsource/fraunces/files/fraunces-latin-900-normal.woff2?url';
import plexMono from '@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-700-normal.woff2?url';
import rubikMono from '@fontsource/rubik-mono-one/files/rubik-mono-one-latin-400-normal.woff2?url';
import spaceGrotesk from '@fontsource/space-grotesk/files/space-grotesk-latin-700-normal.woff2?url';
import syne from '@fontsource/syne/files/syne-latin-800-normal.woff2?url';
import unbounded from '@fontsource/unbounded/files/unbounded-latin-700-normal.woff2?url';
import youngSerif from '@fontsource/young-serif/files/young-serif-latin-400-normal.woff2?url';
import bigShoulders from '@fontsource/big-shoulders-display/files/big-shoulders-display-latin-900-normal.woff2?url';
import instrumentSerif from '@fontsource/instrument-serif/files/instrument-serif-latin-400-normal.woff2?url';

const FLAKE_FONTS = [
  { family: 'Abril Fatface', weight: 400, url: abrilFatface },
  { family: 'Archivo Black', weight: 400, url: archivoBlack },
  { family: 'Bodoni Moda', weight: 700, url: bodoniModa },
  { family: 'Bricolage Grotesque', weight: 800, url: bricolage },
  { family: 'DM Serif Display', weight: 400, url: dmSerif },
  { family: 'Fraunces', weight: 900, url: fraunces },
  { family: 'IBM Plex Mono', weight: 700, url: plexMono },
  { family: 'Rubik Mono One', weight: 400, url: rubikMono },
  { family: 'Space Grotesk', weight: 700, url: spaceGrotesk },
  { family: 'Syne', weight: 800, url: syne },
  { family: 'Unbounded', weight: 700, url: unbounded },
  { family: 'Young Serif', weight: 400, url: youngSerif },
  { family: 'Big Shoulders Display', weight: 900, url: bigShoulders },
  { family: 'Instrument Serif', weight: 400, url: instrumentSerif },
];
// the site's own faces are already loaded
const LOCAL_FONTS = [
  { family: 'Anton', weight: 400 },
  { family: 'Anybody', weight: 900 },
  { family: 'Playfair Display', weight: 500, style: 'italic' },
  { family: 'Inter', weight: 700 },
];

const fontCss = (f, px) => `${f.style || 'normal'} ${f.weight} ${px}px "${f.family}"`;

let fontsReady = null;
function loadFonts() {
  if (fontsReady) return fontsReady;
  fontsReady = Promise.all(
    FLAKE_FONTS.map((f) => {
      const face = new FontFace(f.family, `url(${f.url}) format('woff2')`, { weight: String(f.weight) });
      document.fonts.add(face);
      return Promise.race([face.load().then(() => f), new Promise((r) => setTimeout(() => r(null), 4000))]).catch(
        () => null,
      );
    }),
  ).then((loaded) => [...loaded.filter(Boolean), ...LOCAL_FONTS]);
  return fontsReady;
}

/* ------------------------------------------------------------------ */
/* one flake image per font                                            */
/* ------------------------------------------------------------------ */

const SPRITE = 96; // px the glyph is drawn at; flakes are scaled down from it

// Draw the font's '*' centred on its ink and scaled to fill the sprite.
// Returns a white mask on transparent, to be tinted later.
function makeMask(font) {
  const S = SPRITE * 2;
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const ctx = c.getContext('2d');
  ctx.font = fontCss(font, SPRITE);
  const m = ctx.measureText('*');
  const w = m.actualBoundingBoxLeft + m.actualBoundingBoxRight;
  const h = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent;
  if (!(w > 2 && h > 2)) return null;
  // the longer side of the ink box fills 90 % of the sprite
  const k = (SPRITE * 0.9) / Math.max(w, h);
  ctx.font = fontCss(font, SPRITE * k);
  const mk = ctx.measureText('*');
  ctx.fillStyle = '#fff';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(
    '*',
    S / 2 - (mk.actualBoundingBoxRight - mk.actualBoundingBoxLeft) / 2,
    S / 2 + (mk.actualBoundingBoxAscent - mk.actualBoundingBoxDescent) / 2,
  );
  const out = document.createElement('canvas');
  out.width = SPRITE;
  out.height = SPRITE;
  out.getContext('2d').drawImage(c, -SPRITE / 2, -SPRITE / 2);
  return out;
}

function tinted(mask, color, blur) {
  const c = document.createElement('canvas');
  const pad = Math.ceil(blur * 3);
  c.width = SPRITE + pad * 2;
  c.height = SPRITE + pad * 2;
  const ctx = c.getContext('2d');
  if (blur) ctx.filter = `blur(${blur}px)`;
  ctx.drawImage(mask, pad, pad);
  ctx.filter = 'none';
  ctx.globalCompositeOperation = 'source-in';
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, c.width, c.height);
  return { canvas: c, pad };
}

/* ------------------------------------------------------------------ */
/* the snowfall                                                        */
/* ------------------------------------------------------------------ */

// `palette()` names the colours for what lies underneath right now: the
// main colour of most flakes and the accent of a few
export function createSnow({ colors, reducedMotion, onFrame, palette = () => ({ main: colors.cream, accent: colors.orange }) }) {
  const canvas = document.createElement('canvas');
  canvas.className = 'snow';
  canvas.setAttribute('aria-hidden', 'true');
  canvas.hidden = true;
  document.body.append(canvas);
  const ctx = canvas.getContext('2d');

  let sprites = []; // per font: { [colour|blur]: {canvas, pad} }
  let flakes = [];
  let falling = false; // new flakes keep coming
  let raf = 0;
  let last = 0;
  let W = 0;
  let H = 0;
  let dpr = 1;

  const resize = () => {
    dpr = Math.min(window.devicePixelRatio, 2);
    W = window.innerWidth;
    H = window.innerHeight;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
  };
  window.addEventListener('resize', resize);

  const rnd = (a, b) => a + Math.random() * (b - a);

  function spriteFor(i, color, blur) {
    const s = sprites[i];
    const key = `${color}|${blur}`;
    if (!s.variants[key]) s.variants[key] = tinted(s.mask, color, blur);
    return s.variants[key];
  }

  function makeFlake(spread) {
    // many small far flakes, few large near ones
    const z = Math.random() ** 1.8;
    const size = 10 + z * 46;
    return {
      sprite: Math.floor(Math.random() * sprites.length),
      accent: Math.random() < 0.16,
      blur: z < 0.3 ? 3 : 0,
      size,
      alpha: 0.35 + z * 0.6,
      x: rnd(-0.05, 1.05) * W,
      y: spread ? rnd(-H, H) : rnd(-0.25 * H, -size),
      vy: 14 + z * 46, // px per second: slow, near ones a little faster
      sway: rnd(8, 26) * (0.5 + z),
      freq: rnd(0.15, 0.45),
      phase: rnd(0, Math.PI * 2),
      turn: rnd(0, Math.PI * 2),
      spin: rnd(-0.35, 0.35), // radians per second: a slow, gentle turn
    };
  }

  function draw() {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const t = performance.now() / 1000;
    const pal = palette();
    for (const f of flakes) {
      const sp = spriteFor(f.sprite, f.accent ? pal.accent : pal.main, f.blur);
      const x = f.x + Math.sin(t * f.freq * Math.PI * 2 + f.phase) * f.sway;
      const scale = f.size / SPRITE;
      ctx.save();
      ctx.globalAlpha = f.alpha;
      ctx.translate(x, f.y);
      ctx.rotate(f.turn + t * f.spin);
      ctx.scale(scale, scale);
      ctx.drawImage(sp.canvas, -SPRITE / 2 - sp.pad, -SPRITE / 2 - sp.pad);
      ctx.restore();
    }
  }

  function tick(now) {
    raf = 0;
    const dt = last ? Math.min((now - last) / 1000, 0.1) : 0;
    last = now;
    for (const f of flakes) f.y += f.vy * dt;
    flakes = flakes.filter((f) => {
      if (f.y - f.size < H) return true;
      return false;
    });
    if (falling) {
      const want = target();
      while (flakes.length < want) flakes.push(makeFlake(false));
    }
    draw();
    onFrame?.();
    if (falling || flakes.length) raf = requestAnimationFrame(tick);
    else {
      canvas.hidden = true;
      last = 0;
    }
  }

  const target = () => Math.max(28, Math.round((W * H) / 15000));

  async function start() {
    falling = true;
    const fonts = await loadFonts();
    if (!falling) return;
    if (!sprites.length) {
      sprites = fonts.map((f) => ({ font: f, mask: makeMask(f), variants: {} })).filter((s) => s.mask);
    }
    resize();
    canvas.hidden = false;
    if (reducedMotion.matches) {
      // a still scattering instead of a snowfall
      flakes = Array.from({ length: target() }, () => makeFlake(true)).map((f) => ({ ...f, y: rnd(0, H) }));
      draw();
      return;
    }
    if (!raf) raf = requestAnimationFrame(tick);
  }

  function stop() {
    falling = false;
    if (reducedMotion.matches) {
      flakes = [];
      canvas.hidden = true;
    }
    // otherwise the flakes on screen drift out, then the layer hides
  }

  return {
    start,
    stop,
    get falling() {
      return falling;
    },
    get count() {
      return flakes.length;
    },
    get fonts() {
      return sprites.map((s) => s.font.family);
    },
  };
}
