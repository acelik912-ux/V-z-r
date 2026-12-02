// Bozi'nin Macerası — Kayısı Vadisi
// Alçak çokgenli, açık dünya bir macera. Çizim telefonun ekran kartında (WebGL, three.js).
'use strict';

// ---------------- Flutter ile konuşma ----------------
const PREVIEW = /preview/.test(location.search);
const SHOT = (location.search.match(/shot=(\w+)/) || [])[1] || '';
function post(msg) {
  try { if (window.Vizir) window.Vizir.postMessage(msg); } catch (e) {}
}
function say(text) { post('say:' + text); }
function sfx(name) { post('sfx:' + name); }
const spellWait = {};
function spell(id, parts, emoji, title, speech, cb) {
  if (!window.Vizir) { cb(true); return; }
  spellWait[id] = cb;
  post('spell:' + JSON.stringify({ id, parts, emoji, title, speech }));
}
window.onSpell = function (id, ok) { const cb = spellWait[id]; delete spellWait[id]; if (cb) cb(ok); };

// ---------------- kayıt ----------------
let S = { coins: 0, got: [], honey: [], quests: {}, cages: [], hat: 'fes', hats: ['fes'], apricots: [], pos: null };
let saveTimer = null;
function save() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    S.pos = [player.pos.x, player.pos.y, player.pos.z];
    post('save:' + JSON.stringify(S));
  }, 1200);
}

// ---------------- sahne ----------------
THREE.ColorManagement.legacyMode = false; // renkler canlı ve doğru çıksın
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputEncoding = THREE.sRGBEncoding;
renderer.toneMapping = THREE.NoToneMapping;
document.body.prepend(renderer.domElement);

const scene = new THREE.Scene();
const HORIZON = new THREE.Color(0xcfeeff);
scene.fog = new THREE.Fog(HORIZON, 45, 150);
const camera = new THREE.PerspectiveCamera(55, window.innerWidth / window.innerHeight, 0.1, 600);

// gökyüzü: yukarısı koyu mavi, ufka doğru açık
{
  const g = new THREE.SphereGeometry(400, 32, 16);
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: new THREE.Color(0x3d9df2) }, bot: { value: HORIZON } },
    vertexShader: 'varying vec3 p; void main(){ p = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: 'uniform vec3 top; uniform vec3 bot; varying vec3 p; void main(){ float h = clamp(normalize(p).y*1.6, 0.0, 1.0); gl_FragColor = vec4(mix(bot, top, pow(h, 0.8)), 1.0); }',
  });
  scene.add(new THREE.Mesh(g, m));
  // güneş
  const sun = new THREE.Mesh(new THREE.CircleGeometry(16, 24), new THREE.MeshBasicMaterial({ color: 0xfff4c2, fog: false }));
  sun.position.set(150, 160, -260); sun.lookAt(0, 0, 0); scene.add(sun);
  const glow = new THREE.Mesh(new THREE.CircleGeometry(34, 24), new THREE.MeshBasicMaterial({ color: 0xfff7d6, transparent: true, opacity: .35, fog: false }));
  glow.position.copy(sun.position).multiplyScalar(1.01); glow.lookAt(0, 0, 0); scene.add(glow);
}

const hemi = new THREE.HemisphereLight(0xdff1ff, 0x5b7d3a, 0.75);
scene.add(hemi);
const sunLight = new THREE.DirectionalLight(0xfff1d6, 1.35);
sunLight.castShadow = true;
sunLight.shadow.mapSize.set(2048, 2048);
const SH = 32;
Object.assign(sunLight.shadow.camera, { left: -SH, right: SH, top: SH, bottom: -SH, near: 1, far: 140 });
sunLight.shadow.bias = -0.0006;
sunLight.shadow.normalBias = 0.04;
scene.add(sunLight, sunLight.target);

// ---------------- yardımcılar ----------------
function rnd(i) { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); }
function smooth(a, b, x) { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); }
function mat(color, o = {}) { return new THREE.MeshStandardMaterial(Object.assign({ color, roughness: 0.85, metalness: 0, flatShading: true }, o)); }
function shadowy(o) { o.traverse(c => { if (c.isMesh) { c.castShadow = true; c.receiveShadow = true; } }); return o; }

// ---------------- arazi ----------------
const SIZE = 150, HALF = SIZE / 2;
const MESA = { x: -42, z: -34, r: 13, h: 12 };    // Kuzu Tepesi
function riverZ(x) { return 26 + Math.sin(x * 0.05) * 9; }
function pathDist(x, z) {
  // köyden çıkan toprak yollar (parça parça çizgiler)
  const P = [[[0, 0], [24, -16], [36, -26]], [[0, 0], [-20, -18], [-30, -24]], [[0, 0], [0, 26]], [[0, 26], [10, 40], [36, 36]], [[0, 0], [-26, 14]]];
  let d = 1e9;
  for (const line of P) for (let i = 0; i < line.length - 1; i++) {
    const [ax, az] = line[i], [bx, bz] = line[i + 1];
    const vx = bx - ax, vz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * vx + (z - az) * vz) / (vx * vx + vz * vz)));
    d = Math.min(d, Math.hypot(x - ax - vx * t, z - az - vz * t));
  }
  return d;
}
function heightAt(x, z) {
  let h = 1.6 + Math.sin(x * 0.06) * Math.cos(z * 0.05) * 2.2 + Math.sin((x + z) * 0.09) * 1.1 + Math.cos(x * 0.13 - z * 0.07) * 0.5;
  // köy düzlüğü
  const dv = Math.hypot(x, z);
  h = h * smooth(10, 20, dv) + 2 * (1 - smooth(10, 20, dv));
  // nehir yatağı
  const dr = Math.abs(z - riverZ(x));
  h = h * smooth(2.5, 7, dr) + (-1.8) * (1 - smooth(2.5, 7, dr));
  // Kuzu Tepesi: dik yamaçlı bir yayla
  const dm = Math.hypot(x - MESA.x, z - MESA.z);
  h += MESA.h * (1 - smooth(MESA.r - 1.5, MESA.r + 1.2, dm));
  // kenarlar: vadiyi saran dağlar
  const de = Math.max(Math.abs(x), Math.abs(z));
  h += Math.pow(smooth(52, 74, de), 1.5) * 26 * (0.7 + 0.3 * Math.sin(x * 0.2 + z * 0.17));
  return h;
}
const WATER = 0;
{
  const seg = 110;
  let g = new THREE.PlaneGeometry(SIZE, SIZE, seg, seg);
  g.rotateX(-Math.PI / 2);
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    pos.setY(i, heightAt(x, z) + (rnd(i) - 0.5) * 0.18);
  }
  g = g.toNonIndexed();
  g.computeVertexNormals();
  const p2 = g.attributes.position, n2 = g.attributes.normal;
  const col = new Float32Array(p2.count * 3);
  const c = new THREE.Color();
  for (let i = 0; i < p2.count; i += 3) {
    const x = (p2.getX(i) + p2.getX(i + 1) + p2.getX(i + 2)) / 3, y = (p2.getY(i) + p2.getY(i + 1) + p2.getY(i + 2)) / 3,
      z = (p2.getZ(i) + p2.getZ(i + 1) + p2.getZ(i + 2)) / 3;
    const ny = n2.getY(i), k = rnd(i * 0.37);
    if (ny < 0.62) c.setHex(k < .5 ? 0x9b8f84 : 0xa89c90);                 // kaya
    else if (y < 0.5) c.setHex(k < .5 ? 0xe9d79d : 0xf1e2ac);              // kum
    else if (pathDist(x, z) < 1.7) c.setHex(k < .5 ? 0xd9b37a : 0xcfa86f);  // toprak yol
    else if (y > 16) c.setHex(k < .5 ? 0xf4f7fb : 0xe6edf5);               // dağ başı kar
    else c.setHex([0x7ccf4a, 0x86d653, 0x72c443, 0x8fdc5c][Math.floor(k * 4)]); // çimen
    for (let j = 0; j < 3; j++) { col[(i + j) * 3] = c.r; col[(i + j) * 3 + 1] = c.g; col[(i + j) * 3 + 2] = c.b; }
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const ground = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.95 }));
  ground.receiveShadow = true;
  scene.add(ground);
  // su
  const wg = new THREE.PlaneGeometry(SIZE, SIZE, 60, 60); wg.rotateX(-Math.PI / 2);
  const water = new THREE.Mesh(wg, new THREE.MeshStandardMaterial({ color: 0x3fb6ec, transparent: true, opacity: 0.82, roughness: 0.15, metalness: 0.1, flatShading: true }));
  water.position.y = WATER; water.receiveShadow = true; scene.add(water);
  window._water = water;
}

// ---------------- çarpışma nesneleri ----------------
const platforms = [];   // { box: {x,y,z,w,d}, mesh, move }
const pillars = [];     // { x, z, r, top }
const bouncers = [];
function addPlatform(x, y, z, w, d, color = 0xb5793f, move = null, thick = 0.5) {
  const m = shadowy(new THREE.Mesh(new THREE.BoxGeometry(w, thick, d), mat(color)));
  m.position.set(x, y - thick / 2, z); scene.add(m);
  const p = { x, y, z, w, d, mesh: m, move, base: { x, y, z }, dx: 0, dy: 0, dz: 0 };
  platforms.push(p); return p;
}
function addPillar(x, z, r, top) { pillars.push({ x, z, r, top }); }

// ---------------- süsler ----------------
const decor = new THREE.Group(); scene.add(decor);
function tree(x, z, s = 1, apricot = false) {
  const y = heightAt(x, z);
  const g = new THREE.Group();
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.22 * s, 0.32 * s, 2 * s, 6), mat(0x8a5a35));
  trunk.position.y = s; g.add(trunk);
  const leaf = mat(apricot ? 0x5fbf3f : [0x4caf50, 0x5cbf4a, 0x43a047][Math.floor(rnd(x * z) * 3)]);
  for (let i = 0; i < 3; i++) {
    const b = new THREE.Mesh(new THREE.IcosahedronGeometry((1.2 - i * 0.18) * s, 0), leaf);
    b.position.set((rnd(x + i) - .5) * .8 * s, (2.2 + i * 0.75) * s, (rnd(z + i) - .5) * .8 * s);
    b.rotation.set(rnd(i + x), rnd(i + z), 0); g.add(b);
  }
  if (apricot) {
    const fm = mat(0xffa726, { flatShading: false });
    for (let i = 0; i < 7; i++) {
      const f = new THREE.Mesh(new THREE.SphereGeometry(0.16 * s, 8, 6), fm);
      const a = i * 0.9, r = 1.0 * s;
      f.position.set(Math.cos(a) * r, (2.2 + (i % 3) * 0.6) * s, Math.sin(a) * r); g.add(f);
    }
  }
  g.position.set(x, y - 0.1, z); g.rotation.y = rnd(x - z) * 6;
  decor.add(shadowy(g)); addPillar(x, z, 0.45 * s, y + 2 * s);
}
function rock(x, z, s) {
  const y = heightAt(x, z);
  const m = shadowy(new THREE.Mesh(new THREE.DodecahedronGeometry(s, 0), mat(0x9e9e9e)));
  m.position.set(x, y + s * 0.3, z); m.rotation.set(rnd(x), rnd(z), rnd(x + z)); m.scale.y = 0.7; decor.add(m);
  addPillar(x, z, s * 0.85, y + s * 0.9);
}
function house(x, z, rot, wall = 0xfff3e0, roof = 0xd84315) {
  const y = heightAt(x, z);
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(4, 2.8, 3.4), mat(wall)); body.position.y = 1.4; g.add(body);
  const r = new THREE.Mesh(new THREE.ConeGeometry(3.4, 1.8, 4), mat(roof)); r.position.y = 3.7; r.rotation.y = Math.PI / 4; r.scale.z = 0.85; g.add(r);
  const door = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.6, 0.1), mat(0x6d4c41)); door.position.set(0, 0.8, 1.72); g.add(door);
  for (const sx of [-1.2, 1.2]) {
    const w = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.7, 0.1), mat(0x81d4fa, { roughness: .3 })); w.position.set(sx, 1.7, 1.72); g.add(w);
  }
  const ch = new THREE.Mesh(new THREE.BoxGeometry(0.5, 1.2, 0.5), mat(0x8d6e63)); ch.position.set(1.1, 4, -0.6); g.add(ch);
  g.position.set(x, y, z); g.rotation.y = rot; decor.add(shadowy(g));
  addPillar(x, z, 2.3, y + 2.8);
}
function fence(x1, z1, x2, z2) {
  const n = Math.ceil(Math.hypot(x2 - x1, z2 - z1) / 1.2);
  const wood = mat(0xc89b6d);
  for (let i = 0; i <= n; i++) {
    const x = x1 + (x2 - x1) * i / n, z = z1 + (z2 - z1) * i / n, y = heightAt(x, z);
    const p = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1, 0.16), wood); p.position.set(x, y + 0.5, z); decor.add(shadowy(p));
    if (i < n) {
      const nx = x1 + (x2 - x1) * (i + 1) / n, nz = z1 + (z2 - z1) * (i + 1) / n;
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.12, Math.hypot(nx - x, nz - z)), wood);
      rail.position.set((x + nx) / 2, y + 0.7, (z + nz) / 2); rail.lookAt(nx, y + 0.7, nz); decor.add(rail);
    }
  }
}
function mushroom(x, z) {
  const y = heightAt(x, z);
  const g = new THREE.Group();
  const st = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.45, 1, 8), mat(0xfff8e1)); st.position.y = .5; g.add(st);
  const cap = new THREE.Mesh(new THREE.SphereGeometry(1.2, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), mat(0xe53935, { flatShading: false })); cap.position.y = .95; g.add(cap);
  for (let i = 0; i < 6; i++) {
    const d = new THREE.Mesh(new THREE.SphereGeometry(.17, 6, 4), mat(0xffffff)); const a = i * 1.05;
    d.position.set(Math.cos(a) * .75, 1.55, Math.sin(a) * .75); g.add(d);
  }
  g.position.set(x, y, z); decor.add(shadowy(g));
  bouncers.push({ x, z, top: y + 2.1, mesh: g, t: 0 });
}

// köy
house(-7, -6, 0.4); house(7, -7, -0.5, 0xffe0b2, 0x6d4c41); house(-9, 7, 2.6, 0xe3f2fd, 0x1565c0); house(9, 6, -2.4, 0xfff9c4, 0xd84315);
fence(-14, -12, -3, -14); fence(3, -14, 14, -12);
// kuyu
{
  const y = heightAt(0, 0);
  const w = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.2, 1, 10), mat(0xbdbdbd)); w.position.set(0, y + .5, 0); decor.add(shadowy(w));
  const r = new THREE.Mesh(new THREE.ConeGeometry(1.5, 0.9, 4), mat(0xd84315)); r.position.set(0, y + 2.7, 0); r.rotation.y = Math.PI / 4; decor.add(shadowy(r));
  for (const sx of [-0.9, 0.9]) { const p = new THREE.Mesh(new THREE.BoxGeometry(.15, 2.2, .15), mat(0x8d6e63)); p.position.set(sx, y + 1.3, 0); decor.add(p); }
  addPillar(0, 0, 1.2, y + 1);
}
// kayısı bahçesi
for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) tree(26 + i * 5 + (j % 2) * 2, -36 + j * 6, 0.95, true);
// orman ve ağaçlar
for (let i = 0; i < 90; i++) {
  const a = rnd(i) * Math.PI * 2, r = 22 + rnd(i + 9) * 34;
  const x = Math.cos(a) * r, z = Math.sin(a) * r;
  if (Math.abs(z - riverZ(x)) < 6 || pathDist(x, z) < 3 || Math.hypot(x - MESA.x, z - MESA.z) < MESA.r + 3) continue;
  if (x > 22 && x < 46 && z > -40 && z < -20) continue;
  if (Math.hypot(x - 40, z - 10) < 8) continue;
  tree(x, z, 0.8 + rnd(i + 3) * 0.6);
}
for (let i = 0; i < 26; i++) {
  const x = (rnd(i + 50) - .5) * 110, z = (rnd(i + 80) - .5) * 110;
  if (Math.hypot(x, z) < 14 || Math.abs(z - riverZ(x)) < 4) continue;
  rock(x, z, 0.5 + rnd(i) * 0.9);
}
// çimen tutamları ve çiçekler
{
  const tuft = new THREE.ConeGeometry(0.12, 0.5, 4);
  const im = new THREE.InstancedMesh(tuft, mat(0x5fae3a), 700);
  const fl = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.13, 0), new THREE.MeshStandardMaterial({ roughness: .6 }), 260);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(1, 1, 1), p = new THREE.Vector3();
  let n = 0, f = 0;
  const cols = [0xffffff, 0xffeb3b, 0xf06292, 0xba68c8, 0xff7043].map(h => new THREE.Color(h));
  for (let i = 0; i < 2500 && (n < 700 || f < 260); i++) {
    const x = (rnd(i * 3.1) - .5) * 120, z = (rnd(i * 7.7) - .5) * 120, y = heightAt(x, z);
    if (y < 0.7 || y > 15 || pathDist(x, z) < 1.8) continue;
    p.set(x, y + 0.2, z);
    if (n < 700) { q.setFromEuler(new THREE.Euler(0, rnd(i) * 6, (rnd(i + 1) - .5) * .4)); m4.compose(p, q, sc); im.setMatrixAt(n++, m4); }
    if (f < 260 && rnd(i + 2) < .35) { p.y += .15; m4.compose(p, q, sc); fl.setMatrixAt(f, m4); fl.setColorAt(f++, cols[Math.floor(rnd(i + 5) * 5)]); }
  }
  im.count = n; fl.count = f; scene.add(im, fl);
}
// köprü
{
  const x = 0, z = riverZ(0);
  for (let i = -5; i <= 5; i++) {
    addPlatform(x, 1.6 + Math.cos(i / 5 * 1.2) * 0.3, z + i * 0.9, 3, 0.85, i % 2 ? 0xb07040 : 0xc0804a, null, 0.3);
  }
  for (const sx of [-1.6, 1.6]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(.15, .15, 10), mat(0x8d5a32)); rail.position.set(sx, 2.6, z); decor.add(shadowy(rail));
    for (let i = -5; i <= 5; i += 2) { const p = new THREE.Mesh(new THREE.BoxGeometry(.18, 1.1, .18), mat(0x8d5a32)); p.position.set(sx, 2.1, z + i * .9); decor.add(p); }
  }
}
// nehirde basamak taşları
for (let i = 0; i < 6; i++) {
  const x = -34 + i * 0.2, z = riverZ(-34) - 5 + i * 2;
  addPlatform(x + Math.sin(i) * 0.6, 0.55, z, 1.4, 1.4, 0xa1a1a1, null, 1.2);
}
// Kuzu Tepesi'ne çıkan taş merdiven (zıplama)
const mesaSteps = [];
for (let i = 0; i < 9; i++) {
  const a = 0.6 + i * 0.32, r = MESA.r + 2.5;
  const x = MESA.x + Math.cos(a) * r, z = MESA.z + Math.sin(a) * r;
  const y = heightAt(x, z) + 1.2 + i * 1.25;
  mesaSteps.push(addPlatform(x, Math.min(y, MESA.h + 4), z, 2.2, 2.2, 0x9e8e7e, i === 5 ? { ax: 'y', amp: 0.9, sp: 1.3 } : null, 0.9));
}
mushroom(MESA.x + 17, MESA.z + 2);
mushroom(14, 14);
mushroom(-18, -2);
// değirmen ve sarmal basamaklar
const MILL = { x: 40, z: 10 };
const millTop = (() => {
  const y = heightAt(MILL.x, MILL.z);
  const g = new THREE.Group();
  const tower = new THREE.Mesh(new THREE.CylinderGeometry(1.8, 2.6, 12, 8), mat(0xfafafa)); tower.position.y = 6; g.add(tower);
  const cap = new THREE.Mesh(new THREE.ConeGeometry(2.4, 2.2, 8), mat(0xd84315)); cap.position.y = 13.1; g.add(cap);
  const hub = new THREE.Group(); hub.position.set(0, 11, 2.4); g.add(hub);
  for (let i = 0; i < 4; i++) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.7, 5, 0.12), mat(0xfff8e1)); b.position.y = 2.6; const arm = new THREE.Group(); arm.add(b); arm.rotation.z = i * Math.PI / 2; hub.add(arm);
  }
  g.position.set(MILL.x, y, MILL.z); scene.add(shadowy(g)); addPillar(MILL.x, MILL.z, 2.4, y + 12);
  window._millHub = hub;
  for (let i = 0; i < 12; i++) {
    const a = i * 0.62, r = 3.6;
    addPlatform(MILL.x + Math.cos(a) * r, y + 1.2 + i * 0.95, MILL.z + Math.sin(a) * r, 1.8, 1.8, 0xc0804a, null, 0.35);
  }
  addPlatform(MILL.x, y + 12.6, MILL.z, 4, 4, 0xa0522d, null, 0.4);
  return y + 12.6;
})();
// zil (değirmen tepesi)
const bell = shadowy(new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.55, 0.8, 10), mat(0xffc107, { metalness: .6, roughness: .3, flatShading: false })));
bell.position.set(MILL.x, millTop + 1.3, MILL.z); scene.add(bell);
// Peribacaları kapısı (sonraki bölge)
const GATE = { x: -4, z: -60 };
{
  const y = heightAt(GATE.x, GATE.z);
  for (const sx of [-2.6, 2.6]) { const p = new THREE.Mesh(new THREE.BoxGeometry(1.2, 5, 1.2), mat(0xbcaaa4)); p.position.set(GATE.x + sx, y + 2.5, GATE.z); decor.add(shadowy(p)); }
  const top = new THREE.Mesh(new THREE.BoxGeometry(7, 1, 1.4), mat(0xa1887f)); top.position.set(GATE.x, y + 5.4, GATE.z); decor.add(shadowy(top));
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(4, 4.6), new THREE.MeshBasicMaterial({ color: 0xb39ddb, transparent: true, opacity: .55, side: THREE.DoubleSide }));
  glow.position.set(GATE.x, y + 2.4, GATE.z); decor.add(glow); window._gateGlow = glow;
}
// bulutlar
const clouds = [];
for (let i = 0; i < 12; i++) {
  const g = new THREE.Group(); const m = mat(0xffffff, { roughness: 1 });
  for (let k = 0; k < 4; k++) { const b = new THREE.Mesh(new THREE.IcosahedronGeometry(2 + rnd(i * 4 + k) * 1.8, 0), m); b.position.set(k * 2.2 - 3, rnd(k + i) * 1.2, rnd(k * i) * 1.5); b.scale.y = .6; g.add(b); }
  g.position.set((rnd(i) - .5) * 220, 32 + rnd(i + 1) * 14, (rnd(i + 2) - .5) * 220); scene.add(g); clouds.push(g);
}

// ---------------- karakterler ----------------
function bearModel(body = 0x9a6a3f, belly = 0xe8c49a) {
  const g = new THREE.Group();
  const B = new THREE.MeshStandardMaterial({ color: body, roughness: .8 }), L = new THREE.MeshStandardMaterial({ color: belly, roughness: .8 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x2b1d14, roughness: .4 });
  const torso = new THREE.Mesh(new THREE.SphereGeometry(0.55, 16, 12), B); torso.scale.set(1, 1.1, .9); torso.position.y = 0.85; g.add(torso);
  const tum = new THREE.Mesh(new THREE.SphereGeometry(0.38, 14, 10), L); tum.scale.set(1, 1.1, .6); tum.position.set(0, 0.8, 0.3); g.add(tum);
  const head = new THREE.Group(); head.position.y = 1.65; g.add(head);
  const hd = new THREE.Mesh(new THREE.SphereGeometry(0.5, 18, 14), B); hd.scale.set(1.05, .95, .95); head.add(hd);
  const snout = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 10), L); snout.scale.set(1.15, .8, .9); snout.position.set(0, -0.1, 0.42); head.add(snout);
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 8), dark); nose.scale.set(1.3, .9, 1); nose.position.set(0, -0.02, 0.62); head.add(nose);
  for (const sx of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), B); ear.position.set(sx * 0.36, 0.38, -0.02); ear.scale.z = .6; head.add(ear);
    const ein = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), L); ein.position.set(sx * 0.36, 0.38, 0.06); ein.scale.z = .4; head.add(ein);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), dark); eye.position.set(sx * 0.18, 0.1, 0.44); head.add(eye);
    const shine = new THREE.Mesh(new THREE.SphereGeometry(0.025, 6, 4), new THREE.MeshBasicMaterial({ color: 0xffffff })); shine.position.set(sx * 0.18 + .02, 0.13, 0.51); head.add(shine);
    const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), new THREE.MeshStandardMaterial({ color: 0xff8a80, transparent: true, opacity: .6 })); cheek.position.set(sx * 0.3, -0.06, 0.38); cheek.scale.z = .4; head.add(cheek);
  }
  const limbs = {};
  for (const [k, sx, y, len] of [['la', -1, 1.05, .42], ['ra', 1, 1.05, .42], ['ll', -1, .38, .38], ['rl', 1, .38, .38]]) {
    const pivot = new THREE.Group(); pivot.position.set(sx * (k[1] === 'a' ? 0.52 : 0.25), y, 0);
    const m = new THREE.Mesh(new THREE.CapsuleGeometry(0.15, len, 4, 10), B); m.position.y = -len / 2; pivot.add(m);
    const paw = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), L); paw.position.y = -len - .05; paw.scale.set(1, .7, 1.2); pivot.add(paw);
    g.add(pivot); limbs[k] = pivot;
  }
  const tail = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 6), B); tail.position.set(0, 0.55, -0.5); g.add(tail);
  g.userData = { head, limbs, torso };
  return shadowy(g);
}
// şapkalar
const HATS = [
  { id: 'fes', name: 'Fes', price: 0, e: '🎩' },
  { id: 'kasket', name: 'Kasket', price: 10, e: '🧢' },
  { id: 'kovboy', name: 'Kovboy', price: 20, e: '🤠' },
  { id: 'kask', name: 'Kask', price: 25, e: '⛑️' },
  { id: 'tac', name: 'Taç', price: 40, e: '👑' },
];
function hatModel(id) {
  const g = new THREE.Group();
  if (id === 'fes') {
    const f = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.28, 0.36, 14), new THREE.MeshStandardMaterial({ color: 0xc62828, roughness: .6 })); f.position.y = 0.18; g.add(f);
    const tas = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.05, 0.3, 6), new THREE.MeshStandardMaterial({ color: 0x212121 })); tas.position.set(0.12, 0.25, -0.12); tas.rotation.z = -0.9; g.add(tas);
  } else if (id === 'kasket') {
    const c = new THREE.Mesh(new THREE.SphereGeometry(0.32, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x1e88e5 })); g.add(c);
    const v = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.04, 14, 1, false, -Math.PI / 2, Math.PI), new THREE.MeshStandardMaterial({ color: 0x1565c0 })); v.position.set(0, 0.02, 0.18); g.add(v);
  } else if (id === 'kovboy') {
    const b = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.05, 16), new THREE.MeshStandardMaterial({ color: 0x8d6e63 })); g.add(b);
    const t = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.3, 0.35, 14), new THREE.MeshStandardMaterial({ color: 0x8d6e63 })); t.position.y = 0.18; g.add(t);
  } else if (id === 'kask') {
    const h = new THREE.Mesh(new THREE.SphereGeometry(0.36, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xffeb3b, roughness: .4 })); g.add(h);
    const l = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffffff })); l.position.set(0, 0.2, 0.3); g.add(l);
  } else if (id === 'tac') {
    const gold = new THREE.MeshStandardMaterial({ color: 0xffc107, metalness: .7, roughness: .3 });
    const r = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.16, 12, 1, true), gold); r.position.y = .08; g.add(r);
    for (let i = 0; i < 6; i++) { const s = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.2, 4), gold); const a = i / 6 * Math.PI * 2; s.position.set(Math.cos(a) * .25, .24, Math.sin(a) * .25); g.add(s); }
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.06), new THREE.MeshStandardMaterial({ color: 0xe53935, emissive: 0x550000 })); gem.position.set(0, .1, .27); g.add(gem);
  }
  g.position.y = 0.42;
  return shadowy(g);
}

// ---------------- Bozi ----------------
const player = {
  pos: new THREE.Vector3(2, 0, 3), vel: new THREE.Vector3(), yaw: 0, onGround: false, jumps: 0, hearts: 3, hurtT: 0,
  model: bearModel(), hat: null, walkT: 0, ground: null, lastSafe: new THREE.Vector3(2, 3, 3), squash: 0,
};
scene.add(player.model);
function setHat(id) {
  if (player.hat) player.model.userData.head.remove(player.hat);
  player.hat = hatModel(id); player.model.userData.head.add(player.hat); S.hat = id;
}
// gölge halkası (zıplarken nereye düşeceğini görsün)
const blob = new THREE.Mesh(new THREE.CircleGeometry(0.5, 16), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.25, depthWrite: false }));
blob.rotation.x = -Math.PI / 2; scene.add(blob);

// ---------------- köylüler ----------------
function animalModel(kind) {
  const g = new THREE.Group();
  if (kind === 'koyun' || kind === 'kuzu') {
    const s = kind === 'kuzu' ? .6 : 1;
    const wool = new THREE.MeshStandardMaterial({ color: 0xfafafa, roughness: 1, flatShading: true });
    for (let i = 0; i < 7; i++) { const b = new THREE.Mesh(new THREE.IcosahedronGeometry(0.38 * s, 0), wool); b.position.set((rnd(i) - .5) * .7 * s, (0.75 + rnd(i + 3) * .25) * s, (rnd(i + 7) - .5) * .9 * s); g.add(b); }
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.25 * s, 12, 10), new THREE.MeshStandardMaterial({ color: 0x3e2c23 })); head.position.set(0, 0.95 * s, 0.6 * s); g.add(head);
    for (const sx of [-1, 1]) {
      const e = new THREE.Mesh(new THREE.SphereGeometry(0.05 * s, 6, 4), new THREE.MeshBasicMaterial({ color: 0xffffff })); e.position.set(sx * .1 * s, 1.02 * s, .8 * s); g.add(e);
      for (const sz of [-1, 1]) { const l = new THREE.Mesh(new THREE.CylinderGeometry(.07 * s, .07 * s, .5 * s, 6), new THREE.MeshStandardMaterial({ color: 0x3e2c23 })); l.position.set(sx * .22 * s, .25 * s, sz * .25 * s); g.add(l); }
    }
  } else if (kind === 'kaplumbaga') {
    const shell = new THREE.Mesh(new THREE.SphereGeometry(0.7, 10, 8, 0, Math.PI * 2, 0, Math.PI / 2), mat(0x558b2f)); shell.position.y = .35; shell.scale.set(1, .8, 1.15); g.add(shell);
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(.75, .75, .12, 12), mat(0x8bc34a)); rim.position.y = .35; rim.scale.z = 1.15; g.add(rim);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.25, 12, 10), new THREE.MeshStandardMaterial({ color: 0xaed581 })); head.position.set(0, .55, .9); g.add(head);
    for (const sx of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(.05, 6, 4), new THREE.MeshBasicMaterial({ color: 0x111111 })); e.position.set(sx * .1, .62, 1.12); g.add(e); }
    const glasses = new THREE.Mesh(new THREE.TorusGeometry(.07, .015, 6, 12), new THREE.MeshBasicMaterial({ color: 0x5d4037 })); glasses.position.set(.1, .62, 1.13); g.add(glasses);
  } else if (kind === 'leylek') {
    const white = mat(0xfafafa, { flatShading: false });
    const body = new THREE.Mesh(new THREE.SphereGeometry(.45, 12, 10), white); body.scale.set(.8, .8, 1.3); body.position.y = 1.5; g.add(body);
    const wing = new THREE.Mesh(new THREE.SphereGeometry(.42, 10, 8), mat(0x212121)); wing.scale.set(.85, .5, 1.1); wing.position.set(0, 1.55, -.2); g.add(wing);
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(.08, .1, .8, 8), white); neck.position.set(0, 2.05, .35); neck.rotation.x = .3; g.add(neck);
    const head = new THREE.Mesh(new THREE.SphereGeometry(.17, 10, 8), white); head.position.set(0, 2.45, .48); g.add(head);
    const beak = new THREE.Mesh(new THREE.ConeGeometry(.06, .55, 6), mat(0xff7043)); beak.rotation.x = Math.PI / 2; beak.position.set(0, 2.42, .85); g.add(beak);
    for (const sx of [-1, 1]) {
      const l = new THREE.Mesh(new THREE.CylinderGeometry(.03, .03, 1.2, 5), mat(0xff7043)); l.position.set(sx * .12, .6, 0); g.add(l);
      const e = new THREE.Mesh(new THREE.SphereGeometry(.035, 6, 4), new THREE.MeshBasicMaterial({ color: 0x111111 })); e.position.set(sx * .1, 2.5, .6); g.add(e);
    }
  } else if (kind === 'tilki') {
    const o = mat(0xff8f00, { flatShading: false }), w = mat(0xfff3e0, { flatShading: false });
    const body = new THREE.Mesh(new THREE.SphereGeometry(.45, 12, 10), o); body.scale.set(1, 1.15, .9); body.position.y = .8; g.add(body);
    const head = new THREE.Mesh(new THREE.SphereGeometry(.38, 14, 10), o); head.position.y = 1.55; g.add(head);
    const snout = new THREE.Mesh(new THREE.ConeGeometry(.18, .4, 10), w); snout.rotation.x = Math.PI / 2; snout.position.set(0, 1.48, .45); g.add(snout);
    for (const sx of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(.13, .32, 4), o); ear.position.set(sx * .22, 1.95, 0); g.add(ear);
      const e = new THREE.Mesh(new THREE.SphereGeometry(.05, 6, 4), new THREE.MeshBasicMaterial({ color: 0x111111 })); e.position.set(sx * .14, 1.62, .33); g.add(e);
    }
    const tail = new THREE.Mesh(new THREE.ConeGeometry(.22, .9, 8), o); tail.rotation.x = -1.1; tail.position.set(0, .6, -.6); g.add(tail);
    const apron = new THREE.Mesh(new THREE.BoxGeometry(.6, .5, .05), mat(0x5c6bc0)); apron.position.set(0, .8, .42); g.add(apron);
  }
  return shadowy(g);
}
const npcs = [];
function addNpc(id, name, kind, x, z, rot) {
  const m = animalModel(kind); const y = heightAt(x, z); m.position.set(x, y, z); m.rotation.y = rot; scene.add(m);
  const mark = new THREE.Mesh(new THREE.OctahedronGeometry(.28), new THREE.MeshStandardMaterial({ color: 0xffd54f, emissive: 0x806000 }));
  mark.position.set(x, y + (kind === 'leylek' ? 3.4 : 2.6), z); scene.add(mark);
  const n = { id, name, kind, x, z, mesh: m, mark, y };
  npcs.push(n); addPillar(x, z, .7, y + 1.5); return n;
}
addNpc('pamuk', 'Pamuk Koyun', 'koyun', -5, 3, 0.8);
addNpc('tosba', 'Tosba Dede', 'kaplumbaga', 22, -24, -0.6);
addNpc('lale', 'Leylek Lale', 'leylek', MILL.x - 5, MILL.z + 4, -1.2);
addNpc('findik', 'Fındık Usta', 'tilki', 6, -2, -0.9);
// kayıp kuzu (tepede)
const lamb = { mesh: animalModel('kuzu'), x: MESA.x + 2, z: MESA.z - 2, follow: false, home: false };
lamb.mesh.position.set(lamb.x, heightAt(lamb.x, lamb.z), lamb.z); scene.add(lamb.mesh);
// kayısılar (görev)
const apricots = [];
[[24, -33], [33, -31], [38, -24], [29, -38], [43, -34]].forEach(([x, z], i) => {
  const m = new THREE.Mesh(new THREE.SphereGeometry(.32, 12, 10), new THREE.MeshStandardMaterial({ color: 0xffa000, emissive: 0x4a2500, roughness: .5 }));
  const leaf = new THREE.Mesh(new THREE.ConeGeometry(.08, .25, 4), mat(0x43a047)); leaf.position.y = .32; leaf.rotation.z = .6; m.add(leaf);
  m.position.set(x, heightAt(x, z) + .6, z); scene.add(shadowy(m)); apricots.push({ id: i, x, z, mesh: m });
});
// kafesteki arkadaşlar
const cages = [];
function addCage(id, x, z, body, belly, word, emoji, friend) {
  const y = heightAt(x, z);
  const bear = bearModel(body, belly); bear.position.set(x, y, z); bear.scale.setScalar(.9); scene.add(bear);
  const g = new THREE.Group(); const bar = mat(0x6d4c41);
  for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2; const b = new THREE.Mesh(new THREE.CylinderGeometry(.07, .07, 2.6, 5), bar); b.position.set(Math.cos(a) * 1.1, 1.3, Math.sin(a) * 1.1); g.add(b); }
  const top = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.3, .25, 10), mat(0x8d6e63)); top.position.y = 2.7; g.add(top);
  const lock = new THREE.Mesh(new THREE.BoxGeometry(.4, .4, .2), mat(0xffc107, { metalness: .6 })); lock.position.set(0, 1.2, 1.15); g.add(lock);
  g.position.set(x, y, z); scene.add(shadowy(g));
  const c = { id, x, z, bear, cage: g, word, emoji, friend, open: false, y };
  cages.push(c); addPillar(x, z, 1.3, y + 2.7); return c;
}
addCage('bal', -28, 14, 0xe0a040, 0xfff0c8, ['ka', 'pı'], '🚪', 'Bal');
addCage('kar', 44, -46, 0xf5f5f5, 0xffe0e0, ['ki', 'lit'], '🔒', 'Kar');

// ---------------- paralar ve bal kavanozları ----------------
const coins = [];
const coinGeo = new THREE.CylinderGeometry(.32, .32, .08, 16); coinGeo.rotateX(Math.PI / 2);
const coinMat = new THREE.MeshStandardMaterial({ color: 0xffc928, metalness: .75, roughness: .25, emissive: 0x3a2a00 });
let coinId = 0;
function coinAt(x, y, z) { const m = new THREE.Mesh(coinGeo, coinMat); m.position.set(x, y, z); m.castShadow = true; scene.add(m); coins.push({ id: coinId++, mesh: m, taken: false }); }
function coinLine(x1, z1, x2, z2, n, lift = 1.1) { for (let i = 0; i < n; i++) { const t = n === 1 ? 0 : i / (n - 1); const x = x1 + (x2 - x1) * t, z = z1 + (z2 - z1) * t; coinAt(x, heightAt(x, z) + lift, z); } }
coinLine(3, -3, 20, -14, 6); coinLine(-3, -3, -18, -16, 6); coinLine(0, 6, 0, 16, 5); coinLine(-4, 6, -22, 13, 6);
for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; coinAt(Math.cos(a) * 9, heightAt(Math.cos(a) * 9, Math.sin(a) * 9) + 1.1, Math.sin(a) * 9); }
for (const p of mesaSteps) coinAt(p.x, p.y + 1, p.z);
for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; coinAt(MESA.x + Math.cos(a) * 5, MESA.h + heightAt(MESA.x, MESA.z) - MESA.h + 1.2, MESA.z + Math.sin(a) * 5); }
for (const p of platforms.filter(p => Math.hypot(p.x - MILL.x, p.z - MILL.z) < 5).slice(0, 12)) coinAt(p.x, p.y + 1, p.z);
coinLine(10, 40, 34, 36, 7); coinLine(26, -20, 44, -40, 6);
for (const b of bouncers) for (let k = 0; k < 4; k++) coinAt(b.x, b.top + 3 + k * 1.4, b.z);

const honeyJars = [];
const jarMat = new THREE.MeshStandardMaterial({ color: 0xffb300, emissive: 0x6a3a00, roughness: .25, transparent: true, opacity: .95 });
function jarModel() {
  const g = new THREE.Group();
  const j = new THREE.Mesh(new THREE.CylinderGeometry(.35, .3, .6, 12), jarMat); g.add(j);
  const lid = new THREE.Mesh(new THREE.CylinderGeometry(.38, .38, .14, 12), mat(0xd84315)); lid.position.y = .37; g.add(lid);
  const lab = new THREE.Mesh(new THREE.CylinderGeometry(.355, .31, .22, 12, 1, true), new THREE.MeshStandardMaterial({ color: 0xfff8e1, side: THREE.DoubleSide })); g.add(lab);
  return shadowy(g);
}
function spawnJar(id, x, y, z) {
  if (S.honey.includes(id) || honeyJars.find(h => h.id === id)) return;
  const m = jarModel(); m.position.set(x, y, z); scene.add(m); honeyJars.push({ id, mesh: m });
}

// ---------------- sis yaratıkları (zararsız, üstüne zıplanınca kelebeğe döner) ----------------
const fogs = [];
function addFog(x, z, r) {
  const g = new THREE.Group(); const m = new THREE.MeshStandardMaterial({ color: 0x8e8ea8, roughness: 1, transparent: true, opacity: .88, flatShading: true });
  for (let i = 0; i < 5; i++) { const b = new THREE.Mesh(new THREE.IcosahedronGeometry(.45 + rnd(i + x) * .25, 1), m); b.position.set((rnd(i) - .5) * .9, (rnd(i + 2)) * .5, (rnd(i + 4) - .5) * .6); g.add(b); }
  for (const sx of [-1, 1]) {
    const e = new THREE.Mesh(new THREE.SphereGeometry(.12, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffffff })); e.position.set(sx * .2, .35, .5); g.add(e);
    const p = new THREE.Mesh(new THREE.SphereGeometry(.06, 6, 4), new THREE.MeshBasicMaterial({ color: 0x222222 })); p.position.set(sx * .2, .33, .6); g.add(p);
    const brow = new THREE.Mesh(new THREE.BoxGeometry(.22, .05, .05), new THREE.MeshBasicMaterial({ color: 0x333344 })); brow.position.set(sx * .2, .52, .58); brow.rotation.z = sx * .4; g.add(brow);
  }
  scene.add(shadowy(g));
  const f = { cx: x, cz: z, r, a: rnd(x * z) * 6, mesh: g, alive: true, t: 0 }; fogs.push(f); return f;
}
addFog(16, -4, 4); addFog(-16, -10, 5); addFog(30, -28, 5); addFog(-30, 18, 4); addFog(34, 12, 4); addFog(10, 34, 5);

// ---------------- parçacıklar ----------------
const parts = [];
function burst(x, y, z, color, n = 14, up = 4) {
  const geo = new THREE.TetrahedronGeometry(.12);
  for (let i = 0; i < n; i++) {
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true }));
    m.position.set(x, y, z); scene.add(m);
    parts.push({ m, v: new THREE.Vector3((Math.random() - .5) * 5, Math.random() * up + 2, (Math.random() - .5) * 5), t: 0 });
  }
}
const butterflies = [];
function butterfly(x, y, z) {
  const g = new THREE.Group(); const c = [0xf06292, 0x64b5f6, 0xffd54f][Math.floor(Math.random() * 3)];
  for (const sx of [-1, 1]) { const w = new THREE.Mesh(new THREE.CircleGeometry(.25, 6), new THREE.MeshBasicMaterial({ color: c, side: THREE.DoubleSide })); w.position.x = sx * .22; g.add(w); g.userData[sx] = w; }
  g.position.set(x, y, z); scene.add(g); butterflies.push({ g, t: 0, vx: Math.random() - .5, vz: Math.random() - .5 });
}

// ---------------- arayüz ----------------
const $ = id => document.getElementById(id);
function hud() {
  $('coins').textContent = S.coins; $('honey').textContent = S.honey.length;
  $('hearts').textContent = '❤️'.repeat(player.hearts) + '🤍'.repeat(3 - player.hearts);
}
let toastT = 0;
function toast(t) { $('toast').textContent = t; $('toast').style.display = 'block'; toastT = 2.2; }
let bubbleT = 0;
function bubble(name, text, speak = true, hold = 6) {
  $('bubble').innerHTML = '<b>' + name + '</b>' + text + '<small>Dokun: kapat</small>'; $('bubble').style.display = 'block'; bubbleT = hold;
  if (speak) say(text.replace(/<[^>]+>/g, ''));
}
$('bubble').addEventListener('pointerdown', e => { e.stopPropagation(); $('bubble').style.display = 'none'; bubbleT = 0; });
function openShop() {
  const box = $('hats'); box.innerHTML = '';
  for (const h of HATS) {
    const own = S.hats.includes(h.id);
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

// ---------------- dokunma: konsol gibi sanal kol ----------------
const input = { mx: 0, mz: 0, jump: false };
let stickId = null, stickO = null, camId = null, camLast = null;
let camYaw = Math.PI, camPitch = 0.38, camDist = 8.5;
function onDown(e) {
  if (e.target.closest && e.target.closest('#jump,#act,#bubble,#shop')) return;
  if (e.clientX < window.innerWidth * 0.5 && stickId === null) {
    stickId = e.pointerId; stickO = { x: e.clientX, y: e.clientY };
    const s = $('stick'); s.style.left = e.clientX + 'px'; s.style.top = e.clientY + 'px'; s.style.display = 'block';
    $('knob').style.transform = 'translate(0px,0px)'; $('hint').style.display = 'none';
  } else if (camId === null) { camId = e.pointerId; camLast = { x: e.clientX, y: e.clientY }; }
}
function onMove(e) {
  if (e.pointerId === stickId) {
    let dx = e.clientX - stickO.x, dy = e.clientY - stickO.y; const d = Math.hypot(dx, dy), R = 55;
    if (d > R) { dx *= R / d; dy *= R / d; }
    $('knob').style.transform = 'translate(' + dx + 'px,' + dy + 'px)';
    input.mx = dx / R; input.mz = dy / R;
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
$('jump').addEventListener('pointerdown', e => { e.stopPropagation(); input.jump = true; });
$('act').addEventListener('pointerdown', e => { e.stopPropagation(); act(); });
window.addEventListener('resize', () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); });

// ---------------- görevler ----------------
function quest(id) { return S.quests[id] || 0; } // 0 yok, 1 alındı, 2 bitti
function rewardHoney(id, x, y, z) { spawnJar(id, x, y, z); burst(x, y, z, 0xffd54f, 20); sfx('finish'); }
let near = null;
function act() {
  if (!near) return;
  sfx('click');
  const n = near;
  if (n.type === 'npc') {
    const id = n.o.id, nm = n.o.name;
    if (id === 'findik') { bubble(nm, 'Hoş geldin Bozi! Topladığın altınlarla şapka alabilirsin. Hangisini istersin?'); openShop(); return; }
    if (id === 'pamuk') {
      if (quest('kuzu') === 0) { S.quests.kuzu = 1; bubble(nm, 'Meee! Kuzum Pıtırcık Kuzu Tepesi\'ne çıkmış, inemiyor! Taş basamaklardan zıplayıp onu bana getirir misin?'); }
      else if (quest('kuzu') === 1) bubble(nm, lamb.follow ? 'Pıtırcık seninle geliyor! Biraz daha yaklaşın.' : 'Kuzu Tepesi şurada, büyük kayalık tepe. Basamaklardan zıpla!');
      else bubble(nm, 'Pıtırcık\'ı getirdiğin için çok teşekkürler Bozi!');
    } else if (id === 'tosba') {
      const got = S.apricots.length;
      if (quest('kayisi') === 0) { S.quests.kayisi = 1; bubble(nm, 'Merhaba evlat. Rüzgâr kayısılarımı bahçeye saçtı. Bana beş kayısı toplar mısın?'); }
      else if (quest('kayisi') === 1 && got < 5) bubble(nm, got + ' kayısı topladın. ' + (5 - got) + ' tane daha var!');
      else if (quest('kayisi') === 1) {
        spell('kayisi', ['ka', 'yı', 'sı'], '🍑', 'kayısı yaz!', 'Aferin! Şimdi kayısı kelimesini hecelerle yaz.', ok => {
          if (!ok) return;
          S.quests.kayisi = 2; bubble(nm, 'Malatya\'nın kayısısı dünyanın en tatlısıdır! Al bakalım, bu bal kavanozu senin.');
          rewardHoney('h_kayisi', n.o.x, n.o.y + 2, n.o.z + 1.5); post('reward:5'); save();
        });
      } else bubble(nm, 'Kayısı reçeli yapacağım, sana da getiririm!');
    } else if (id === 'lale') {
      if (quest('zil') === 0) { S.quests.zil = 1; bubble(nm, 'Lak lak! Değirmenin zili çalmazsa değirmen dönmüyor. Basamaklardan tepeye çık ve zile dokun!'); }
      else if (quest('zil') === 1) bubble(nm, 'Zil değirmenin en tepesinde. Basamaklardan dikkatlice zıpla!');
      else bubble(nm, 'Değirmen dönüyor, un öğütüyor. Teşekkürler Bozi!');
    }
    save();
  } else if (n.type === 'cage') {
    const c = n.o;
    spell('cage_' + c.id, c.word, c.emoji, c.word.join('') + ' yaz, kafes açılsın!', c.friend + ' kafeste kalmış! ' + c.word.join('') + ' kelimesini hecelerle yaz, kafes açılsın.', ok => {
      if (!ok) return;
      openCage(c, true);
    });
  } else if (n.type === 'bell') {
    S.quests.zil = 2; sfx('horn1'); burst(bell.position.x, bell.position.y, bell.position.z, 0xffd54f, 24);
    bubble('Değirmen', 'Dan dan! Zil çaldı, değirmen dönmeye başladı!'); rewardHoney('h_zil', MILL.x + 1.5, millTop + 1, MILL.z + 1); post('reward:5'); save();
  } else if (n.type === 'gate') {
    bubble('Peribacaları Kapısı', S.honey.length >= 6 ? 'Kapı parlıyor! Peribacaları çok yakında açılacak.' : 'Bu kapı Peribacaları\'na açılıyor. Açmak için 6 bal kavanozu gerekli. Sende ' + S.honey.length + ' tane var.');
  }
}
function openCage(c, fresh) {
  c.open = true; c.cage.visible = false;
  if (!S.cages.includes(c.id)) S.cages.push(c.id);
  if (fresh) {
    burst(c.x, c.y + 1.5, c.z, 0x8d6e63, 20); sfx('unlock');
    bubble(c.friend, 'Yaşasın, kurtuldum! Teşekkürler Bozi! Al, bu bal kavanozu senin.');
    rewardHoney('h_' + c.id, c.x + 1.6, c.y + 1.2, c.z + 1.6); post('reward:5'); save();
  }
}

// ---------------- fizik ----------------
const GRAV = 30, SPEED = 7.2;
function groundUnder(x, z, y, prevY) {
  let g = heightAt(x, z), plat = null;
  for (const p of platforms) {
    if (Math.abs(x - p.x) < p.w / 2 + .25 && Math.abs(z - p.z) < p.d / 2 + .25 && prevY >= p.y - 0.25 && p.y > g) { g = p.y; plat = p; }
  }
  return { g, plat };
}
function hurt(from) {
  if (player.hurtT > 0) return;
  player.hearts--; player.hurtT = 1.4; sfx('wrong');
  const d = new THREE.Vector3(player.pos.x - from.x, 0, player.pos.z - from.z).normalize().multiplyScalar(9);
  player.vel.set(d.x, 8, d.z);
  if (player.hearts <= 0) {
    player.hearts = 3; S.coins = Math.max(0, S.coins - 3); toast('Ah! Köye döndün (3 altın düştü)');
    player.pos.set(2, heightAt(2, 3) + 1, 3); player.vel.set(0, 0, 0);
  }
  hud();
}
function update(dt) {
  const t = performance.now() / 1000;
  // hareketli platformlar
  for (const p of platforms) if (p.move) {
    const off = Math.sin(t * p.move.sp) * p.move.amp; const ny = p.base.y + (p.move.ax === 'y' ? off : 0);
    p.dy = ny - p.y; p.y = ny; p.mesh.position.y = p.y - 0.45;
  }
  // girdi: kamera yönüne göre
  const fx = -Math.sin(camYaw), fz = -Math.cos(camYaw), rx = Math.cos(camYaw), rz = -Math.sin(camYaw);
  let mx = rx * input.mx - fx * input.mz, mz = rz * input.mx - fz * input.mz;
  const mag = Math.min(1, Math.hypot(input.mx, input.mz));
  if (mag > 0.08) {
    const want = Math.atan2(mx, mz);
    let d = want - player.yaw; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2;
    player.yaw += d * Math.min(1, dt * 12);
  }
  const accel = player.onGround ? 14 : 6;
  player.vel.x += (mx * SPEED - player.vel.x) * Math.min(1, accel * dt);
  player.vel.z += (mz * SPEED - player.vel.z) * Math.min(1, accel * dt);
  if (input.jump) {
    input.jump = false;
    if (player.onGround) { player.vel.y = 11.5; player.jumps = 1; player.onGround = false; sfx('tok'); player.squash = -0.25; }
    else if (player.jumps < 2) { player.vel.y = 10; player.jumps = 2; sfx('pop'); burst(player.pos.x, player.pos.y + .3, player.pos.z, 0xffffff, 8, 1); }
  }
  player.vel.y -= GRAV * dt;
  const prevY = player.pos.y;
  let nx = player.pos.x + player.vel.x * dt, nz = player.pos.z + player.vel.z * dt;
  // dik yamaç: yürüyerek çıkılmaz
  const hNow = heightAt(player.pos.x, player.pos.z), hNext = heightAt(nx, nz);
  if (hNext - Math.max(hNow, player.pos.y) > 0.55 && hNext > player.pos.y + 0.3) { nx = player.pos.x; nz = player.pos.z; player.vel.x *= -0.1; player.vel.z *= -0.1; }
  // ağaç, ev gibi engeller
  for (const c of pillars) {
    if (player.pos.y > c.top) continue;
    const dx = nx - c.x, dz = nz - c.z, d = Math.hypot(dx, dz), min = c.r + 0.38;
    if (d < min && d > 1e-4) { nx = c.x + dx / d * min; nz = c.z + dz / d * min; }
  }
  // sınır
  const lim = HALF - 8; nx = Math.max(-lim, Math.min(lim, nx)); nz = Math.max(-lim, Math.min(lim, nz));
  player.pos.x = nx; player.pos.z = nz; player.pos.y += player.vel.y * dt;
  const { g, plat } = groundUnder(nx, nz, player.pos.y, prevY);
  if (player.pos.y <= g) {
    if (!player.onGround && player.vel.y < -12) player.squash = 0.3;
    player.pos.y = g; player.vel.y = 0;
    if (!player.onGround) { player.onGround = true; }
    player.jumps = 0; player.ground = plat;
    if (plat && plat.dy) player.pos.y += plat.dy;
    if (g > WATER + .3) player.lastSafe.copy(player.pos);
  } else if (player.pos.y > g + 0.05) { player.onGround = false; }
  // mantar: zıplatır
  for (const b of bouncers) {
    if (Math.hypot(player.pos.x - b.x, player.pos.z - b.z) < 1.3 && player.pos.y <= b.top + .1 && prevY >= b.top - .3 && player.vel.y <= 0) {
      player.pos.y = b.top; player.vel.y = 19; player.jumps = 1; player.onGround = false; b.t = 0.4; sfx('kopuk');
    }
  }
  // suya düştü
  if (player.pos.y < WATER - 0.4 && heightAt(player.pos.x, player.pos.z) < WATER - .5) {
    burst(player.pos.x, WATER + .2, player.pos.z, 0x81d4fa, 16); sfx('su');
    player.pos.copy(player.lastSafe); player.pos.y += 1; player.vel.set(0, 0, 0); toast('Şıp! Su derin, köprüden ya da taşlardan geç.');
  }
  if (player.hurtT > 0) player.hurtT -= dt;

  // ---- karakter görünümü ----
  const M = player.model, U = M.userData;
  M.position.copy(player.pos); M.rotation.y = player.yaw;
  const sp = Math.hypot(player.vel.x, player.vel.z);
  player.walkT += dt * (4 + sp * 1.6);
  const sw = player.onGround ? Math.sin(player.walkT) * Math.min(1, sp / 4) * 0.8 : 0;
  U.limbs.la.rotation.x = sw; U.limbs.ra.rotation.x = -sw; U.limbs.ll.rotation.x = -sw; U.limbs.rl.rotation.x = sw;
  if (!player.onGround) { U.limbs.la.rotation.z = -2.2; U.limbs.ra.rotation.z = 2.2; U.limbs.ll.rotation.x = .5; U.limbs.rl.rotation.x = -.3; }
  else { U.limbs.la.rotation.z = -.15; U.limbs.ra.rotation.z = .15; }
  U.head.position.y = 1.65 + (player.onGround ? Math.abs(Math.sin(player.walkT)) * .06 * Math.min(1, sp / 4) : 0);
  player.squash += (0 - player.squash) * Math.min(1, dt * 10);
  M.scale.set(1 + player.squash * .5, 1 - player.squash, 1 + player.squash * .5);
  M.visible = !(player.hurtT > 0 && Math.floor(player.hurtT * 12) % 2 === 0);
  const gy = groundUnder(player.pos.x, player.pos.z, player.pos.y, player.pos.y + 0.3).g;
  blob.position.set(player.pos.x, gy + 0.04, player.pos.z);
  const hgt = player.pos.y - gy; blob.scale.setScalar(Math.max(.4, 1 - hgt * .06)); blob.material.opacity = Math.max(.08, .3 - hgt * .02);

  // ---- toplanacaklar ----
  for (const c of coins) {
    if (c.taken) continue;
    c.mesh.rotation.y = t * 3 + c.id;
    if (c.mesh.position.distanceTo(new THREE.Vector3(player.pos.x, player.pos.y + .8, player.pos.z)) < 1.05) {
      c.taken = true; c.mesh.visible = false; S.coins++; S.got.push(c.id); sfx('coin'); burst(c.mesh.position.x, c.mesh.position.y, c.mesh.position.z, 0xffd54f, 6, 1); hud(); save();
    }
  }
  for (let i = honeyJars.length - 1; i >= 0; i--) {
    const h = honeyJars[i]; h.mesh.rotation.y = t * 1.5; h.mesh.position.y += Math.sin(t * 3) * .004;
    if (h.mesh.position.distanceTo(new THREE.Vector3(player.pos.x, player.pos.y + .8, player.pos.z)) < 1.3) {
      scene.remove(h.mesh); honeyJars.splice(i, 1); S.honey.push(h.id); sfx('finish'); burst(h.mesh.position.x, h.mesh.position.y, h.mesh.position.z, 0xffb300, 26, 5);
      toast('🍯 Bal kavanozu! (' + S.honey.length + '/6)'); say('Bal kavanozu! ' + S.honey.length + ' oldu.'); post('honey:' + S.honey.length); hud(); save();
    }
  }
  for (const a of apricots) {
    if (S.apricots.includes(a.id)) { a.mesh.visible = false; continue; }
    a.mesh.position.y = heightAt(a.x, a.z) + .6 + Math.sin(t * 2 + a.id) * .1; a.mesh.rotation.y = t;
    if (Math.hypot(player.pos.x - a.x, player.pos.z - a.z) < 1.2 && Math.abs(player.pos.y + .6 - a.mesh.position.y) < 1.5) {
      S.apricots.push(a.id); sfx('pop'); burst(a.x, a.mesh.position.y, a.z, 0xffa000, 10, 2);
      toast('🍑 Kayısı ' + S.apricots.length + '/5'); if (S.apricots.length === 5) say('Beş kayısı oldu! Tosba Dede\'ye götür.'); save();
    }
  }
  // kuzu
  if (quest('kuzu') === 1 && !lamb.follow && Math.hypot(player.pos.x - lamb.x, player.pos.z - lamb.z) < 2.2 && Math.abs(player.pos.y - heightAt(lamb.x, lamb.z)) < 1.5) {
    lamb.follow = true; sfx('pop'); bubble('Pıtırcık', 'Meee! Beni buldun! Annemin yanına götürür müsün?');
  }
  if (lamb.follow && !lamb.home) {
    const tx = player.pos.x - Math.sin(player.yaw) * 1.6, tz = player.pos.z - Math.cos(player.yaw) * 1.6;
    lamb.x += (tx - lamb.x) * Math.min(1, dt * 3); lamb.z += (tz - lamb.z) * Math.min(1, dt * 3);
    const ly = Math.max(heightAt(lamb.x, lamb.z), player.pos.y - .1);
    lamb.mesh.position.set(lamb.x, ly + Math.abs(Math.sin(t * 9)) * .15, lamb.z); lamb.mesh.rotation.y = player.yaw;
    const pm = npcs.find(n => n.id === 'pamuk');
    if (Math.hypot(lamb.x - pm.x, lamb.z - pm.z) < 4) {
      lamb.home = true; S.quests.kuzu = 2; bubble(pm.name, 'Pıtırcık! Kuzum! Çok teşekkürler Bozi, al bu bal kavanozu senin.');
      rewardHoney('h_kuzu', pm.x + 1.5, pm.y + 1.2, pm.z + 1.5); post('reward:5'); save();
    }
  }
  if (lamb.home) { lamb.x = -3.5; lamb.z = 4.5; lamb.mesh.position.set(lamb.x, heightAt(lamb.x, lamb.z), lamb.z); }
  // sisler
  for (const f of fogs) {
    if (!f.alive) { f.t -= dt; if (f.t <= 0) { f.alive = true; f.mesh.visible = true; } continue; }
    f.a += dt * 0.5; const x = f.cx + Math.cos(f.a) * f.r, z = f.cz + Math.sin(f.a) * f.r, y = heightAt(x, z) + .7 + Math.sin(t * 2 + f.r) * .2;
    f.mesh.position.set(x, y, z); f.mesh.rotation.y = f.a + Math.PI;
    const dx = player.pos.x - x, dz = player.pos.z - z, dy = player.pos.y - y;
    if (Math.hypot(dx, dz) < 1.15 && dy > -1 && dy < 1.4) {
      if (player.vel.y < -1 && dy > 0.2) {
        f.alive = false; f.mesh.visible = false; f.t = 45; player.vel.y = 10; player.jumps = 1;
        burst(x, y, z, 0xd1c4e9, 18); butterfly(x, y + .5, z); sfx('pop');
        for (let k = 0; k < 3; k++) coinAt(x + (k - 1) * .9, y + 1.2, z);
        toast('Sis dağıldı, kelebek oldu! 🦋');
      } else hurt({ x, z });
    }
  }
  // sahne canlılığı
  for (const b of bouncers) { b.t = Math.max(0, b.t - dt); const k = 1 + Math.sin(b.t * 30) * b.t * .6; b.mesh.scale.set(k, 2 - k, k); }
  if (window._millHub) window._millHub.rotation.z += dt * (quest('zil') === 2 ? 1.4 : 0.15);
  if (window._gateGlow) window._gateGlow.material.opacity = .35 + Math.sin(t * 2) * .2;
  for (const c of clouds) { c.position.x += dt * .8; if (c.position.x > 120) c.position.x = -120; }
  for (const n of npcs) { n.mark.rotation.y = t * 2; n.mark.position.y = n.y + (n.kind === 'leylek' ? 3.4 : 2.6) + Math.sin(t * 3) * .12; n.mark.visible = n.id === 'findik' || !(S.quests[{ pamuk: 'kuzu', tosba: 'kayisi', lale: 'zil' }[n.id]] === 2); }
  for (let i = parts.length - 1; i >= 0; i--) {
    const p = parts[i]; p.t += dt; p.v.y -= 12 * dt; p.m.position.addScaledVector(p.v, dt); p.m.rotation.x += dt * 8; p.m.material.opacity = 1 - p.t / .9;
    if (p.t > .9) { scene.remove(p.m); parts.splice(i, 1); }
  }
  for (let i = butterflies.length - 1; i >= 0; i--) {
    const b = butterflies[i]; b.t += dt; b.g.position.x += b.vx * dt * 2; b.g.position.z += b.vz * dt * 2; b.g.position.y += dt * .8;
    b.g.userData[-1].rotation.y = Math.sin(t * 20) * 1.1; b.g.userData[1].rotation.y = -Math.sin(t * 20) * 1.1;
    if (b.t > 8) { scene.remove(b.g); butterflies.splice(i, 1); }
  }
  bell.rotation.z = quest('zil') === 2 ? Math.sin(t * 6) * .3 : 0;
  if (window._water) window._water.position.y = WATER + Math.sin(t * 1.2) * .04;

  // ---- etkileşim düğmesi ----
  near = null; let nd = 3.2;
  for (const n of npcs) { const d = Math.hypot(player.pos.x - n.x, player.pos.z - n.z); if (d < nd) { nd = d; near = { type: 'npc', o: n }; } }
  for (const c of cages) { if (c.open) continue; const d = Math.hypot(player.pos.x - c.x, player.pos.z - c.z); if (d < nd) { nd = d; near = { type: 'cage', o: c }; } }
  if (quest('zil') === 1 && Math.hypot(player.pos.x - MILL.x, player.pos.z - MILL.z) < 3 && player.pos.y > millTop - .5) near = { type: 'bell' };
  if (Math.hypot(player.pos.x - GATE.x, player.pos.z - GATE.z) < 4) near = { type: 'gate' };
  $('act').style.display = near ? 'flex' : 'none';
  $('act').textContent = near && near.type === 'cage' ? '🔓' : near && near.type === 'bell' ? '🔔' : '💬';
  if (bubbleT > 0) { bubbleT -= dt; if (bubbleT <= 0) $('bubble').style.display = 'none'; }
  if (toastT > 0) { toastT -= dt; if (toastT <= 0) $('toast').style.display = 'none'; }
}

// ---------------- kamera ----------------
const camPos = new THREE.Vector3();
function updateCamera(dt, snap) {
  // yürürken kamera yavaşça arkaya döner
  const sp = Math.hypot(player.vel.x, player.vel.z);
  if (sp > 2 && camId === null) {
    const behind = player.yaw + Math.PI; let d = behind - camYaw; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2;
    camYaw += d * Math.min(1, dt * 0.9);
  }
  const target = new THREE.Vector3(player.pos.x, player.pos.y + 1.4, player.pos.z);
  const want = new THREE.Vector3(
    target.x + Math.sin(camYaw) * Math.cos(camPitch) * camDist,
    target.y + Math.sin(camPitch) * camDist,
    target.z + Math.cos(camYaw) * Math.cos(camPitch) * camDist);
  // ağaç ya da ev araya girerse kamera yaklaşır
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

// ---------------- başlat ----------------
let started = false, last = 0;
function boot(save) {
  if (started) return; started = true;
  if (save) { try { Object.assign(S, typeof save === 'string' ? JSON.parse(save) : save); } catch (e) {} }
  for (const c of coins) if (S.got.includes(c.id)) { c.taken = true; c.mesh.visible = false; }
  for (const c of cages) if (S.cages.includes(c.id)) openCage(c, false);
  if (quest('kuzu') === 2) { lamb.home = true; lamb.follow = true; }
  // alınmamış ödül kavanozlarını yeniden koy
  const pm = npcs.find(n => n.id === 'pamuk'), tb = npcs.find(n => n.id === 'tosba');
  if (quest('kuzu') === 2) spawnJar('h_kuzu', pm.x + 1.5, pm.y + 1.2, pm.z + 1.5);
  if (quest('kayisi') === 2) spawnJar('h_kayisi', tb.x, tb.y + 2, tb.z + 1.5);
  if (quest('zil') === 2) spawnJar('h_zil', MILL.x + 1.5, millTop + 1, MILL.z + 1);
  for (const c of cages) if (c.open) spawnJar('h_' + c.id, c.x + 1.6, c.y + 1.2, c.z + 1.6);
  spawnJar('h_tepe', MESA.x - 3, heightAt(MESA.x, MESA.z) + 1.2, MESA.z + 3);   // Kuzu Tepesi'nin gizli kavanozu
  setHat(S.hat || 'fes');
  if (S.pos) player.pos.set(S.pos[0], S.pos[1] + .5, S.pos[2]); else player.pos.set(2, heightAt(2, 3), 3);
  player.lastSafe.copy(player.pos);
  hud(); updateCamera(0, true);
  if (!S.pos && !PREVIEW) setTimeout(() => bubble('Bozi', 'Merhaba! Ben Bozi. Kayısı Vadisi\'ne hoş geldin! Sol tarafa basılı tutup kaydırarak yürü, sarı tuşla zıpla. Sarı elmaslı dostlarla konuş!', true, 9), 600);
  requestAnimationFrame(loop);
}
window.boot = boot;
function loop(ms) {
  const dt = Math.min(0.05, (ms - last) / 1000 || 0.016); last = ms;
  update(dt); updateCamera(dt, false);
  renderer.render(scene, camera);
  requestAnimationFrame(loop);
}

// önizleme (Flutter yokken): sabit görüntüler
if (PREVIEW || !window.Vizir) {
  setTimeout(() => {
    if (started) return;
    if (SHOT === 'koy') boot({ coins: 12, hat: 'fes', pos: [4, heightAt(4, 9), 9] });
    else if (SHOT === 'tepe') boot({ coins: 30, hat: 'tac', hats: ['fes', 'tac'], quests: { kuzu: 1 }, pos: [MESA.x + 4, heightAt(MESA.x + 4, MESA.z + 3), MESA.z + 3] });
    else if (SHOT === 'degirmen') boot({ coins: 22, hat: 'kovboy', hats: ['fes', 'kovboy'], quests: { zil: 1 }, pos: [MILL.x - 7, heightAt(MILL.x - 7, MILL.z + 6), MILL.z + 6] });
    else if (SHOT === 'bahce') boot({ coins: 8, quests: { kayisi: 1 }, apricots: [0], pos: [24, heightAt(24, -26), -26] });
    else boot(null);
    if (SHOT === 'tepe') { camYaw = 2.2; camPitch = .3; camDist = 10; }
    if (SHOT === 'degirmen') { camYaw = -2.4; camPitch = .25; camDist = 12; }
    if (SHOT === 'bahce') { camYaw = 0.9; camPitch = .32; }
    if (SHOT === 'stick') {
      $('hint').style.display = 'none';
      const s = $('stick'); s.style.left = '140px'; s.style.top = (innerHeight - 140) + 'px'; s.style.display = 'block';
      $('knob').style.transform = 'translate(30px,-34px)'; input.mx = .55; input.mz = -.62;
      bubble('Pamuk Koyun', 'Meee! Kuzum Pıtırcık Kuzu Tepesi\'ne çıkmış, inemiyor! Onu bana getirir misin?', false, 99);
      $('act').style.display = 'flex';
    }
    updateCamera(0, true);
  }, PREVIEW ? 50 : 1500);
}
