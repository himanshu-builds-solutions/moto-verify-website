/* The bar at the top, the road from the factory, the moving lists and the sample report.
   Each part runs only on a page that has it. */
MV.part(() => {
  'use strict';
  const { $, $$, clamp, ease, calm, mouse, seen, near, loop, local, config } = MV;

  /* ================================================== the bar, its menu, and the WhatsApp button */
  const bar = $('[data-bar]'), burger = $('[data-burger]'), menu = $('#menu'), wa = $('.wa');
  if (config.whatsapp) $$('[data-wa]').forEach((a) => { a.href = `https://wa.me/${config.whatsapp}?text=${encodeURIComponent('Hello Moto Verify, I have a question.')}`; });
  $$('[data-year]').forEach((e) => { e.textContent = new Date().getFullYear(); });
  if (local) $$('a[href^="./"]').forEach((a) => { a.setAttribute('href', a.getAttribute('href').replace('./', 'index.html')); }); // opened from a folder

  const drop = (on) => {
    menu.hidden = !on;
    burger.setAttribute('aria-expanded', on);
    burger.setAttribute('aria-label', on ? 'Close the menu' : 'Open the menu');
  };
  burger.addEventListener('click', () => drop(menu.hidden));
  document.addEventListener('click', (e) => { if (!menu.hidden && (!bar.contains(e.target) || e.target.closest('a'))) drop(false); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !menu.hidden) { drop(false); burger.focus(); } });
  document.addEventListener('focusin', (e) => { if (!menu.hidden && !bar.contains(e.target)) drop(false); });

  /* This runs with every picture while the visitor scrolls. So it measures nothing, and writes only what has changed. */
  let far = 1, stuck = null, part = '';
  const stick = () => {
    const s = scrollY > 24, p = clamp(scrollY / far).toFixed(3);
    if (s !== stuck) { stuck = s; bar.dataset.stuck = s; }
    if (p !== part) { part = p; bar.style.setProperty('--p', p); }
  };
  const measure = () => { far = Math.max(1, document.documentElement.scrollHeight - innerHeight); stick(); };
  /** The WhatsApp button steps aside when it would cover something to tap or to read */
  const clear = () => {
    const w = wa.getBoundingClientRect(), x = (w.left + w.right) / 2, y = (w.top + w.bottom) / 2, gap = wa.offsetWidth / 2 + 8;
    const away = `${$$('.desk, form, .go, .run, .scr, .rang, .talk, .foot').some((f) => {
      const r = f.getBoundingClientRect();
      return r.width > 0 && r.left < x + gap && r.right > x - gap && r.top < y + gap && r.bottom > y - gap;
    })}`;
    if (wa.dataset.away !== away) wa.dataset.away = away;
  };
  MV.clear = clear;
  let soon = 0; // measuring takes time: eight times a second is enough for the button
  addEventListener('scroll', () => { stick(); soon = soon || setTimeout(() => { soon = 0; clear(); }, 120); }, { passive: true });
  addEventListener('resize', () => { measure(); clear(); });
  addEventListener('load', measure);
  if ('ResizeObserver' in window) new ResizeObserver(measure).observe(document.body); // the page grows and shrinks, for example with an opened question
  measure();
  clear();

  /* ================================================== the road from the factory */
  if ($('[data-road]')) (() => {
    const box = $('[data-road]'), car = $('[data-mover]'), L = $$('[data-stop]', box), P = ['.r0', '.r1', '.r2'].map((q) => $(q, box));
    const N = 400; // the road is cut into so many steps
    let T = [], Y = [], len = 0, now = 0;
    const plan = () => {
      const r = box.getBoundingClientRect(), pt = L.map((l) => { const q = $('.pt', l).getBoundingClientRect(); return [q.left + q.width / 2 - r.left, q.top + q.height / 2 - r.top]; });
      const all = [[pt[0][0], Math.max(0, pt[0][1] - 90)], ...pt];
      let d = `M${all[0].join(' ')}`;
      for (let i = 1; i < all.length; i += 1) { const [x0, y0] = all[i - 1], [x1, y1] = all[i], m = (y0 + y1) / 2; d += `C${x0} ${m} ${x1} ${m} ${x1} ${y1}`; }
      P.forEach((p) => p.setAttribute('d', d));
      len = P[0].getTotalLength();
      T = Array.from({ length: N + 1 }, (_, i) => { const q = P[0].getPointAtLength((len * i) / N); return [q.x, q.y]; });
      Y = pt.map((q) => q[1]);
    };
    const put = (s) => { // s: how far along the road
      const i = clamp(Math.floor(s), 0, N - 1), f = s - i, a = T[i], b = T[i + 1], x = a[0] + (b[0] - a[0]) * f, y = a[1] + (b[1] - a[1]) * f, c = T[Math.max(0, i - 5)], d = T[Math.min(N, i + 6)];
      car.style.transform = `translate(${x.toFixed(2)}px,${y.toFixed(2)}px) translate(-50%,-50%) rotate(${Math.atan2(d[1] - c[1], d[0] - c[0]).toFixed(4)}rad)`;
      P[1].style.strokeDasharray = `${(len * s) / N} ${len + 100}`;
      L.forEach((l, k) => { l.dataset.past = y >= Y[k] - 24; });
    };
    const goal = () => { // the place on the road that lies in the middle of the screen
      const y = innerHeight * 0.52 - box.getBoundingClientRect().top;
      let a = 0, b = N;
      while (b - a > 0.05) { const m = (a + b) / 2, i = Math.floor(m); if (T[i][1] + (T[Math.min(N, i + 1)][1] - T[i][1]) * (m - i) < y) a = m; else b = m; }
      return a;
    };
    const again = () => { plan(); put(calm ? N : now); };
    again();
    addEventListener('resize', again);
    addEventListener('load', again);
    if (document.fonts) document.fonts.ready.then(again);
    if ('ResizeObserver' in window) { let h = 0; new ResizeObserver(() => { if (box.offsetHeight !== h) { h = box.offsetHeight; again(); } }).observe(box); }
    if (!calm) loop(box, '200px', (t, k) => { const g = goal(); if (Math.abs(g - now) > 0.02) { now += (g - now) * (1 - 0.88 ** k); put(now); } });
  })();

  /* ================================================== two lists that go round, with as many copies as the screen needs */
  if ($('[data-belt]')) (() => {
    const belt = $('[data-belt]'), hold = $('[data-hold]');
    near(belt, '1500px 0px', (is) => { if (is) $$('img', belt).forEach((i) => { i.loading = 'eager'; }); }); // moving pictures can't wait until they are seen
    near(belt, '100px 0px', (is) => { belt.dataset.far = !is; }); // what nobody sees stands still
    if (calm) $$('.row', belt).forEach((row, i) => { // they stand still and can be pushed sideways, also with the keyboard
      row.tabIndex = 0;
      row.setAttribute('role', 'region');
      row.setAttribute('aria-label', `Things we keep finding, list ${i + 1}`);
    });
    else {
      $$('.row', belt).forEach((row, i) => {
        const ul = $('ul', row);
        const set = () => {
          $$('ul + ul', row).forEach((x) => x.remove());
          const w = ul.offsetWidth + 14;
          for (let n = Math.ceil(innerWidth / w); n > 0; n -= 1) { const c = ul.cloneNode(true); c.setAttribute('aria-hidden', 'true'); row.append(c); }
          row.style.setProperty('--w', `${-w}px`);
          row.style.setProperty('--t', `${w / (i ? 30 : 38)}s`);
          row.dataset.roll = 'true';
        };
        set();
        let wide = innerWidth;
        addEventListener('resize', () => { if (innerWidth !== wide) { wide = innerWidth; set(); } });
        if (document.fonts) document.fonts.ready.then(set);
      });
      const stop = () => {
        const on = belt.dataset.stop !== 'true';
        belt.dataset.stop = on;
        hold.dataset.stop = on;
        hold.setAttribute('aria-label', on ? 'Let the lists move again' : 'Stop the moving lists');
      };
      hold.addEventListener('click', stop);
      belt.addEventListener('click', stop);
    }
  })();

  /* ================================================== the sample report */
  if (!$('.scr')) return;
  const scr = $('.scr'), score = $('.score b'), phone = $('.phone'), points = Number(score.textContent);
  const run = (ms, say, then) => { // says 0..1 for so many milliseconds; "false" stops it
    let t0 = 0;
    const step = (t) => {
      t0 = t0 || t;
      const k = clamp((t - t0) / ms);
      if (say(k) === false) return;
      if (k < 1) requestAnimationFrame(step); else if (then) then();
    };
    requestAnimationFrame(step);
  };
  if (calm) scr.dataset.live = 'true';
  else {
    let hands = false; // the visitor scrolls the report: then it no longer moves by itself
    ['pointerdown', 'wheel', 'touchstart', 'keydown', 'focus'].forEach((n) => scr.addEventListener(n, () => { hands = true; }, { passive: true }));
    score.textContent = '0.0';
    seen(scr, 0.45, () => {
      scr.dataset.live = 'true';
      run(1700, (k) => { score.textContent = (points * (1 - (1 - k) ** 3)).toFixed(1); }, () => setTimeout(() => {
        const far = scr.scrollHeight - scr.clientHeight, roll = (a, b) => (k) => { if (hands) return false; scr.scrollTop = a + (b - a) * ease(k); return true; };
        run(6500, roll(0, far), () => setTimeout(() => run(1600, roll(far, 0)), 1500));
      }, 900));
    });
    if (mouse.matches) { // the phone turns a little towards the mouse
      const box = phone.closest('.sheet');
      box.addEventListener('pointermove', (e) => { const r = box.getBoundingClientRect(); phone.style.transform = `perspective(1400px) rotateY(${(((e.clientX - r.left) / r.width - 0.7) * 16).toFixed(2)}deg) rotateX(${((0.5 - (e.clientY - r.top) / r.height) * 9).toFixed(2)}deg)`; });
      box.addEventListener('pointerleave', () => { phone.style.transform = ''; });
    }
  }
});
