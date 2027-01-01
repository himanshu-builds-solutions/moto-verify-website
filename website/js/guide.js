/* The guide pages: the menu, the checklist with its list for the dealer, and texts to copy or send.
   These pages load only this file, config.js and first.js. */
window.MV = window.MV || { parts: 0 };
try {
  (() => {
    'use strict';
    const $ = (q, r = document) => r.querySelector(q), $$ = (q, r = document) => [...r.querySelectorAll(q)], config = window.MV_CONFIG || {};
    const soft = document.documentElement.classList.contains('calm') ? 'auto' : 'smooth';

    /* ================================================== the bar, its menu, and the WhatsApp button */
    const bar = $('[data-bar]'), burger = $('[data-burger]'), menu = $('#menu'), wa = $('.wa');
    if (location.protocol === 'file:') $$('a[href^="./"]').forEach((a) => { a.setAttribute('href', a.getAttribute('href').replace('./', 'index.html')); }); // opened from a folder
    if (config.whatsapp) $$('[data-wa]').forEach((a) => { a.href = `https://wa.me/${config.whatsapp}?text=${encodeURIComponent('Hello Moto Verify, I have a question.')}`; });
    $$('[data-year]').forEach((e) => { e.textContent = new Date().getFullYear(); });
    const drop = (on) => {
      menu.hidden = !on;
      burger.setAttribute('aria-expanded', on);
      burger.setAttribute('aria-label', on ? 'Close the menu' : 'Open the menu');
    };
    burger.addEventListener('click', () => drop(menu.hidden));
    document.addEventListener('click', (e) => { if (!menu.hidden && (!bar.contains(e.target) || e.target.closest('a'))) drop(false); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !menu.hidden) { drop(false); burger.focus(); } });
    document.addEventListener('focusin', (e) => { if (!menu.hidden && !bar.contains(e.target)) drop(false); });

    /** Is any of these things on the screen where the element would cover it? */
    const over = (el, q) => {
      const w = el.getBoundingClientRect(), gap = 8;
      return $$(q).some((f) => { const r = f.getBoundingClientRect(); return r.width > 0 && r.left < w.right + gap && r.right > w.left - gap && r.top < w.bottom + gap && r.bottom > w.top - gap; });
    };
    let soon = 0, pill = null;
    const clear = () => { // the round button steps aside when it would cover something to tap or to read
      wa.dataset.away = over(wa, '.chapters, .mine, .acts, .bubble, .go, .panel, .foot');
      if (pill) pill.dataset.away = $('.mine').getBoundingClientRect().top < innerHeight * 0.75 || over(pill, '.go, .photo'); // from the list on, nobody needs it
    };
    addEventListener('scroll', () => { soon = soon || setTimeout(() => { soon = 0; clear(); }, 120); }, { passive: true });
    addEventListener('resize', clear);
    addEventListener('load', clear);

    /* ================================================== copying a text, with an answer on the button */
    const copy = async (text, button) => {
      let ok = true;
      try { await navigator.clipboard.writeText(text); } catch (e) { // older browsers
        const t = document.createElement('textarea');
        t.value = text;
        t.style.cssText = 'position:fixed;opacity:0';
        document.body.append(t);
        t.select();
        try { ok = document.execCommand('copy'); } catch (e2) { ok = false; }
        t.remove();
      }
      const say = $('span', button), old = say.dataset.old || say.textContent;
      say.dataset.old = old;
      say.textContent = ok ? 'Copied' : 'Please mark it and copy it by hand';
      clearTimeout(button.back);
      button.back = setTimeout(() => { say.textContent = old; }, 2200);
    };
    const send = (text) => `https://wa.me/?text=${encodeURIComponent(text)}`;
    $$('[data-print]').forEach((b) => b.addEventListener('click', () => print()));

    /* ================================================== the message for the dealer */
    const message = $('[data-message]');
    if (message) {
      const text = $('textarea', message), link = $('[data-send-text]', message), set = () => { link.href = send(text.value); };
      text.addEventListener('input', set);
      $('[data-copy-text]', message).addEventListener('click', (e) => copy(text.value, e.currentTarget));
      const fit = () => { text.style.height = 'auto'; text.style.height = `${text.scrollHeight + 4}px`; }; // the whole message can be seen
      text.addEventListener('input', fit);
      addEventListener('resize', fit);
      if (document.fonts) document.fonts.ready.then(fit);
      fit();
      set();
    }

    /* ================================================== the checklist */
    const list = $('[data-list]');
    if (!list) return;
    const KEY = 'mv-checklist', DAYS = 60, page = ($('link[rel=canonical]') || location).href.split('#')[0];
    const rows = $$('[data-key]', list), chapters = $$('.chap', list), rail = $('[data-rail]'), chips = $$('a', rail), mine = $('[data-mine]'), fix = $('[data-fix]'), none = $('[data-none]'), acts = $('[data-acts]'), share = $('[data-share]'), again = $('[data-clear]');
    let marks = {}; // for each row: what was marked, and the note. They stay in this browser and go nowhere.
    try { const was = JSON.parse(localStorage.getItem(KEY)); if (was && Date.now() - was.at < DAYS * 864e5) marks = was.marks || {}; else localStorage.removeItem(KEY); } catch (e) { /* no memory in this browser: the list works all the same */ }
    const keep = () => { try { localStorage.setItem(KEY, JSON.stringify({ at: Date.now(), marks })); } catch (e) { /* see above */ } };

    pill = document.createElement('a');
    pill.className = 'tofix';
    pill.href = '#list';
    pill.innerHTML = '<b></b> <span>to fix</span><span class="sr">, see your list</span>';
    const nook = document.createElement('aside');
    nook.setAttribute('aria-label', 'The way to your list');
    nook.append(pill);
    $('.pg').append(nook);

    const title = (row) => $('h3', row).textContent;
    const text = () => {
      const day = new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' });
      return [`To fix before delivery (checked on ${day})`, '', ...rows.filter((r) => (marks[r.dataset.key] || [])[0] === 'no').map((r, i) => `${i + 1}. ${title(r)}${marks[r.dataset.key][1] ? `: ${marks[r.dataset.key][1]}` : ''}`), '', `Made with the free checklist of Moto Verify: ${page}`].join('\n');
    };
    const show = () => { // the list for the dealer, the row of parts, and the number on small screens
      const bad = rows.filter((r) => (marks[r.dataset.key] || [])[0] === 'no'), any = Object.keys(marks).length > 0;
      fix.textContent = '';
      bad.forEach((r) => {
        const li = document.createElement('li'), note = marks[r.dataset.key][1];
        li.textContent = title(r);
        if (note) { const s = document.createElement('small'); s.textContent = note; li.append(s); }
        fix.append(li);
      });
      fix.hidden = !bad.length;
      acts.hidden = !bad.length;
      mine.dataset.empty = !bad.length;
      none.hidden = bad.length > 0;
      again.hidden = !any;
      share.href = send(text());
      $('b', pill).textContent = bad.length;
      pill.dataset.on = bad.length > 0;
      chapters.forEach((c, i) => {
        const m = $$('[data-key]:not([data-extra])', c).map((r) => (marks[r.dataset.key] || [])[0]), state = $$('[data-mark="no"]', c).length ? 'no' : m.every(Boolean) ? 'ok' : '', name = $('span', chips[i]).textContent;
        if (state) { chips[i].dataset.state = state; chips[i].setAttribute('aria-label', `${name}, ${state === 'ok' ? 'all fine' : 'something to fix'}`); } else { delete chips[i].dataset.state; chips[i].removeAttribute('aria-label'); }
      });
      clear();
    };

    const draw = (row) => {
      const [m, note] = marks[row.dataset.key] || [], field = $('.note', row);
      if (m) row.dataset.mark = m; else delete row.dataset.mark;
      $$('[data-to]', row).forEach((b) => b.setAttribute('aria-pressed', b.dataset.to === m));
      if (m === 'no' && !field) {
        const n = document.createElement('input');
        n.className = 'note';
        n.type = 'text';
        n.maxLength = 140;
        n.value = note || '';
        n.placeholder = 'What did you see?';
        n.autocomplete = 'off';
        n.setAttribute('aria-label', `What did you see? ${title(row)}`);
        n.enterKeyHint = 'done';
        n.addEventListener('input', () => { marks[row.dataset.key] = ['no', n.value.trim()]; keep(); show(); });
        n.addEventListener('keydown', (e) => { if (e.key === 'Enter') n.blur(); });
        row.append(n);
      } else if (m !== 'no' && field) field.remove();
    };
    rows.forEach((row) => {
      const box = $('template', list).content.firstElementChild.cloneNode(true), name = title(row);
      box.setAttribute('aria-label', name);
      $$('button', box).forEach((b) => {
        b.setAttribute('aria-label', `${b.dataset.to === 'ok' ? 'Fine' : 'To fix'}: ${name}`);
        b.addEventListener('click', () => {
          const k = row.dataset.key, was = marks[k] || [];
          if (was[0] === b.dataset.to) delete marks[k]; else marks[k] = [b.dataset.to, was[1] || '']; // a second tap takes the mark away
          draw(row);
          keep();
          show();
        });
      });
      $('h3', row).after(box);
      draw(row);
    });
    $('[data-copy-list]').addEventListener('click', (e) => copy(text(), e.currentTarget));
    let sure = 0;
    again.addEventListener('click', () => { // the second tap really does it
      if (!sure) { again.textContent = 'Tap again to delete all marks'; sure = setTimeout(() => { sure = 0; again.textContent = 'Start again'; }, 4000); return; }
      clearTimeout(sure);
      sure = 0;
      again.textContent = 'Start again';
      marks = {};
      try { localStorage.removeItem(KEY); } catch (e) { /* see above */ }
      rows.forEach(draw);
      show();
    });

    /* where am I? */
    const here = (i) => {
      chips.forEach((c, k) => { if (k === i) c.setAttribute('aria-current', 'true'); else c.removeAttribute('aria-current'); });
      const row = chips[0].parentElement;
      if (i >= 0 || list.getBoundingClientRect().top > 0) row.scrollTo({ left: i < 1 ? 0 : chips[i].offsetLeft - row.offsetLeft - 60, behavior: soft });
    };
    if ('IntersectionObserver' in window) {
      const on = chapters.map(() => false), o = new IntersectionObserver((l) => { l.forEach((x) => { on[chapters.indexOf(x.target)] = x.isIntersecting; }); here(on.lastIndexOf(true)); }, { rootMargin: '-38% 0px -61% 0px' });
      chapters.forEach((c) => o.observe(c));
    }

    /* how old is a tyre? */
    const age = $('[data-age]'), digits = $('input', age), answer = $('output', age);
    age.hidden = false;
    digits.addEventListener('input', () => {
      const v = digits.value = digits.value.replace(/\D/g, '');
      if (v.length < 4) { answer.textContent = ''; return; }
      const week = Number(v.slice(0, 2)), year = 2000 + Number(v.slice(2)), d = new Date(year, 0, 4 + (week - 1) * 7), days = (Date.now() - d) / 864e5, months = Math.floor(days / 30.4);
      if (week < 1 || week > 53) answer.textContent = 'The first two digits are the week, from 01 to 53. Please look again.';
      else if (days < -7) answer.textContent = 'That would be in the future. Please look again.';
      else answer.textContent = `Made in ${d.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}, ${months < 1 ? 'only a few weeks ago' : `${months} month${months > 1 ? 's' : ''} ago`}.${months > 11 ? ' That is long for a new car. Ask why.' : ''}`;
    });

    mine.hidden = false;
    show();
  })();
  window.MV.parts += 1;
} catch (e) { console.error(e); }
