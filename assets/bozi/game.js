// Bozi'nin Macerası — açık dünya, alçak çokgenli 3D macera (WebGL, three.js)
// Bölgeler: Kayısı Vadisi, Peribacaları. Oynanabilir karakterler: Bozi (ayı), Zıpzıp (scooter olan robot), Kartal (itfaiye aracı olan kurtarma robotu).
'use strict';

// ================= Flutter ile konuşma =================
const PREVIEW = /preview/.test(location.search);
const SHOT = (location.search.match(/shot=(\w+)/) || [])[1] || '';
function post(msg) { try { if (window.Vizir) window.Vizir.postMessage(msg); } catch (e) {} }
function say(text) { post('say:' + text); }
function sfx(name) { post('sfx:' + name); }
const spellWait = {};
function spell(id, parts, emoji, title, speech, cb) {
  if (!window.Vizir) { cb(true); return; }
  spellWait[id] = cb;
  post('spell:' + JSON.stringify({ id, parts, emoji, title, speech }));
}
window.onSpell = function (id, ok) { const cb = spellWait[id]; delete spellWait[id]; if (cb) cb(ok); };

// ================= kayıt =================
let S = {
  region: 'vadi', coins: 0, got: [], honey: [], quests: {}, cages: [], hat: 'fes', hats: ['fes'],
  char: 'bozi', items: [], crates: [], pos: {}, cp: {},
};
let saveTimer = null;
function save(now) {
  clearTimeout(saveTimer);
  const go = () => { const q = player.fly ? player.lastSafe : player.pos; S.pos[S.region] = [q.x, q.y, q.z]; post('save:' + JSON.stringify(S)); };
  if (now) go(); else saveTimer = setTimeout(go, 1200);
}

// ================= sahne =================
THREE.ColorManagement.enabled = true;
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputEncoding = THREE.sRGBEncoding;
document.body.prepend(renderer.domElement);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(55, window.innerWidth / window.innerHeight, 0.1, 600);
const hemi = new THREE.HemisphereLight(0xdff1ff, 0x5b7d3a, 0.75);
const sunLight = new THREE.DirectionalLight(0xfff1d6, 1.35);
sunLight.castShadow = true;
sunLight.shadow.mapSize.set(2048, 2048);
Object.assign(sunLight.shadow.camera, { left: -32, right: 32, top: 32, bottom: -32, near: 1, far: 140 });
sunLight.shadow.bias = -0.0006;
sunLight.shadow.normalBias = 0.04;
scene.add(hemi, sunLight, sunLight.target);

function rnd(i) { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); }
function smooth(a, b, x) { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); }
function mat(color, o = {}) { return new THREE.MeshStandardMaterial(Object.assign({ color, roughness: 0.85, metalness: 0, flatShading: true }, o)); }
function soft(color, o = {}) { return mat(color, Object.assign({ flatShading: false, roughness: .7 }, o)); }
function shadowy(o) { o.traverse(c => { if (c.isMesh) { c.castShadow = true; c.receiveShadow = true; } }); return o; }
function mesh(geo, m, x = 0, y = 0, z = 0) { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); return o; }

// ================= dünya nesneleri (bölge kurulunca dolar) =================
const SIZE = 150, HALF = SIZE / 2, WATER = 0;
let R = null;               // geçerli bölge
const platforms = [], pillars = [], bouncers = [], coins = [], crates = [], flags = [], npcs = [], cages = [];
const honeyJars = [], fogs = [], pickups = [], gates = [], clouds = [];
let heightAt = () => 0;

function addPlatform(x, y, z, w, d, color = 0xb5793f, move = null, thick = 0.5, look = null) {
  const m = look || shadowy(new THREE.Mesh(new THREE.BoxGeometry(w, thick, d), mat(color)));
  m.position.set(x, y - (look ? 0 : thick / 2), z); scene.add(m);
  const p = { x, y, z, w, d, mesh: m, move, base: { x, y, z }, dy: 0, off: look ? 0 : thick / 2 };
  platforms.push(p); return p;
}
function addPillar(x, z, r, top) { pillars.push({ x, z, r, top }); }

// ---------- arazi ----------
function buildTerrain() {
  const seg = 110;
  let g = new THREE.PlaneGeometry(SIZE, SIZE, seg, seg);
  g.rotateX(-Math.PI / 2);
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) pos.setY(i, heightAt(pos.getX(i), pos.getZ(i)) + (rnd(i) - 0.5) * 0.18);
  g = g.toNonIndexed(); g.computeVertexNormals();
  const p2 = g.attributes.position, n2 = g.attributes.normal;
  const col = new Float32Array(p2.count * 3), c = new THREE.Color();
  for (let i = 0; i < p2.count; i += 3) {
    const x = (p2.getX(i) + p2.getX(i + 1) + p2.getX(i + 2)) / 3, y = (p2.getY(i) + p2.getY(i + 1) + p2.getY(i + 2)) / 3,
      z = (p2.getZ(i) + p2.getZ(i + 1) + p2.getZ(i + 2)) / 3;
    c.setHex(R.color(x, y, z, n2.getY(i), rnd(i * 0.37)));
    for (let j = 0; j < 3; j++) { col[(i + j) * 3] = c.r; col[(i + j) * 3 + 1] = c.g; col[(i + j) * 3 + 2] = c.b; }
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const ground = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.95 }));
  ground.receiveShadow = true; scene.add(ground);
  const wg = new THREE.PlaneGeometry(SIZE, SIZE, 60, 60); wg.rotateX(-Math.PI / 2);
  const water = new THREE.Mesh(wg, new THREE.MeshStandardMaterial({ color: R.water || 0x3fb6ec, transparent: true, opacity: 0.8, roughness: 0.15, metalness: 0.1, flatShading: true }));
  water.position.y = WATER; water.receiveShadow = true; scene.add(water); R.waterMesh = water;
}
function buildSky() {
  const g = new THREE.SphereGeometry(400, 32, 16);
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: new THREE.Color(R.sky[0]) }, bot: { value: new THREE.Color(R.sky[1]) } },
    vertexShader: 'varying vec3 p; void main(){ p = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: 'uniform vec3 top; uniform vec3 bot; varying vec3 p; void main(){ float h = clamp(normalize(p).y*1.6, 0.0, 1.0); gl_FragColor = vec4(mix(bot, top, pow(h, 0.8)), 1.0); }',
  });
  scene.add(new THREE.Mesh(g, m));
  scene.fog = new THREE.Fog(new THREE.Color(R.sky[1]), 45, 150);
  const sun = mesh(new THREE.CircleGeometry(16, 24), new THREE.MeshBasicMaterial({ color: 0xfff4c2, fog: false }), 150, 160, -260); sun.lookAt(0, 0, 0); scene.add(sun);
  const glow = mesh(new THREE.CircleGeometry(34, 24), new THREE.MeshBasicMaterial({ color: 0xfff7d6, transparent: true, opacity: .35, fog: false }), 151.5, 161.6, -262.6); glow.lookAt(0, 0, 0); scene.add(glow);
  hemi.color.setHex(R.hemi[0]); hemi.groundColor.setHex(R.hemi[1]);
  for (let i = 0; i < 12; i++) {
    const cg = new THREE.Group(); const cm = mat(0xffffff, { roughness: 1 });
    for (let k = 0; k < 4; k++) { const b = mesh(new THREE.IcosahedronGeometry(2 + rnd(i * 4 + k) * 1.8, 0), cm, k * 2.2 - 3, rnd(k + i) * 1.2, rnd(k * i) * 1.5); b.scale.y = .6; cg.add(b); }
    cg.position.set((rnd(i) - .5) * 220, 32 + rnd(i + 1) * 14, (rnd(i + 2) - .5) * 220); scene.add(cg); clouds.push(cg);
  }
}
function edgeMountains(x, z) {
  const de = Math.max(Math.abs(x), Math.abs(z));
  return Math.pow(smooth(52, 74, de), 1.5) * 26 * (0.7 + 0.3 * Math.sin(x * 0.2 + z * 0.17));
}
function lineDist(lines, x, z) {
  let d = 1e9;
  for (const line of lines) for (let i = 0; i < line.length - 1; i++) {
    const [ax, az] = line[i], [bx, bz] = line[i + 1];
    const vx = bx - ax, vz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * vx + (z - az) * vz) / (vx * vx + vz * vz)));
    d = Math.min(d, Math.hypot(x - ax - vx * t, z - az - vz * t));
  }
  return d;
}

// ---------- ortak süsler ----------
function tree(x, z, s = 1, kind = 'yaprak') {
  const y = heightAt(x, z), g = new THREE.Group();
  g.add(mesh(new THREE.CylinderGeometry(0.22 * s, 0.32 * s, 2 * s, 6), mat(0x8a5a35), 0, s, 0));
  const leafCol = kind === 'kuru' ? 0x9caf5a : kind === 'kayisi' ? 0x5fbf3f : [0x4caf50, 0x5cbf4a, 0x43a047][Math.floor(rnd(x * z) * 3)];
  const leaf = mat(leafCol);
  for (let i = 0; i < 3; i++) {
    const b = mesh(new THREE.IcosahedronGeometry((1.2 - i * 0.18) * s, 0), leaf, (rnd(x + i) - .5) * .8 * s, (2.2 + i * 0.75) * s, (rnd(z + i) - .5) * .8 * s);
    b.rotation.set(rnd(i + x), rnd(i + z), 0); g.add(b);
  }
  if (kind === 'kayisi') {
    const fm = soft(0xffa726);
    for (let i = 0; i < 7; i++) { const a = i * 0.9; g.add(mesh(new THREE.SphereGeometry(0.16 * s, 8, 6), fm, Math.cos(a) * s, (2.2 + (i % 3) * 0.6) * s, Math.sin(a) * s)); }
  }
  g.position.set(x, y - 0.1, z); g.rotation.y = rnd(x - z) * 6;
  scene.add(shadowy(g)); addPillar(x, z, 0.45 * s, y + 2 * s);
}
function rock(x, z, s, col = 0x9e9e9e) {
  const y = heightAt(x, z);
  const m = shadowy(mesh(new THREE.DodecahedronGeometry(s, 0), mat(col), x, y + s * 0.3, z));
  m.rotation.set(rnd(x), rnd(z), rnd(x + z)); m.scale.y = 0.7; scene.add(m);
  addPillar(x, z, s * 0.85, y + s * 0.9);
}
function house(x, z, rot, wall = 0xfff3e0, roof = 0xd84315) {
  const y = heightAt(x, z), g = new THREE.Group();
  g.add(mesh(new THREE.BoxGeometry(4, 2.8, 3.4), mat(wall), 0, 1.4, 0));
  const r = mesh(new THREE.ConeGeometry(3.4, 1.8, 4), mat(roof), 0, 3.7, 0); r.rotation.y = Math.PI / 4; r.scale.z = 0.85; g.add(r);
  g.add(mesh(new THREE.BoxGeometry(0.9, 1.6, 0.1), mat(0x6d4c41), 0, 0.8, 1.72));
  for (const sx of [-1.2, 1.2]) g.add(mesh(new THREE.BoxGeometry(0.7, 0.7, 0.1), mat(0x81d4fa, { roughness: .3 }), sx, 1.7, 1.72));
  g.add(mesh(new THREE.BoxGeometry(0.5, 1.2, 0.5), mat(0x8d6e63), 1.1, 4, -0.6));
  g.position.set(x, y, z); g.rotation.y = rot; scene.add(shadowy(g));
  addPillar(x, z, 2.3, y + 2.8);
}
function fence(x1, z1, x2, z2) {
  const n = Math.ceil(Math.hypot(x2 - x1, z2 - z1) / 1.2), wood = mat(0xc89b6d);
  for (let i = 0; i <= n; i++) {
    const x = x1 + (x2 - x1) * i / n, z = z1 + (z2 - z1) * i / n, y = heightAt(x, z);
    scene.add(shadowy(mesh(new THREE.BoxGeometry(0.16, 1, 0.16), wood, x, y + 0.5, z)));
    if (i < n) {
      const nx = x1 + (x2 - x1) * (i + 1) / n, nz = z1 + (z2 - z1) * (i + 1) / n;
      const rail = mesh(new THREE.BoxGeometry(0.08, 0.12, Math.hypot(nx - x, nz - z)), wood, (x + nx) / 2, y + 0.7, (z + nz) / 2);
      rail.lookAt(nx, y + 0.7, nz); scene.add(rail);
    }
  }
}
function mushroom(x, z) {
  const y = heightAt(x, z), g = new THREE.Group();
  g.add(mesh(new THREE.CylinderGeometry(0.35, 0.45, 1, 8), mat(0xfff8e1), 0, .5, 0));
  g.add(mesh(new THREE.SphereGeometry(1.2, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), soft(0xe53935), 0, .95, 0));
  for (let i = 0; i < 6; i++) { const a = i * 1.05; g.add(mesh(new THREE.SphereGeometry(.17, 6, 4), mat(0xffffff), Math.cos(a) * .75, 1.55, Math.sin(a) * .75)); }
  g.position.set(x, y, z); scene.add(shadowy(g));
  bouncers.push({ x, z, top: y + 2.1, mesh: g, t: 0 });
  for (let k = 0; k < 4; k++) coinAt(x, y + 5 + k * 1.4, z);
}
function grass(colA, colB, n = 700, ok = (x, z, y) => true) {
  const im = new THREE.InstancedMesh(new THREE.ConeGeometry(0.12, 0.5, 4), mat(colA), n);
  const fl = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.13, 0), new THREE.MeshStandardMaterial({ roughness: .6 }), 260);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(1, 1, 1), p = new THREE.Vector3();
  let a = 0, f = 0;
  const cols = colB.map(h => new THREE.Color(h));
  for (let i = 0; i < 4000 && (a < n || f < 260); i++) {
    const x = (rnd(i * 3.1) - .5) * 120, z = (rnd(i * 7.7) - .5) * 120, y = heightAt(x, z);
    if (y < 0.7 || y > 15 || !ok(x, z, y)) continue;
    p.set(x, y + 0.2, z);
    if (a < n) { q.setFromEuler(new THREE.Euler(0, rnd(i) * 6, (rnd(i + 1) - .5) * .4)); m4.compose(p, q, sc); im.setMatrixAt(a++, m4); }
    if (f < 260 && rnd(i + 2) < .35) { p.y += .15; m4.compose(p, q, sc); fl.setMatrixAt(f, m4); fl.setColorAt(f++, cols[Math.floor(rnd(i + 5) * cols.length)]); }
  }
  im.count = a; fl.count = f; scene.add(im, fl);
}
// kontrol noktası bayrağı
function flagAt(id, x, z) {
  const y = heightAt(x, z), g = new THREE.Group();
  g.add(mesh(new THREE.CylinderGeometry(.06, .06, 2.6, 6), mat(0xeeeeee), 0, 1.3, 0));
  const cloth = mesh(new THREE.PlaneGeometry(1, .65), new THREE.MeshStandardMaterial({ color: 0x9e9e9e, side: THREE.DoubleSide }), .5, 2.25, 0); g.add(cloth);
  g.add(mesh(new THREE.CylinderGeometry(.35, .45, .2, 10), mat(0x8d6e63), 0, .1, 0));
  g.position.set(x, y, z); scene.add(shadowy(g));
  const f = { id: R.id + ':' + id, x, z, y, cloth, on: false }; flags.push(f); return f;
}
// sürpriz kasa: B ile çarp ya da üstüne zıpla
function crateAt(id, x, y0, z) {
  const key = R.id + ':' + id; if (S.crates.includes(key)) return;
  const y = y0 ?? heightAt(x, z);
  const g = new THREE.Group();
  g.add(mesh(new THREE.BoxGeometry(1.1, 1.1, 1.1), mat(0xc58a4a), 0, .55, 0));
  const band = mat(0x8d5a2b);
  for (const [sx, sz, w, d] of [[0, .56, 1.12, .08], [0, -.56, 1.12, .08], [.56, 0, .08, 1.12], [-.56, 0, .08, 1.12]]) g.add(mesh(new THREE.BoxGeometry(w, .15, d), band, sx, .9, sz));
  const q = mesh(new THREE.OctahedronGeometry(.25), new THREE.MeshStandardMaterial({ color: 0xffd54f, emissive: 0x6a4a00 }), 0, 1.4, 0); g.add(q);
  g.position.set(x, y, z); scene.add(shadowy(g));
  crates.push({ key, x, y, z, mesh: g, q, broken: false });
}

// ================= karakter modelleri =================
function bearModel(body = 0x9a6a3f, belly = 0xe8c49a) {
  const g = new THREE.Group();
  const B = soft(body, { roughness: .8 }), L = soft(belly, { roughness: .8 }), dark = soft(0x2b1d14, { roughness: .4 });
  const torso = mesh(new THREE.SphereGeometry(0.55, 16, 12), B, 0, .85, 0); torso.scale.set(1, 1.1, .9); g.add(torso);
  const tum = mesh(new THREE.SphereGeometry(0.38, 14, 10), L, 0, .8, .3); tum.scale.set(1, 1.1, .6); g.add(tum);
  const head = new THREE.Group(); head.position.y = 1.65; g.add(head);
  const hd = mesh(new THREE.SphereGeometry(0.5, 18, 14), B); hd.scale.set(1.05, .95, .95); head.add(hd);
  const snout = mesh(new THREE.SphereGeometry(0.22, 12, 10), L, 0, -.1, .42); snout.scale.set(1.15, .8, .9); head.add(snout);
  const nose = mesh(new THREE.SphereGeometry(0.08, 10, 8), dark, 0, -.02, .62); nose.scale.set(1.3, .9, 1); head.add(nose);
  for (const sx of [-1, 1]) {
    const ear = mesh(new THREE.SphereGeometry(0.16, 10, 8), B, sx * .36, .38, -.02); ear.scale.z = .6; head.add(ear);
    const ein = mesh(new THREE.SphereGeometry(0.09, 8, 6), L, sx * .36, .38, .06); ein.scale.z = .4; head.add(ein);
    head.add(mesh(new THREE.SphereGeometry(0.075, 10, 8), dark, sx * .18, .1, .44));
    head.add(mesh(new THREE.SphereGeometry(0.025, 6, 4), new THREE.MeshBasicMaterial({ color: 0xffffff }), sx * .18 + .02, .13, .51));
    const cheek = mesh(new THREE.SphereGeometry(0.07, 8, 6), new THREE.MeshStandardMaterial({ color: 0xff8a80, transparent: true, opacity: .6 }), sx * .3, -.06, .38); cheek.scale.z = .4; head.add(cheek);
  }
  const limbs = {};
  for (const [k, sx, y, len] of [['la', -1, 1.05, .42], ['ra', 1, 1.05, .42], ['ll', -1, .38, .38], ['rl', 1, .38, .38]]) {
    const pivot = new THREE.Group(); pivot.position.set(sx * (k[1] === 'a' ? 0.52 : 0.25), y, 0);
    pivot.add(mesh(new THREE.CapsuleGeometry(0.15, len, 4, 10), B, 0, -len / 2, 0));
    const paw = mesh(new THREE.SphereGeometry(0.16, 10, 8), L, 0, -len - .05, 0); paw.scale.set(1, .7, 1.2); pivot.add(paw);
    g.add(pivot); limbs[k] = pivot;
  }
  g.add(mesh(new THREE.SphereGeometry(0.13, 8, 6), B, 0, .55, -.5));
  g.userData = { head, limbs, hatY: .42, headY: 1.65 };
  return shadowy(g);
}
// ---------- oyuncak görünümü: yuvarlatılmış kutu, yay, yıldız, yumuşak yansıma ----------
function rbox(w, h, d, r, seg = 4) {
  r = Math.min(r, w / 2, h / 2, d / 2) * .999;
  const n = seg * 2 + 1, g = new THREE.BoxGeometry(1, 1, 1, n, n, n);
  const P = g.attributes.position, N = g.attributes.normal, half = [w / 2, h / 2, d / 2];
  const p = new THREE.Vector3(), c = new THREE.Vector3(), nn = new THREE.Vector3(), q = [0, 0, 0];
  for (let i = 0; i < P.count; i++) {
    const t = [P.getX(i), P.getY(i), P.getZ(i)];
    for (let k = 0; k < 3; k++) {
      const s = Math.abs(t[k]) * 2, inner = half[k] - r;
      q[k] = Math.sign(t[k]) * (s <= .5 ? s / .5 * inner : inner + (s - .5) / .5 * r);
    }
    p.set(q[0], q[1], q[2]);
    c.set(Math.max(r - half[0], Math.min(half[0] - r, p.x)), Math.max(r - half[1], Math.min(half[1] - r, p.y)), Math.max(r - half[2], Math.min(half[2] - r, p.z)));
    nn.subVectors(p, c).normalize();
    p.copy(c).addScaledVector(nn, r);
    P.setXYZ(i, p.x, p.y, p.z); N.setXYZ(i, nn.x, nn.y, nn.z);
  }
  return g;
}
class Coil extends THREE.Curve {
  constructor(r, h, turns) { super(); this.r = r; this.h = h; this.turns = turns; }
  getPoint(t, o = new THREE.Vector3()) { const a = t * Math.PI * 2 * this.turns; return o.set(Math.cos(a) * this.r, -t * this.h, Math.sin(a) * this.r); }
}
function coil(r, h, turns, tube, m) { return new THREE.Mesh(new THREE.TubeGeometry(new Coil(r, h, turns), turns * 16, tube, 7), m); }
function starGeo(R, r, depth) {
  const s = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const a = Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r : R;
    if (i) s.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); else s.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
  }
  const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelThickness: depth * .7, bevelSize: R * .14, bevelSegments: 3 });
  g.center(); return g;
}
// karakterler için stüdyo ışığı yansıması (parlak oyuncak plastiği gibi)
let toyEnvTex;
function toyEnv() {
  if (toyEnvTex !== undefined) return toyEnvTex;
  toyEnvTex = null;
  try {
    const es = new THREE.Scene(), geo = new THREE.SphereGeometry(10, 32, 16), P = geo.attributes.position, cols = [];
    const top = new THREE.Color(0xbfe3ff), mid = new THREE.Color(0xfff8ee), bot = new THREE.Color(0x7d8f63), c = new THREE.Color();
    for (let i = 0; i < P.count; i++) { const y = P.getY(i) / 10; (y > 0 ? c.copy(mid).lerp(top, y) : c.copy(mid).lerp(bot, Math.min(1, -y * 1.6))); cols.push(c.r, c.g, c.b); }
    geo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
    es.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ side: THREE.BackSide, vertexColors: true })));
    for (const [x, y, z, w, h, k] of [[5, 6, 6, 7, 5, 3.2], [-7, 3, 2, 4, 6, 1.4], [0, 2, -8, 8, 3, 1.1]]) {
      const m = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide }); m.color.multiplyScalar(k);
      const l = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m); l.position.set(x, y, z); l.lookAt(0, 0, 0); es.add(l);
    }
    const pm = new THREE.PMREMGenerator(renderer);
    toyEnvTex = pm.fromScene(es, 0.03).texture; pm.dispose();
  } catch (e) { toyEnvTex = null; }
  return toyEnvTex;
}
function toy(color, o = {}, env = .75) {
  const m = new THREE.MeshStandardMaterial(Object.assign({ color, roughness: .36, metalness: 0 }, o));
  const e = toyEnv(); if (e) { m.envMap = e; m.envMapIntensity = env; }
  return m;
}

// Zıpzıp: küçük, yuvarlak, gök mavisi-krem yardımcı robot. Yüzü ekran, bacakları yay. B ile scooter olur.
function zipzipModel(c = {}) {
  const g = new THREE.Group();
  const blue = toy(c.body ?? 0x6cc4ec), cream = toy(c.cream ?? 0xf3ecdc, { roughness: .42 }), yel = toy(c.pad ?? 0xf6c42e, { roughness: .38 });
  const steel = toy(0xc3c9d0, { metalness: .85, roughness: .28 }, 1);
  const screenM = toy(0x0b1530, { roughness: .1 }, 1.1);
  const glow = new THREE.MeshBasicMaterial({ color: c.eyes ?? 0x47f3ff });
  const bulb = new THREE.MeshStandardMaterial({ color: 0xffe36b, emissive: 0xffc928, emissiveIntensity: 1.1, roughness: .3 });
  // gövde: yumurta; üstü mavi, altı krem; yanlarda sarı yastıklar
  const body = mesh(new THREE.SphereGeometry(.38, 32, 22), blue, 0, .9, 0); body.scale.set(1, 1.02, .92); g.add(body);
  const belly = mesh(new THREE.SphereGeometry(.386, 32, 22, 0, Math.PI * 2, 1.72, Math.PI - 1.72), cream, 0, .9, 0); belly.scale.copy(body.scale); g.add(belly);
  for (const sx of [-1, 1]) { const p = mesh(rbox(.11, .16, .26, .05), yel, sx * .35, .84, .02); p.rotation.z = sx * .2; g.add(p); }
  const bp = mesh(rbox(.34, .13, .1, .05), yel, 0, .86, -.325); bp.rotation.x = .25; g.add(bp);
  const star = mesh(starGeo(.085, .04, .03), bulb, 0, 1.04, .345); star.rotation.x = -.33; g.add(star);
  g.add(mesh(new THREE.CylinderGeometry(.17, .19, .12, 24), cream, 0, 1.3, 0));
  // kafa: büyük yuvarlak, önde krem çerçeveli ekran yüz
  const head = new THREE.Group(); head.position.y = 1.72; g.add(head);
  const hs = mesh(new THREE.SphereGeometry(.48, 36, 26), blue); hs.scale.set(1, .9, .94); head.add(hs);
  const back = mesh(new THREE.SphereGeometry(.485, 24, 16, Math.PI * 1.5 - .5, 1.0, .28, .85), cream); back.scale.copy(hs.scale); head.add(back);
  head.add(mesh(rbox(.8, .64, .3, .17), cream, 0, -.02, .31));
  head.add(mesh(rbox(.7, .55, .3, .15), screenM, 0, -.02, .34));
  for (const sx of [-1, 1]) { const e = mesh(new THREE.RingGeometry(.042, .082, 32), glow, sx * .15, .03, .492); e.scale.y = 1.12; head.add(e); }
  const smile = mesh(new THREE.TorusGeometry(.075, .017, 8, 24, Math.PI), glow, 0, -.11, .492); smile.rotation.z = Math.PI; head.add(smile);
  const shine = mesh(new THREE.CircleGeometry(.06, 18), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .22 }), .21, .15, .493); shine.scale.set(1.5, .6, 1); shine.rotation.z = .5; head.add(shine);
  for (const sx of [-1, 1]) {
    const ear = mesh(new THREE.CylinderGeometry(.13, .14, .12, 28), blue, sx * .46, -.02, 0); ear.rotation.z = Math.PI / 2; head.add(ear);
    const cap = mesh(new THREE.CylinderGeometry(.095, .095, .05, 28), cream, sx * .525, -.02, 0); cap.rotation.z = Math.PI / 2; head.add(cap);
  }
  // yaylı anten, ucunda parlayan top
  const top = new THREE.Group(); top.position.y = .41; head.add(top);
  top.add(mesh(new THREE.CylinderGeometry(.07, .09, .07, 20), blue));
  const ac = coil(.035, .18, 5, .012, steel); ac.position.y = .21; top.add(ac);
  top.add(mesh(new THREE.SphereGeometry(.075, 20, 14), bulb, 0, .28, 0));
  // kollar: omuz topu, yay, kalın ön kol (sarı yastıklı), krem eldiven
  const limbs = {};
  for (const [k, sx] of [['la', -1], ['ra', 1]]) {
    const pv = new THREE.Group(); pv.position.set(sx * .37, 1.1, 0);
    pv.add(mesh(new THREE.SphereGeometry(.09, 18, 12), blue));
    const sc = coil(.045, .16, 4, .013, steel); sc.position.y = -.05; pv.add(sc);
    pv.add(mesh(rbox(.19, .27, .2, .085), blue, 0, -.33, 0));
    pv.add(mesh(rbox(.06, .17, .14, .03), yel, sx * .1, -.33, 0));
    const hand = mesh(new THREE.SphereGeometry(.078, 16, 12), cream, 0, -.5, .01); hand.scale.set(1.1, .9, 1); pv.add(hand);
    const th = mesh(new THREE.CapsuleGeometry(.026, .05, 4, 10), cream, -sx * .06, -.47, .05); th.rotation.z = sx * .6; pv.add(th);
    g.add(pv); limbs[k] = pv;
  }
  // bacaklar: mavi bağlantı, yay, krem burunlu yuvarlak ayak
  for (const [k, sx] of [['ll', -1], ['rl', 1]]) {
    const pv = new THREE.Group(); pv.position.set(sx * .17, .5, 0);
    pv.add(mesh(new THREE.SphereGeometry(.075, 16, 12), blue));
    const lc = coil(.055, .22, 5, .016, steel); lc.position.y = -.02; pv.add(lc);
    const foot = new THREE.Group(); foot.position.set(0, -.37, .03); pv.add(foot);
    foot.add(mesh(rbox(.25, .2, .32, .1), blue, 0, .03, 0));
    foot.add(mesh(rbox(.27, .09, .36, .045), cream, 0, -.08, .02));
    foot.add(mesh(rbox(.24, .12, .12, .06), cream, 0, -.02, .14));
    g.add(pv); limbs[k] = pv;
  }
  g.userData = { head, limbs, hatY: .4, headY: 1.72, topper: top, wobble: top };
  return shadowy(g);
}

// Kartal: iri, cesur kurtarma robotu; kar beyazı ve ateş turuncusu. Sırtında merdiven, B ile itfaiye aracı olur.
function kartalModel() {
  const g = new THREE.Group();
  const white = toy(0xf3f4f6, { roughness: .34 }), orange = toy(0xf25a1e, { roughness: .36 }), dark = toy(0x3b3f47, { roughness: .5, metalness: .25 }, .5);
  const gold = toy(0xd9a547, { metalness: .8, roughness: .28 }, 1.1), silver = toy(0xb9bfc7, { metalness: .7, roughness: .3 }, 1);
  const black = toy(0x1d1f24, { roughness: .8 }, .2), visorM = toy(0x0e4c57, { roughness: .08 }, 1.2);
  const glow = new THREE.MeshBasicMaterial({ color: 0x5ff6ff });
  const amber = new THREE.MeshStandardMaterial({ color: 0xffb21e, emissive: 0xff8a00, emissiveIntensity: .9, roughness: .25 });
  const beam = new THREE.MeshStandardMaterial({ color: 0xff6a1a, emissive: 0xff4a00, emissiveIntensity: .7, roughness: .2 });
  // bel, kemer, kalça
  g.add(mesh(rbox(.6, .22, .4, .1), white, 0, 1.12, 0));
  g.add(mesh(rbox(.66, .11, .44, .05), orange, 0, 1.27, 0));
  g.add(mesh(rbox(.52, .2, .36, .08), dark, 0, 1.38, 0));
  // gövde: üstü beyaz, ortası V biçiminde turuncu, altın çizgili
  g.add(mesh(rbox(.84, .56, .52, .2), white, 0, 1.72, 0));
  for (const sx of [-1, 1]) {
    const half = new THREE.Group(); half.position.set(sx * .21, 1.54, 0); half.rotation.z = sx * .16; g.add(half);
    half.add(mesh(rbox(.47, .3, .545, .11), orange));
    half.add(mesh(rbox(.48, .035, .555, .016), gold, 0, .15, 0));
  }
  // göğüste kartal amblemi
  const em = new THREE.Group(); em.position.set(0, 1.84, .27); g.add(em);
  em.add(mesh(rbox(.2, .15, .03, .05), orange, 0, -.005, 0));
  const wing = new THREE.Shape([[.02, .01], [.16, .07], [.175, .045], [.145, .03], [.165, .01], [.13, .0], [.145, -.025], [.1, -.03], [.11, -.05], [.03, -.045]].map(([x, y]) => new THREE.Vector2(x, y)));
  const wg = new THREE.ExtrudeGeometry(wing, { depth: .012, bevelEnabled: true, bevelThickness: .006, bevelSize: .005, bevelSegments: 2 });
  for (const sx of [-1, 1]) { const w = mesh(wg, gold, 0, .0, .015); w.scale.x = sx; em.add(w); }
  em.add(mesh(new THREE.SphereGeometry(.035, 14, 10), gold, 0, .025, .03));
  const tail = mesh(new THREE.ConeGeometry(.035, .07, 3), gold, 0, -.055, .025); tail.rotation.z = Math.PI; em.add(tail);
  // boyun ve altın yaka
  g.add(mesh(new THREE.CylinderGeometry(.14, .16, .14, 20), dark, 0, 2.03, 0));
  const collar = mesh(new THREE.TorusGeometry(.21, .035, 10, 32), gold, 0, 1.99, 0); collar.rotation.x = Math.PI / 2; g.add(collar);
  // kask: beyaz, gümüş gülen çene, tek geniş camgöbeği vizör, tepede turuncu ikaz lambası
  const head = new THREE.Group(); head.position.y = 2.35; head.scale.setScalar(1.15); g.add(head);
  head.add(mesh(new THREE.SphereGeometry(.32, 36, 26), white));
  const face = mesh(new THREE.SphereGeometry(.23, 30, 22), silver, 0, -.1, .14); face.scale.set(1.05, .95, .85); head.add(face);
  head.add(mesh(new THREE.CylinderGeometry(.334, .334, .14, 40, 1, false, -1.05, 2.1), visorM, 0, .04, 0));
  head.add(mesh(new THREE.CylinderGeometry(.338, .338, .042, 40, 1, true, -.8, 1.6), glow, 0, .045, 0));
  const mouth = mesh(new THREE.CircleGeometry(.1, 28, Math.PI, Math.PI), black, 0, -.115, .336); mouth.scale.y = .85; head.add(mouth);
  head.add(mesh(new THREE.PlaneGeometry(.17, .03), new THREE.MeshBasicMaterial({ color: 0xf4f4f4 }), 0, -.13, .337));
  for (const sx of [-1, 1]) {
    const ear = mesh(new THREE.CylinderGeometry(.085, .09, .08, 24), orange, sx * .31, .02, -.02); ear.rotation.z = Math.PI / 2; head.add(ear);
    const ei = mesh(new THREE.CylinderGeometry(.05, .05, .02, 20), white, sx * .355, .02, -.02); ei.rotation.z = Math.PI / 2; head.add(ei);
  }
  const top = new THREE.Group(); top.position.y = .3; head.add(top);
  top.add(mesh(new THREE.CylinderGeometry(.085, .095, .06, 24), white, 0, .03, 0));
  top.add(mesh(new THREE.CylinderGeometry(.06, .075, .12, 24), beam, 0, .12, 0));
  top.add(mesh(new THREE.SphereGeometry(.06, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), beam, 0, .18, 0));
  // omuz zırhları: beyaz, altı turuncu, yanlarda amber lamba
  for (const sx of [-1, 1]) {
    const sh = new THREE.Group(); sh.position.set(sx * .57, 1.92, 0); g.add(sh);
    sh.add(mesh(rbox(.42, .32, .44, .15), white));
    sh.add(mesh(rbox(.44, .1, .46, .05), orange, 0, -.15, 0));
    sh.add(mesh(rbox(.43, .025, .45, .012), gold, 0, -.205, 0));
    const lp = new THREE.Group(); lp.position.set(sx * .165, .01, .17); lp.rotation.y = sx * .78; sh.add(lp);
    const lens = mesh(new THREE.CylinderGeometry(.068, .068, .04, 24), amber); lens.rotation.x = Math.PI / 2; lp.add(lens);
    lp.add(mesh(new THREE.TorusGeometry(.072, .014, 8, 24), gold, 0, 0, .012));
  }
  // sırt: turuncu plaka, iki kısa kanat, katlanmış kurtarma merdiveni
  g.add(mesh(rbox(.66, .5, .12, .06), orange, 0, 1.72, -.27));
  for (const sx of [-1, 1]) {
    const w = new THREE.Group(); w.position.set(sx * .36, 1.82, -.33); w.rotation.set(0, sx * .3, sx * .35); g.add(w);
    w.add(mesh(rbox(.5, .26, .07, .05), orange));
    w.add(mesh(rbox(.28, .05, .075, .02), white, sx * .05, -.06, 0));
  }
  const lad = new THREE.Group(); lad.position.set(0, 1.86, -.4); g.add(lad);
  for (const sx of [-1, 1]) lad.add(mesh(rbox(.055, 1.0, .055, .02), silver, sx * .13, 0, 0));
  for (let i = 0; i < 6; i++) { const r = mesh(new THREE.CylinderGeometry(.02, .02, .26, 8), silver, 0, -.4 + i * .16, 0); r.rotation.z = Math.PI / 2; lad.add(r); }
  lad.add(mesh(rbox(.36, .08, .1, .03), dark, 0, -.3, .06));
  lad.add(mesh(rbox(.36, .08, .1, .03), dark, 0, .25, .06));
  // kollar: koyu eklemler, beyaz-turuncu bilekler, koyu eller
  const limbs = {};
  for (const [k, sx] of [['la', -1], ['ra', 1]]) {
    const pv = new THREE.Group(); pv.position.set(sx * .6, 1.8, 0);
    pv.add(mesh(new THREE.SphereGeometry(.12, 18, 12), dark));
    pv.add(mesh(new THREE.CapsuleGeometry(.09, .2, 6, 14), dark, 0, -.19, 0));
    for (const y of [-.14, -.24]) { const r = mesh(new THREE.TorusGeometry(.092, .012, 6, 18), black, 0, y, 0); r.rotation.x = Math.PI / 2; pv.add(r); }
    pv.add(mesh(new THREE.SphereGeometry(.1, 16, 12), dark, 0, -.36, 0));
    pv.add(mesh(rbox(.31, .34, .31, .11), white, 0, -.56, 0));
    pv.add(mesh(rbox(.33, .11, .33, .05), orange, 0, -.43, 0));
    pv.add(mesh(rbox(.325, .035, .325, .015), gold, 0, -.72, 0));
    pv.add(mesh(rbox(.16, .14, .13, .05), dark, 0, -.8, 0));
    for (const fx of [-.05, 0, .05]) pv.add(mesh(new THREE.CapsuleGeometry(.024, .07, 4, 8), dark, fx, -.91, .02));
    const th = mesh(new THREE.CapsuleGeometry(.026, .06, 4, 8), dark, -sx * .09, -.82, .05); th.rotation.z = sx * .7; pv.add(th);
    g.add(pv); limbs[k] = pv;
  }
  // bacaklar: beyaz uyluk, turuncu dizlik, beyaz baldır, turuncu bant, tırtıklı koyu bot
  for (const [k, sx] of [['ll', -1], ['rl', 1]]) {
    const pv = new THREE.Group(); pv.position.set(sx * .25, 1.12, 0);
    pv.add(mesh(new THREE.SphereGeometry(.12, 16, 12), dark));
    pv.add(mesh(rbox(.3, .36, .32, .11), white, 0, -.22, 0));
    const kn = mesh(new THREE.CylinderGeometry(.1, .1, .27, 18), dark, 0, -.4, 0); kn.rotation.z = Math.PI / 2; pv.add(kn);
    const kp = mesh(new THREE.SphereGeometry(.11, 18, 12), orange, 0, -.39, .15); kp.scale.set(1, 1.25, .62); pv.add(kp);
    pv.add(mesh(rbox(.34, .4, .36, .12), white, 0, -.67, 0));
    pv.add(mesh(rbox(.38, .2, .4, .09), orange, 0, -.82, 0));
    pv.add(mesh(rbox(.36, .16, .48, .07), dark, 0, -1.02, .05));
    pv.add(mesh(rbox(.37, .05, .49, .02), black, 0, -1.095, .05));
    for (let i = 0; i < 4; i++) pv.add(mesh(new THREE.BoxGeometry(.38, .03, .04), black, 0, -1.11, -.13 + i * .12));
    g.add(pv); limbs[k] = pv;
  }
  g.userData = { head, limbs, hatY: .31, headY: 2.35, topper: top, beacon: beam, amber };
  return shadowy(g);
}

// Kartal'ın dönüştüğü itfaiye aracı
function fireTruckModel() {
  const g = new THREE.Group();
  const white = toy(0xf3f4f6), orange = toy(0xf25a1e), grey = toy(0xa2a9b2, { metalness: .6, roughness: .32 }, 1), dark = toy(0x2f333a, { roughness: .6 }, .4);
  const glass = toy(0x0f5560, { roughness: .06 }, 1.2), tyre = toy(0x22252b, { roughness: .85 }, .15), black = toy(0x1d1f24, { roughness: .8 }, .2);
  const lampM = new THREE.MeshStandardMaterial({ color: 0xfff6c8, emissive: 0xffe08a, emissiveIntensity: .9 });
  g.add(mesh(rbox(1.2, .26, 2.7, .08), dark, 0, .5, -.05));
  // kabin: üstü beyaz, altı turuncu, büyük ön cam
  g.add(mesh(rbox(1.36, .58, 1.0, .16), white, 0, 1.29, .72));
  g.add(mesh(rbox(1.38, .46, 1.02, .12), orange, 0, .82, .72));
  const ws = mesh(rbox(1.14, .38, .07, .035), glass, 0, 1.33, 1.2); ws.rotation.x = -.08; g.add(ws);
  for (const sx of [-1, 1]) g.add(mesh(rbox(.05, .3, .52, .025), glass, sx * .68, 1.34, .8));
  // arka gövde: turuncu, yanlarda beyaz şerit ve sürgülü kapaklar
  g.add(mesh(rbox(1.36, .95, 1.65, .12), orange, 0, 1.06, -.62));
  for (const sx of [-1, 1]) {
    g.add(mesh(rbox(.04, .07, 1.5, .02), white, sx * .685, 1.42, -.62));
    g.add(mesh(rbox(.03, .45, 1.25, .03), grey, sx * .686, 1.0, -.62));
    for (let i = 0; i < 6; i++) g.add(mesh(new THREE.BoxGeometry(.035, .012, 1.2), dark, sx * .69, .82 + i * .07, -.62));
  }
  // tampon, ızgara, farlar
  g.add(mesh(rbox(1.42, .2, .22, .08), grey, 0, .55, 1.25));
  g.add(mesh(rbox(.6, .24, .05, .03), grey, 0, .86, 1.235));
  for (let i = 0; i < 3; i++) g.add(mesh(new THREE.BoxGeometry(.5, .025, .02), black, 0, .79 + i * .07, 1.262));
  for (const sx of [-1, 1]) { const l = mesh(new THREE.CylinderGeometry(.1, .1, .05, 24), lampM, sx * .48, .86, 1.235); l.rotation.x = Math.PI / 2; g.add(l); }
  // tepe lambaları (sırayla yanıp söner)
  const sirens = [];
  for (const sx of [-1, 1]) {
    const m = new THREE.MeshStandardMaterial({ color: 0xff7a1a, emissive: 0xff3d00, emissiveIntensity: .3, roughness: .25 });
    g.add(mesh(rbox(.34, .14, .22, .06), m, sx * .3, 1.64, .78)); sirens.push(m);
  }
  // çatıda merdiven
  const lad = new THREE.Group(); lad.position.set(0, 1.66, -.5); g.add(lad);
  for (const sx of [-1, 1]) lad.add(mesh(rbox(.06, .07, 1.9, .02), grey, sx * .28, 0, 0));
  for (let i = 0; i < 8; i++) { const r = mesh(new THREE.CylinderGeometry(.025, .025, .56, 8), grey, 0, 0, -.85 + i * .24); r.rotation.z = Math.PI / 2; lad.add(r); }
  g.add(mesh(rbox(.34, .14, .34, .05), grey, 0, 1.6, -1.2));
  g.add(mesh(rbox(.5, .06, .12, .02), grey, 0, 1.6, .3));
  // tekerlekler
  const wheels = [];
  for (const [sx, z] of [[-1, .78], [1, .78], [-1, -.85], [1, -.85]]) {
    const w = new THREE.Group(); w.position.set(sx * .62, .36, z); g.add(w); wheels.push(w);
    const t = mesh(new THREE.CylinderGeometry(.36, .36, .3, 28), tyre); t.rotation.z = Math.PI / 2; w.add(t);
    const h = mesh(new THREE.CylinderGeometry(.2, .2, .32, 20), grey); h.rotation.z = Math.PI / 2; w.add(h);
    for (let k = 0; k < 5; k++) { const a = k / 5 * Math.PI * 2; w.add(mesh(new THREE.SphereGeometry(.025, 8, 6), dark, sx * .165, Math.cos(a) * .11, Math.sin(a) * .11)); }
  }
  g.userData = { wheels, sirens, wheelR: .36 };
  return shadowy(g);
}

// Zıpzıp'ın dönüştüğü yuvarlak scooter (önünde Zıpzıp'ın yüzü)
function scooterModel() {
  const g = new THREE.Group();
  const blue = toy(0x6cc4ec), cream = toy(0xf3ecdc, { roughness: .42 }), yel = toy(0xf6c42e, { roughness: .38 });
  const navy = toy(0x27336a, { roughness: .6 }, .3), steel = toy(0xc3c9d0, { metalness: .85, roughness: .28 }, 1);
  const screenM = toy(0x0b1530, { roughness: .1 }, 1.1), glow = new THREE.MeshBasicMaterial({ color: 0x47f3ff });
  const bulb = new THREE.MeshStandardMaterial({ color: 0xffe36b, emissive: 0xffc928, emissiveIntensity: 1.1, roughness: .3 });
  const rear = mesh(new THREE.SphereGeometry(.42, 32, 22), cream, 0, .62, -.38); rear.scale.set(.82, .74, 1.22); g.add(rear);
  for (const sx of [-1, 1]) { const s = mesh(new THREE.SphereGeometry(.2, 20, 14), blue, sx * .27, .6, -.42); s.scale.set(.35, .8, 1.5); g.add(s); }
  g.add(mesh(rbox(.42, .12, .62, .06), yel, 0, .97, -.36));
  g.add(mesh(rbox(.44, .1, .62, .05), cream, 0, .42, .12));
  const col = mesh(rbox(.5, .8, .26, .12), blue, 0, .82, .5); col.rotation.x = -.22; g.add(col);
  const fend = mesh(new THREE.SphereGeometry(.3, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), blue, 0, .42, .7); fend.scale.set(.72, .7, 1.1); g.add(fend);
  g.add(mesh(rbox(.72, .07, .09, .03), blue, 0, 1.2, .5));
  for (const sx of [-1, 1]) { const gr = mesh(new THREE.CapsuleGeometry(.04, .1, 4, 10), cream, sx * .38, 1.2, .5); gr.rotation.z = Math.PI / 2; g.add(gr); }
  const head = new THREE.Group(); head.position.set(0, 1.47, .56); g.add(head);
  const hs = mesh(new THREE.SphereGeometry(.3, 32, 22), blue); hs.scale.set(1, .9, .95); head.add(hs);
  head.add(mesh(rbox(.5, .4, .2, .11), cream, 0, -.01, .19));
  head.add(mesh(rbox(.44, .34, .2, .1), screenM, 0, -.01, .21));
  for (const sx of [-1, 1]) { const e = mesh(new THREE.RingGeometry(.027, .052, 28), glow, sx * .095, .02, .312); e.scale.y = 1.12; head.add(e); }
  const sm = mesh(new THREE.TorusGeometry(.046, .011, 8, 20, Math.PI), glow, 0, -.07, .312); sm.rotation.z = Math.PI; head.add(sm);
  for (const sx of [-1, 1]) { const cap = mesh(new THREE.CylinderGeometry(.07, .075, .06, 24), cream, sx * .3, -.01, 0); cap.rotation.z = Math.PI / 2; head.add(cap); }
  const ac = coil(.025, .13, 4, .009, steel); ac.position.y = .41; head.add(ac);
  head.add(mesh(new THREE.CylinderGeometry(.045, .06, .05, 18), blue, 0, .27, 0));
  head.add(mesh(new THREE.SphereGeometry(.05, 16, 12), bulb, 0, .45, 0));
  const wheels = [];
  for (const z of [.7, -.5]) {
    const w = new THREE.Group(); w.position.set(0, .24, z); g.add(w); wheels.push(w);
    const t = mesh(new THREE.CylinderGeometry(.24, .24, .17, 28), navy); t.rotation.z = Math.PI / 2; w.add(t);
    const h = mesh(new THREE.CylinderGeometry(.12, .12, .19, 20), steel); h.rotation.z = Math.PI / 2; w.add(h);
    for (let k = 0; k < 4; k++) { const a = k / 4 * Math.PI * 2; w.add(mesh(new THREE.SphereGeometry(.018, 8, 6), navy, .095, Math.cos(a) * .07, Math.sin(a) * .07)); w.add(mesh(new THREE.SphereGeometry(.018, 8, 6), navy, -.095, Math.cos(a) * .07, Math.sin(a) * .07)); }
  }
  g.userData = { wheels, head, wheelR: .24 };
  return shadowy(g);
}

// ---------- bayrak, tabela, hilal ----------
let _flagTex = null;
function flagTexture() {
  if (_flagTex) return _flagTex;
  const c = document.createElement('canvas'); c.width = 240; c.height = 160;
  const g = c.getContext('2d'), G = 160, cx = G / 2, cy = G / 2;
  g.fillStyle = '#e30a17'; g.fillRect(0, 0, 240, 160);
  g.fillStyle = '#fff'; g.beginPath(); g.arc(cx, cy, G / 4, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#e30a17'; g.beginPath(); g.arc(cx + G / 16, cy, G / 5, 0, Math.PI * 2); g.fill();
  const sx = cx + G * .49, R1 = G / 8, R2 = R1 * .382;
  g.fillStyle = '#fff'; g.beginPath();
  for (let i = 0; i < 10; i++) { const a = Math.PI + i * Math.PI / 5, r = i % 2 ? R2 : R1; g.lineTo(sx + Math.cos(a) * r, cy + Math.sin(a) * r); }
  g.closePath(); g.fill();
  _flagTex = new THREE.CanvasTexture(c); _flagTex.encoding = THREE.sRGBEncoding; return _flagTex;
}
function signMesh(text, w, h, bg = '#1b1d22', fg = '#f2c14e') {
  const c = document.createElement('canvas'); c.width = 512; c.height = Math.round(512 * h / w);
  const g = c.getContext('2d'); g.fillStyle = bg; g.fillRect(0, 0, c.width, c.height);
  g.strokeStyle = fg; g.lineWidth = 10; g.strokeRect(8, 8, c.width - 16, c.height - 16);
  g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
  let fs = c.height * .62; g.font = '900 ' + fs + 'px sans-serif';
  while (g.measureText(text).width > c.width * .86 && fs > 10) { fs -= 4; g.font = '900 ' + fs + 'px sans-serif'; }
  g.fillText(text, c.width / 2, c.height / 2 + fs * .04);
  const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding;
  // iki yüzlü tabela: arkadan bakınca yazı ters görünmesin
  const sg = new THREE.Group(), m = new THREE.MeshBasicMaterial({ map: t }), geo = new THREE.PlaneGeometry(w, h);
  sg.add(new THREE.Mesh(geo, m)); const b = new THREE.Mesh(geo, m); b.rotation.y = Math.PI; sg.add(b);
  return sg;
}
function flagPole(x, z, h = 6) {
  const y = heightAt(x, z), g = new THREE.Group();
  g.add(mesh(new THREE.CylinderGeometry(.07, .09, h, 8), soft(0xeeeeee, { metalness: .5, roughness: .3 }), 0, h / 2, 0));
  g.add(mesh(new THREE.SphereGeometry(.13, 10, 8), soft(0xffd54f, { metalness: .7, roughness: .3 }), 0, h + .08, 0));
  const cloth = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 1.4, 8, 1), new THREE.MeshStandardMaterial({ map: flagTexture(), side: THREE.DoubleSide, roughness: .8 }));
  cloth.position.set(1.1, h - .8, 0); g.add(cloth);
  g.position.set(x, y, z); scene.add(shadowy(g));
  return cloth;
}
// hilal: dış daireden kaydırılmış iç daire çıkarılır (ağzı +x yönüne bakar)
function crescentShape(R, r, off) {
  const x = (R * R - r * r + off * off) / (2 * off), y = Math.sqrt(Math.max(0, R * R - x * x));
  const a1 = Math.atan2(y, x), s = new THREE.Shape();
  s.moveTo(x, y);
  s.absarc(0, 0, R, a1, Math.PI * 2 - a1, false);
  s.absarc(off, 0, r, Math.atan2(-y, x - off), Math.atan2(y, x - off), true);
  return s;
}
function starShape(R, r) {
  const s = new THREE.Shape();
  for (let i = 0; i < 10; i++) { const a = Math.PI + i * Math.PI / 5, rr = i % 2 ? r : R; if (i) s.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); else s.moveTo(Math.cos(a) * rr, Math.sin(a) * rr); }
  return s;
}
// ay-yıldız amblemi (düz ya da kabartma); boy: hilalin yarıçapı
function ayYildiz(R, m, depth = 0) {
  const g = new THREE.Group();
  const geo = s => depth ? new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelThickness: depth * .5, bevelSize: R * .04, bevelSegments: 2 }) : new THREE.ShapeGeometry(s, 24);
  g.add(new THREE.Mesh(geo(crescentShape(R, R * .8, R * .25)), m));
  const st = new THREE.Mesh(geo(starShape(R * .5, R * .19)), m); st.position.x = R * 1.45; g.add(st);
  return g;
}

// Yıldırım: siyah-altın-gümüş zırhlı pilot robot. Sırtında jet kanatları. B ile SoloTürk'e dönüşür.
function yildirimModel() {
  const g = new THREE.Group();
  const blk = toy(0x1c1e23, { roughness: .26, metalness: .35 }, 1.15), gold = toy(0xd6a845, { metalness: .85, roughness: .24 }, 1.25);
  const silver = toy(0xc5cad1, { metalness: .8, roughness: .25 }, 1.15), dark = toy(0x2c2f36, { roughness: .45, metalness: .3 }, .6);
  const visor = toy(0xe8ae2e, { metalness: .92, roughness: .07 }, 1.5);
  const glow = new THREE.MeshStandardMaterial({ color: 0xffb347, emissive: 0xff8a1f, emissiveIntensity: 1.3 });
  // kalça, kemer, karın
  g.add(mesh(rbox(.54, .26, .36, .1), blk, 0, 1.36, 0));
  g.add(mesh(rbox(.56, .05, .38, .02), gold, 0, 1.47, 0));
  g.add(mesh(rbox(.46, .32, .32, .1), blk, 0, 1.62, 0));
  for (const y of [1.55, 1.63, 1.71]) g.add(mesh(rbox(.37, .022, .335, .01), dark, 0, y, 0));
  for (const sx of [-1, 1]) g.add(mesh(rbox(.08, .26, .28, .03), silver, sx * .24, 1.62, 0));
  // göğüs: altın askılar, ay-yıldız
  g.add(mesh(rbox(.76, .5, .46, .17), blk, 0, 1.98, 0));
  for (const sx of [-1, 1]) {
    g.add(mesh(rbox(.11, .2, .47, .04), gold, sx * .23, 2.15, 0));
    const lo = mesh(rbox(.2, .075, .03, .015), gold, sx * .25, 1.86, .228); lo.rotation.z = -sx * .5; g.add(lo);
    g.add(mesh(rbox(.05, .22, .3, .02), silver, sx * .385, 1.92, 0));
  }
  const em = ayYildiz(.075, gold, .012); em.position.set(-.04, 2.06, .232); g.add(em);
  g.add(mesh(new THREE.CylinderGeometry(.11, .13, .14, 18), dark, 0, 2.26, 0));
  // kask: siyah, altın vizör, gümüş maske, kulaklık
  const head = new THREE.Group(); head.position.y = 2.45; g.add(head);
  const hs = mesh(new THREE.SphereGeometry(.24, 32, 24), blk); hs.scale.set(1, 1.12, 1.08); head.add(hs);
  const crestG = new THREE.TorusGeometry(.272, .026, 8, 28, 2.3); crestG.rotateZ(.4);
  const crest = mesh(crestG, silver); crest.rotation.y = Math.PI / 2; crest.scale.set(1, 1.08, 1); head.add(crest);
  const vz = mesh(new THREE.SphereGeometry(.252, 32, 16, Math.PI / 2 - .95, 1.9, 1.08, .5), visor); vz.scale.copy(hs.scale); head.add(vz);
  const vr = mesh(new THREE.SphereGeometry(.256, 32, 6, Math.PI / 2 - 1.0, 2.0, 1.04, .05), blk); vr.scale.copy(hs.scale); head.add(vr);
  const mask = mesh(new THREE.SphereGeometry(.255, 28, 12, Math.PI / 2 - .75, 1.5, 1.66, .78), silver); mask.scale.copy(hs.scale); head.add(mask);
  const chin = mesh(rbox(.13, .12, .08, .035), silver, 0, -.2, .2); chin.rotation.x = .45; head.add(chin);
  for (let i = 0; i < 3; i++) head.add(mesh(rbox(.016, .05, .02, .006), dark, (i - 1) * .035, -.19, .245));
  for (const sx of [-1, 1]) {
    const ep = mesh(new THREE.CylinderGeometry(.085, .085, .07, 22), blk, sx * .245, -.01, -.01); ep.rotation.z = Math.PI / 2; head.add(ep);
    const er = mesh(new THREE.TorusGeometry(.06, .013, 8, 20), silver, sx * .282, -.01, -.01); er.rotation.y = Math.PI / 2; head.add(er);
  }
  // omuzlar
  for (const sx of [-1, 1]) {
    g.add(mesh(rbox(.3, .26, .36, .12), blk, sx * .48, 2.14, 0));
    g.add(mesh(rbox(.31, .03, .37, .012), gold, sx * .48, 2.0, 0));
    const ring = mesh(new THREE.TorusGeometry(.06, .016, 8, 22), silver, sx * .633, 2.15, 0); ring.rotation.y = Math.PI / 2; g.add(ring);
  }
  // sırt: jet çantası, iki motor, süpürme kanatlar, kanat ucunda füzeler
  g.add(mesh(rbox(.42, .58, .18, .06), blk, 0, 1.98, -.3));
  g.add(mesh(rbox(.1, .4, .03, .015), gold, 0, 1.98, -.395));
  for (const sx of [-1, 1]) {
    const en = new THREE.Group(); en.position.set(sx * .27, 2.0, -.42); g.add(en);
    en.add(mesh(new THREE.CylinderGeometry(.09, .085, .7, 20), blk));
    en.add(mesh(new THREE.ConeGeometry(.09, .34, 20), blk, 0, .52, 0));
    en.add(mesh(new THREE.CylinderGeometry(.094, .094, .04, 20), gold, 0, .2, 0));
    en.add(mesh(new THREE.CylinderGeometry(.075, .085, .1, 18), silver, 0, -.4, 0));
    en.add(mesh(new THREE.CylinderGeometry(.06, .06, .02, 16), glow, 0, -.455, 0));
    const wing = new THREE.Shape([[.2, .26], [1.25, -.05], [1.28, -.18], [.2, -.36]].map(([x, y]) => new THREE.Vector2(x * sx, y)));
    const w = mesh(new THREE.ExtrudeGeometry(wing, { depth: .05, bevelEnabled: true, bevelThickness: .012, bevelSize: .012, bevelSegments: 2 }), blk, 0, 1.96, -.44); g.add(w);
    const le = mesh(rbox(1.09, .045, .075, .015), gold, sx * .725, 1.96 + .105, -.415); le.rotation.z = -sx * Math.atan2(.31, 1.05); g.add(le);
    const ms = new THREE.Group(); ms.position.set(sx * 1.3, 1.86, -.415); g.add(ms);
    ms.add(mesh(new THREE.CylinderGeometry(.035, .035, .55, 12), silver));
    ms.add(mesh(new THREE.ConeGeometry(.035, .13, 12), blk, 0, .34, 0));
    for (const fx of [-1, 1]) ms.add(mesh(new THREE.BoxGeometry(.11, .1, .012), blk, fx * .04, -.24, 0));
    const fin = mesh(rbox(.08, .42, .24, .03), blk, sx * .3, 1.42, -.27); fin.rotation.set(-.35, 0, sx * .35); g.add(fin);
    const fe = mesh(rbox(.085, .05, .245, .015), gold, sx * .37, 1.24, -.2); fe.rotation.set(-.35, 0, sx * .35); g.add(fe);
  }
  // kollar
  const limbs = {};
  for (const [k, sx] of [['la', -1], ['ra', 1]]) {
    const pv = new THREE.Group(); pv.position.set(sx * .5, 2.04, 0);
    pv.add(mesh(new THREE.SphereGeometry(.1, 16, 12), dark));
    pv.add(mesh(rbox(.17, .32, .18, .07), silver, 0, -.2, 0));
    pv.add(mesh(new THREE.SphereGeometry(.08, 14, 10), dark, 0, -.38, 0));
    pv.add(mesh(rbox(.19, .34, .2, .08), blk, 0, -.56, 0));
    pv.add(mesh(rbox(.2, .04, .21, .015), gold, 0, -.44, 0));
    pv.add(mesh(rbox(.025, .2, .12, .01), gold, sx * .095, -.58, 0));
    pv.add(mesh(rbox(.13, .12, .11, .04), blk, 0, -.79, 0));
    for (const fx of [-.04, 0, .04]) pv.add(mesh(new THREE.CapsuleGeometry(.02, .06, 4, 8), blk, fx, -.88, .015));
    const th = mesh(new THREE.CapsuleGeometry(.022, .05, 4, 8), blk, -sx * .075, -.8, .045); th.rotation.z = sx * .7; pv.add(th);
    g.add(pv); limbs[k] = pv;
  }
  // bacaklar
  for (const [k, sx] of [['ll', -1], ['rl', 1]]) {
    const pv = new THREE.Group(); pv.position.set(sx * .16, 1.3, 0);
    pv.add(mesh(new THREE.SphereGeometry(.11, 16, 12), dark));
    pv.add(mesh(rbox(.27, .46, .3, .1), silver, 0, -.25, 0));
    pv.add(mesh(rbox(.17, .3, .03, .012), blk, 0, -.24, .15));
    pv.add(mesh(rbox(.27, .27, .1, .06), gold, 0, -.55, .12));
    pv.add(mesh(rbox(.23, .23, .1, .05), blk, 0, -.55, .145));
    const kn = mesh(new THREE.CylinderGeometry(.09, .09, .25, 16), dark, 0, -.55, 0); kn.rotation.z = Math.PI / 2; pv.add(kn);
    pv.add(mesh(rbox(.27, .5, .3, .1), blk, 0, -.84, 0));
    pv.add(mesh(rbox(.285, .05, .315, .02), gold, 0, -.66, 0));
    pv.add(mesh(rbox(.25, .14, .28, .05), silver, 0, -1.1, 0));
    pv.add(mesh(rbox(.3, .14, .46, .06), blk, 0, -1.23, .06));
    pv.add(mesh(rbox(.305, .1, .1, .03), gold, 0, -1.245, -.14));
    pv.add(mesh(rbox(.28, .05, .12, .02), gold, 0, -1.19, .25));
    g.add(pv); limbs[k] = pv;
  }
  g.userData = { head, limbs, hatY: .28, headY: 2.45 };
  return shadowy(g);
}

// SoloTürk: siyah-altın jet. parts verilirse yalnızca takılan parçalar görünür (garajda birleştirme).
function soloTurkModel(parts = null) {
  const has = p => !parts || parts.includes(p);
  const g = new THREE.Group();
  const blk = toy(0x15171b, { roughness: .24, metalness: .45 }, 1.25), gold = toy(0xd4a83a, { metalness: .85, roughness: .22 }, 1.3);
  const silver = toy(0xb7bdc5, { metalness: .85, roughness: .25 }, 1.15), dark = toy(0x0b0c0f, { roughness: .6 }, .3);
  const goldD = toy(0xd4a83a, { metalness: .85, roughness: .22, side: THREE.DoubleSide }, 1.3);
  const canopyM = toy(0xe9b84a, { metalness: .9, roughness: .05, transparent: true, opacity: .9 }, 1.6);
  const P = {}; for (const k of ['kanat', 'kuyruk', 'motor', 'kokpit']) { P[k] = new THREE.Group(); P[k].visible = has(k); g.add(P[k]); }
  const flat = (s, depth = .08) => new THREE.ExtrudeGeometry(new THREE.Shape(s.map(([a, b]) => new THREE.Vector2(a, b))), { depth, bevelEnabled: true, bevelThickness: .02, bevelSize: .02, bevelSegments: 2 });
  // gövde
  const body = mesh(new THREE.CylinderGeometry(.56, .6, 4.6, 32), blk, 0, 0, -.3); body.rotation.x = Math.PI / 2; body.scale.z = .82; g.add(body);
  const nose = mesh(new THREE.ConeGeometry(.56, 2.1, 32), blk, 0, 0, 3.05); nose.rotation.x = Math.PI / 2; nose.scale.z = .82; g.add(nose);
  const pit = mesh(new THREE.CylinderGeometry(.012, .012, .5, 6), silver, 0, 0, 4.25); pit.rotation.x = Math.PI / 2; g.add(pit);
  const rear = mesh(new THREE.CylinderGeometry(.6, .52, .4, 32), blk, 0, 0, -2.8); rear.rotation.x = Math.PI / 2; rear.scale.z = .82; g.add(rear);
  const back = mesh(new THREE.CircleGeometry(.5, 24), dark, 0, 0, -3.005); back.rotation.y = Math.PI; g.add(back);
  const spine = mesh(new THREE.SphereGeometry(.45, 28, 16), blk, 0, .36, -.7); spine.scale.set(.85, .55, 3.3); g.add(spine);
  const gp = mesh(new THREE.SphereGeometry(.56, 32, 18), gold, 0, .2, 1.25); gp.scale.set(1.03, .7, 2.1); g.add(gp);
  g.add(mesh(rbox(.95, .5, 1.5, .18), blk, 0, -.52, .7));
  g.add(mesh(rbox(.8, .34, .1, .08), dark, 0, -.55, 1.44));
  for (const sx of [-1, 1]) {
    const d = ayYildiz(.2, goldD); d.position.set(sx * .585, .02, -.35); d.rotation.y = sx * Math.PI / 2; if (sx < 0) d.scale.x = -1; g.add(d);
    const vf = mesh(rbox(.04, .4, .7, .02), blk, sx * .32, -.6, -2.35); vf.rotation.z = sx * .5; g.add(vf);
  }
  // iniş takımı
  const gear = new THREE.Group(); g.add(gear);
  const tyre = toy(0x1d1f24, { roughness: .8 }, .2);
  for (const [x, z, r] of [[0, 2.2, .15], [-.6, -.6, .21], [.6, -.6, .21]]) {
    gear.add(mesh(new THREE.CylinderGeometry(.04, .04, 1.0 - r, 8), silver, x, -.55 - (1 - r) / 2 + .05, z));
    const w = mesh(new THREE.CylinderGeometry(r, r, .14, 18), tyre, x, -1.3 + r, z); w.rotation.z = Math.PI / 2; gear.add(w);
  }
  // kokpit (altın cam)
  const can = mesh(new THREE.SphereGeometry(.38, 30, 20), canopyM, 0, .5, 1.35); can.scale.set(.95, .8, 2.5); P.kokpit.add(can);
  P.kokpit.add(mesh(new THREE.SphereGeometry(.13, 12, 10), dark, 0, .55, 1.0));
  const hole = mesh(new THREE.CircleGeometry(.34, 24), dark, 0, .6, 1.35); hole.rotation.x = -Math.PI / 2; hole.scale.set(1, 2.4, 1); g.add(hole);
  P.kokpit.userData.hole = hole; hole.visible = !has('kokpit');
  // kanatlar
  for (const sx of [-1, 1]) {
    const w = mesh(flat([[.5, 1.7], [.9, .35], [3.3, -1.35], [3.3, -1.95], [.5, -1.95]].map(([x, z]) => [x * sx, z])), blk, 0, 0, 0); w.rotation.x = Math.PI / 2; P.kanat.add(w);
    const dc = ayYildiz(.36, goldD); dc.rotation.x = -Math.PI / 2; dc.position.set(sx * 2.0, .035, -1.05); dc.rotation.z = -Math.PI / 2; P.kanat.add(dc);
    for (let i = 0; i < 3; i++) { const st = mesh(rbox(1.5 - i * .3, .014, .07, .02), silver, sx * (1.5 + i * .35), .03, -.35 - i * .45); st.rotation.y = sx * .616; P.kanat.add(st); }
    const ms = new THREE.Group(); ms.position.set(sx * 3.36, -.05, -1.55); P.kanat.add(ms);
    const mb = mesh(new THREE.CylinderGeometry(.07, .07, 1.5, 12), silver); mb.rotation.x = Math.PI / 2; ms.add(mb);
    const mn = mesh(new THREE.ConeGeometry(.07, .3, 12), blk, 0, 0, .9); mn.rotation.x = Math.PI / 2; ms.add(mn);
    for (const a of [0, Math.PI / 2]) { const f = mesh(new THREE.BoxGeometry(.32, .01, .2), blk, 0, 0, -.62); f.rotation.z = a; ms.add(f); }
  }
  // kuyruk: yatay dengeleyiciler ve dikey kuyruk (altın kartal, Türk bayrağı)
  for (const sx of [-1, 1]) {
    const h = mesh(flat([[.45, -2.35], [1.95, -3.15], [1.95, -3.55], [.45, -3.35]].map(([x, z]) => [x * sx, z]), .06), blk, 0, -.1, 0); h.rotation.x = Math.PI / 2; P.kuyruk.add(h);
    const hg = mesh(flat([[.8, -2.75], [1.85, -3.25], [1.85, -3.45], [.8, -3.3]].map(([x, z]) => [x * sx, z]), .01), gold, 0, -.075, 0); hg.rotation.x = Math.PI / 2; P.kuyruk.add(hg);
  }
  const fin = mesh(flat([[1.5, .35], [3.15, 2.45], [3.65, 2.45], [3.45, .35]], .09), blk, -.045, 0, 0); fin.rotation.y = Math.PI / 2; P.kuyruk.add(fin);
  for (const sx of [-1, 1]) {
    const eg = mesh(flat([[2.2, .5], [3.35, .5], [3.5, 1.7], [3.1, 1.95], [2.85, 1.25]], .01), gold, sx > 0 ? .065 : -.075, 0, 0); eg.rotation.y = Math.PI / 2; P.kuyruk.add(eg);
    const fl = new THREE.Mesh(new THREE.PlaneGeometry(.48, .32), new THREE.MeshBasicMaterial({ map: flagTexture(), side: THREE.DoubleSide }));
    fl.position.set(sx * .09, 2.2, -3.29); fl.rotation.y = sx * Math.PI / 2; P.kuyruk.add(fl);
  }
  // motor: gümüş egzoz ve art yakıcı alevi
  const nz = mesh(new THREE.CylinderGeometry(.5, .44, .7, 28), silver, 0, 0, -3.35); nz.rotation.x = Math.PI / 2; nz.scale.z = .9; P.motor.add(nz);
  const ring = mesh(new THREE.TorusGeometry(.42, .04, 8, 28), dark, 0, 0, -3.7); P.motor.add(ring);
  const flame = mesh(new THREE.ConeGeometry(.34, 1.6, 20, 1, true), new THREE.MeshBasicMaterial({ color: 0xffa94d, transparent: true, opacity: .8, blending: THREE.AdditiveBlending, depthWrite: false }), 0, 0, -4.5);
  flame.rotation.x = -Math.PI / 2; flame.visible = false; P.motor.add(flame);
  g.userData = { parts: P, gear, flame };
  return shadowy(g);
}

// düşman uçağı: koyu gri, kırmızı burunlu, kızgın gözlü çizgi film uçağı
function enemyModel() {
  const g = new THREE.Group();
  const grey = toy(0x4b5560, { roughness: .4, metalness: .3 }, .8), red = toy(0xd32f2f, { roughness: .35 }, .8), dark = toy(0x23272c, { roughness: .5 }, .5);
  const glass = toy(0x8e1b1b, { roughness: .08 }, 1.2);
  const body = mesh(new THREE.CapsuleGeometry(.45, 3.0, 8, 20), grey); body.rotation.x = Math.PI / 2; g.add(body);
  const nose = mesh(new THREE.SphereGeometry(.46, 20, 14), red, 0, 0, 1.75); nose.scale.z = 1.3; g.add(nose);
  const band = mesh(new THREE.CylinderGeometry(.47, .47, .25, 24), red, 0, 0, -.9); band.rotation.x = Math.PI / 2; g.add(band);
  const can = mesh(new THREE.SphereGeometry(.32, 20, 14), glass, 0, .36, .75); can.scale.set(1, .8, 2); g.add(can);
  const W = new THREE.MeshBasicMaterial({ color: 0xffffff }), K = new THREE.MeshBasicMaterial({ color: 0x111111 });
  for (const sx of [-1, 1]) {
    g.add(mesh(new THREE.SphereGeometry(.075, 12, 8), W, sx * .11, .48, 1.28));
    g.add(mesh(new THREE.SphereGeometry(.038, 8, 6), K, sx * .1, .48, 1.345));
    const br = mesh(new THREE.BoxGeometry(.16, .035, .04), K, sx * .11, .57, 1.17); br.rotation.z = sx * -.45; g.add(br);
    const w = mesh(new THREE.ExtrudeGeometry(new THREE.Shape([[.35, .8], [2.3, -.9], [2.3, -1.25], [.35, -1.4]].map(([x, z]) => new THREE.Vector2(x * sx, z))), { depth: .07, bevelEnabled: false }), grey); w.rotation.x = Math.PI / 2; g.add(w);
    g.add(mesh(new THREE.BoxGeometry(.12, .1, .5), red, sx * 2.28, -.03, -1.05));
    const tf = mesh(new THREE.BoxGeometry(.06, .8, .6), red, sx * .32, .55, -1.55); tf.rotation.z = sx * -.3; g.add(tf);
  }
  const flame = mesh(new THREE.ConeGeometry(.25, .9, 14, 1, true), new THREE.MeshBasicMaterial({ color: 0xff7043, transparent: true, opacity: .7, blending: THREE.AdditiveBlending, depthWrite: false }), 0, 0, -2.4);
  flame.rotation.x = -Math.PI / 2; g.add(flame);
  return shadowy(g);
}
// vurulan uçağın pilotu paraşütle iner (kimse incinmez)
function chuteModel() {
  const g = new THREE.Group();
  for (let i = 0; i < 8; i++) g.add(mesh(new THREE.SphereGeometry(1.3, 4, 8, i * Math.PI / 4, Math.PI / 4, 0, Math.PI / 2), soft(i % 2 ? 0xffffff : 0xef5350, { side: THREE.DoubleSide }), 0, 2.2, 0));
  for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + .4, rx = Math.cos(a) * 1.25, rz = Math.sin(a) * 1.25, l = mesh(new THREE.CylinderGeometry(.012, .012, 2.0, 4), mat(0xeeeeee), rx / 2, 1.35, rz / 2); l.lookAt(rx, 2.2, rz); l.rotateX(Math.PI / 2); g.add(l); }
  g.add(mesh(new THREE.CapsuleGeometry(.16, .35, 4, 10), soft(0xff9800), 0, .25, 0));
  g.add(mesh(new THREE.SphereGeometry(.15, 12, 10), soft(0xffffff), 0, .68, 0));
  return g;
}
// garajdaki sandığın üstünde dönen parça simgesi
function partIcon(id) {
  const g = new THREE.Group();
  const blk = toy(0x15171b, { roughness: .25, metalness: .45 }, 1.2), gold = toy(0xd4a83a, { metalness: .85, roughness: .22 }, 1.3), silver = toy(0xb7bdc5, { metalness: .85, roughness: .25 }, 1.1);
  if (id === 'kokpit') { const c = mesh(new THREE.SphereGeometry(.4, 20, 14), gold); c.scale.set(.8, .6, 1.5); g.add(c); }
  else if (id === 'motor') { const c = mesh(new THREE.CylinderGeometry(.35, .3, .7, 20), silver); c.rotation.z = Math.PI / 2; g.add(c); const r = mesh(new THREE.TorusGeometry(.3, .05, 8, 20), blk, .36, 0, 0); r.rotation.y = Math.PI / 2; g.add(r); }
  else if (id === 'kanat') { const w = mesh(new THREE.ExtrudeGeometry(new THREE.Shape([[-.9, -.3], [.9, -.3], [-.2, .5]].map(([a, b]) => new THREE.Vector2(a, b))), { depth: .06, bevelEnabled: false }), blk); w.rotation.x = -Math.PI / 2; g.add(w); const d = ayYildiz(.16, gold); d.rotation.x = -Math.PI / 2; d.position.set(-.25, .08, -.05); g.add(d); }
  else { const f = mesh(new THREE.ExtrudeGeometry(new THREE.Shape([[-.5, -.4], [.4, -.4], [.6, .6], [.2, .6]].map(([a, b]) => new THREE.Vector2(a, b))), { depth: .07, bevelEnabled: false }), blk); g.add(f); const e = mesh(new THREE.ExtrudeGeometry(new THREE.Shape([[-.2, -.3], [.35, -.3], [.45, .35]].map(([a, b]) => new THREE.Vector2(a, b))), { depth: .09, bevelEnabled: false }), gold, 0, 0, -.01); g.add(e); }
  return shadowy(g);
}

// Yıldırım'ın arabası: siyah-altın spor araba, kaputta ay-yıldız
function soloCarModel() {
  const g = new THREE.Group();
  const blk = toy(0x15171b, { roughness: .22, metalness: .45 }, 1.3), gold = toy(0xd4a83a, { metalness: .85, roughness: .22 }, 1.3);
  const goldD = toy(0xd4a83a, { metalness: .85, roughness: .22, side: THREE.DoubleSide }, 1.3), glass = toy(0xe9b84a, { metalness: .9, roughness: .05 }, 1.5);
  const tyre = toy(0x1d1f24, { roughness: .85 }, .15), silver = toy(0xb7bdc5, { metalness: .85, roughness: .25 }, 1.1);
  g.add(mesh(rbox(1.8, .46, 3.6, .2), blk, 0, .6, 0));
  g.add(mesh(rbox(1.74, .3, 1.2, .14), blk, 0, .72, 1.2));
  g.add(mesh(rbox(1.36, .5, 1.6, .24), glass, 0, 1.02, -.25));
  g.add(mesh(rbox(1.24, .1, 1.1, .05), blk, 0, 1.26, -.3));
  g.add(mesh(rbox(.34, .02, 1.5, .01), gold, 0, .875, 1.0));
  g.add(mesh(rbox(.34, .02, .9, .01), gold, 0, 1.31, -.3));
  const em = ayYildiz(.2, goldD); em.rotation.x = -Math.PI / 2; em.rotation.z = Math.PI / 2; em.position.set(.42, .878, 1.15); g.add(em);
  const em2 = ayYildiz(.2, goldD); em2.rotation.x = -Math.PI / 2; em2.rotation.z = Math.PI / 2; em2.position.set(-.42, .878, 1.15); g.add(em2);
  for (const sx of [-1, 1]) {
    g.add(mesh(rbox(.03, .09, 3.2, .01), gold, sx * .905, .66, 0));
    g.add(mesh(rbox(.06, .36, .08, .02), blk, sx * .6, 1.0, -1.72));
    g.add(mesh(rbox(.36, .1, .05, .02), new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff3c4, emissiveIntensity: .9 }), sx * .58, .72, 1.81));
    g.add(mesh(rbox(.36, .1, .05, .02), new THREE.MeshStandardMaterial({ color: 0xff5252, emissive: 0xd50000, emissiveIntensity: .8 }), sx * .6, .74, -1.81));
    const ex = mesh(new THREE.CylinderGeometry(.07, .07, .2, 12), silver, sx * .35, .44, -1.84); ex.rotation.x = Math.PI / 2; g.add(ex);
  }
  g.add(mesh(rbox(1.8, .06, .42, .03), blk, 0, 1.2, -1.72));
  g.add(mesh(rbox(1.82, .025, .1, .01), gold, 0, 1.235, -1.55));
  const wheels = [];
  for (const [sx, z] of [[-1, 1.15], [1, 1.15], [-1, -1.15], [1, -1.15]]) {
    const w = new THREE.Group(); w.position.set(sx * .86, .38, z); g.add(w); wheels.push(w);
    const t = mesh(new THREE.CylinderGeometry(.38, .38, .3, 28), tyre); t.rotation.z = Math.PI / 2; w.add(t);
    const h = mesh(new THREE.CylinderGeometry(.24, .24, .32, 20), gold); h.rotation.z = Math.PI / 2; w.add(h);
    for (let k = 0; k < 5; k++) { const sp = mesh(new THREE.BoxGeometry(.33, .04, .06), blk, 0, 0, 0); sp.rotation.set(k / 5 * Math.PI, 0, Math.PI / 2); sp.position.x = sx * .17; w.add(sp); }
  }
  g.userData = { wheels, wheelR: .38 };
  return shadowy(g);
}

const CHARS = {
  bozi: { name: 'Bozi', acc: "Bozi'yi", make: () => bearModel(), jump: 11.5, speed: 7.2, need: 0, emoji: '🐻', scale: 1 },
  zipzip: {
    name: 'Zıpzıp', acc: "Zıpzıp'ı", make: () => zipzipModel(), jump: 13, speed: 7.6, need: 3, emoji: '🤖', scale: 1, dash: 0x7ff6ff,
    tip: ' Yaylı bacakları sayesinde çok yükseğe zıplar. B tuşuna basınca scooter olur!',
    vehicle: { make: scooterModel, speed: 13.5, jump: 10.5, double: true, r: .5, icon: '🛵', blob: 1.4, cam: 1.1, on: 'horn0', color: 0x6cc4ec },
  },
  kartal: {
    name: 'Kartal', acc: "Kartal'ı", make: kartalModel, jump: 10.8, speed: 6.9, need: 6, emoji: '🦅', scale: 1, blob: 1.45, camY: 1.75,
    tip: ' B tuşuna basınca itfaiye aracı olur!',
    vehicle: { make: fireTruckModel, speed: 12.5, jump: 8.5, r: .8, icon: '🚒', blob: 2.1, cam: 1.25, on: 'horn1', color: 0xf25a1e },
  },
  yildirim: {
    name: 'Yıldırım', acc: "Yıldırım'ı", make: yildirimModel, jump: 11.5, speed: 7.4, need: 0, emoji: '🧑‍✈️', scale: 1, blob: 1.35, camY: 1.75, fly: true,
    cond: () => canFly(), lockText: '✈️ SoloTürk', lockSay: "Yıldırım için Hava Üssü'nde SoloTürk uçağını tamamla!",
    tip: ' B tuşuna basınca araba ya da SoloTürk uçağı olur!',
    vehicle: { make: soloCarModel, speed: 14.5, jump: 9.5, r: .8, icon: '🏎️', blob: 2, cam: 1.15, on: 'horn2', color: 0xd4a83a },
  },
};
const HATS = [
  { id: 'yok', name: 'Şapkasız', price: 0, e: '🙂' }, { id: 'fes', name: 'Fes', price: 0, e: '🎩' }, { id: 'kasket', name: 'Kasket', price: 10, e: '🧢' },
  { id: 'kovboy', name: 'Kovboy', price: 20, e: '🤠' }, { id: 'kask', name: 'Kask', price: 25, e: '⛑️' }, { id: 'tac', name: 'Taç', price: 40, e: '👑' },
];
function hatModel(id) {
  const g = new THREE.Group();
  if (id === 'yok') return g;
  if (id === 'fes') {
    g.add(mesh(new THREE.CylinderGeometry(0.2, 0.28, 0.36, 14), soft(0xc62828), 0, .18, 0));
    const tas = mesh(new THREE.CylinderGeometry(0.02, 0.05, 0.3, 6), soft(0x212121), .12, .25, -.12); tas.rotation.z = -0.9; g.add(tas);
  } else if (id === 'kasket') {
    g.add(mesh(new THREE.SphereGeometry(0.32, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), soft(0x1e88e5)));
    g.add(mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.04, 14, 1, false, -Math.PI / 2, Math.PI), soft(0x1565c0), 0, .02, .18));
  } else if (id === 'kovboy') {
    g.add(mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.05, 16), soft(0x8d6e63)));
    g.add(mesh(new THREE.CylinderGeometry(0.24, 0.3, 0.35, 14), soft(0x8d6e63), 0, .18, 0));
  } else if (id === 'kask') {
    g.add(mesh(new THREE.SphereGeometry(0.36, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), soft(0xffeb3b, { roughness: .4 })));
    g.add(mesh(new THREE.SphereGeometry(0.07, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffffff }), 0, .2, .3));
  } else if (id === 'tac') {
    const gold = soft(0xffc107, { metalness: .7, roughness: .3 });
    g.add(mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.16, 12, 1, true), gold, 0, .08, 0));
    for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; g.add(mesh(new THREE.ConeGeometry(0.06, 0.2, 4), gold, Math.cos(a) * .25, .24, Math.sin(a) * .25)); }
    g.add(mesh(new THREE.OctahedronGeometry(0.06), new THREE.MeshStandardMaterial({ color: 0xe53935, emissive: 0x550000 }), 0, .1, .27));
  }
  return shadowy(g);
}

// ---------- hayvan dostlar ----------
function animalModel(kind) {
  const g = new THREE.Group(), black = new THREE.MeshBasicMaterial({ color: 0x111111 }), white = new THREE.MeshBasicMaterial({ color: 0xffffff });
  if (kind === 'koyun' || kind === 'kuzu') {
    const s = kind === 'kuzu' ? .6 : 1, wool = mat(0xfafafa, { roughness: 1 });
    for (let i = 0; i < 7; i++) g.add(mesh(new THREE.IcosahedronGeometry(0.38 * s, 0), wool, (rnd(i) - .5) * .7 * s, (0.75 + rnd(i + 3) * .25) * s, (rnd(i + 7) - .5) * .9 * s));
    g.add(mesh(new THREE.SphereGeometry(0.25 * s, 12, 10), soft(0x3e2c23), 0, .95 * s, .6 * s));
    for (const sx of [-1, 1]) {
      g.add(mesh(new THREE.SphereGeometry(0.05 * s, 6, 4), white, sx * .1 * s, 1.02 * s, .8 * s));
      for (const sz of [-1, 1]) g.add(mesh(new THREE.CylinderGeometry(.07 * s, .07 * s, .5 * s, 6), soft(0x3e2c23), sx * .22 * s, .25 * s, sz * .25 * s));
    }
  } else if (kind === 'kaplumbaga') {
    const shell = mesh(new THREE.SphereGeometry(0.7, 10, 8, 0, Math.PI * 2, 0, Math.PI / 2), mat(0x558b2f), 0, .35, 0); shell.scale.set(1, .8, 1.15); g.add(shell);
    const rim = mesh(new THREE.CylinderGeometry(.75, .75, .12, 12), mat(0x8bc34a), 0, .35, 0); rim.scale.z = 1.15; g.add(rim);
    g.add(mesh(new THREE.SphereGeometry(0.25, 12, 10), soft(0xaed581), 0, .55, .9));
    for (const sx of [-1, 1]) g.add(mesh(new THREE.SphereGeometry(.05, 6, 4), black, sx * .1, .62, 1.12));
    g.add(mesh(new THREE.TorusGeometry(.07, .015, 6, 12), new THREE.MeshBasicMaterial({ color: 0x5d4037 }), .1, .62, 1.13));
  } else if (kind === 'leylek') {
    const w = soft(0xfafafa);
    const body = mesh(new THREE.SphereGeometry(.45, 12, 10), w, 0, 1.5, 0); body.scale.set(.8, .8, 1.3); g.add(body);
    const wing = mesh(new THREE.SphereGeometry(.42, 10, 8), mat(0x212121), 0, 1.55, -.2); wing.scale.set(.85, .5, 1.1); g.add(wing);
    const neck = mesh(new THREE.CylinderGeometry(.08, .1, .8, 8), w, 0, 2.05, .35); neck.rotation.x = .3; g.add(neck);
    g.add(mesh(new THREE.SphereGeometry(.17, 10, 8), w, 0, 2.45, .48));
    const beak = mesh(new THREE.ConeGeometry(.06, .55, 6), mat(0xff7043), 0, 2.42, .85); beak.rotation.x = Math.PI / 2; g.add(beak);
    for (const sx of [-1, 1]) { g.add(mesh(new THREE.CylinderGeometry(.03, .03, 1.2, 5), mat(0xff7043), sx * .12, .6, 0)); g.add(mesh(new THREE.SphereGeometry(.035, 6, 4), black, sx * .1, 2.5, .6)); }
  } else if (kind === 'tilki') {
    const o = soft(0xff8f00), w = soft(0xfff3e0);
    const body = mesh(new THREE.SphereGeometry(.45, 12, 10), o, 0, .8, 0); body.scale.set(1, 1.15, .9); g.add(body);
    g.add(mesh(new THREE.SphereGeometry(.38, 14, 10), o, 0, 1.55, 0));
    const sn = mesh(new THREE.ConeGeometry(.18, .4, 10), w, 0, 1.48, .45); sn.rotation.x = Math.PI / 2; g.add(sn);
    for (const sx of [-1, 1]) { g.add(mesh(new THREE.ConeGeometry(.13, .32, 4), o, sx * .22, 1.95, 0)); g.add(mesh(new THREE.SphereGeometry(.05, 6, 4), black, sx * .14, 1.62, .33)); }
    const tail = mesh(new THREE.ConeGeometry(.22, .9, 8), o, 0, .6, -.6); tail.rotation.x = -1.1; g.add(tail);
    g.add(mesh(new THREE.BoxGeometry(.6, .5, .05), mat(0x5c6bc0), 0, .8, .42));
  } else if (kind === 'guvercin') {
    const grey = soft(0xb0bec5), neck = soft(0x7e57c2, { metalness: .3 });
    const body = mesh(new THREE.SphereGeometry(.45, 12, 10), grey, 0, .65, 0); body.scale.set(.85, .8, 1.2); g.add(body);
    g.add(mesh(new THREE.SphereGeometry(.28, 12, 10), neck, 0, 1.05, .3));
    g.add(mesh(new THREE.SphereGeometry(.22, 12, 10), grey, 0, 1.32, .38));
    const beak = mesh(new THREE.ConeGeometry(.05, .18, 6), mat(0xffb74d), 0, 1.3, .62); beak.rotation.x = Math.PI / 2; g.add(beak);
    for (const sx of [-1, 1]) { g.add(mesh(new THREE.SphereGeometry(.045, 6, 4), mat(0xff7043), sx * .12, 1.38, .54)); const wg = mesh(new THREE.SphereGeometry(.3, 8, 6), soft(0x90a4ae), sx * .3, .7, -.05); wg.scale.set(.4, .7, 1.1); g.add(wg); }
    const tl = mesh(new THREE.BoxGeometry(.35, .06, .45), grey, 0, .55, -.55); tl.rotation.x = .3; g.add(tl);
  } else if (kind === 'tavsan') {
    const w = soft(0xf5f5f5), p = soft(0xf8bbd0);
    const body = mesh(new THREE.SphereGeometry(.45, 12, 10), w, 0, .7, 0); body.scale.set(1, 1.1, .9); g.add(body);
    g.add(mesh(new THREE.SphereGeometry(.36, 14, 10), w, 0, 1.4, .05));
    for (const sx of [-1, 1]) {
      const e = mesh(new THREE.CapsuleGeometry(.09, .5, 4, 8), w, sx * .14, 1.95, -.02); e.rotation.z = sx * .15; g.add(e);
      const ei = mesh(new THREE.CapsuleGeometry(.05, .4, 4, 8), p, sx * .14, 1.95, .04); ei.rotation.z = sx * .15; g.add(ei);
      g.add(mesh(new THREE.SphereGeometry(.05, 6, 4), black, sx * .13, 1.47, .36));
    }
    g.add(mesh(new THREE.SphereGeometry(.05, 6, 4), p, 0, 1.36, .41));
    g.add(mesh(new THREE.BoxGeometry(.55, .45, .05), mat(0x8d6e63), 0, .7, .42));
  } else if (kind === 'sahin') {
    const br = soft(0x7b5236), cr = soft(0xf3e3c3), dk = soft(0x3e2a1c), yl = soft(0xffc107), navy = soft(0x1f2a5a), gd = soft(0xffd54f, { metalness: .7, roughness: .3 });
    const body = mesh(new THREE.SphereGeometry(.5, 14, 12), br, 0, 1.0, 0); body.scale.set(.85, 1.15, .85); g.add(body);
    const chest = mesh(new THREE.SphereGeometry(.38, 12, 10), cr, 0, 1.0, .2); chest.scale.set(.85, 1.1, .7); g.add(chest);
    g.add(mesh(new THREE.SphereGeometry(.36, 14, 12), br, 0, 1.78, .05));
    const face = mesh(new THREE.SphereGeometry(.26, 12, 10), cr, 0, 1.72, .2); face.scale.set(1, .9, .7); g.add(face);
    const beak = mesh(new THREE.ConeGeometry(.09, .3, 8), yl, 0, 1.66, .46); beak.rotation.x = Math.PI / 2 + .6; g.add(beak);
    for (const sx of [-1, 1]) {
      g.add(mesh(new THREE.SphereGeometry(.07, 8, 6), white, sx * .13, 1.82, .33)); g.add(mesh(new THREE.SphereGeometry(.04, 6, 4), black, sx * .13, 1.82, .39));
      const brow = mesh(new THREE.BoxGeometry(.16, .04, .04), dk, sx * .13, 1.92, .33); brow.rotation.z = sx * -.3; g.add(brow);
      const wing = mesh(new THREE.SphereGeometry(.4, 10, 8), dk, sx * .42, 1.05, -.05); wing.scale.set(.3, .9, .8); wing.rotation.z = sx * .15; g.add(wing);
      g.add(mesh(new THREE.CylinderGeometry(.05, .05, .4, 6), yl, sx * .16, .25, .05));
      g.add(mesh(new THREE.BoxGeometry(.18, .06, .26), yl, sx * .16, .05, .12));
    }
    g.add(mesh(new THREE.BoxGeometry(.45, .1, .5), dk, 0, .55, -.45));
    g.add(mesh(new THREE.CylinderGeometry(.3, .27, .2, 16), navy, 0, 2.12, .02));
    const vis = mesh(new THREE.CylinderGeometry(.24, .24, .03, 16, 1, false, -Math.PI / 2, Math.PI), soft(0x111111), 0, 2.03, .14); g.add(vis);
    g.add(mesh(new THREE.SphereGeometry(.06, 8, 6), gd, 0, 2.15, .3));
  } else if (kind === 'keci') {
    const b = soft(0x5d4037), w = soft(0xefe6dc);
    const body = mesh(new THREE.CapsuleGeometry(.35, .6, 4, 10), b, 0, .85, 0); body.rotation.x = Math.PI / 2; g.add(body);
    g.add(mesh(new THREE.SphereGeometry(.28, 12, 10), b, 0, 1.35, .55));
    for (const sx of [-1, 1]) {
      const h = mesh(new THREE.ConeGeometry(.06, .4, 6), w, sx * .12, 1.68, .45); h.rotation.x = -.5; g.add(h);
      g.add(mesh(new THREE.SphereGeometry(.045, 6, 4), white, sx * .13, 1.42, .78));
      for (const sz of [-1, 1]) g.add(mesh(new THREE.CylinderGeometry(.07, .06, .6, 6), b, sx * .2, .3, sz * .35));
    }
    g.add(mesh(new THREE.ConeGeometry(.08, .25, 6), w, 0, 1.12, .72));
  }
  return shadowy(g);
}
function addNpc(id, name, kind, x, z, rot) {
  const m = animalModel(kind), y = heightAt(x, z); m.position.set(x, y, z); m.rotation.y = rot; scene.add(m);
  const tall = kind === 'leylek' ? 3.4 : kind === 'tavsan' ? 2.9 : 2.6;
  const mark = mesh(new THREE.OctahedronGeometry(.28), new THREE.MeshStandardMaterial({ color: 0xffd54f, emissive: 0x806000 }), x, y + tall, z); scene.add(mark);
  const n = { id, name, kind, x, z, mesh: m, mark, y, tall }; npcs.push(n); addPillar(x, z, .7, y + 1.5); return n;
}
function addCage(id, x, z, friendModel, word, emoji, friend) {
  const y = heightAt(x, z);
  friendModel.position.set(x, y, z); friendModel.scale.setScalar(.9); scene.add(friendModel);
  const g = new THREE.Group(), bar = mat(0x6d4c41);
  for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2; g.add(mesh(new THREE.CylinderGeometry(.07, .07, 2.6, 5), bar, Math.cos(a) * 1.1, 1.3, Math.sin(a) * 1.1)); }
  g.add(mesh(new THREE.CylinderGeometry(1.3, 1.3, .25, 10), mat(0x8d6e63), 0, 2.7, 0));
  g.add(mesh(new THREE.BoxGeometry(.4, .4, .2), mat(0xffc107, { metalness: .6 }), 0, 1.2, 1.15));
  g.position.set(x, y, z); scene.add(shadowy(g));
  const c = { id: R.id + ':' + id, x, z, cage: g, word, emoji, friend, open: false, y }; cages.push(c); addPillar(x, z, 1.3, y + 2.7); return c;
}
function addGate(x, z, to, need, label, color = 0xb39ddb) {
  const y = heightAt(x, z), stone = mat(0xbcaaa4);
  for (const sx of [-2.6, 2.6]) scene.add(shadowy(mesh(new THREE.BoxGeometry(1.2, 5, 1.2), stone, x + sx, y + 2.5, z)));
  scene.add(shadowy(mesh(new THREE.BoxGeometry(7, 1, 1.4), mat(0xa1887f), x, y + 5.4, z)));
  const glow = mesh(new THREE.PlaneGeometry(4, 4.6), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: .55, side: THREE.DoubleSide }), x, y + 2.4, z); scene.add(glow);
  addPillar(x - 2.6, z, .8, y + 5); addPillar(x + 2.6, z, .8, y + 5);
  gates.push({ x, z, to, need, label, glow });
}

// ---------- toplanacaklar ----------
const coinGeo = new THREE.CylinderGeometry(.32, .32, .08, 16); coinGeo.rotateX(Math.PI / 2);
const coinMat = new THREE.MeshStandardMaterial({ color: 0xffc928, metalness: .75, roughness: .25, emissive: 0x3a2a00 });
let coinN = 0;
function coinAt(x, y, z, temp = false) {
  const id = temp ? null : R.id + ':' + coinN++;
  if (id && S.got.includes(id)) return;
  const m = new THREE.Mesh(coinGeo, coinMat); m.position.set(x, y, z); m.castShadow = true; scene.add(m);
  coins.push({ id, mesh: m, taken: false, k: Math.random() * 6 });
}
function coinLine(x1, z1, x2, z2, n, lift = 1.1) { for (let i = 0; i < n; i++) { const t = n === 1 ? 0 : i / (n - 1); const x = x1 + (x2 - x1) * t, z = z1 + (z2 - z1) * t; coinAt(x, heightAt(x, z) + lift, z); } }
function coinRing(cx, cz, r, n, y = null) { for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2, x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r; coinAt(x, (y ?? heightAt(x, z)) + 1.1, z); } }
const jarMat = new THREE.MeshStandardMaterial({ color: 0xffb300, emissive: 0x6a3a00, roughness: .25, transparent: true, opacity: .95 });
function spawnJar(id, x, y, z) {
  if (S.honey.includes(id) || honeyJars.find(h => h.id === id)) return;
  const g = new THREE.Group();
  g.add(mesh(new THREE.CylinderGeometry(.35, .3, .6, 12), jarMat));
  g.add(mesh(new THREE.CylinderGeometry(.38, .38, .14, 12), mat(0xd84315), 0, .37, 0));
  g.add(mesh(new THREE.CylinderGeometry(.355, .31, .22, 12, 1, true), new THREE.MeshStandardMaterial({ color: 0xfff8e1, side: THREE.DoubleSide })));
  const halo = mesh(new THREE.TorusGeometry(.6, .04, 6, 24), new THREE.MeshBasicMaterial({ color: 0xfff176, transparent: true, opacity: .7 })); halo.rotation.x = Math.PI / 2; g.add(halo);
  g.position.set(x, y, z); scene.add(shadowy(g)); honeyJars.push({ id, mesh: g });
}
// görev eşyası (kayısı, yumurta, testi...)
function pickupAt(quest, id, x, y, z, kind) {
  const key = R.id + ':' + quest + ':' + id;
  if (S.items.includes(key)) return;
  let m;
  if (kind === 'kayisi') { m = mesh(new THREE.SphereGeometry(.32, 12, 10), new THREE.MeshStandardMaterial({ color: 0xffa000, emissive: 0x4a2500, roughness: .5 })); const l = mesh(new THREE.ConeGeometry(.08, .25, 4), mat(0x43a047), 0, .32, 0); l.rotation.z = .6; m.add(l); }
  else if (kind === 'yumurta') { m = mesh(new THREE.SphereGeometry(.28, 14, 10), new THREE.MeshStandardMaterial({ color: 0xe3f2fd, emissive: 0x223344, roughness: .3 })); m.scale.y = 1.3; }
  else { m = new THREE.Group(); const c = soft(0xc0603a); m.add(mesh(new THREE.SphereGeometry(.3, 12, 10), c)); m.add(mesh(new THREE.CylinderGeometry(.1, .14, .25, 10), c, 0, .32, 0)); const h = mesh(new THREE.TorusGeometry(.12, .035, 6, 12), c, .25, .15, 0); h.rotation.y = Math.PI / 2; m.add(h); }
  m.position.set(x, y, z); scene.add(shadowy(m));
  pickups.push({ quest, key, x, y, z, mesh: m, taken: false });
}
// sis yaratıkları: üstüne zıpla ya da B ile çarp, kelebeğe dönsün
function addFog(x, z, r) {
  const g = new THREE.Group(); const m = new THREE.MeshStandardMaterial({ color: 0x8e8ea8, roughness: 1, transparent: true, opacity: .88, flatShading: true });
  for (let i = 0; i < 5; i++) g.add(mesh(new THREE.IcosahedronGeometry(.45 + rnd(i + x) * .25, 1), m, (rnd(i) - .5) * .9, rnd(i + 2) * .5, (rnd(i + 4) - .5) * .6));
  for (const sx of [-1, 1]) {
    g.add(mesh(new THREE.SphereGeometry(.12, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffffff }), sx * .2, .35, .5));
    g.add(mesh(new THREE.SphereGeometry(.06, 6, 4), new THREE.MeshBasicMaterial({ color: 0x222222 }), sx * .2, .33, .6));
    const brow = mesh(new THREE.BoxGeometry(.22, .05, .05), new THREE.MeshBasicMaterial({ color: 0x333344 }), sx * .2, .52, .58); brow.rotation.z = sx * .4; g.add(brow);
  }
  scene.add(shadowy(g));
  fogs.push({ cx: x, cz: z, r, a: rnd(x * z) * 6, mesh: g, alive: true, t: 0 });
}

// ================= BÖLGELER =================
const REGIONS = {};

// ---------- 1) Kayısı Vadisi ----------
REGIONS.vadi = {
  id: 'vadi', name: 'Kayısı Vadisi', sky: [0x3d9df2, 0xcfeeff], hemi: [0xdff1ff, 0x5b7d3a], start: [2, 3],
  MESA: { x: -42, z: -34, r: 13, h: 12 }, MILL: { x: 40, z: 10 },
  riverZ(x) { return 26 + Math.sin(x * 0.05) * 9; },
  paths: [[[0, 0], [24, -16], [36, -26]], [[0, 0], [-20, -18], [-30, -24]], [[0, 0], [0, 26]], [[0, 26], [10, 40], [36, 36]], [[0, 0], [-26, 14]]],
  height(x, z) {
    let h = 1.6 + Math.sin(x * 0.06) * Math.cos(z * 0.05) * 2.2 + Math.sin((x + z) * 0.09) * 1.1 + Math.cos(x * 0.13 - z * 0.07) * 0.5;
    const dv = Math.hypot(x, z); h = h * smooth(10, 20, dv) + 2 * (1 - smooth(10, 20, dv));
    const dr = Math.abs(z - this.riverZ(x)); h = h * smooth(2.5, 7, dr) + (-1.8) * (1 - smooth(2.5, 7, dr));
    const M = this.MESA, dm = Math.hypot(x - M.x, z - M.z); h += M.h * (1 - smooth(M.r - 1.5, M.r + 1.2, dm));
    return h + edgeMountains(x, z);
  },
  color(x, y, z, ny, k) {
    if (ny < 0.62) return k < .5 ? 0x9b8f84 : 0xa89c90;
    if (y < 0.5) return k < .5 ? 0xe9d79d : 0xf1e2ac;
    if (lineDist(this.paths, x, z) < 1.7) return k < .5 ? 0xd9b37a : 0xcfa86f;
    if (y > 16) return k < .5 ? 0xf4f7fb : 0xe6edf5;
    return [0x7ccf4a, 0x86d653, 0x72c443, 0x8fdc5c][Math.floor(k * 4)];
  },
  build() {
    const M = this.MESA, MILL = this.MILL, rz = x => this.riverZ(x);
    house(-7, -6, 0.4); house(7, -7, -0.5, 0xffe0b2, 0x6d4c41); house(-9, 7, 2.6, 0xe3f2fd, 0x1565c0); house(9, 6, -2.4, 0xfff9c4, 0xd84315);
    fence(-14, -12, -3, -14); fence(3, -14, 14, -12);
    {
      const y = heightAt(0, 0);
      scene.add(shadowy(mesh(new THREE.CylinderGeometry(1.1, 1.2, 1, 10), mat(0xbdbdbd), 0, y + .5, 0)));
      const r = mesh(new THREE.ConeGeometry(1.5, 0.9, 4), mat(0xd84315), 0, y + 2.7, 0); r.rotation.y = Math.PI / 4; scene.add(shadowy(r));
      for (const sx of [-0.9, 0.9]) scene.add(mesh(new THREE.BoxGeometry(.15, 2.2, .15), mat(0x8d6e63), sx, y + 1.3, 0));
      addPillar(0, 0, 1.2, y + 1);
    }
    for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) tree(26 + i * 5 + (j % 2) * 2, -36 + j * 6, 0.95, 'kayisi');
    for (let i = 0; i < 90; i++) {
      const a = rnd(i) * Math.PI * 2, r = 22 + rnd(i + 9) * 34, x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (Math.abs(z - rz(x)) < 6 || lineDist(this.paths, x, z) < 3 || Math.hypot(x - M.x, z - M.z) < M.r + 3) continue;
      if (x > 22 && x < 46 && z > -40 && z < -20) continue;
      if (Math.hypot(x - 40, z - 10) < 8 || Math.hypot(x - 56, z + 4) < 8) continue;
      tree(x, z, 0.8 + rnd(i + 3) * 0.6);
    }
    for (let i = 0; i < 26; i++) { const x = (rnd(i + 50) - .5) * 110, z = (rnd(i + 80) - .5) * 110; if (Math.hypot(x, z) < 14 || Math.abs(z - rz(x)) < 4) continue; rock(x, z, 0.5 + rnd(i) * 0.9); }
    grass(0x5fae3a, [0xffffff, 0xffeb3b, 0xf06292, 0xba68c8, 0xff7043], 700, (x, z) => lineDist(this.paths, x, z) > 1.8);
    // köprü
    {
      const z = rz(0);
      for (let i = -5; i <= 5; i++) addPlatform(0, 1.6 + Math.cos(i / 5 * 1.2) * 0.3, z + i * 0.9, 3, 0.85, i % 2 ? 0xb07040 : 0xc0804a, null, 0.3);
      for (const sx of [-1.6, 1.6]) {
        scene.add(shadowy(mesh(new THREE.BoxGeometry(.15, .15, 10), mat(0x8d5a32), sx, 2.6, z)));
        for (let i = -5; i <= 5; i += 2) scene.add(mesh(new THREE.BoxGeometry(.18, 1.1, .18), mat(0x8d5a32), sx, 2.1, z + i * .9));
      }
    }
    for (let i = 0; i < 6; i++) { const z = rz(-34) - 5 + i * 2; addPlatform(-34 + Math.sin(i) * 0.6, 0.55, z, 1.4, 1.4, 0xa1a1a1, null, 1.2); }
    // Kuzu Tepesi basamakları
    const steps = [];
    for (let i = 0; i < 9; i++) {
      const a = 0.6 + i * 0.32, r = M.r + 2.5, x = M.x + Math.cos(a) * r, z = M.z + Math.sin(a) * r;
      steps.push(addPlatform(x, Math.min(heightAt(x, z) + 1.2 + i * 1.25, M.h + 4), z, 2.2, 2.2, 0x9e8e7e, i === 5 ? { ax: 'y', amp: 0.9, sp: 1.3 } : null, 0.9));
    }
    mushroom(M.x + 17, M.z + 2); mushroom(14, 14); mushroom(-18, -2);
    // değirmen
    const my = heightAt(MILL.x, MILL.z), mg = new THREE.Group();
    mg.add(mesh(new THREE.CylinderGeometry(1.8, 2.6, 12, 8), mat(0xfafafa), 0, 6, 0));
    mg.add(mesh(new THREE.ConeGeometry(2.4, 2.2, 8), mat(0xd84315), 0, 13.1, 0));
    const hub = new THREE.Group(); hub.position.set(0, 11, 2.4); mg.add(hub);
    for (let i = 0; i < 4; i++) { const arm = new THREE.Group(); arm.add(mesh(new THREE.BoxGeometry(0.7, 5, 0.12), mat(0xfff8e1), 0, 2.6, 0)); arm.rotation.z = i * Math.PI / 2; hub.add(arm); }
    mg.position.set(MILL.x, my, MILL.z); scene.add(shadowy(mg)); addPillar(MILL.x, MILL.z, 2.4, my + 12);
    this.hub = hub;
    for (let i = 0; i < 12; i++) { const a = i * 0.62; addPlatform(MILL.x + Math.cos(a) * 3.6, my + 1.2 + i * 0.95, MILL.z + Math.sin(a) * 3.6, 1.8, 1.8, 0xc0804a, null, 0.35); }
    this.millTop = my + 12.6; addPlatform(MILL.x, this.millTop, MILL.z, 4, 4, 0xa0522d, null, 0.4);
    this.bell = shadowy(mesh(new THREE.CylinderGeometry(0.2, 0.55, 0.8, 10), soft(0xffc107, { metalness: .6, roughness: .3 }), MILL.x, this.millTop + 1.3, MILL.z)); scene.add(this.bell);
    // dostlar
    addNpc('pamuk', 'Pamuk Koyun', 'koyun', -5, 3, 0.8);
    addNpc('tosba', 'Tosba Dede', 'kaplumbaga', 22, -24, -0.6);
    addNpc('lale', 'Leylek Lale', 'leylek', MILL.x - 5, MILL.z + 4, -1.2);
    addNpc('findik', 'Fındık Usta', 'tilki', 6, -2, -0.9);
    this.lamb = { mesh: animalModel('kuzu'), x: M.x + 2, z: M.z - 2, follow: false, home: false };
    this.lamb.mesh.position.set(this.lamb.x, heightAt(this.lamb.x, this.lamb.z), this.lamb.z); scene.add(this.lamb.mesh);
    [[24, -33], [33, -31], [38, -24], [29, -38], [43, -34]].forEach(([x, z], i) => pickupAt('kayisi', i, x, heightAt(x, z) + .6, z, 'kayisi'));
    addCage('bal', -28, 14, bearModel(0xe0a040, 0xfff0c8), ['ka', 'pı'], '🚪', 'Bal');
    addCage('kar', 44, -46, bearModel(0xf5f5f5, 0xffe0e0), ['ki', 'lit'], '🔒', 'Kar');
    // paralar
    coinLine(3, -3, 20, -14, 6); coinLine(-3, -3, -18, -16, 6); coinLine(0, 6, 0, 16, 5); coinLine(-4, 6, -22, 13, 6);
    coinRing(0, 0, 9, 8);
    for (const p of steps) coinAt(p.x, p.y + 1, p.z);
    coinRing(M.x, M.z, 5, 6, heightAt(M.x, M.z));
    for (const p of platforms.filter(p => Math.hypot(p.x - MILL.x, p.z - MILL.z) < 5)) coinAt(p.x, p.y + 1, p.z);
    coinLine(10, 40, 34, 36, 7); coinLine(26, -20, 44, -40, 6);
    // kasalar ve bayraklar
    [[12, 2], [-12, -2], [-30, 6], [30, 24], [18, -40], [-20, 30], [46, -12]].forEach(([x, z], i) => crateAt('k' + i, x, null, z));
    flagAt('koy', 3, -5); flagAt('tepe', M.x + 3, M.z + 2); flagAt('degirmen', MILL.x - 4, MILL.z - 4); flagAt('bahce', 24, -20);
    // sisler
    addFog(16, -4, 4); addFog(-16, -10, 5); addFog(30, -28, 5); addFog(-30, 18, 4); addFog(34, 12, 4); addFog(10, 34, 5);
    addGate(-4, -60, 'peri', 6, 'Peribacaları');
    addGate(56, -4, 'us', 0, 'Hava Üssü', 0xffd54f);
    { const y = heightAt(50, 2), sg = signMesh('✈ HAVA ÜSSÜ', 3.2, .9); sg.position.set(50, y + 2.6, 2); sg.rotation.y = -Math.PI / 2; scene.add(sg);
      scene.add(shadowy(mesh(new THREE.BoxGeometry(.2, 2.6, .2), mat(0x8d6e63), 50, y + 1.3, 2))); }
    coinLine(42, -2, 52, -4, 5);
  },
  goal() {
    const L = this.lamb, M = this.MESA, MILL = this.MILL, c = [];
    c.push(...jarGoals({ h_tepe: "Kuzu Tepesi'nin üstünde", h_zil: 'değirmenin tepesinde', h_kuzu: "Pamuk'un yanında", h_kayisi: "Tosba Dede'nin yanında", h_bal: "Bal'ın yanında", h_kar: "Kar'ın yanında" }));
    const kz = quest('kuzu'), ky = quest('kayisi'), zl = quest('zil');
    if (kz === 0) c.push(npcGoal('kuzu0', 'pamuk', "Pamuk Koyun'la konuş", "Pamuk Koyun'un yanına git, B'ye bas ve konuş. Sana bir görev verecek."));
    else if (kz === 1 && !L.follow) c.push({ key: 'kuzu1', x: L.x, y: heightAt(L.x, L.z) + 1, z: L.z, text: "Kuzu Tepesi'ne çık, kuzu Pıtırcık'ı bul", say: "Kuzu Pıtırcık, Kuzu Tepesi'nin üstünde. Taş basamaklardan zıplayarak çık." });
    else if (kz === 1) c.push(npcGoal('kuzu2', 'pamuk', "Pıtırcık'ı annesi Pamuk'a götür", 'Pıtırcık seninle geliyor. Onu annesi Pamuk Koyun’a götür.'));
    if (ky === 0) c.push(npcGoal('kayisi0', 'tosba', "Tosba Dede'yle konuş", "Kaplumbağa Tosba Dede'nin yanına git, B'ye bas ve konuş."));
    else if (ky === 1 && countItems('kayisi') < 5) c.push(...nearestOf(pickupGoals('kayisi', 'kayisi1', 'Kayısı bahçesinden kayısı topla (' + countItems('kayisi') + '/5)', 'Kayısı bahçesinde yerdeki turuncu kayısıları topla. Beş tane lazım.')));
    else if (ky === 1) c.push(npcGoal('kayisi2', 'tosba', "Kayısıları Tosba Dede'ye götür", "Beş kayısı topladın! Tosba Dede'ye götür, B'ye bas."));
    if (zl === 0) c.push(npcGoal('zil0', 'lale', "Leylek Lale'yle konuş", "Değirmenin yanındaki Leylek Lale'ye git, B'ye bas ve konuş."));
    else if (zl === 1) c.push({ key: 'zil1', x: MILL.x, y: this.millTop + 1, z: MILL.z, text: 'Değirmenin tepesine çık, zili çal', say: "Değirmenin etrafındaki basamaklardan tepeye çık. Zilin yanında B'ye bas." });
    c.push(...cageGoals());
    const g = pickGoal(this, c);
    if (g) return g;
    if (S.solo && !S.solo.seen) return { key: 'us', x: 56, y: heightAt(56, -4) + 2, z: -4, text: 'Hava Üssü kapısı: SoloTürk seni bekliyor!' };
    if (S.honey.length >= 6 && !S.honey.includes('h_yumurta')) return { key: 'peri', x: -4, y: heightAt(-4, -60) + 2, z: -60, text: 'Peribacaları kapısı açıldı! Oraya git', say: "Vadideki bütün balları topladın, maşallah! Peribacaları kapısı açıldı. Kapının önünde B'ye bas." };
    return { key: 'bitti', text: "Vadide bal kalmadı! Peribacaları'na ya da Hava Üssü'ne git" };
  },
  restore() {
    if (quest('kuzu') === 2) this.lamb.home = true;
    const pm = npcs.find(n => n.id === 'pamuk'), tb = npcs.find(n => n.id === 'tosba');
    if (quest('kuzu') === 2) spawnJar('h_kuzu', pm.x + 1.5, pm.y + 1.2, pm.z + 1.5);
    if (quest('kayisi') === 2) spawnJar('h_kayisi', tb.x, tb.y + 2, tb.z + 1.5);
    if (quest('zil') === 2) spawnJar('h_zil', this.MILL.x + 1.5, this.millTop + 1, this.MILL.z + 1);
    spawnJar('h_tepe', this.MESA.x - 3, heightAt(this.MESA.x, this.MESA.z) + 1.2, this.MESA.z + 3);
  },
  quests() {
    return [
      ['🐑', "Pamuk'un kuzusunu Kuzu Tepesi'nden getir", quest('kuzu')],
      ['🍑', "Tosba Dede'ye 5 kayısı topla (" + countItems('kayisi') + '/5)', quest('kayisi')],
      ['🔔', 'Değirmenin tepesindeki zili çal', quest('zil')],
      ['🐻', "Kafesteki Bal'ı kurtar", S.cages.includes('vadi:bal') ? 2 : 1],
      ['🐻', "Kafesteki Kar'ı kurtar", S.cages.includes('vadi:kar') ? 2 : 1],
      ['🍯', "Kuzu Tepesi'nin gizli bal kavanozu", S.honey.includes('h_tepe') ? 2 : 1],
    ];
  },
  talk(n) {
    const id = n.id, nm = n.name, L = this.lamb;
    if (id === 'pamuk') {
      if (quest('kuzu') === 0) { S.quests.kuzu = 1; bubble(nm, "Meee! Kuzum Pıtırcık Kuzu Tepesi'ne çıkmış, inemiyor! Taş basamaklardan zıplayıp onu bana getirir misin?"); }
      else if (quest('kuzu') === 1) bubble(nm, L.follow ? 'Pıtırcık seninle geliyor! Biraz daha yaklaşın.' : 'Kuzu Tepesi şurada, büyük kayalık tepe. Basamaklardan zıpla!');
      else bubble(nm, "Pıtırcık'ı getirdiğin için çok teşekkürler!");
    } else if (id === 'tosba') {
      const got = countItems('kayisi');
      if (quest('kayisi') === 0) { S.quests.kayisi = 1; bubble(nm, 'Merhaba evlat. Rüzgâr kayısılarımı bahçeye saçtı. Bana beş kayısı toplar mısın?'); }
      else if (quest('kayisi') === 1 && got < 5) bubble(nm, got + ' kayısı topladın. ' + (5 - got) + ' tane daha var!');
      else if (quest('kayisi') === 1) spell('kayisi', ['ka', 'yı', 'sı'], '🍑', 'kayısı yaz!', 'Aferin! Şimdi kayısı kelimesini hecelerle yaz.', ok => {
        if (!ok) return; S.quests.kayisi = 2; bubble(nm, "Malatya'nın kayısısı dünyanın en tatlısıdır! Al, bu bal kavanozu senin.");
        rewardHoney('h_kayisi', n.x, n.y + 2, n.z + 1.5); save();
      });
      else bubble(nm, 'Kayısı reçeli yapacağım, sana da getiririm!');
    } else if (id === 'lale') {
      if (quest('zil') === 0) { S.quests.zil = 1; bubble(nm, 'Lak lak! Değirmenin zili çalmazsa değirmen dönmüyor. Basamaklardan tepeye çık ve zili çal!'); }
      else if (quest('zil') === 1) bubble(nm, 'Zil değirmenin en tepesinde. Basamaklardan dikkatlice zıpla!');
      else bubble(nm, 'Değirmen dönüyor, un öğütüyor. Teşekkürler!');
    }
  },
  near(p) {
    if (quest('zil') === 1 && Math.hypot(p.x - this.MILL.x, p.z - this.MILL.z) < 3 && p.y > this.millTop - .5) return {
      type: 'special', icon: '🔔', run: () => {
        S.quests.zil = 2; sfx('horn1'); const b = this.bell.position; burst(b.x, b.y, b.z, 0xffd54f, 24);
        bubble('Değirmen', 'Dan dan! Zil çaldı, değirmen dönmeye başladı!'); rewardHoney('h_zil', this.MILL.x + 1.5, this.millTop + 1, this.MILL.z + 1); save();
      },
    };
    return null;
  },
  tick(dt, t) {
    const L = this.lamb;
    if (quest('kuzu') === 1 && !L.follow && Math.hypot(player.pos.x - L.x, player.pos.z - L.z) < 2.2 && Math.abs(player.pos.y - heightAt(L.x, L.z)) < 1.5) {
      L.follow = true; sfx('pop'); bubble('Pıtırcık', 'Meee! Beni buldun! Annemin yanına götürür müsün?');
    }
    if (L.follow && !L.home) {
      const tx = player.pos.x - Math.sin(player.yaw) * 1.6, tz = player.pos.z - Math.cos(player.yaw) * 1.6;
      L.x += (tx - L.x) * Math.min(1, dt * 3); L.z += (tz - L.z) * Math.min(1, dt * 3);
      L.mesh.position.set(L.x, Math.max(heightAt(L.x, L.z), player.pos.y - .1) + Math.abs(Math.sin(t * 9)) * .15, L.z); L.mesh.rotation.y = player.yaw;
      const pm = npcs.find(n => n.id === 'pamuk');
      if (Math.hypot(L.x - pm.x, L.z - pm.z) < 4) {
        L.home = true; S.quests.kuzu = 2; bubble(pm.name, 'Pıtırcık! Kuzum! Çok teşekkürler, al bu bal kavanozu senin.');
        rewardHoney('h_kuzu', pm.x + 1.5, pm.y + 1.2, pm.z + 1.5); save();
      }
    }
    if (L.home) L.mesh.position.set(-3.5, heightAt(-3.5, 4.5), 4.5);
    this.hub.rotation.z += dt * (quest('zil') === 2 ? 1.4 : 0.15);
    this.bell.rotation.z = quest('zil') === 2 ? Math.sin(t * 6) * .3 : 0;
  },
  items: { kayisi: 5 },
};

// yol gösterici yardımcıları: aday hedeflerden birini seç (bitene kadar aynı hedefte kal)
function pickGoal(R0, list) {
  if (!list.length) return null;
  const P = player.pos, d = g => Math.hypot(P.x - g.x, P.z - g.z);
  let g = list.find(c => c.key === R0._gk);
  if (!g) g = list.reduce((a, c) => d(c) < d(a) ? c : a);
  R0._gk = g.key; return g;
}
function jarGoals(where) {
  return honeyJars.map(h => ({ key: 'jar:' + h.id, x: h.mesh.position.x, y: h.mesh.position.y, z: h.mesh.position.z,
    text: '🍯 Bal kavanozunu al' + (where[h.id] ? ': ' + where[h.id] : '!'), say: 'Bal kavanozu ' + (where[h.id] ? where[h.id] : 'orada') + '! Sarı oku takip et ve al.' }));
}
function npcGoal(key, id, text, sayText) { const n = npcs.find(n => n.id === id); return { key, x: n.x, y: n.y + 2, z: n.z, text, say: sayText || text + ". Yanına gidip B'ye bas." }; }
function pickupGoals(q, key, text, sayText) {
  return pickups.filter(p => p.quest === q && !p.taken).map(p => ({ key, x: p.x, y: p.y, z: p.z, text, say: sayText, p }));
}
function nearestOf(list) { if (!list.length) return []; const P = player.pos, d = g => Math.hypot(P.x - g.x, P.z - g.z); return [list.reduce((a, c) => d(c) < d(a) ? c : a)]; }
function cageGoals() {
  return cages.filter(c => !c.open && c.id.startsWith(R.id + ':')).map(c => ({ key: 'cage:' + c.id, x: c.x, y: c.y + 2, z: c.z,
    text: c.friend + ' kafeste! Kurtar', say: c.friend + " kafeste kalmış. Kafesin yanına git, B'ye bas, kelimeyi hecelerle yaz." }));
}

// ---------- 2) Peribacaları ----------
REGIONS.peri = {
  id: 'peri', name: 'Peribacaları', sky: [0x5b9fe6, 0xf6d9c4], hemi: [0xfff0e0, 0xb07850], water: 0x4fc3d9, start: [0, 46],
  CASTLE: { x: -30, z: -18, r: 11, h: 16 }, LAKE: { x: 30, z: 22, r: 11 },
  chimneys: [],
  height(x, z) {
    let h = 1.8 + Math.sin(x * 0.05 + 1) * Math.cos(z * 0.06) * 2.4 + Math.sin((x - z) * 0.08) * 1.2;
    const C = this.CASTLE, dc = Math.hypot(x - C.x, z - C.z); h += C.h * (1 - smooth(C.r - 2, C.r + 1.5, dc));
    const L = this.LAKE, dl = Math.hypot(x - L.x, (z - L.z) * 1.2); h = h * smooth(L.r - 3, L.r + 3, dl) + (-2) * (1 - smooth(L.r - 3, L.r + 3, dl));
    const ds = Math.hypot(x, z - 46); h = h * smooth(6, 12, ds) + 2 * (1 - smooth(6, 12, ds));
    return h + edgeMountains(x, z) * 0.8;
  },
  color(x, y, z, ny, k) {
    if (y < 0.4) return k < .5 ? 0xead9b5 : 0xf2e2c0;
    // yumuşak tüf katmanları: yüksekliğe göre krem, şeftali, gül rengi
    const band = ((Math.floor((y + Math.sin(x * .15 + z * .1) * .6) * 0.45) % 3) + 3) % 3;
    const bands = [[0xefd3b1, 0xebcfac], [0xe9b78f, 0xe5b38a], [0xdc9e7b, 0xd89a76]][band];
    if (ny < 0.7) return [0xc98d6c, 0xc58967][k < .5 ? 0 : 1];
    if (ny > .92 && y < 5 && k < .2) return 0xc9cf8a; // seyrek otlar
    return bands[k < .5 ? 0 : 1];
  },
  chimney(x, z, h, r, top = false) {
    const y = heightAt(x, z), g = new THREE.Group();
    const geo = new THREE.CylinderGeometry(r * .45, r, h, 9, 4); const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) { const k = 1 + (rnd(i + x) - .5) * .12; pos.setX(i, pos.getX(i) * k); pos.setZ(i, pos.getZ(i) * k); }
    geo.computeVertexNormals();
    g.add(mesh(geo, mat([0xf1d9bc, 0xe9c4a0, 0xf5e0c8][Math.floor(rnd(x + z) * 3)]), 0, h / 2, 0));
    g.add(mesh(new THREE.ConeGeometry(r * .75, r * .7, 8), mat(0x7a5a48), 0, h + r * .3, 0));
    if (rnd(x * 3) < .6) { g.add(mesh(new THREE.BoxGeometry(.7, 1.1, .1), mat(0x5d4037), 0, 1.6, r * .86)); g.add(mesh(new THREE.BoxGeometry(.4, .4, .1), mat(0x3e2723), r * .3, h * .45, r * .7)); }
    g.position.set(x, y - .2, z); g.rotation.y = rnd(x * z) * 6; scene.add(shadowy(g));
    addPillar(x, z, r * .82, y + h);
    const c = { x, z, top: y + h + r * .55, r };
    if (top) addPlatform(x, c.top, z, r * 1.1, r * 1.1, 0x7a5a48, null, .3);
    this.chimneys.push(c); return c;
  },
  balloon(x, z, low, high, color, sp, phase) {
    const g = new THREE.Group();
    g.add(mesh(new THREE.BoxGeometry(1.8, .9, 1.8), mat(0x8d5a2b), 0, -.45, 0));
    g.add(mesh(new THREE.BoxGeometry(1.9, .12, 1.9), mat(0x6d4220), 0, 0, 0));
    for (const [sx, sz] of [[-.8, -.8], [.8, -.8], [-.8, .8], [.8, .8]]) g.add(mesh(new THREE.CylinderGeometry(.02, .02, 2.6, 4), mat(0x5d4037), sx, 1.3, sz));
    const env = new THREE.Group(); env.position.y = 4.4; g.add(env);
    for (let i = 0; i < 8; i++) { const seg = mesh(new THREE.SphereGeometry(2.2, 6, 12, i * Math.PI / 4, Math.PI / 4), soft(i % 2 ? 0xfff3e0 : color, { side: THREE.DoubleSide })); seg.scale.y = 1.15; env.add(seg); }
    const cone = mesh(new THREE.ConeGeometry(1.1, 1.4, 8), soft(color), 0, -2.6, 0); cone.rotation.x = Math.PI; env.add(cone);
    shadowy(g);
    const p = addPlatform(x, (low + high) / 2, z, 1.8, 1.8, 0, { ax: 'y', amp: (high - low) / 2, sp, ph: phase }, 0, g);
    p.isBalloon = true; return p;
  },
  build() {
    const C = this.CASTLE, L = this.LAKE;
    const y0 = heightAt(C.x, C.z);
    // Uçhisar gibi büyük kaya kale: oyma pencereler ve sarmal basamaklar
    for (let i = 0; i < 14; i++) {
      const a = i / 14 * Math.PI * 2, r = C.r - .6, yy = y0 - 6 + (i % 4) * 2.5;
      const w = mesh(new THREE.BoxGeometry(.6, .8, .2), mat(0x4e342e), C.x + Math.cos(a) * r, yy, C.z + Math.sin(a) * r); w.lookAt(C.x, yy, C.z); scene.add(w);
    }
    for (let i = 0; i < 14; i++) {
      const a = 2.4 + i * 0.36, r = C.r + 2.2, x = C.x + Math.cos(a) * r, z = C.z + Math.sin(a) * r;
      addPlatform(x, Math.min(heightAt(x, z) + 1 + i * 1.15, y0 + 1), z, 2.2, 2.2, 0xd7b89a, i === 7 ? { ax: 'y', amp: 1, sp: 1.1 } : null, .8);
    }
    // peribacaları
    const spots = [[-8, 20, 9, 2.4], [-14, 28, 12, 2.8, true], [8, 12, 8, 2.2], [14, 2, 13, 3, true], [-4, 4, 7, 2], [22, -8, 11, 2.6], [-18, 8, 10, 2.6, true],
      [36, -20, 14, 3.2, true], [42, -6, 9, 2.4], [-40, 20, 12, 2.8], [-46, 6, 9, 2.4], [6, -30, 12, 3, true], [-8, -40, 10, 2.6], [20, -38, 9, 2.4], [48, 34, 10, 2.6], [-24, 40, 8, 2.2], [26, 44, 9, 2.4], [-50, -30, 11, 2.8]];
    const tops = [];
    for (const [x, z, h, r, top] of spots) { const c = this.chimney(x, z, h, r, !!top); if (top) tops.push(c); }
    this.tops = tops;
    // sıcak hava balonları: binilir, yukarı aşağı gider
    this.balloons = [
      this.balloon(-10, 32, 2.5, tops[0].top + 1.5, 0xe53935, .32, 0),
      this.balloon(18, 4, 2.5, tops[1].top + 1.5, 0x1e88e5, .28, 1.2),
      this.balloon(-14, 12, 2.5, tops[2].top + 1.5, 0xfbc02d, .3, 2.1),
      this.balloon(32, -16, 2.8, tops[3].top + 1.5, 0x8e24aa, .26, .5),
      this.balloon(10, -26, 2.8, tops[4].top + 1.5, 0x43a047, .3, 1.7),
    ];
    this.skyBalloons = [];
    for (let i = 0; i < 6; i++) {
      const g = new THREE.Group(), c = [0xff7043, 0x29b6f6, 0xffca28, 0xab47bc, 0x66bb6a, 0xef5350][i];
      for (let k = 0; k < 8; k++) g.add(mesh(new THREE.SphereGeometry(2.2, 6, 10, k * Math.PI / 4, Math.PI / 4), soft(k % 2 ? 0xffffff : c, { side: THREE.DoubleSide })));
      g.add(mesh(new THREE.BoxGeometry(1, .6, 1), mat(0x8d5a2b), 0, -3, 0));
      g.position.set((rnd(i) - .5) * 120, 24 + rnd(i + 3) * 14, (rnd(i + 6) - .5) * 120); scene.add(g); this.skyBalloons.push(g);
    }
    const free = (x, z, m) => Math.hypot(x, z - 46) > 10 && Math.hypot(x - L.x, z - L.z) > L.r + 2 && Math.hypot(x - C.x, z - C.z) > C.r + 3 && !this.chimneys.some(c => Math.hypot(x - c.x, z - c.z) < c.r + m);
    for (let i = 0; i < 30; i++) { const x = (rnd(i + 20) - .5) * 110, z = (rnd(i + 40) - .5) * 110; if (free(x, z, 1.5)) rock(x, z, .5 + rnd(i) * .8, 0xc9a07e); }
    for (let i = 0; i < 26; i++) { const x = (rnd(i + 90) - .5) * 100, z = (rnd(i + 70) - .5) * 100; if (free(x, z, 2)) tree(x, z, .7 + rnd(i) * .4, 'kuru'); }
    grass(0xa8b860, [0xffffff, 0xffd54f, 0xce93d8], 500, (x, z) => Math.hypot(x - L.x, z - L.z) > L.r);
    house(-7, 50, .3, 0xf3dcc0, 0x8d6e63); house(8, 52, -.4, 0xefd2b0, 0xa1887f);
    addNpc('gugu', 'Güvercin Gugu', 'guvercin', -4, 40, .4);
    addNpc('pofuduk', 'Pofuduk Tavşan', 'tavsan', 6, 40, -.3);
    addNpc('karabas', 'Karabaş Keçi', 'keci', -12, 26, .8);
    addNpc('findik2', 'Fıstık Usta', 'tilki', 12, 46, -1.2);
    tops.slice(0, 3).forEach((c, i) => pickupAt('yumurta', i, c.x, c.top + .6, c.z, 'yumurta'));
    [[C.x + 4, y0 + .6, C.z - 3], [L.x - L.r - 1, heightAt(L.x - L.r - 1, L.z) + .6, L.z], [-46, heightAt(-46, 12) + .6, 12]].forEach(([x, y, z], i) => pickupAt('testi', i, x, y, z, 'testi'));
    addCage('cik', 40, 30, zipzipModel({ body: 0xffb74d, cream: 0xfff3e0, pad: 0x8bd3ff }), ['ba', 'lon'], '🎈', 'Çıtır');
    addCage('fis', -44, -40, bearModel(0x5d4037, 0xbcaaa4), ['ka', 'ya'], '🪨', 'Fıstık');
    coinLine(0, 40, 0, 22, 6); coinLine(-6, 22, -20, 4, 6); coinLine(6, 22, 26, 10, 7); coinRing(L.x, L.z, L.r - 4, 10, WATER - .4);
    for (const p of platforms.filter(p => !p.isBalloon && Math.hypot(p.x - C.x, p.z - C.z) < C.r + 4)) coinAt(p.x, p.y + 1, p.z);
    coinRing(C.x, C.z, 5, 8, y0);
    for (const c of tops) coinRing(c.x, c.z, 1.2, 4, c.top);
    coinLine(-30, 30, -46, 10, 6); coinLine(20, -30, 44, -26, 6);
    [[-2, 30], [14, 30], [-30, 6], [28, -2], [-12, -30], [44, 12], [0, -48]].forEach(([x, z], i) => crateAt('k' + i, x, null, z));
    mushroom(-26, 30); mushroom(24, -14);
    flagAt('koy', 3, 42); flagAt('gol', L.x - L.r - 3, L.z - 6); flagAt('kale', C.x + 6, C.z + 10);
    addFog(-8, 14, 4); addFog(18, 16, 5); addFog(-24, -2, 5); addFog(30, -30, 4); addFog(-36, 24, 4); addFog(4, -20, 5); addFog(40, 6, 4);
    addGate(-14, 54, 'vadi', 0, 'Kayısı Vadisi', 0x9ccc65);
    addGate(0, -60, 'orman', 12, 'Şelale Ormanı', 0x80deea);
    // en yüksek peribacasındaki bayrak (Karabaş'ın görevi)
    const t = tops[3], fg = new THREE.Group();
    fg.add(mesh(new THREE.CylinderGeometry(.05, .05, 2, 6), mat(0xeeeeee), 0, 1, 0));
    fg.add(mesh(new THREE.PlaneGeometry(.9, .6), new THREE.MeshStandardMaterial({ color: 0xe53935, side: THREE.DoubleSide }), .45, 1.65, 0));
    fg.position.set(t.x, t.top, t.z); scene.add(shadowy(fg)); this.flagMesh = fg;
  },
  restore() {
    const g = npcs.find(n => n.id === 'gugu'), p = npcs.find(n => n.id === 'pofuduk'), k = npcs.find(n => n.id === 'karabas');
    if (quest('yumurta') === 2) spawnJar('h_yumurta', g.x + 1.5, g.y + 1.2, g.z + 1.5);
    if (quest('testi') === 2) spawnJar('h_testi', p.x + 1.5, p.y + 1.2, p.z + 1.5);
    if (quest('balon') === 2) spawnJar('h_balon', k.x + 1.5, k.y + 1.2, k.z + 1.5);
    spawnJar('h_kale', this.CASTLE.x - 2, heightAt(this.CASTLE.x, this.CASTLE.z) + 1.2, this.CASTLE.z - 2);
    this.flagMesh.visible = quest('balon') !== 2;
  },
  quests() {
    return [
      ['🥚', "Gugu'nun 3 yumurtasını peribacalarından topla (" + countItems('yumurta') + '/3)', quest('yumurta')],
      ['🏺', "Pofuduk'a 3 testi bul (" + countItems('testi') + '/3)', quest('testi')],
      ['🎈', 'Karabaş için en yüksek peribacasındaki bayrağa uç', quest('balon')],
      ['🤖', "Kafesteki Çıtır'ı kurtar", S.cages.includes('peri:cik') ? 2 : 1],
      ['🐻', "Kafesteki Fıstık'ı kurtar", S.cages.includes('peri:fis') ? 2 : 1],
      ['🍯', 'Kalenin tepesindeki gizli bal kavanozu', S.honey.includes('h_kale') ? 2 : 1],
    ];
  },
  talk(n) {
    const id = n.id, nm = n.name;
    if (id === 'gugu') {
      const got = countItems('yumurta');
      if (quest('yumurta') === 0) { S.quests.yumurta = 1; bubble(nm, 'Gu gu! Rüzgâr yumurtalarımı peribacalarının tepesine uçurdu! Sıcak hava balonlarına binip üç yumurtayı getirir misin?'); }
      else if (quest('yumurta') === 1 && got < 3) bubble(nm, got + ' yumurta buldun. Balona bin, balon yükselince peribacasına atla!');
      else if (quest('yumurta') === 1) spell('yumurta', ['yu', 'mur', 'ta'], '🥚', 'yumurta yaz!', 'Yumurtalarım! Şimdi yumurta kelimesini hecelerle yaz.', ok => {
        if (!ok) return; S.quests.yumurta = 2; bubble(nm, 'Yavrularım birazdan çıkacak! Al, bu bal kavanozu senin.'); rewardHoney('h_yumurta', n.x + 1.5, n.y + 1.2, n.z + 1.5); save();
      });
      else bubble(nm, 'Gu gu! Yavrularım yumurtadan çıktı bile!');
    } else if (id === 'pofuduk') {
      const got = countItems('testi');
      if (quest('testi') === 0) { S.quests.testi = 1; bubble(nm, 'Merhaba! Ben çömlekçiyim. Üç testim kayboldu: biri kalenin tepesinde, biri gölün kıyısında, biri de batıdaki taşların arasında.'); }
      else if (quest('testi') === 1 && got < 3) bubble(nm, got + ' testi buldun, ' + (3 - got) + ' tane kaldı!');
      else if (quest('testi') === 1) spell('testi', ['tes', 'ti'], '🏺', 'testi yaz!', 'Testilerim! Testi kelimesini hecelerle yaz.', ok => {
        if (!ok) return; S.quests.testi = 2; bubble(nm, 'Kapadokya toprağından yapılan testiler suyu serin tutar. Al, bal kavanozu senin!'); rewardHoney('h_testi', n.x + 1.5, n.y + 1.2, n.z + 1.5); save();
      });
      else bubble(nm, 'Testilerime su doldurdum, ister misin?');
    } else if (id === 'karabas') {
      if (quest('balon') === 0) { S.quests.balon = 1; bubble(nm, 'Mee! En yüksek peribacasının tepesinde kırmızı bir bayrak var. Mor balona bin, tepeye atla, bayrağa dokun!'); }
      else if (quest('balon') === 1) bubble(nm, 'Mor balon doğu tarafta. Sepetine zıpla, yükselince atla!');
      else bubble(nm, 'Bayrağı getirdin, şampiyon!');
    } else if (id === 'findik2') { bubble(nm, "Ben Fındık Usta'nın kardeşiyim! Şapkalara bakmak ister misin?"); openShop(); }
  },
  goal() {
    const P = player.pos, t3 = this.tops[3], c = [];
    c.push(...jarGoals({ h_kale: 'kalenin tepesinde', h_yumurta: "Gugu'nun yanında", h_testi: "Pofuduk'un yanında", h_balon: "Karabaş'ın yanında", h_cik: "Çıtır'ın yanında", h_fis: "Fıstık'ın yanında" }));
    const ym = quest('yumurta'), ts = quest('testi'), bl = quest('balon');
    if (ym === 0) c.push(npcGoal('yum0', 'gugu', "Güvercin Gugu'yla konuş"));
    else if (ym === 1 && countItems('yumurta') < 3) {
      const e = nearestOf(pickupGoals('yumurta', 'yum1', '', ''))[0];
      if (e) {
        const i = +e.p.key.split(':').pop(), b = this.balloons[i];
        if (P.y < e.y - 2.5) c.push({ key: 'yum1', x: b.x, y: b.y + 1, z: b.z, text: 'Yumurta peribacasının tepesinde: balona bin (' + countItems('yumurta') + '/3)', say: 'Yumurta peribacasının tepesinde. Sıcak hava balonunun sepetine zıpla, balon yükselince peribacasına atla.' });
        else c.push({ key: 'yum1', x: e.x, y: e.y, z: e.z, text: 'Yumurtayı al (' + countItems('yumurta') + '/3)', say: 'Yumurta peribacasının tepesinde. Atla ve al!' });
      }
    } else if (ym === 1) c.push(npcGoal('yum2', 'gugu', "Yumurtaları Gugu'ya götür"));
    if (ts === 0) c.push(npcGoal('tes0', 'pofuduk', "Pofuduk Tavşan'la konuş"));
    else if (ts === 1 && countItems('testi') < 3) c.push(...nearestOf(pickupGoals('testi', 'tes1', 'Kayıp testileri bul (' + countItems('testi') + '/3)', 'Pofuduk’un testilerini bul: biri kalenin tepesinde, biri gölün kıyısında, biri batıdaki taşların arasında.')));
    else if (ts === 1) c.push(npcGoal('tes2', 'pofuduk', "Testileri Pofuduk'a götür"));
    if (bl === 0) c.push(npcGoal('bal0', 'karabas', "Karabaş Keçi'yle konuş"));
    else if (bl === 1) {
      const b = this.balloons[3];
      if (P.y < t3.top - 2.5) c.push({ key: 'bal1', x: b.x, y: b.y + 1, z: b.z, text: 'Mor balona bin, en yüksek peribacasına atla', say: 'Mor balonun sepetine zıpla. Balon yükselince en yüksek peribacasına atla ve bayrağa dokun.' });
      else c.push({ key: 'bal1', x: t3.x, y: t3.top + 1, z: t3.z, text: 'Bayrağa dokun, B’ye bas', say: "Kırmızı bayrağın yanına git ve B'ye bas." });
    }
    c.push(...cageGoals());
    const g = pickGoal(this, c);
    if (g) return g;
    return { key: 'bitti', text: S.honey.length >= 12 ? 'Maşallah! 12 bal kavanozunun hepsi sende!' : "Peribacaları'nda bal kalmadı! Kayısı Vadisi'ne dön" };
  },
  near(p) {
    const t = this.tops[3];
    if (quest('balon') === 1 && Math.hypot(p.x - t.x, p.z - t.z) < 2.5 && p.y > t.top - .5) return {
      type: 'special', icon: '🚩', run: () => {
        S.quests.balon = 2; sfx('finish'); burst(t.x, t.top + 1.5, t.z, 0xef5350, 24);
        bubble('Karabaş Keçi', "Yaşasın! Bayrak sende! Bal kavanozun Karabaş'ın yanında seni bekliyor.");
        const k = npcs.find(n => n.id === 'karabas'); rewardHoney('h_balon', k.x + 1.5, k.y + 1.2, k.z + 1.5); this.flagMesh.visible = false; save();
      },
    };
    return null;
  },
  tick(dt, t) {
    for (const b of this.skyBalloons) { b.position.x += dt * .6; if (b.position.x > 90) b.position.x = -90; }
    this.flagMesh.rotation.y = Math.sin(t * 2) * .3;
  },
  items: { yumurta: 3, testi: 3 },
};

// ---------- 3) Hava Üssü: SoloTürk'ün parçalarını bul, garajda birleştir, uç ----------
const PARTS = [
  { id: 'kokpit', name: 'Kokpit', word: ['kok', 'pit'], emoji: '🪟', where: 'kontrol kulesinin tepesinde' },
  { id: 'motor', name: 'Motor', word: ['mo', 'tor'], emoji: '⚙️', where: 'depodaki sandıkların arasında' },
  { id: 'kanat', name: 'Kanatlar', word: ['ka', 'nat'], emoji: '🪽', where: 'gölün ortasındaki adada' },
  { id: 'kuyruk', name: 'Kuyruk', word: ['kuy', 'ruk'], emoji: '🔺', where: "Rüzgâr Tepesi'nin üstünde" },
];
const PART_ACC = { kokpit: 'Kokpiti', motor: 'Motoru', kanat: 'Kanatları', kuyruk: 'Kuyruğu' };
function rectDist(x, z, x0, x1, z0, z1) { return Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(z0 - z, 0, z - z1)); }
REGIONS.us = {
  id: 'us', name: 'Hava Üssü', sky: [0x3a8ee8, 0xd8f0ff], hemi: [0xe3f2ff, 0x5b7d3a], start: [0, 47],
  HILL: { x: -38, z: 34, r: 9, h: 11 }, LAKE: { x: -36, z: -32, r: 13 }, TOWER: { x: 38, z: 24 }, HANGAR: { x: -17, z: 2 },
  RUN: { x: 18, z0: -52, z1: 46, w: 10 }, DEPOT: { x: 40, z: -30 }, parkZ: -40,
  boxes: [], cloths: [],
  flatF(x, z) {
    const R = this.RUN, H = this.HANGAR;
    const d = Math.min(rectDist(x, z, R.x - 7, R.x + 7, R.z0 - 2, R.z1 + 2), rectDist(x, z, H.x - 11, R.x, H.z - 12, H.z + 12), rectDist(x, z, -7, 7, 34, 56));
    return 1 - smooth(0, 6, d);
  },
  height(x, z) {
    let h = 1.2 + Math.sin(x * .05) * Math.cos(z * .045) * .7 + Math.sin((x + z) * .11) * .3;
    const f = this.flatF(x, z); h = h * (1 - f) + 1.2 * f;
    const Hl = this.HILL, dh = Math.hypot(x - Hl.x, z - Hl.z); h += Hl.h * (1 - smooth(Hl.r - 2, Hl.r + 3, dh));
    const L = this.LAKE, dl = Math.hypot(x - L.x, (z - L.z) * 1.1); h = h * smooth(L.r - 3, L.r + 3, dl) + (-2) * (1 - smooth(L.r - 3, L.r + 3, dl));
    const di = Math.hypot(x - L.x, z - L.z); h += (1.1 - h) * (1 - smooth(2.8, 4.6, di));
    return h + edgeMountains(x, z) * .9;
  },
  color(x, y, z, ny, k) {
    if (ny < 0.62) return k < .5 ? 0x9b8f84 : 0xa89c90;
    if (y < 0.5) return k < .5 ? 0xe9d79d : 0xf1e2ac;
    const H = this.HANGAR;
    if (rectDist(x, z, H.x - 10, H.x + 13, H.z - 11, H.z + 11) < .4) return k < .5 ? 0xb9bec4 : 0xc2c7cc;
    if (y > 16) return k < .5 ? 0xf4f7fb : 0xe6edf5;
    return [0x74c64c, 0x7fce56, 0x6abd45, 0x88d55e][Math.floor(k * 4)];
  },
  // kilitli parça sandığı: üstünde parçanın simgesi döner
  partBox(p, x, y, z) {
    if (S.solo.got.includes(p.id)) return;
    const g = new THREE.Group();
    g.add(mesh(rbox(1.4, 1.1, 1.4, .12), toy(0x37474f, { metalness: .45, roughness: .4 }, .8), 0, .55, 0));
    const band = toy(0xffc107, { roughness: .4 }, .6);
    for (const sz of [-1, 1]) g.add(mesh(rbox(1.44, .14, .2, .05), band, 0, .55, sz * .5));
    g.add(mesh(rbox(.34, .34, .12, .05), toy(0xd4a83a, { metalness: .85, roughness: .25 }, 1.2), 0, .6, .72));
    const sh = mesh(new THREE.TorusGeometry(.11, .035, 8, 16, Math.PI), soft(0xb0bec5, { metalness: .7 }), 0, .78, .72); g.add(sh);
    const ic = partIcon(p.id); ic.position.y = 2; g.add(ic);
    const halo = mesh(new THREE.TorusGeometry(.75, .05, 6, 28), new THREE.MeshBasicMaterial({ color: 0xfff176, transparent: true, opacity: .7 }), 0, 1.35, 0); halo.rotation.x = Math.PI / 2; g.add(halo);
    g.position.set(x, y, z); scene.add(shadowy(g));
    const pil = { x, z, r: .95, top: y + 1.1 }; pillars.push(pil);
    this.boxes.push({ p, x, y, z, g, ic, pil, open: false });
  },
  build() {
    const Rn = this.RUN, H = this.HANGAR, T = this.TOWER, Hl = this.HILL, L = this.LAKE, D = this.DEPOT;
    this.boxes = []; this.cloths = [];
    // pist: çizgiler ve ışıklar
    addPlatform(Rn.x, 1.32, (Rn.z0 + Rn.z1) / 2, Rn.w, Rn.z1 - Rn.z0, 0x464b53, null, .24);
    const wM = mat(0xf5f5f5), yM = mat(0xffd54f);
    for (let z = Rn.z0 + 7; z < Rn.z1 - 6; z += 6) scene.add(mesh(new THREE.BoxGeometry(.35, .02, 3), wM, Rn.x, 1.33, z));
    for (const sx of [-1, 1]) scene.add(mesh(new THREE.BoxGeometry(.25, .02, Rn.z1 - Rn.z0 - 2), wM, Rn.x + sx * 4.4, 1.33, (Rn.z0 + Rn.z1) / 2));
    for (const zz of [Rn.z0 + 2.5, Rn.z1 - 2.5]) for (let i = -3; i <= 3; i++) if (i) scene.add(mesh(new THREE.BoxGeometry(.5, .02, 3), wM, Rn.x + i * 1.1, 1.33, zz));
    const lampM = new THREE.MeshStandardMaterial({ color: 0xfff3c4, emissive: 0xffd54f, emissiveIntensity: .9 });
    for (let z = Rn.z0 + 1; z <= Rn.z1 - 1; z += 7) for (const sx of [-1, 1]) scene.add(mesh(new THREE.BoxGeometry(.25, .25, .25), lampM, Rn.x + sx * 5.3, 1.45, z));
    // garajdan piste taksi yolu
    const tx0 = H.x + 9, tx1 = Rn.x - 5;
    addPlatform((tx0 + tx1) / 2, 1.31, H.z, tx1 - tx0, 6, 0x8d9299, null, .22);
    scene.add(mesh(new THREE.BoxGeometry(tx1 - tx0, .02, .2), yM, (tx0 + tx1) / 2, 1.32, H.z));
    // garaj (hangar): kemerli çatı, arka duvar, montaj kürsüsü
    addPlatform(H.x, 1.3, H.z, 18, 20, 0xb4b9bf, null, .2);
    const hg = new THREE.Group(); hg.position.set(H.x, 1.3, H.z); scene.add(hg);
    const metal = soft(0xc9ced4, { metalness: .5, roughness: .45, side: THREE.DoubleSide });
    const arch = mesh(new THREE.CylinderGeometry(10, 10, 18, 40, 1, true, 0, Math.PI), metal); arch.rotation.z = Math.PI / 2; arch.scale.x = .78; hg.add(arch);
    const ribM = soft(0x8f969e, { metalness: .5 });
    for (let x = -9; x <= 9; x += 3) { const rib = mesh(new THREE.TorusGeometry(10.05, .14, 6, 40, Math.PI), ribM, x, 0, 0); rib.rotation.y = Math.PI / 2; rib.scale.y = .78; hg.add(rib); }
    const backW = mesh(new THREE.CircleGeometry(10, 40, 0, Math.PI), soft(0xa9b0b8, { side: THREE.DoubleSide }), -9, 0, 0); backW.rotation.y = Math.PI / 2; backW.scale.y = .78; hg.add(backW);
    for (let i = 0; i < 4; i++) hg.add(mesh(new THREE.BoxGeometry(14, .12, .5), new THREE.MeshBasicMaterial({ color: 0xfffde7 }), -1, 7.1 - Math.abs(i - 1.5) * .45, (i - 1.5) * 2.6));
    const sign = signMesh('GARAJ', 6, 1.4); sign.position.set(9.08, 6.2, 0); sign.rotation.y = Math.PI / 2; hg.add(sign);
    shadowy(hg);
    for (let x = H.x - 9; x <= H.x + 9; x += 1.5) for (const sz of [-1, 1]) pillars.push({ x, z: H.z + sz * 9.7, r: .7, top: 4.5 });
    for (let z = H.z - 9; z <= H.z + 9; z += 1.5) pillars.push({ x: H.x - 9.4, z, r: .7, top: 6 });
    addPlatform(H.x - 1, 1.55, H.z, 7, 9, 0xffb300, null, .25);
    for (let i = 0; i < 8; i++) for (const sx of [-1, 1]) scene.add(mesh(new THREE.BoxGeometry(.5, .03, .9), mat(0x212121), H.x - 4.2 + i * .9, 1.56, H.z + sx * 4.3));
    // vinç köprüsü
    const ylw = soft(0xffc107, { roughness: .5 });
    for (const sz of [-1, 1]) scene.add(shadowy(mesh(new THREE.BoxGeometry(.4, 5.8, .4), ylw, H.x - 1, 1.3 + 2.9, H.z + sz * 5.6)));
    scene.add(shadowy(mesh(new THREE.BoxGeometry(.5, .5, 11.6), ylw, H.x - 1, 7.1, H.z)));
    scene.add(mesh(new THREE.CylinderGeometry(.03, .03, 1.6, 6), mat(0x424242), H.x - 1, 6.1, H.z));
    // alet dolapları, lastikler
    for (let i = 0; i < 3; i++) scene.add(shadowy(mesh(rbox(1.6, 2, .8, .08), soft(0xd32f2f, { roughness: .5 }), H.x - 8.2, 2.3, H.z - 5 + i * 1.8)));
    for (let i = 0; i < 3; i++) { const t = mesh(new THREE.TorusGeometry(.45, .2, 8, 18), mat(0x212121), H.x - 7.5, 1.55 + i * .4, H.z + 6.5); t.rotation.x = Math.PI / 2; scene.add(t); }
    // montaj kürsüsündeki uçak (takılan parçalar görünür)
    this.standPlane = soloTurkModel(S.solo.ins); this.standPlane.position.set(H.x - 1, 1.55 + 1.3, H.z); this.standPlane.rotation.y = Math.PI / 2; scene.add(this.standPlane);
    this.standPlane.visible = !S.solo.done;
    // pistte bekleyen uçak
    this.parked = soloTurkModel(); this.parked.position.set(Rn.x, 1.32 + 1.3, this.parkZ); scene.add(this.parked); this.parked.visible = !!S.solo.done;
    // kontrol kulesi
    const ty = heightAt(T.x, T.z), tg = new THREE.Group(); tg.position.set(T.x, ty, T.z); scene.add(tg);
    tg.add(mesh(new THREE.CylinderGeometry(2.2, 2.6, 12, 18), mat(0xf4f4f4), 0, 6, 0));
    for (const y of [3, 7.5]) tg.add(mesh(new THREE.CylinderGeometry(2.3, 2.4, .7, 18), mat(0xe53935), 0, y, 0));
    tg.add(mesh(new THREE.CylinderGeometry(3.2, 2.6, 2.4, 18), new THREE.MeshStandardMaterial({ color: 0x7cc8f2, roughness: .08, metalness: .4, transparent: true, opacity: .75 }), 0, 13.2, 0));
    tg.add(mesh(new THREE.CylinderGeometry(3.5, 3.5, .35, 18), mat(0x37474f), 0, 14.55, 0));
    tg.add(mesh(new THREE.CylinderGeometry(.06, .06, 2.4, 6), mat(0x9e9e9e), 1.8, 15.9, 1.2));
    this.beacon = mesh(new THREE.SphereGeometry(.2, 10, 8), new THREE.MeshBasicMaterial({ color: 0xff1744 }), 1.8, 17.2, 1.2); tg.add(this.beacon);
    const ks = signMesh('KULE', 3, .8); ks.position.set(-2.32, 9.6, 0); ks.rotation.y = -Math.PI / 2; tg.add(ks);
    shadowy(tg);
    pillars.push({ x: T.x, z: T.z, r: 3.3, top: ty + 14.4 });
    this.towerTop = ty + 14.72; addPlatform(T.x, this.towerTop, T.z, 4.6, 4.6, 0x546e7a, null, .3);
    const tsteps = [];
    for (let i = 0; i < 14; i++) { const a = 3.3 + i * .5, r = 4.6; tsteps.push(addPlatform(T.x + Math.cos(a) * r, ty + 1.1 + i * .98, T.z + Math.sin(a) * r, 1.9, 1.9, 0x90a4ae, null, .35)); }
    // Rüzgâr Tepesi ve basamakları
    const hsteps = [];
    for (let i = 0; i < 9; i++) {
      const a = -.7 + i * .34, r = Hl.r + 2.6, x = Hl.x + Math.cos(a) * r, z = Hl.z + Math.sin(a) * r;
      hsteps.push(addPlatform(x, Math.min(heightAt(x, z) + 1.2 + i * 1.3, Hl.h + 3.5), z, 2.2, 2.2, 0x9e8e7e, i === 4 ? { ax: 'y', amp: .8, sp: 1.2 } : null, .9));
    }
    const hy = heightAt(Hl.x, Hl.z);
    { const sock = new THREE.Group(); sock.position.set(Hl.x + 3, hy, Hl.z - 3); sock.add(mesh(new THREE.CylinderGeometry(.06, .06, 3, 6), mat(0xeeeeee), 0, 1.5, 0));
      for (let i = 0; i < 4; i++) { const c = mesh(new THREE.CylinderGeometry(.3 - i * .05, .25 - i * .05, .4, 10, 1, true), soft(i % 2 ? 0xffffff : 0xff6d00, { side: THREE.DoubleSide }), .25 + i * .4, 2.9, 0); c.rotation.z = Math.PI / 2; sock.add(c); }
      scene.add(sock); this.sock = sock; }
    // göl: nilüfer basamakları, ortada ada
    const dir = new THREE.Vector2(H.x - L.x, H.z - L.z).normalize();
    for (let i = 0; i < 5; i++) { const d = 5.6 + i * 1.7; addPlatform(L.x + dir.x * d, .45, L.z + dir.y * d, 1.6, 1.6, 0x7cb342, i === 2 ? { ax: 'y', amp: .3, sp: 1.5 } : null, .4); coinAt(L.x + dir.x * d, 1.5, L.z + dir.y * d); }
    // depo: sandıklar ve variller
    for (let i = 0; i < 10; i++) {
      const a = i / 10 * Math.PI * 2, x = D.x + Math.cos(a) * 5, z = D.z + Math.sin(a) * 5, y = heightAt(x, z), s = 1.1 + (i % 3) * .3;
      if (i % 4 === 3) { scene.add(shadowy(mesh(new THREE.CylinderGeometry(.5, .5, 1.3, 14), soft(i % 2 ? 0x1e88e5 : 0xe53935, { roughness: .4, metalness: .3 }), x, y + .65, z))); pillars.push({ x, z, r: .6, top: y + 1.3 }); continue; }
      scene.add(shadowy(mesh(new THREE.BoxGeometry(s, s, s), mat(0xb5793f), x, y + s / 2, z)));
      pillars.push({ x, z, r: s * .6, top: y + s });
      if (i % 3 === 0) { scene.add(shadowy(mesh(new THREE.BoxGeometry(.9, .9, .9), mat(0xc58a4a), x, y + s + .45, z))); }
    }
    // parça sandıkları
    const P = id => PARTS.find(p => p.id === id);
    this.partBox(P('kokpit'), T.x, this.towerTop, T.z);
    this.partBox(P('motor'), D.x, heightAt(D.x, D.z), D.z);
    this.partBox(P('kanat'), L.x, heightAt(L.x, L.z), L.z);
    this.partBox(P('kuyruk'), Hl.x, hy, Hl.z);
    // dostlar
    addNpc('sahin', 'Şahin Komutan', 'sahin', 5, 40, -.7);
    addNpc('tikir', 'Tamirci Tıkır', 'tavsan', H.x + 6, H.z + 6.5, -2.2);
    // giriş tabelası, bayraklar, rüzgâr gülü
    { const y = heightAt(0, 41), sg = signMesh('HAVA ÜSSÜ', 6, 1.4); sg.position.set(0, y + 4.2, 41); scene.add(sg);
      for (const sx of [-1, 1]) { scene.add(shadowy(mesh(new THREE.BoxGeometry(.3, 4.9, .3), mat(0x37474f), sx * 3.2, y + 2.45, 41))); pillars.push({ x: sx * 3.2, z: 41, r: .3, top: y + 4.9 }); } }
    for (const [x, z] of [[-6.5, 38], [6.5, 38], [H.x + 11, H.z - 10], [H.x + 11, H.z + 11], [T.x - 5, T.z - 4]]) { this.cloths.push(flagPole(x, z)); pillars.push({ x, z, r: .2, top: heightAt(x, z) + 6 }); }
    { const ws = new THREE.Group(); ws.position.set(Rn.x + 9, 1.2, -10); ws.add(mesh(new THREE.CylinderGeometry(.07, .07, 4, 6), mat(0xeeeeee), 0, 2, 0));
      const sk = new THREE.Group(); sk.position.y = 3.8; ws.add(sk);
      for (let i = 0; i < 4; i++) { const c = mesh(new THREE.CylinderGeometry(.38 - i * .06, .32 - i * .06, .5, 10, 1, true), soft(i % 2 ? 0xffffff : 0xff6d00, { side: THREE.DoubleSide }), 0, 0, .3 + i * .5); c.rotation.x = Math.PI / 2; sk.add(c); }
      scene.add(ws); this.windsock = sk; }
    // gökyüzündeki altın halkalar
    this.rings = [];
    const ringM = new THREE.MeshStandardMaterial({ color: 0xffd54f, emissive: 0xffa000, emissiveIntensity: .7, metalness: .5, roughness: .3 });
    for (let i = 0; i < 8; i++) {
      const a = i / 8 * Math.PI * 2, x = Math.cos(a) * 36 + 2, z = Math.sin(a) * 36 - 2, y = 17 + Math.sin(i * 1.3) * 5 + i;
      const m = mesh(new THREE.TorusGeometry(3.4, .3, 10, 40), ringM, x, y, z); m.lookAt(x - Math.sin(a), y, z + Math.cos(a));
      m.visible = !S.solo.rings.includes(i); scene.add(m); this.rings.push({ i, x, y, z, m });
      const b = (i + .5) / 8 * Math.PI * 2; for (let k = -1; k <= 1; k++) coinAt(Math.cos(b + k * .06) * 36 + 2, y + 2, Math.sin(b + k * .06) * 36 - 2);
    }
    // ağaçlar, kayalar, çimen
    for (let i = 0; i < 110; i++) {
      const a = rnd(i + 300) * Math.PI * 2, r = 18 + rnd(i + 301) * 40, x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (this.flatF(x, z) > .05 || Math.hypot(x - L.x, z - L.z) < L.r + 3 || Math.hypot(x - Hl.x, z - Hl.z) < Hl.r + 5 || Math.hypot(x - T.x, z - T.z) < 8 || Math.hypot(x - D.x, z - D.z) < 9 || Math.hypot(x + 12, z - 56) < 6) continue;
      tree(x, z, .8 + rnd(i + 3) * .6);
    }
    for (let i = 0; i < 18; i++) { const x = (rnd(i + 500) - .5) * 110, z = (rnd(i + 520) - .5) * 110; if (this.flatF(x, z) < .05 && Math.hypot(x - L.x, z - L.z) > L.r + 2) rock(x, z, .5 + rnd(i) * .8); }
    grass(0x5fae3a, [0xffffff, 0xffeb3b, 0xf06292, 0xff7043], 600, (x, z) => this.flatF(x, z) < .3);
    // paralar, kasalar, bayraklar
    coinLine(tx0 + 2, H.z + 2, tx1 - 2, H.z + 2, 8); coinLine(2, 34, 2, 14, 6); coinLine(Rn.x - 3, -30, Rn.x - 3, 30, 10);
    for (const p of tsteps) coinAt(p.x, p.y + 1, p.z);
    for (const p of hsteps) coinAt(p.x, p.y + 1, p.z);
    coinRing(D.x, D.z, 2.6, 6);
    [[8, 26], [-4, 18], [30, -8], [-28, 16], [46, 8], [26, -40]].forEach(([x, z], i) => crateAt('k' + i, x, null, z));
    flagAt('giris', 3, 36); flagAt('garaj', H.x + 13, H.z + 8); flagAt('kule', T.x - 7, T.z - 6); flagAt('gol', L.x + dir.x * 15, L.z + dir.y * 15 + 2);
    mushroom(-8, 30); mushroom(30, 4);
    addFog(-20, 30, 4); addFog(30, -18, 4); addFog(-30, -6, 4);
    addGate(-12, 56, 'vadi', 0, 'Kayısı Vadisi', 0x9ccc65);
  },
  restore() {},
  openBox(b) {
    spell('part_' + b.p.id, b.p.word, b.p.emoji, b.p.word.join('') + ' yaz, sandık açılsın!',
      b.p.name + ' bu sandıkta! ' + b.p.word.join('') + ' kelimesini hecelerle yaz, sandık açılsın.', ok => { if (ok) this.takePart(b); });
  },
  takePart(b) {
    if (b.open) return;
    b.open = true; scene.remove(b.g); const pi = pillars.indexOf(b.pil); if (pi >= 0) pillars.splice(pi, 1);
    burst(b.x, b.y + 1.5, b.z, 0xffd54f, 26, 5); sfx('unlock');
    if (!S.solo.got.includes(b.p.id)) S.solo.got.push(b.p.id);
    const left = PARTS.filter(p => !S.solo.got.includes(p.id));
    const head = ['Aferin!', 'Maşallah!', 'Harikasın!', 'Bravo!'][S.solo.got.length - 1] || 'Aferin!';
    bubble('Şahin Komutan', head + ' ' + PART_ACC[b.p.id] + ' buldun (' + S.solo.got.length + '/4). ' + (left.length
      ? 'Sıradaki parça: ' + left[0].name + ', ' + left[0].where + '. Sarı oku takip et!'
      : "Bütün parçalar sende! Garaja dön, uçağın yanında B'ye bas, parçaları takalım."));
    toast(b.p.emoji + ' ' + b.p.name + ' sende! (' + S.solo.got.length + '/4)'); hud(); save();
  },
  installParts() {
    const carry = S.solo.got.filter(id => !S.solo.ins.includes(id));
    if (!carry.length || this.installing) return;
    this.installing = true;
    const sp = this.standPlane;
    carry.forEach((id, k) => setTimeout(() => {
      if (!S.solo.ins.includes(id)) S.solo.ins.push(id);
      const P = sp.userData.parts; P[id].visible = true; if (id === 'kokpit') P.kokpit.userData.hole.visible = false;
      burst(sp.position.x, sp.position.y + 1, sp.position.z, 0xffd54f, 20, 4); sfx('wrench');
      const nm = PARTS.find(p => p.id === id).name;
      toast('🔧 ' + nm + ' takıldı! (' + S.solo.ins.length + '/4)');
      if (k === carry.length - 1) {
        this.installing = false; save();
        if (S.solo.ins.length === 4) setTimeout(() => this.finishPlane(), 700);
        else bubble('Tamirci Tıkır', 'Tıkır tıkır taktık! ' + (4 - S.solo.ins.length) + ' parça daha lazım. Sarı ok yolu gösteriyor.');
      }
    }, 700 * (k + 1)));
    say('Parçaları takıyoruz!');
  },
  finishPlane() {
    S.solo.done = 1; save(true);
    const sp = this.standPlane; sfx('finish');
    for (let i = 0; i < 3; i++) setTimeout(() => burst(sp.position.x + (Math.random() - .5) * 4, sp.position.y + 1.5, sp.position.z + (Math.random() - .5) * 4, [0xffd54f, 0xe53935, 0xffffff][i], 24, 6), i * 250);
    bubble('Şahin Komutan', "Maşallah! SoloTürk tamamlandı! Uçak piste çıkıyor. Yıldırım robotu da açıldı: menüden seçersen onunla her yerde uçabilirsin. Şimdi piste git, uçağın yanında B'ye bas ve Bismillah de!", true, 12);
    post('reward:10');
    setTimeout(() => { sp.visible = false; this.parked.visible = true; const q = this.parked.position; burst(q.x, q.y + 1, q.z, 0xffd54f, 30, 6); sfx('horn2'); hud(); }, 2200);
  },
  goal() {
    const s = S.solo;
    if (!s.met) { const n = npcs.find(n => n.id === 'sahin'); return { x: n.x, y: n.y + 2, z: n.z, text: "Şahin Komutan'la konuş" }; }
    if (!s.done) {
      const left = this.boxes.filter(b => !b.open);
      if (left.length) {
        const d = b => Math.hypot(player.pos.x - b.x, player.pos.z - b.z), b = left.reduce((a, c) => d(c) < d(a) ? c : a);
        return { x: b.x, y: b.y + 1.5, z: b.z, text: b.p.name + ': ' + b.p.where + ' (' + s.got.length + '/4)' };
      }
      const q = this.standPlane.position; return { x: q.x, y: q.y, z: q.z, text: "Parçaları garaja götür, uçağın yanında B'ye bas" };
    }
    if (!player.fly) {
      if (s.rings.length >= 8 && s.kills >= 12) return { text: 'Tüm görevler tamam! Gökler senin, istediğin zaman uç.' };
      const q = this.parked.position;
      return { x: q.x, y: q.y, z: q.z, text: S.char === 'yildirim' ? "SoloTürk'e bin ya da B'ye bas: araba ya da uçak ol" : "SoloTürk pistte! Yanına git, B'ye basıp bin" };
    }
    if (s.rings.length < 8) {
      const left = this.rings.filter(r => !s.rings.includes(r.i)), d = r => player.pos.distanceTo(new THREE.Vector3(r.x, r.y, r.z)), r = left.reduce((a, c) => d(c) < d(a) ? c : a);
      return { x: r.x, y: r.y, z: r.z, text: 'Altın halkalardan geç (' + s.rings.length + '/8)' };
    }
    if (s.kills < 12) {
      const live = enemies.filter(e => !e.dead);
      const e = live.length ? live.reduce((a, c) => player.pos.distanceTo(c.pos) < player.pos.distanceTo(a.pos) ? c : a) : null;
      return e ? { x: e.pos.x, y: e.pos.y, z: e.pos.z, text: 'Düşman uçaklarını vur (' + s.kills + '/12) · B: füze' } : { text: 'Düşman uçakları geliyor! (' + s.kills + '/12)' };
    }
    return { text: 'Gökler güvende! Serbest uçuş · 🛬 ile in' };
  },
  quests() {
    const s = S.solo, st = id => s.got.includes(id) ? 2 : (s.met ? 1 : 0);
    return [
      ['🫡', "Şahin Komutan'la konuş", s.met ? 2 : 1],
      ...PARTS.map(p => [p.emoji, p.name + ' sandığını aç (' + p.where + ')', st(p.id)]),
      ['🔧', 'Parçaları garajda uçağa tak (' + s.ins.length + '/4)', s.done ? 2 : s.ins.length ? 1 : 0],
      ['✈️', "SoloTürk'e bin ve uç", s.flown ? 2 : s.done ? 1 : 0],
      ['⭕', 'Altın halkalardan geç (' + s.rings.length + '/8)', s.rings.length >= 8 ? 2 : s.flown ? 1 : 0],
      ['🎯', 'Düşman uçaklarını vur (' + Math.min(12, s.kills) + '/12)', s.kills >= 12 ? 2 : s.flown ? 1 : 0],
      ['🏅', 'Unvanın: ' + rankTitle(), s.kills >= 3 ? 2 : 0],
    ];
  },
  talk(n) {
    const s = S.solo, nm = n.name;
    if (n.id === 'sahin') {
      if (!s.met) {
        s.met = 1;
        bubble(nm, "Hoş geldin pilot! Ben Şahin Komutan. SoloTürk uçağımızın dört parçası üssün dört bir yanına dağıldı: kokpit, motor, kanatlar ve kuyruk. Hepsini bul, garajda uçağa tak. Sonra Bismillah deyip göklere çıkacağız! Sarı ok sana yolu gösterecek.", true, 14);
      } else if (!s.done) {
        const left = PARTS.filter(p => !s.got.includes(p.id));
        bubble(nm, left.length ? s.got.length + ' parça buldun. Sıradaki: ' + left[0].name + ', ' + left[0].where + '.' : "Bütün parçalar sende! Garaja git, uçağın yanında B'ye bas.");
      } else if (!s.flown) bubble(nm, "SoloTürk pistte seni bekliyor! Yanına git, B'ye basıp bin.");
      else if (s.rings.length < 8) bubble(nm, 'Gökyüzündeki altın halkalardan geç! ' + s.rings.length + ' tanesini geçtin.');
      else if (s.kills < 12) bubble(nm, 'Düşman uçakları göklerimize girdi! Uçağa bin, B ile füze at. Pilotları paraşütle iner, kimse incinmez.');
      else bubble(nm, 'Gökler güvende! Sen gerçek bir kahramansın. Unvanın: ' + rankTitle() + '.');
    } else if (n.id === 'tikir') {
      if (!s.done) bubble(nm, s.got.length > s.ins.length ? "Parçaları getirmişsin! Uçağın yanına gel, B'ye bas, hemen takalım." : 'Parçaları bulup bana getir, uçağı birlikte toplayalım!');
      else bubble(nm, 'Uçak tıkır tıkır çalışıyor! Motoru yağladım, kanatları parlattım.');
    }
  },
  near(p) {
    if (player.fly) return null;
    for (const b of this.boxes) if (!b.open && Math.hypot(p.x - b.x, p.z - b.z) < 2.6 && Math.abs(p.y - b.y) < 2.2) return { type: 'special', icon: '🔓', run: () => this.openBox(b) };
    const carry = S.solo.got.filter(id => !S.solo.ins.includes(id)), sp = this.standPlane;
    if (!S.solo.done && carry.length && !this.installing && Math.hypot(p.x - sp.position.x, p.z - sp.position.z) < 6.5) return { type: 'special', icon: '🔧', run: () => this.installParts() };
    if (S.solo.done && this.parked.visible && Math.hypot(p.x - this.parked.position.x, p.z - this.parked.position.z) < 5.5) return { type: 'special', icon: '🛫', run: () => startFlight('board') };
    return null;
  },
  tick(dt, t) {
    for (const c of this.cloths) c.rotation.y = Math.sin(t * 2.2 + c.position.x) * .25;
    this.windsock.rotation.y = Math.sin(t * .6) * .5; this.sock.rotation.y = Math.sin(t * .5 + 1) * .6;
    this.beacon.visible = Math.floor(t * 1.5) % 2 === 0;
    for (const b of this.boxes) if (!b.open) { b.ic.rotation.y = t * 1.2; b.ic.position.y = 2 + Math.sin(t * 2 + b.x) * .15; }
    for (const r of this.rings) if (r.m.visible) r.m.rotation.z = t * .8;
  },
  items: {},
};

// ================= oyuncu =================
const player = {
  pos: new THREE.Vector3(), vel: new THREE.Vector3(), yaw: 0, onGround: false, jumps: 0, hearts: 3, hurtT: 0,
  model: null, hat: null, walkT: 0, lastSafe: new THREE.Vector3(), squash: 0, dashT: 0, swim: false, veh: false, vehModel: null, fly: false,
};
function setChar(id, keepMusic = false) {
  if (player.model) scene.remove(player.model);
  if (player.vehModel) { scene.remove(player.vehModel); player.vehModel = null; if (!keepMusic) post('music:stop'); }
  player.veh = false; closeTrans();
  player.model = CHARS[id].make(); scene.add(player.model); S.char = id;
  if (!S.hatOf) S.hatOf = {};
  player.hat = null; setHat(S.hatOf[id] ?? (id === 'bozi' ? (S.hat || 'fes') : 'yok'));
  player.model.position.copy(player.pos);
}
function setHat(id) {
  const U = player.model.userData;
  if (player.hat) U.head.remove(player.hat);
  player.hat = hatModel(id); player.hat.position.y = U.hatY; U.head.add(player.hat); S.hat = id;
  if (!S.hatOf) S.hatOf = {};
  S.hatOf[S.char] = id;
  if (U.topper) U.topper.visible = id === 'yok';   // şapka takılınca anten/ikaz lambası gizlenir
}
const blob = new THREE.Mesh(new THREE.CircleGeometry(0.5, 16), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.25, depthWrite: false }));
blob.rotation.x = -Math.PI / 2; scene.add(blob);

// ================= parçacıklar =================
const parts = [], butterflies = [], ripples = [];
const partGeo = new THREE.TetrahedronGeometry(.12), puffGeo = new THREE.IcosahedronGeometry(.18, 0);
function burst(x, y, z, color, n = 14, up = 4) {
  for (let i = 0; i < n; i++) {
    const m = mesh(partGeo, new THREE.MeshBasicMaterial({ color, transparent: true }), x, y, z); scene.add(m);
    parts.push({ m, v: new THREE.Vector3((Math.random() - .5) * 5, Math.random() * up + 2, (Math.random() - .5) * 5), t: 0, life: .9 });
  }
}
function puff(p, color = 0xdddddd) {
  const m = mesh(puffGeo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: .7 }), p.x, p.y, p.z); scene.add(m);
  parts.push({ m, v: new THREE.Vector3((Math.random() - .5) * .6, 1.5, (Math.random() - .5) * .6), t: 0, life: 1.1, grow: true });
}
function ripple(x, z) {
  const m = mesh(new THREE.RingGeometry(.3, .45, 20), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .6, side: THREE.DoubleSide }), x, WATER + .06, z);
  m.rotation.x = -Math.PI / 2; scene.add(m); ripples.push({ m, t: 0 });
}
function butterfly(x, y, z) {
  const g = new THREE.Group(); const c = [0xf06292, 0x64b5f6, 0xffd54f][Math.floor(Math.random() * 3)];
  for (const sx of [-1, 1]) { const w = mesh(new THREE.CircleGeometry(.25, 6), new THREE.MeshBasicMaterial({ color: c, side: THREE.DoubleSide }), sx * .22, 0, 0); g.add(w); g.userData[sx] = w; }
  g.position.set(x, y, z); scene.add(g); butterflies.push({ g, t: 0, vx: Math.random() - .5, vz: Math.random() - .5 });
}

// ================= arayüz =================
const $ = id => document.getElementById(id);
const HONEY_TOTAL = 12;
function hud() {
  $('coins').textContent = S.coins; $('honey').textContent = S.honey.length + '/' + HONEY_TOTAL;
  $('hearts').textContent = '❤️'.repeat(player.hearts) + '🤍'.repeat(3 - player.hearts);
  $('region').textContent = R ? R.name : '';
  const k = R && R.id === 'us' && S.solo && S.solo.done;
  $('killsPill').style.display = k ? 'flex' : 'none'; if (k) $('kills').textContent = Math.min(12, S.solo.kills) + '/12';
}
let toastT = 0;
function toast(t) { $('toast').textContent = t; $('toast').style.display = 'block'; toastT = 2.4; }
let bubbleT = 0;
function bubble(name, text, speak = true, hold = 7) {
  $('bubble').innerHTML = '<b>' + name + '</b>' + text + '<small>Dokun: kapat</small>'; $('bubble').style.display = 'block'; bubbleT = hold;
  if (speak) say(text.replace(/<[^>]+>/g, ''));
}
$('bubble').addEventListener('pointerdown', e => { e.stopPropagation(); $('bubble').style.display = 'none'; bubbleT = 0; });
function openShop() {
  const box = $('hats'); box.innerHTML = '';
  for (const h of HATS) {
    const own = S.hats.includes(h.id) || !h.price;
    const d = document.createElement('div'); d.className = 'hat' + (S.hat === h.id ? ' on' : '');
    d.innerHTML = '<div class="e">' + h.e + '</div>' + h.name + '<br>' + (own ? (S.hat === h.id ? 'Takılı' : 'Tak') : '🪙 ' + h.price);
    d.addEventListener('pointerdown', ev => {
      ev.stopPropagation();
      if (own) { setHat(h.id); sfx('pop'); save(); openShop(); return; }
      if (S.coins < h.price) { sfx('wrong'); say(h.name + ' için ' + h.price + ' altın lazım. Biraz daha topla!'); return; }
      S.coins -= h.price; S.hats.push(h.id); setHat(h.id); sfx('unlock'); say(h.name + ' çok yakıştı!'); hud(); save(); openShop();
    });
    box.appendChild(d);
  }
  $('shop').style.display = 'flex';
}
$('shopClose').addEventListener('pointerdown', e => { e.stopPropagation(); $('shop').style.display = 'none'; });
// menü: karakter seç ve görev listesi
function openMenu() {
  sfx('click');
  const cb = $('chars'); cb.innerHTML = '';
  for (const [id, c] of Object.entries(CHARS)) {
    const open = S.honey.length >= c.need && (!c.cond || c.cond());
    const d = document.createElement('div'); d.className = 'hat' + (S.char === id ? ' on' : '') + (open ? '' : ' locked');
    d.innerHTML = '<div class="e">' + (open ? c.emoji : '🔒') + '</div>' + c.name + '<br>' + (open ? (S.char === id ? 'Seçili' : 'Seç') : c.cond ? c.lockText : '🍯 ' + c.need);
    d.addEventListener('pointerdown', ev => {
      ev.stopPropagation();
      if (!open) { sfx('wrong'); say(c.lockSay || c.name + ' için ' + c.need + ' bal kavanozu topla!'); return; }
      if (player.fly) { sfx('wrong'); say('Önce iniş yap!'); return; }
      setChar(id); sfx('unlock');
      say(c.name + ' ile oynuyorsun!' + (c.tip || ''));
      save(); openMenu();
    });
    cb.appendChild(d);
  }
  const ql = $('quests'); ql.innerHTML = '';
  for (const [e, text, st] of R.quests()) {
    const d = document.createElement('div'); d.className = 'q' + (st === 2 ? ' done' : '');
    d.textContent = (st === 2 ? '✅ ' : st === 1 ? '⏳ ' : '❔ ') + e + ' ' + text; ql.appendChild(d);
  }
  $('menu').style.display = 'flex';
}
$('menuBtn').addEventListener('pointerdown', e => { e.stopPropagation(); openMenu(); });
$('menuClose').addEventListener('pointerdown', e => { e.stopPropagation(); $('menu').style.display = 'none'; });

// ================= dokunma: konsol gibi sanal kol + A/B =================
const input = { mx: 0, mz: 0, jump: false, b: false };
let stickId = null, stickO = null, camId = null, camLast = null;
let camYaw = Math.PI, camPitch = 0.38, camDist = 8.5;
function onDown(e) {
  if (e.target.closest && e.target.closest('#btnA,#btnB,#btnT,#trans,#bubble,#shop,#menu,#menuBtn,#landBtn,#goal')) return;
  if (e.clientX < window.innerWidth * 0.5 && stickId === null) {
    stickId = e.pointerId; stickO = { x: e.clientX, y: e.clientY };
    const s = $('stick'); s.style.left = e.clientX + 'px'; s.style.top = e.clientY + 'px'; s.style.display = 'block';
    $('knob').style.transform = 'translate(0px,0px)'; $('hint').style.display = 'none';
  } else if (camId === null && !player.fly) { camId = e.pointerId; camLast = { x: e.clientX, y: e.clientY }; }
}
function onMove(e) {
  if (e.pointerId === stickId) {
    let dx = e.clientX - stickO.x, dy = e.clientY - stickO.y; const d = Math.hypot(dx, dy), Rr = 55;
    if (d > Rr) { dx *= Rr / d; dy *= Rr / d; }
    $('knob').style.transform = 'translate(' + dx + 'px,' + dy + 'px)'; input.mx = dx / Rr; input.mz = dy / Rr;
  } else if (e.pointerId === camId) {
    camYaw -= (e.clientX - camLast.x) * 0.008; camPitch = Math.min(1.1, Math.max(0.08, camPitch + (e.clientY - camLast.y) * 0.005));
    camLast = { x: e.clientX, y: e.clientY };
  }
}
function onUp(e) {
  if (e.pointerId === stickId) { stickId = null; input.mx = input.mz = 0; $('stick').style.display = 'none'; }
  if (e.pointerId === camId) camId = null;
}
window.addEventListener('pointerdown', onDown); window.addEventListener('pointermove', onMove);
window.addEventListener('pointerup', onUp); window.addEventListener('pointercancel', onUp);
function press(el) { el.classList.add('down'); setTimeout(() => el.classList.remove('down'), 120); }
$('btnA').addEventListener('pointerdown', e => { e.stopPropagation(); input.jump = true; press($('btnA')); });
$('btnB').addEventListener('pointerdown', e => { e.stopPropagation(); input.b = true; press($('btnB')); });
window.addEventListener('resize', () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); });

// ================= görev yardımcıları =================
function quest(id) { return S.quests[id] || 0; }
function countItems(q) { return S.items.filter(k => k.startsWith(R.id + ':' + q + ':')).length; }
function rewardHoney(id, x, y, z) { spawnJar(id, x, y, z); burst(x, y, z, 0xffd54f, 20); sfx('finish'); post('reward:5'); }
function openCage(c, fresh) {
  c.open = true; c.cage.visible = false;
  if (!S.cages.includes(c.id)) S.cages.push(c.id);
  if (fresh) {
    burst(c.x, c.y + 1.5, c.z, 0x8d6e63, 20); sfx('unlock');
    bubble(c.friend, 'Yaşasın, kurtuldum! Teşekkürler! Al, bu bal kavanozu senin.');
    rewardHoney('h_' + c.id.split(':')[1], c.x + 1.6, c.y + 1.2, c.z + 1.6); save();
  }
}
let near = null;
function nearest() {
  near = null; if (player.fly) return; let nd = 3.2;
  for (const n of npcs) { const d = Math.hypot(player.pos.x - n.x, player.pos.z - n.z); if (d < nd && Math.abs(player.pos.y - n.y) < 3) { nd = d; near = { type: 'npc', o: n, icon: '💬' }; } }
  for (const c of cages) { if (c.open) continue; const d = Math.hypot(player.pos.x - c.x, player.pos.z - c.z); if (d < nd) { nd = d; near = { type: 'cage', o: c, icon: '🔓' }; } }
  for (const g of gates) if (Math.hypot(player.pos.x - g.x, player.pos.z - g.z) < 4) near = { type: 'gate', o: g, icon: '🚪' };
  const sp = R.near(player.pos); if (sp) near = sp;
}
function act() {
  const n = near; if (!n) return false;
  sfx('click');
  if (n.type === 'npc') {
    if (n.o.id === 'findik') { bubble(n.o.name, 'Hoş geldin! Topladığın altınlarla şapka alabilirsin. Hangisini istersin?'); openShop(); }
    else R.talk(n.o);
    save();
  } else if (n.type === 'cage') {
    const c = n.o;
    spell('cage_' + c.id, c.word, c.emoji, c.word.join('') + ' yaz, kafes açılsın!', c.friend + ' kafeste kalmış! ' + c.word.join('') + ' kelimesini hecelerle yaz, kafes açılsın.', ok => { if (ok) openCage(c, true); });
  } else if (n.type === 'gate') {
    const g = n.o;
    if (g.to === 'orman') { bubble('Şelale Ormanı Kapısı', 'Şelale Ormanı çok yakında açılacak! Şimdilik ' + S.honey.length + ' bal kavanozun var.'); return true; }
    if (S.honey.length < g.need) { bubble(g.label + ' Kapısı', 'Bu kapıyı açmak için ' + g.need + ' bal kavanozu gerekli. Sende ' + S.honey.length + ' tane var.'); return true; }
    travel(g.to);
  } else if (n.type === 'special') n.run();
  return true;
}
function travel(to) {
  sfx('uc'); say(REGIONS[to].name + ' yoluna çıkıyoruz!');
  $('fade').style.opacity = 1;
  S.pos[S.region] = null;
  S.region = to; post('save:' + JSON.stringify(S));
  setTimeout(() => location.reload(), 700);
}

// ================= SoloTürk uçuşu =================
// Sol: yön ver (yukarı itince yükselir), A: turbo, B: füze, 🛬: in. Yere ve dağlara çarpmaz, kendiliğinden kalkar.
const F = { on: false, mode: '', speed: 0, pitch: 0, roll: 0, take: 0, boost: 0, fireT: 0, smokeT: 0, side: 1, edgeT: 0, spawnT: 0, model: null, landing: false, lock: null, warned: false };
const missiles = [], enemies = [], chutes = [];
const PRAISE = ['Tam isabet!', 'Maşallah!', 'Aferin yiğidim!', 'Harika atış!', 'Bravo pilot!'];
const RANKS = [
  [3, 'Battal Gazi gibi cesur', 'Malatya Serdarı Battal Gazi gibi cesursun!'],
  [6, 'Hz. Hamza gibi yiğit', "Allah'ın Aslanı Hz. Hamza gibi yiğitsin!"],
  [9, 'Hz. Ali gibi kahraman', "Zülfikar'ın sahibi Hz. Ali gibi kahramansın!"],
  [12, 'İstanbul Fatihi gibi muzaffer', "İstanbul'un Fatihi Fatih Sultan Mehmet gibi zafer kazandın! Gökler güvende!"],
];
function rankTitle() { let r = 'Acemi pilot'; for (const [n, t] of RANKS) if ((S.solo ? S.solo.kills : 0) >= n) r = t; return r; }
function canFly() { return !!(S.solo && S.solo.done); }
function fwVec() { return new THREE.Vector3(Math.sin(player.yaw) * Math.cos(F.pitch), Math.sin(F.pitch), Math.cos(player.yaw) * Math.cos(F.pitch)); }
const HINT_WALK = $('hint').textContent, HINT_FLY = '👈 Sola basılı tut ve kaydır: yön ver (yukarı: yüksel) · A: turbo · B: füze · 🛬: in';
const lockMark = new THREE.Mesh(new THREE.RingGeometry(2.3, 2.75, 36), new THREE.MeshBasicMaterial({ color: 0xff5252, transparent: true, opacity: .9, depthTest: false, side: THREE.DoubleSide }));
lockMark.renderOrder = 10; lockMark.visible = false; scene.add(lockMark);

// ================= Dönüş tuşu: istediğin zaman robota, araca ya da uçağa dönüş =================
const FORMS = [
  { col: 'bozi', id: 'bozi', e: '🐻', name: 'Bozi', char: 'bozi', kind: 'walk', say: 'Bozi oldun!' },
  { col: 'zipzip', id: 'zipzip', e: '🤖', name: 'Zıpzıp', char: 'zipzip', kind: 'walk', say: 'Zıpzıp robot oldun!' },
  { col: 'zipzip', id: 'scooter', e: '🛵', name: 'Scooter', char: 'zipzip', kind: 'veh', say: 'Zıpzıp scooter oldu!' },
  { col: 'kartal', id: 'kartal', e: '🦅', name: 'Kartal', char: 'kartal', kind: 'walk', say: 'Kartal robot oldun!' },
  { col: 'kartal', id: 'itfaiye', e: '🚒', name: 'İtfaiye', char: 'kartal', kind: 'veh', say: 'Kartal itfaiye aracı oldu!' },
  { col: 'yildirim', id: 'yildirim', e: '🧑‍✈️', name: 'Yıldırım', char: 'yildirim', kind: 'walk', say: 'SoloTürk robotu Yıldırım oldun!' },
  { col: 'yildirim', id: 'araba', e: '🏎️', name: 'Araba', char: 'yildirim', kind: 'veh', say: 'Yıldırım araba oldu!' },
  { col: 'yildirim', id: 'ucak', e: '✈️', name: 'SoloTürk', char: 'yildirim', kind: 'fly', say: '' },
];
function formNow() { return player.fly ? 'ucak' : player.veh ? (FORMS.find(f => f.char === S.char && f.kind === 'veh') || {}).id : S.char; }
function charOpen(id) { const c = CHARS[id]; return S.honey.length >= c.need && (!c.cond || c.cond()); }
function openTrans() {
  if ($('trans').style.display === 'flex') { closeTrans(); return; }
  sfx('click');
  const grid = $('transGrid'), now = formNow(); grid.innerHTML = '';
  for (const col of ['bozi', 'zipzip', 'kartal', 'yildirim']) {
    const cd = document.createElement('div'); cd.className = 'tcol';
    for (const f of FORMS.filter(f => f.col === col)) {
      const open = charOpen(f.char), c = CHARS[f.char];
      const d = document.createElement('div'); d.className = 'tt' + (now === f.id ? ' on' : '') + (open ? '' : ' locked');
      d.innerHTML = '<div class="e">' + (open ? f.e : '🔒') + '</div><b>' + f.name + '</b>' + (open ? '' : '<small>' + (c.cond ? c.lockText : '🍯 ' + c.need) + '</small>');
      d.addEventListener('pointerdown', ev => { ev.stopPropagation(); chooseForm(f, open); });
      cd.appendChild(d);
    }
    grid.appendChild(cd);
  }
  $('trans').style.display = 'flex'; say('Neye dönüşelim?');
}
function closeTrans() { $('trans').style.display = 'none'; }
function chooseForm(f, open) {
  const c = CHARS[f.char];
  if (!open) { sfx('wrong'); say(c.lockSay || c.name + ' için ' + c.need + ' bal kavanozu topla!'); return; }
  closeTrans();
  if (f.id === formNow()) return;
  if (f.kind === 'veh' && player.swim) { sfx('wrong'); say('Önce sudan çık!'); return; }
  if (player.fly) { land(() => applyForm(f)); return; }
  applyForm(f);
}
function applyForm(f) {
  const wasVeh = player.veh;
  if (S.char !== f.char) { setChar(f.char, wasVeh && f.kind !== 'walk'); save(); }
  else if (player.veh && f.kind === 'walk') toggleVehicle();
  if (f.kind === 'veh') { if (!player.veh) toggleVehicle(); }
  else if (f.kind === 'fly') { startFlight('transform'); return; }
  else { burst(player.pos.x, player.pos.y + 1.2, player.pos.z, 0xb388ff, 18, 3); sfx('unlock'); }
  say(f.say);
}
$('btnT').addEventListener('pointerdown', e => { e.stopPropagation(); press($('btnT')); openTrans(); });
$('transClose').addEventListener('pointerdown', e => { e.stopPropagation(); closeTrans(); });
$('trans').addEventListener('pointerdown', e => { e.stopPropagation(); if (e.target === $('trans')) closeTrans(); });
function startFlight(mode) {
  if (F.on || !canFly()) return;
  F.on = true; F.mode = mode; player.fly = true; F.landing = false; F.warned = false;
  if (player.vehModel) { scene.remove(player.vehModel); player.vehModel = null; player.veh = false; }
  const m = soloTurkModel(); scene.add(m); F.model = m;
  player.model.visible = false;
  if (mode === 'board' && R.parked) {
    R.parked.visible = false; player.pos.copy(R.parked.position); player.yaw = 0;
    F.speed = 0; F.pitch = 0; F.take = 2.8;
  } else {
    player.pos.y = Math.max(player.pos.y + 3, Math.max(heightAt(player.pos.x, player.pos.z), WATER) + 5);
    F.speed = 20; F.pitch = .4; F.take = 0; m.userData.gear.visible = false;
    burst(player.pos.x, player.pos.y, player.pos.z, 0xd4a83a, 26, 5);
  }
  F.roll = 0; F.boost = 0; F.spawnT = 3; F.lock = null; F.smokeT = 0;
  m.userData.flame.visible = true;
  $('landBtn').style.display = 'flex'; $('aIcon').textContent = '⚡'; $('hint').textContent = HINT_FLY; $('hint').style.display = 'block';
  scene.fog.near = 90; scene.fog.far = 300;
  closeTrans(); post('music:on'); sfx('turbo');
  say(mode === 'board' ? 'Bismillah! SoloTürk göklere yükseliyor!' : 'Bismillah! Yıldırım, SoloTürk oldu!');
  if (!S.solo.flown) { S.solo.flown = 1; save(); }
  updateCamera(0, true);
}
function land(after) {
  if (!F.on || F.landing) return;
  F.landing = true; sfx('click'); $('fade').style.opacity = 1;
  setTimeout(() => {
    let x = player.pos.x, z = player.pos.z;
    if (F.mode === 'board' && R.parked) { R.parked.visible = true; x = R.parked.position.x - 7; z = R.parked.position.z + 4; }
    else if (heightAt(x, z) < WATER + .3) { x = player.lastSafe.x; z = player.lastSafe.z; }
    scene.remove(F.model); F.model = null; F.on = false; player.fly = false; F.landing = false;
    for (const M of missiles) scene.remove(M.g); missiles.length = 0;
    for (const e of enemies) scene.remove(e.m); enemies.length = 0;
    for (const c of chutes) scene.remove(c.g); chutes.length = 0;
    lockMark.visible = false;
    const g = groundUnder(x, z, 999).g;
    player.pos.set(x, g + .05, z); player.vel.set(0, 0, 0); player.pitch = 0; player.model.visible = true; player.lastSafe.copy(player.pos);
    $('landBtn').style.display = 'none'; $('aIcon').textContent = '⬆'; $('hint').textContent = HINT_WALK;
    scene.fog.near = 45; scene.fog.far = 150;
    post('music:stop'); camPitch = .38; camDist = 8.5; camYaw = player.yaw + Math.PI; updateCamera(0, true);
    $('fade').style.opacity = 0; hud(); save();
    if (after) after(); else say('İniş tamam! Aferin pilot.');
  }, 450);
}
$('landBtn').addEventListener('pointerdown', e => { e.stopPropagation(); press($('landBtn')); land(); });

function flyStep(dt, t) {
  const m = F.model; if (!m) return;
  if (input.b) { input.b = false; if (F.take <= 0) fireMissile(); }
  if (input.jump) { input.jump = false; if (F.take <= 0) { F.boost = 1.6; sfx('turbo'); } }
  let turn = 0;
  if (F.take > 0) {
    F.take -= dt; F.speed = Math.min(26, F.speed + dt * 12);
    if (F.take < 1.2) F.pitch += (.32 - F.pitch) * Math.min(1, dt * 2.5);
    if (F.take <= 0) { m.userData.gear.visible = false; toast('🛫 Havalandık! Sola basılı tutup yön ver'); }
  } else {
    turn = -input.mx;
    const tgt = F.boost > 0 ? 36 : 22; if (F.boost > 0) F.boost -= dt;
    F.speed += (tgt - F.speed) * Math.min(1, dt * 1.5);
    F.pitch += (-input.mz * .55 - F.pitch) * Math.min(1, dt * 2.2);
  }
  // üssün sınırına gelince kendiliğinden geri döner
  const lim = HALF - 14;
  if (Math.max(Math.abs(player.pos.x), Math.abs(player.pos.z)) > lim) {
    let d = Math.atan2(-player.pos.x, -player.pos.z) - player.yaw; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2;
    turn = Math.sign(d);
    if (F.edgeT <= 0) { toast('Sınıra geldik, geri dönüyoruz'); F.edgeT = 5; }
  }
  F.edgeT -= dt;
  player.yaw += turn * 1.35 * dt;
  F.roll += (-turn * .8 - F.roll) * Math.min(1, dt * 3);
  const fw = fwVec();
  player.pos.addScaledVector(fw, F.speed * dt);
  // yere, kuleye, dağa çarpmaz: hep biraz yukarıda kalır
  let floor = Math.max(heightAt(player.pos.x, player.pos.z), WATER) + (F.take > 0 ? 1.3 : 2.8);
  if (F.take > 0) floor = Math.max(floor, groundUnder(player.pos.x, player.pos.z, 999).g + 1.3);
  else for (const c of pillars) if (Math.hypot(player.pos.x - c.x, player.pos.z - c.z) < c.r + 2.5) floor = Math.max(floor, c.top + 2.5);
  if (player.pos.y < floor) { player.pos.y += (floor - player.pos.y) * Math.min(1, dt * 8); if (F.take <= 0 && F.pitch < .15) F.pitch = .15; }
  if (player.pos.y > 85) { player.pos.y = 85; F.pitch = Math.min(F.pitch, 0); }
  player.vel.copy(fw).multiplyScalar(F.speed);
  m.position.copy(player.pos); m.rotation.set(-F.pitch, player.yaw, F.roll, 'YXZ');
  const fl = m.userData.flame; fl.scale.setScalar((F.boost > 0 ? 1.7 : 1) * (.85 + Math.random() * .3));
  // SoloTürk dumanı
  F.smokeT -= dt;
  if (F.take <= 0 && F.smokeT <= 0) { F.smokeT = .06; puff(m.localToWorld(new THREE.Vector3(0, .1, -4.2)), 0xffffff); }
  // hedef kilidi
  F.lock = null; let best = 1e9;
  for (const e of enemies) {
    if (e.dead) continue;
    const v = e.pos.clone().sub(player.pos), d = v.length(), a = v.normalize().angleTo(fw);
    if (d < 140 && a < .6 && a * 40 + d < best) { best = a * 40 + d; F.lock = e; }
  }
  lockMark.visible = !!F.lock;
  if (F.lock) { lockMark.position.copy(F.lock.pos); lockMark.quaternion.copy(camera.quaternion); lockMark.scale.setScalar(1 + Math.sin(t * 10) * .08); }
  // altın halkalar
  if (R.rings) for (const r of R.rings) {
    if (!r.m.visible || Math.hypot(player.pos.x - r.x, player.pos.y - r.y, player.pos.z - r.z) > 4.4) continue;
    r.m.visible = false; S.solo.rings.push(r.i); sfx('coin'); burst(r.x, r.y, r.z, 0xffd54f, 30, 5);
    const n = S.solo.rings.length;
    if (n === 8) { bubble('Şahin Komutan', "Bütün halkalardan geçtin! SoloTürk pilotları gibi uçuyorsun. Maşallah!", true, 7); sfx('finish'); post('reward:10'); }
    else { toast('⭕ Halka ' + n + '/8'); say(['Süper!', 'Aferin!', 'Harika!', 'Devam!'][n % 4]); }
    save();
  }
  // gölge uçağın altında
  const gy = Math.max(heightAt(player.pos.x, player.pos.z), WATER); blob.visible = true;
  blob.position.set(player.pos.x, gy + .05, player.pos.z); blob.scale.setScalar(Math.max(1.5, 5 - (player.pos.y - gy) * .1)); blob.material.opacity = Math.max(.06, .28 - (player.pos.y - gy) * .006);
}

function fireMissile() {
  if (F.fireT > 0) return; F.fireT = .35;
  F.side = -F.side;
  const p = F.model.localToWorld(new THREE.Vector3(F.side * 1.9, -.3, .4));
  const g = new THREE.Group();
  const b = mesh(new THREE.CylinderGeometry(.09, .09, 1, 10), soft(0xf5f5f5, { metalness: .3, roughness: .4 })); b.rotation.x = Math.PI / 2; g.add(b);
  const tip = mesh(new THREE.ConeGeometry(.09, .28, 10), soft(0xd4a83a, { metalness: .7, roughness: .3 }), 0, 0, .64); tip.rotation.x = Math.PI / 2; g.add(tip);
  g.add(mesh(new THREE.SphereGeometry(.16, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffb74d }), 0, 0, -.6));
  g.position.copy(p); scene.add(g);
  missiles.push({ g, v: fwVec().multiplyScalar(F.speed + 42), target: F.lock, life: 3, trail: 0 });
  sfx('pop');
}
function spawnEnemy(ahead) {
  const m = enemyModel(); scene.add(m);
  const e = { m, cx: (Math.random() - .5) * 46, cz: (Math.random() - .5) * 46, r: 20 + Math.random() * 14, a: Math.random() * 6.28, dir: Math.random() < .5 ? 1 : -1,
    alt: 18 + Math.random() * 14, sp: 12 + Math.random() * 3, k: Math.random() * 6, pos: new THREE.Vector3(), dead: false, fall: 0, vy: 0 };
  if (ahead) { const fw = fwVec(); e.cx = player.pos.x + fw.x * 45; e.cz = player.pos.z + fw.z * 45; e.alt = player.pos.y + 3; e.r = 10; }
  enemies.push(e); return e;
}
function hitEnemy(e) {
  e.dead = true; e.fall = 2.2; e.vy = 2; e.fwd = new THREE.Vector3(-Math.sin(e.a) * e.dir, 0, Math.cos(e.a) * e.dir);
  burst(e.pos.x, e.pos.y, e.pos.z, 0xffb74d, 24, 6); burst(e.pos.x, e.pos.y, e.pos.z, 0x555555, 12, 3); sfx('kir');
  const c = chuteModel(); c.position.copy(e.pos); c.position.y += 1.5; scene.add(c); chutes.push({ g: c, t: 0 });
  S.solo.kills++;
  const k = S.solo.kills, rk = RANKS.find(r => r[0] === k);
  if (rk) { bubble('Şahin Komutan', rk[2], true, 6); sfx('finish'); post('reward:' + (k === 12 ? 20 : 5)); }
  else { const p = PRAISE[Math.floor(Math.random() * PRAISE.length)]; toast('🎯 ' + p + ' (' + Math.min(k, 12) + '/12)'); say(p); }
  hud(); save();
}
// her karede: füzeler, düşmanlar, paraşütler
function flightTick(dt, t) {
  F.fireT -= dt;
  for (let i = missiles.length - 1; i >= 0; i--) {
    const M = missiles[i]; M.life -= dt;
    if (M.target && !M.target.dead) { const sp = M.v.length(), want = M.target.pos.clone().sub(M.g.position).normalize().multiplyScalar(sp); M.v.lerp(want, Math.min(1, dt * 5)).setLength(sp); }
    M.g.position.addScaledVector(M.v, dt); M.g.lookAt(M.g.position.clone().add(M.v));
    M.trail -= dt; if (M.trail <= 0) { M.trail = .07; puff(M.g.position, 0xeeeeee); }
    let hit = false;
    for (const e of enemies) if (!e.dead && e.pos.distanceTo(M.g.position) < 3.4) { hitEnemy(e); hit = true; break; }
    if (hit || M.life <= 0 || M.g.position.y < heightAt(M.g.position.x, M.g.position.z)) {
      if (!hit) burst(M.g.position.x, M.g.position.y, M.g.position.z, 0xffffff, 6, 2);
      scene.remove(M.g); missiles.splice(i, 1);
    }
  }
  if (R.id === 'us' && canFly() && F.on && F.take <= 0) {
    F.spawnT -= dt;
    if (enemies.filter(e => !e.dead).length < 3 && F.spawnT <= 0) {
      spawnEnemy(false); F.spawnT = 2.5;
      if (!F.warned && S.solo.rings.length >= 8 && S.solo.kills < 12) { F.warned = true; bubble('Şahin Komutan', 'Dikkat! Düşman uçakları göklerimize girdi! Kırmızı halka hedefi gösterir, B ile füze at!', true, 6); }
    }
  }
  for (let i = enemies.length - 1; i >= 0; i--) {
    const e = enemies[i];
    if (!e.dead) {
      e.a += e.dir * e.sp / e.r * dt;
      e.pos.set(e.cx + Math.cos(e.a) * e.r, e.alt + Math.sin(t * .7 + e.k) * 3, e.cz + Math.sin(e.a) * e.r);
      e.m.position.copy(e.pos); e.m.rotation.set(0, Math.atan2(-Math.sin(e.a) * e.dir, Math.cos(e.a) * e.dir), e.dir * .45, 'YXZ');
    } else {
      e.fall -= dt; e.vy -= 16 * dt; e.pos.y += e.vy * dt; e.pos.addScaledVector(e.fwd, 9 * dt);
      e.m.position.copy(e.pos); e.m.rotation.z += dt * 6;
      if (Math.random() < .4) puff(e.pos, 0x555555);
      if (e.fall <= 0 || e.pos.y < heightAt(e.pos.x, e.pos.z) + 1) { burst(e.pos.x, e.pos.y, e.pos.z, 0xff7043, 14, 4); scene.remove(e.m); enemies.splice(i, 1); }
    }
  }
  for (let i = chutes.length - 1; i >= 0; i--) {
    const c = chutes[i]; c.t += dt; c.g.position.y -= 2.6 * dt; c.g.rotation.y += dt * .5; c.g.position.x += Math.sin(c.t * 1.3) * dt * .6;
    if (c.g.position.y < Math.max(heightAt(c.g.position.x, c.g.position.z), WATER) + .1 || c.t > 20) { scene.remove(c.g); chutes.splice(i, 1); }
  }
}

// ================= yol gösterici: sarı ok ve ışık sütunu =================
const guideArrow = new THREE.Group();
{
  const gm = new THREE.MeshBasicMaterial({ color: 0xffd54f, depthTest: false, transparent: true, opacity: .95 });
  const sh = mesh(new THREE.CylinderGeometry(.09, .09, .8, 8), gm, 0, 0, -.1); sh.rotation.x = Math.PI / 2; guideArrow.add(sh);
  const hd = mesh(new THREE.ConeGeometry(.27, .55, 14), gm, 0, 0, .55); hd.rotation.x = Math.PI / 2; guideArrow.add(hd);
  guideArrow.traverse(o => { o.renderOrder = 9; }); guideArrow.visible = false; scene.add(guideArrow);
}
$('goal').addEventListener('pointerdown', e => { e.stopPropagation(); if (goalSayNow) { say(goalSayNow); sfx('click'); } });
const goalBeam = mesh(new THREE.CylinderGeometry(.55, .55, 60, 14, 1, true), new THREE.MeshBasicMaterial({ color: 0xffe082, transparent: true, opacity: .3, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
goalBeam.visible = false; scene.add(goalBeam);
let goalText = '', goalKey = '', goalSay = '', goalSayNow = '', sayAt = 0;
function updateGuide(t) {
  const G = R && R.goal ? R.goal() : null, txt = G ? '🎯 ' + G.text : '';
  if (txt !== goalText) { goalText = txt; $('goal').textContent = txt; $('goal').style.display = txt ? 'block' : 'none'; }
  // hedef değişince sesli de söyle (konuşma balonu kapanınca)
  const key = G ? (G.key || G.text) : '';
  if (G) goalSayNow = G.say || G.text;
  if (key !== goalKey) { goalKey = key; if (G) { goalSay = goalSayNow; sayAt = t + 1.2; } }
  if (goalSay && t >= sayAt && bubbleT <= 0 && !PREVIEW) { say(goalSay); goalSay = ''; }
  const ok = !!(G && G.x !== undefined);
  goalBeam.visible = ok && !player.fly;
  if (!ok) { guideArrow.visible = false; return; }
  goalBeam.position.set(G.x, (G.y ?? heightAt(G.x, G.z)) + 30, G.z);
  const base = player.pos.clone();
  if (player.fly) base.add(fwVec().multiplyScalar(8)).add(new THREE.Vector3(0, 2.4, 0));
  else base.y += (CHARS[S.char].camY ? 3.4 : 2.9) + Math.sin(t * 4) * .1;
  const d = new THREE.Vector3(G.x - base.x, player.fly ? G.y - base.y : 0, G.z - base.z);
  guideArrow.visible = Math.hypot(d.x, d.z) > (player.fly ? 6 : 3.5);
  guideArrow.position.copy(base); guideArrow.lookAt(base.clone().add(d));
}

// ================= fizik =================
const GRAV = 30;
function groundUnder(x, z, prevY) {
  let g = heightAt(x, z), plat = null;
  for (const p of platforms) if (Math.abs(x - p.x) < p.w / 2 + .25 && Math.abs(z - p.z) < p.d / 2 + .25 && prevY >= p.y - 0.3 && p.y > g) { g = p.y; plat = p; }
  return { g, plat };
}
function respawnPoint() { const c = S.cp[R.id]; return c ? new THREE.Vector3(c[0], c[1] + .5, c[2]) : new THREE.Vector3(R.start[0], heightAt(R.start[0], R.start[1]) + .5, R.start[1]); }
function hurt(from) {
  if (player.hurtT > 0 || player.dashT > 0) return;
  player.hearts--; player.hurtT = 1.4; sfx('wrong');
  const d = new THREE.Vector3(player.pos.x - from.x, 0, player.pos.z - from.z).normalize().multiplyScalar(9);
  player.vel.set(d.x, 8, d.z);
  if (player.hearts <= 0) {
    player.hearts = 3; S.coins = Math.max(0, S.coins - 3); toast('Ah! Son bayrağa döndün (3 altın düştü)');
    player.pos.copy(respawnPoint()); player.vel.set(0, 0, 0);
  }
  hud();
}
// robotlar B ile araca dönüşür (Zıpzıp: scooter, Kartal: itfaiye aracı)
function toggleVehicle() {
  const V = CHARS[S.char].vehicle; if (!V) return;
  player.veh = !player.veh;
  if (player.veh) {
    player.vehModel = V.make(); player.vehModel.position.copy(player.pos); player.vehModel.rotation.y = player.yaw;
    scene.add(player.vehModel); player.model.visible = false; sfx(V.on); post('music:on');
  } else { scene.remove(player.vehModel); player.vehModel = null; player.model.visible = true; sfx('wrench'); post('music:stop'); }
  burst(player.pos.x, player.pos.y + 1, player.pos.z, V.color, 16, 3); player.squash = .3;
}
// yürüyüş, zıplama, yüzme (uçmuyorken)
function groundStep(dt, t, C) {
  // B: yakında biri varsa konuş/aç; yoksa yuvarlan (robotlar: araca dönüş)
  if (input.b) {
    input.b = false;
    if (!act()) {
      if (C.fly && !player.swim && !player.veh) { if (!canFly()) bubble('Yıldırım', "Önce Hava Üssü'nde SoloTürk'ü tamamla!"); else openTrans(); }
      else if (C.vehicle && !player.swim) toggleVehicle();
      else if (player.dashT <= 0) {
        player.dashT = 0.45; sfx('turbo');
        player.vel.x = Math.sin(player.yaw) * 15; player.vel.z = Math.cos(player.yaw) * 15;
        if (!player.onGround && !player.swim) player.vel.y = Math.max(player.vel.y, 3);
      }
    }
  }
  const fx = -Math.sin(camYaw), fz = -Math.cos(camYaw), rx = Math.cos(camYaw), rz = -Math.sin(camYaw);
  const mx = rx * input.mx - fx * input.mz, mz = rz * input.mx - fz * input.mz;
  const mag = Math.min(1, Math.hypot(input.mx, input.mz));
  if (mag > 0.08) {
    let d = Math.atan2(mx, mz) - player.yaw; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2;
    player.yaw += d * Math.min(1, dt * (player.veh ? 5 : 12));
  }
  const V = player.veh ? C.vehicle : null;
  let speed = V ? V.speed : C.speed;
  if (player.swim) speed = 4.4;
  if (player.dashT > 0) player.dashT -= dt;
  else {
    const accel = player.onGround || player.swim ? 14 : 6;
    let tx = mx * speed, tz = mz * speed;
    if (V) { const f = mag > .08 ? speed * mag : 0; tx = Math.sin(player.yaw) * f; tz = Math.cos(player.yaw) * f; }
    player.vel.x += (tx - player.vel.x) * Math.min(1, accel * dt);
    player.vel.z += (tz - player.vel.z) * Math.min(1, accel * dt);
  }
  if (input.jump) {
    input.jump = false;
    if (player.swim) { player.vel.y = 9.5; player.pos.y = WATER - .4; player.swim = false; player.swimLock = .35; sfx('su'); burst(player.pos.x, WATER + .2, player.pos.z, 0x81d4fa, 10, 2); }
    else if (player.onGround) { player.vel.y = V ? V.jump : C.jump; player.jumps = 1; player.onGround = false; sfx('tok'); player.squash = -0.25; }
    else if (player.jumps < 2 && (!V || V.double)) { player.vel.y = (V ? V.jump : C.jump) - 1.5; player.jumps = 2; sfx('pop'); burst(player.pos.x, player.pos.y + .3, player.pos.z, 0xffffff, 8, 1); }
  }
  const prevY = player.pos.y;
  if (!player.swim) player.vel.y -= GRAV * dt;
  if (player.swimLock > 0) player.swimLock -= dt;
  let nx = player.pos.x + player.vel.x * dt, nz = player.pos.z + player.vel.z * dt;
  const hNow = heightAt(player.pos.x, player.pos.z), hNext = heightAt(nx, nz);
  if (hNext - Math.max(hNow, player.pos.y) > 0.55 && hNext > player.pos.y + 0.3) { nx = player.pos.x; nz = player.pos.z; player.vel.x *= -0.1; player.vel.z *= -0.1; }
  for (const c of pillars) {
    if (player.pos.y > c.top) continue;
    const dx = nx - c.x, dz = nz - c.z, d = Math.hypot(dx, dz), min = c.r + (V ? V.r : .38);
    if (d < min && d > 1e-4) { nx = c.x + dx / d * min; nz = c.z + dz / d * min; }
  }
  const lim = HALF - 8; nx = Math.max(-lim, Math.min(lim, nx)); nz = Math.max(-lim, Math.min(lim, nz));
  player.pos.x = nx; player.pos.z = nz; player.pos.y += player.vel.y * dt;
  // yüzme: derin suda batmaz, can gitmez
  const floor = heightAt(nx, nz);
  if (floor < WATER - .7 && player.pos.y < WATER - .55 && !(player.swimLock > 0)) {
    if (!player.swim) {
      burst(nx, WATER + .2, nz, 0x81d4fa, 14, 3); sfx('su');
      if (!S.swam) { S.swam = 1; toast('🏊 Yüzüyorsun! A ile sudan zıpla.'); }
      if (player.veh) toggleVehicle();
    }
    player.swim = true; player.pos.y = WATER - .6; player.vel.y = 0; player.onGround = false; player.jumps = 0;
    if (Math.random() < dt * 4 && Math.hypot(player.vel.x, player.vel.z) > 1) ripple(nx, nz);
  } else player.swim = false;
  if (!player.swim) {
    const { g, plat } = groundUnder(nx, nz, prevY);
    if (player.pos.y <= g) {
      if (!player.onGround && player.vel.y < -12) player.squash = 0.3;
      player.pos.y = g; player.vel.y = 0; player.onGround = true; player.jumps = 0;
      if (plat && plat.dy) player.pos.y += plat.dy;
      if (g > WATER + .3) player.lastSafe.copy(player.pos);
    } else if (player.pos.y > g + 0.05) player.onGround = false;
  }
  for (const b of bouncers) {
    if (Math.hypot(player.pos.x - b.x, player.pos.z - b.z) < 1.3 && player.pos.y <= b.top + .1 && prevY >= b.top - .3 && player.vel.y <= 0) {
      player.pos.y = b.top; player.vel.y = 19; player.jumps = 1; player.onGround = false; b.t = 0.4; sfx('kopuk');
    }
  }
  if (player.pos.y < -8) { player.pos.copy(player.lastSafe); player.vel.set(0, 0, 0); }
  if (player.hurtT > 0) player.hurtT -= dt;
  animatePlayer(dt, t);
}
function update(dt) {
  const t = performance.now() / 1000, C = CHARS[S.char];
  for (const p of platforms) if (p.move) {
    const ny = p.base.y + Math.sin(t * p.move.sp + (p.move.ph || 0)) * p.move.amp;
    p.dy = ny - p.y; p.y = ny; p.mesh.position.y = p.y - p.off;
  }
  if (player.fly) flyStep(dt, t); else groundStep(dt, t, C);

  // ---- toplananlar ----
  const pc = new THREE.Vector3(player.pos.x, player.pos.y + .8, player.pos.z);
  for (const c of coins) {
    if (c.taken) continue;
    c.mesh.rotation.y = t * 3 + c.k;
    if (c.mesh.position.distanceTo(pc) < (player.fly ? 3 : 1.1)) {
      c.taken = true; c.mesh.visible = false; S.coins++; if (c.id) S.got.push(c.id); sfx('coin'); burst(c.mesh.position.x, c.mesh.position.y, c.mesh.position.z, 0xffd54f, 6, 1); hud(); save();
    }
  }
  for (let i = honeyJars.length - 1; i >= 0; i--) {
    const h = honeyJars[i]; h.mesh.rotation.y = t * 1.5; h.mesh.position.y += Math.sin(t * 3) * .004;
    if (h.mesh.position.distanceTo(pc) < 1.4) {
      scene.remove(h.mesh); honeyJars.splice(i, 1); S.honey.push(h.id); sfx('finish'); burst(h.mesh.position.x, h.mesh.position.y, h.mesh.position.z, 0xffb300, 26, 5);
      toast('🍯 Bal kavanozu! (' + S.honey.length + '/' + HONEY_TOTAL + ')'); say('Bal kavanozu! ' + S.honey.length + ' oldu.');
      for (const c of Object.values(CHARS)) if (c.need && S.honey.length === c.need) setTimeout(() => bubble('Yeni karakter!', c.name + " açıldı! Sol üstteki menüden " + c.acc + " seçebilirsin."), 1800);
      post('honey:' + S.honey.length); hud(); save();
    }
  }
  for (const p of pickups) {
    if (p.taken) continue;
    p.mesh.rotation.y = t * 1.5; p.mesh.position.y = p.y + Math.sin(t * 2 + p.x) * .1;
    if (Math.hypot(player.pos.x - p.x, player.pos.z - p.z) < 1.3 && Math.abs(player.pos.y + .6 - p.y) < 1.6) {
      p.taken = true; p.mesh.visible = false; S.items.push(p.key); sfx('pop'); burst(p.x, p.y, p.z, 0xffffff, 10, 2);
      const n = countItems(p.quest), need = R.items[p.quest];
      toast(({ kayisi: '🍑 Kayısı ', yumurta: '🥚 Yumurta ', testi: '🏺 Testi ' })[p.quest] + n + '/' + need);
      if (n === need) say('Hepsini buldun! Görevi verene götür.'); save();
    }
  }
  for (const c of crates) {
    if (c.broken) continue;
    c.q.rotation.y = t * 2; c.q.position.y = 1.4 + Math.sin(t * 3) * .08;
    const dx = player.pos.x - c.x, dz = player.pos.z - c.z, d = Math.hypot(dx, dz);
    const stomp = d < 1 && player.vel.y < -2 && player.pos.y > c.y + .7 && player.pos.y < c.y + 1.5;
    const bash = (player.dashT > 0 || (player.veh && Math.hypot(player.vel.x, player.vel.z) > 6)) && d < 1.4 && Math.abs(player.pos.y - c.y) < 1.2;
    if (bash || stomp) {
      c.broken = true; scene.remove(c.mesh); S.crates.push(c.key); sfx('kir'); burst(c.x, c.y + .6, c.z, 0xc58a4a, 16, 4);
      for (let k = 0; k < 5; k++) { const a = k / 5 * Math.PI * 2; coinAt(c.x + Math.cos(a) * .9, c.y + 1, c.z + Math.sin(a) * .9, true); }
      if (stomp) { player.vel.y = 9; player.jumps = 1; }
      save();
    } else if (d < .95 && player.pos.y < c.y + 1.05 && player.pos.y > c.y - 1) {
      player.pos.x = c.x + dx / Math.max(d, 1e-3) * .95; player.pos.z = c.z + dz / Math.max(d, 1e-3) * .95;
    } else if (d < .9 && player.pos.y >= c.y + 1.05 && player.pos.y < c.y + 1.2 && player.vel.y <= 0) { player.pos.y = c.y + 1.1; player.vel.y = 0; player.onGround = true; player.jumps = 0; }
  }
  for (const f of flags) {
    if (Math.hypot(player.pos.x - f.x, player.pos.z - f.z) < 1.8 && !f.on) {
      for (const o of flags) { o.on = false; o.cloth.material.color.setHex(0x9e9e9e); }
      f.on = true; f.cloth.material.color.setHex(0x43a047); S.cp[R.id] = [f.x + 1, f.y, f.z]; sfx('correct'); toast('🚩 Kontrol noktası!'); burst(f.x, f.y + 2, f.z, 0x66bb6a, 12); save();
    }
    f.cloth.rotation.y = Math.sin(t * 3 + f.x) * .25;
  }
  for (const f of fogs) {
    if (!f.alive) { f.t -= dt; if (f.t <= 0) { f.alive = true; f.mesh.visible = true; } continue; }
    f.a += dt * 0.5; const x = f.cx + Math.cos(f.a) * f.r, z = f.cz + Math.sin(f.a) * f.r, y = heightAt(x, z) + .7 + Math.sin(t * 2 + f.r) * .2;
    f.mesh.position.set(x, y, z); f.mesh.rotation.y = f.a + Math.PI;
    const dx = player.pos.x - x, dz = player.pos.z - z, dy = player.pos.y - y, d = Math.hypot(dx, dz);
    const bash = (player.dashT > 0 || (player.veh && Math.hypot(player.vel.x, player.vel.z) > 6)) && d < 1.6 && dy > -1.2 && dy < 1.5;
    if (bash || (d < 1.15 && dy > 0.2 && dy < 1.4 && player.vel.y < -1)) {
      f.alive = false; f.mesh.visible = false; f.t = 45; if (!bash) { player.vel.y = 10; player.jumps = 1; }
      burst(x, y, z, 0xd1c4e9, 18); butterfly(x, y + .5, z); sfx('pop');
      for (let k = 0; k < 3; k++) coinAt(x + (k - 1) * .9, y + 1.2, z, true);
      toast('Sis dağıldı, kelebek oldu! 🦋');
    } else if (d < 1.15 && dy > -1 && dy < 1.4) hurt({ x, z });
  }
  for (const b of bouncers) { b.t = Math.max(0, b.t - dt); const k = 1 + Math.sin(b.t * 30) * b.t * .6; b.mesh.scale.set(k, 2 - k, k); }
  for (const g of gates) g.glow.material.opacity = (S.honey.length >= g.need ? .45 : .2) + Math.sin(t * 2) * .15;
  for (const c of clouds) { c.position.x += dt * .8; if (c.position.x > 120) c.position.x = -120; }
  for (const n of npcs) { n.mark.rotation.y = t * 2; n.mark.position.y = n.y + n.tall + Math.sin(t * 3) * .12; n.mark.visible = !questDoneFor(n.id); }
  for (let i = parts.length - 1; i >= 0; i--) {
    const p = parts[i]; p.t += dt; if (!p.grow) p.v.y -= 12 * dt; p.m.position.addScaledVector(p.v, dt); p.m.rotation.x += dt * 8;
    p.m.material.opacity = (p.grow ? .7 : 1) * (1 - p.t / p.life); if (p.grow) p.m.scale.setScalar(1 + p.t * 2.5);
    if (p.t > p.life) { scene.remove(p.m); p.m.material.dispose(); parts.splice(i, 1); }
  }
  for (let i = ripples.length - 1; i >= 0; i--) { const r = ripples[i]; r.t += dt; r.m.scale.setScalar(1 + r.t * 4); r.m.material.opacity = .6 * (1 - r.t); if (r.t > 1) { scene.remove(r.m); ripples.splice(i, 1); } }
  for (let i = butterflies.length - 1; i >= 0; i--) {
    const b = butterflies[i]; b.t += dt; b.g.position.x += b.vx * dt * 2; b.g.position.z += b.vz * dt * 2; b.g.position.y += dt * .8;
    b.g.userData[-1].rotation.y = Math.sin(t * 20) * 1.1; b.g.userData[1].rotation.y = -Math.sin(t * 20) * 1.1;
    if (b.t > 8) { scene.remove(b.g); butterflies.splice(i, 1); }
  }
  if (R.waterMesh) R.waterMesh.position.y = WATER + Math.sin(t * 1.2) * .04;
  R.tick(dt, t);
  flightTick(dt, t);
  updateGuide(t);
  nearest();
  const icon = player.fly ? '🚀' : near ? near.icon : C.vehicle ? (player.veh ? C.emoji : C.fly ? '🔄' : C.vehicle.icon) : C.fly ? '✈️' : '💨';
  if ($('bIcon').textContent !== icon) $('bIcon').textContent = icon;
  $('btnB').classList.toggle('talk', !!near);
  if (bubbleT > 0) { bubbleT -= dt; if (bubbleT <= 0) $('bubble').style.display = 'none'; }
  if (toastT > 0) { toastT -= dt; if (toastT <= 0) $('toast').style.display = 'none'; }
}
function questDoneFor(id) {
  const q = { pamuk: 'kuzu', tosba: 'kayisi', lale: 'zil', gugu: 'yumurta', pofuduk: 'testi', karabas: 'balon' }[id];
  return q ? quest(q) === 2 : false;
}
function animatePlayer(dt, t) {
  const M = player.model, U = M.userData, sp = Math.hypot(player.vel.x, player.vel.z);
  const C = CHARS[S.char];
  if (player.veh && player.vehModel) {
    const T = player.vehModel, TU = T.userData; T.position.copy(player.pos); T.rotation.y = player.yaw;
    for (const w of TU.wheels) w.rotation.x += dt * sp / TU.wheelR;
    T.position.y += Math.abs(Math.sin(t * 20)) * .03 * Math.min(1, sp / 3);
    if (TU.sirens) { const on = Math.floor(t * 4) % 2; TU.sirens[0].emissiveIntensity = on ? 1.8 : .15; TU.sirens[1].emissiveIntensity = on ? .15 : 1.8; }
    if (TU.head) TU.head.rotation.z = Math.sin(t * 9) * .07 * Math.min(1, sp / 4);
    M.position.copy(player.pos);
  } else {
    M.visible = !(player.hurtT > 0 && Math.floor(player.hurtT * 12) % 2 === 0);
    M.position.copy(player.pos); M.rotation.y = player.yaw;
    player.walkT += dt * (4 + sp * 1.6);
    const L = U.limbs;
    if (player.swim) {
      L.la.rotation.set(Math.sin(t * 6) * 1.4 - .4, 0, -.4); L.ra.rotation.set(-Math.sin(t * 6) * 1.4 - .4, 0, .4);
      L.ll.rotation.x = Math.sin(t * 8) * .6; L.rl.rotation.x = -Math.sin(t * 8) * .6;
      M.position.y += Math.sin(t * 3) * .06;
    } else {
      const sw = player.onGround ? Math.sin(player.walkT) * Math.min(1, sp / 4) * 0.8 : 0;
      L.la.rotation.set(sw, 0, player.onGround ? -.15 : -2.2); L.ra.rotation.set(-sw, 0, player.onGround ? .15 : 2.2);
      L.ll.rotation.x = player.onGround ? -sw : .5; L.rl.rotation.x = player.onGround ? sw : -.3;
    }
    U.head.position.y = U.headY + (player.onGround ? Math.abs(Math.sin(player.walkT)) * .06 * Math.min(1, sp / 4) : 0);
    M.rotation.x = player.dashT > 0 ? (0.45 - player.dashT) / 0.45 * Math.PI * 2 : 0;
    if (U.wobble) U.wobble.rotation.z = Math.sin(t * 9) * .14 * Math.min(1, sp / 4) + (player.onGround ? 0 : Math.sin(t * 14) * .1);
    if (U.beacon) U.beacon.emissiveIntensity = .55 + .5 * Math.max(0, Math.sin(t * 5));
    if (player.dashT > 0 && Math.random() < .5) burst(player.pos.x, player.pos.y + .3, player.pos.z, C.dash ?? 0xffffff, 1, .5);
  }
  player.squash += (0 - player.squash) * Math.min(1, dt * 10);
  const sc = CHARS[S.char].scale;
  M.scale.set(sc * (1 + player.squash * .5), sc * (1 - player.squash), sc * (1 + player.squash * .5));
  const gy = player.swim ? WATER : groundUnder(player.pos.x, player.pos.z, player.pos.y + 0.3).g;
  blob.visible = !player.swim;
  blob.position.set(player.pos.x, gy + 0.04, player.pos.z);
  const hgt = player.pos.y - gy; blob.scale.setScalar(Math.max(.4, 1 - hgt * .06) * (player.veh ? C.vehicle.blob : (C.blob || 1))); blob.material.opacity = Math.max(.08, .3 - hgt * .02);
}

// ================= kamera =================
const camPos = new THREE.Vector3();
function updateCamera(dt, snap) {
  if (player.fly && F.model) {
    const fw = fwVec(), want = player.pos.clone().addScaledVector(fw, -15).add(new THREE.Vector3(0, 4.2, 0));
    const gh = heightAt(want.x, want.z) + 1.5; if (want.y < gh) want.y = gh;
    if (snap) camPos.copy(want); else camPos.lerp(want, Math.min(1, dt * 4));
    camera.position.copy(camPos); camera.lookAt(player.pos.clone().addScaledVector(fw, 10).add(new THREE.Vector3(0, 1.2, 0)));
    sunLight.position.set(player.pos.x + 30, player.pos.y + 50, player.pos.z + 18); sunLight.target.position.copy(player.pos);
    return;
  }
  const sp = Math.hypot(player.vel.x, player.vel.z);
  if (sp > 2 && camId === null) {
    let d = player.yaw + Math.PI - camYaw; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2;
    camYaw += d * Math.min(1, dt * 0.9);
  }
  const C = CHARS[S.char];
  const target = new THREE.Vector3(player.pos.x, player.pos.y + (player.veh ? 1.4 : (C.camY || 1.4)), player.pos.z);
  const dist = camDist * (player.veh ? C.vehicle.cam : 1);
  const want = new THREE.Vector3(target.x + Math.sin(camYaw) * Math.cos(camPitch) * dist, target.y + Math.sin(camPitch) * dist, target.z + Math.cos(camYaw) * Math.cos(camPitch) * dist);
  let k = 1;
  const vx = want.x - target.x, vz = want.z - target.z, vy = want.y - target.y;
  for (const c of pillars) {
    const ox = target.x - c.x, oz = target.z - c.z;
    const a = vx * vx + vz * vz, b = 2 * (ox * vx + oz * vz), cc = ox * ox + oz * oz - (c.r + .5) * (c.r + .5);
    const disc = b * b - 4 * a * cc; if (disc < 0 || a < 1e-6) continue;
    const t1 = (-b - Math.sqrt(disc)) / (2 * a);
    if (t1 > 0.05 && t1 < k && target.y + vy * t1 < c.top + 2.5) k = t1;
  }
  if (k < 1) { k = Math.max(0.45, k - 0.05); want.set(target.x + vx * k, target.y + vy * k, target.z + vz * k); }
  const gh = heightAt(want.x, want.z) + 0.8; if (want.y < gh) want.y = gh;
  if (snap) camPos.copy(want); else camPos.lerp(want, Math.min(1, dt * 6));
  camera.position.copy(camPos); camera.lookAt(target);
  sunLight.position.set(player.pos.x + 30, player.pos.y + 50, player.pos.z + 18);
  sunLight.target.position.copy(player.pos);
}

// ================= başlat =================
let started = false, last = 0, frozen = false;
function boot(save0) {
  if (started) return; started = true;
  if (save0) { try { Object.assign(S, typeof save0 === 'string' ? JSON.parse(save0) : save0); } catch (e) {} }
  // eski kayıt biçimini çevir
  if (Array.isArray(S.pos) || !S.pos) S.pos = {};
  if (!S.items) S.items = [];
  if (!S.crates) S.crates = [];
  if (!S.cp) S.cp = {};
  S.got = (S.got || []).map(n => typeof n === 'number' ? 'vadi:' + n : n);
  if (S.apricots) { S.apricots.forEach(i => S.items.push('vadi:kayisi:' + i)); delete S.apricots; }
  S.cages = (S.cages || []).map(c => c.includes(':') ? c : 'vadi:' + c);
  if (!REGIONS[S.region]) S.region = 'vadi';
  post('music:stop');
  S.solo = Object.assign({ met: 0, got: [], ins: [], done: 0, flown: 0, rings: [], kills: 0, seen: 0 }, S.solo || {});
  if (S.region === 'us') S.solo.seen = 1;
  R = REGIONS[S.region];
  heightAt = (x, z) => R.height(x, z);
  buildSky(); buildTerrain(); R.build();
  for (const c of cages) if (S.cages.includes(c.id)) openCage(c, false);
  for (const c of cages) if (c.open) spawnJar('h_' + c.id.split(':')[1], c.x + 1.6, c.y + 1.2, c.z + 1.6);
  R.restore();
  { const e = toyEnv(); if (e) { coinMat.envMap = e; coinMat.envMapIntensity = 1.1; } }
  if (S.char === 'piril') S.char = 'zipzip';
  if (S.char === 'tosun') S.char = 'kartal';
  if (!CHARS[S.char] || S.honey.length < CHARS[S.char].need || (CHARS[S.char].cond && !CHARS[S.char].cond())) S.char = 'bozi';
  const p = S.pos[R.id];
  if (p) player.pos.set(p[0], p[1] + .5, p[2]); else player.pos.set(R.start[0], heightAt(R.start[0], R.start[1]), R.start[1]);
  setChar(S.char);
  player.lastSafe.copy(player.pos);
  hud(); updateCamera(0, true);
  if (!p && !PREVIEW) setTimeout(() => bubble(R.name, R.id === 'vadi'
    ? "Merhaba! Ben Bozi. Kayısı Vadisi'ne hoş geldin! Sola basılı tutup kaydırarak yürü, A ile zıpla, B ile yuvarlan. Sarı elmaslı dostlara yaklaşıp B'ye bas, konuş!"
    : R.id === 'us' ? "Hava Üssü'ne hoş geldin pilot! Şahin Komutan seni bekliyor. Sarı oku takip et!"
    : "Peribacaları'na hoş geldin! Sıcak hava balonlarına bin, peribacalarının tepesine atla!", true, 10), 600);
  requestAnimationFrame(loop);
}
window.boot = boot;
function loop(ms) {
  const dt = Math.min(0.05, (ms - last) / 1000 || 0.016); last = ms;
  if (!frozen) update(dt);
  updateCamera(dt, false);
  renderer.render(scene, camera);
  requestAnimationFrame(loop);
}

// önizleme (Flutter yokken)
function h0(r, x, z) { return REGIONS[r].height(x, z); }
if (PREVIEW || !window.Vizir) {
  setTimeout(() => {
    if (started) return;
    const base = { coins: 24, honey: ['a', 'b', 'c', 'd', 'e', 'f'], hats: ['fes', 'tac', 'kovboy'] };
    const ALL = ['kokpit', 'motor', 'kanat', 'kuyruk'], DONE = { met: 1, got: ALL, ins: ALL, done: 1 };
    const shots = {
      genel: {}, stick: {},
      zipzip: Object.assign({}, base, { char: 'zipzip', pos: { vadi: [4, h0('vadi', 4, 9), 9] } }),
      kartal: Object.assign({}, base, { char: 'kartal', pos: { vadi: [4, h0('vadi', 4, 9), 9] } }),
      ikili: Object.assign({}, base, { char: 'kartal', pos: { vadi: [4, h0('vadi', 4, 9), 9] } }),
      arka: Object.assign({}, base, { char: 'kartal', pos: { vadi: [10, h0('vadi', 10, -9), -9] } }),
      sapka: Object.assign({}, base, { char: 'zipzip', hatOf: { zipzip: 'tac' }, pos: { vadi: [4, h0('vadi', 4, 9), 9] } }),
      itfaiye: Object.assign({}, base, { char: 'kartal', pos: { vadi: [14, h0('vadi', 14, -10), -10] } }),
      scooter: Object.assign({}, base, { char: 'zipzip', pos: { vadi: [14, h0('vadi', 14, -10), -10] } }),
      yuzme: Object.assign({}, base, { char: 'bozi', pos: { vadi: [-12, -1, REGIONS.vadi.riverZ(-12)] } }),
      peri: Object.assign({}, base, { region: 'peri', char: 'bozi', hat: 'tac' }),
      balon: Object.assign({}, base, { region: 'peri', char: 'zipzip', pos: { peri: [-4, h0('peri', -4, 38), 38] } }),
      menu: Object.assign({}, base, { quests: { kuzu: 2, kayisi: 1 }, items: ['vadi:kayisi:0', 'vadi:kayisi:1'] }),
      us: Object.assign({}, base, { region: 'us', solo: { met: 1, got: ['kanat', 'motor'], ins: ['kanat', 'motor'] }, pos: { us: [-1, 1.3, 9] } }),
      garaj: Object.assign({}, base, { region: 'us', solo: { met: 1, got: ['kanat', 'motor', 'kuyruk'], ins: ['kanat', 'motor'] }, pos: { us: [-6, 1.3, 6] } }),
      gorev: Object.assign({}, base, { region: 'us', solo: { met: 1 } }),
      yildirim: Object.assign({}, base, { region: 'us', char: 'yildirim', solo: DONE, pos: { us: [-3, 1.2, 22] } }),
      jet: Object.assign({}, base, { region: 'us', char: 'yildirim', solo: DONE, pos: { us: [-3, 1.2, 22] } }),
      pist: Object.assign({}, base, { region: 'us', char: 'yildirim', solo: DONE, pos: { us: [11, 1.2, -40] } }),
      ucus: Object.assign({}, base, { region: 'us', char: 'yildirim', solo: Object.assign({}, DONE, { flown: 1, rings: [0, 1] }), pos: { us: [-14, 1.2, 18] } }),
      savas: Object.assign({}, base, { region: 'us', char: 'yildirim', solo: Object.assign({}, DONE, { flown: 1, rings: [0, 1, 2, 3, 4, 5, 6, 7], kills: 4 }), pos: { us: [0, 1.2, -20] } }),
      araba: Object.assign({}, base, { region: 'us', char: 'yildirim', solo: DONE, pos: { us: [-3, 1.2, 22] } }),
      secim: Object.assign({}, base, { region: 'us', char: 'yildirim', solo: DONE, pos: { us: [-3, 1.2, 22] } }),
      yon: { coins: 0, honey: [], quests: {} },
      secim0: Object.assign({}, base, { honey: ['a', 'b', 'c', 'd'] }),
      yon2: Object.assign({}, base, { region: 'peri', quests: { yumurta: 1 }, pos: { peri: [-4, 2, 30] } }),
      menu2: Object.assign({}, base, { region: 'us', char: 'yildirim', solo: Object.assign({}, DONE, { flown: 1, rings: [0, 1, 2], kills: 7 }), pos: { us: [8, 1.2, 28] } }),
    };
    boot(shots[SHOT] || null);
    if (SHOT === 'zipzip' || SHOT === 'sapka') { camYaw = 0.4; camPitch = .16; camDist = 4.6; }
    if (SHOT === 'kartal') { camYaw = .45; camPitch = .1; camDist = 5.8; }
    if (SHOT === 'arka') { camYaw = Math.PI + .6; camPitch = .2; camDist = 5.6; }
    if (SHOT === 'ikili') {
      const z = zipzipModel(), x = player.pos.x + 1.7, zz = player.pos.z + .3;
      z.position.set(x, heightAt(x, zz), zz); z.rotation.y = -.25; scene.add(z);
      camYaw = .3; camPitch = .1; camDist = 6.3;
    }
    if (SHOT === 'itfaiye') { toggleVehicle(); camYaw = .85; camPitch = .26; camDist = 7.4; }
    if (SHOT === 'scooter') { toggleVehicle(); camYaw = .75; camPitch = .16; camDist = 4.2; }
    if (SHOT === 'yuzme') { camYaw = .6; camPitch = .35; }
    if (SHOT === 'peri') { camYaw = Math.PI - .3; camPitch = .3; camDist = 11; }
    if (SHOT === 'balon') { camYaw = .78; camPitch = .3; camDist = 10; }
    if (SHOT === 'menu' || SHOT === 'menu2') openMenu();
    if (SHOT === 'us') { camYaw = Math.PI / 2 + .25; camPitch = .2; camDist = 13; }
    if (SHOT === 'garaj') { camYaw = 1.05; camPitch = .16; camDist = 8; }
    if (SHOT === 'gorev') { camYaw = .5; camPitch = .3; camDist = 9; }
    if (SHOT === 'yildirim') { camYaw = .35; camPitch = .1; camDist = 5.6; }
    if (SHOT === 'jet') { camYaw = Math.PI + .55; camPitch = .16; camDist = 5.6; }
    if (SHOT === 'araba') { toggleVehicle(); camYaw = .8; camPitch = .2; camDist = 7.5; }
    if (SHOT === 'secim' || SHOT === 'secim0') { openTrans(); camYaw = .35; camPitch = .12; camDist = 6.5; }
    if (SHOT === 'yon') { camYaw = .6; camPitch = .3; camDist = 9; }
    if (SHOT === 'yon2') { camYaw = .2; camPitch = .3; camDist = 10; }
    if (SHOT === 'pist') { camYaw = .21; camPitch = .14; camDist = 15; }
    if (SHOT === 'stick') {
      $('hint').style.display = 'none';
      const s = $('stick'); s.style.left = '140px'; s.style.top = (innerHeight - 140) + 'px'; s.style.display = 'block';
      $('knob').style.transform = 'translate(30px,-34px)';
      bubble('Pamuk Koyun', "Meee! Kuzum Pıtırcık Kuzu Tepesi'ne çıkmış, inemiyor! Onu bana getirir misin?", false, 99);
    }
    for (let i = 0; i < 30; i++) update(1 / 60);
    if (SHOT === 'ucus') {
      startFlight('transform'); player.pos.set(-12, 21, 19); player.yaw = .9; F.pitch = .05;
      input.mx = -.25; for (let i = 0; i < 70; i++) update(1 / 60); input.mx = 0; for (let i = 0; i < 20; i++) update(1 / 60); frozen = true;
    }
    if (SHOT === 'savas') {
      startFlight('transform'); player.pos.set(0, 26, -20); player.yaw = 0; F.pitch = 0;
      for (let k = 0; k < 3; k++) { const e = spawnEnemy(true); e.cx += (k - 1) * 13; e.alt += (k - 1) * 3; e.a = k * 2; }
      F.spawnT = 99; for (let i = 0; i < 20; i++) update(1 / 60);
      input.b = true; update(1 / 60); for (let i = 0; i < 12; i++) update(1 / 60); frozen = true;
    }
    if (SHOT === 'yuzme') { input.mx = .6; for (let i = 0; i < 20; i++) update(1 / 60); input.mx = 0; }
    updateCamera(0, true);
  }, PREVIEW ? 50 : 1500);
}
