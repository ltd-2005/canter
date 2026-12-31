// Live 3D Canter packs. Each <div data-stage="..."> holds a still image; when three.js
// is ready a canvas fades in over it. One WebGL renderer draws every stage, and only
// while something is moving on screen. Without WebGL the stills simply stay.
(async () => {
  const T = window.THREE, ART = window.CANTER_ART, base = document.currentScript?.src.replace(/[^/]*$/, '') || '';
  const hosts = [...document.querySelectorAll('[data-stage]')];
  if (!T || !ART || !hosts.length) return;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const coarse = matchMedia('(pointer: coarse)').matches;
  let DPR = Math.min(devicePixelRatio || 1, coarse ? 1.5 : 2), level = 0, slow = 0, count = 0;
  const pause = () => new Promise(r => setTimeout(r));
  const { PI } = Math;

  let gl;
  try {
    gl = new T.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  } catch { return; }
  gl.setPixelRatio(1);
  gl.shadowMap.enabled = true;
  gl.shadowMap.type = T.PCFShadowMap;
  gl.toneMapping = T.NoToneMapping;
  gl.domElement.addEventListener('webglcontextlost', () => { dead = true; for (const s of stages) s.host.classList.remove('live'); });
  let dead = false;

  // ---------- textures and materials ----------
  const cache = {};
  let more;                                                 // pouch and sachet art, fetched only when first needed
  const rest = () => more ||= new Promise((ok, no) => { const s = document.createElement('script'); s.src = base + 'art-packs.js'; s.onload = ok; s.onerror = no; document.head.append(s); });
  const texture = k => cache[k] ||= (async () => {
    if (!ART[k]) await rest(); const im = new Image(); im.src = ART[k]; await im.decode();
    const t = new T.Texture(im);
    t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; t.wrapS = T.RepeatWrapping; t.needsUpdate = true;
    gl.initTexture(t); await pause();
    return t;
  })();
  const paint = (color, roughness = .6, more) => new T.MeshStandardMaterial({ color, roughness, shadowSide: T.FrontSide, ...more });
  const print = async (k, roughness = .55) => paint('#fff', roughness, { map: await texture(k) });
  const milk = paint('#f3ecd9', .7), hay = paint('#f8c03c', .5), oat = paint('#d9ab62', .6), inside = paint('#e9dfc6', .9, { side: T.BackSide });

  // ---------- geometry (1 unit = the tube's diameter) ----------
  function lathe(prof, z0 = 0, z1 = 1, N = 192) {           // prof: [radius, height] from the bottom up
    const pos = [], uv = [], ix = [];
    prof.forEach(([r, h]) => {
      for (let i = 0; i <= N; i++) {
        const a = 2 * PI * i / N;
        pos.push(r * Math.sin(a), h, r * Math.cos(a)); uv.push(i / N + .5, (h - z0) / (z1 - z0));
      }
    });
    for (let k = 0; k < prof.length - 1; k++) for (let i = 0; i < N; i++) {
      const a = k * (N + 1) + i, b = a + N + 1;
      ix.push(a, a + 1, b + 1, a, b + 1, b);
    }
    const g = geo(pos, uv, ix), n = g.attributes.normal, v = new T.Vector3(), w = new T.Vector3();
    for (let k = 0; k < prof.length; k++) {                 // join the normals where the wrap meets itself
      const a = k * (N + 1), b = a + N;
      v.fromBufferAttribute(n, a).add(w.fromBufferAttribute(n, b)).normalize();
      n.setXYZ(a, v.x, v.y, v.z); n.setXYZ(b, v.x, v.y, v.z);
    }
    return g;
  }
  function geo(pos, uv, ix) {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    g.setIndex(ix); g.computeVertexNormals();
    return g;
  }
  const G = {
    foot: lathe([[0, 0], [.49, 0], [.503, .012], [.503, .045], [.5, .05]]),
    wrap: lathe([[.5, .05], [.5, 1.75]], .05, 1.75),
    neck: lathe([[.5, 1.75], [.5, 1.9], [.485, 1.9]]),
    bore: lathe([[.485, 1.5], [.485, 1.9]]),
    lid: lathe([[.512, 1.765], [.518, 1.76], [.522, 1.767], [.522, 1.965], [.518, 1.977], [.508, 1.981], [.496, 1.977], [.49, 1.965], [.488, 1.955], [0, 1.955]]),
    under: lathe([[.505, 1.767], [.505, 1.94], [0, 1.94]]),
    print: new T.CircleGeometry(.487, 96).rotateX(-PI / 2),
  };
  const wob = (x, y, z) => .5 * Math.sin(x * 2.1 + z) * Math.cos(y * 1.7 - z) + .3 * Math.sin(x * 4.3 - y * 2.9 + z * 2) + .2 * Math.cos(y * 6.1 + x * 3.7 + z * 3);
  function bag(w, h, thick, wrinkle, seed) {                // returns [front, back], centred on x, standing on y = 0
    const nx = 60, ny = 90;
    return [1, -1].map(s => {
      const pos = [], uv = [], ix = [];
      for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
        const u = i / nx, t = j / ny, d = thick(u, t);
        const n = d > .004 ? (wob(u * 6 + seed, t * 8, s) + .22 * wob(u * 11 + t * 3, t * 9 + seed, s * 2)) * wrinkle * .55 * Math.min(1, d / .04) : 0;
        pos.push((u - .5) * w * (1 - .02 * Math.sin(PI * t)), t * h, s * (d + n + .0015));
        uv.push(s > 0 ? u : 1 - u, t);
      }
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
        const a = j * (nx + 1) + i, b = a + nx + 1;
        s > 0 ? ix.push(a, a + 1, b + 1, a, b + 1, b) : ix.push(a, b + 1, a + 1, a, b, b + 1);
      }
      return geo(pos, uv, ix);
    });
  }
  const mesh = (g, m, p) => { const o = new T.Mesh(g, m); o.castShadow = o.receiveShadow = true; p?.add(o); return o; };

  // seeded random, so the loose oats land in the same place on every visit
  const rng = s => () => ((s = Math.imul(s ^ s >>> 15, 1 | s) + 0x6d2b79f5 | 0, (s ^ s >>> 14) >>> 0) / 4294967296);
  const grain = (a, b) => {
    const g = new T.SphereGeometry(1, a, b), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const t = p.getY(i), k = (1 - .45 * t * t) * (1 - .18 * t); p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); }
    g.scale(.021, .055, .017); g.computeVertexNormals(); return g;
  };
  const loose = grain(14, 10), packed = grain(8, 6);
  function oats(spots, parent, shape = loose) {
    const o = new T.InstancedMesh(shape, oat, spots.length), m = new T.Matrix4(), q = new T.Quaternion(), one = new T.Vector3(1, 1, 1);
    spots.forEach(([x, y, z, a, b, c], i) => { q.setFromEuler(new T.Euler(PI / 2 + a, b, c, 'YXZ')); o.setMatrixAt(i, m.compose(new T.Vector3(x, y, z), q, one)); });
    o.castShadow = o.receiveShadow = true; parent.add(o);
  }
  function scatter(cx, cz, n, r0, seed, avoid) {
    const R = rng(seed), out = [];
    while (out.length < n) {
      const a = R() * 2 * PI, r = r0 * R() ** .8, x = cx + r * Math.cos(a) * 1.25, z = cz + r * Math.sin(a) * .8;
      if (avoid?.(x, z)) { R(); continue; }
      out.push([x, .017 + (r < r0 * .4 ? .03 * R() : 0), z, (R() - .5) * .24, R() * 2 * PI, R() * 6]);
    }
    return out;
  }

  // ---------- packs ----------
  // pivot (place on the table) > tilt (follows the pointer) > spin (turned by dragging) > model
  function pack(stage, name, x, z, rest, centre, model, o = {}) {
    const pivot = new T.Group(), tilt = new T.Group(), spin = new T.Group();
    pivot.position.set(x, 0, z); tilt.position.y = centre; model.position.y -= centre;
    spin.add(model); tilt.add(spin); pivot.add(tilt); stage.scene.add(pivot);
    const p = { name, stage, pivot, tilt, spin, model, centre, x, z, rest, ang: rest, vel: 0, goal: null, from: rest, lift: 0, lv: 0, tx: 0, tz: 0, px: 0, py: 0, hot: false, held: false, up: .1, axis: 'y', ...o };
    model.traverse(m => m.userData.pack = p);
    const blob = new T.Mesh(new T.PlaneGeometry(1, 1).rotateX(-PI / 2), new T.MeshBasicMaterial({ map: soft, color: '#000', transparent: true, depthWrite: false }));
    blob.scale.set(...(o.blob || [1.5, 1, 1.5])); blob.position.y = .003; pivot.add(blob); p.shade = blob;
    stage.packs.push(p); place(p); return p;
  }
  const soft = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, 'rgba(255,255,255,.5)'); g.addColorStop(.62, 'rgba(255,255,255,.42)'); g.addColorStop(.8, 'rgba(255,255,255,.12)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.fillRect(0, 0, 128, 128); return new T.CanvasTexture(c);
  })();
  async function tube(k, lidTurn = 0, open) {
    const g = new T.Group(), cap = new T.Group();
    mesh(G.foot, milk, g); mesh(G.wrap, await print(k), g); mesh(G.neck, milk, g);
    mesh(G.lid, hay, cap); 
    const d = mesh(G.print, await print('lid', .5), cap); d.position.y = 1.9565; d.rotation.y = lidTurn;
    const guts = new T.Group(), under = new T.Group(); guts.visible = under.visible = false; g.add(cap, guts); cap.add(under);
    if (open) {                                             // drawn only while the lid is off
      const g = guts; mesh(G.under, paint('#d9ac35', .8, { side: T.DoubleSide }), under);
      mesh(G.bore, inside, g);
      const bed = mesh(new T.CircleGeometry(.485, 48).rotateX(-PI / 2), paint('#c99f5e', .9), g); bed.position.y = 1.7;
      const R = rng(open), spots = [];
      for (let i = 0; i < 420; i++) { const a = R() * 2 * PI, r = .45 * Math.sqrt(R()); spots.push([r * Math.cos(a), 1.715 + .04 * R(), r * Math.sin(a), (R() - .5) * .7, R() * 6.3, R() * 6]); }
      oats(spots, g, packed);
    }
    return { model: g, cap, hidden: [guts, under] };
  }

  // ---------- the stages: same cameras as the stills ----------
  const rad = d => d * PI / 180;
  function backdrop(s, color, curve) {
    const prof = [[-9, 0]]; for (let i = 0; i <= 24; i++) { const a = i * PI / 48; prof.push([curve + 1.6 * Math.sin(a), 1.6 - 1.6 * Math.cos(a)]); } prof.push([curve + 1.6, 12]);
    const pos = [], uv = [], ix = [];
    prof.forEach(([d, h], i) => { pos.push(-16, h, -d, 16, h, -d); uv.push(0, 0, 0, 0); if (i) ix.push(2 * i - 2, 2 * i - 1, 2 * i + 1, 2 * i - 2, 2 * i + 1, 2 * i); });
    const m = new T.Mesh(geo(pos, uv, ix), paint(color, .95, { dithering: true })); m.receiveShadow = true; s.scene.add(m);
  }
  function light(s, key, _, at = [-3.4, 4.2, 2.6]) {
    const k = new T.SpotLight('#fff3e4', key, 0, .85, .7, 2); k.position.set(...at); k.target.position.set(0, .5, 0);
    k.castShadow = true; k.shadow.mapSize.set(coarse ? 1024 : 2048, coarse ? 1024 : 2048); k.shadow.radius = 3; k.shadow.bias = -.0006; k.shadow.intensity = .72; k.shadow.normalBias = .07; k.shadow.camera.near = 1; k.shadow.camera.far = 14;
    const f = new T.DirectionalLight('#eaf1ff', key * .0075); f.position.set(3.6, 2.2, 3.2);
    const r = new T.DirectionalLight('#ffffff', key * .006); r.position.set(.5, 5, -1.6);
    s.scene.add(k, k.target, f, r, new T.HemisphereLight('#ffffff', '#e2d8c8', 1.02));
  }
  const SET = {
    async lineup(s) {
      s.view([0, 2.7, 9.6], [0, .9, 0], 76, 16 / 9); backdrop(s, '#a7a1cf', 3.2); light(s, 80);
      for (const [k, x, z, r] of [['walk', -1.28, -.12, -6], ['trot', 0, .12, 0], ['gallop', 1.28, -.12, 6]]) { const t = await tube(k); pack(s, k, x, z, rad(r), .95, t.model); await pause(); }
      oats([...scatter(.72, 1, 40, .3, 7), ...scatter(-1.7, .9, 9, .35, 12)], s.scene);
    },
    async lids(s) {
      s.view([-.5, 5.2, 3.6], [.02, 1.5, -.16], 66, 1); backdrop(s, '#1f4a45', 6); light(s, 62);
      for (const [k, x, z, r, l, n] of [['walk', -.62, -.35, -20, -8, 3], ['trot', .55, .35, 12, 10, 5], ['gallop', .35, -1, 30, -20, 9]]) { const t = await tube(k, rad(l), n); pack(s, k, x, z, rad(r), .95, t.model, { cap: t.cap, hidden: t.hidden, up: 0 }); await pause(); }
    },
    async pouch(s) {
      s.view([.25, 2.7, 7.8], [.36, 1, 0], 80, 1); backdrop(s, '#f9b836', 3); light(s, 70);
      const th = (u, t) => t >= .91 ? 0 : .3 * Math.max(0, 1 - Math.abs(2 * u - 1) ** 3.2) ** .55 * (1 - t) ** .62 * (1 - Math.exp(-(1 - t) / .06)) * (t < .05 ? .9 + t * 2 : 1);
      const g = new T.Group(), [a, b] = bag(1.45, 2.12, th, .022, 3); mesh(a, await print('pouch', .58), g); mesh(b, await print('pouchBack', .58), g);
      pack(s, 'pouch', -.25, 0, rad(-24), 1.05, g, { blob: [1.75, 1, .95], turnBlob: true });
      const t = await tube('trot'); pack(s, 'tube', 1.2, -.75, rad(8), .95, t.model);
      oats(scatter(.95, .7, 46, .3, 21), s.scene);
    },
    async sachets(s) {
      s.view([0, 8, .35], [0, 0, 0], 76, 1.4); backdrop(s, '#fffdf6', 9); light(s, 44, 0, [-3.6, 3.6, -2.4]);
      const th = (u, t) => { const e = Math.max(0, 1 - Math.abs(2 * u - 1) ** 4), q = Math.min(t, 1 - t); return q < .055 ? 0 : .085 * e ** .5 * (1 - Math.exp(-(q - .055) / .09)); };
      let i = 0;
      for (const [k, x, z, r] of [['walk', -1.12, 0, 8], ['trot', .02, -.08, -3], ['gallop', 1.14, .06, 7]]) {
        const [a, b] = bag(.98, 1.42, th, .016, i++ * 7 + 1), g = new T.Group();
        mesh(a, await print('sachet-' + k, .5), g); mesh(b, await print('sachet-' + k + '-back', .5), g);
        const p = pack(s, k, x, z, 0, .71, g, { flat: true, up: .22, blob: [1.2, 1, 1.7] });
        p.pivot.rotation.y = rad(r); await pause();
      }
      oats([...scatter(-.45, 1, 12, .2, 4), ...scatter(.62, -.98, 10, .2, 8)], s.scene);
    },
    async lying(s) {
      s.view([.25, 4.4, 5.6], [.12, .36, .05], 70, 4 / 3); backdrop(s, '#8fd0e6', 4); light(s, 62);
      const t = await tube('gallop'); pack(s, 'gallop', 0, 0, rad(-22), .99, t.model, { roll: true, up: .1, blob: [2.3, 1, 1.05] });
      oats(scatter(1.55, .15, 52, .3, 31, (x, z) => x < 1.12 && Math.abs(z) < .95), s.scene);
    },
  };
  const NAMES = { walk: 'Walk', trot: 'Trot', gallop: 'Gallop', pouch: 'Trot pouch', tube: 'Trot tube' };

  // ---------- motion ----------
  function place(p) {
    const { lift, ang, centre } = p;
    if (p.flat) {                                           // sachets lie on the table and flip over
      const edge = Math.abs(Math.sin(ang)) * .47;
      p.tilt.position.y = .092 + lift + edge;
      p.tilt.rotation.set(-PI / 2 + p.tx, p.tz, 0); p.spin.rotation.y = ang;
      p.shade.material.opacity = .55 / (1 + (lift + edge) * 6);
    } else if (p.roll) {                                    // the lying tube rolls along the floor
      const go = .4 * Math.tanh((ang - p.rest) * .523 / .4);
      p.pivot.position.z = p.z + go; p.tilt.position.y = .523 + lift;
      p.tilt.rotation.set(0, p.tz * .6, -PI / 2 - p.tz * .5); p.spin.rotation.y = ang;
      p.shade.material.opacity = 1 / (1 + lift * 9);
    } else {
      p.tilt.position.y = centre + lift; p.tilt.rotation.set(p.tx, 0, p.tz); p.spin.rotation.y = ang;
      if (p.turnBlob) p.shade.rotation.y = ang;
      p.shade.material.opacity = 1 / (1 + lift * 9);
    }
    if (p.cap) { const o = p.open || 0; for (const h of p.hidden) h.visible = o > .004; p.cap.position.set(-.12 * o, .78 * o, -.3 * o); p.cap.rotation.set(-.42 * o + p.tx * o, 0, .16 * o); }
  }
  const spring = (o, k, v, to, dt, stiff, damp) => { o[v] += ((to - o[k]) * stiff - o[v] * damp) * dt; o[k] += o[v] * dt; return Math.abs(to - o[k]) + Math.abs(o[v]) * .1; };
  function step(p, dt) {
    const on = p.hot || p.held, ease = 1 - Math.exp(-dt * 10); let busy = 0;
    if (still) { p.lift = on && !p.cap ? p.up : 0; p.open = on && p.cap ? 1 : 0; p.tx = p.tz = 0; if (p.goal !== null) { p.ang = p.goal; p.goal = null; } p.vel = 0; place(p); return false; }
    busy += spring(p, 'lift', 'lv', on ? p.up : 0, dt, 120, 14);
    if (p.lift < 0) { p.lift = 0; p.lv *= -.25; }
    if (p.cap) { p.open ||= 0; p.ov ||= 0; busy += spring(p, 'open', 'ov', on ? 1 : 0, dt, 90, 13); if (p.open < 0) { p.open = 0; p.ov *= -.2; } }
    const lean = p.cap ? .035 : p.flat ? .16 : .085, tx = on ? p.py * lean : 0, tz = on ? p.px * lean * (p.flat ? 1 : -1) : 0;
    p.tx += (tx - p.tx) * ease; p.tz += (tz - p.tz) * ease; busy += Math.abs(tx - p.tx) + Math.abs(tz - p.tz);
    if (!p.held) {
      if (p.flat && p.goal === null) { const from = Math.round(p.from / PI), d = (p.ang + p.vel * .18) / PI - from; p.goal = (from + (Math.abs(d) > .2 ? Math.sign(d) * Math.max(1, Math.round(Math.abs(d))) : 0)) * PI; }   // settle on the front or the back
      if (p.goal !== null) { const left = spring(p, 'ang', 'vel', p.goal, dt, 70, 13); busy += left; if (left < .0008) { p.ang = p.goal; p.vel = 0; if (!p.flat) p.goal = null; } }
      else { p.ang += p.vel * dt; p.vel *= Math.exp(-dt * 2.4); if (Math.abs(p.vel) < .02) p.vel = 0; busy += Math.abs(p.vel); }
    } else busy += 1;
    place(p); return busy > .0015;
  }

  // ---------- one stage per picture ----------
  const stages = [], ray = new T.Raycaster(), v2 = new T.Vector2(), v3 = new T.Vector3();
  class Stage {
    constructor(host) {
      Object.assign(this, { host, kind: host.dataset.stage, scene: new T.Scene(), packs: [], ready: false, seen: false, dirty: true });
      this.canvas = document.createElement('canvas'); this.canvas.setAttribute('aria-hidden', 'true');
      this.ctx = this.canvas.getContext('2d', { alpha: false }); host.append(this.canvas);
    }
    view(at, to, lens, aspect) {
      this.lens = lens; this.aspect = aspect; this.cam = new T.PerspectiveCamera(30, aspect, .5, 60);
      this.cam.position.set(...at); this.cam.lookAt(...to); this.size();
    }
    size() {
      const w = this.host.clientWidth, h = this.host.clientHeight; if (!w || !this.cam) return;
      this.w = w; this.h = h; this.canvas.width = Math.round(w * DPR); this.canvas.height = Math.round(h * DPR);
      const a = w / h, half = 18 / this.lens / this.aspect;   // same crop as object-fit: cover on the still
      this.cam.aspect = a; this.cam.fov = 2 * Math.atan(a > this.aspect ? half * this.aspect / a : half) * 180 / PI;
      this.cam.updateProjectionMatrix(); this.dirty = true;
    }
    draw() {
      const { width: w, height: h } = this.canvas, d = gl.domElement;
      if (d.width < w || d.height < h) gl.setSize(Math.max(d.width, w), Math.max(d.height, h), false);
      gl.setViewport(0, 0, w, h); gl.setScissor(0, 0, w, h); gl.setScissorTest(true);
      gl.render(this.scene, this.cam);
      this.ctx.drawImage(d, 0, d.height - h, w, h, 0, 0, w, h); this.dirty = false;
    }
    lighten() { this.scene.traverse(o => { if (o.isSpotLight) { o.shadow.mapSize.set(1024, 1024); o.shadow.map?.dispose(); o.shadow.map = null; } }); }
    find(e) {
      const r = this.canvas.getBoundingClientRect();
      v2.set((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2);
      ray.setFromCamera(v2, this.cam);
      for (const hit of ray.intersectObjects(this.packs.map(p => p.model), true)) if (hit.object.userData.pack) return hit.object.userData.pack;
      return null;
    }
    point(p) {                                              // where the pointer is across the pack, -1 to 1
      p.pivot.updateWorldMatrix(true, true); p.tilt.getWorldPosition(v3).project(this.cam);
      p.px = T.MathUtils.clamp((v2.x - v3.x) * 3, -1, 1); p.py = T.MathUtils.clamp((v3.y - v2.y) * 1.8, -1, 1);
    }
    heat(p) { for (const q of this.packs) q.hot = q === p; this.canvas.style.cursor = p ? 'grab' : ''; this.wake(); }
    wake() { this.dirty = true; kick(); }
    listen() {
      const c = this.canvas; let held = null, x = 0, y = 0, t = 0, far = 0, was = false;
      c.addEventListener('pointerdown', e => {
        if (e.button) return; const p = this.find(e); if (!p) { if (e.pointerType !== 'mouse') this.heat(null); return; }
        was = p.hot; held = p; p.held = true; p.vel = 0; p.goal = null; p.from = p.ang; x = e.clientX; y = e.clientY; t = e.timeStamp; far = 0;
        c.setPointerCapture(e.pointerId); this.heat(p); this.point(p); c.style.cursor = 'grabbing'; host3d.used = true;
      });
      c.addEventListener('pointermove', e => {
        if (!held) { if (e.pointerType === 'mouse') { const p = this.find(e); if (p) this.point(p); if (p ? !p.hot : this.packs.some(q => q.hot)) this.heat(p); else if (p) this.wake(); } return; }
        const dx = e.clientX - x, dy = e.clientY - y, dt = Math.max(.008, (e.timeStamp - t) / 1000); x = e.clientX; y = e.clientY; t = e.timeStamp;
        far += Math.abs(dx) + Math.abs(dy);
        const turn = (held.roll ? dx * .5 + dy : dx) * 5.2 / Math.min(this.w * .55, 520);
        held.ang += turn; held.vel += (T.MathUtils.clamp(turn / dt, -14, 14) - held.vel) * .4;
        this.find(e); this.point(held); this.wake();
      });
      const drop = e => {
        if (!held) return; const p = held; held = null; p.held = false;
        if (e.timeStamp - t > 90) p.vel = 0;
        if (e.pointerType !== 'mouse') this.heat(e.type === 'pointerup' && far < 8 && !was ? p : null);   // a tap picks a pack up, or puts it back
        else this.heat(this.find(e));
        this.wake();
      };
      c.addEventListener('pointerup', drop); c.addEventListener('pointercancel', drop);
      c.addEventListener('pointerleave', () => { if (!held && !coarse) this.heat(null); });
      // keyboard: one button per pack, shown when it has focus
      const bar = document.createElement('div'); bar.className = 'keys';
      for (const p of this.packs) {
        const b = document.createElement('button'); b.type = 'button'; b.textContent = `Turn ${NAMES[p.name]}`; b.title = 'Use the left and right arrow keys';
        const turn = d => { p.goal = (p.goal ?? p.ang) + d * (p.flat ? PI : PI / 4); this.wake(); };
        b.addEventListener('click', () => turn(1));
        b.addEventListener('keydown', e => { const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (d) { e.preventDefault(); turn(d); } });
        b.addEventListener('focus', () => { if (b.matches(':focus-visible')) { p.px = p.py = 0; this.heat(p); } });
        b.addEventListener('blur', () => this.heat(null)); bar.append(b);
      }
      this.host.append(bar);
    }
  }
  const host3d = { used: false };

  // ---------- one loop for all stages; it stops when nothing moves ----------
  let raf = 0, last = 0;
  const kick = () => { if (!raf && !document.hidden && !dead) { last = 0; raf = requestAnimationFrame(tick); } };
  function tick(now) {
    raf = 0; const dt = last ? Math.min(.05, (now - last) / 1000) : 1 / 60; let more = false;
    for (const s of stages) {
      if (!s.ready || !s.seen) continue;
      let moving = false; const n = Math.ceil(dt / .009);
      for (const p of s.packs) { let m = false; for (let i = 0; i < n; i++) m = step(p, dt / n); moving ||= m; }
      if (moving || s.dirty) { s.draw(); if (last) judge(now - last); } more ||= moving;
    }
    last = now; if (more && !dead) raf = requestAnimationFrame(tick);
  }
  // If drawing averages under 25 frames a second, use smaller shadows first, then a slightly lower pixel ratio.
  function judge(ms) {
    slow += Math.min(200, ms); if (++count < 40) return;
    if (slow / count > 40 && level < 2) {
      level++;
      if (level === 2) DPR = Math.min(DPR, 1.25);
      for (const s of stages) { if (!s.ready) continue; s.lighten(); if (level === 2) s.size(); s.dirty = true; }
    }
    slow = count = 0;
  }
  document.addEventListener('visibilitychange', kick);

  for (const h of hosts) stages.push(new Stage(h));
  const watch = new IntersectionObserver(es => { for (const e of es) { const s = stages.find(q => q.host === e.target); s.seen = e.isIntersecting; if (s.seen) s.wake(); } }, { rootMargin: '10% 0px' });
  const resize = new ResizeObserver(es => { for (const e of es) { const s = stages.find(q => q.host === e.target); if (s.ready && (s.w !== e.target.clientWidth || s.h !== e.target.clientHeight)) { s.size(); clearTimeout(s.late); s.seen ? s.draw() : (s.late = setTimeout(() => s.draw(), 300)); } } });
  window.canter3d = { stages, step: (s, dt) => { for (const p of s.packs) step(p, dt); s.draw(); } };   // for testing
  async function build(s) {
    s.started = true;
    try {
      await SET[s.kind](s); if (level) s.lighten();
      await gl.compileAsync(s.scene, s.cam); s.draw(); s.listen(); s.ready = true;
      s.host.classList.add('live'); watch.observe(s.host); resize.observe(s.host);
    } catch (err) { console.error('3D stage', s.kind, err); s.canvas.remove(); }
  }
  // The first stage is built now. The others wait until they are one screen away, or until the
  // page has been still for a moment, so building never competes with scrolling.
  let quiet = performance.now(), near = new Set();
  for (const k of ['wheel', 'touchmove', 'keydown', 'pointerdown', 'scroll']) addEventListener(k, () => { quiet = performance.now(); }, { passive: true, capture: true });
  await build(stages[0]);
  const lead = stages[0].packs[1];
  // a small turn on the first stage shows that the packs can move
  if (!still && lead) setTimeout(() => {
    if (host3d.used || lead.vel) return;
    lead.vel = 1.5; stages[0].wake();
    setTimeout(() => { if (!lead.held && !host3d.used) { lead.goal = lead.rest; stages[0].wake(); } }, 650);
  }, 900);
  const soon = new IntersectionObserver(es => { for (const e of es) { const s = stages.find(q => q.host === e.target); e.isIntersecting ? near.add(s) : near.delete(s); } }, { rootMargin: '100% 0px' });
  const queue = stages.slice(1); queue.forEach(s => soon.observe(s.host));
  while (queue.length) {
    const s = queue.find(q => near.has(q)) || (performance.now() - quiet > 1200 && !document.hidden ? queue[0] : null);
    if (!s) { await new Promise(r => setTimeout(r, 200)); continue; }
    queue.splice(queue.indexOf(s), 1); soon.unobserve(s.host); await build(s); await pause();
  }
})();
