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
  /** Opens the panel of a piece of data (or the opacity), unless it is open. */
  const open = async (id) => {
    await page.$eval(`[data-panel="${id}"]`, (b) => b.getAttribute('aria-expanded') === 'true' || b.click());
    await sleep(60);
  };
  const panel = async () => !!(await page.$('#editor-panel'));
  const closePanel = async () => {
    if (await panel()) await page.keyboard.press('Escape');
    await sleep(60);
  };
  /** A value as its button shows it, without the unit. */
  const value = (id) => page.$eval(`[data-panel="${id}"] b`, (b) => b.textContent.trim().replace(/ (km|\/km)$/, ''));
  const setInput = async (id, text) => {
    await open(id);
    await page.$eval(`#${id}-field`, (e) => (e.value = ''));
    await page.type(`#${id}-field`, text);
    await sleep(150);
  };
  const described = () => page.$eval('.carousel-slide.is-current canvas', (c) => c.getAttribute('aria-label'));
  const canvasInk = () =>
    page.$eval('.carousel-slide.is-current canvas', (c) => {
      const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
      let ink = 0, h = 0;
      for (let i = 3; i < d.length; i += 40) if (d[i] > 0) { ink++; h = (h * 31 + d[i - 3] + i) | 0; }
      return { ink, h };
    });
  const pace = () => value('pace');

  const seeAll = 'app-template-carousel button[aria-haspopup="dialog"]';
  const closeGallery = () => page.$eval('app-template-gallery dialog[open] button:not([data-template])', (b) => b.click());
  const choose = async (id) => {
    await closePanel();
    await page.click(seeAll);
    await page.waitForSelector('dialog[open] [data-template]');
    await page.$eval(`dialog[open] [data-template="${id}"]`, (b) => b.click());
    await closeGallery();
    await sleep(300);
  };
  const current = () => page.$eval('.carousel-slide.is-current', (e) => e.dataset.slide);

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
  await setInput('distance', '21.1');
  await setInput('time', '1:45:30');
  check('pace recalculates (21.1 km in 1:45:30 → 5:00)', (await pace()) === '5:00', await pace());
  const ink1 = await canvasInk();
  check('artwork redraws on edit', ink1.h !== ink0.h);
  await setInput('time', '99:99:99x');
  await page.$eval('#time-field', (e) => e.blur());
  await sleep(200);
  check('invalid time shows an error', (await page.$('#time-error')) !== null);
  check('invalid field has aria-invalid', (await page.$eval('#time-field', (e) => e.getAttribute('aria-invalid'))) === 'true');
  check('export disabled while invalid', await page.$eval('app-export-bar > button', (b) => b.disabled));
  await setInput('time', '55:00');
  check('error clears when fixed', (await page.$('#time-error')) === null);
  await setInput('distance', '10');

  // What people type: official distances, digits alone, half-typed values
  const time = 'time';
  const retype = async (id, keys) => {
    await open(id);
    const sel = `#${id}-field`;
    await page.focus(sel);
    await page.$eval(sel, (e) => e.select());
    await page.keyboard.press('Backspace');
    await page.keyboard.type(keys);
    await sleep(100);
  };
  await retype('distance', '42.195');
  await retype(time, '35959');
  check('marathon distance and digits alone are valid', (await value(time)) === '3:59:59' && (await described()).includes('42.20 KM') && (await described()).includes('3:59:59'), await described());
  await retype(time, '120:00');
  check('colons typed by hand are kept', (await value(time)) === '120:00' && (await described()).includes('2:00:00'), await value(time));
  await retype(time, '5500');
  await page.keyboard.press('Home');
  await page.keyboard.type('1');
  await sleep(100);
  check('a digit added at the start moves the colons', (await value(time)) === '1:55:00', await value(time));
  await retype(time, '5');
  check('a half-typed time keeps the last one on the artwork', (await described()).includes('TIME') && (await page.$('#time-error')) === null && (await page.$eval('app-export-bar > button', (b) => b.disabled)));
  await retype(time, '5500');
  await retype('distance', '10');

  // Distance and pace give the time; distance and time give the pace; the last one typed stays.
  const [km, rate] = ['distance', 'pace'];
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
  await page.$eval('#pace-field', (e) => e.blur());
  await sleep(150);
  check('a wrong pace shows its error and blocks the export', half && (await page.$('#pace-error')) !== null && (await page.$eval('app-export-bar > button', (b) => b.disabled)));
  await retype(time, '5500');
  check('typing the time instead clears it', (await page.$('#pace-error')) === null && (await value(rate)) === '5:30' && (await page.$eval('app-export-bar > button', (b) => !b.disabled)));

  // One panel at a time, with the same rules as the windows.
  await closePanel();
  await open('distance');
  const chosen = await page.$eval('#distance-field', (e) => e === document.activeElement && e.selectionStart === e.value.length && e.selectionEnd === e.value.length);
  await page.keyboard.type('12.5');
  await page.keyboard.press('Enter');
  await sleep(100);
  const next = await page.evaluate(() => document.activeElement.id === 'time-field' && document.querySelectorAll('.dock-panel').length === 1);
  await page.keyboard.type('4');
  await sleep(100);
  const lasting = (await described()).includes('TIME');
  await page.keyboard.type('830');
  await page.keyboard.press('Enter');
  await sleep(150);
  check('Enter goes from the distance to the time and then closes', chosen && next && !(await panel()) && (await value(km)) === '12.50' && (await value(time)) === '48:30' && (await page.evaluate(() => document.activeElement.dataset.panel)) === 'time', (await value(km)) + ' ' + (await value(time)));
  // Opened with nothing selected: a first digit starts again, and deleting corrects.
  const grey = () => page.$eval('.dock-value', (e) => e.classList.contains('is-fresh'));
  await open('time');
  const waiting = await grey();
  await page.keyboard.press('Backspace');
  await page.keyboard.type('5');
  const corrected = await page.$eval('#time-field', (e) => e.value);
  await closePanel();
  await open('time');
  await page.keyboard.press('ArrowLeft');
  await sleep(60);
  const correcting = !(await grey());
  await page.keyboard.press('Backspace');
  await page.keyboard.type('2');
  const inside = await page.$eval('#time-field', (e) => e.value);
  await closePanel();
  await open('time');
  await page.keyboard.type('4830');
  const again = await page.$eval('#time-field', (e) => e.value);
  await closePanel();
  check('a field opens unselected and in grey: typing replaces its value and deleting corrects it', chosen && waiting && correcting && corrected === '48:35' && inside === '48:25' && again === '48:30', [corrected, inside, again].join(' '));
  check('moving to the next value keeps the last one on the artwork while it is typed', lasting);
  const closes = [];
  for (const way of [() => page.keyboard.press('Escape'), () => page.click('#editor-panel button:not([role])'), () => page.mouse.click(195, 200), () => page.click('[data-panel="pace"]')]) {
    await open('pace');
    const was = await panel();
    await way();
    await sleep(150);
    closes.push(was && !(await panel()));
  }
  check('Escape, its button, a press outside or its own data close the panel', closes.every(Boolean), closes.join());
  // The mask: colons and decimals in sight from the start.
  const shownValue = () => page.$eval('.dock-mask', (m) => m.firstElementChild.textContent + m.querySelector('input').value + '|' + [...m.querySelector('.dock-rest').childNodes].slice(1).map((n) => n.textContent).join('').trim());
  const masks = [];
  const keys = async (id, list) => {
    await open(id);
    await page.$eval(`#${id}-field`, (f) => f.select());
    await page.keyboard.press('Backspace');
    await sleep(60);
    masks.push(await shownValue());
    for (const key of list) {
      await page.keyboard.press(key);
      await sleep(60);
      masks.push(await shownValue());
    }
  };
  await keys('time', ['5', '5', '3', '0']);
  await keys('time', ['1', '4', '5', '3', '0']);
  await keys('pace', ['5', '3', '0']);
  check('time and pace show their colons from the first digit', masks.join(' ') === '00:00|min 00:05|min 00:55|min 05:53|min 55:30|min 00:00|min 00:01|min 00:14|min 01:45|min 14:53|min 1:45:30|h 0:00|min/km 0:05|min/km 0:53|min/km 5:30|min/km', masks.join(' '));
  masks.length = 0;
  await keys('distance', ['1', '0', '5', '0', 'Backspace', '5']);
  await keys('distance', ['4', '2', '1', '9', '5']);
  await keys('distance', ['1', '0', '0', '.']);
  check('the distance gets its decimals, and a point typed by hand rules', masks.join(' ') === '|0.00km 1|.00km 10|.00km 1.05|km 10.50|km 10.5|0km 10.55|km |0.00km 4|.00km 42|.00km 4.21|km 42.19|km 42.195|km |0.00km 1|.00km 10|.00km 1.00|km 100.|00km', masks.join(' '));
  await retype(time, '9999');
  await closePanel();
  check('a wrong value left behind stays marked, and blocks the export', (await page.$eval('[data-panel="time"]', (b) => b.classList.contains('is-wrong'))) && (await page.$eval('app-export-bar > button', (b) => b.disabled)));
  await retype(time, '5500');
  await retype(km, '10');

  // 3. The day
  await open('weekday');
  const custom = await page.$('#editor-panel input[maxlength]');
  check('the day offers the week, from Monday, and an own text', !!custom && (await page.$$eval('#editor-panel [aria-pressed]', (b) => b.map((x) => x.querySelector('.sr-only').textContent).join())) === 'Monday,Tuesday,Wednesday,Thursday,Friday,Saturday,Sunday');
  if (custom) {
    await custom.type('Race day');
    await sleep(200);
    check('custom day reaches the artwork', (await described()).toUpperCase().includes('RACE DAY'));
  }
  // A short text fills its line in every template where the day is a headline.
  await page.$eval('#editor-panel input[maxlength]', (e) => (e.value = ''));
  await page.type('#editor-panel input[maxlength]', 'Rove');
  await sleep(150);
  const narrow = [];
  for (const id of ['01-swiss-wide', 'o1-day-block', 'headline-pace']) {
    await choose(id);
    const share = await page.$eval('.carousel-slide.is-current canvas', (c) => {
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
  check('a short own text fills its line', narrow.length === 0, narrow.join(', '));
  check('no elevation among the data', (await page.$$eval('.dock-chip', (b) => b.map((x) => x.dataset.panel).join())) === 'distance,time,pace,weekday');
  await open('weekday');
  check('own text goes in its own field, under the days', (await value('weekday')) === 'Rove' && (await page.evaluate(() => document.querySelector('#editor-panel input[maxlength]').getBoundingClientRect().top >= document.querySelector('#editor-panel [aria-pressed]').getBoundingClientRect().bottom)));
  await page.click('#editor-panel [title="Wednesday"]');
  await sleep(200);
  check('a weekday takes the own text away, and the panel stays', (await described()).includes('WEDNESDAY') && (await panel()) && (await value('weekday')) === 'Wednesday');
  const chip = '[role="switch"][data-metric="weekday"]';
  const chipOn = () => page.$eval(chip, (e) => e.getAttribute('aria-checked') === 'true');
  const METRICS = ['distance', 'time', 'pace', 'weekday'];
  const flip = async (id) => {
    await open(id);
    await page.$eval(`[data-metric="${id}"]`, (b) => b.click());
    await sleep(60);
  };
  const switches = [];
  for (const id of METRICS) {
    await open(id);
    switches.push(await page.$$eval('[role="switch"]', (b) => b.map((x) => x.dataset.metric).join()));
  }
  check('4 rows can be shown or hidden', switches.join() === METRICS.join(), switches.join());
  const shown = await described();
  await page.click(chip);
  await sleep(200);
  check('hiding a row takes it off the artwork', !(await chipOn()) && (await described()) !== shown);
  await page.click(chip);
  await sleep(200);
  check('showing it brings it back', (await chipOn()) && (await described()) === shown);
  for (const id of METRICS) await flip(id);
  await sleep(200);
  check('nothing shown: export blocked with a note', (await page.$eval('app-export-bar > button', (b) => b.disabled)) && /at least one/.test(await text('app-export-bar [role="status"]')), await text('app-export-bar [role="status"]'));
  for (const id of METRICS) await flip(id);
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
    const editor = await opening('/create', '.carousel-slide.is-current canvas');
    check('landing and editor open on the same artwork', landing === editor, landing + ' | ' + editor);
    const cardHeight = () => phone.$eval('.carousel', (s) => Math.round(s.getBoundingClientRect().height));
    const plain = await cardHeight();
    await phone.tap('[data-panel="weekday"]');
    await sleep(300);
    check('phones: opening a panel does not move the artwork', (await cardHeight()) === plain, plain + ' ' + (await cardHeight()));
    const peek = await phone.$$eval('.carousel-slide', (all) => all.map((e) => e.getBoundingClientRect()).filter((r) => r.right > 8 && r.left < innerWidth - 8).length);
    check('phones: a neighbour shows at each side of the artwork', peek === 3 && (await phone.evaluate(() => document.documentElement.scrollWidth <= innerWidth)), String(peek));
    // The keyboard: only the artwork, the field and the data stay, all in sight.
    await phone.tap('[data-panel="time"]');
    await phone.setViewport({ width: 390, height: 508, isMobile: true, hasTouch: true });
    await sleep(400);
    const level = await phone.evaluate(() => {
      const r = document.createRange();
      r.selectNodeContents(document.querySelector('.dock-rest i'));
      const rest = r.getBoundingClientRect();
      const input = document.querySelector('.dock-value').getBoundingClientRect();
      return Math.abs(rest.top + rest.height / 2 - (input.top + input.height / 2));
    });
    check('the mask and what is typed are on the same line', level < 1, level.toFixed(1));
    const typing = await phone.evaluate(() => {
      const box = (s) => document.querySelector(s).getBoundingClientRect();
      const [art, field, data] = [box('.carousel-slide.is-current'), box('#editor-panel'), box('.dock-chips')];
      return { ok: document.activeElement.id === 'time-field' && art.height > 200 && art.top >= 0 && art.bottom <= field.top && field.bottom <= data.top && data.bottom <= innerHeight && !document.querySelector('app-export-bar').offsetParent, art: Math.round(art.height) };
    });
    await phone.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
    await sleep(400);
    await phone.tap('#editor-panel button:not([role])');
    await sleep(200);
    check('phones: with the keyboard up, the artwork, the field and the data are in sight', typing.ok && (await cardHeight()) === plain && (await phone.evaluate(() => !!document.querySelector('app-export-bar').offsetParent)), JSON.stringify(typing));
    // A real finger: sideways changes the template, and a short pull lets it go back.
    const touch = await phone.createCDPSession();
    const swipe = async (from, to) => {
      const y = 200;
      await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: from, y }] });
      for (let i = 1; i <= 6; i++) {
        await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: from + ((to - from) * i) / 6, y }] });
        await sleep(40);
      }
      await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await sleep(500);
      return phone.$eval('.carousel-slide.is-current', (e) => e.dataset.slide);
    };
    const first = await phone.$eval('.carousel-slide.is-current', (e) => e.dataset.slide);
    const second = await swipe(280, 120);
    const still = await swipe(200, 185);
    const back = await swipe(120, 280);
    check('phones: a swipe on the artwork changes the template', second !== first && still === second && back === first, [first, second, still, back].join(' '));
    await phone.browserContext().close();
  }

  // 4. Templates
  await closePanel();
  check('no tabs: data, colours and Export in sight at once', (await page.$$('[role="tab"]')).length === 0 && (await page.$$eval('.dock-chip, .color-dot, .dock-opacity, app-export-bar > button', (all) => all.length === 11 && all.every((e) => { const r = e.getBoundingClientRect(); return r.height >= 36 && r.top >= 0 && r.bottom <= innerHeight; }))));
  await page.click(seeAll);
  await sleep(500);
  const ids = await page.$$eval('dialog[open] [data-template]', (b) => b.map((x) => x.dataset.template));
  check('15 templates', ids.length === 15, String(ids.length));
  check('no template names on screen, only for screen readers', await page.$$eval('dialog[open] [data-template]', (b) => b.every((x) => !x.textContent.trim() && x.getAttribute('aria-label'))));
  check('the window opens on the current template', await page.$eval('dialog[open] [aria-pressed="true"]', (b, id) => b === document.activeElement && b.dataset.template === id, await current()));
  await page.keyboard.press('Escape');
  await sleep(300);
  check('Escape closes it and focus goes back', !(await page.$('dialog[open]')) && (await page.$eval(seeAll, (b) => b === document.activeElement)));
  await page.click(seeAll);
  await sleep(400);
  const kept = [];
  for (const id of [ids[4], ids[9], ids[0]]) {
    await page.click(`dialog[open] [data-template="${id}"]`);
    await sleep(150);
    kept.push(!!(await page.$('dialog[open]')) && (await current()) === id && (await page.$eval('dialog[open] [aria-pressed="true"]', (b) => b.dataset.template)) === id);
  }
  check('choosing keeps the window open, to try several', kept.every(Boolean), kept.join());
  await page.mouse.click(195, 40);
  await sleep(300);
  const outside = !(await page.$('dialog[open]')) && (await current()) === ids[0];
  await page.click(seeAll);
  await sleep(400);
  await page.click('app-template-gallery dialog[open] button:not([data-template])');
  await sleep(300);
  check('a click outside, or its button, closes the window', outside && !(await page.$('dialog[open]')));
  const cardBox = () => page.$eval('.carousel-slide.is-current', (e) => { const r = e.getBoundingClientRect(); return [r.x, r.y, r.width, r.height].map(Math.round).join(); });
  const before = (await canvasInk()).h;
  // Every control offered with a template changes what that template draws.
  const idle = [];
  for (const id of ids) {
    await choose(id);
    const full = (await canvasInk()).h;
    for (const metric of await page.$$eval('.dock-chip:not(:disabled)', (b) => b.map((x) => x.dataset.panel))) {
      await flip(metric);
      if ((await canvasInk()).h === full) idle.push(`${id} ${metric}`);
      await flip(metric);
    }
  }
  check('no template offers data it does not draw', idle.length === 0, idle.join(', '));
  await choose(ids[0]);
  await sleep(500);
  const boxes = [await cardBox()];
  const firstInk = (await canvasInk()).h;
  const arrows = await page.$$('.carousel-arrow');
  await arrows[1].click();
  await sleep(600);
  boxes.push(await cardBox());
  check('the next arrow changes the artwork', (await current()) === ids[1] && (await canvasInk()).h !== firstInk);
  await arrows[0].click();
  await sleep(200);
  await arrows[0].click();
  await sleep(600);
  boxes.push(await cardBox());
  check('the row has no ends: before the first comes the last', (await current()) === ids[14], await current());
  await choose(ids[6]);
  boxes.push(await cardBox());
  check('a template chosen in the window comes to the middle', (await current()) === ids[6] && !(await page.$('dialog[open]')));
  check('the artwork stays put when the template changes', new Set(boxes).size === 1, boxes.join(' '));
  // With a mouse: dragging, and a click on the neighbour that shows.
  await page.mouse.move(280, 200);
  await page.mouse.down();
  await page.mouse.move(100, 200, { steps: 8 });
  await page.mouse.up();
  await sleep(600);
  const draggedTo = await current();
  await page.mouse.click(382, 200);
  await sleep(600);
  check('dragging and clicking a neighbour change the template', draggedTo === ids[7] && (await current()) === ids[8], draggedTo + ' ' + (await current()));
  // The neighbours reach both edges at any size, also when the window changes with the page open.
  const usualSize = page.viewport();
  const empty = [];
  for (const [width, height] of [[600, 900], [1440, 780], [1920, 600], [1440, 520], [2560, 1300], [844, 390]]) {
    await page.setViewport({ width, height });
    await sleep(700);
    const space = await page.$$eval('.carousel-slide', (all) => {
      const boxes = all.map((e) => e.getBoundingClientRect());
      return Math.max(Math.min(...boxes.map((r) => r.left)), innerWidth - Math.max(...boxes.map((r) => r.right)));
    });
    if (space > 0) empty.push(`${width}×${height}: ${space}`);
  }
  await page.setViewport(usualSize);
  await sleep(500);
  check('the neighbours reach both edges at any size', empty.length === 0, empty.join(', '));
  await page.mouse.wheel({ deltaX: 60 });
  await sleep(600);
  check('a sideways trackpad swipe changes the template', (await current()) === ids[9], await current());
  await choose(ids[1]);

  // 5. Style: presets, custom colour, opacity
  const card = () => page.$eval('.carousel-slide.is-current', (e) => getComputedStyle(e).backgroundColor);
  const darkCard = await card();
  let radios = await page.$$('[role="radiogroup"] [role="radio"]');
  check('4 colours, and a button of its own to choose another', radios.length === 4 && (await page.$eval('.dock-tone', (b) => b.getAttribute('aria-label'))) === 'Custom color' && (await text('.dock-opacity')) === '100%');
  await radios[2].click();
  await sleep(200);
  check('preset selects', (await radios[2].evaluate((r) => r.getAttribute('aria-checked'))) === 'true');
  check('dark artwork gets a light card', (await card()) !== darkCard);
  // The cards at the sides, always the opposite of the one in the middle: any theme, any colour.
  const opposite = [];
  for (const dark of [false, true]) {
    await page.evaluate((d) => document.documentElement.classList.toggle('dark', d), dark);
    for (const radio of [radios[0], radios[2]]) {
      await radio.click();
      await sleep(300);
      opposite.push(await page.evaluate(() => {
        const light = (e) => +getComputedStyle(e).backgroundColor.match(/\d+/)[0] > 128;
        const middle = light(document.querySelector('.carousel-slide.is-current'));
        const sides = [...document.querySelectorAll('.carousel-slide:not(.is-current)')];
        return sides.length > 1 && sides.every((e) => light(e) !== middle);
      }));
    }
  }
  await page.evaluate(() => document.documentElement.classList.remove('dark'));
  check('the cards at the sides are the opposite of the middle one, in both themes', opposite.every(Boolean), opposite.join());
  await page.keyboard.press('ArrowRight');
  await sleep(200);
  check('arrow keys move between colours', await radios[3].evaluate((r) => r.getAttribute('aria-checked') === 'true' && r === document.activeElement));
  const anyColour = '.dock-tone';
  // Whether it is the chosen one, and the colour in its middle.
  const tone = () => page.$eval(anyColour, (b) => b.getAttribute('aria-pressed') + ' ' + (b.querySelector('i') ? getComputedStyle(b.querySelector('i')).backgroundColor : 'none'));
  const toneBefore = await tone();
  await page.click(anyColour);
  await sleep(300);
  const startsFrom = await page.$eval('input[maxlength="7"]', (e) => e.value);
  await page.keyboard.press('Escape');
  await sleep(200);
  check('the picker starts from the current colour, and closing it changes nothing', startsFrom === '#171717' && (await page.$$('app-color-row .color-dot')).length === 4 && (await radios[3].evaluate((r) => r.getAttribute('aria-checked'))) === 'true', startsFrom);
  await page.click(anyColour);
  await sleep(300);
  check('custom colour opens the picker', (await page.$('app-color-dialog dialog[open] #custom-picker-panel')) !== null);
  const pickerShown = async () => !!(await page.$('app-color-dialog dialog[open]'));
  const areaBox = await page.$eval('#custom-picker-panel [role="slider"]', (e) => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; });
  const artBottom = await page.$eval('.carousel-slide.is-current', (e) => e.getBoundingClientRect().bottom);
  check('the picker leaves the whole artwork in view', await page.$eval('app-color-dialog dialog', (d, y) => d.getBoundingClientRect().top >= y && d.getBoundingClientRect().bottom <= innerHeight + 1, artBottom));
  await page.mouse.click(areaBox.x + areaBox.w * 0.8, areaBox.y + areaBox.h * 0.3);
  await sleep(150);
  const picked = await pickerShown();
  await page.mouse.move(areaBox.x + areaBox.w / 2, areaBox.y + areaBox.h / 2);
  await page.mouse.down();
  await page.mouse.move(areaBox.x + areaBox.w / 2, 60, { steps: 5 });
  await page.mouse.up();
  await sleep(150);
  check('choosing a colour keeps the picker open, even if the drag ends outside', picked && (await pickerShown()));
  const hex = await page.$('input[maxlength="7"]');
  if (hex) {
    await hex.evaluate((e) => e.select());
    await hex.type('#E05A2B');
    await page.keyboard.press('Enter');
    await sleep(300);
    const red = await page.$eval('.carousel-slide.is-current canvas', (c) => {
      const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
      for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 0 && d[i] > d[i + 1] + 80) return true;
      return false;
    });
    check('custom HEX colours the artwork', red);
  }
  await page.mouse.click(195, 40);
  await sleep(300);
  const pickerGone = !(await pickerShown());
  radios = await page.$$('[role="radiogroup"] [role="radio"]');
  const toneChosen = await tone();
  await radios[0].click();
  await sleep(150);
  const orange = 'rgb(224, 90, 43)';
  check('the wheel shows the chosen colour in its middle and keeps it for later', radios.length === 4 && toneBefore === 'false none' && toneChosen === `true ${orange}` && (await tone()) === `false ${orange}`, [toneBefore, toneChosen, await tone()].join(' | '));
  await page.click(anyColour);
  await sleep(300);
  const keptHex = await page.$eval('input[maxlength="7"]', (e) => e.value);
  await page.click('app-color-dialog dialog[open] button');
  await sleep(300);
  check('a click outside, or its button, closes the picker and keeps the colour', pickerGone && !(await pickerShown()) && keptHex === '#E05A2B' && (await tone()) === `true ${orange}` && (await page.$eval(anyColour, (b) => b === document.activeElement)), keptHex);
  const range = '#opacity-slider';
  await open('opacity');
  await page.$eval(range, (r) => { r.value = '0'; r.dispatchEvent(new Event('input', { bubbles: true })); });
  await sleep(200);
  check('opacity 0 blocks export with a note', /transparent/.test(await text('app-export-bar [role="status"]')) && (await page.$eval('app-export-bar > button', (b) => b.disabled)));
  await page.$eval(range, (r) => { r.value = '100'; r.dispatchEvent(new Event('input', { bubbles: true })); });
  await closePanel();
  await sleep(200);

  // 6. One screen
  check('only the templates and the colour open a window', (await page.$$eval('main [aria-haspopup="dialog"]', (all) => all.map((b) => b.getAttribute('aria-label') || b.textContent.trim()))).join() === 'See all,Custom color: #E05A2B');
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
  await setInput('distance', '12,5');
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
  // The editor fits whole: nothing outside the screen, over something else or cut short.
  const tight = [];
  for (const lang of ['en', 'es', 'ca']) {
    await page.evaluate((l) => localStorage.setItem('proof-lang', l), lang);
    await go();
    // The longest values, whatever today is: a half marathon, over an hour, on a Wednesday.
    await setInput('distance', '21.0975');
    await setInput('time', '1:55:30');
    await open('weekday');
    await page.click('.dock-day:nth-child(3)');
    await closePanel();
    for (const [width, height] of [[1920, 1063], [1440, 900], [1280, 720], [1024, 700], [820, 1180], [768, 1024], [700, 900], [844, 390], [390, 844], [360, 640], [320, 568]]) {
      await page.setViewport({ width, height });
      await sleep(200);
      // With the custom colour chosen.
      if (!(await page.$('.dock-tone[aria-pressed="true"]'))) {
        await page.click('.dock-tone');
        await page.waitForSelector('input[maxlength="7"]');
        await page.$eval('input[maxlength="7"]', (e) => { e.value = '#E05A2B'; e.dispatchEvent(new Event('input', { bubbles: true })); });
        await page.keyboard.press('Escape');
        await sleep(150);
      }
      const bad = await page.evaluate(() => {
        const box = (e) => e.getBoundingClientRect();
        const found = [...document.querySelectorAll('.dock-chip > :is(small, b)')].filter((e) => e.scrollWidth > e.clientWidth).map((e) => e.textContent.trim());
        const all = [...document.querySelectorAll('.dock-chip, .color-dot, .dock-opacity, app-export-bar > button, .carousel-bar button')];
        if (all.some((e) => box(e).left < 0 || box(e).right > innerWidth || box(e).bottom > innerHeight)) found.push('off screen');
        if (all.some((a, i) => all.slice(i + 1).some((b) => box(a).right - box(b).left > 0.5 && box(b).right - box(a).left > 0.5 && box(a).bottom - box(b).top > 0.5 && box(b).bottom - box(a).top > 0.5))) found.push('overlap');
        const note = document.querySelector('app-export-bar [role="status"]');
        const button = box(document.querySelector('app-export-bar > button'));
        if (getComputedStyle(note).clipPath === 'none' && ((box(note).bottom > button.top && box(note).top < button.bottom) || box(note).height > 20 || box(note).bottom > innerHeight)) found.push('note');
        if (box(document.querySelector('.carousel-slide.is-current')).height < 170) found.push('small artwork');
        return found;
      });
      tight.push(...bad.map((b) => `${lang} ${width}×${height}: ${b}`));
    }
  }
  await page.evaluate(() => localStorage.setItem('proof-lang', 'en'));
  check('the editor fits whole in every language and size', tight.length === 0, tight.join(', '));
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
