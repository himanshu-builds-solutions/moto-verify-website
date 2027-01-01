/* Small helpers that all the other files use. */
window.MV = (() => {
  'use strict';

  const $ = (q, r = document) => r.querySelector(q);
  const $$ = (q, r = document) => [...r.querySelectorAll(q)];
  const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
  const ease = (t) => t * t * (3 - 2 * t); // a soft start and a soft end
  const calm = document.documentElement.classList.contains('calm');
  const mouse = matchMedia('(hover: hover) and (pointer: fine)');

  /** Calls run() once, as soon as this part of the element is on the screen */
  const seen = (el, part, run) => {
    if (!('IntersectionObserver' in window)) return run();
    const o = new IntersectionObserver((l) => {
      if (l.some((x) => x.isIntersecting)) { o.disconnect(); run(); }
    }, { threshold: part });
    return o.observe(el);
  };

  /** Tells every time when the element comes near the screen, and when it goes */
  const near = (el, margin, say) => {
    if (!('IntersectionObserver' in window)) return say(true);
    return new IntersectionObserver((l) => say(l[l.length - 1].isIntersecting), { rootMargin: margin }).observe(el);
  };

  /** Runs frame(t, k) for every picture the screen shows, as long as the element is near.
      k is the time since the last one, in sixtieths of a second. */
  const loop = (el, margin, frame) => {
    let on = false, last = 0;
    const step = (t) => {
      if (!on) return;
      const k = clamp((t - (last || t)) / 16.7, 0, 3.5);
      last = t;
      frame(t, k);
      requestAnimationFrame(step);
    };
    near(el, margin, (is) => {
      if (is && !on) { on = true; last = 0; requestAnimationFrame(step); } else if (!is) on = false;
    });
  };

  /* ---------- pictures
     Many small pictures travel together in one file (".bin"). It begins with the eight letters "MVPACK1\n",
     then the pictures follow one after the other. Each is ready to use as soon as it has arrived.
     When the page is opened from a folder (not from the internet) the browser may not read such files,
     so they come from "local-preview/pictures.js" next to the website folder. */
  const local = location.protocol === 'file:';
  const small = !local && Math.min(innerWidth, innerHeight) < 600; // a phone gets smaller pictures
  const ready = !local ? Promise.resolve() : new Promise((go) => {
    const s = document.createElement('script');
    s.src = '../local-preview/pictures.js';
    s.onload = go;
    s.onerror = go;
    document.head.append(s);
  });
  const stored = (file) => {
    const s = (window.MV_LOCAL || {})[file];
    if (!s) return null;
    const t = atob(s), a = new Uint8Array(t.length);
    for (let i = 0; i < t.length; i += 1) a[i] = t.charCodeAt(i);
    return a;
  };
  const wait = (ms) => new Promise((go) => { setTimeout(go, ms); });

  const HEAD = 8;
  /** Downloads a pack. got(name, blob) is called for each picture; the promise ends when all are here. */
  const pack = async ({ file, parts }, got) => {
    await ready;
    const ends = [];
    parts.reduce((s, [, size], i) => (ends[i] = s + size), HEAD);
    const total = ends[ends.length - 1], all = new Uint8Array(total);
    let done = 0; // so many pictures have been handed over
    const hand = (have) => {
      while (done < parts.length && ends[done] <= have) {
        got(parts[done][0], new Blob([all.slice(ends[done] - parts[done][1], ends[done])], { type: 'image/webp' }));
        done += 1;
      }
    };
    const here = stored(file);
    if (here) { all.set(here); hand(total); return; }
    if (local) throw new Error('no pictures');
    for (let go = 0; ; go += 1) {
      const stop = new AbortController();
      let late = setTimeout(() => stop.abort(), 20000); // nothing for 20 seconds: try again
      try {
        const r = await fetch(file, { signal: stop.signal, cache: go ? 'reload' : 'default' }); // never a bad copy twice
        if (!r.ok) throw new Error(`${r.status}`);
        let have = 0;
        const add = (x) => { all.set(x.subarray(0, total - have), have); have += x.length; hand(Math.min(have, total)); };
        if (r.body && r.body.getReader) {
          const read = r.body.getReader();
          for (;;) {
            const x = await read.read();
            if (x.done) break;
            clearTimeout(late);
            late = setTimeout(() => stop.abort(), 20000);
            add(x.value);
          }
        } else add(new Uint8Array(await r.arrayBuffer()));
        if (have !== total) throw new Error('incomplete');
        return;
      } catch (e) {
        if (go === 3) throw e;
        await wait(1000 * 3 ** go);
      } finally {
        clearTimeout(late);
      }
    }
  };

  const image = (src) => { const i = new Image(); i.decoding = 'async'; i.src = src; return i.decode().then(() => i); };
  /** A picture ready for drawing, made from a blob, away from the page so that scrolling stays smooth */
  const bitmap = async (blob) => {
    if (window.createImageBitmap) {
      try { return await createImageBitmap(blob, { premultiplyAlpha: 'premultiply' }); } catch (e) { /* the slower way below */ }
    }
    const url = URL.createObjectURL(blob);
    try { return await image(url); } finally { URL.revokeObjectURL(url); }
  };
  /** One picture file for drawing. It must come as data, or the graphics chip may not use it. */
  const open = async (file) => {
    await ready;
    const here = stored(file);
    if (here) return bitmap(new Blob([here], { type: 'image/webp' }));
    if (local) return image(file);
    for (let go = 0; ; go += 1) {
      try {
        const r = await fetch(file, { cache: go ? 'reload' : 'default' });
        if (!r.ok) throw new Error(`${r.status}`);
        return await bitmap(await r.blob());
      } catch (e) {
        if (go === 2) throw e;
        await wait(1000 * 3 ** go);
      }
    }
  };
  const free = (b) => { if (b && b.close) b.close(); };

  /** A row of pictures from one pack, like a film. All stay in memory as small files,
      but only those around the present place are kept ready for drawing. */
  class Reel {
    constructor({ pack: p, n, around, every, change }) {
      Object.assign(this, { p, n, around, every, change, small: [], big: [], busy: [], bad: [], going: 0, at: 0, way: 1, all: false, begun: false });
    }

    begin() {
      if (!this.begun) {
        this.begun = true;
        this.end = pack(this.p, (k, blob) => { this.small[k] = blob; this.fill(); }).then(() => { this.all = true; }).catch(() => { setTimeout(() => { this.begun = false; }, 15000); }); // no connection: later again
      }
      return this.end;
    }

    /** where we are now, and in which direction we go */
    move(at, way = this.way) { this.at = at; this.way = way; this.fill(); }

    next() {
      const ok = (k) => this.small[k] && !this.big[k] && !this.busy[k] && !this.bad[k], c = Math.round(this.at);
      for (let d = 0; d <= this.around; d += 1) {
        const a = this.turn(c + d * this.way), b = this.turn(c - d * this.way);
        if (ok(a)) return a;
        if (d < this.around * 0.6 && ok(b)) return b;
      }
      for (let k = 0; k < this.n; k += this.every) if (ok(k)) return k;
      return -1;
    }

    turn(k) { return this.round ? (k + this.n) % this.n : k; }

    fill() {
      while (this.going < 4 && !this.shut) {
        const k = this.next();
        if (k < 0) return;
        this.busy[k] = true;
        this.going += 1;
        bitmap(this.small[k]).then((b) => { if (this.shut) free(b); else { this.big[k] = b; this.change(k); } }, () => { this.bad[k] = true; }).then(() => { this.busy[k] = false; this.going -= 1; this.fill(); });
      }
    }

    /** lets go of pictures that are far away */
    tidy() {
      const c = Math.round(this.at);
      this.big.forEach((b, k) => {
        const d = Math.abs(k - c), far = this.round ? Math.min(d, this.n - d) : d;
        if (b && k % this.every && far > this.around * 1.6) { free(b); this.big[k] = undefined; }
      });
    }

    /** the nearest picture that is ready, or -1 */
    near(k) {
      for (let d = 0; d < this.n; d += 1) {
        const a = this.turn(k - d), b = this.turn(k + d);
        if (this.big[a]) return a;
        if (this.big[b]) return b;
      }
      return -1;
    }

    rest() { this.shut = true; this.big.forEach(free); this.big = []; } // nobody is looking: give the memory back
    wake() { if (this.shut) { this.shut = false; this.fill(); } }
  }

  /** Is there a real graphics chip? Without one the computer has to do its work, and every picture would hold up the page. */
  const chip = (gl) => {
    let name = String(gl.getParameter(gl.RENDERER) || '');
    if (/^webkit/i.test(name)) { const more = gl.getExtension('WEBGL_debug_renderer_info'); if (more) name = String(gl.getParameter(more.UNMASKED_RENDERER_WEBGL) || ''); }
    return !/swiftshader|llvmpipe|softpipe|software|basic render/i.test(name);
  };

  /** a shader program, or null when the graphics chip can't do it */
  const program = (gl, v, f) => {
    const make = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
    const p = gl.createProgram();
    gl.attachShader(p, make(gl.VERTEX_SHADER, v));
    gl.attachShader(p, make(gl.FRAGMENT_SHADER, f));
    gl.linkProgram(p);
    return gl.getProgramParameter(p, gl.LINK_STATUS) ? p : null;
  };

  /** Every part of the page runs in here. A mistake in one part must not stop the others. */
  const part = (run) => {
    try { run(); MV.parts += 1; } catch (e) { console.error(e); }
  };

  return { $, $$, clamp, ease, calm, mouse, seen, near, loop, local, small, ready, pack, image, open, bitmap, free, Reel, chip, program, part, parts: 0, config: window.MV_CONFIG || {}, pictures: window.MV_PICTURES || {} };
})();
