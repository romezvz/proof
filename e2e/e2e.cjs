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
  /** The checks read the English copy; the app itself starts in Spanish (checked on its own, with nothing saved). */
  const inEnglish = (p) =>
    p.evaluateOnNewDocument(() => {
      try {
        if (!localStorage.getItem('proof-lang')) localStorage.setItem('proof-lang', 'en');
      } catch {
        // about:blank has no storage.
      }
    });
  const context = await browser.createBrowserContext();
  const page = await context.newPage();
  await inEnglish(page);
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
  const described = () => page.$eval('main canvas', (c) => c.getAttribute('aria-label'));
  const canvasInk = () =>
    page.$eval('app-artwork-canvas canvas', (c) => {
      const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
      let ink = 0, h = 0;
      for (let i = 3; i < d.length; i += 40) if (d[i] > 0) { ink++; h = (h * 31 + d[i - 3] + i) | 0; }
      return { ink, h };
    });
  const pace = () => page.$eval('#pace-field', (e) => e.value);

  const tab = async (id) => {
    await page.click('#tab-' + id);
    await sleep(300);
  };

  await page.setViewport({ width: 390, height: 844 });

  // 1. Load, document, art
  const res = await go();
  check('editor 200', res.status() === 200);
  check('title, in the language of the app', (await page.title()) === 'PROOF — Create your proof', await page.title());
  check('one h1 (wordmark with alt)', await page.$$eval('h1', (h) => h.length === 1 && !!h[0].querySelector('img[alt]')));
  check('lang attribute', (await page.$eval('html', (h) => h.lang)) === 'en');
  const ink0 = await canvasInk();
  check('artwork drawn on canvas', ink0.ink > 50, `ink ${ink0.ink}`);
  check('artwork description for screen readers', (await described()).startsWith('Artwork:'));

  // 2. Inputs and validation
  check('default pace 5:30', (await pace()) === '5:30', await pace());
  await setInput('input[inputmode="decimal"]', '21.1');
  await setInput('input[inputmode="numeric"]', '1:45:30');
  check('pace recalculates (21.1 km in 1:45:30 → 5:00)', (await pace()) === '5:00', await pace());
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

  // What people type: official distances, digits alone, half-typed values
  const time = 'input[inputmode="numeric"]';
  const value = (sel) => page.$eval(sel, (e) => e.value);
  const retype = async (sel, keys) => {
    await page.focus(sel);
    await page.$eval(sel, (e) => e.select());
    await page.keyboard.press('Backspace');
    await page.keyboard.type(keys);
    await sleep(100);
  };
  await retype('input[inputmode="decimal"]', '42.195');
  await retype(time, '35959');
  check('marathon distance and digits alone are valid', (await value(time)) === '3:59:59' && (await described()).includes('42.20 KM') && (await described()).includes('3:59:59'), await described());
  await retype(time, '120:00');
  check('colons typed by hand are kept', (await value(time)) === '120:00' && (await described()).includes('2:00:00'), await value(time));
  await retype(time, '5500');
  await page.keyboard.press('Home');
  await page.keyboard.type('1');
  check('a digit added at the start moves the colons', (await value(time)) === '1:55:00', await value(time));
  await retype(time, '5');
  check('a half-typed time keeps the last one on the artwork', (await described()).includes('TIME') && (await page.$('#time-error')) === null && (await page.$eval('app-export-bar > button', (b) => b.disabled)));
  await retype(time, '5500');
  await retype('input[inputmode="decimal"]', '10');

  // Distance and pace give the time; distance and time give the pace; the last one typed stays.
  const [km, rate] = ['#distance-field', '#pace-field'];
  await retype(rate, '500');
  check('a typed pace sets the time', (await value(rate)) === '5:00' && (await value(time)) === '50:00' && (await described()).includes('50:00') && (await described()).includes('5:00'), await described());
  await retype(km, '21.0975');
  check('with the pace given, a new distance changes the time', (await value(rate)) === '5:00' && (await value(time)) === '1:45:29', (await value(rate)) + ' ' + (await value(time)));
  await retype(time, '14000');
  check('a typed time sets the pace again', (await value(rate)) === '4:44', await value(rate));
  await retype(km, '10');
  check('with the time given, a new distance changes the pace', (await value(time)) === '1:40:00' && (await value(rate)) === '10:00', (await value(time)) + ' ' + (await value(rate)));
  await retype(rate, '5');
  const half = (await described()).includes('1:40:00') || (await described()).includes('TIME');
  await page.$eval(rate, (e) => e.blur());
  await sleep(150);
  check('a wrong pace shows its error and blocks the export', half && (await page.$('#pace-error')) !== null && (await page.$eval('app-export-bar > button', (b) => b.disabled)));
  await retype(time, '5500');
  check('typing the time instead clears it', (await page.$('#pace-error')) === null && (await value(rate)) === '5:30' && (await page.$eval('app-export-bar > button', (b) => !b.disabled)));

  // 3. The day
  await page.select('#editor-panel select', '7');
  await sleep(200);
  const custom = await page.$('#editor-panel input[maxlength]');
  check('custom day field appears', !!custom);
  if (custom) {
    await custom.type('Race day');
    await sleep(200);
    check('custom day reaches the artwork', (await described()).toUpperCase().includes('RACE DAY'));
  }
  // A short text fills its line in every template where the day is a headline.
  await setInput('#editor-panel input[maxlength]', 'Rove');
  const narrow = [];
  for (const id of ['01-swiss-wide', 'o1-day-block', 'headline-pace']) {
    await tab('template');
    await page.click(`[data-template="${id}"]`);
    await sleep(200);
    const share = await page.$eval('main canvas', (c) => {
      const { data } = c.getContext('2d').getImageData(0, 0, c.width, c.height);
      const rows = [];
      for (let y = 0; y < c.height; y++) {
        let [from, to] = [c.width, -1];
        for (let x = 0; x < c.width; x++) if (data[(y * c.width + x) * 4 + 3] > 128) { from = Math.min(from, x); to = x; }
        if (to >= 0) rows.push([from, to]);
      }
      const span = (list) => Math.max(...list.map((r) => r[1])) - Math.min(...list.map((r) => r[0]));
      return span(rows.slice(0, Math.round(rows.length * 0.15))) / span(rows);
    });
    if (!(share > 0.97)) narrow.push(id + ' ' + share.toFixed(2));
  }
  await tab('data');
  check('a short own text fills its line', narrow.length === 0, narrow.join(', '));
  check('no elevation among the data', !/elev/i.test(await text('#editor-panel')) && (await page.$$('#editor-panel input')).length === 4);
  check('own text goes in its own field, under the day', await page.evaluate(() => document.querySelector('#editor-panel input[maxlength]').getBoundingClientRect().top >= document.querySelector('#editor-panel select').getBoundingClientRect().bottom));
  await page.select('#editor-panel select', '3');
  await sleep(200);
  check('a weekday takes the own text away', (await described()).includes('WEDNESDAY') && !(await page.$('#editor-panel input[maxlength]')));
  const chip = '[role="switch"][data-metric="weekday"]';
  const chipOn = () => page.$eval(chip, (e) => e.getAttribute('aria-checked') === 'true');
  check('4 rows can be shown or hidden', (await page.$$('[role="switch"]')).length === 4);
  const shown = await described();
  await page.click(chip);
  await sleep(200);
  check('hiding a row takes it off the artwork', !(await chipOn()) && (await described()) !== shown);
  await page.click(chip);
  await sleep(200);
  check('showing it brings it back', (await chipOn()) && (await described()) === shown);
  for (const b of await page.$$('[role="switch"]')) await b.click();
  await sleep(200);
  check('nothing shown: export blocked with a note', (await page.$eval('app-export-bar > button', (b) => b.disabled)) && /at least one/.test(await text('app-export-bar [role="status"]')), await text('app-export-bar [role="status"]'));
  for (const b of await page.$$('[role="switch"]')) await b.click();
  await sleep(200);

  // The landing opens with the very artwork the editor opens with, and phones show templates in threes.
  {
    const phone = await (await browser.createBrowserContext()).newPage();
    await phone.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
    await phone.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
    const opening = async (path, selector) => {
      await phone.goto(BASE + path, { waitUntil: 'networkidle0' });
      await sleep(600);
      return phone.$eval(selector, (c) => {
        const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
        const solid = d.findIndex((v, i) => i % 4 === 3 && v === 255) - 3;
        return c.getAttribute('aria-label') + ' ' + [d[solid], d[solid + 1], d[solid + 2]];
      });
    };
    const landing = await opening('/', '.landing-tile.is-current canvas');
    const editor = await opening('/create', 'main section canvas');
    check('landing and editor open on the same artwork', landing === editor, landing + ' | ' + editor);
    const cardHeight = () => phone.$eval('main section', (s) => Math.round(s.getBoundingClientRect().height));
    const plain = await cardHeight();
    await phone.select('#editor-panel select', '7');
    await sleep(300);
    check('phones: the own text field does not shrink the artwork', (await cardHeight()) === plain, plain + ' ' + (await cardHeight()));
    await phone.click('#tab-template');
    await sleep(400);
    const rows = await phone.$$eval('[data-template]', (all) => all.map((b) => Math.round(b.getBoundingClientRect().top)));
    check('phones: templates in rows of three, scrolled up and down', new Set(rows.slice(0, 3)).size === 1 && rows[3] > rows[0] && (await phone.$eval('#editor-panel', (p) => p.scrollHeight > p.clientHeight && p.scrollWidth <= p.clientWidth)));
    await phone.browserContext().close();
  }

  // 4. Tabs and templates
  check('3 tabs, one selected', (await page.$$('[role="tab"]')).length === 3 && (await page.$$('[role="tab"][aria-selected="true"]')).length === 1);
  await page.focus('#tab-data');
  await page.keyboard.press('ArrowRight');
  await sleep(300);
  check('arrow keys change tab and keep focus', await page.$eval('#tab-template', (t) => t.getAttribute('aria-selected') === 'true' && t === document.activeElement));
  const tplCount = await page.$$eval('[data-template]', (b) => b.length);
  check('12 templates', tplCount === 12, `${tplCount}`);
  check('current template marked', (await page.$$('[data-template][aria-pressed="true"]')).length === 1);
  const cardBox = () => page.$eval('main > section', (e) => { const r = e.getBoundingClientRect(); return [r.x, r.y, r.width, r.height].map(Math.round).join(); });
  const before = (await canvasInk()).h;
  // Every control offered with a template changes what that template draws.
  const idle = [];
  for (const id of await page.$$eval('[data-template]', (b) => b.map((x) => x.dataset.template))) {
    await page.$eval(`[data-template="${id}"]`, (b) => b.click());
    await tab('data');
    const full = (await canvasInk()).h;
    for (const metric of await page.$$eval('[data-metric]', (b) => b.map((x) => x.dataset.metric))) {
      const flip = () => page.$eval(`[data-metric="${metric}"]`, (b) => b.click());
      await flip();
      await sleep(60);
      if ((await canvasInk()).h === full) idle.push(`${id} ${metric}`);
      await flip();
    }
    await tab('template');
  }
  check('no template offers data it does not draw', idle.length === 0, idle.join(', '));
  await page.click('[data-template]:nth-of-type(1)');
  await page.click('[data-template]:nth-of-type(2)');
  await sleep(300);
  check('choosing changes the artwork', (await canvasInk()).h !== before && (await page.$eval('[data-template]:nth-of-type(2)', (b) => b.getAttribute('aria-pressed'))) === 'true');
  const boxes = [await cardBox()];
  await tab('style');
  boxes.push(await cardBox());
  await tab('data');
  boxes.push(await cardBox());
  await tab('template');
  await page.$eval('[data-template]:last-of-type', (b) => b.click());
  await tab('style');
  await tab('template');
  check('the artwork stays put between tabs', new Set(boxes).size === 1, boxes.join(' '));
  const inPanel = (selector) => page.$$eval(selector, (all) => { const p = document.querySelector('#editor-panel').getBoundingClientRect(); return all.every((b) => { const r = b.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.top >= p.top - 1 && r.bottom <= p.bottom + 1; }); });
  check('the panel opens on the current template', await inPanel('[data-template][aria-pressed="true"]'));
  const before12 = page.viewport();
  const cutAt = [];
  for (const [width, height] of [[768, 1024], [1366, 650], [1440, 900]]) {
    await page.setViewport({ width, height });
    await sleep(300);
    if (!(await inPanel('[data-template]'))) cutAt.push(width + 'x' + height);
  }
  check('from 768 px, the 12 templates are on screen at once', cutAt.length === 0, cutAt.join(' '));
  await page.setViewport(before12);
  await sleep(300);

  // 5. Style: presets, custom colour, opacity
  await tab('style');
  const card = () => page.$eval('main > section', (e) => getComputedStyle(e).backgroundColor);
  const darkCard = await card();
  const radios = await page.$$('[role="radiogroup"] [role="radio"]');
  check('5 colour choices', radios.length === 5);
  await radios[2].click();
  await sleep(200);
  check('preset selects', (await radios[2].evaluate((r) => r.getAttribute('aria-checked'))) === 'true');
  check('dark artwork gets a light card', (await card()) !== darkCard);
  await page.keyboard.press('ArrowRight');
  await sleep(200);
  check('arrow keys move between colours', await radios[3].evaluate((r) => r.getAttribute('aria-checked') === 'true' && r === document.activeElement));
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
  check('opacity 0 blocks export with a note', /transparent/.test(await text('app-export-bar [role="status"]')) && (await page.$eval('app-export-bar > button', (b) => b.disabled)));
  await page.$eval(range, (r) => { r.value = '100'; r.dispatchEvent(new Event('input', { bubbles: true })); });
  await sleep(200);

  // 6. One screen
  check('nothing opens over the editor', (await page.$$('main [aria-haspopup]')).length === 0);
  check('the hint says what is exported', (await text('app-export-bar [role="status"]')) === 'Transparent PNG · 1080 × 1080');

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
  check('export status announced', (await text('app-export-bar [role="status"]')).includes('ready'));
  fs.rmSync(dir, { recursive: true, force: true });

  // 8. Language and theme, persisted
  await page.click('app-site-header button[aria-haspopup]');
  await sleep(200);
  check('language menu opens: Spanish, English, Catalan', /Español.*English.*Català/s.test(await page.$eval('dialog[open]', (d) => d.textContent)) && (await page.$$('dialog[open] [role="menuitemradio"]')).length === 3);
  await page.evaluate(() => [...document.querySelectorAll('[role="menuitemradio"]')].find((b) => /Español/.test(b.textContent)).click());
  await sleep(300);
  check('Spanish applies at once', (await page.$eval('html', (h) => h.lang)) === 'es' && (await text('app-export-bar > button')).includes('Exportar'));
  await page.evaluate(() => [...document.querySelectorAll('app-site-header button')].find((b) => /oscuro|dark|fosc/i.test(b.getAttribute('aria-label') || '')).click());
  await sleep(200);
  check('theme toggles to dark', await page.$eval('html', (h) => h.classList.contains('dark')));
  await page.click('#tab-data');
  await sleep(200);
  await setInput('#editor-panel input[inputmode="decimal"]', '12,5');
  const designed = await described();
  await page.reload({ waitUntil: 'networkidle0' });
  await sleep(300);
  check('language and theme persist after reload', (await page.$eval('html', (h) => h.lang)) === 'es' && (await page.$eval('html', (h) => h.classList.contains('dark'))));
  const reloaded = await described();
  check('a reload starts clean: only theme and language are kept', reloaded !== designed && reloaded.includes('10.00 KM') && reloaded.includes('55:00') && (await page.evaluate(() => Object.keys(localStorage).sort().join())) === 'proof-lang,proof-theme', `${designed} → ${reloaded}`);
  await page.click('app-site-header button[aria-haspopup]');
  await sleep(200);
  await page.evaluate(() => [...document.querySelectorAll('[role="menuitemradio"]')].find((b) => /Català/.test(b.textContent)).click());
  await sleep(300);
  check('Catalan applies', (await page.$eval('html', (h) => h.lang)) === 'ca' && (await text('app-export-bar > button')).includes('Exporta'));

  // 9. Privacy
  const storage = await page.evaluate(() => ({ keys: Object.keys(localStorage), session: sessionStorage.length, cookies: document.cookie }));
  check('only proof-* keys stored', storage.keys.every((k) => k.startsWith('proof-')), storage.keys.join(','));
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
  const slide = () => page.$eval('.landing-strip', (s) => +s.dataset.at);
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
  const started = await slide();
  // Every tile on screen shows an artwork that can be read, all the time and in both themes.
  const watch = (ms) =>
    page.evaluate(async (ms) => {
      const lum = (r, g, b) => [r, g, b].map((v) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
      const bad = new Set();
      const end = performance.now() + ms;
      while (performance.now() < end) {
        await new Promise((r) => setTimeout(r, 60));
        for (const tile of document.querySelectorAll('.landing-tile')) {
          const box = tile.getBoundingClientRect();
          if (box.right < 30 || box.left > innerWidth - 30) continue;
          const c = tile.querySelector('canvas');
          const d = c.width ? c.getContext('2d').getImageData(0, 0, c.width, c.height).data : [];
          let p = 3;
          while (p < d.length && d[p] < 250) p += 4;
          const back = lum(...getComputedStyle(tile).backgroundColor.match(/\d+/g).map(Number));
          const ink = p < d.length ? lum(d[p - 3], d[p - 2], d[p - 1]) : back;
          const contrast = (Math.max(ink, back) + 0.05) / (Math.min(ink, back) + 0.05);
          if (contrast < 7) bad.add(tile.style.getPropertyValue('--index') + ': ' + contrast.toFixed(1));
        }
      }
      return [...bad];
    }, ms);
  const themeButton = '[aria-label*="dark" i], [aria-label*="light" i]';
  const faded = await watch(11000);
  await page.click(themeButton);
  await sleep(300);
  faded.push(...(await watch(6000)));
  await page.click(themeButton);
  check('every artwork on screen can be read at any moment', faded.length === 0, faded.join(', '));
  check('runs follow one another by themselves', (await slide()) >= started + 2);
  const pauseButton = '.landing-toggle';
  const state = () => page.$eval('.landing-strip', (s) => s.dataset.at + document.querySelector('.landing-sentence').textContent);
  await page.click(pauseButton);
  const held = await state();
  await sleep(4500);
  check('pause stops the sentence and the strip', (await state()) === held, held);
  await page.click(pauseButton);
  check('play resumes it', await until(async () => (await state()) !== held, 6000));
  // The current artwork is the pause button; its icon shows only under a mouse, with keyboard focus or while paused.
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
  // Nothing is cut and the call to action is on screen, in every language and size.
  const pick = async (label) => {
    await page.click('app-preferences button[aria-haspopup]');
    await sleep(150);
    await page.evaluate((l) => [...document.querySelectorAll('[role="menuitemradio"]')].find((b) => b.textContent.includes(l)).click(), label);
    await sleep(250);
  };
  const cut = [];
  const usual = page.viewport();
  for (const label of ['English', 'Español', 'Català']) {
    await pick(label);
    for (const [width, height] of [[1920, 1063], [1440, 900], [1024, 700], [768, 1024], [390, 844], [390, 664], [320, 568]]) {
      await page.setViewport({ width, height });
      await sleep(250);
      const bad = await page.evaluate(() => {
        const found = [];
        document.querySelectorAll('.landing-tile canvas').forEach((c, i) => {
          const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
          let ink = 0;
          let edge = 0;
          for (let p = 3; p < d.length; p += 4) {
            if (d[p] < 16) continue;
            ink++;
            const x = ((p - 3) / 4) % c.width;
            const y = Math.floor((p - 3) / 4 / c.width);
            if (x < 2 || y < 2 || x > c.width - 3 || y > c.height - 3) edge++;
          }
          if (!ink || edge) found.push(`artwork ${i}`);
        });
        const sentence = document.querySelector('.landing-sentence');
        if (sentence.scrollWidth > sentence.clientWidth) found.push('sentence');
        if (document.querySelector('main a[href="/create"]').getBoundingClientRect().bottom > innerHeight) found.push('call to action');
        if (document.documentElement.scrollWidth > innerWidth) found.push('sideways scroll');
        return found;
      });
      cut.push(...bad.map((b) => `${label} ${width}×${height}: ${b}`));
    }
    await page.setViewport(usual);
    await sleep(200);
  }
  check('landing: nothing is cut in any language or size', cut.length === 0, cut.join(', '));
  await page.click('app-preferences > button');
  await sleep(200);
  await Promise.all([page.waitForNavigation({ waitUntil: 'networkidle0' }), page.click('main a[href="/create"]')]);
  check('the call to action opens the editor', new URL(page.url()).pathname === '/create' && (await page.$('app-export-bar')) !== null);
  check('language and theme carry over to the editor', await page.$eval('html', (h) => h.lang === 'ca' && h.classList.contains('dark')));
  await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
  await go('/');
  await sleep(4500);
  check('reduced motion: a whole sentence and nothing moves', (await slide()) === 0 && /^10 km/.test(await page.$eval('.landing-sentence', (s) => s.textContent)));
  await page.emulateMediaFeatures([]);

  // The installed app starts on the editor, also when it was installed with / as its start page.
  const manifest = await page.evaluate(() => fetch('/manifest.webmanifest').then((r) => r.json()));
  check('installed app starts on the editor, same identity', manifest.start_url === '/create' && manifest.id === '/');
  const app = await context.newPage();
  await app.evaluateOnNewDocument(() => Object.defineProperty(navigator, 'standalone', { value: true }));
  await app.goto(BASE + '/', { waitUntil: 'networkidle0' });
  check('installed app never shows the landing', new URL(app.url()).pathname === '/create' && (await app.$('app-export-bar')) !== null);
  await app.close();

  await page.setViewport({ width: 1280, height: 800 });
  await go('/create');
  // 13. Footer: the signature alone where the app cannot be installed; elsewhere, also the install action
  check('desktop footer is only the signature', await page.evaluate(() => !document.querySelector('[data-install]') && document.querySelector('app-site-footer a')?.target === '_blank'));
  const phone = async (setup, as = null) => {
    const p = await (await browser.createBrowserContext()).newPage();
    p.on('pageerror', (e) => errors.push(e.message));
    if (as) await p.setUserAgent({ userAgent: as });
    await p.setViewport({ width: 390, height: 664, isMobile: true, hasTouch: true });
    await inEnglish(p);
    await p.evaluateOnNewDocument(setup);
    await p.goto(BASE + '/create', { waitUntil: 'networkidle0' });
    await sleep(300);
    return p;
  };
  const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1';
  const ios = await phone(() => {}, IPHONE);
  await ios.tap('[data-install]');
  const steps = await ios.$eval('app-site-footer dialog', (d) => ({ open: d.open, title: d.querySelector('h2').textContent, steps: d.querySelectorAll('li').length, fits: d.getBoundingClientRect().bottom <= innerHeight && d.getBoundingClientRect().top >= 0 }));
  check('iPhone: install explains the three steps', steps.open && steps.steps === 3 && steps.title === 'Add PROOF to your home screen' && steps.fits, JSON.stringify(steps));
  await ios.tap('app-site-footer dialog button');
  check('the steps close and give focus back', await ios.evaluate(() => !document.querySelector('app-site-footer dialog').open && document.activeElement?.hasAttribute('data-install')));
  await ios.close();
  const android = await phone(() => {
    // The browser's offer arrives before the app has started.
    document.addEventListener('DOMContentLoaded', () => {
      const event = new Event('beforeinstallprompt', { cancelable: true });
      event.prompt = async () => { window.__prompted = true; };
      event.userChoice = Promise.resolve({ outcome: 'accepted' });
      dispatchEvent(event);
    });
  });
  const offered = (await android.$('[data-install]')) !== null;
  await android.tap('[data-install]');
  await sleep(200);
  check('Android: install opens the browser dialog, then only the signature stays', offered && (await android.evaluate(() => window.__prompted && !document.querySelector('[data-install]') && !!document.querySelector('app-site-footer a'))));
  await android.close();
  const added = await phone(() => Object.defineProperty(navigator, 'standalone', { value: true }), IPHONE);
  check('installed: no install action', (await added.$('[data-install]')) === null && (await added.$('app-site-footer a')) !== null);
  await added.close();
  // Opening of the installed app
  const opened = await phone(() => {
    Object.defineProperty(navigator, 'standalone', { value: true });
    const log = (window.__opening = {});
    const watch = () => {
      const cover = document.querySelector('app-opening');
      if (cover?.classList.contains('run')) log.from ??= performance.now();
      if (!cover && log.from) log.to ??= performance.now();
      requestAnimationFrame(watch);
    };
    requestAnimationFrame(watch);
  });
  await opened.waitForFunction(() => window.__opening.to, { timeout: 8000 }).catch(() => {});
  const lasted = await opened.evaluate(() => Math.round(window.__opening.to - window.__opening.from));
  check('installed: the opening plays for two seconds', lasted > 1900 && lasted < 2400, `${lasted} ms`);
  await opened.goto(opened.url(), { waitUntil: 'domcontentloaded' });
  await opened.waitForSelector('app-opening.run');
  await opened.touchscreen.tap(195, 400);
  await sleep(150);
  const skipped = (await opened.$('app-opening')) === null && (await opened.evaluate(() => performance.now() - window.__opening.from < 1500));
  await opened.reload({ waitUntil: 'networkidle0' });
  check('a tap skips the opening, and a reload does not play it', skipped && (await opened.evaluate(() => !window.__opening.from)));
  await opened.close();
  await page.bringToFront();

  // Back may restore the landing from the back/forward cache (no load event): it must not show old preferences.
  const returning = await (await browser.createBrowserContext()).newPage();
  returning.on('pageerror', (e) => errors.push(e.message));
  await returning.goto(BASE + '/', { waitUntil: 'networkidle0' });
  await Promise.all([returning.waitForNavigation({ waitUntil: 'networkidle0' }), returning.click('main a[href="/create"]')]);
  await returning.evaluate(() => {
    localStorage.setItem('proof-lang', 'ca');
    localStorage.setItem('proof-theme', 'dark');
    setTimeout(() => history.back());
  });
  await sleep(2500);
  check('Back returns to the landing, up to date with the app', await returning.evaluate(() => location.pathname === '/' && document.documentElement.lang === 'ca' && document.documentElement.classList.contains('dark')));
  await returning.close();
  await page.bringToFront();

  const fresh = await (await browser.createBrowserContext()).newPage();
  await fresh.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: 'dark' }]);
  await fresh.setExtraHTTPHeaders({ 'Accept-Language': 'en-US,en;q=0.9' });
  await fresh.evaluateOnNewDocument(() => Object.defineProperty(navigator, 'language', { value: 'en-US' }));
  const themes = [];
  for (const u of ['/', '/create']) {
    await fresh.goto(BASE + u, { waitUntil: 'networkidle0' });
    themes.push(await fresh.$eval('html', (h) => h.classList.contains('dark') || h.lang !== 'es' || (location.pathname === '/' && localStorage.length > 0)));
  }
  check('light and in Spanish by default, whatever the system uses, and the landing stores nothing', themes.every((dark) => dark === false), themes.join(' '));
  await fresh.close();
  await page.bringToFront();

  // 14. Service worker, console and network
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
