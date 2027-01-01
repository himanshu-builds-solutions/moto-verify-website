/* "Walk round it with us": the car on the turntable.

   At each of the seven stops the table stands still, the car opens (bonnet, boot, doors, or the whole
   body turns to glass) and the three listed parts light up. Before the table turns on, it closes. */
MV.part(() => {
  'use strict';
  const { $, $$, clamp, ease, calm, small, near, loop, pack, open, bitmap, free, Reel, chip, program, pictures } = MV;
  const T = pictures.turn, W = pictures.stops, size = small ? 'S' : 'L';
  const sec = $('[data-walk]'), pin = $('.pin', sec), stage = $('[data-stage]'), c = $('[data-spin]'), x = c.getContext('2d'), stops = $$('.stop', sec), lens = $('[data-lens]'), lead = $('[data-lead]'), count = $('[data-count]'), line = $('[data-line]'), fix = $('[data-fix] b'), glow = $('[data-glow]'), nums = $('[data-nums]');
  const n = stops.length, faults = stops.map((s) => $$('.no,.re', s).length), before = (j) => faults.slice(0, j).reduce((a, b) => a + b, 0);

  if (!T || !x || calm) { // without movement: every stop with its own finished picture beside it
    stops.forEach((s, j) => {
      s.dataset.on = 'true';
      const w = W && W[j];
      if (!w) return;
      const box = document.createElement('div');
      box.className = 'still';
      box.setAttribute('aria-hidden', 'true');
      box.innerHTML = `<img src="${(w.through || w.open)[size]}" alt="" loading="lazy" width="960" height="560"><div class="glow">${w.glow.map((g) => `<img src="${g[size]}" alt="" loading="lazy" data-on="true" style="left:${g.box[0]}%;top:${g.box[1]}%;width:${g.box[2]}%">`).join('')}</div><div class="nums">${w.glow.map((g, i) => `<b data-tone="${g.tone}" data-on="true" style="left:${g.pin[0]}%;top:${g.pin[1]}%">${i + 1}</b>`).join('')}</div>`;
      s.append(box);
    });
    sec.dataset.calm = 'true';
    count.textContent = '200+';
    line.style.width = '100%';
    fix.textContent = before(n);
    return;
  }

  const AT = [0, 7, 17, 26, 34, 43, 49, 60]; // where the table stands at each stop: 60 steps make one turn
  const S = {}; // the pictures of the stops that are near
  let drawn = '', cur = -1, was = -1, visits = 0;

  /* ================================================== pictures */
  const reel = new Reel({ pack: T[size], n: T.n, around: 14, every: 4, change: () => { drawn = ''; } });
  reel.round = true;
  const sets = stops.map(() => null);
  const lamps = (j) => { // the coloured light and the number for each of the three parts
    if (sets[j]) return sets[j];
    const li = $$('.items li', stops[j]);
    let air = null;
    if (W[j].air) {
      glow.insertAdjacentHTML('beforeend', `<svg class="air" viewBox="0 0 960 560">${W[j].air.map((d) => `<path pathLength="1" d="${d}"/>`).join('')}</svg>`);
      air = glow.lastElementChild;
    }
    sets[j] = W[j].glow.map((q, i) => {
      const m = new Image(), b = document.createElement('b');
      m.alt = '';
      m.src = q[size];
      [m.style.left, m.style.top, m.style.width] = [`${q.box[0]}%`, `${q.box[1]}%`, `${q.box[2]}%`];
      b.textContent = i + 1;
      b.dataset.tone = q.tone;
      [b.style.left, b.style.top] = [`${q.pin[0]}%`, `${q.pin[1]}%`];
      glow.append(m);
      nums.append(b);
      return { m, b, li: li[i], air };
    });
    return sets[j];
  };
  const fetchStop = (j) => { // the way there, the end, the look through the body, and the lights
    if (S[j]) return;
    const w = W[j], s = S[j] = { way: [], end: null, glass: null, ok: false, gone: false, id: (visits += 1) };
    const take = (job, put) => job.then((b) => { if (s.gone) free(b); else put(b); });
    const jobs = [take(open(w.open[size]), (b) => { s.end = b; })];
    if (w.through) jobs.push(take(open(w.through[size]), (b) => { s.glass = b; }));
    if (w.way) {
      const each = [];
      jobs.push(pack(w.way[size], (k, blob) => { const p = take(bitmap(blob), (b) => { s.way[k] = b; }); p.catch(() => {}); each.push(p); }).then(() => Promise.all(each)));
    }
    lamps(j).forEach((q) => { if (q.m.decode) jobs.push(q.m.decode().catch(() => {})); }); // a missing light must not stop the rest
    Promise.all(jobs).then(() => { s.ok = !s.gone; }).catch(() => { if (S[j] === s) { s.failed = true; setTimeout(() => { if (S[j] === s) delete S[j]; }, 6000); } }); // try once more a little later
  };
  const keep = (at) => { // this stop and its neighbours stay, the others give their memory back
    Object.keys(S).map(Number).forEach((j) => {
      if (Math.abs(j - at) < 2 || j === cur) return;
      S[j].gone = true;
      [...S[j].way, S[j].end, S[j].glass].forEach(free);
      delete S[j];
    });
    fetchStop(at);
    if (reel.all && at < n - 1) fetchStop(at + 1);
  };

  /* The car itself. The graphics chip draws it on a canvas of its own, which lies on the page above the table:
     nothing has to be copied back, and that keeps the scrolling smooth on simple phones.
     Between two pictures everything is moved, not faded: small maps tell how far every point goes. */
  const mover = (() => {
    const o = document.createElement('canvas');
    o.width = 960;
    o.height = 560;
    o.setAttribute('aria-hidden', 'true');
    const gl = o.getContext('webgl', { alpha: true, antialias: false, depth: false });
    if (!gl || !chip(gl)) return null;
    const p = program(gl, 'attribute vec2 a;varying vec2 v;void main(){v=vec2(a.x*.5+.5,.5-a.y*.5);gl_Position=vec4(a,0.,1.);}', `precision highp float;uniform sampler2D A,B,F,H;uniform vec2 s,t,G,R;uniform float m,g;varying vec2 v;
vec2 go(vec2 p,vec2 k){p=clamp(p,vec2(.004,.007),vec2(.996,.993));return (vec2(texture2D(F,(k+p)/G).r,texture2D(F,(k+p+vec2(6.,0.))/G).r)-.502)*R;}
void main(){vec2 a=v,b=v;if(R.x>0.)for(int i=0;i<4;i++){a=v-m*go(a,s);b=v+(1.-m)*go(b,t);}vec4 c=mix(texture2D(A,a),texture2D(B,b),m);gl_FragColor=g>0.?mix(c,texture2D(H,v),g):c;}`);
    if (!p) return null;
    gl.useProgram(p);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const l = gl.getAttribLocation(p, 'a'), u = {};
    ['A', 'B', 'F', 'H', 's', 't', 'G', 'R', 'm', 'g'].forEach((q) => { u[q] = gl.getUniformLocation(p, q); });
    gl.enableVertexAttribArray(l);
    gl.vertexAttribPointer(l, 2, gl.FLOAT, false, 0, 0);
    ['A', 'B', 'F', 'H'].forEach((q, i) => gl.uniform1i(u[q], i));
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    const tex = () => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]].forEach(([a, b]) => gl.texParameteri(gl.TEXTURE_2D, a, b)); return t; };
    const two = [{ t: tex(), k: '' }, { t: tex(), k: '' }], third = { t: tex(), k: '' }, maps = {}, dot = tex(); // third: the look through the body
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)); // stands in where no map or no third picture is needed
    let dead = false;
    o.addEventListener('webglcontextlost', () => { dead = true; o.remove(); drawn = ''; }); // from now on the pictures are drawn on the canvas of the table
    glow.before(o);
    const map = (id, file) => { // the map of the table, and one for each stop
      if (maps[id]) return maps[id];
      const q = maps[id] = { ok: false, t: null };
      open(file).then((m) => { gl.activeTexture(gl.TEXTURE2); q.t = tex(); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, m); q.ok = true; free(m); drawn = ''; }).catch(() => {}); // without a map the pictures simply follow each other
      return q;
    };
    const send = (q, k, img) => { // each picture is sent only once
      gl.bindTexture(gl.TEXTURE_2D, q.t);
      if (q.k === k) return;
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
      q.k = k;
    };
    const use = (k, img, unit, other) => { // of the two places, the one that already holds this picture, or the one that isn't needed
      const q = two.find((z) => z.k === k) || two.find((z) => z.k !== other);
      gl.activeTexture(gl.TEXTURE0 + unit);
      send(q, k, img);
      return q.t;
    };
    /** Is there a map for the way between the pictures? If not, they simply follow each other. */
    const knows = (id, V) => !dead && map(id, V.move).ok;
    /** Draws picture a, or the way from a to b (w: which map and where on it, m: how far), and g parts of the look through the body */
    const put = (a, b, w, m, glass, g) => {
      if (dead) return false;
      const t = use(a.k, a.img, 0, b ? b.k : null);
      if (b) use(b.k, b.img, 1, a.k); else { gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, t); }
      gl.activeTexture(gl.TEXTURE2);
      gl.bindTexture(gl.TEXTURE_2D, b ? map(w.id, w.V.move).t : dot);
      gl.activeTexture(gl.TEXTURE3);
      if (g > 0) send(third, glass.k, glass.img); else gl.bindTexture(gl.TEXTURE_2D, dot);
      gl.uniform2f(u.G, 12, b && w.id === 'table' ? 10 : 6);
      gl.uniform2f(u.R, b ? (2 * w.V.far) / 960 : 0, b ? (2 * w.V.far) / 560 : 0);
      if (b) { gl.uniform2f(u.s, w.i % 6, Math.floor(w.i / 6)); gl.uniform2f(u.t, w.j % 6, Math.floor(w.j / 6) + (w.id === 'table' ? 0 : 3)); }
      gl.uniform1f(u.m, b ? m : 0);
      gl.uniform1f(u.g, g);
      gl.viewport(0, 0, o.width, o.height);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      return !gl.isContextLost();
    };
    const size = (w, h) => { if (o.width !== w) { o.width = w; o.height = h; } }; // as many points as the screen shows: sharp on good screens, less work on small ones
    return { map, knows, put, size };
  })();

  /* ================================================== the turntable: real points on the floor, seen by the camera of the pictures */
  const rad = Math.PI / 180, from = (at, d, az, el) => ({ p: [at[0] + d * Math.cos(el * rad) * Math.sin(az * rad), at[1] - d * Math.cos(el * rad) * Math.cos(az * rad), at[2] + d * Math.sin(el * rad)], at });
  const D0 = Math.hypot(11.6, 1.38), E0 = Math.asin(1.38 / D0) / rad;
  const camera = (j, e) => { // round the car on an arc, closer and higher
    const w = W[j];
    if (!w.end || !e) return from([0, 0, 0.97], D0, 0, E0);
    const [tx, ty, tz, d, az, el] = w.end, a = (-36 - 6 * AT[j]) * rad, X = tx * Math.cos(a) - ty * Math.sin(a), Y = tx * Math.sin(a) + ty * Math.cos(a);
    return from([X * e, Y * e, 0.97 + (tz - 0.97) * e], D0 * (d / D0) ** e, az * e, E0 + (el - E0) * e);
  };
  const lookout = (q) => { // where a point of the room appears in the picture
    const g = q.at.map((v, i) => v - q.p[i]), l = Math.hypot(...g), z = g.map((v) => v / l), h = Math.hypot(z[0], z[1]), r = [z[1] / h, -z[0] / h, 0], u = [r[1] * z[2], -r[0] * z[2], r[0] * z[1] - r[1] * z[0]];
    return (px, py, pz) => { const a = px - q.p[0], b = py - q.p[1], w = pz - q.p[2], d = Math.max(0.05, a * z[0] + b * z[1] + w * z[2]); return [480 + (1760 * (a * r[0] + b * r[1])) / d, 280 - (1760 * (a * u[0] + b * u[1] + w * u[2])) / d]; };
  };
  const plate = (turn, p, q) => {
    const R = 3.02, spot = lookout(q), ring = (r, z) => Array.from({ length: 120 }, (_, i) => spot(r * Math.cos((i * Math.PI) / 60), r * Math.sin((i * Math.PI) / 60), z));
    const path = (L) => { x.beginPath(); L.forEach(([a, b], i) => (i ? x.lineTo(a, b) : x.moveTo(a, b))); x.closePath(); };
    const out = clamp((q.p[2] - 2.36) / 1.6); // the shadow under the table: from the side, and from above
    if (out < 1) {
      x.save();
      x.translate(480, 463);
      x.scale(1, 0.225);
      const s0 = x.createRadialGradient(0, 0, 320, 0, 0, 430);
      s0.addColorStop(0, `rgba(15,23,42,${0.2 * (1 - out)})`);
      s0.addColorStop(1, 'rgba(15,23,42,0)');
      x.fillStyle = s0;
      x.fillRect(-480, -480, 960, 960);
      x.restore();
    }
    x.fillStyle = `rgba(15,23,42,${0.022 * out})`;
    for (let i = 0; i < (out > 0 ? 9 : 0); i += 1) { path(ring(R * (1.035 + i * 0.034), -0.09)); x.fill(); }
    const top = ring(R, 0), xs = top.map((v) => v[0]), ys = top.map((v) => v[1]), e = x.createLinearGradient(Math.min(...xs), 0, Math.max(...xs), 0), t = x.createLinearGradient(0, Math.min(...ys), 0, Math.max(...ys));
    [[0, '#8FA3C8'], [0.28, '#F4F7FD'], [0.55, '#C6D2E8'], [1, '#8397BE']].forEach(([a, b]) => e.addColorStop(a, b));
    path(ring(R, -0.075));
    x.fillStyle = e;
    x.fill();
    t.addColorStop(0, '#E3EAF7');
    t.addColorStop(1, '#FFFFFF');
    path(top);
    x.fillStyle = t;
    x.fill();
    x.lineWidth = 1.2;
    x.strokeStyle = '#D3DDEE';
    x.stroke();
    for (let i = 0; i < 120; i += 1) { // the marks on the edge turn orange with every check
      const a = (i / 120) * 2 * Math.PI + turn, big = i % 10 === 0, k = R * (big ? 0.905 : 0.925);
      x.beginPath();
      x.moveTo(...spot(k * Math.cos(a), k * Math.sin(a), 0));
      x.lineTo(...spot(R * 0.955 * Math.cos(a), R * 0.955 * Math.sin(a), 0));
      x.lineWidth = big ? 3 : 1.8;
      x.strokeStyle = i / 120 < p ? '#F59E0B' : big ? '#8DA2C9' : '#BFCBE1';
      x.stroke();
    }
  };

  const show = (k, p, j, e, g) => { // table position k, checks done p, stop j opened by e, body gone by g
    const key = `${k.toFixed(2)}|${p.toFixed(3)}|${c.width}|${j}|${e.toFixed(4)}|${g.toFixed(2)}`;
    if (key === drawn) return;
    const N = T.n, i = Math.floor(k) % N, m = k - Math.floor(k), a = reel.big[reel.near(Math.round(k) % N)], s = S[j];
    if (!a) return;
    drawn = key;
    let one = { k: `t:${reel.near(Math.round(k) % N)}`, img: a }, two = null, way = null, f = 0; // the picture, or the two that we are between
    const glass = g > 0 && s && s.glass ? { k: `${j}:glass`, img: s.glass } : null;
    if (e > 0 && s && s.ok) {
      const L = [reel.big[AT[j]] || a, ...s.way, s.end], q = e * (L.length - 1), i0 = Math.min(L.length - 2, Math.floor(q)), r = q - i0, y = Math.round(q);
      one = { k: `${j}:${y}:${s.id}`, img: L[y] };
      if (r > 0.01 && r < 0.99 && s.way.length && mover && L[i0] && L[i0 + 1] && mover.knows(j, W[j])) {
        one = { k: `${j}:${i0}:${s.id}`, img: L[i0] };
        two = { k: `${j}:${i0 + 1}:${s.id}`, img: L[i0 + 1] };
        way = { id: j, V: W[j], i: i0, j: i0 + 1 };
        f = r;
      }
    } else if (m > 0.01 && m < 0.99 && mover && reel.big[i] && reel.big[(i + 1) % N] && mover.knows('table', T)) {
      one = { k: `t:${i}`, img: reel.big[i] };
      two = { k: `t:${(i + 1) % N}`, img: reel.big[(i + 1) % N] };
      way = { id: 'table', V: T, i, j: (i + 1) % N };
      f = m;
    }
    x.setTransform(c.width / 960, 0, 0, c.height / 560, 0, 0);
    x.clearRect(0, 0, 960, 560);
    plate((-k * 2 * Math.PI) / N - 0.6, p, camera(j, e));
    if (!mover || !mover.put(one, two, way, f, glass, glass ? g : 0)) { // no graphics chip: the pictures without the way between them
      const pic = f > 0.5 ? two.img : one.img;
      x.globalAlpha = glass ? 1 - g : 1;
      x.drawImage(pic, 0, 0, 960, 560);
      x.globalAlpha = g;
      if (glass) x.drawImage(glass.img, 0, 0, 960, 560);
      x.globalAlpha = 1;
    }
    stage.style.setProperty('--z', (W[j].end ? e : 0).toFixed(3));
    if (c.dataset.on !== 'true') { c.dataset.on = 'true'; sec.dataset.live = 'true'; }
  };

  /* ================================================== the light on the listed parts */
  let t = 0, g = 0, lit = 0, clock = 0, solo = -1, moved = 0, top = null, waited = 0, f = 0, told = -1, said = '', reach = '';
  const light = (j, k) => { // the first k parts of stop j
    const list = lamps(j);
    list.forEach((q, i) => {
      const on = i < k && (solo < 0 || solo === i);
      if (i < k && q.li.dataset.lit !== 'true') q.m.dataset.new = 'true';
      if (i >= k) delete q.m.dataset.new;
      q.m.dataset.on = on;
      q.b.dataset.on = on;
      q.li.dataset.lit = i < k;
      q.li.dataset.solo = solo === i;
      q.li.parentNode.dataset.solo = solo >= 0;
      if (q.air) q.air.dataset.on = k > 0;
    });
    const eye = j === 0 && k > 1 && (solo < 0 || solo === 1);
    lens.dataset.on = eye;
    lead.dataset.on = eye;
    fix.textContent = before(j) + list.filter((q, i) => i < k && q.b.dataset.tone !== 'ok').length;
  };
  stops.forEach((s, j) => $$('.items li', s).forEach((li, i) => { // point at a line, and only this part stays lit
    li.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse' && cur === j && lit > 2) { solo = i; light(j, lit); } });
    li.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse' && solo >= 0) { solo = -1; if (cur >= 0) light(cur, lit); } });
    li.addEventListener('click', (e) => { if (e.pointerType === 'mouse' || cur !== j || lit < 3) return; solo = solo === i ? -1 : i; light(j, lit); });
  }));

  const point = () => { // the close-up of the scratch, tied to the door by a thin line
    const phone = innerWidth < 761, [px, py] = W[0].glow[1].pin, R = ((lens.offsetWidth / 2) * 960) / c.clientWidth, edge = (R / 960) * 100 + 1.5, lx = phone ? clamp(12, edge, 100 - edge) : 12, ly = Math.max(21.5, (R / 560) * 100);
    const ax = px * 9.6, ay = py * 5.6, dx = lx * 9.6 - ax, dy = ly * 5.6 - ay, d = Math.hypot(dx, dy);
    $('path', lead).setAttribute('d', `M${ax} ${ay}L${ax + (dx * (d - R)) / d} ${ay + (dy * (d - R)) / d}`);
    $$('circle', lead).forEach((o) => { o.setAttribute('cx', ax); o.setAttribute('cy', ay); });
    lens.style.left = `${lx}%`;
    lens.style.top = `${ly}%`;
  };
  const fit = () => {
    if (!c.clientWidth) return;
    const w = clamp(Math.round(c.clientWidth * Math.min(2, devicePixelRatio || 1)), 640, 1600);
    if (Math.abs(w - c.width) > 2) { c.width = w; c.height = Math.round((w * 560) / 960); }
    if (mover) mover.size(c.width, c.height);
    drawn = '';
    point();
  };

  /* ================================================== moving it all */
  const frame = (now, k) => {
    const ms = k * 16.7, r = sec.getBoundingClientRect(), p = clamp(-r.top / Math.max(1, r.height - pin.offsetHeight)), q = p * n, i = Math.min(n - 1, Math.floor(q)), inside = i === n - 1 ? 0 : q - i;
    if (top === null || Math.abs(r.top - top) > 0.5) { top = r.top; moved = now; }
    const rest = now - moved > 240, at = inside > 0.74 ? i + 1 : i; // whoever stops half-way gets the nearest stop
    const stand = rest || inside < 0.5, want = rest ? AT[at] : AT[i] + (AT[i + 1] - AT[i]) * ease(clamp((inside - 0.5) / 0.5));
    if (at !== was) {
      was = at;
      solo = -1;
      waited = 0;
      stops.forEach((s, j) => { s.dataset.on = j === at; });
    }
    keep(at);
    if (cur >= 0) { // a stop is open, or on its way
      const s = S[cur], w = W[cur];
      if (cur === at && stand) {
        t = Math.min(1, t + ms / (w.end ? 1350 : 200));
        if (t === 1 && s.glass) g = Math.min(1, g + ms / 480);
        if (t === 1 && (!w.through || g > 0.55)) {
          clock += ms;
          const l = clock > 1080 ? 3 : clock > 620 ? 2 : clock > 160 ? 1 : 0;
          if (l !== lit) { lit = l; light(cur, l); }
        }
      } else { // everything closes before the table turns on
        if (lit || clock) { lit = 0; clock = 0; solo = -1; light(cur, 0); }
        g = Math.max(0, g - ms / 180);
        if (g === 0) t = Math.max(0, t - ms / (w.end ? 560 : 60));
        if (t === 0) { f = AT[cur]; cur = -1; }
      }
    }
    if (cur < 0) {
      f += (want - f) * (1 - 0.82 ** k);
      const here = stand && Math.abs(AT[at] - f) < 0.4 && c.dataset.on === 'true', s = S[at];
      if (here && s && s.ok) { cur = at; t = 0; g = 0; clock = 0; f = AT[at]; }
      else if (stand && waited < 4000 && (waited += ms) >= 4000) $$('.items li', stops[at]).forEach((li) => { li.dataset.lit = true; }); // no pictures: the results still show
      if (told !== at) { told = at; fix.textContent = before(at); }
    } else told = -1;
    reel.begin();
    reel.move(f, want >= f ? 1 : -1);
    if (now - (reel.seen || 0) > 500) { reel.seen = now; reel.tidy(); }
    show(f, p, cur < 0 ? 0 : cur, cur < 0 ? 0 : ease(t), g);
    const done = p > 0.93 ? '200+' : `${Math.round(p * 205)}`, long = `${(clamp(p / 0.93) * 100).toFixed(1)}%`;
    if (done !== said) { said = done; count.textContent = done; }
    if (long !== reach) { reach = long; line.style.width = long; }
  };

  fit();
  addEventListener('resize', fit);
  addEventListener('load', fit);
  near(sec, '150% 0px', (is) => { // the pictures come before the visitor does, and go when nobody looks
    if (is) { reel.begin(); reel.wake(); fetchStop(Math.max(0, was)); if (mover) mover.map('table', T.move); } else reel.rest();
  });
  loop(sec, '0px', frame);
});
