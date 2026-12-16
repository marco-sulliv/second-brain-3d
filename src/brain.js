// Second Brain 3D: the renderer, shared by the Obsidian view.
// mountBrain(host, {notes:[{title,path,group,ts}], links:[[a,b]]}, opts) -> {destroy, getCamera}
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const THEMES = {
  Synthwave: { bg: '#12061c', bg2: '#2b0a38', acc: '#ff3d9a', pal: ['#ff3d9a', '#c86bff', '#ff7ac8', '#7a5cff', '#ff9e6b', '#e04fff', '#ffffff'], bloom: 1.05, sw: 'linear-gradient(135deg,#ff3d9a,#7a5cff)' },
  Aurora: { bg: '#03100f', bg2: '#06302a', acc: '#2fe0a0', pal: ['#3dffb0', '#29d3ff', '#a8ff5c', '#5c8bff', '#ffe66b', '#2affea', '#ffffff'], bloom: .95, sw: 'linear-gradient(135deg,#3dffb0,#29d3ff)' },
  Glacier: { bg: '#040a18', bg2: '#0c2346', acc: '#4fa8ff', pal: ['#6cc8ff', '#b6ecff', '#4f7bff', '#e0f6ff', '#8aa9ff', '#3fe0ff', '#ffffff'], bloom: 1.1, sw: 'linear-gradient(135deg,#b6ecff,#4f7bff)' },
  Ember: { bg: '#120603', bg2: '#3a1308', acc: '#ff7a2e', pal: ['#ff8a3d', '#ffc05c', '#ff5c3d', '#ffd99e', '#ff6f8a', '#ffb03d', '#fff4e0'], bloom: 1.0, sw: 'linear-gradient(135deg,#ffc05c,#ff5c3d)' },
  Mono: { bg: '#050505', bg2: '#262626', acc: '#bdbdbd', pal: ['#ffffff', '#d6d6d6', '#bdbdbd', '#e8e8e8', '#a6a6a6', '#cfcfcf', '#ffffff'], bloom: 1.15, sw: 'linear-gradient(135deg,#fff,#555)' }
};
const FORMS = ['Network', 'Brain', 'Orbs', 'Heart', 'Galaxy', 'Body', 'Grid'];
const SHOWS = [['links', 'Links'], ['labels', 'Labels'], ['dust', 'Shape dust'], ['rotate', 'Auto-rotate']];

const TEMPLATE = `
<canvas class="sb-c" aria-label="3D graph of notes"></canvas>
<div class="sb-labels"></div>
<div class="sb-brand"><div class="sb-logo"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M12 4v16M8 5a4 4 0 0 0-4 4v6a4 4 0 0 0 4 4M16 5a4 4 0 0 1 4 4v6a4 4 0 0 1-4 4"/></svg></div><div><b>SECOND BRAIN</b><small class="sb-sub"></small></div></div>
<div class="sb-top">
 <div class="sb-search"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/></svg>
  <input class="sb-q" placeholder="Search your brain…" autocomplete="off" aria-label="Search notes"><div class="sb-results sb-glass"></div></div>
 <button class="sb-pill sb-glass sb-tl" aria-pressed="false"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg><span>Time travel</span></button>
</div>
<div class="sb-mob"><button class="sb-pill sb-glass sb-bL">Brain</button><button class="sb-pill sb-glass sb-bR">View</button></div>
<aside class="sb-panel sb-glass sb-left">
 <h3>AREAS OF YOUR LIFE</h3><div class="sb-areas"></div>
 <h3>BRAIN SCAN</h3><div class="sb-stats"></div>
 <h3>MOST CONNECTED</h3><div class="sb-topn"></div>
 <h3>INSIGHTS</h3><ul class="sb-ins"></ul>
</aside>
<aside class="sb-panel sb-glass sb-right">
 <h3>THEME</h3><div class="sb-grid2 sb-themes"></div>
 <h3>FORM</h3><div class="sb-grid2 sb-forms"></div>
 <h3>SPREAD <span class="sb-spv"></span></h3><input type="range" class="sb-spread" min="0" max="100" aria-label="Spread">
 <h3>COLOR BY</h3><div class="sb-seg sb-colorby"></div>
 <h3>SHOW</h3><div class="sb-shows"></div>
 <h3>CONTROLS</h3><ul class="sb-ins"><li>Drag to orbit, scroll or pinch to zoom.</li><li>Click a star to see its links.</li><li>Click an area to isolate it.</li></ul>
</aside>
<div class="sb-tip sb-glass"></div>
<div class="sb-card sb-glass" role="dialog" aria-label="Note"><button class="sb-x" aria-label="Close">×</button><h2 class="sb-ct"></h2><div class="sb-cm"></div>
 <button class="sb-open">Open note</button><div class="sb-cl"></div></div>
<div class="sb-time sb-glass"><button class="sb-play" aria-label="Play"><svg class="sb-pi" width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M7 4v16l13-8z"/></svg></button><input type="range" class="sb-month" min="0" value="0" aria-label="Month"><div class="sb-tlab"></div></div>
<div class="sb-empty"><div><h2>No notes to show yet</h2><p>Add some notes and link them with [[double brackets]] to light up your brain.</p></div></div>`;

export function mountBrain(host, data, opts = {}) {
  const root = document.createElement('div');
  root.className = 'sb'; root.tabIndex = -1; root.innerHTML = TEMPLATE; host.appendChild(root);
  const $ = c => root.querySelector('.sb-' + c);
  const cleanup = [];
  const on = (el, ev, fn, o) => { el.addEventListener(ev, fn, o); cleanup.push(() => el.removeEventListener(ev, fn, o)) };
  let seed = 7; const rnd = () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 };

  /* ---------- data ---------- */
  const src = (data.notes || []).slice(0, 4000);
  if (!src.length) { $('empty').style.display = 'grid' }
  const counts = {}; src.forEach(n => counts[n.group] = (counts[n.group] || 0) + 1);
  let groups = Object.keys(counts).sort((a, b) => counts[b] - counts[a]);
  const AREAS = groups.length > 7 ? [...groups.slice(0, 6), 'Other'] : groups;
  const areaOf = g => { const i = AREAS.indexOf(g); return i < 0 ? AREAS.length - 1 : i };
  const mk = ts => { const d = new Date(ts); return d.getFullYear() * 12 + d.getMonth() };
  const keys = src.map(n => mk(n.ts || Date.now()));
  const k0 = src.length ? Math.min(...keys) : 0, k1 = src.length ? Math.max(...keys) : 0;
  const step = Math.max(1, Math.ceil((k1 - k0 + 1) / 36)), STEPS = Math.floor((k1 - k0) / step) + 1;
  const keyLabel = k => MONTHS[k % 12] + ' ' + Math.floor(k / 12);
  const stepLabel = s => keyLabel(Math.min(k1, k0 + s * step + step - 1));
  const nodes = src.map((n, i) => ({ id: i, t: n.title, path: n.path, a: areaOf(n.group), m: Math.floor((keys[i] - k0) / step), key: keys[i], ts: n.ts, deg: 0, nb: [] }));
  const N = nodes.length, links = [], have = new Set();
  for (const [a, b] of data.links || []) {
    if (a === b || a >= N || b >= N) continue; const k = a < b ? a + '-' + b : b + '-' + a; if (have.has(k)) continue;
    have.add(k); links.push([a, b]); nodes[a].deg++; nodes[b].deg++; nodes[a].nb.push(b); nodes[b].nb.push(a);
  }
  const byArea = AREAS.map((_, i) => nodes.filter(n => n.a === i).map(n => n.id));
  const hubs = byArea.map(ids => ids.reduce((b, i) => b < 0 || nodes[i].deg > nodes[b].deg ? i : b, -1)).filter(i => i >= 0);
  const degMax = Math.max(1, ...nodes.map(n => n.deg));
  const sizeK = Math.max(.35, Math.min(1, Math.sqrt(140 / Math.max(N, 1))));

  /* ---------- state ---------- */
  const st = { theme: 'Synthwave', form: 'Brain', spread: 20, colorBy: 'Area', links: true, labels: true, dust: true, rotate: true };
  Object.assign(st, opts.prefs || {}); Object.assign(st, { sel: -1, area: -1, month: STEPS - 1, timeOn: false });
  if (!THEMES[st.theme]) st.theme = 'Synthwave'; if (!FORMS.includes(st.form)) st.form = 'Brain';
  const save = () => { const { theme, form, spread, colorBy, links, labels, dust, rotate } = st; opts.savePrefs && opts.savePrefs({ theme, form, spread, colorBy, links, labels, dust, rotate }) };

  /* ---------- three ---------- */
  const canvas = $('c');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(50, 1, .1, 2000);
  camera.position.set(0, 20, 175);
  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true; controls.dampingFactor = .07; controls.autoRotateSpeed = .6; controls.minDistance = 25; controls.maxDistance = 500;
  if (opts.camera) { camera.position.fromArray(opts.camera.p); controls.target.fromArray(opts.camera.t) }
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 1, .5, .18);
  composer.addPass(bloom); composer.addPass(new OutputPass());

  const VS = `attribute float size;attribute float alpha;attribute vec3 color;varying vec3 vC;varying float vA;uniform float uScale;
void main(){vec4 mv=modelViewMatrix*vec4(position,1.);gl_PointSize=size*uScale/-mv.z;vC=color;vA=alpha;gl_Position=projectionMatrix*mv;}`;
  const FS = `varying vec3 vC;varying float vA;void main(){float d=length(gl_PointCoord-.5);if(d>.5)discard;float core=smoothstep(.5,.0,d);float a=pow(core,1.6)+smoothstep(.16,.0,d)*.8;gl_FragColor=vec4(vC*(.7+.6*smoothstep(.2,.0,d)),a*vA);}`;
  const mkPoints = n => {
    const g = new THREE.BufferGeometry();
    for (const [k, s] of [['position', 3], ['color', 3], ['size', 1], ['alpha', 1]]) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(Math.max(n, 1) * s), s));
    const m = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, uniforms: { uScale: { value: 500 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    const p = new THREE.Points(g, m); p.frustumCulled = false; scene.add(p); return p
  };
  const nodePts = mkPoints(N);
  const DUST = 3200; const dustPts = mkPoints(DUST);
  const lg = new THREE.BufferGeometry();
  lg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(Math.max(links.length, 1) * 6), 3));
  lg.setAttribute('color', new THREE.BufferAttribute(new Float32Array(Math.max(links.length, 1) * 6), 3));
  const lineMat = new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: .55, blending: THREE.AdditiveBlending, depthWrite: false });
  const lines = new THREE.LineSegments(lg, lineMat); lines.frustumCulled = false; scene.add(lines);
  lg.setDrawRange(0, links.length * 2);

  /* ---------- layouts ---------- */
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const jit = nodes.map(() => V(rnd() - .5, rnd() - .5, rnd() - .5).normalize().multiplyScalar(rnd()));
  const rn = nodes.map(() => [rnd(), rnd(), rnd()]);
  const fib = (i, n) => { const y = 1 - 2 * (i + .5) / n, r = Math.sqrt(1 - y * y), t = i * 2.39996; return V(Math.cos(t) * r, y, Math.sin(t) * r) };
  const force = (() => {
    const P = nodes.map(() => V((rnd() - .5) * 80, (rnd() - .5) * 80, (rnd() - .5) * 80)); const F = P.map(() => V(0, 0, 0));
    const IT = Math.round(Math.max(40, Math.min(320, 6e6 / Math.max(1, N * N)))), d = V(0, 0, 0);
    for (let it = 0; it < IT; it++) {
      const cool = 1 - it / IT; F.forEach(f => f.set(0, 0, 0));
      for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) { d.subVectors(P[i], P[j]); const l2 = Math.max(d.lengthSq(), 1); d.multiplyScalar(260 / l2 / Math.sqrt(l2)); F[i].add(d); F[j].sub(d) }
      for (const [a, b] of links) { d.subVectors(P[b], P[a]); const l = d.length() || 1; d.multiplyScalar((l - 14) * .035 / l); F[a].add(d); F[b].sub(d) }
      for (let i = 0; i < N; i++) { F[i].addScaledVector(P[i], -.012); const s = F[i].length(); if (s > 4) F[i].multiplyScalar(4 / s); P[i].addScaledVector(F[i], 1.6 * cool + .2) }
    }
    const c = P.reduce((a, p) => a.add(p), V(0, 0, 0)).multiplyScalar(1 / Math.max(N, 1)); let m = 1; P.forEach(p => { p.sub(c); m = Math.max(m, p.length()) }); P.forEach(p => p.multiplyScalar(62 / m)); return P
  })();
  const LOBES = [V(0, .25, 1), V(0, .9, -.1), V(.15, .1, -1), V(-1, -.3, .25), V(1, -.3, .25), V(0, -.75, -.75), V(0, 0, 0)];
  const brainSurf = (dir, R, inner = 1) => {
    const d = dir.clone().normalize(); const th = Math.atan2(d.z, d.x), ph = Math.acos(d.y);
    const fold = 1 + .07 * Math.sin(th * 9 + ph * 3) * Math.sin(ph * 11); const p = V(d.x * .82, d.y * .72, d.z * 1.05).multiplyScalar(R * fold * inner);
    p.x += Math.sign(d.x || 1) * R * .05; if (p.y < -R * .35) p.y = -R * .35 + (p.y + R * .35) * .5; return p
  };
  const brainNode = (n, R) => {
    const r = rn[n.id]; if (n.a === 6) return V(r[0] - .5, r[1] - .5, r[2] - .5).multiplyScalar(R * .55);
    const dir = LOBES[n.a].clone().normalize().add(V(r[0] - .5, r[1] - .5, r[2] - .5).multiplyScalar(1.15)); return brainSurf(dir, R, .93 + r[2] * .08)
  };
  const heart = (t, s) => V(16 * Math.sin(t) ** 3 * s, (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) * s + 3, 0);
  const orbC = AREAS.map((_, i) => { if (i === 6) return V(0, 0, 0); const a = i / Math.min(6, AREAS.length) * Math.PI * 2; return V(Math.cos(a) * 48, Math.sin(a * 2) * 12, Math.sin(a) * 48) });
  const orbR = byArea.map(a => 4 + Math.sqrt(a.length) * 3.4 * Math.min(1, Math.sqrt(30 / Math.max(a.length, 1)) * 1.4));
  const areaIdx = nodes.map(n => byArea[n.a].indexOf(n.id));
  const sorted = [...nodes].sort((a, b) => a.a - b.a || b.deg - a.deg);
  const gridIdx = new Map(sorted.map((n, i) => [n.id, i]));
  const cols = Math.max(4, Math.ceil(Math.sqrt(N * 1.6))), rows = Math.ceil(N / cols), gs = 120 / cols;
  const layout = f => nodes.map((n, i) => {
    const r = rn[i]; let p;
    if (f === 'Network') p = force[i].clone();
    else if (f === 'Brain') p = brainNode(n, 62);
    else if (f === 'Orbs') p = orbC[n.a].clone().add(fib(areaIdx[i], byArea[n.a].length).multiplyScalar(orbR[n.a]));
    else if (f === 'Heart') { const s = Math.sqrt(r[0]) * 2.9; p = heart(r[1] * Math.PI * 2, s); p.z = (r[2] - .5) * 2 * Math.sqrt(Math.max(0, 1 - r[0])) * 18 }
    else if (f === 'Galaxy') { const k = Math.pow(i / N, .7), rad = 6 + k * 78, arm = n.a % 3; const ang = rad * .07 + arm * Math.PI * 2 / 3 + (r[0] - .5) * .5; p = V(Math.cos(ang) * rad, (r[1] - .5) * 6 * (1 - k * .6), Math.sin(ang) * rad) }
    else if (f === 'Body') p = brainNode(n, 15).add(V(0, 52, 2));
    else { const g = gridIdx.get(i); p = V((g % cols - (cols - 1) / 2) * gs, (Math.floor(g / cols) - (rows - 1) / 2) * -gs, 0) }
    return p.addScaledVector(jit[i], st.spread * .35)
  });
  const dr = Array.from({ length: DUST }, () => [rnd(), rnd(), rnd(), rnd()]);
  const bodyW = y => { const k = [[-44, 11], [-32, 16], [-12, 13], [10, 18], [28, 22], [34, 15], [38, 5]]; for (let j = 1; j < k.length; j++)if (y <= k[j][0]) { const [a, wa] = k[j - 1], [b, wb] = k[j]; const t = (y - a) / (b - a); return wa + (wb - wa) * (t * t * (3 - 2 * t)) } return 5 };
  const dustLayout = f => dr.map(([a, b, c, d], i) => {
    if (f === 'Brain' && i < 2600) return brainSurf(V(a - .5, b - .5, c - .5), 62, .97 + d * .05);
    if (f === 'Heart' && i < 2600) { const s = .92 + d * .1, p = heart(a * Math.PI * 2, 2.9 * s); p.z = (b - .5) * 2 * 18 * Math.sqrt(1 - Math.min(1, s * s) + .15); return p }
    if (f === 'Galaxy' && i < 2900) { const rad = 3 + Math.pow(a, .8) * 120, arm = i % 3; const ang = rad * .07 + arm * Math.PI * 2 / 3 + (b - .5) * (.4 + rad / 240); return V(Math.cos(ang) * rad, (c - .5) * (10 - rad / 16), Math.sin(ang) * rad) }
    if (f === 'Body' && i < 3000) {
      if (i < 520) return brainSurf(V(a - .5, b - .5, c - .5), 15, 1).add(V(0, 52, 2));
      if (i < 820) { const p = V(a - .5, b - .5, c - .5).normalize().multiplyScalar(19); p.y *= 1.15; return p.add(V(0, 50, 1)) }
      if (i < 900) { const t = a * Math.PI * 2; return V(Math.cos(t) * 4.5, 36 + b * 9, Math.sin(t) * 4) }
      if (i < 1080) return V((a - .5) * 1.5, -40 + b * 76, -7 + (c - .5) * 1.5);
      if (i < 2500) { const y = -44 + a * 82, w = bodyW(y), t = b * Math.PI * 2; return V(Math.cos(t) * w, y, Math.sin(t) * w * .55) }
      const s = b < .5 ? -1 : 1, y = -46 - a * 48, w = 7.5 - a * 4, t = c * Math.PI * 2; return V(s * (8 - a * 2) + Math.cos(t) * w, y, Math.sin(t) * w * .8)
    }
    return V(a - .5, b - .5, c - .5).normalize().multiplyScalar(160 + d * 260)
  });
  const dustOn = f => ({ Brain: 2600, Heart: 2600, Galaxy: 2900, Body: 3000 })[f] || 0;

  /* ---------- colours ---------- */
  const curCol = nodes.map(() => new THREE.Color()), tgtCol = nodes.map(() => new THREE.Color());
  const bgC = new THREE.Color(), bgT = new THREE.Color(), BLACK = new THREE.Color(0), WHITE = new THREE.Color('#fff');
  function applyColors() {
    const T = THEMES[st.theme];
    nodes.forEach((n, i) => {
      let c;
      if (st.colorBy === 'Area') c = new THREE.Color(T.pal[n.a]);
      else if (st.colorBy === 'Links') { const k = Math.sqrt(n.deg / degMax); c = new THREE.Color(T.pal[3]).lerp(new THREE.Color(T.pal[0]), k).lerp(WHITE, k * k * .6) }
      else { const k = STEPS > 1 ? n.m / (STEPS - 1) : 1; c = new THREE.Color(T.pal[1]).lerp(new THREE.Color(T.pal[4]), k) }
      tgtCol[i].copy(c)
    });
    bgT.set(T.bg).lerp(BLACK, .35); bloom.strength = T.bloom;
    root.style.setProperty('--sb-bg', T.bg); root.style.setProperty('--sb-bg2', T.bg2); root.style.setProperty('--sb-acc', T.acc);
    renderArea()
  }

  /* ---------- animation ---------- */
  const cur = layout(st.form), dcur = dustLayout('none'); let tgt = cur.map(p => p.clone()), dtgt = dustLayout(st.form);
  const nA = new Float32Array(N), nS = new Float32Array(N), dA = new Float32Array(DUST);
  let fly = null, hover = -1, W = 1, H = 1, raf = 0, alive = true;
  function flyTo(target, dist, d) { const dir = d ? d.clone().normalize() : camera.position.clone().sub(controls.target).normalize(); fly = { t: target.clone(), p: target.clone().addScaledVector(dir, dist) } }
  function setForm(f) {
    st.form = f; tgt = layout(f); dtgt = dustLayout(f); save(); renderForms();
    flyTo(V(0, 0, 0), { Body: 200, Galaxy: 200, Grid: 170, Orbs: 190 }[f] || 175, f === 'Galaxy' ? V(.15, .75, .65) : f === 'Grid' ? V(0, 0, 1) : null)
  }
  const visible = i => !st.timeOn || nodes[i].m <= st.month;
  const clock = new THREE.Clock();
  const P = nodePts.geometry.attributes, D = dustPts.geometry.attributes, L = lg.attributes;
  const dustCol = new THREE.Color();
  function frame() {
    if (!alive) return; raf = requestAnimationFrame(frame);
    if (!W || !H) return;
    const dt = Math.min(clock.getDelta(), .05), k = 1 - Math.pow(.02, dt * 1.6), time = clock.elapsedTime;
    controls.autoRotate = st.rotate && st.sel < 0;
    if (fly) { controls.target.lerp(fly.t, k); camera.position.lerp(fly.p, k); if (camera.position.distanceTo(fly.p) < .5) fly = null }
    controls.update();
    bgC.lerp(bgT, k); renderer.setClearColor(bgC, 1);
    const focus = st.sel >= 0 ? new Set([st.sel, ...nodes[st.sel].nb]) : null;
    for (let i = 0; i < N; i++) {
      const n = nodes[i]; cur[i].lerp(tgt[i], k * (.6 + rn[i][0] * .5)); curCol[i].lerp(tgtCol[i], k);
      let a = visible(i) ? 1 : 0; if (focus && !focus.has(i)) a *= .1; if (st.area >= 0 && n.a !== st.area) a *= .1;
      nA[i] += (a - nA[i]) * k;
      const s = (2.4 + Math.sqrt(n.deg) * .85) * sizeK * (i === st.sel ? 1.8 : i === hover ? 1.4 : 1) * (1 + .06 * Math.sin(time * 1.7 + i)); nS[i] += (s - nS[i]) * k;
      P.position.setXYZ(i, cur[i].x, cur[i].y, cur[i].z); P.color.setXYZ(i, curCol[i].r, curCol[i].g, curCol[i].b); P.size.array[i] = nS[i]; P.alpha.array[i] = nA[i]
    }
    P.position.needsUpdate = P.color.needsUpdate = P.size.needsUpdate = P.alpha.needsUpdate = true;
    dustCol.set(THEMES[st.theme].pal[st.form === 'Body' ? 1 : 0]).lerp(WHITE, .25);
    const onN = st.dust ? dustOn(st.form) : 0, dim = (st.sel >= 0 || st.area >= 0) ? .45 : 1;
    for (let i = 0; i < DUST; i++) {
      dcur[i].lerp(dtgt[i], k * (.35 + dr[i][3] * .5));
      const a = (i < onN ? .42 : .14) * dim * (.6 + .4 * Math.sin(time * .8 + i)); dA[i] += (a - dA[i]) * k;
      D.position.setXYZ(i, dcur[i].x, dcur[i].y, dcur[i].z); D.color.setXYZ(i, dustCol.r, dustCol.g, dustCol.b); D.size.array[i] = i < onN ? .9 : 1.4; D.alpha.array[i] = dA[i]
    }
    D.position.needsUpdate = D.color.needsUpdate = D.size.needsUpdate = D.alpha.needsUpdate = true;
    lines.visible = st.links;
    if (st.links) {
      for (let j = 0; j < links.length; j++) {
        const [a, b] = links[j], pa = cur[a], pb = cur[b]; L.position.setXYZ(j * 2, pa.x, pa.y, pa.z); L.position.setXYZ(j * 2 + 1, pb.x, pb.y, pb.z);
        let w = Math.min(nA[a], nA[b]) * .35 * Math.max(.4, sizeK); if (st.sel >= 0 && (a === st.sel || b === st.sel)) w = Math.max(w, .95);
        L.color.setXYZ(j * 2, curCol[a].r * w, curCol[a].g * w, curCol[a].b * w); L.color.setXYZ(j * 2 + 1, curCol[b].r * w, curCol[b].g * w, curCol[b].b * w)
      }
      L.position.needsUpdate = L.color.needsUpdate = true
    }
    placeLabels();
    composer.render()
  }
  function resize() {
    W = root.clientWidth; H = root.clientHeight; if (!W || !H) return;
    renderer.setSize(W, H, false); composer.setSize(W, H); bloom.setSize(W, H); camera.aspect = W / H; camera.updateProjectionMatrix();
    const sc = H * renderer.getPixelRatio() / (2 * Math.tan(camera.fov * Math.PI / 360)); nodePts.material.uniforms.uScale.value = sc; dustPts.material.uniforms.uScale.value = sc
  }
  const ro = new ResizeObserver(resize); ro.observe(root);

  /* ---------- labels ---------- */
  const labWrap = $('labels'); let labEls = new Map();
  function rebuildLabels() {
    labWrap.innerHTML = ''; labEls = new Map();
    const s = new Set(hubs); if (st.sel >= 0) { s.add(st.sel); nodes[st.sel].nb.slice(0, 40).forEach(i => s.add(i)) }
    s.forEach(i => { const d = document.createElement('div'); d.className = 'sb-lab'; d.textContent = nodes[i].t; d.onclick = () => select(i); labWrap.appendChild(d); labEls.set(i, d) })
  }
  const pv = new THREE.Vector3();
  function placeLabels() {
    if (!st.labels) { labWrap.style.display = 'none'; return } labWrap.style.display = '';
    for (const [i, el] of labEls) {
      pv.copy(cur[i]).project(camera); const vis = pv.z < 1 && nA[i] > .3 && !(st.form === 'Body' && i !== st.sel);
      el.style.opacity = vis ? 1 : 0; el.style.pointerEvents = vis ? 'auto' : 'none';
      el.style.left = ((pv.x + 1) / 2 * W) + 'px'; el.style.top = ((1 - pv.y) / 2 * H) + 'px'
    }
  }

  /* ---------- picking ---------- */
  const tip = $('tip');
  const local = e => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top] };
  function pick(x, y) {
    let best = -1, bd = 18 * 18; for (let i = 0; i < N; i++) {
      if (nA[i] < .3) continue; pv.copy(cur[i]).project(camera); if (pv.z > 1) continue;
      const dx = (pv.x + 1) / 2 * W - x, dy = (1 - pv.y) / 2 * H - y, d = dx * dx + dy * dy; if (d < bd) { bd = d; best = i }
    } return best
  }
  on(canvas, 'pointermove', e => {
    if (e.buttons) return; const [x, y] = local(e); hover = pick(x, y); canvas.classList.toggle('sb-hov', hover >= 0);
    if (hover >= 0) { tip.style.display = 'block'; tip.textContent = nodes[hover].t + ' · ' + nodes[hover].deg + ' links'; tip.style.left = x + 14 + 'px'; tip.style.top = y + 14 + 'px' } else tip.style.display = 'none'
  });
  on(canvas, 'pointerleave', () => { hover = -1; tip.style.display = 'none' });
  let down = null;
  on(canvas, 'pointerdown', e => { down = [e.clientX, e.clientY]; root.focus({ preventScroll: true }) });
  on(canvas, 'pointerup', e => { if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 5) return; const [x, y] = local(e); select(pick(x, y)) });
  on(canvas, 'dblclick', e => { const [x, y] = local(e); const i = pick(x, y); if (i >= 0 && opts.openNote) opts.openNote(nodes[i].path) });

  /* ---------- selection ---------- */
  const fmtDate = ts => { const d = new Date(ts); return MONTHS[d.getMonth()] + ' ' + d.getDate() + ', ' + d.getFullYear() };
  function select(i) {
    st.sel = i; rebuildLabels(); const c = $('card');
    if (i < 0) { c.style.display = 'none'; syncBottom(); return }
    const n = nodes[i]; $('ct').textContent = n.t;
    $('cm').textContent = `${AREAS[n.a]} · ${n.deg} links · created ${fmtDate(n.ts)}`;
    $('open').style.display = opts.openNote ? '' : 'none';
    $('cl').innerHTML = n.deg ? [...n.nb].sort((a, b) => nodes[b].deg - nodes[a].deg).slice(0, 40).map(j => `<button data-i="${j}">${esc(nodes[j].t)}</button>`).join('') : '<span class="sb-mute">No links yet. Link it from a related note to pull it into the web.</span>';
    c.style.display = 'block'; syncBottom(); flyTo(cur[i], Math.max(70, Math.min(140, camera.position.distanceTo(controls.target))))
  }
  on($('cl'), 'click', e => { const b = e.target.closest('button'); if (b) select(+b.dataset.i) });
  on($('x'), 'click', () => select(-1));
  on($('open'), 'click', () => { if (st.sel >= 0 && opts.openNote) opts.openNote(nodes[st.sel].path) });
  on(root, 'keydown', e => { if (e.key === 'Escape') { select(-1); st.area = -1; renderArea(); $('results').style.display = 'none' } });
  function syncBottom() { $('time').style.display = st.timeOn && st.sel < 0 ? 'flex' : 'none' }

  /* ---------- search ---------- */
  const q = $('q'), res = $('results');
  on(q, 'input', () => {
    const s = q.value.trim().toLowerCase(); if (!s) { res.style.display = 'none'; return }
    const m = nodes.filter(n => n.t.toLowerCase().includes(s)).sort((a, b) => b.deg - a.deg).slice(0, 8);
    res.innerHTML = m.length ? m.map(n => `<button class="sb-row" data-i="${n.id}"><span class="sb-dot" style="color:${THEMES[st.theme].pal[n.a]}"></span>${esc(n.t)}<span class="sb-n">${n.deg}</span></button>`).join('') : '<div class="sb-row">No notes match.</div>'; res.style.display = 'block'
  });
  on(q, 'keydown', e => { if (e.key === 'Enter') { const b = res.querySelector('button'); if (b) b.click() } });
  on(res, 'click', e => { const b = e.target.closest('button'); if (!b) return; select(+b.dataset.i); res.style.display = 'none'; q.value = ''; q.blur() });

  /* ---------- left panel ---------- */
  function renderArea() {
    const T = THEMES[st.theme];
    $('areas').innerHTML = AREAS.map((a, i) => `<button class="sb-row ${st.area === i ? 'sb-on' : ''}" data-a="${i}"><span class="sb-dot" style="color:${T.pal[i]}"></span>${esc(a)}<span class="sb-n">${byArea[i].length}</span></button>`).join('');
    $('topn').innerHTML = [...nodes].sort((a, b) => b.deg - a.deg).slice(0, 5).map((n, k) => `<button class="sb-row" data-i="${n.id}"><span class="sb-rank">${k + 1}</span>${esc(n.t)}<span class="sb-n">${n.deg}</span></button>`).join('')
  }
  on($('areas'), 'click', e => { const b = e.target.closest('button'); if (!b) return; const a = +b.dataset.a; st.area = st.area === a ? -1 : a; select(-1); renderArea() });
  on($('topn'), 'click', e => { const b = e.target.closest('button'); if (b) select(+b.dataset.i) });
  {
    const avg = N ? (links.length * 2 / N).toFixed(1) : '0';
    $('sub').textContent = `${N} notes · ${links.length} links`;
    $('stats').innerHTML = [[N, 'NOTES'], [links.length, 'LINKS'], [avg, 'AVG LINKS']].map(([v, l]) => `<div class="sb-stat"><b>${v}</b><span>${l}</span></div>`).join('');
    const ins = [], orph = nodes.filter(n => !n.deg).length;
    ins.push(orph ? `${orph} note${orph > 1 ? 's' : ''} with no links yet.` : 'Every note is linked to something.');
    const mc = {}; nodes.forEach(n => mc[n.key] = (mc[n.key] || 0) + 1); const bm = Object.entries(mc).sort((a, b) => b[1] - a[1])[0];
    if (bm) ins.push(`Busiest month: <b>${esc(keyLabel(+bm[0]))}</b> · ${bm[1]} notes.`);
    const pair = {}; links.forEach(([a, b]) => { const x = nodes[a].a, y = nodes[b].a; if (x !== y) { const k = [x, y].sort().join(); pair[k] = (pair[k] || 0) + 1 } });
    const bp = Object.entries(pair).sort((a, b) => b[1] - a[1])[0];
    if (bp) { const [p1, p2] = bp[0].split(',').map(Number); ins.push(`Strongest bridge: ${esc(AREAS[p1])} ↔ ${esc(AREAS[p2])} (${bp[1]} links).`) }
    const solo = byArea.map((a, i) => [i, a.reduce((s, id) => s + nodes[id].deg, 0) / Math.max(a.length, 1)]).filter((_, i) => byArea[i].length > 1).sort((a, b) => a[1] - b[1])[0];
    if (solo && AREAS.length > 1) ins.push(`Least connected area: ${esc(AREAS[solo[0]])}, ${solo[1].toFixed(1)} links per note.`);
    if ((data.notes || []).length > N) ins.push(`Showing the first ${N} of ${(data.notes || []).length} notes.`);
    root.querySelector('.sb-left .sb-ins').innerHTML = ins.map(s => `<li>${s}</li>`).join('')
  }

  /* ---------- right panel ---------- */
  function renderThemes() { $('themes').innerHTML = Object.entries(THEMES).map(([k, T]) => `<button class="sb-chip ${st.theme === k ? 'sb-on' : ''}" data-k="${k}"><span class="sb-sw" style="background:${T.sw}"></span>${k}</button>`).join('') }
  on($('themes'), 'click', e => { const b = e.target.closest('button'); if (!b) return; st.theme = b.dataset.k; save(); renderThemes(); applyColors() });
  function renderForms() { $('forms').innerHTML = FORMS.map(f => `<button class="sb-chip ${st.form === f ? 'sb-on' : ''}" data-f="${f}">${f}</button>`).join('') }
  on($('forms'), 'click', e => { const b = e.target.closest('button'); if (b) setForm(b.dataset.f) });
  const sp = $('spread'); sp.value = st.spread; $('spv').textContent = st.spread;
  on(sp, 'input', () => { st.spread = +sp.value; $('spv').textContent = sp.value; tgt = layout(st.form); save() });
  function renderColorBy() { $('colorby').innerHTML = ['Area', 'Links', 'Age'].map(c => `<button class="${st.colorBy === c ? 'sb-on' : ''}" data-c="${c}">${c}</button>`).join('') }
  on($('colorby'), 'click', e => { const b = e.target.closest('button'); if (!b) return; st.colorBy = b.dataset.c; save(); renderColorBy(); applyColors() });
  function renderShows() { $('shows').innerHTML = SHOWS.map(([k, l]) => `<button class="sb-tog ${st[k] ? 'sb-on' : ''}" data-k="${k}" role="switch" aria-checked="${st[k]}">${l}<i></i></button>`).join('') }
  on($('shows'), 'click', e => { const b = e.target.closest('button'); if (!b) return; st[b.dataset.k] = !st[b.dataset.k]; save(); renderShows() });

  /* ---------- time travel ---------- */
  const mo = $('month'); mo.max = STEPS - 1; mo.value = STEPS - 1; let playT = null;
  function renderTime() { const c = nodes.filter(n => n.m <= st.month).length; $('tlab').textContent = `Through ${stepLabel(Math.max(0, st.month))} · ${c} of ${N} notes` }
  const stop = () => { clearInterval(playT); playT = null; $('pi').innerHTML = '<path d="M7 4v16l13-8z"/>' };
  on($('tl'), 'click', () => { st.timeOn = !st.timeOn; $('tl').classList.toggle('sb-on', st.timeOn); $('tl').setAttribute('aria-pressed', st.timeOn); if (!st.timeOn) { st.month = STEPS - 1; mo.value = st.month; stop() } renderTime(); syncBottom() });
  on(mo, 'input', () => { st.month = +mo.value; renderTime() });
  on($('play'), 'click', () => {
    if (playT) return stop(); if (st.month >= STEPS - 1) st.month = -1; $('pi').innerHTML = '<path d="M6 4h4v16H6zM14 4h4v16h-4z"/>';
    playT = setInterval(() => { st.month++; mo.value = Math.max(0, st.month); renderTime(); if (st.month >= STEPS - 1) stop() }, Math.max(150, Math.min(700, 8000 / STEPS)))
  });
  cleanup.push(stop);
  on($('bL'), 'click', () => { $('left').classList.toggle('sb-shown'); $('right').classList.remove('sb-shown') });
  on($('bR'), 'click', () => { $('right').classList.toggle('sb-shown'); $('left').classList.remove('sb-shown') });

  renderThemes(); renderForms(); renderColorBy(); renderShows(); applyColors(); rebuildLabels(); renderTime();
  curCol.forEach((c, i) => c.copy(tgtCol[i])); bgC.copy(bgT);
  resize(); frame();

  return {
    getCamera: () => ({ p: camera.position.toArray(), t: controls.target.toArray() }),
    destroy() {
      alive = false; cancelAnimationFrame(raf); ro.disconnect(); cleanup.forEach(f => f()); controls.dispose();
      scene.traverse(o => { o.geometry && o.geometry.dispose(); o.material && o.material.dispose() });
      composer.dispose && composer.dispose(); renderer.dispose(); renderer.forceContextLoss(); root.remove()
    }
  };
}
