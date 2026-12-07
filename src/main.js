import '@fontsource/anybody/900.css';
import '@fontsource/playfair-display/500-italic.css';
import '@fontsource/inter/400.css';
import '@fontsource/inter/700.css';
import '@fontsource/anton/400.css';
import './style.css';

import * as THREE from 'three';
import { createInput, createTiltSensor, createScribbleSensor } from './input.js';
import { createBackdrop } from './backdrop.js';
import { createPoster, COLORS } from './poster.js';
import { createSnow } from './snow.js';
import { asteriskSvgPath } from './asterisk.js';
import { createPages } from './pages.js';
import './head.js'; // life: the dotted head above the CV

// One pass round the ring. The ring closes the sentence by itself:
// …KUNST IST NICHT DESIGN IST NICHT KUNST IST NICHT DESIGN…
const PHRASE = 'KUNST IST NICHT DESIGN IST NICHT';
const SENTENCE = 'Kunst ist nicht Design ist nicht Kunst'; // for screen readers
const FESTIVE_PHRASE = 'HAPPY NEW YEAH!';
const TEXT_SWITCH = 4.5; // seconds for the new words to spread from the far arc to the front
const CREAM = new THREE.Color('#efeae0');
const ORANGE = COLORS.orange;

// Orientation of the orbit (taken from the reference): the ring plane is
// tipped away from the viewer and rolled clockwise, so its long axis falls
// from upper left to lower right and the nearest arc sits bottom left.
// (?tilt=&roll=&dist=&fov= override these while developing)
const tune = import.meta.env.DEV ? new URLSearchParams(location.search) : new URLSearchParams();
const num = (k, d) => (tune.has(k) ? parseFloat(tune.get(k)) : d);
const TILT_X = num('tilt', 0.22); // flat on load; mouse drag / phone tilt changes it
const ROLL_Z = num('roll', -0.3);
const FOV = num('fov', 56);
const DIST = num('dist', 1.72);
const REPEATS = num('rep', 2); // twice round the ring: still one endless sentence
const PHASE = num('phase', 1.25); // where the phrase starts on the near arc
const SHIFT = num('shift', 0.08); // optical centre offset (fraction of height)
const BLUR = num('blur', 0.07); // softening of the far arc, in band heights
const BLUR_MARGIN = 0.4; // room above and below the type for the blur to fade out
const TILT_RANGE = [0.04, 1.25]; // how far the orbit can be tipped by the viewer
const AUTO_SPEED = 0.07; // radians per second the text keeps drifting on its own
const SETTLE = 1.4; // seconds for the drift to ease in from rest
const BRAKE = 0.35; // seconds for faster manual motion to brake down to the drift

// Easter egg: shaking the phone or scribbling wildly with the mouse makes
// the band burst into its letters; they come back one by one and the page
// is where it was right after loading.
const BURST = { out: 0.7, backAt: 1.5, stagger: 0.7, back: 1.5 }; // seconds
const BURST_END = BURST.backAt + BURST.stagger + BURST.back;

const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

const canvas = document.getElementById('scene');
const stage = document.getElementById('stage');

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
renderer.setClearColor(0x000000, 1);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 100);


/* ------------------------------------------------------------------ */
/* Text band texture                                                   */
/* ------------------------------------------------------------------ */

// Both phrases are drawn at the same type size. The main phrase sets the
// ring's circumference; the second phrase keeps its natural word spaces and
// is repeated as often as the circumference allows, the room left over
// becoming the pause between one repetition and the next.
function buildTextTextures() {
  const maxTex = Math.min(renderer.capabilities.maxTextureSize, 8192);
  const probe = document.createElement('canvas').getContext('2d');
  const font = (px) => `400 ${px}px Anton`;

  // Measure at a reference size to get proportions of the real font.
  const ref = 200;
  probe.font = font(ref);
  const m = probe.measureText(PHRASE);
  const capTop = m.actualBoundingBoxAscent;
  const space = probe.measureText(' ').width;
  // One repetition = phrase + one word space, so the loop reads on as a
  // single sentence: …IST NICHT KUNST IST NICHT…
  const unitW = m.width + space;
  const padY = capTop * 0.06;
  const unitH = capTop + padY * 2;

  // Pick the biggest font size that fits into the GPU texture limit.
  const scale = Math.min(maxTex / unitW, 640 / unitH);
  const h = Math.ceil(unitH * scale);

  const texture = (width, drawText) => {
    const c = document.createElement('canvas');
    c.width = Math.ceil(width * scale);
    c.height = h;
    const ctx = c.getContext('2d');
    ctx.font = font(ref * scale);
    ctx.fillStyle = '#fff';
    ctx.textBaseline = 'alphabetic';
    drawText(ctx, (padY + capTop) * scale);
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
    tex.colorSpace = THREE.NoColorSpace;
    tex.needsUpdate = true;
    return { tex, aspect: c.width / h };
  };

  const main = texture(unitW, (ctx, base) => ctx.fillText(PHRASE, space * 0.5 * scale, base));
  // where each letter starts, as a share of one repetition (for the burst)
  const letterStarts = (text, x0) =>
    [...text].flatMap((ch, i) => (ch === ' ' ? [] : [x0 + probe.measureText(text.slice(0, i)).width]));
  main.cuts = letterStarts(PHRASE, space * 0.5).map((x) => x / unitW);

  const words = FESTIVE_PHRASE.split(' ');
  const wordW = words.map((w) => probe.measureText(w).width);
  const lineW = wordW.reduce((a, b) => a + b, 0) + space * (words.length - 1);
  const circumference = REPEATS * unitW;
  let repeats = Math.max(1, Math.round(circumference / (lineW + space * 1.4)));
  // the pause between repetitions never shrinks below most of a word space
  while (repeats > 1 && circumference / repeats - lineW < space * 0.9) repeats--;
  const unit2 = circumference / repeats;
  const pause = unit2 - lineW;
  const festive = texture(unit2, (ctx, base) => {
    let x = pause / 2;
    words.forEach((w, i) => {
      ctx.fillText(w, x * scale, base);
      x += wordW[i] + space;
    });
  });

  festive.cuts = [];
  let wx = pause / 2;
  words.forEach((w, i) => {
    festive.cuts.push(...letterStarts(w, wx).map((x) => x / unit2));
    wx += wordW[i] + space;
  });

  return { main: { ...main, repeats: REPEATS }, festive: { ...festive, repeats } };
}

/* ------------------------------------------------------------------ */
/* Scene                                                               */
/* ------------------------------------------------------------------ */

const bandVert = /* glsl */ `
  varying vec2 vUv; // x: once round the ring = 0..1, y: 0..1 spans the type
  varying vec3 vNormalV;
  varying vec3 vPosV;
  uniform float uMargin; // empty band above and below the type, in band heights
  // easter egg: the band bursts into its letters and puts itself together
  // again. Only the letter-by-letter geometry (see buildShards) has these.
  uniform float uBurstT; // seconds since the burst began; < 0: at rest
  uniform float uRadius;
  attribute vec3 aCenter; // middle of the letter on the ring
  attribute vec4 aRand; // 0..1 each
  attribute vec3 aAxis; // the letter tumbles round this axis

  vec3 rotate(vec3 v, vec3 k, float a) {
    return v * cos(a) + cross(k, v) * sin(a) + k * dot(k, v) * (1.0 - cos(a));
  }

  void main() {
    // the geometry is taller than the type so the blur can fade out
    // instead of being cut off; v = 0..1 still spans exactly the type
    vUv = vec2(uv.x, uv.y * (1.0 + 2.0 * uMargin) - uMargin);
    vec3 pos = position;
    vec3 nrm = normal;
    if (uBurstT >= 0.0) {
      float t = uBurstT;
      // out: fast, easing off; then a slow float; then back, one by one
      float o = clamp(t / ${BURST.out.toFixed(3)}, 0.0, 1.0);
      o = 1.0 - (1.0 - o) * (1.0 - o) * (1.0 - o);
      float b = clamp((t - ${BURST.backAt.toFixed(3)} - aRand.w * ${BURST.stagger.toFixed(3)}) / ${BURST.back.toFixed(3)}, 0.0, 1.0);
      b = b * b * b * (b * (b * 6.0 - 15.0) + 10.0);
      float k = o * (1.0 - b) * (1.0 + 0.3 * min(t, ${BURST.backAt.toFixed(3)}) / ${BURST.backAt.toFixed(3)});
      vec3 out_ = normalize(vec3(aCenter.x, 0.0, aCenter.z));
      vec3 along = vec3(out_.z, 0.0, -out_.x);
      vec3 offset = out_ * uRadius * (0.1 + 0.5 * aRand.x)
        + vec3(0.0, 1.0, 0.0) * uRadius * (aRand.y - 0.5) * 1.2
        + along * uRadius * (aRand.z - 0.5) * 0.6;
      float spin = (aRand.w - 0.5) * 2.0 * 9.0 + sign(aRand.w - 0.5) * 2.0;
      pos = aCenter + rotate(position - aCenter, aAxis, spin * k) + offset * k;
      nrm = rotate(normal, aAxis, spin * k);
    }
    vec4 mv = modelViewMatrix * vec4(pos, 1.0);
    vPosV = mv.xyz;
    vNormalV = normalize(normalMatrix * nrm);
    gl_Position = projectionMatrix * mv;
  }
`;

const bandFrag = /* glsl */ `
  // two phrases: the one shown (From) and, while it changes, the next (To)
  uniform sampler2D uFrom;
  uniform sampler2D uTo;
  uniform vec2 uRepeat; // x: repeats of From round the ring, y: of To
  uniform vec2 uAspect; // one repetition of From / To, in band heights
  uniform float uMix; // 0 → 1: To spreads from the far arc to the front
  uniform vec3 uColor;
  uniform vec3 uLightDir;
  uniform vec2 uDepth; // near / far distance of the ring from the camera
  uniform float uBlur; // blur radius at the far end, in band heights
  varying vec2 vUv;
  varying vec3 vNormalV;
  varying vec3 vPosV;

  // above and below the type there is nothing: no clamped edge pixels
  float tap(sampler2D map, vec2 uv, float bias) {
    float inside = step(0.0, uv.y) * step(uv.y, 1.0);
    return inside * texture2D(map, uv, bias).a;
  }

  // depth of field: the near arc stays sharp, the far arc goes soft,
  // stretched along the band like the reference's motion blur
  float coverage(sampler2D map, vec2 uv, float aspect, float blur) {
    // each tap reads a pre-filtered (coarser mip) texel, so few taps suffice
    float bias = blur * 45.0;
    float a = tap(map, uv, bias);
    if (blur > 0.002) {
      float sum = a;
      for (int i = 1; i < 16; i++) {
        float fi = float(i);
        float r = sqrt(fi / 16.0) * blur;
        float t = fi * 2.39996;
        vec2 o = vec2(cos(t) * r * 1.8 / aspect, sin(t) * r);
        sum += tap(map, uv + o, bias);
      }
      a = sum / 16.0;
    }
    return a;
  }

  void main() {
    float d = clamp((-vPosV.z - uDepth.x) / (uDepth.y - uDepth.x), 0.0, 1.0);
    float blur = uBlur * smoothstep(0.3, 0.95, d);

    // the change of phrase starts at the far, blurred arc and spreads
    // round both sides to the front, with a soft seam
    float soft = 0.12;
    float p = uMix * (1.0 + 2.0 * soft) - soft;
    float w = uMix <= 0.0 ? 0.0 : uMix >= 1.0 ? 1.0 : smoothstep(1.0 - p - soft, 1.0 - p + soft, d);
    // (branch on the uniform only, so texture lookups stay in uniform flow)
    float a = 0.0;
    if (uMix < 1.0) a += (1.0 - w) * coverage(uFrom, vec2(vUv.x * uRepeat.x, vUv.y), uAspect.x, blur);
    if (uMix > 0.0) a += w * coverage(uTo, vec2(vUv.x * uRepeat.y, vUv.y), uAspect.y, blur);
    // crisp edges where sharp, true soft falloff where blurred
    float crisp = clamp((a - 0.5) / max(fwidth(a), 1e-4) + 0.5, 0.0, 1.0);
    a = mix(crisp, a, smoothstep(0.0, 0.025, blur));
    if (a < 0.004) discard;

    vec3 n = normalize(vNormalV);
    vec3 v = normalize(-vPosV);
    if (!gl_FrontFacing) n = -n;

    float lambert = max(dot(n, uLightDir), 0.0);
    float facing = abs(dot(n, v));
    float shade = gl_FrontFacing
      ? 0.90 + 0.10 * lambert          // outside of the band
      : 0.80 + 0.06 * lambert;         // inside of the far band
    shade *= mix(0.78, 1.0, smoothstep(0.0, 0.5, facing));

    // atmospheric falloff: the far arc recedes into the black
    shade *= mix(1.04, 0.86, d);

    gl_FragColor = vec4(uColor * shade, a);
  }
`;

const orbit = new THREE.Group(); // tilted plane of the ellipse
orbit.rotation.order = 'ZXY';
orbit.rotation.set(TILT_X, 0, ROLL_Z);
scene.add(orbit);

const spinner = new THREE.Group(); // text travels along the orbit
orbit.add(spinner);

let radius = 4;
const BAND_H = 1;

let bandMaterial;
let phrases = null;
const bandMeshes = [];
let bandParts = []; // the two visible meshes (inside, outside)
let bandGeo = null; // the whole ring

// The same ring cut into its letters, each a separate strip with its own
// centre, random numbers and tumbling axis: what flies apart in a burst.
function buildShards(phrase) {
  const cuts = [];
  for (let r = 0; r < phrase.repeats; r++) for (const c of phrase.cuts) cuts.push((r + c) / phrase.repeats);
  cuts.sort((a, b) => a - b);
  const h = (BAND_H * (1 + 2 * BLUR_MARGIN)) / 2;
  const pos = [];
  const nrm = [];
  const uv = [];
  const center = [];
  const rand = [];
  const axis = [];
  const index = [];
  for (let i = 0; i < cuts.length; i++) {
    const u0 = cuts[i];
    const u1 = i + 1 < cuts.length ? cuts[i + 1] : cuts[0] + 1;
    const segs = Math.max(2, Math.ceil((u1 - u0) * 512));
    const mid = ((u0 + u1) / 2) * Math.PI * 2;
    const c = [radius * Math.sin(mid), 0, radius * Math.cos(mid)];
    const rnd = [Math.random(), Math.random(), Math.random(), Math.random()];
    const ax = new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize();
    const first = pos.length / 3;
    for (let s = 0; s <= segs; s++) {
      const u = u0 + ((u1 - u0) * s) / segs;
      const th = u * Math.PI * 2;
      for (const [y, v] of [[h, 1], [-h, 0]]) {
        pos.push(radius * Math.sin(th), y, radius * Math.cos(th));
        nrm.push(Math.sin(th), 0, Math.cos(th));
        uv.push(u, v);
        center.push(...c);
        rand.push(...rnd);
        axis.push(ax.x, ax.y, ax.z);
      }
    }
    // same winding as THREE.CylinderGeometry
    for (let s = 0; s < segs; s++) {
      const a = first + s * 2;
      const b = a + 1;
      const cc = a + 3;
      const d = a + 2;
      index.push(a, b, d, b, cc, d);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('aCenter', new THREE.Float32BufferAttribute(center, 3));
  g.setAttribute('aRand', new THREE.Float32BufferAttribute(rand, 4));
  g.setAttribute('aAxis', new THREE.Float32BufferAttribute(axis, 3));
  g.setIndex(index);
  return g;
}

function buildBand() {
  phrases = buildTextTextures();
  const { aspect } = phrases.main;
  // Keep the font's true proportions: circumference / height must equal the
  // texture's aspect ratio times the number of repetitions.
  radius = (aspect * REPEATS * BAND_H) / (2 * Math.PI);

  const geo = new THREE.CylinderGeometry(radius, radius, BAND_H * (1 + 2 * BLUR_MARGIN), 512, 1, true);
  bandMaterial = new THREE.ShaderMaterial({
    vertexShader: bandVert,
    fragmentShader: bandFrag,
    transparent: true,
    depthWrite: false,
    uniforms: {
      uFrom: { value: phrases.main.tex },
      uTo: { value: phrases.festive.tex },
      uRepeat: { value: new THREE.Vector2(phrases.main.repeats, phrases.festive.repeats) },
      uAspect: { value: new THREE.Vector2(phrases.main.aspect, phrases.festive.aspect) },
      uMix: { value: 0 },
      uMargin: { value: BLUR_MARGIN },
      uColor: { value: CREAM },
      uLightDir: { value: new THREE.Vector3(-0.3, 0.6, 0.75).normalize() },
      uDepth: { value: new THREE.Vector2(1, 10) },
      uBlur: { value: BLUR },
      uBurstT: { value: -1 },
      uRadius: { value: radius },
    },
  });
  // A thin ring is hit at most once from outside (near arc) and once from
  // inside (far arc), so drawing the inside first, then the outside, keeps
  // the soft, blended edges correctly layered.
  const inside = new THREE.Mesh(geo, bandMaterial.clone());
  inside.material.side = THREE.BackSide;
  inside.material.uniforms = bandMaterial.uniforms;
  inside.renderOrder = 1;
  const outside = new THREE.Mesh(geo, bandMaterial);
  outside.material.side = THREE.FrontSide;
  outside.renderOrder = 2;
  spinner.add(inside, outside);
  bandParts = [inside, outside];
  bandGeo = geo;

  // Grabbing uses the band's true height, not the blur margin: two
  // invisible stand-ins of the exact type band are what the pointer hits.
  const pickGeo = new THREE.CylinderGeometry(radius, radius, BAND_H, 128, 1, true);
  for (const side of [THREE.FrontSide, THREE.BackSide]) {
    const pick = new THREE.Mesh(pickGeo, new THREE.MeshBasicMaterial({ side }));
    pick.visible = false;
    spinner.add(pick);
    bandMeshes.push(pick);
  }
}

// The orange dot in the centre: a flat disc, always square to the camera,
// on screen exactly twice as big as the circle in the header logo.
const dot = new THREE.Mesh(
  new THREE.CircleGeometry(1, 64),
  new THREE.MeshBasicMaterial({ color: ORANGE, toneMapped: false }),
);
scene.add(dot);
const dotHit = document.getElementById('dot-hit');

// diameter of the logo's circle (●) as rendered in the header, in CSS px
const DOT_SCALE = 2;
const DOT_DROP = 0.04; // how far below the orbit's centre the dot sits (share of viewport height)
// Every few seconds the dot beats twice, like a heart, as a quiet hint that
// it can be clicked: a short swell, a smaller second one, then rest.
let dotBase = 1; // the dot's scale at rest
const BEAT_EVERY = 5.5; // seconds
const BEAT_LEN = 0.26; // one swell
const BEAT_SIZE = 0.11; // how much it grows
function heartbeat() {
  if (reducedMotion.matches) return 1;
  const t = (simTime + BEAT_EVERY - 2) % BEAT_EVERY; // the first beat comes 2 s in
  const swell = (start, amp) => {
    const x = (t - start) / BEAT_LEN;
    return x > 0 && x < 1 ? amp * Math.sin(Math.PI * x) ** 2 : 0;
  };
  return 1 + BEAT_SIZE * (swell(0, 1) + swell(BEAT_LEN + 0.06, 0.6));
}
function bulletDiameter() {
  return document.querySelector('.mail .bullet').getBoundingClientRect().width;
}

const backdrop = createBackdrop(renderer);
scene.add(backdrop.mesh);

/* ------------------------------------------------------------------ */
/* Layout                                                              */
/* ------------------------------------------------------------------ */

function layout() {
  const w = stage.clientWidth;
  const h = stage.clientHeight;
  renderer.setSize(w, h, false);
  const aspect = w / h;
  camera.aspect = aspect;

  // Distance chosen so the near arc fills the screen and bleeds slightly
  // off the edges; portrait screens pull back a little less than the
  // width alone would require, to keep the type dramatic.
  const base = radius * DIST;
  const portrait = Math.pow(Math.max(1, 1.5 / aspect), num('pexp', 0.4));
  // narrow screens: roll the orbit further so it runs along the diagonal
  const narrow = THREE.MathUtils.clamp((1.3 - aspect) / 0.85, 0, 1);
  baseRoll = ROLL_Z + narrow * num('proll', -0.4);
  const dist = base * portrait;

  camera.position.set(0, 0, dist);
  camera.lookAt(0, 0, 0);
  // shift the optical centre down on wide screens so the open centre
  // sits where the reference has it
  camera.setViewOffset(w, h, -w * 0.035 * (1 - narrow), h * SHIFT, w, h);
  camera.updateProjectionMatrix();

  // dot: same on-screen size as the header bullet, at any viewport
  const pxPerUnit = h / (2 * dist * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2));
  const dotPx = bulletDiameter() * DOT_SCALE;
  dotBase = dotPx / 2 / pxPerUnit;
  dot.scale.setScalar(dotBase * heartbeat());
  dot.position.set(0, (-DOT_DROP * h) / pxPerUnit, 0);
  dotHit.style.setProperty('--size', `${Math.max(48, dotPx + 12)}px`);
  camera.updateMatrixWorld();
  const c = toScreen(dot.position);
  dotHit.style.left = `${c.x}px`;
  dotHit.style.top = `${c.y}px`;

  bandMaterial.uniforms.uDepth.value.set(dist - radius, dist + radius);
  backdrop.resize(w, h);
  // the far arc is smaller on screen when the camera pulls back
  bandMaterial.uniforms.uBlur.value = BLUR / portrait;
}

/* ------------------------------------------------------------------ */
/* Motion: one travel value with momentum. Every manual movement hands  */
/* its speed on, and the speed then melts into the slow drift.          */
/* ------------------------------------------------------------------ */

let travel = 0; // position of the text along the orbit (radians)
let speed = 0; // radians per second; starts at rest, so the drift eases in
let driftDir = 1; // the drift follows the last manual direction
let grab = null; // the point of the band held by the pointer
let releaseSpeed = 0; // speed handed on at the last release (for the checks)
let rafId = 0;
let lastTime = 0;
let frames = 0;
let simTime = 0; // seconds of motion simulated so far
let frameDt = 1 / 60; // smoothed frame duration

// Orientation of the orbit: drag offset (pointer) + sensor offset (phone).
let baseRoll = ROLL_Z;
const drag = { tilt: 0, roll: 0 };
const sensor = { tilt: 0, roll: 0 };
const orient = { tilt: 0, roll: 0 }; // eased, displayed offsets

const cruise = () => (reducedMotion.matches || document.hidden ? 0 : driftDir * AUTO_SPEED);

function orientTarget() {
  const tilt = THREE.MathUtils.clamp(TILT_X + drag.tilt + sensor.tilt, ...TILT_RANGE) - TILT_X;
  return { tilt, roll: drag.roll + sensor.roll };
}

function apply() {
  orbit.rotation.x = TILT_X + orient.tilt;
  orbit.rotation.z = baseRoll + orient.roll;
  spinner.rotation.y = PHASE + travel;
  backdrop.follow(orient, travel);
  dot.scale.setScalar(dotBase * heartbeat());
  renderer.render(scene, camera);
  frames++;
}

function ease(from, to, k) {
  return reducedMotion.matches || Math.abs(to - from) < 1e-4 ? to : from + (to - from) * k;
}

function step(now) {
  rafId = 0;
  if (poster.isOpen || pages.covering) {
    lastTime = 0; // paused under the poster or a page; resume without a jump
    return;
  }
  const dt = lastTime ? Math.min((now - lastTime) / 1000, 0.1) : 0;
  lastTime = now;
  simTime += dt;
  if (dt) frameDt += (dt - frameDt) * 0.1;

  if (switching) {
    // the new phrase spreads from the far arc to the front
    switching.t = Math.min(1, switching.t + dt / TEXT_SWITCH);
    const k = switching.t;
    bandMaterial.uniforms.uMix.value = k * k * (3 - 2 * k);
    if (k >= 1) finishSwitch();
  }

  if (burst) {
    burst.t += dt;
    bandMaterial.uniforms.uBurstT.value = burst.t;
    // while the letters come home, the band turns back to where it stood
    // after loading, and the drift starts again from rest
    const k = THREE.MathUtils.clamp((burst.t - BURST.backAt) / (BURST.stagger + BURST.back), 0, 1);
    if (k > 0) {
      if (burst.from === null) {
        burst.from = travel;
        burst.to = Math.round(travel / (Math.PI * 2)) * Math.PI * 2;
        drag.tilt = drag.roll = 0;
      }
      travel = burst.from + (burst.to - burst.from) * k * k * (3 - 2 * k);
      speed = 0;
    }
    if (burst.t >= BURST_END) endBurst();
  } else if (!grab) {
    // speed relaxes towards the drift: continuous, never a stop-and-start.
    // Faster (or opposite) motion brakes quickly; from rest it eases in.
    const c = cruise();
    const braking = Math.abs(speed) > Math.abs(c) || speed * c < 0;
    speed += (c - speed) * (1 - Math.exp(-dt / (braking ? BRAKE : SETTLE)));
    if (Math.abs(speed - cruise()) < 1e-5) speed = cruise();
    travel += speed * dt;
  }
  const o = orientTarget();
  orient.tilt = ease(orient.tilt, o.tilt, 0.2);
  orient.roll = ease(orient.roll, o.roll, 0.2);
  apply();

  const moving = speed !== 0 || cruise() !== 0 || !!switching || !!burst;
  const settled = orient.tilt === o.tilt && orient.roll === o.roll;
  if (moving || !settled) rafId = requestAnimationFrame(step);
  else lastTime = 0;
}

/* Changing the phrase on the band: I’M NOT A DESIGNER ↔ HAPPY NEW YEAR */

let festive = false; // the phrase the band shows, or is changing to
let switching = null; // { t: 0..1 } while the change spreads round
let pendingPhrase = null; // a toggle that came in mid-change

function switchPhrase(toFestive) {
  if (switching) {
    pendingPhrase = toFestive;
    return;
  }
  if (toFestive === festive) return;
  festive = toFestive;
  const u = bandMaterial.uniforms;
  const [from, to] = festive ? [phrases.main, phrases.festive] : [phrases.festive, phrases.main];
  u.uFrom.value = from.tex;
  u.uTo.value = to.tex;
  u.uRepeat.value.set(from.repeats, to.repeats);
  u.uAspect.value.set(from.aspect, to.aspect);
  u.uMix.value = 0;
  stage.setAttribute('aria-label', festive ? FESTIVE_PHRASE : SENTENCE);
  switching = { t: reducedMotion.matches ? 1 : 0 };
  requestStep();
}

function finishSwitch() {
  const u = bandMaterial.uniforms;
  u.uFrom.value = u.uTo.value;
  u.uRepeat.value.x = u.uRepeat.value.y;
  u.uAspect.value.x = u.uAspect.value.y;
  u.uMix.value = 0;
  switching = null;
  if (pendingPhrase !== null) {
    const next = pendingPhrase;
    pendingPhrase = null;
    switchPhrase(next);
  }
}

let burst = null; // { t, from, to } while the letters are flying
let bursts = 0; // how many there were (for the checks)

function startBurst() {
  if (burst || reducedMotion.matches || poster.isOpen || pages.isOpen || !bandMaterial) return;
  grab = null;
  const geo = buildShards(festive ? phrases.festive : phrases.main);
  for (const m of bandParts) m.geometry = geo;
  burst = { t: 0, from: null, to: 0 };
  bandMaterial.uniforms.uBurstT.value = 0;
  bursts++;
  requestStep();
}

function endBurst() {
  const geo = bandParts[0].geometry;
  for (const m of bandParts) m.geometry = bandGeo;
  geo.dispose();
  travel = 0;
  speed = 0;
  burst = null;
  bandMaterial.uniforms.uBurstT.value = -1;
}

function requestStep() {
  if (!rafId) rafId = requestAnimationFrame(step);
}

function followDirection(delta) {
  if (delta) driftDir = Math.sign(delta);
}

const MAX_SPEED = 2.5;
const clampSpeed = (v) => THREE.MathUtils.clamp(v, -MAX_SPEED, MAX_SPEED);

// Wheel and keys: a push. The extra speed adds up to the same distance as
// before (delta), but arrives as momentum that glides into the drift.
function nudge(delta) {
  if (poster.isOpen || burst) return;
  followDirection(delta);
  if (reducedMotion.matches) travel += delta;
  else speed = clampSpeed(speed + delta / BRAKE);
  requestStep();
}

function turn(dTilt, dRoll) {
  if (poster.isOpen || burst) return;
  // keep the drag offset inside the allowed range so it never "winds up"
  const t = THREE.MathUtils.clamp(TILT_X + drag.tilt + dTilt, ...TILT_RANGE);
  drag.tilt = t - TILT_X;
  drag.roll += dRoll;
  requestStep();
}

function setSensor(tilt, roll) {
  sensor.tilt = tilt;
  sensor.roll = roll;
  requestStep();
}

/* Direct manipulation of the band: the grabbed letter follows the pointer, */
/* and lets go with the speed it was moved at.                              */

const raycaster = new THREE.Raycaster();
const ndc = new THREE.Vector2();

function pickBand(x, y) {
  const r = canvas.getBoundingClientRect();
  ndc.set(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1);
  raycaster.setFromCamera(ndc, camera);
  return raycaster.intersectObjects(bandMeshes, false)[0] || null;
}

function toScreen(v) {
  const r = canvas.getBoundingClientRect();
  const p = v.clone().project(camera);
  return new THREE.Vector2(r.left + ((p.x + 1) / 2) * r.width, r.top + ((1 - p.y) / 2) * r.height);
}

function grabBand(x, y) {
  if (burst) return false;
  const hit = pickBand(x, y);
  if (!hit) return false;
  grab = { local: spinner.worldToLocal(hit.point.clone()), x, y, t: performance.now(), v: 0 };
  speed = 0; // caught: the band stops under the pointer
  requestStep();
  return true;
}

const rotY = new THREE.Matrix4();
function dragBand(x, y) {
  if (!grab) return;
  // screen motion of the held point per radian of travel along the orbit
  const at = (angle) =>
    toScreen(grab.local.clone().applyMatrix4(rotY.makeRotationY(angle)).applyMatrix4(orbit.matrixWorld));
  const a = spinner.rotation.y;
  const eps = 1e-3;
  const v = at(a + eps).sub(at(a)).divideScalar(eps);
  // where the band turns edge-on the held point barely moves: cap the gain
  const len2 = Math.max(v.lengthSq(), 250 * 250);
  const delta = ((x - grab.x) * v.x + (y - grab.y) * v.y) / len2;
  travel += delta;
  if (Math.abs(delta) > 1e-4) followDirection(delta);

  // smoothed hand speed, handed on at release
  const now = performance.now();
  const dt = Math.max((now - grab.t) / 1000, 1 / 240);
  grab.v += (delta / dt - grab.v) * Math.min(1, dt / 0.06);
  grab.t = now;
  grab.x = x;
  grab.y = y;
  requestStep();
}

function releaseBand() {
  if (!grab) return;
  // held still before letting go → no throw, the drift simply eases in
  const idle = (performance.now() - grab.t) / 1000;
  // (on a slow device a few frames between events is not "holding still")
  speed = reducedMotion.matches ? 0 : clampSpeed(idle > Math.max(0.2, frameDt * 3) ? 0 : grab.v);
  releaseSpeed = speed;
  grab = null;
  requestStep();
}

// Click on the centre dot: a freshly generated poster takes over the page.
const poster = createPoster({
  onOpen: () => {},
  onClose: () => {
    requestStep();
    dotHit.focus({ preventScroll: true });
  },
});
dotHit.addEventListener('click', () => poster.open());

// photo, graphic, life: the orange dot grows over the whole page
const pages = createPages({
  dot: () => ({
    x: parseFloat(dotHit.style.left) || innerWidth / 2,
    y: parseFloat(dotHit.style.top) || innerHeight / 2,
    r: (bulletDiameter() * DOT_SCALE) / 2,
  }),
  reducedMotion,
  onClose: requestStep,
});

// The logo is the mail link. Normally the mail client takes over and the
// page loses focus. Where the host blocks mailto: (some embedded viewers)
// nothing happens, so the address is copied instead and a short note says so.
const mailLink = document.querySelector('.mail');
let toastTimer = 0;
function showToast(message) {
  let el = document.querySelector('.toast');
  if (!el) {
    el = document.createElement('div');
    el.className = 'toast';
    el.setAttribute('role', 'status');
    document.body.append(el);
  }
  el.textContent = message;
  el.classList.add('is-on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('is-on'), 2600);
}
mailLink.addEventListener('click', () => {
  const address = mailLink.getAttribute('href').replace(/^mailto:/, '');
  let handedOver = false;
  const off = () => {
    handedOver = true;
  };
  window.addEventListener('blur', off, { once: true });
  document.addEventListener('visibilitychange', off, { once: true });
  setTimeout(() => {
    window.removeEventListener('blur', off);
    document.removeEventListener('visibilitychange', off);
    if (handedOver || document.hidden) return;
    const copied = navigator.clipboard ? navigator.clipboard.writeText(address) : Promise.reject();
    copied.then(
      () => showToast(`${address} kopiert`),
      () => showToast(address),
    );
  }, 900);
});

// The asterisk in the corner: snow of asterisks and a new-year greeting.
const festiveButton = document.getElementById('festive');
festiveButton.querySelector('path').setAttribute('d', asteriskSvgPath(1, 0.21));
// on a page the flakes take colours that stand out from it
const SNOW_ON = {
  photo: { main: COLORS.black, accent: COLORS.cream },
  life: { main: COLORS.black, accent: COLORS.orange },
};
const snow = createSnow({
  colors: COLORS,
  reducedMotion,
  palette: () => SNOW_ON[pages.current] || { main: COLORS.cream, accent: COLORS.orange },
});
festiveButton.addEventListener('click', () => {
  const on = festiveButton.getAttribute('aria-pressed') !== 'true';
  festiveButton.setAttribute('aria-pressed', String(on));
  if (on) snow.start();
  else snow.stop();
  switchPhrase(on);
});

document.addEventListener('visibilitychange', requestStep);
reducedMotion.addEventListener('change', requestStep);

async function init() {
  await Promise.all([
    document.fonts.load('400 100px Anton', PHRASE),
    document.fonts.load('900 40px Anybody', 'sebastianknœbber'),
    document.fonts.load('italic 500 40px "Playfair Display"', 'photographiclife NOT A DESIGNER'),
    document.fonts.load('700 40px Inter', 'photographiclife I’M NOT A DESIGNER'),
  ]).catch(() => {});

  buildBand();
  layout();
  apply();
  requestStep(); // starts the slow drift (unless reduced motion is set)

  createInput(stage, { nudge, turn, grabBand, dragBand, releaseBand, overBand: (x, y) => !!pickBand(x, y) }, reducedMotion);
  createTiltSensor(stage, setSensor, startBurst);
  createScribbleSensor(startBurst);
  route();
  window.addEventListener('hashchange', route);
  // the open item, clicked again, closes its page
  for (const a of document.querySelectorAll('.site-nav a')) {
    a.addEventListener('click', (e) => {
      if (a.hash !== location.hash) return;
      e.preventDefault();
      history.pushState(null, '', location.pathname + location.search);
      route();
    });
  }
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && pages.isOpen && !poster.isOpen) {
      history.pushState(null, '', location.pathname + location.search);
      route();
    }
  });

  const ro = new ResizeObserver(() => {
    layout();
    apply();
  });
  ro.observe(stage);

  // development only: ?poster=<seed> opens that poster straight away
  if (tune.has('poster')) poster.open(parseInt(tune.get('poster'), 10) >>> 0);

  document.documentElement.dataset.ready = 'true';
}

function route() {
  const name = location.hash.slice(1);
  if (pages.has(name)) {
    poster.close();
    pages.open(name);
  } else pages.close();
  markCurrentNav();
}

// The open page's navigation item keeps its italic state.
function markCurrentNav() {
  for (const a of document.querySelectorAll('.site-nav a')) {
    if (a.hash && a.hash === location.hash) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  }
}

// Small read-only hook used by the automated checks in tests/.
window.__momentMal = {
  get frames() {
    return frames;
  },
  get progress() {
    return travel;
  },
  get releaseSpeed() {
    return releaseSpeed;
  },
  get simTime() {
    return simTime;
  },
  get speed() {
    return speed;
  },
  get dotPulse() {
    return heartbeat();
  },
  get dotRadiusPx() {
    // the dot sits at the origin and is never rotated
    return toScreen(dot.position).distanceTo(toScreen(dot.position.clone().setX(dotBase)));
  },
  get dotDropPx() {
    return toScreen(dot.position).y - toScreen(new THREE.Vector3()).y;
  },
  get festive() {
    return {
      phrase: festive ? FESTIVE_PHRASE : PHRASE,
      switching: !!switching,
      mix: bandMaterial.uniforms.uMix.value,
      flakes: snow.count,
      snowing: snow.falling,
      fonts: snow.fonts,
      repeats: phrases.festive.repeats,
    };
  },
  get bulletDiameterPx() {
    return bulletDiameter();
  },
  get page() {
    return { open: pages.isOpen, covering: pages.covering, current: pages.current };
  },
  get poster() {
    return { open: poster.isOpen, seed: poster.seed, info: poster.info };
  },
  get burst() {
    return { active: !!burst, t: burst ? burst.t : 0, count: bursts };
  },
  get driftDirection() {
    return driftDir;
  },
  get grabbing() {
    return !!grab;
  },
  overBand: (x, y) => !!pickBand(x, y),
  // screen position of the band point nearest to the viewer
  nearBandPoint() {
    let best = null;
    for (let i = 0; i < 72; i++) {
      const t = (i / 72) * Math.PI * 2;
      const p = new THREE.Vector3(Math.sin(t) * radius, 0, Math.cos(t) * radius).applyMatrix4(orbit.matrixWorld);
      if (!best || p.z > best.z) best = p;
    }
    const s = toScreen(best);
    return { x: s.x, y: s.y };
  },
  get orientation() {
    return { tilt: orbit.rotation.x, roll: orbit.rotation.z };
  },
};

init();
