/* The form that asks for a quote, and "Call me back". Both pages use it: a brand-new car or a used one.
   No price stands on the website: the quote goes to the customer on WhatsApp. */
MV.part(() => {
  'use strict';
  const { $, $$, clamp, calm, mouse, config, chip, program } = MV;
  if (!config.whatsapp) throw new Error('config.js is missing or has a mistake in it');
  const NEW = window.MV_CARS || {}, OLD = window.MV_CARS_USED || {}; // OLD: brands and models that one can only buy used
  const FIRST = ['Maruti Suzuki', 'Hyundai', 'Tata', 'Mahindra', 'Kia', 'Toyota', 'Honda', 'MG', 'Volkswagen', 'Skoda', 'Renault', 'Nissan', 'Ford', 'BMW', 'Mercedes-Benz', 'Audi', 'Volvo'];
  const BODY = { H: 'Hatchback', S: 'Sedan', U: 'SUV' };

  const form = $('[data-book]'), callForm = $('[data-call]');
  const fresh = { brand: '', model: '', type: '', city: '', there: '', soon: '', day: '', time: 'Morning', sell: '', step: 0, ref: '' };
  const S = { ...fresh, service: form.dataset.service === 'used' ? 'used' : 'new', call: 'Soon' };
  const used = () => S.service === 'used';
  const waiting = () => !used() && S.there === 'no'; // the new car has not reached the showroom yet
  let open = ''; // the list that is open: 'brand', 'model' or none
  let keys = false; // is the visitor using the keyboard?
  let shown = false; // has the satin been lifted?

  /** Brands and models of this kind of car. For a used car the older ones come along. */
  const models = (b) => ({ ...NEW[b], ...(used() ? OLD[b] : {}) });
  const brands = () => { const all = Object.keys(used() ? { ...NEW, ...OLD } : NEW), top = FIRST.filter((b) => all.includes(b)); return [...top, ...all.filter((b) => !top.includes(b)).sort()]; };

  /* ================================================== year and kilometres of a used car */
  const year = form.elements.year, km = form.elements.km;
  for (let y = new Date().getFullYear(); y >= 1990; y -= 1) year.add(new Option(y, y));
  const driven = () => Number(km.value.replace(/\D/g, '')) || 0;
  const withComma = (n) => n.toLocaleString('en-IN');
  year.addEventListener('change', () => { say(''); draw(); });
  km.addEventListener('input', () => { // 45000 becomes 45,000 while it is being typed
    const end = km.value.length - km.selectionEnd, n = driven();
    km.value = n ? withComma(Math.min(n, 999999)) : '';
    try { km.setSelectionRange(km.value.length - end, km.value.length - end); } catch (e) { /* nothing is marked */ }
    draw();
  });

  /* ================================================== days, always as it is in India */
  const TODAY = config.today || {};
  const india = () => new Date(Date.now() + 5.5 * 3600 * 1000); // to be read with the getUTC functions
  const iso = (n) => { const d = india(); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
  const over = (part) => india().getUTCHours() >= (part in TODAY ? TODAY[part] : 24); // too late for this part of today
  const words = (day, size) => { // "Fri 25 Dec" or "Friday 25 December"
    const [y, m, d] = String(day).split('-').map(Number);
    if (!d) return '';
    const part = (o) => new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('en-IN', { ...o, timeZone: 'UTC' });
    return `${part({ weekday: size })} ${d} ${part({ month: size })}`;
  };
  const row = $('[data-days]'), other = $('[data-other]'), date = form.elements.day, more = $('[data-more]');
  const TIMES = $$('[data-to^="time:"]').map((b) => b.dataset.to.slice(5));

  /** The next days to choose from. Today is offered only while there is time for it. */
  function days() {
    const from = TIMES.every(over) ? 1 : 0;
    if (row.dataset.from === iso(from)) return;
    row.dataset.from = iso(from);
    row.replaceChildren(...Array.from({ length: 13 }, (_, i) => {
      const v = iso(from + i), [w, d, m] = words(v, 'short').split(' '), b = document.createElement('button'), n = document.createElement('b');
      b.type = 'button';
      b.dataset.to = `day:${v}`;
      n.textContent = d;
      b.append(from + i ? w : 'Today', ' ', n, ' ', m);
      return b;
    }), more);
    date.min = iso(from);
    date.max = iso(180);
    if (S.day && S.day < date.min) S.day = '';
  }

  /* ================================================== what the page shows */
  const field = (k) => $(`[data-field="${k}"]`);
  function put(name, text) {
    $$(`[data-text="${name}"]`).forEach((e) => {
      if (e.textContent === text) return;
      e.textContent = text;
      if (e.tagName === 'DD' && text !== '–') { e.dataset.new = 'false'; void e.offsetWidth; e.dataset.new = 'true'; }
    });
  }
  const car = () => `${S.brand} ${S.model}`.trim();
  const when = () => (waiting() ? 'when the car has arrived' : `${words(S.day, 'long')}, in the ${S.time.toLowerCase()}`);
  const sum = () => `${car()}${used() ? ` from ${year.value}` : ''} in ${S.city}, ${when()}.`;

  function draw() {
    const done = S.step === 3, sent = done && !!S.ref;
    if (S.day === iso(0) && over(S.time)) S.time = TIMES.find((t) => !over(t)) || S.time;
    $$('[data-for]', form).forEach((e) => { e.hidden = e.dataset.for !== S.service; });
    $$('[data-when]', form).forEach((e) => { e.hidden = !used() && S.there !== 'yes'; });
    $('[data-soon]').hidden = !waiting();
    $('[data-yes]').hidden = S.sell !== 'help';
    put('brand', S.brand || 'Choose the brand');
    put('model', S.model || 'Choose the model');
    put('place', used() ? 'Where is the car?' : 'Showroom or yard');
    put('placeMore', used() ? 'area or street' : 'if you know it');
    form.elements.place.placeholder = used() ? 'For example Sector 62' : 'Name or area';
    put('step', sent ? 'Done' : done ? 'Almost done' : `Step ${S.step + 1} of 3`);
    put('passBrand', S.brand || (used() ? 'Your used car' : 'Your new car'));
    put('passModel', S.model || (S.brand ? 'Which model?' : 'Not chosen yet'));
    put('passWhat', used() ? 'Year and km' : 'Body');
    put('passType', (used() ? [year.value, driven() && `${withComma(driven())} km`].filter(Boolean).join(', ') : S.type) || '–');
    put('passCity', S.city || '–');
    put('passDay', waiting() ? 'When it arrives' : words(S.day, 'short') || '–');
    put('passTime', S.step > 0 && S.day && !waiting() ? S.time : '–');
    if (done) {
      const to = spaced(mobile(form.elements.mobile.value));
      put('sum', sum());
      $('[data-tick]', form).dataset.wait = !sent;
      put('doneHead', sent ? 'We have your request.' : 'One last tap');
      put('doneNext', sent ? `We'll send your quote on WhatsApp to ${to}${config.answer ? `, ${config.answer}` : ''}.` : 'Your request is written and ready. Send it to us on WhatsApp, and your quote comes back in the same chat.');
      put('doneSend', sent ? 'Open our chat on WhatsApp' : 'Send on WhatsApp');
      put('ref', S.ref);
      $('[data-ref]').hidden = !sent;
      $('[data-send]').href = whatsapp(sent ? `Hello Moto Verify, this is my request ${S.ref}. Please send me a quote.` : 'Hello Moto Verify, please send me a quote.', request());
      $('[data-send]').className = `btn big ${sent ? 'two' : 'green'}`;
      $('[data-again]').hidden = !sent;
      $('[data-change]').hidden = sent;
      put('quoteHead', sent ? 'We are writing your quote' : 'Your quote comes on WhatsApp');
      put('quoteText', sent ? `It comes to ${to}` : 'As soon as you have sent your request');
    } else {
      put('quoteHead', 'Your quote comes on WhatsApp');
      put('quoteText', S.model ? `For your ${car()}` : '');
    }
    $$('[data-to]').forEach((b) => {
      const i = b.dataset.to.indexOf(':'), k = b.dataset.to.slice(0, i), v = b.dataset.to.slice(i + 1), is = S[k] === v;
      b.dataset.on = is;
      b.setAttribute('aria-pressed', is);
      if (k === 'time') b.disabled = S.day === iso(0) && over(v);
    });
    $$('.step', form).forEach((e) => { e.hidden = Number(e.dataset.step) !== S.step; });
    ['brand', 'model'].forEach((k) => { $('.pick', field(k)).dataset.set = !!S[k]; });
    year.parentElement.dataset.set = !!year.value;
    const need = [S.brand, S.model, used() ? year.value : S.type, S.city, waiting() ? S.soon : S.day, S.step > 1, sent];
    $('[data-prog]').style.width = `${Math.max(6, (need.filter(Boolean).length / need.length) * 100)}%`;
    $('[data-badge]').hidden = !sent;
    lift(!!S.model);
    if (MV.clear) MV.clear();
  }

  /* ---------- the satin on the card at the side */
  let later = 0;
  function lift(known) { // it goes up when the car is known, and comes down for the next one
    if (known === shown) return;
    const cover = $('[data-cover]'), card = $('[data-quote]');
    shown = known;
    clearTimeout(later);
    $('[data-said]').textContent = known ? 'Your quote comes on WhatsApp.' : '';
    if (!known) { cover.style.cssText = ''; cover.dataset.up = 'false'; card.dataset.known = 'false'; return; }
    later = setTimeout(() => {
      card.dataset.known = 'true';
      let real = false;
      try { real = whip(cover); } catch (e) { /* this browser can't draw the cloth: the cover slides away instead */ }
      if (real) cover.style.cssText = 'visibility:hidden;transition:none';
      cover.dataset.up = 'true';
    }, calm ? 0 : 120);
  }

  /** The satin is pulled away by its ribbon, like a cloth and not like a card */
  function whip(cover) {
    const pic = $('img', cover), desk = $('.desk');
    if (calm || !pic.complete || !pic.naturalWidth) return false;
    const b = cover.getBoundingClientRect(), k = desk.getBoundingClientRect();
    if (b.bottom < 0 || b.top > innerHeight || !b.width) return false;
    const c = document.createElement('canvas'), gl = c.getContext('webgl', { alpha: true, antialias: true });
    if (!gl || !chip(gl)) return false;
    const side = Math.min(110, Math.max(10, b.left - 4)), up = Math.max(60, b.top) + 160, W = b.width + side * 2, H = up + b.height + 150, d = Math.min(2, devicePixelRatio || 1);
    c.className = 'cloth';
    c.setAttribute('aria-hidden', 'true');
    c.style.cssText = `left:${b.left - k.left - side}px;top:${b.top - k.top - up}px;width:${W}px;height:${H}px`;
    c.width = Math.round(W * d);
    c.height = Math.round(H * d);

    // a net of points, held together by threads
    const nx = 40, ny = 12, n = (nx + 1) * (ny + 1), at = (i, j) => i * (ny + 1) + j;
    const P = new Float32Array(n * 3), Q = new Float32Array(n * 3), N = new Float32Array(n * 3), U = new Float32Array(n * 2), F = [], C = [];
    const radius = parseFloat(getComputedStyle(cover.parentElement).borderTopLeftRadius) || 0;
    const wide = pic.naturalWidth / pic.naturalHeight, box = b.width / b.height;
    for (let i = 0; i <= nx; i += 1) {
      for (let j = 0; j <= ny; j += 1) {
        const a = at(i, j);
        P.set([side + (b.width * i) / nx, up + (b.height * j) / ny, 0], a * 3);
        U.set([(b.width * i) / nx, (b.height * j) / ny], a * 2);
        if (i < nx && j < ny) F.push(a, at(i + 1, j), at(i, j + 1), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1));
        [[1, 0, 1], [0, 1, 1], [1, 1, 0.5], [1, -1, 0.5], [2, 0, 0.16], [0, 2, 0.16]].forEach(([x, y, w]) => {
          if (i + x <= nx && j + y <= ny && j + y >= 0) C.push([a * 3, at(i + x, j + y) * 3, Math.hypot((b.width * x) / nx, (b.height * y) / ny), w]);
        });
      }
    }
    Q.set(P);
    const p = program(gl,
      'attribute vec3 a,m;attribute vec2 u;uniform vec2 S;varying vec3 vn;varying vec2 l;void main(){vn=m;l=u;gl_Position=vec4(a.x/S.x*2.-1.,1.-a.y/S.y*2.,-a.z/1400.,1.);}',
      `precision highp float;uniform sampler2D T;uniform vec4 B;uniform float r;varying vec3 vn;varying vec2 l;
void main(){vec2 q=abs(l-B.xy*.5)-B.xy*.5+r;if(length(max(q,0.))>r)discard;
vec2 v=.5+(l/B.xy-.5)*B.zw;vec3 n=normalize(vn);float back=step(n.z,0.);n*=sign(n.z+1e-5);
vec3 L=vec3(-.424,-.566,.707),h=normalize(L+vec3(0.,0.,1.));
float d=clamp(max(dot(n,L),0.)/L.z,0.,1.3),s=max(pow(max(dot(n,h),0.),26.)-pow(h.z,26.),0.);
gl_FragColor=vec4(texture2D(T,v).rgb*mix(1.,.62,back)*(.34+.66*d)+vec3(.50,.66,1.)*s*.62,1.);}`);
    if (!p) return false;
    gl.useProgram(p);
    const load = (name, size, data, how) => { const x = gl.createBuffer(), l = gl.getAttribLocation(p, name); gl.bindBuffer(gl.ARRAY_BUFFER, x); gl.bufferData(gl.ARRAY_BUFFER, data, how); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, size, gl.FLOAT, false, 0, 0); return x; };
    const bp = load('a', 3, P, gl.DYNAMIC_DRAW), bn = load('m', 3, N, gl.DYNAMIC_DRAW);
    load('u', 2, U, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(F), gl.STATIC_DRAW);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, pic);
    [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]].forEach(([x, y]) => gl.texParameteri(gl.TEXTURE_2D, x, y));
    gl.uniform2f(gl.getUniformLocation(p, 'S'), W, H);
    gl.uniform4f(gl.getUniformLocation(p, 'B'), b.width, b.height, Math.min(1, box / wide), Math.min(1, wide / box));
    gl.uniform1f(gl.getUniformLocation(p, 'r'), radius);
    gl.viewport(0, 0, c.width, c.height);
    gl.enable(gl.DEPTH_TEST);

    // the hand holds the ribbon near the lower edge and lifts it up and out
    const hold = Math.round(nx * 0.65), held = [-1, 0, 1].map((x) => [at(hold + x, ny - 2) * 3, x]), from = [side + (b.width * hold) / nx, up + (b.height * (ny - 2)) / ny], far = up + b.height + b.width * 0.7, dt = 1 / 120;
    let time = 0;
    const move = () => {
      time += dt;
      const t = clamp(time / 1.45), e = t * t * (1.9 - 0.9 * t), hx = from[0] + 46 * Math.sin(t * 2.6), hy = from[1] - far * e, hz = 70 * Math.sin(Math.min(1, t * 1.7) * Math.PI * 0.5);
      for (let a = 0; a < n * 3; a += 3) {
        const x = P[a], y = P[a + 1], z = P[a + 2], wind = Math.sin(x * 0.045 + time * 9) * Math.cos(y * 0.07 + time * 6);
        P[a] += (x - Q[a]) * 0.988;
        P[a + 1] += (y - Q[a + 1]) * 0.988 + 1500 * dt * dt;
        P[a + 2] += (z - Q[a + 2]) * 0.975 + wind * 420 * dt * dt * Math.min(1, time * 4);
        Q[a] = x; Q[a + 1] = y; Q[a + 2] = z;
      }
      for (let i = 0; i < 9; i += 1) {
        for (let q = 0; q < C.length; q += 1) {
          const [a, z, len, w] = C[q], dx = P[z] - P[a], dy = P[z + 1] - P[a + 1], dz = P[z + 2] - P[a + 2], l = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6, f = ((l - len) / l) * 0.5 * w;
          P[a] += dx * f; P[a + 1] += dy * f; P[a + 2] += dz * f; P[z] -= dx * f; P[z + 1] -= dy * f; P[z + 2] -= dz * f;
        }
        held.forEach(([a, x]) => { P[a] = hx + x * 7; P[a + 1] = hy; P[a + 2] = hz; });
      }
      const floor = up + b.height + 1; // it lies on the card until it is lifted
      for (let a = 0; a < n * 3; a += 3) { if (P[a + 2] < 0 && P[a + 1] < floor) P[a + 2] = 0; if (time < 0.5 && P[a + 1] > floor) P[a + 1] = floor; }
    };
    const paint = () => {
      N.fill(0);
      for (let q = 0; q < F.length; q += 3) {
        const a = F[q] * 3, z = F[q + 1] * 3, w = F[q + 2] * 3, x1 = P[z] - P[a], y1 = P[z + 1] - P[a + 1], z1 = P[z + 2] - P[a + 2], x2 = P[w] - P[a], y2 = P[w + 1] - P[a + 1], z2 = P[w + 2] - P[a + 2], m = [y1 * z2 - z1 * y2, z1 * x2 - x1 * z2, x1 * y2 - y1 * x2];
        [a, z, w].forEach((o) => { N[o] += m[0]; N[o + 1] += m[1]; N[o + 2] += m[2]; });
      }
      gl.bindBuffer(gl.ARRAY_BUFFER, bp); gl.bufferSubData(gl.ARRAY_BUFFER, 0, P);
      gl.bindBuffer(gl.ARRAY_BUFFER, bn); gl.bufferSubData(gl.ARRAY_BUFFER, 0, N);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.drawElements(gl.TRIANGLES, F.length, gl.UNSIGNED_SHORT, 0);
    };
    paint();
    if (gl.getError()) return false;
    desk.append(c);
    let t0 = 0, last = 0, debt = 0;
    const frame = (t) => {
      t0 = t0 || t;
      debt += Math.min(0.1, (t - (last || t)) / 1000);
      last = t;
      while (debt >= dt) { debt -= dt; move(); }
      paint();
      if (time < 1.7 && t - t0 < 3000) { requestAnimationFrame(frame); return; }
      c.remove();
      const x = gl.getExtension('WEBGL_lose_context');
      if (x) x.loseContext();
    };
    requestAnimationFrame(frame);
    return true;
  }

  /* ================================================== brand and model lists */
  const flat = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9+]/g, '');
  function line(label, value) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = label;
    b.dataset.value = value;
    if (label !== value) b.dataset.own = '';
    return b;
  }
  function fill(k, q = '') {
    const typed = q.replace(/\s+/g, ' ').trim(), f = flat(typed);
    const all = k === 'brand' ? brands() : Object.keys(models(S.brand));
    const rank = (x) => (flat(x) === f ? 0 : flat(x).startsWith(f) ? 1 : 2);
    const hits = f ? all.filter((x) => flat(x).includes(f)).sort((a, b) => rank(a) - rank(b)) : typed ? [] : all;
    const rows = hits.map((x) => line(x, x));
    if (!typed) rows.push(line('Others', ''));
    else if (!hits.some((x) => flat(x) === f)) rows.push(line(`Other: ${typed}`, typed));
    $('.list', field(k)).replaceChildren(...rows);
  }
  function shut() {
    if (!open) return;
    $('.menu', field(open)).hidden = true;
    $('.pick', field(open)).setAttribute('aria-expanded', 'false');
    open = '';
  }
  function menu(k) {
    if (k === 'model' && !S.brand) k = 'brand'; // the model needs a brand first
    if (open === k) { shut(); return; }
    shut();
    open = k;
    const f = field(k), m = $('.menu', f), i = $('input', m);
    i.value = '';
    i.placeholder = `Search or type a ${k}`;
    fill(k);
    m.hidden = false;
    $('.list', m).scrollTop = 0;
    $('.pick', f).setAttribute('aria-expanded', 'true');
    if (mouse.matches || keys) i.focus({ preventScroll: true });
    see(m);
  }
  function choose(k, v) {
    if (!v) { // "Others": the visitor types the name
      const i = $('input', field(k));
      i.value = '';
      i.placeholder = `Type the ${k} name`;
      i.focus();
      return;
    }
    Object.assign(S, k === 'brand' ? { brand: v, model: '', type: '' } : { model: v, type: BODY[models(S.brand)[v]] || '' }); // the usual body of this model is chosen at once
    shut();
    say('');
    draw();
    if (k === 'brand') menu('model');
    else if (keys) ($('[data-to^="type:"][data-on="true"]') || $('[data-to^="type:"]')).focus();
  }

  /* ================================================== small helpers */
  /** Brings something into view, only if a part of it is cut off */
  function see(el) {
    const r = el.getBoundingClientRect(), h = innerHeight, top = $('[data-bar]').offsetHeight;
    if (r.top >= top && r.bottom <= h - 8) return false;
    el.scrollIntoView({ block: r.height > h - top - 20 || r.top < top ? 'start' : 'end', behavior: calm ? 'auto' : 'smooth' });
    return true;
  }
  /** The ten digits of a mobile number, or nothing. Understands +91, 0091, a leading 0 and Hindi digits. */
  const mobile = (s) => {
    const d = String(s || '').replace(/[०-९]/g, (x) => x.charCodeAt(0) - 0x966).replace(/\D/g, '').replace(/^0+(?=91\d{10}$)/, '').replace(/^(91|0)(?=\d{10}$)/, '');
    return /^[6-9]\d{9}$/.test(d) ? d : '';
  };
  const spaced = (d) => `+91 ${d.slice(0, 5)} ${d.slice(5)}`;

  /** Shows what is missing, next to where it is missing */
  function say(text, el, f = $(`.step[data-step="${S.step}"]`, form)) {
    $$('[data-bad]', f).forEach((x) => { x.removeAttribute('data-bad'); });
    $$('[aria-invalid]', f).forEach((x) => { x.removeAttribute('aria-invalid'); });
    const e = $('.err', f);
    if (e) e.textContent = text;
    if (!el || !text) return;
    const box = el.closest('.in');
    if (box) { box.dataset.bad = 'true'; el.setAttribute('aria-invalid', 'true'); }
    el.focus({ preventScroll: true });
    see(e && e.offsetHeight ? e : el);
  }
  function go(n) {
    if (n === 1) days();
    S.step = n;
    shut();
    draw();
    const h = $(`.step[data-step="${n}"] h2`, form);
    if (n || keys) h.focus({ preventScroll: true });
    see($('.desk').offsetHeight < innerHeight - 100 ? $('.desk') : form);
  }

  /* ================================================== sending */
  /** Saves a request. Gives back { ref }, or { error } to show, or null when it could not be saved. */
  async function save(data) {
    if (!config.server) return null;
    const stop = new AbortController(), late = setTimeout(() => stop.abort(), 15000);
    try {
      const r = await fetch(config.server, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data), signal: stop.signal, keepalive: true });
      const a = await r.json();
      if (r.ok && a && a.ok && a.ref) return { ref: String(a.ref) };
      return r.status === 400 && a && typeof a.error === 'string' ? { error: a.error } : null;
    } catch (e) {
      return null;
    } finally {
      clearTimeout(late);
    }
  }
  const whatsapp = (first, lines) => `https://wa.me/${config.whatsapp}?text=${encodeURIComponent([first, ...lines].join('\n'))}`;
  const request = () => { // the request in words, for WhatsApp
    const f = form.elements, place = f.place.value.replace(/\s+/g, ' ').trim();
    return [
      used() ? 'For: my used car, because I want to sell it' : 'For: a brand-new car (PDI)',
      `Car: ${car()}, ${S.type}${used() ? `, ${year.value}${driven() ? `, ${withComma(driven())} km` : ''}` : ''}`,
      `City: ${S.city}`,
      place && `${used() ? 'Place' : 'Showroom'}: ${place}`,
      waiting() ? `Day: the car isn't there yet (${S.soon === 'I don\'t know' ? 'I don\'t know when it comes' : S.soon.toLowerCase()})` : `Day: ${words(S.day, 'long')}, ${S.time.toLowerCase()}`,
      used() && `Selling: ${S.sell === 'help' ? 'please help me. You may show my car, the report and its photos to buyers' : 'I\'ll sell it myself'}`,
      `Name: ${f.name.value.replace(/\s+/g, ' ').trim()}`,
      `Mobile: ${spaced(mobile(f.mobile.value))}`,
    ].filter(Boolean);
  };
  const busy = (f, on) => { // while something is being sent nothing can be tapped twice
    const b = $('[type="submit"]', f), s = $('span', b);
    if (on) { b.dataset.was = s.textContent; s.textContent = 'Sending…'; } else if (b.dataset.was) { s.textContent = b.dataset.was; delete b.dataset.was; }
    b.setAttribute('aria-busy', on);
    $$('button, input, select', f).forEach((x) => { if (on) { if (!x.disabled) { x.disabled = true; x.dataset.held = ''; } } else if ('held' in x.dataset) { x.disabled = false; delete x.dataset.held; } });
    f.dataset.busy = on;
  };

  function next() {
    if (S.step === 0) {
      if (!S.brand) return say('Choose the brand of the car.', $('.pick', field('brand')));
      if (!S.model) return say('Choose the model of the car.', $('.pick', field('model')));
      if (!S.type) return say('Choose the body type.', $('[data-to^="type:"]'));
      if (used() && !year.value) return say('Choose the year of the car.', year);
      return go(1);
    }
    if (!S.city) return say('Choose the city where the car is.', $('[data-to^="city:"]'));
    if (!used() && !S.there) return say('Is the car at the showroom already? Choose yes or not yet.', $('[data-to^="there:"]'));
    if (waiting()) return S.soon ? go(2) : say('Choose when the car should arrive.', $('[data-to^="soon:"]'));
    days(); // the page may have been open since yesterday
    draw();
    if (!S.day) return date.value && !other.hidden ? say('Choose a day from today up to six months ahead.', date) : say('Choose the day of the check.', other.hidden ? $('button', row) : date);
    return go(2);
  }
  async function book() {
    const f = form.elements, name = f.name.value.replace(/\s+/g, ' ').trim();
    if (name.length < 2) return say('Write your name.', f.name);
    if (!mobile(f.mobile.value)) return say('Write your 10-digit WhatsApp number.', f.mobile);
    if (used() && !S.sell) return say('Choose how you want to sell the car.', $('[data-to^="sell:"]'));
    if (used() && S.sell === 'help' && !f.show.checked) return say('To help you, we have to show your car to buyers. Tick the box, or choose "I\'ll sell it myself".', f.show);
    if (!waiting() && S.day < iso(0)) { go(1); return say('Choose the day of the check.', $('button', row)); }
    say('');
    busy(form, true);
    const a = await save({
      kind: 'booking', service: S.service, name, mobile: mobile(f.mobile.value), make: S.brand, model: S.model, car_type: S.type, city: S.city, area: f.place.value.trim() || null,
      car_there: used() ? null : S.there === 'yes', arrives: waiting() ? S.soon : null, preferred_date: waiting() ? null : S.day, preferred_time: waiting() ? null : S.time,
      year: used() ? Number(year.value) : null, km: (used() && driven()) || null, sell_help: used() ? S.sell === 'help' : null, may_show: used() ? S.sell === 'help' && f.show.checked : null, topic: f.topic.value,
    });
    busy(form, false);
    if (a && a.error) return say(a.error, f.mobile);
    S.ref = a ? a.ref : '';
    go(3);
    return a ? party() : undefined;
  }
  async function call() {
    const f = callForm.elements, m = mobile(f.mobile.value), when = { Soon: 'As soon as possible' }[S.call] || S.call;
    if (!m) return say('Write your 10-digit mobile number.', f.mobile, callForm);
    say('', null, callForm);
    busy(callForm, true);
    const a = await save({ kind: 'callback', service: S.service, mobile: m, call_time: when, make: S.model ? S.brand : null, model: S.model || null, car_type: S.type || null, topic: f.topic.value });
    busy(callForm, false);
    if (a && a.error) return say(a.error, f.mobile, callForm);
    const box = $('[data-rang]'), soon = S.call === 'Soon' ? 'soon' : `in the ${S.call.toLowerCase()}`;
    $('[data-tick]', box).dataset.wait = !a;
    put('rangHead', a ? 'Thank you. We\'ll call you.' : 'One last tap');
    put('rangText', a ? `On ${spaced(m)}, ${soon}.` : `Send this to us on WhatsApp, and we'll call you ${soon}.`);
    $('[data-rangsend]', box).hidden = !!a;
    $('[data-rangsend]', box).href = whatsapp(`Hello Moto Verify, please call me ${soon}.`, [`Mobile: ${spaced(m)}`, S.model && `Car: ${S.brand} ${S.model}`].filter(Boolean));
    callForm.hidden = true;
    box.hidden = false;
    $('h3', box).focus({ preventScroll: true });
    see(box);
    return MV.clear ? MV.clear() : undefined;
  }

  /* ================================================== taps and keys */
  document.addEventListener('click', (e) => {
    const t = e.target, value = t.closest('.list [data-value]');
    if (value) { choose(open, value.dataset.value); return; }
    const opener = t.closest('[data-open]');
    if (opener) { menu(opener.dataset.open); return; }
    if (!t.closest('.menu')) shut();
    if (t.closest('[data-more]')) {
      other.hidden = false;
      date.focus();
      try { date.showPicker(); } catch (x) { /* older browsers open it with a tap on the field */ }
      return;
    }
    if (t.closest('[data-next]')) { next(); return; }
    if (t.closest('[data-back]')) { go(S.step - 1); return; }
    if (t.closest('[data-again]')) { Object.assign(S, fresh); form.reset(); other.hidden = true; go(0); return; }
    if (t.closest('[data-callagain]')) { $('[data-rang]').hidden = true; callForm.hidden = false; callForm.elements.mobile.focus(); return; }
    const wish = t.closest('[data-pick]'); // a link that leads to the form and chooses something there
    if (wish) { const [k, v] = wish.dataset.pick.split(':'); S[k] = v; draw(); return; }
    const b = t.closest('[data-to]');
    if (!b || b.disabled) return;
    const i = b.dataset.to.indexOf(':'), k = b.dataset.to.slice(0, i), v = b.dataset.to.slice(i + 1);
    if (k === 'type' && !S.model) { say(S.brand ? 'Choose the model first.' : 'Choose the brand first.', $('.pick', field(S.brand ? 'model' : 'brand'))); return; }
    S[k] = v;
    if (k === 'day') { other.hidden = true; date.value = ''; }
    if (k !== 'call') say('');
    draw();
  });
  document.addEventListener('pointerdown', () => { keys = false; }, true);
  document.addEventListener('keydown', (e) => {
    keys = true;
    if (!open) return;
    const f = field(open), m = $('.menu', f);
    if (e.key === 'Escape') { shut(); $('.pick', f).focus(); return; }
    if (!m.contains(e.target)) return;
    const rows = $$('.list button', m), at = rows.indexOf(e.target);
    if (e.key === 'ArrowDown') { e.preventDefault(); (rows[at + 1] || rows[0]).focus(); }
    if (e.key === 'ArrowUp') { e.preventDefault(); (at > 0 ? rows[at - 1] : $('input', m)).focus(); }
    if (e.key === 'Enter' && e.target.matches('input')) { e.preventDefault(); if (e.target.value.trim()) choose(open, rows[0].dataset.value); }
  });
  document.addEventListener('focusin', (e) => { if (open && !field(open).contains(e.target)) shut(); });
  document.addEventListener('input', (e) => {
    if (e.target.closest('.menu')) { fill(open, e.target.value); return; }
    if (e.target === date) { S.day = date.value >= date.min && date.value <= date.max ? date.value : ''; draw(); }
    if (form.contains(e.target)) say('');
    if (callForm.contains(e.target)) say('', null, callForm);
  });
  document.addEventListener('change', (e) => { // "+919876543210" becomes "98765 43210", because +91 already stands in front
    const d = e.target.name === 'mobile' && mobile(e.target.value);
    if (d) e.target.value = `${d.slice(0, 5)} ${d.slice(5)}`;
  });
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    if (form.dataset.busy === 'true') return;
    if (S.step < 2) next(); else if (S.step === 2) book();
  });
  callForm.addEventListener('submit', (e) => {
    e.preventDefault();
    if (callForm.dataset.busy !== 'true') call();
  });
  document.addEventListener('visibilitychange', () => { if (!document.hidden && S.step < 3) { days(); draw(); } });

  /* ================================================== ribbon pieces when the request is on its way */
  function party() {
    if (calm) return;
    const c = document.createElement('canvas'), x = c.getContext('2d'), d = Math.min(2, devicePixelRatio || 1), W = innerWidth, H = innerHeight, box = $('.desk').getBoundingClientRect();
    if (!x) return;
    c.className = 'fly';
    c.setAttribute('aria-hidden', 'true');
    c.width = W * d;
    c.height = H * d;
    document.body.append(c);
    const col = ['#F59E0B', '#FFC44D', '#FFE09A', '#1D4ED8', '#93B4FF', '#D97706'], any = (a, b) => a + Math.random() * (b - a);
    const P = Array.from({ length: Math.min(170, Math.round(W / 6)) }, () => ({ x: box.left + box.width * any(0.2, 0.8), y: clamp(box.top + box.height * 0.35, 120, H), u: any(-6.5, 6.5), v: any(-18, -7), w: any(6, 13), l: any(13, 29), a: any(0, 6), s: any(-0.15, 0.15), f: any(0, 6), c: col[Math.floor(any(0, col.length))] }));
    const t0 = performance.now();
    let last = t0, age = 0;
    const step = (t) => {
      const k = clamp((t - last) / 16.7, 0, 2.4);
      last = t;
      age += k;
      x.setTransform(d, 0, 0, d, 0, 0);
      x.clearRect(0, 0, W, H);
      x.globalAlpha = clamp((190 - age) / 50);
      P.forEach((p) => {
        p.v += 0.24 * k; p.u *= 0.985 ** k; p.v *= 0.985 ** k; p.x += p.u * k + Math.sin(p.f + age * 0.07) * 0.8 * k; p.y += p.v * k; p.a += p.s * k; p.f += 0.13 * k;
        x.save();
        x.translate(p.x, p.y);
        x.rotate(p.a);
        x.scale(1, Math.cos(p.f) * 0.85 + 0.15);
        x.fillStyle = p.c;
        x.fillRect(-p.w / 2, -p.l / 2, p.w, p.l);
        x.restore();
      });
      if (age < 190 && t - t0 < 5000) requestAnimationFrame(step); else c.remove();
    };
    requestAnimationFrame(step);
  }

  days();
  draw();
  form.dataset.ready = 'true';
});
