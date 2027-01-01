/* The first screen: the cover comes off the new car while the visitor scrolls.

   At the bottom lies a picture of the open car. Above it lie pictures of the satin, one for every
   bit of scrolling. The words stand in between, so the satin really passes in front of them and
   leaves new ones behind. */
MV.part(() => {
  'use strict';
  const { $, $$, clamp, ease, calm, mouse, small, near, loop, pack, bitmap, open, free, Reel, chip, program, pictures } = MV;
  const sec = $('[data-gift]'), scene = $('[data-scene]'), film = $('[data-film]'), lamp = $('[data-light]'), one = $('[data-one]'), two = $('[data-two]'), pull = $('[data-pull]'), mark = $('[data-mark]'), bare = $('.bare', scene), views = $$('.view', scene);
  const M = pictures.film, L = pictures.light, x = film.getContext('2d');

  if (calm || !M || !x) { // no movement wanted: first the covered car, then the open one below it
    document.documentElement.classList.add('calm');
    const s = document.createElement('section'), box = document.createElement('div');
    s.className = 'bared';
    box.className = 'wrap';
    two.removeAttribute('data-two');
    $('[data-look]', two).remove();
    $('[data-got]', two).remove();
    box.append(two);
    s.append(bare, box);
    sec.after(s);
    return;
  }

  const n = M.n, A = 0.012, Z = 0.76; // the satin moves between these two parts of the way
  scene.dataset.now = 'cover';
  let ready = !bare.decode; // the picture of the open car has to be ready before the cover moves
  const wrapt = $('.wrapt', scene), laid = () => { scene.dataset.laid = 'true'; }; // once the covered car is there, the open one may lie ready right behind it
  if (!ready) {
    (wrapt.decode ? wrapt.decode() : Promise.resolve()).then(laid, () => {});
    bare.decode().catch(() => {}).then(() => { ready = true; });
  }

  /* ================================================== the words */
  const cut = (el) => [...el.childNodes].forEach((q) => { // every word becomes a box of its own
    if (q.nodeType === 1) { cut(q); return; }
    const all = document.createDocumentFragment();
    q.textContent.split(/(\s+)/).forEach((w) => {
      if (!w) return;
      if (/^\s/.test(w)) { all.append(' '); return; }
      const s = document.createElement('span');
      s.className = 'w';
      s.textContent = w;
      all.append(s);
    });
    q.replaceWith(all);
  });
  if (!mouse.matches) $('[data-look]').textContent = 'There is one scratch on this car. Slide a finger across it to move the light, and find it.';
  [one, two].forEach((b) => $$('h1,h2,p:not(.got)', b).forEach(cut));
  const parts = (el) => $$('.w,.btn,.chips3 li,.also', el).map((e) => ({ e, at: 0, k: -1, tap: e.className !== 'w' })), U1 = parts(one), U2 = parts(two);
  const spot = (el) => { let a = el.offsetWidth / 2, b = el.offsetHeight / 2; for (let q = el; q && q !== scene; q = q.offsetParent) { a += q.offsetLeft; b += q.offsetTop; } return [a, b]; };
  const go1 = $$('.go,.also', one), go2 = $$('.go', two), got = $('[data-got]');
  let last1 = 0, first2 = n, gotK = -1, shut1 = null, shut2 = null;
  const plan = () => { // when the satin reaches a word, and when it has passed it
    const v = film.parentElement, w = v.offsetWidth, h = v.offsetHeight, l = v.offsetLeft, t = v.offsetTop, wide = getComputedStyle(v).zIndex === '2';
    [[U1, M.in, 0.34, 0.48], [U2, M.out, 0.62, 0.80]].forEach(([U, T, a, b]) => U.forEach((u, i) => {
      const [px, py] = spot(u.e), gx = ((px - l) / w) * M.gx - 0.5, gy = ((py - t) / h) * M.gy - 0.5;
      if (wide && px < l + w * 0.47) u.at = T[clamp(Math.round(gy), 0, M.gy - 1) * M.gx + clamp(Math.round(gx), 0, M.gx - 1)];
      else u.at = (a + ((b - a) * i) / U.length) * n;
      u.at = Math.min(u.at, n - 8); // everything has to be there when the satin has gone
      u.k = -1;
    }));
    last1 = Math.max(...U1.map((u) => u.at));
    first2 = Math.min(...U2.map((u) => u.at));
  };
  const say = (f) => {
    const set = (u, k, up) => {
      if (k === u.k) return;
      u.k = k;
      u.e.style.opacity = k;
      if (u.tap) u.e.style.visibility = k ? '' : 'hidden';
      if (up) u.e.style.transform = k < 1 ? `translateY(${((1 - k) * 18).toFixed(1)}px)` : '';
    };
    U1.forEach((u) => set(u, 1 - clamp((f - u.at + 1.5) / 4), false));
    U2.forEach((u) => set(u, clamp((f - u.at - 0.5) / 5), true));
    const k = clamp((f - n + 8) / 5); // the answer about the scratch goes with the other words when the visitor scrolls back
    if (k !== gotK) { gotK = k; got.style.opacity = k; got.style.visibility = k ? '' : 'hidden'; }
    const a = f > last1 + 2, b = f < first2 + 1; // the words stay readable for screen readers, only the buttons go
    if (a !== shut1) { shut1 = a; go1.forEach((e) => { e.inert = a; }); one.style.pointerEvents = a ? 'none' : ''; }
    if (b !== shut2) { shut2 = b; go2.forEach((e) => { e.inert = b; }); two.style.pointerEvents = b ? 'none' : ''; }
  };

  /* ================================================== the satin */
  let cur = 0, goal0 = 0, way = 1, drawn = '', k0 = 1; // k0: how many points of the canvas make one point of the film
  const reel = new Reel({ pack: small ? M.S : M.L, n, around: small ? 16 : 26, every: 6, change: () => { drawn = ''; } });
  const put = (k) => { const b = M.box[k]; if (b && reel.big[k]) x.drawImage(reel.big[k], b[0], b[1], b[2], b[3]); };
  const show = (f) => {
    const i = Math.min(n - 1, Math.floor(f)), j = Math.min(n - 1, i + 1), m = ease(clamp((f - i - 0.15) / 0.7)), a = M.box[i] ? reel.near(i) : i, b = M.box[j] ? reel.near(j) : j, key = `${a}|${b}|${m.toFixed(2)}`;
    if (key === drawn || a < 0) return;
    drawn = key;
    x.setTransform(k0, 0, 0, k0, 0, 0);
    x.globalCompositeOperation = 'source-over';
    x.globalAlpha = 1;
    x.clearRect(0, 0, M.w, M.h);
    if (a === b || m < 0.02) put(a);
    else if (m > 0.98) put(b);
    else { x.globalAlpha = 1 - m; put(a); x.globalCompositeOperation = 'lighter'; x.globalAlpha = m; put(b); }
  };

  /* ================================================== the lamp
     One picture per lamp, added up like real light, so the light can stand anywhere */
  const lamps = 11, REST = L.rest, FIND = L.find;
  const lit = (() => {
    const gl = lamp.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'low-power' });
    if (!gl || !chip(gl)) return null; // the still pictures stay
    const N = 13, p = program(gl, '#version 300 es\nin vec2 a;out vec2 v;void main(){v=vec2(a.x*.5+.5,.5-a.y*.5);gl_Position=vec4(a,0.,1.);}', `#version 300 es
precision highp float;precision highp sampler2DArray;
uniform sampler2DArray T;uniform sampler2D D;uniform vec3 R;uniform vec2 U;uniform float W[${N}];uniform float M[${N}];in vec2 v;out vec4 o;
float deep(vec2 p){return texture(D,vec2(p.x,min(p.y,.996)*.5)).r;}
void main(){vec2 p=v;for(int i=0;i<4;i++)p.x=v.x-R.z*mix(R.x,R.y,deep(p));float m=texture(D,vec2(p.x,.5+max(p.y,.004)*.5)).r;
vec3 c=vec3(0.);for(int i=0;i<${N};i++){if(W[i]>.0005)c+=pow(texture(T,vec3(p,float(i))).rgb,vec3(2.2))*M[i]*W[i]*(i==0?1.-U.x*m:1.+U.y*m);}
float l=dot(c,vec3(.2126,.7152,.0722));c=max(vec3(l)+(c-l)*1.10,0.);c=1.-exp(-pow(c,vec3(1.3))*2.4);
c=mix(12.92*c,1.055*pow(max(c,vec3(1e-6)),vec3(.41667))-.055,step(.0031308,c));
c+=(fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-.5)/255.;o=vec4(c,1.);}`);
    if (!p) return null;
    gl.useProgram(p);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const a = gl.getAttribLocation(p, 'a'), u = (q) => gl.getUniformLocation(p, q), uW = u('W'), uM = u('M'), uR = u('R'), uU = u('U'), W = new Float32Array(N), sets = {};
    gl.enableVertexAttribArray(a);
    gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
    gl.uniform1i(u('D'), 1);
    const soft = (t) => [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]].forEach(([k, v]) => gl.texParameteri(t, k, v));
    const w = small ? 1100 : 1760, h = small ? 563 : 900, pause = () => new Promise((go) => { requestAnimationFrame(go); });

    const bring = (name) => { // the pictures of one car, sent to the graphics chip one by one
      if (sets[name]) return;
      const q = L[name], s = { ok: false, max: new Float32Array(N), far: q.far };
      s.max.set(q.max);
      sets[name] = s;
      s.t = gl.createTexture();
      s.d = gl.createTexture();
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D_ARRAY, s.t);
      gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 1, gl.RGBA8, w, h, N);
      soft(gl.TEXTURE_2D_ARRAY);
      const wait = [];
      let chain = Promise.resolve();
      const send = (k, blob) => {
        chain = chain.then(() => bitmap(blob)).then((i) => {
          gl.activeTexture(gl.TEXTURE0);
          gl.bindTexture(gl.TEXTURE_2D_ARRAY, s.t);
          gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, k, w, h, 1, gl.RGBA, gl.UNSIGNED_BYTE, i);
          free(i);
          return pause();
        });
        chain.catch(() => {});
        wait.push(chain);
      };
      Promise.all([pack(small ? q.S : q.L, send), open(q.depth)]).then(([, d]) => {
        gl.activeTexture(gl.TEXTURE1);
        gl.bindTexture(gl.TEXTURE_2D, s.d);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, d);
        soft(gl.TEXTURE_2D);
        return Promise.all(wait);
      }).then(() => { s.ok = !gl.isContextLost(); }).catch(() => {}); // without them the still picture stays
    };
    const size = () => { const r = lamp.parentElement.offsetWidth, k = clamp((r / w) * Math.min(2, devicePixelRatio || 1), 0.4, 1); if (Math.abs(lamp.width - w * k) > 2) { lamp.width = Math.round(w * k); lamp.height = Math.round(h * k); } };
    const paint = (name, at, side, led, mood) => { // at: where the lamp stands; mood: how much of the room's own light is turned down on the car
      const s = sets[name];
      if (!s || !s.ok) return false;
      gl.activeTexture(gl.TEXTURE1); // the other car may still be on its way in, so both are named every time
      gl.bindTexture(gl.TEXTURE_2D, s.d);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D_ARRAY, s.t);
      gl.uniform1fv(uM, s.max);
      W.fill(0);
      W[0] = 1;
      W[12] = led;
      const i = Math.floor(at), f = at - i;
      [(1 - f) ** 3 / 6, (3 * f ** 3 - 6 * f * f + 4) / 6, (-3 * f ** 3 + 3 * f * f + 3 * f + 1) / 6, f ** 3 / 6].forEach((v, j) => { W[clamp(i - 1 + j, 0, lamps - 1) + 1] += v; });
      gl.uniform1fv(uW, W);
      gl.uniform3f(uR, s.far[0], s.far[1], side * 0.42);
      gl.uniform2f(uU, mood * 0.62, mood * (name === 'open' ? 1 : 0.5));
      gl.viewport(0, 0, lamp.width, lamp.height);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      return true;
    };
    lamp.addEventListener('webglcontextlost', () => { scene.dataset.lit = ''; Object.values(sets).forEach((s) => { s.ok = false; }); }); // the still pictures are underneath
    return { bring, paint, size };
  })();

  /* ================================================== moving it all */
  let at = 0, want = REST, side = 0, hand = 0, moved = 0, came = 0, lately = 0, done = false, sure = 0, nudge = 0, hops = 0, e0 = '', g0 = '', s0 = '', mood = 1;
  const t00 = performance.now();
  const found = (self) => {
    if (done) return;
    done = true;
    mark.dataset.found = 'true';
    if (!self) $('b', got).textContent = 'Did you see it? Right rear door.';
    $('[data-look]').hidden = true;
    got.hidden = false;
  };
  const move = (e) => { const r = scene.getBoundingClientRect(); hand = performance.now(); want = clamp((e.clientX - r.left) / r.width) * (lamps - 1); };
  scene.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse' || e.buttons) move(e); });
  scene.addEventListener('pointerdown', move);

  let ride = 0; // a tap on the button plays the whole opening, slowly enough to enjoy it
  pull.addEventListener('click', () => {
    const y0 = scrollY, y1 = y0 + sec.getBoundingClientRect().top + (sec.offsetHeight - scene.offsetHeight) * (Z + 0.04), t0 = performance.now(), mine = ride = t0, a = 0.12;
    const even = (k) => (k < a ? (k * k) / (2 * a) : k > 1 - a ? 1 - a - ((1 - k) ** 2) / (2 * a) : k - a / 2) / (1 - a); // a soft start, an even way, a soft end
    const go = (t) => {
      if (ride !== mine) return;
      const k = clamp((t - t0) / 4800);
      scrollTo({ top: y0 + (y1 - y0) * even(k), behavior: 'instant' });
      if (k < 1) requestAnimationFrame(go); else ride = 0;
    };
    requestAnimationFrame(go);
  });
  ['wheel', 'touchstart', 'keydown', 'pointerdown'].forEach((q) => addEventListener(q, (e) => { if (!pull.contains(e.target)) ride = 0; }, { passive: true }));

  const frame = (t, k) => {
    const r = sec.getBoundingClientRect(), p = clamp(-r.top / Math.max(1, r.height - scene.offsetHeight));
    let goal = clamp((p - A) / (Z - A)) * (n - 1);
    if (goal !== goal0) { way = goal > goal0 ? 1 : -1; goal0 = goal; moved = t; }
    if (p <= A && hops < 3 && t - t00 > 4500 && t - Math.max(moved, hand, nudge) > (nudge ? 9000 : 2500) && reel.big[9]) { nudge = t; hops += 1; }
    const hint = p <= A && nudge > 0 && t - nudge < 2300; // now and then the bow lifts a little: it wants to be opened
    if (hint) goal = 9 * Math.sin(Math.PI * clamp((t - nudge - 600) / 1500)) ** 2;
    else if (t - moved > 150) goal = Math.round(goal); // standing still: one clear picture, not two mixed ones
    cur += (goal - cur) * (1 - 0.80 ** k);
    if (Math.abs(goal - cur) < 0.01) cur = goal;
    if (t - t00 > 700 || p > 0) reel.begin();
    reel.move(cur, way);
    let now = cur < 0.35 ? 'cover' : cur > n - 1.35 ? 'open' : 'film';
    if (now === 'film') { // while the film is still on its way, one of the two still pictures stands in
      const a = reel.near(Math.round(cur));
      if (a < 0 || Math.abs(a - cur) > 10) now = cur < n * 0.6 ? 'cover' : 'open';
    }
    if (!ready) now = 'cover';
    if (scene.dataset.now !== now) { if (now === 'open') came = t; scene.dataset.now = now; }
    if (now === 'film' || drawn === '') { show(cur); if (t - lately > 400) { lately = t; reel.tidy(); } }
    say(cur);
    const e1 = ease(cur / (n - 1)).toFixed(4);
    if (e1 !== e0) { e0 = e1; views.forEach((v) => v.style.setProperty('--e', e1)); }
    const off = `${p > 0.02}`;
    if (pull.dataset.off !== off) pull.dataset.off = off;

    if (lit) {
      if (t - t00 > 400) lit.bring('cover');
      if (p > 0.10 || t - t00 > 3500) lit.bring('open');
      if (now !== 'film') {
        const quiet = t - hand > 2600, still = hint || (goal > 0.2 && goal < n - 1.2), fast = hint ? 0.90 : 0.75, s = t - came;
        let w = want;
        if (still || (now === 'open' && s < 900)) w = REST; // the lamp stands where it stood while the film was made
        else if (quiet && t - t00 > 2400) w = (lamps - 1) * (0.46 + 0.42 * Math.sin(s / 2600 - 1.0));
        if (now === 'open') w = Math.max(1.8, w);
        at += (w - at) * (1 - (still ? fast : 0.93) ** k);
        const dusk = still || (now === 'open' && s < 700) ? 0 : 1;
        mood += (dusk - mood) * (1 - (dusk ? 0.955 : fast) ** k);
        side += ((still || w === REST ? 0 : (w / (lamps - 1)) * 2 - 1) - side) * (1 - (still ? fast : 0.95) ** k);
        const led = now === 'open' ? (s < 130 ? 1.3 : s < 240 ? 0.1 : s < 420 ? 1.2 : 0.62 + 0.4 * Math.exp((420 - s) / 500)) : 0; // the headlights blink hello
        const l = lit.paint(now, at, side, led, mood) ? now : '';
        if (scene.dataset.lit !== l) scene.dataset.lit = l;
      } else { at = REST; side = 0; mood = 0; }
    } else if (now === 'open') at += ((t - hand > 2600 ? (lamps - 1) * (0.5 + 0.45 * Math.sin(t / 2600)) : want) - at) * (1 - 0.93 ** k);

    if (now === 'open') { // the scratch shows only when the light falls on it from the right side
      const g = Math.exp(-(((at - FIND) / 0.8) ** 2)) * clamp((t - came - 500) / 700);
      const g1 = g.toFixed(3), s1 = (side * L.shift).toFixed(3);
      if (g1 !== g0) { g0 = g1; mark.style.setProperty('--g', g1); }
      if (s1 !== s0) { s0 = s1; mark.style.transform = `translateX(${s1}%)`; }
      sure = g > 0.72 && t - hand < 2600 && t - came > 1500 ? sure + k : 0;
      if (sure > 9) found(true);
      else if (p > 0.955) found(false);
    }
  };

  const fit = () => {
    const w = clamp(Math.round(film.parentElement.offsetWidth * Math.min(2, devicePixelRatio || 1)), 900, small ? 1200 : 1760);
    if (Math.abs(film.width - w) > 2) { film.width = w; film.height = Math.round((w * M.h) / M.w); k0 = w / M.w; }
    if (lit) lit.size();
    plan();
    drawn = '';
  };
  fit();
  addEventListener('resize', fit);
  addEventListener('load', fit);
  if (document.fonts) document.fonts.ready.then(fit);
  say(0);
  scene.dataset.ready = 'true';
  loop(sec, '60px', frame);
  near(sec, '120% 0px', (is) => { if (is) reel.wake(); else reel.rest(); });
});
