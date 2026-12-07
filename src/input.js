// Pointer, wheel and keyboard input. The page itself never scrolls; every
// gesture is captured here.
//
// - Press on the type band and drag: turns the band back and forth.
// - Press anywhere else (the black) and drag: tips and rolls the orbit.
// - Wheel / trackpad and arrow keys: move the text along the orbit.
// - Shift + arrow keys: tip and roll the orbit.

const WHEEL_SPEED = 0.0016; // radians per wheel pixel
const KEY_STEP = 0.14; // radians per arrow key press
const DRAG_SPEED = { mouse: 0.004, touch: 0.006 }; // orbit radians per pixel
const KEY_TURN = 0.06; // radians per Shift + arrow key press

export function createInput(stage, { nudge, turn, grabBand, dragBand, releaseBand, overBand }, reducedMotion) {
  const scale = () => (reducedMotion.matches ? 0.5 : 1);

  window.addEventListener(
    'wheel',
    (e) => {
      if (e.ctrlKey) return; // keep pinch-zoom / browser zoom intact
      e.preventDefault();
      let d = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
      if (e.deltaMode === 1) d *= 16; // lines
      else if (e.deltaMode === 2) d *= window.innerHeight; // pages
      d = Math.max(-240, Math.min(240, d)); // tame huge mouse-wheel jumps
      nudge(d * WHEEL_SPEED * scale());
    },
    { passive: false },
  );

  // one pointer at a time: mouse, pen or a single finger
  let active = null; // { id, mode: 'band' | 'orbit', x, y, speed }
  stage.addEventListener('pointerdown', (e) => {
    if (active || (e.pointerType === 'mouse' && e.button !== 0)) return;
    const mode = grabBand(e.clientX, e.clientY) ? 'band' : 'orbit';
    const speed = e.pointerType === 'mouse' ? DRAG_SPEED.mouse : DRAG_SPEED.touch;
    active = { id: e.pointerId, mode, x: e.clientX, y: e.clientY, speed };
    try {
      stage.setPointerCapture(e.pointerId);
    } catch {
      // pointer already gone (or synthetic): dragging still works without capture
    }
    stage.classList.add('is-dragging');
  });
  stage.addEventListener('pointermove', (e) => {
    if (!active) {
      if (e.pointerType === 'mouse') stage.classList.toggle('is-over-band', overBand(e.clientX, e.clientY));
      return;
    }
    if (e.pointerId !== active.id) return;
    if (active.mode === 'band') {
      dragBand(e.clientX, e.clientY);
    } else {
      const dx = e.clientX - active.x;
      const dy = e.clientY - active.y;
      turn(dy * active.speed, dx * active.speed);
    }
    active.x = e.clientX;
    active.y = e.clientY;
  });
  const end = (e) => {
    if (!active || e.pointerId !== active.id) return;
    if (active.mode === 'band') releaseBand();
    active = null;
    stage.classList.remove('is-dragging');
  };
  stage.addEventListener('pointerup', end);
  stage.addEventListener('pointercancel', end);
  // belt and braces for mobile Safari: never let a touch scroll the page
  stage.addEventListener('touchmove', (e) => e.preventDefault(), { passive: false });

  window.addEventListener('keydown', (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.shiftKey) {
      const t = { ArrowDown: [1, 0], ArrowUp: [-1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[e.key];
      if (!t) return;
      e.preventDefault();
      turn(t[0] * KEY_TURN, t[1] * KEY_TURN);
      return;
    }
    const dir = {
      ArrowDown: 1,
      ArrowRight: 1,
      PageDown: 3,
      ArrowUp: -1,
      ArrowLeft: -1,
      PageUp: -3,
    }[e.key];
    if (!dir) return;
    e.preventDefault();
    nudge(dir * KEY_STEP * scale());
  });
}

// Phone tilt sensor. The way the phone is held when the first reading
// arrives is "neutral"; tipping it from there tips and rolls the orbit.
// iOS only hands out sensor data after a tap and a permission prompt, and
// every browser requires HTTPS for it.
const SENSOR_GAIN = 0.6; // orbit radians per radian of phone tilt
const SENSOR_LIMIT = 0.7; // max offset in radians either way
const SENSOR_DEADZONE = 0.008; // ignore jitter below ~0.5°

// Shaking the phone (easter egg): a few hard jolts within a second.
const SHAKE_JOLT = 13; // m/s², without gravity
const SHAKE_COUNT = 4;
const SHAKE_WINDOW = 1000; // ms

export function createTiltSensor(stage, onChange, onShake) {
  if (typeof window.DeviceOrientationEvent === 'undefined') return;
  if (!window.matchMedia('(pointer: coarse)').matches) return;

  let neutral = null;
  let last = { tilt: 0, roll: 0 };
  const rad = Math.PI / 180;
  const clamp = (v) => Math.max(-SENSOR_LIMIT, Math.min(SENSOR_LIMIT, v));

  const onOrientation = (e) => {
    if (e.beta === null || e.gamma === null) return;
    // map device axes onto screen axes for the current screen rotation
    const angle = (screen.orientation && screen.orientation.angle) || window.orientation || 0;
    let fb = e.beta; // front/back as the user sees the screen
    let lr = e.gamma; // left/right
    if (angle === 90) [fb, lr] = [-e.gamma, e.beta];
    else if (angle === -90 || angle === 270) [fb, lr] = [e.gamma, -e.beta];
    else if (angle === 180) [fb, lr] = [-e.beta, -e.gamma];

    if (!neutral) neutral = { fb, lr };
    // low-pass filter against sensor noise
    const tilt = clamp((fb - neutral.fb) * rad * SENSOR_GAIN);
    const roll = clamp((lr - neutral.lr) * rad * SENSOR_GAIN);
    const next = { tilt: last.tilt + (tilt - last.tilt) * 0.35, roll: last.roll + (roll - last.roll) * 0.35 };
    if (Math.abs(next.tilt - last.tilt) < SENSOR_DEADZONE && Math.abs(next.roll - last.roll) < SENSOR_DEADZONE) return;
    last = next;
    onChange(last.tilt, last.roll);
  };

  let gravity = null;
  let jolts = [];
  const onMotion = (e) => {
    let a = e.acceleration;
    let x;
    let y;
    let z;
    if (a && a.x !== null) [x, y, z] = [a.x, a.y, a.z];
    else {
      // no separate reading without gravity: take it out with a low-pass filter
      a = e.accelerationIncludingGravity;
      if (!a || a.x === null) return;
      gravity = gravity ? gravity.map((g, i) => g + ([a.x, a.y, a.z][i] - g) * 0.1) : [a.x, a.y, a.z];
      [x, y, z] = [a.x - gravity[0], a.y - gravity[1], a.z - gravity[2]];
    }
    if (Math.hypot(x, y, z) < SHAKE_JOLT) return;
    const now = performance.now();
    if (jolts.length && now - jolts[jolts.length - 1] < 90) return; // one jolt, several readings
    jolts = jolts.filter((t) => now - t < SHAKE_WINDOW);
    jolts.push(now);
    if (jolts.length >= SHAKE_COUNT) {
      jolts = [];
      onShake();
    }
  };

  const start = () => window.addEventListener('deviceorientation', onOrientation);
  const startMotion = () => onShake && window.addEventListener('devicemotion', onMotion);

  const ask = window.DeviceOrientationEvent.requestPermission;
  const askMotion = window.DeviceMotionEvent && window.DeviceMotionEvent.requestPermission;
  if (typeof ask === 'function') {
    // iOS: ask on the first tap / swipe end (a user gesture is required).
    // Tilt and motion share one prompt ("Motion & Orientation").
    const once = () => {
      stage.removeEventListener('touchend', once);
      ask
        .call(window.DeviceOrientationEvent)
        .then((state) => state === 'granted' && start())
        .catch(() => {});
      if (typeof askMotion === 'function')
        askMotion
          .call(window.DeviceMotionEvent)
          .then((state) => state === 'granted' && startMotion())
          .catch(() => {});
      else startMotion();
    };
    stage.addEventListener('touchend', once);
  } else {
    start();
    startMotion();
  }
}

// Wild mouse scribbling (easter egg): the cursor dashes back and forth,
// reversing its direction again and again within a short time. A reversal
// counts once the cursor has run at least a short way in one direction and
// then heads back; small, quick wiggles count as much as big sweeps.
const SCRIBBLE_LEG = 30; // px the cursor must run before a reversal counts
const SCRIBBLE_TURNS = 5; // reversals needed …
const SCRIBBLE_WINDOW = 1500; // … within this many ms
const SCRIBBLE_PATH = 600; // px the cursor must cover in that time

export function createScribbleSensor(onScribble) {
  let leg = { x: 0, y: 0 }; // way run since the last reversal
  let last = null;
  let turns = [];
  let path = []; // [time, px] of recent moves
  window.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse' || e.buttons) return;
    const now = performance.now();
    const p = { x: e.clientX, y: e.clientY };
    if (!last || now - last.t > 200) {
      // a pause ends any scribble
      last = { ...p, t: now };
      leg = { x: 0, y: 0 };
      turns = [];
      path = [];
      return;
    }
    const dx = p.x - last.x;
    const dy = p.y - last.y;
    last = { ...p, t: now };
    const step = Math.hypot(dx, dy);
    if (step < 1) return;
    path = path.filter(([t]) => now - t < SCRIBBLE_WINDOW);
    path.push([now, step]);
    const run = Math.hypot(leg.x, leg.y);
    const back = run > 0 && (dx * leg.x + dy * leg.y) / (step * run) < -0.5;
    if (back && run >= SCRIBBLE_LEG) {
      turns = turns.filter((t) => now - t < SCRIBBLE_WINDOW);
      turns.push(now);
      leg = { x: dx, y: dy };
      const covered = path.reduce((sum, [, d]) => sum + d, 0);
      if (turns.length >= SCRIBBLE_TURNS && covered >= SCRIBBLE_PATH) {
        turns = [];
        path = [];
        onScribble();
      }
    } else if (back) {
      leg = { x: dx, y: dy }; // jitter, not yet a stroke: start afresh
    } else {
      leg.x += dx;
      leg.y += dy;
    }
  });
}
