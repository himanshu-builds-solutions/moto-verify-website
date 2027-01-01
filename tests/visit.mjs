// Moto Verify: visits the website in a real browser, as a phone and as a laptop, before anything goes online.
//
//   node tests/visit.mjs [folder]          (npm test does it for you; it needs Google Chrome)
//
// It scrolls through the pages, asks for a quote for a new and for a used car, asks for a call back, tries it
// with the booking server switched off, uses the checklist, and opens the menu, the guides, the privacy page
// and the "not found" page. No real request is sent.
import { chromium } from 'playwright-core';
import { fileURLToPath } from 'node:url';
import { serve } from '../tools/serve.mjs';

const folder = process.argv[2] || fileURLToPath(new URL('../website', import.meta.url));
const { url, stop } = await serve(folder);
const wrong = [];
let done = 0;
const check = (ok, message) => { done += 1; if (!ok) { wrong.push(message); console.log(`  - ${message}`); } };

const chrome = process.env.CHROME ? { executablePath: process.env.CHROME } : { channel: 'chrome' };
const browser = await chromium.launch({ ...chrome, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }).catch((e) => { console.log(`Google Chrome could not be started: ${e.message.split('\n')[0]}`); process.exit(1); });

/** Opens the page. booking: how the pretended booking server answers, "ok" or "off".
    chip: pretend that this computer has a graphics chip. Without one the page shows still pictures, so both ways get tried. */
const visit = async (name, view, booking = 'ok', chip = false, start = '') => {
  const context = await browser.newContext({ locale: 'en-IN', timezoneId: 'Asia/Calcutta', ...view }), page = await context.newPage(), sent = [];
  if (chip) await page.addInitScript(() => [WebGLRenderingContext, WebGL2RenderingContext].forEach((g) => { const ask = g.prototype.getParameter; g.prototype.getParameter = function get(what) { return what === 7937 || what === 37446 ? 'a graphics chip' : ask.call(this, what); }; }));
  page.setDefaultTimeout(20000);
  page.on('pageerror', (e) => check(false, `${name}: the page has an error: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error' && !/server responded|ERR_FAILED|GL Driver/.test(m.text())) check(false, `${name}: ${m.text().slice(0, 200)}`); });
  page.on('response', (r) => { if (r.status() >= 400 && r.url().startsWith(url) && !r.url().includes('not-here')) check(false, `${name}: missing file ${r.url().replace(url, '')}`); });
  await page.route((u) => !u.href.startsWith(url) && u.protocol.startsWith('http'), async (r) => { // nothing leaves this computer
    if (r.request().method() === 'POST') sent.push(r.request().postDataJSON());
    if (booking === 'off') return r.abort();
    return r.fulfill({ status: 200, headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'content-type' }, contentType: 'application/json', body: r.request().method() === 'POST' ? '{"ok":true,"ref":"MV-TEST22"}' : '' });
  });
  await page.goto(`${url}${start}`);
  await page.waitForFunction(() => window.MV && document.querySelector('[data-book]').dataset.ready);
  await page.evaluate(() => { document.documentElement.style.scrollBehavior = 'auto'; });
  const tap = (q) => (view.hasTouch ? page.locator(q).first().tap() : page.locator(q).first().click());
  return { page, sent, tap, close: () => context.close() };
};
const GUIDES = ['new-car-pdi-checklist', 'pdi-before-registration', 'what-is-pdi'];
const text = (page, q) => page.locator(q).first().innerText();
/** Is the page wider than the screen, or is something cut off at the side? Gives back the first three things. */
const cut = (page) => page.evaluate(() => {
  if (document.documentElement.scrollWidth > innerWidth) return ['the whole page'];
  return [...document.querySelectorAll('section, footer, .wrap, h1, h2, h3, p, li, a, button, input')].filter((e) => {
    if (e.closest('.belt, .rail, .days, [data-two], [aria-hidden="true"], [hidden], .scr, .sr, .drop')) return false; // these may
    const r = e.getBoundingClientRect();
    return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden' && (r.left < -1 || r.right > innerWidth + 1);
  }).slice(0, 3).map((e) => `${e.className || e.tagName.toLowerCase()} "${e.textContent.trim().replace(/\s+/g, ' ').slice(0, 40)}"`);
});
const fits = async (page, where) => { const c = await cut(page); check(!c.length, `${where}: sticks out at the side: ${c.join(', ')}`); };

/** Scrolls from the top of the page to the bottom */
const scroll = async (page, steps, pause) => { for (let i = 0; i <= steps; i += 1) { await page.evaluate((k) => scrollTo({ top: document.documentElement.scrollHeight * k, behavior: 'instant' }), i / steps); await page.waitForTimeout(pause); } };
const whole = (page) => page.evaluate(() => [...document.images].every((i) => !i.complete || i.naturalWidth || !i.currentSrc));

/** Goes through the form up to the last button. "car" is what a visitor types and taps. */
const ask = async ({ page, tap }, name, car) => {
  const step = (n) => `.step[data-step="${n}"]`;
  await page.evaluate(() => document.querySelector('#book').scrollIntoView());
  await tap(`[data-to="service:${car.service}"]`);
  await tap('[data-open=brand]');
  await page.locator('[data-field=brand] .menu input').fill(car.brand);
  await tap('[data-field=brand] .list button');
  await page.waitForTimeout(500);
  await page.locator('[data-field=model] .menu input').fill(car.model);
  await tap('[data-field=model] .list button');
  check(await page.locator('[data-to^="type:"][data-on=true]').count() === 1, `${name}: the body type of a ${car.brand} ${car.model} is not chosen by itself`);
  if (car.service === 'used') { await page.locator('#b-year').selectOption(car.year); await page.locator('#b-km').pressSequentially(car.km); }
  await page.waitForTimeout(2600); // the satin comes off the card
  check(await page.locator('[data-quote]').getAttribute('data-known') === 'true', `${name}: the satin stays on the card`);
  await tap(`${step(0)} [data-next]`);
  await page.waitForTimeout(500);
  await tap(`[data-to="city:${car.city}"]`);
  if (car.there) await tap(`[data-to="there:${car.there}"]`);
  if (car.soon) await tap(`[data-to="soon:${car.soon}"]`); else await page.locator('[data-days] button').nth(2).click();
  await tap(`${step(1)} [data-next]`);
  await page.waitForTimeout(500);
  await page.locator('#b-name').fill('Test Visitor');
  await page.locator('#b-mob').fill('9876543210');
  if (car.sell) await tap(`[data-to="sell:${car.sell}"]`);
  if (car.sell === 'help') await page.locator('[name=show]').check();
  await tap(`${step(2)} [type=submit]`);
  await page.locator(step(3)).waitFor({ timeout: 40000 });
  await page.waitForTimeout(400);
};
const CRETA = { service: 'new', brand: 'Hyundai', model: 'Creta', city: 'Noida', there: 'yes' };
const LATER = { service: 'new', brand: 'Audi', model: 'Q3', city: 'Delhi', there: 'no', soon: 'Next week' };
const FORD = { service: 'used', brand: 'Ford', model: 'EcoSport', year: '2018', km: '62500', city: 'Gurgaon', sell: 'help' };

const PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }, LAPTOP = { viewport: { width: 1366, height: 768 } };
for (const [name, view] of [['phone', PHONE], ['laptop', LAPTOP]]) {
  console.log(name);
  const v = await visit(name, view, 'ok', name === 'phone'), { page, tap, sent } = v;
  check(await page.evaluate(() => window.MV.parts) === 4, `${name}: one of the four scripts stopped`);

  // the whole page, from the top to the bottom
  await scroll(page, 60, 120);
  await fits(page, name);
  check(await whole(page), `${name}: a picture is broken`);

  // the walk round the car: three lights at a stop
  await page.evaluate(() => { const e = document.querySelector('[data-walk]'), r = e.getBoundingClientRect(); scrollTo(0, scrollY + r.top + (1.2 / 7) * (r.height - document.querySelector('.pin').offsetHeight)); });
  await page.waitForFunction(() => document.querySelectorAll('.glow img[data-on=true]').length === 3, null, { timeout: 45000 }).catch(() => check(false, `${name}: the lights on the car don't come on`));

  // a quote for a new car, from the first tap to the last
  await ask(v, name, CRETA);
  check(/have your request/i.test(await text(page, '[data-text=doneHead]')), `${name}: the form doesn't end with "We have your request"`);
  check(/MV-TEST22/.test(await text(page, '[data-ref]')), `${name}: the request number isn't shown`);
  const b = sent[0] || {};
  check(sent.length === 1 && b.service === 'new' && b.city === 'Noida' && b.car_there === true && /^\d{4}-\d\d-\d\d$/.test(b.preferred_date) && b.mobile === '9876543210', `${name}: the booking server got something else: ${JSON.stringify(sent).slice(0, 300)}`);

  // a call back
  await page.evaluate(() => document.querySelector('[data-call]').scrollIntoView({ block: 'center' }));
  await page.locator('[data-call] input[type=tel]').first().fill('9876543210');
  await tap('[data-call] [type=submit]');
  await page.waitForTimeout(900);
  check(sent.length === 2, `${name}: "Call me back" sends nothing`);

  if (name === 'phone') { await page.evaluate(() => scrollTo(0, 0)); await page.waitForTimeout(300); await tap('[data-burger]'); check(await page.locator('#menu').isVisible(), 'phone: the menu does not open'); }
  await page.goto(`${url}privacy.html`);
  check(/privacy/i.test(await text(page, 'h1')), `${name}: the privacy page`);
  await fits(page, `${name}, privacy page`);

  // the guides, each one from the top to the bottom
  for (const guide of GUIDES) {
    await page.goto(`${url}${guide}.html`);
    await page.waitForFunction(() => window.MV && window.MV.parts === 1).catch(() => check(false, `${name}: the script of ${guide} stopped`));
    await scroll(page, 12, 80);
    await fits(page, `${name}, ${guide}`);
    check(await whole(page), `${name}: a picture on ${guide} is broken`);
  }

  // the checklist: something fine, something to fix with a note, and the list for the dealer
  await page.goto(`${url}new-car-pdi-checklist.html`);
  await tap('[data-key="chassis"] [data-to="ok"]');
  await tap('[data-key="paint"] [data-to="no"]');
  await page.locator('[data-key="paint"] .note').fill('Left rear door');
  const share = decodeURIComponent(await page.locator('[data-share]').getAttribute('href'));
  check(/1\. Paint: Left rear door/.test(share) && !/Chassis/.test(share), `${name}: the list for the dealer is wrong: ${share.slice(0, 200)}`);
  await page.reload();
  check(await page.locator('[data-key="paint"] .note').inputValue() === 'Left rear door', `${name}: the checklist forgets the marks`);
  await page.goto(`${url}pdi-before-registration.html`);
  check(/PDI/.test(decodeURIComponent(await page.locator('[data-send-text]').getAttribute('href'))), `${name}: the message for the dealer is empty`);
  const r = await page.goto(`${url}not-here/at-all`);
  check(r.status() === 404 && /isn.t here/i.test(await text(page, 'h1')), `${name}: the page for wrong addresses`);
  await v.close();

  // the page for used cars, and a quote there
  const used = await visit(`${name}, used car`, view, 'ok', false, 'used-car-inspection.html');
  check(await used.page.evaluate(() => window.MV.parts) === 2, `${name}: a script of the page for used cars stopped`);
  await scroll(used.page, 24, 100);
  await fits(used.page, `${name}, used car`);
  check(await whole(used.page), `${name}: a picture on the page for used cars is broken`);
  await ask(used, `${name}, used car`, FORD);
  const u = used.sent[0] || {};
  check(/have your request/i.test(await text(used.page, '[data-text=doneHead]')) && u.service === 'used' && u.year === 2018 && u.km === 62500 && u.sell_help === true && u.may_show === true, `${name}: the request for a used car is wrong: ${JSON.stringify(used.sent).slice(0, 400)}`);
  await used.close();

  if (name !== 'phone') continue;
  for (const [start, car, words] of [['', LATER, /wa\.me\/91\d{10}\?text=.*brand-new car.*Audi Q3.*isn't there yet \(next week\).*98765 43210/], ['used-car-inspection.html', { ...FORD, sell: 'alone' }, /wa\.me\/91\d{10}\?text=.*used car.*Ford EcoSport, SUV, 2018, 62,500 km.*I'll sell it myself/]]) { // no request may get lost
    const off = await visit(`phone, booking server off, ${car.service} car`, view, 'off', false, start);
    await ask(off, `phone, booking server off, ${car.service} car`, car);
    const link = decodeURIComponent(await off.page.locator('[data-send]').getAttribute('href')).replace(/\s/g, ' ');
    check(words.test(link), `with the booking server off, the request does not go to WhatsApp: ${link.slice(0, 400)}`);
    await off.close();
  }
}

// nothing sticks out on screens of other sizes
for (const [w, h] of [[320, 640], [360, 780], [768, 1024], [1024, 768], [1920, 1080]]) {
  const v = await visit(`${w} x ${h}`, { viewport: { width: w, height: h } });
  await fits(v.page, `${w} x ${h}`);
  for (const p of ['used-car-inspection', ...GUIDES]) { await v.page.goto(`${url}${p}.html`); await fits(v.page, `${w} x ${h}, ${p}`); }
  await v.close();
}

// only the test website says STAGE and hides from Google
for (const [where, address] of [['stage', url.replace('localhost', 'stage.localhost')], ['live', url]]) {
  const page = await browser.newPage();
  await page.goto(address, { waitUntil: 'domcontentloaded' });
  const marked = (await page.title()).startsWith('STAGE') && await page.locator('meta[name=robots][content=noindex]').count() === 1;
  check(marked === (where === 'stage'), `${where}: ${where === 'stage' ? 'the test website does not say STAGE' : 'the real website is hidden from Google'}`);
  await page.close();
}

await browser.close();
stop();
if (wrong.length) {
  console.log(`\n${wrong.length} thing${wrong.length > 1 ? 's' : ''} to put right.`);
  if (process.env.GITHUB_ACTIONS) wrong.forEach((w) => console.log(`::error::${w}`));
  process.exit(1);
}
console.log(`Visits: ${done} checks, nothing wrong.`);
