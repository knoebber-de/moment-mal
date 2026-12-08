// Automated smoke test: starts Vite, opens the page in headless Chromium on
// desktop and mobile, checks behaviour and writes screenshots to tests/shots/.
import { createServer } from 'vite';
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const shots = fileURLToPath(new URL('./shots/', import.meta.url));
mkdirSync(shots, { recursive: true });

const server = await createServer({ root, server: { port: 5199, host: '127.0.0.1' }, logLevel: 'error' });
await server.listen();
const url = 'http://127.0.0.1:5199/';

const executablePath = process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium';
const browser = await chromium.launch({
  executablePath,
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});

let failures = 0;
const check = (ok, label) => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}`);
  if (!ok) failures++;
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// Wait for `seconds` of simulated motion: the software renderer used here
// can be far slower than real time, so wall-clock waits would undercount.
async function waitSim(page, seconds, timeout = 90000) {
  const start = await page.evaluate(() => window.__momentMal.simTime);
  const t0 = Date.now();
  while (Date.now() - t0 < timeout) {
    if ((await page.evaluate(() => window.__momentMal.simTime)) - start >= seconds) return;
    await sleep(200);
  }
}
async function run(name, contextOpts, isMobile) {
  console.log(`\n— ${name} —`);
  const ctx = await browser.newContext(contextOpts);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  const foreign = new Set();
  page.on('request', (r) => {
    const u = new URL(r.url());
    // only real web requests count (not mailto:, data: or blob:)
    if (['http:', 'https:'].includes(u.protocol) && !['127.0.0.1', 'localhost'].includes(u.hostname)) foreign.add(u.hostname);
  });

  await page.goto(url);
  await page.waitForSelector('html[data-ready="true"]', { timeout: 30000 });
  await page.screenshot({ path: `${shots}${name}-0-start.png` });

  const s = await page.evaluate(() => {
    const c = document.getElementById('scene').getBoundingClientRect();
    const de = document.documentElement;
    return {
      canvas: [c.width, c.height],
      viewport: [innerWidth, innerHeight],
      overflowX: de.scrollWidth > de.clientWidth,
      overflowY: de.scrollHeight > de.clientHeight,
      text: document.body.innerText.replace(/\s+/g, ' ').trim(),
      nav: document.querySelector('.site-nav').getBoundingClientRect().toJSON(),
      mail: document.querySelector('.mail').getAttribute('href'),
    };
  });
  check(errors.length === 0, `no console/page errors ${errors.join(' | ')}`);
  check(s.canvas[0] === s.viewport[0] && s.canvas[1] === s.viewport[1], `canvas fills viewport ${s.canvas}`);
  check(!s.overflowX && !s.overflowY, 'no scrollable overflow');
  check(s.text === 'sebastian●knœbber photo graphic life §', `only header + nav text: "${s.text}"`);
  check(s.mail === 'mailto:sebastian@knoebber.de', `mail link ${s.mail}`);
  const legal = await page.evaluate(async () => {
    const a = document.querySelector('.legal');
    const html = await (await fetch(a.href)).text();
    const ds = await (await fetch(new URL('datenschutz.html', location.href))).text();
    return {
      label: a.getAttribute('aria-label'),
      title: /<title>([^<]*)/.exec(html)?.[1] ?? '',
      both: html.includes('id="impressum"') && html.includes('id="datenschutz"'),
      redirect: ds.includes('impressum.html#datenschutz'),
    };
  });
  check(legal.label === 'Impressum & Datenschutz' && legal.title.startsWith('Impressum &amp; Datenschutz') && legal.both && legal.redirect,
    `§ leads to one page with Impressum and Datenschutz (${JSON.stringify(legal)})`);
  await page.click('.mail', { noWaitAfter: true });
  let toast = '';
  for (let i = 0; i < 30 && !toast; i++) {
    await sleep(200);
    toast = await page.evaluate(() => document.querySelector('.toast')?.textContent ?? '');
  }
  check(toast.includes('sebastian@knoebber.de'), `logo click: mail client or copied-address note ("${toast}")`);
  if (isMobile) check(s.nav.bottom > s.viewport[1] * 0.85 && s.nav.right > s.viewport[0] - 90, 'nav bottom right');
  else check(s.nav.top < 100 && s.nav.right > s.viewport[0] - 100, 'nav top right');

  const mm = (fn, arg) => page.evaluate(fn, arg);
  const progress = () => mm(() => window.__momentMal.progress);
  const reduced = !!contextOpts.reducedMotion;

  // Automatic drift: eases in, then keeps going slowly. Off for reduced motion.
  const a0 = await progress();
  const s0 = await mm(() => window.__momentMal.speed);
  if (reduced) await sleep(5500);
  else await waitSim(page, 5);
  const a3 = await progress();
  const s3 = await mm(() => window.__momentMal.speed);
  if (reduced) {
    check(a3 === a0, `reduced motion → no automatic drift (${a0.toFixed(3)} → ${a3.toFixed(3)})`);
  } else {
    check(a3 > a0, `text drifts on its own (${a0.toFixed(3)} → ${a3.toFixed(3)})`);
    check(s3 > s0 && s3 > 0.05, `drift eases in (speed ${s0.toFixed(3)} → ${s3.toFixed(3)} rad/s)`);
  }
  const dotPx = await mm(() => window.__momentMal.dotRadiusPx * 2);
  const bulletPx = await mm(() => window.__momentMal.bulletDiameterPx);
  const drop = await mm(() => window.__momentMal.dotDropPx);
  const vh = await mm(() => innerHeight);
  check(Math.abs(drop - 0.04 * vh) < 1.5, `dot sits lower than the orbit's centre (${drop.toFixed(1)} px)`);
  check(Math.abs(dotPx - 2 * bulletPx) < 0.5, `centre dot twice the header circle (${dotPx.toFixed(1)} / ${bulletPx.toFixed(1)} px)`);

  // Click on the dot: a generated poster covers the page; click closes it.
  const posterSeeds = [];
  for (let i = 0; i < 2; i++) {
    await page.click('#dot-hit');
    await sleep(300);
    const ps = await mm(() => {
      const el = document.querySelector('.poster');
      const r = el.getBoundingClientRect();
      const c = el.querySelector('canvas');
      const px = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
      const seen = new Set();
      for (let k = 0; k < px.length; k += 4 * 997) seen.add(`${px[k]},${px[k + 1]},${px[k + 2]}`);
      return { open: !el.hidden, full: r.width === innerWidth && r.height === innerHeight, colours: seen.size,
        top: document.elementFromPoint(innerWidth / 2, innerHeight / 2)?.closest('.poster') === el,
        chrome: ['.mail', '.site-nav a'].every((q) => {
          const b = document.querySelector(q).getBoundingClientRect();
          return !document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2)?.closest('.poster');
        }),
        frame: window.__momentMal.poster.info.frame,
        gutter: document.querySelector('.site-header').getBoundingClientRect().left,
        seed: window.__momentMal.poster.seed, kind: window.__momentMal.poster.info.composition,
        structure: window.__momentMal.poster.info.structure, ms: window.__momentMal.poster.info.ms };
    });
    posterSeeds.push(ps.seed);
    check(ps.open && ps.full && ps.top, `dot click opens a full-viewport poster (${ps.kind})`);
    check(ps.chrome, 'header and navigation stay above the poster');
    check(['smoke', 'bands', 'none'].includes(ps.structure) && ps.ms < 4000, `poster is flat or carries the background structure (${ps.structure}, drawn in ${ps.ms} ms)`);
    check(Math.abs(ps.frame - ps.gutter / 2) <= 0.5, `frame is half the header/nav distance (${ps.frame} / ${ps.gutter})`);
    check(ps.colours >= 2, `poster is drawn (${ps.colours} colours sampled)`);
    if (i === 0) {
      await page.screenshot({ path: `${shots}${name}-3-poster.png` });
      const f0 = await mm(() => window.__momentMal.frames);
      await sleep(800);
      check((await mm(() => window.__momentMal.frames)) === f0, 'poster is static (3D paused underneath)');
    }
    await page.click('.poster');
    await sleep(300);
    check(await mm(() => document.querySelector('.poster').hidden), 'click on the poster returns to the orbit');
  }
  check(posterSeeds[0] !== posterSeeds[1], 'each opening generates a new poster');

  // Corner asterisk: snow of asterisks, the band changes to HAPPY NEW YEAH!.
  const corner = await mm(() => {
    const b = document.getElementById('festive').getBoundingClientRect();
    const nav = document.querySelector('.site-nav a');
    return {
      right: innerWidth - b.right, bottom: innerHeight - b.bottom, size: b.height,
      navSize: parseFloat(getComputedStyle(nav).fontSize),
      color: getComputedStyle(document.getElementById('festive')).color === getComputedStyle(document.querySelector('.mail .bullet')).backgroundColor,
      path: document.querySelector('#festive path').getAttribute('d').length,
    };
  });
  check(corner.right < 60 && corner.bottom < 60 && Math.abs(corner.size - corner.navSize) < 1 && corner.color && corner.path > 20,
    `asterisk sits bottom right in the navigation's size, coloured like the logo circle (${corner.size}px)`);
  await page.click('#festive');
  await sleep(600);
  const mid = await mm(() => window.__momentMal.festive);
  check(mid.phrase === 'HAPPY NEW YEAH!', 'click switches the band to HAPPY NEW YEAH!');
  if (!reduced) check(mid.switching, 'the change is under way (spreading from the far arc)');
  // wait for the fonts, the first flakes and the end of the change
  const t0 = Date.now();
  let fest = mid;
  while (Date.now() - t0 < 60000) {
    fest = await mm(() => window.__momentMal.festive);
    if (!fest.switching && fest.flakes > 0) break;
    await sleep(500);
  }
  check(fest.flakes > 0 && fest.fonts.length >= 4, `asterisks are snowing (${fest.flakes} flakes, ${fest.fonts.length} fonts)`);
  check(!fest.switching && fest.mix === 0, 'band now shows HAPPY NEW YEAH! all round');
  await sleep(reduced ? 300 : 2500);
  await page.screenshot({ path: `${shots}${name}-4-new-year.png` });
  await page.click('#festive');
  const t1 = Date.now();
  while (Date.now() - t1 < 60000) {
    fest = await mm(() => window.__momentMal.festive);
    if (!fest.switching) break;
    await sleep(500);
  }
  check(fest.phrase === 'KUNST IST NICHT DESIGN IST NICHT' && !fest.switching, 'second click brings KUNST IST NICHT DESIGN back');
  check(!(await mm(() => window.__momentMal.festive.snowing)), 'no new asterisks fall after the second click');
  await page.screenshot({ path: `${shots}${name}-1-drift.png` });

  // photo, graphic, life: the orange dot grows into a page; life shows the CV
  await page.click('.site-nav a[href="#life"]');
  let pg = null;
  const t2 = Date.now();
  while (Date.now() - t2 < 20000) {
    pg = await mm(() => window.__momentMal.page);
    if (pg.covering) break;
    await sleep(300);
  }
  check(pg.covering && pg.current === 'life', 'life: the dot grows into a full page');
  const vita = await mm(() => ({
    text: document.querySelector('[data-page="life"]').innerText,
    struck: [...document.querySelectorAll('.vita s')].map((x) => x.textContent).join(','),
    ink: getComputedStyle(document.querySelector('.mail')).color,
    navOnTop: (() => { const r = document.querySelector('.site-nav a').getBoundingClientRect(); return document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)?.closest('.site-nav') != null; })(),
  }));
  check(vita.text.includes('geboren 1986 in Bonn') && vita.text.includes('Universität Heidelberg') && vita.struck === 'Köln,München', 'life shows the CV, Köln and München struck through');
  check(vita.ink === 'rgb(0, 0, 0)' && vita.navOnTop, 'navigation stays on top, in black on the orange');
  const f0 = await mm(() => window.__momentMal.frames);
  await sleep(800);
  check((await mm(() => window.__momentMal.frames)) === f0, 'orbit paused under the page');
  await page.screenshot({ path: `${shots}${name}-5-life.png` });
  await page.click('.site-nav a[href="#photo"]');
  const t4 = Date.now();
  let grew = false;
  while (Date.now() - t4 < 20000) {
    pg = await mm(() => window.__momentMal.page);
    // the new page grows over the old one again
    if (!pg.covering) grew = true;
    if (pg.current === 'photo' && pg.covering) break;
    await sleep(100);
  }
  const wip = await mm(() => {
    const c = document.querySelector('.page-photo canvas.wip');
    const x = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    let n = 0;
    for (let i = 0; i < x.length; i += 4 * 997) if (x[i] < 60 && x[i + 1] < 60) n++;
    return { w: c.width, dark: n, lifeHidden: document.querySelector('.page-life').hidden, bg: getComputedStyle(document.querySelector('.page-photo')).backgroundColor };
  });
  check(pg.current === 'photo' && pg.covering && wip.lifeHidden, `photo: grows over life (${grew ? 'transition seen' : 'instant'})`);
  check(wip.w > 0 && wip.dark > 5 && wip.bg === 'rgb(255, 90, 20)', `photo: orange work-in-progress poster drawn (${wip.dark} dark samples)`);
  await page.screenshot({ path: `${shots}${name}-6-photo.png` });
  await page.click('.site-nav a[href="#photo"]');
  const t3 = Date.now();
  const allHidden = () => [...document.querySelectorAll('.page')].every((p) => p.hidden);
  while (Date.now() - t3 < 20000) {
    if (await mm(allHidden)) break;
    await sleep(300);
  }
  check(await mm(() => [...document.querySelectorAll('.page')].every((p) => p.hidden) && location.hash === ''), 'clicking the open item again shrinks back to the orbit');

  const cdp = isMobile ? await ctx.newCDPSession(page) : null;
  const swipe = async (from, to, steps = 12, holdMs = 0) => {
    const pts = Array.from({ length: steps + 1 }, (_, i) => ({
      x: from.x + ((to.x - from.x) * i) / steps,
      y: from.y + ((to.y - from.y) * i) / steps,
    }));
    if (cdp) {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [pts[0]] });
      for (const p of pts.slice(1)) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [p] });
      const held = holdMs ? await (async () => { const g = await mm(() => window.__momentMal.grabbing); const q0 = await progress(); await sleep(holdMs); return { g, still: (await progress()) === q0 }; })() : null;
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      return held;
    }
    await page.mouse.move(pts[0].x, pts[0].y);
    await page.mouse.down();
    for (const p of pts.slice(1)) await page.mouse.move(p.x, p.y);
    const held = holdMs ? await (async () => { const g = await mm(() => window.__momentMal.grabbing); const q0 = await progress(); await sleep(holdMs); return { g, still: (await progress()) === q0 }; })() : null;
    await page.mouse.up();
    return held;
  };

  // Grab the band directly and turn it.
  const bp = await mm(() => window.__momentMal.nearBandPoint());
  check(await mm(({ x, y }) => window.__momentMal.overBand(x, y), bp), `near arc is grabbable at ${bp.x.toFixed(0)},${bp.y.toFixed(0)}`);
  const b0 = await progress();
  const held = await swipe(bp, { x: bp.x - 160, y: bp.y }, 12, 800);
  const b1 = await progress();
  check(held.g && held.still, 'while held, the band stays under the pointer (drift paused)');
  check(Math.abs(b1 - b0) > 0.06, `dragging the band turns it (${b0.toFixed(2)} → ${b1.toFixed(2)})`);
  const back = await swipe(bp, { x: bp.x + 160, y: bp.y });
  const b2 = await progress();
  check(Math.sign(b2 - b1) === -Math.sign(b1 - b0), 'and back the other way');
  const dir = await mm(() => window.__momentMal.driftDirection);
  check(dir === Math.sign(b2 - b1), `drift follows the last manual direction (${dir})`);
  if (!reduced) {
    // drag once more the other way, then watch the drift go that way
    const d0 = await progress();
    await swipe(bp, { x: bp.x - 160, y: bp.y });
    const d1 = await progress();
    await waitSim(page, 3);
    const d2 = await progress();
    check(Math.sign(d2 - d1) === Math.sign(d1 - d0), `after release it keeps turning that way (${d1.toFixed(3)} → ${d2.toFixed(3)})`);

  }
  // A quick throw hands its speed on, which then melts into the slow drift.
  // (Mouse only: the software renderer here delivers emulated touch events
  // ~0.5 s apart, which reads as "held still"; touch uses the same code.)
  if (!reduced && !isMobile) {
    const t0 = await progress();
    // a flick: pointer events fired in one burst, independent of how slowly
    // the software renderer here draws frames
    await mm(({ x, y }) => {
      const stage = document.getElementById('stage');
      const fire = (type, px) => stage.dispatchEvent(new PointerEvent(type, {
        bubbles: true, pointerId: 7, pointerType: 'mouse', button: 0, buttons: 1, clientX: px, clientY: y }));
      fire('pointerdown', x);
      for (let i = 1; i <= 8; i++) fire('pointermove', x + i * 25);
      fire('pointerup', x + 200);
    }, bp);
    const v0 = await mm(() => window.__momentMal.releaseSpeed);
    await waitSim(page, 6);
    const v1 = await mm(() => window.__momentMal.speed);
    const t1 = await progress();
    check(Math.abs(v0) > 0.075, `release hands on the hand's speed, faster than the drift (${v0.toFixed(2)} rad/s)`);
    check(Math.sign(v1) === Math.sign(v0) && Math.abs(v1) < Math.abs(v0) && Math.abs(v1) >= 0.069,
      `…and glides down to the drift without stopping (${v1.toFixed(3)} rad/s)`);
    check(Math.sign(t1 - t0) === Math.sign(v0), 'travel continued in the thrown direction');
  }

  // Drag on the black area: only the orbit's orientation changes.
  const free = await mm(() => {
    for (let y = innerHeight - 60; y > 60; y -= 40)
      for (let x = 40; x < innerWidth - 40; x += 40)
        if (!window.__momentMal.overBand(x, y) && !document.elementFromPoint(x, y).closest('a')) return { x, y };
  });
  const o0 = await mm(() => window.__momentMal.orientation);
  const q0 = await progress();
  await swipe(free, { x: free.x + 60, y: free.y - 80 });
  await sleep(2500);
  const o1 = await mm(() => window.__momentMal.orientation);
  const q1 = await progress();
  check(Math.abs(o1.tilt - o0.tilt) > 0.1, `drag on black tips the orbit (tilt ${o0.tilt.toFixed(2)} → ${o1.tilt.toFixed(2)})`);
  check(o1.roll > o0.roll + 0.1, `drag to the right rolls it the (reversed) way (roll ${o0.roll.toFixed(2)} → ${o1.roll.toFixed(2)})`);
  check(Math.abs(q1 - q0) < 0.4, 'drag on black does not move the text (beyond the drift)');
  check((await mm(() => scrollY)) === 0, 'page did not scroll');
  await page.screenshot({ path: `${shots}${name}-2-turned.png` });

  // Wheel / keyboard still move the text.
  const k0 = await progress();
  for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowDown');
  await sleep(3000);
  const k1 = await progress();
  check(k1 > k0 + 0.2, `arrow keys move text (${k0.toFixed(2)} → ${k1.toFixed(2)})`);
  if (!isMobile) {
    await page.mouse.move(free.x, free.y);
    for (let i = 0; i < 8; i++) await page.mouse.wheel(0, 100);
    await sleep(3000);
    const w1 = await progress();
    check(w1 > k1 + 0.8, `wheel moves text (${k1.toFixed(2)} → ${w1.toFixed(2)})`);
  }

  if (reduced) {
    const f0 = await mm(() => window.__momentMal.frames);
    await sleep(1500);
    check((await mm(() => window.__momentMal.frames)) === f0, 'reduced motion → scene rests without input');
  }

  // Easter egg: wild scribbling (desktop) or shaking (phone) bursts the band
  // into its letters; they fly back and the band rests as after loading.
  if (!reduced) {
    await mm((phone) => {
      const wait = (ms) => { const t = performance.now(); while (performance.now() - t < ms); };
      if (phone) {
        for (let i = 0; i < 5; i++) {
          window.dispatchEvent(new DeviceMotionEvent('devicemotion', { acceleration: { x: i % 2 ? 20 : -20, y: 0, z: 0 } }));
          wait(110);
        }
      } else {
        let x = 300;
        for (let i = 0; i < 40; i++) {
          x += Math.floor(i / 3) % 2 ? -40 : 40;
          window.dispatchEvent(new PointerEvent('pointermove', { pointerType: 'mouse', clientX: x, clientY: 300 + (i % 2) * 10 }));
          wait(16);
        }
      }
    }, isMobile);
    const bs = await mm(() => window.__momentMal.burst);
    check(bs.active && bs.count === 1, `${isMobile ? 'shaking' : 'wild scribbling'} bursts the band into its letters`);
    await page.screenshot({ path: `${shots}${name}-6-burst.png` });
    const t0 = Date.now();
    while ((await mm(() => window.__momentMal.burst.active)) && Date.now() - t0 < 120000) await sleep(300);
    const after = await progress();
    check(!(await mm(() => window.__momentMal.burst.active)) && Math.abs(after) < 0.05, `…and it puts itself together where it stood after loading (${after.toFixed(3)})`);
  }

  // Easter egg: a click on the head under life makes it wink.
  if (!reduced) {
    await page.click('.site-nav a[href="#life"]');
    await sleep(1500);
    await page.click('.page-life .head canvas');
    await sleep(300);
    const winks = await mm(() => document.querySelector('.page-life .head').dataset.winks);
    check(winks === '1', `click on the head: it winks (${winks})`);
  }

  check(foreign.size === 0, `no requests to other servers ${[...foreign].join(', ')}`);
  await ctx.close();
}

await run('desktop', { viewport: { width: 1536, height: 1024 } }, false);
await run('laptop', { viewport: { width: 1280, height: 720 } }, false);
await run('mobile', { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }, true);
await run(
  'mobile-reduced',
  { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce' },
  true,
);

// Guard against Nazi symbolism in the poster generator: the pure checks,
// then a sweep over many seeds (random sheets and the work-in-progress
// pages) for compositions that must never appear on a sheet.
{
  console.log('\n— poster guard —');
  const { flagStripes, quarterSymmetric, COLORS } = await import('../src/poster.js');
  const { black, cream, orange } = COLORS;
  const cells = (...k) => new Set(k);
  check(flagStripes([black, cream, orange]) && flagStripes([cream, orange, cream, black, cream]), 'black – cream – orange strips are caught (either way up)');
  check(!flagStripes([cream, black, orange, black, cream]), 'other strip orders pass');
  check(quarterSymmetric(cells('1,0', '0,1', '1,1', '2,1', '1,2'), 7, 3), 'a plus of cells is caught');
  check(quarterSymmetric(cells('0,0', '2,0', '1,1', '0,2', '2,2'), 7, 3), 'a saltire of cells is caught');
  const hooked = cells('2,0', '2,1', '2,2', '2,3', '2,4', '0,2', '1,2', '3,2', '4,2', '3,0', '4,3', '1,4', '0,1');
  check(quarterSymmetric(hooked, 5, 5), 'a hooked cross of cells is caught');
  check(!quarterSymmetric(cells('0,1', '6,1', '3,0', '2,2'), 7, 3), 'scattered cells pass');

  const ctx = await browser.newContext({ viewport: { width: 800, height: 600 } });
  const page = await ctx.newPage();
  await page.goto(url);
  await page.waitForSelector('html[data-ready="true"]', { timeout: 30000 });
  const bad = await page.evaluate(async () => {
    const { drawPoster, WIP, COLORS: c } = await import('/src/poster.js');
    const looks = [
      { bg: c.orange, fg: c.black, accent: c.cream, ink: c.black, bullet: c.cream },
      { bg: c.black, fg: c.cream, accent: c.orange, ink: c.cream, bullet: c.orange },
    ];
    const canvas = document.createElement('canvas');
    const out = [];
    for (let s = 0; s < 600; s++) {
      const [W, H] = s % 2 ? [300, 520] : [520, 320];
      const opts = s % 3 === 0 ? { content: WIP, palette: looks[s % 2] } : {};
      const i = drawPoster(canvas, s, W, H, 1, 6, { top: 30, bottom: 20 }, opts);
      const p = i.palette;
      if (i.composition === 'ring' && (p.bg === c.orange || p.accent === c.cream || /SS/.test(i.content))) out.push(s);
    }
    return out;
  });
  check(bad.length === 0, `no roundel in flag colours or with SS over 600 seeds ${bad.join(',')}`);
  await ctx.close();
}

await browser.close();
await server.close();
console.log(failures ? `\n${failures} check(s) failed` : '\nAll checks passed');
process.exit(failures ? 1 : 0);
