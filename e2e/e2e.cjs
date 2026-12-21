// PROOF end-to-end checks in installed Chrome. Usage: node e2e.cjs [baseUrl]. Env: CHROME_PATH, CHROME_ARGS (separated by |)
const fs = require('fs');
const os = require('os');
const path = require('path');
const puppeteer = require('puppeteer-core');

const BASE = process.argv[2] || 'http://localhost:4320';
const ORIGIN = new URL(BASE).origin;
const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok: !!ok });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`);
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Installed Chrome per platform; override with CHROME_PATH. */
function defaultChrome() {
  if (process.platform === 'win32') return 'C:/Program Files/Google/Chrome/Application/chrome.exe';
  if (process.platform === 'darwin') return '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
  return '/usr/bin/google-chrome';
}

(async () => {
  const browser = await puppeteer.launch({
    executablePath: process.env.CHROME_PATH || defaultChrome(),
    headless: true,
    args: process.env.CHROME_ARGS ? process.env.CHROME_ARGS.split('|') : [],
  });
  const context = await browser.createBrowserContext();
  const page = await context.newPage();
  const errors = [];
  const foreign = [];
  page.on('console', (m) => m.type() === 'error' && !/status of 404/.test(m.text()) && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('request', (r) => {
    const url = r.url();
    if (!url.startsWith(ORIGIN) && !/^(data|blob):/.test(url)) foreign.push(url);
  });
  const go = async (p = '/create') => {
    const res = await page.goto(BASE + p, { waitUntil: 'networkidle0' });
    await sleep(300);
    return res;
  };
  const text = (sel) => page.$eval(sel, (e) => e.textContent.replace(/\s+/g, ' ').trim());
  const setInput = async (sel, value) => {
    await page.$eval(sel, (e) => (e.value = ''));
    await page.type(sel, value);
    await sleep(150);
  };
  const canvasInk = () =>
    page.$eval('app-artwork-canvas canvas', (c) => {
      const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
      let ink = 0, h = 0;
      for (let i = 3; i < d.length; i += 40) if (d[i] > 0) { ink++; h = (h * 31 + d[i - 3] + i) | 0; }
      return { ink, h };
    });
  const pace = () => text('[role="status"][aria-live="polite"] span:last-child');

  await page.setViewport({ width: 390, height: 844 });

  // 1. Load, document, art
  const res = await go();
  check('editor 200', res.status() === 200);
  check('title', (await page.title()).includes('proof.'), await page.title());
  check('one h1 (wordmark with alt)', await page.$$eval('h1', (h) => h.length === 1 && !!h[0].querySelector('img[alt]')));
  check('lang attribute', (await page.$eval('html', (h) => h.lang)) === 'en');
  const ink0 = await canvasInk();
  check('artwork drawn on canvas', ink0.ink > 50, `ink ${ink0.ink}`);
  check('artwork description for screen readers', (await text('#artwork-description')).startsWith('Artwork:'));

  // 2. Inputs and validation
  check('default pace 5:30 /km', (await pace()) === '5:30 /km', await pace());
  await setInput('input[inputmode="decimal"]', '21.1');
  await setInput('input[inputmode="numeric"]', '1:45:30');
  check('pace recalculates (21.1 km in 1:45:30 → 5:00)', (await pace()) === '5:00 /km', await pace());
  const ink1 = await canvasInk();
  check('artwork redraws on edit', ink1.h !== ink0.h);
  await setInput('input[inputmode="numeric"]', '99:99:99x');
  await page.$eval('input[inputmode="numeric"]', (e) => e.blur());
  await sleep(200);
  check('invalid time shows an error', (await page.$('#time-error')) !== null);
  check('invalid field has aria-invalid', (await page.$eval('input[inputmode="numeric"]', (e) => e.getAttribute('aria-invalid'))) === 'true');
  check('export disabled while invalid', await page.$eval('app-export-bar > button', (b) => b.disabled));
  await setInput('input[inputmode="numeric"]', '55:00');
  await setInput('input[inputmode="decimal"]', '10');
  check('error clears when fixed', (await page.$('#time-error')) === null);

  // 3. More stats
  const more = 'button[aria-controls="more-stats-panel"]';
  await page.click(more);
  await sleep(200);
  check('more stats opens', (await page.$eval(more, (b) => b.getAttribute('aria-expanded'))) === 'true' && !(await page.$eval('#more-stats-panel', (e) => e.hidden)));
  await page.select('#more-stats-panel select', '7');
  await sleep(200);
  const custom = await page.$('#more-stats-panel input[maxlength]');
  check('custom day field appears', !!custom);
  if (custom) {
    await custom.type('Race day');
    await sleep(200);
    check('custom day reaches the artwork', (await text('#artwork-description')).toUpperCase().includes('RACE DAY'));
  }
  await page.click(more);

  // 4. Template picker
  const templateButton = 'app-editor-controls button[aria-haspopup="dialog"]';
  await page.click(templateButton);
  await sleep(400);
  check('template picker opens as modal', await page.$eval('app-template-picker dialog', (d) => d.open));
  const tplCount = await page.$$eval('app-template-picker [data-template]', (b) => b.length);
  check('9 templates', tplCount === 9, `${tplCount}`);
  check('current template marked', (await page.$$('app-template-picker [aria-current="true"]')).length === 1);
  const target = await page.$$eval('app-template-picker [data-template]', (b) => b.find((x) => !x.getAttribute('aria-current')).dataset.template);
  const before = (await canvasInk()).h;
  await page.click(`app-template-picker [data-template="${target}"]`);
  await sleep(400);
  check('choosing closes the picker', !(await page.$eval('app-template-picker dialog', (d) => d.open)));
  check('focus returns to the trigger', await page.$eval(templateButton, (b) => b === document.activeElement));
  check('artwork changes template', (await canvasInk()).h !== before);
  await page.click(templateButton);
  await sleep(300);
  await page.keyboard.press('Escape');
  await sleep(300);
  check('Escape closes the picker', !(await page.$eval('app-template-picker dialog', (d) => d.open)));

  // 5. Style: presets, custom colour, opacity, switches
  const radios = await page.$$('[role="radiogroup"] [role="radio"]');
  check('5 colour choices', radios.length === 5);
  await radios[2].click();
  await sleep(200);
  check('preset selects', (await radios[2].evaluate((r) => r.getAttribute('aria-checked'))) === 'true');
  await radios[4].click();
  await sleep(300);
  check('custom colour opens the picker', (await page.$('#custom-picker-panel')) !== null);
  const hex = await page.$('input[maxlength="7"]');
  if (hex) {
    await hex.evaluate((e) => e.select());
    await hex.type('#E05A2B');
    await page.keyboard.press('Enter');
    await sleep(300);
    const red = await page.$eval('app-artwork-canvas canvas', (c) => {
      const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
      for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 0 && d[i] > d[i + 1] + 80) return true;
      return false;
    });
    check('custom HEX colours the artwork', red);
  }
  const range = '#opacity-slider';
  await page.$eval(range, (r) => { r.value = '0'; r.dispatchEvent(new Event('input', { bubbles: true })); });
  await sleep(200);
  check('opacity 0 blocks export with a note', (await page.$('#opacity-zero')) !== null && (await page.$eval('app-export-bar > button', (b) => b.disabled)));
  await page.$eval(range, (r) => { r.value = '100'; r.dispatchEvent(new Event('input', { bubbles: true })); });
  await sleep(200);
  const switches = await page.$$('[role="switch"]');
  check('metric switches present', switches.length >= 4, `${switches.length}`);
  const s0 = await switches[0].evaluate((s) => s.getAttribute('aria-checked'));
  await switches[0].click();
  await sleep(200);
  check('switch toggles', (await switches[0].evaluate((s) => s.getAttribute('aria-checked'))) !== s0);
  await switches[0].click();

  // 6. Expanded preview
  await page.click('button[aria-describedby="artwork-description"]');
  await sleep(400);
  check('expanded preview opens', await page.$eval('app-expanded-preview dialog', (d) => d.open));
  const backdrops = await page.$$('app-expanded-preview [aria-pressed]');
  check('3 backdrops', backdrops.length === 3);
  await backdrops[2].click();
  await sleep(200);
  check('backdrop switches', (await backdrops[2].evaluate((b) => b.getAttribute('aria-pressed'))) === 'true');
  await page.keyboard.press('Escape');
  await sleep(300);
  check('Escape closes the preview', !(await page.$eval('app-expanded-preview dialog', (d) => d.open)));
  check('focus returns to the artwork', await page.$eval('button[aria-describedby="artwork-description"]', (b) => b === document.activeElement));

  // 7. Export a real PNG
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'proof-e2e-'));
  const cdp = await page.createCDPSession();
  await cdp.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: dir, browserContextId: context.id });
  await page.click('app-export-bar > button');
  let file = null;
  for (let i = 0; i < 40 && !file; i++) {
    await sleep(250);
    file = fs.readdirSync(dir).find((f) => f.endsWith('.png'));
  }
  check('export downloads proof-*.png', !!file && /^proof-\d{4}-\d{2}-\d{2}-\d{6}\.png$/.test(file), file || 'none');
  if (file) {
    const png = fs.readFileSync(path.join(dir, file));
    const w = png.readUInt32BE(16), h = png.readUInt32BE(20), colourType = png[25];
    check('PNG is 1080 × 1080 with alpha', w === 1080 && h === 1080 && colourType === 6, `${w}×${h} type ${colourType}`);
  }
  check('export status announced', (await text('app-export-bar [role="status"]')).includes('1080'));
  fs.rmSync(dir, { recursive: true, force: true });

  // 8. Language and theme, persisted
  await page.click('app-site-header button[aria-haspopup]');
  await sleep(200);
  check('language menu opens', (await page.$$('[role="menuitemradio"]')).length === 3);
  await page.evaluate(() => [...document.querySelectorAll('[role="menuitemradio"]')].find((b) => /Español/.test(b.textContent)).click());
  await sleep(300);
  check('Spanish applies at once', (await page.$eval('html', (h) => h.lang)) === 'es' && (await text('app-export-bar > button')).includes('Exportar'));
  await page.evaluate(() => [...document.querySelectorAll('app-site-header button')].find((b) => /oscuro|dark|fosc/i.test(b.getAttribute('aria-label') || '')).click());
  await sleep(200);
  check('theme toggles to dark', await page.$eval('html', (h) => h.classList.contains('dark')));
  await page.reload({ waitUntil: 'networkidle0' });
  await sleep(300);
  check('language and theme persist after reload', (await page.$eval('html', (h) => h.lang)) === 'es' && (await page.$eval('html', (h) => h.classList.contains('dark'))));
  await page.click('app-site-header button[aria-haspopup]');
  await sleep(200);
  await page.evaluate(() => [...document.querySelectorAll('[role="menuitemradio"]')].find((b) => /Català/.test(b.textContent)).click());
  await sleep(300);
  check('Catalan applies', (await page.$eval('html', (h) => h.lang)) === 'ca' && (await text('app-export-bar > button')).includes('Exporta'));

  // 9. Privacy
  const storage = await page.evaluate(() => ({ keys: Object.keys(localStorage), session: sessionStorage.length, cookies: document.cookie }));
  check('only proof-* preferences stored', storage.keys.every((k) => k.startsWith('proof-')), storage.keys.join(','));
  check('no cookies or session storage', !storage.cookies && storage.session === 0);

  // 10. 404 page
  await page.evaluate(() => localStorage.clear());
  const nf = await go('/does-not-exist');
  check('unknown path answers 404', nf.status() === 404);
  check('404 has its own page and a way back', (await page.$$('h1')).length === 1 && (await page.$('a[href="/"]')) !== null && (await page.$('a[href="/create"]')) !== null);

  // 11. Layout and accessibility basics
  let overflow = [];
  for (const w of [320, 375, 390, 600, 768, 820, 1024, 1280, 1440, 1920]) {
    await page.setViewport({ width: w, height: 900 });
    for (const p of ['/', '/create', '/does-not-exist']) {
      await go(p);
      if (await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)) overflow.push(`${w}${p}`);
    }
  }
  check('no horizontal scroll 320–1920', overflow.length === 0, overflow.join(' '));
  await page.setViewport({ width: 390, height: 844 });
  await go();
  const unnamed = await page.$$eval('button, input, select, a[href]', (els) =>
    els.filter((e) => {
      if (e.closest('dialog:not([open])') || e.closest('[hidden]')) return false;
      const name = e.getAttribute('aria-label') || e.getAttribute('aria-labelledby') || e.textContent.trim() || e.closest('label')?.textContent.trim() || (e.id && document.querySelector(`label[for="${e.id}"]`)?.textContent.trim()) || e.title;
      return !name;
    }).map((e) => e.outerHTML.slice(0, 80)),
  );
  check('every control has a name', unnamed.length === 0, unnamed.join(' | '));
  await page.keyboard.press('Tab');
  const focused = await page.evaluate(() => {
    const e = document.activeElement;
    const s = getComputedStyle(e);
    return { tag: e.tagName, ring: s.boxShadow !== 'none' || s.outlineStyle !== 'none' };
  });
  check('Tab reaches a control with a visible focus ring', focused.tag !== 'BODY' && focused.ring, focused.tag);

  // 12. Landing
  await page.evaluate(() => localStorage.clear());
  const slide = () =>
    page.$$eval('[data-slide]', (b) => b.findIndex((x) => x.getAttribute('aria-current')));
  const until = async (test, ms) => {
    for (let t = 0; t < ms; t += 100) {
      if (await test()) return true;
      await sleep(100);
    }
    return false;
  };
  const landing = await go('/');
  check('landing 200 with its own title', landing.status() === 200 && (await page.title()).includes('Every effort'), await page.title());
  check('landing has one h1 and a link to the editor', (await page.$$('h1')).length === 1 && (await page.$('main a[href="/create"]')) !== null);
  check('call to action on screen without scrolling', await page.$eval('main a[href="/create"]', (a) => a.getBoundingClientRect().bottom <= innerHeight));
  const slides = (await page.$$('[data-slide]')).length;
  const started = await slide();
  check('templates rotate by themselves', await until(async () => (await slide()) === (started + 1) % slides, 6000));
  check('only one template visible', await until(() => page.$$eval('.landing-art', (a) => a.filter((x) => getComputedStyle(x).opacity > 0).length === 1), 2000));
  const pauseButton = '.landing-toggle';
  await page.click(pauseButton);
  const held = await slide();
  await sleep(4500);
  check('pause stops the rotation', (await slide()) === held);
  await page.click(pauseButton);
  check('play resumes it', await until(async () => (await slide()) !== held, 6000));
  await page.click('[data-slide]:nth-of-type(3)');
  await sleep(4500);
  check('choosing a template shows it and stops', (await slide()) === 2);
  // The whole composition is the pause button; its icon shows only under a mouse, with keyboard focus or while paused.
  const calm = await (await browser.createBrowserContext()).newPage();
  const icon = async () => {
    await sleep(400);
    return calm.$eval('.landing-hint', (i) => getComputedStyle(i).opacity === '1');
  };
  await calm.setViewport({ width: 1280, height: 800 });
  await calm.goto(BASE + '/', { waitUntil: 'networkidle0' });
  const seen = [await icon()];
  await calm.hover('.landing-toggle');
  seen.push(await icon());
  await calm.mouse.move(5, 5);
  seen.push(await icon());
  await calm.focus('.landing-toggle');
  await calm.keyboard.press('Space');
  seen.push(await icon());
  check('pause icon hidden at rest, shown under the mouse and while paused', seen.join() === 'false,true,false,true', seen.join());
  await calm.setViewport({ width: 390, height: 844, hasTouch: true, isMobile: true });
  await calm.goto(BASE + '/', { waitUntil: 'networkidle0' });
  const touched = [await icon()];
  await calm.tap('.landing-toggle');
  touched.push(await icon());
  await calm.tap('.landing-toggle');
  touched.push(await icon());
  check('a tap pauses and shows how to resume, another hides it', touched.join() === 'false,true,false', touched.join());
  await calm.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
  await calm.goto(BASE + '/', { waitUntil: 'networkidle0' });
  check('reduced motion: nothing to pause', await calm.evaluate(() => !document.querySelector('.landing-toggle')?.offsetParent));
  await calm.close();
  // The ink of every template, in every language, stays inside the window the stage shows.
  const pick = async (label) => {
    await page.click('app-preferences button[aria-haspopup]');
    await sleep(150);
    await page.evaluate((l) => [...document.querySelectorAll('[role="menuitemradio"]')].find((b) => b.textContent.includes(l)).click(), label);
    await sleep(250);
  };
  const cut = [];
  for (const label of ['English', 'Español', 'Català']) {
    await pick(label);
    const bad = await page.$$eval(
      '.landing-art canvas',
      (all, l) =>
        all.flatMap((c, i) => {
          const k = 1080 / c.width;
          const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
          let ink = 0;
          let out = 0;
          for (let p = 3; p < d.length; p += 4) {
            if (d[p] < 16) continue;
            ink++;
            const x = (((p - 3) / 4) % c.width) * k;
            const y = Math.floor((p - 3) / 4 / c.width) * k;
            if (x < 56 - k || x > 1024 + k || y < 240 || y > 760) out++;
          }
          return ink && !out ? [] : [`${l} ${i}: ${out}/${ink}`];
        }),
      label,
    );
    cut.push(...bad);
  }
  check('no template is cut in any language', cut.length === 0, cut.join(', '));
  await page.click('app-preferences > button');
  await sleep(200);
  await Promise.all([page.waitForNavigation({ waitUntil: 'networkidle0' }), page.click('main a[href="/create"]')]);
  check('the call to action opens the editor', new URL(page.url()).pathname === '/create' && (await page.$('app-export-bar')) !== null);
  check('language and theme carry over to the editor', await page.$eval('html', (h) => h.lang === 'ca' && h.classList.contains('dark')));
  await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
  await go('/');
  await sleep(4500);
  check('reduced motion: no rotation', (await slide()) === 0);
  await page.emulateMediaFeatures([]);

  // The installed app starts on the editor, also when it was installed with / as its start page.
  const manifest = await page.evaluate(() => fetch('/manifest.webmanifest').then((r) => r.json()));
  check('installed app starts on the editor, same identity', manifest.start_url === '/create' && manifest.id === '/');
  const app = await context.newPage();
  await app.evaluateOnNewDocument(() => Object.defineProperty(navigator, 'standalone', { value: true }));
  await app.goto(BASE + '/', { waitUntil: 'networkidle0' });
  check('installed app never shows the landing', new URL(app.url()).pathname === '/create' && (await app.$('app-export-bar')) !== null);
  await app.close();

  // 13. Service worker, console and network
  const sw = await page.evaluate(async () => {
    if (!navigator.serviceWorker) return 'none';
    const r = await Promise.race([navigator.serviceWorker.ready, new Promise((x) => setTimeout(() => x(null), 40000))]);
    return r?.active?.state ?? 'none';
  });
  check('service worker activates', sw === 'activated', sw);
  check('no console errors', errors.length === 0, errors.slice(0, 3).join(' | '));
  check('no third-party requests', foreign.length === 0, [...new Set(foreign)].slice(0, 3).join(' '));

  await browser.close();
  const passed = results.filter((r) => r.ok).length;
  console.log(`\n${passed}/${results.length} passed`);
  process.exit(passed === results.length ? 0 : 1);
})();
