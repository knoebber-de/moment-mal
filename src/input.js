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

export function createTiltSensor(stage, onChange) {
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

  const start = () => window.addEventListener('deviceorientation', onOrientation);

  const ask = window.DeviceOrientationEvent.requestPermission;
  if (typeof ask === 'function') {
    // iOS: ask on the first tap / swipe end (a user gesture is required)
    const once = () => {
      stage.removeEventListener('touchend', once);
      ask
        .call(window.DeviceOrientationEvent)
        .then((state) => state === 'granted' && start())
        .catch(() => {});
    };
    stage.addEventListener('touchend', once);
  } else {
    start();
  }
}
