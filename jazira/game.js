import * as THREE from './three.module.min.js';

/* ================= helpers ================= */
const $ = (id) => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const rand = (a, b) => a + Math.random() * (b - a);
const pick = (arr) => arr[(Math.random() * arr.length) | 0];
const TAU = Math.PI * 2;
function mulberry(a) { return function () { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const mr = mulberry(20261130);
const mrand = (a, b) => a + mr() * (b - a);
const mpick = (arr) => arr[(mr() * arr.length) | 0];
function hash2(ix, iz) { let h = (ix * 374761393 + iz * 668265263) | 0; h = (h ^ (h >>> 13)) * 1274126177 | 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
function vnoise(x, z) {
  const ix = Math.floor(x), iz = Math.floor(z), fx = x - ix, fz = z - iz;
  const u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz);
  const a = hash2(ix, iz), b = hash2(ix + 1, iz), c = hash2(ix, iz + 1), d = hash2(ix + 1, iz + 1);
  return lerp(lerp(a, b, u), lerp(c, d, u), v) * 2 - 1;
}
function fbm(x, z, o = 4) { let s = 0, a = 0.5, f = 1; for (let i = 0; i < o; i++) { s += a * vnoise(x * f, z * f); f *= 2.03; a *= 0.5; } return s; }

/* ================= settings ================= */
const QUALITY = {
  low: { pr: 0.85, shadows: false, aa: false, fog: 170, bots: 10 },
  med: { pr: 1.15, shadows: true, sm: 1024, aa: false, fog: 230, bots: 16 },
  high: { pr: 1.6, shadows: true, sm: 2048, aa: true, fog: 300, bots: 22 }
};
const settings = Object.assign({ quality: 'auto', diff: 1, sound: true, sens: 1, fpp: false, side: 1 }, JSON.parse(localStorage.getItem('jz_settings') || '{}'));
function saveSettings() { localStorage.setItem('jz_settings', JSON.stringify(settings)); }
let rotMode = false;
const VW = () => rotMode ? innerHeight : innerWidth, VH = () => rotMode ? innerWidth : innerHeight;
let qName = settings.quality === 'auto' ? 'high' : settings.quality;
let Q = QUALITY[qName];

/* ================= renderer ================= */
const canvas = $('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: Q.aa, powerPreference: 'high-performance' });
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = Q.shadows;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene();
const SKY = new THREE.Color(0xa9c4dc);
scene.background = SKY;
scene.fog = new THREE.Fog(0xb9ccd9, 60, Q.fog);
const camera = new THREE.PerspectiveCamera(70, 1, 0.1, 700);
scene.add(camera);

function resize() {
  rotMode = innerHeight > innerWidth * 1.05; const app = $('app');
  if (rotMode) { app.style.width = innerHeight + 'px'; app.style.height = innerWidth + 'px'; app.classList.add('rot'); } else { app.style.width = '100%'; app.style.height = '100%'; app.classList.remove('rot'); }
  const w = VW(), h = VH();
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, Q.pr));
  renderer.setSize(w, h, false);
  camera.aspect = w / h; camera.updateProjectionMatrix();
}
addEventListener('resize', resize);

/* ================= lights & sky ================= */
const hemi = new THREE.HemisphereLight(0xdfeaff, 0x8a8f78, 1.6);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff1d6, 1.9);
sun.position.set(80, 120, 50);
sun.castShadow = Q.shadows;
sun.shadow.mapSize.set(Q.sm || 1024, Q.sm || 1024);
const sc = sun.shadow.camera; sc.left = -48; sc.right = 48; sc.top = 48; sc.bottom = -48; sc.near = 10; sc.far = 300;
sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.04;
scene.add(sun); scene.add(sun.target);
const skyMat = new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, fog: false,
  uniforms: { sunDir: { value: new THREE.Vector3(80, 120, 50).normalize() } },
  vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
  fragmentShader: `varying vec3 vP; uniform vec3 sunDir;
  void main(){ vec3 d = normalize(vP); float h = clamp(d.y,0.,1.);
    vec3 horizon = vec3(.80,.86,.90), top = vec3(.22,.45,.78);
    vec3 col = mix(horizon, top, pow(h,.55));
    float s = max(dot(d, normalize(sunDir)),0.);
    col += vec3(1.,.85,.6)*pow(s,600.)*3. + vec3(1.,.8,.55)*pow(s,10.)*.25;
    if(d.y<0.) col = horizon*.9;
    gl_FragColor = vec4(col,1.); }`
});
const skyDome = new THREE.Mesh(new THREE.SphereGeometry(600, 24, 12), skyMat);
scene.add(skyDome);

/* ================= procedural textures ================= */
function canvasTex(size, draw, repeat) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d'); draw(g, size);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; if (repeat) t.repeat.set(repeat, repeat);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
function speckle(g, s, n, lo, hi, szMax) {
  for (let i = 0; i < n; i++) {
    const v = (lo + Math.random() * (hi - lo)) | 0;
    g.fillStyle = `rgba(${v},${v},${v},${0.08 + Math.random() * 0.25})`;
    const w = 1 + Math.random() * szMax; g.fillRect(Math.random() * s, Math.random() * s, w, w);
  }
}
const texGround = canvasTex(256, (g, s) => {
  g.fillStyle = '#9a9a9a'; g.fillRect(0, 0, s, s);
  speckle(g, s, 3500, 40, 230, 3);
  for (let i = 0; i < 160; i++) { g.strokeStyle = `rgba(${(Math.random() * 80) | 0},${(60 + Math.random() * 90) | 0},0,0.18)`; g.beginPath(); const x = Math.random() * s, y = Math.random() * s; g.moveTo(x, y); g.lineTo(x + (Math.random() - .5) * 6, y - 3 - Math.random() * 7); g.stroke(); }
}, 90);
const texWall = canvasTex(256, (g, s) => {
  g.fillStyle = '#d6d2cb'; g.fillRect(0, 0, s, s);
  speckle(g, s, 5000, 120, 255, 3);
  g.fillStyle = 'rgba(60,50,40,.07)';
  for (let i = 0; i < 18; i++) { g.fillRect(Math.random() * s, 0, 2 + Math.random() * 14, s * (.2 + Math.random() * .6)); }
  g.strokeStyle = 'rgba(0,0,0,.06)'; for (let y = 0; y < s; y += 32) { g.beginPath(); g.moveTo(0, y); g.lineTo(s, y); g.stroke(); }
}, 1);
const texRoof = canvasTex(256, (g, s) => {
  g.fillStyle = '#b0b0b0'; g.fillRect(0, 0, s, s);
  for (let y = 0; y < s; y += 16) { for (let x = (y / 16 % 2) * 12; x < s; x += 24) { const v = 150 + Math.random() * 90; g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(x + 1, y + 1, 22, 14); } }
  speckle(g, s, 1500, 60, 200, 2);
}, 1);
const texConcrete = canvasTex(128, (g, s) => { g.fillStyle = '#9d9d9d'; g.fillRect(0, 0, s, s); speckle(g, s, 3000, 70, 210, 2); }, 1);
const texMetal = canvasTex(128, (g, s) => { g.fillStyle = '#8a8a8a'; g.fillRect(0, 0, s, s); g.strokeStyle = 'rgba(0,0,0,.2)'; for (let x = 0; x < s; x += 8) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, s); g.stroke(); } speckle(g, s, 800, 60, 200, 2); }, 1);
const texBark = canvasTex(64, (g, s) => { g.fillStyle = '#6b5a47'; g.fillRect(0, 0, s, s); for (let x = 0; x < s; x += 4) { g.fillStyle = `rgba(0,0,0,${Math.random() * .3})`; g.fillRect(x, 0, 2, s); } }, 1);
const texLeaf = canvasTex(128, (g, s) => { g.fillStyle = '#7fa070'; g.fillRect(0, 0, s, s); speckle(g, s, 2500, 20, 220, 3); }, 2);
const texCam = canvasTex(128, (g, s) => {
  g.fillStyle = '#6a7048'; g.fillRect(0, 0, s, s);
  const cols = ['#4a5232', '#8a8052', '#3b4128', '#5d6540'];
  for (let i = 0; i < 26; i++) { g.fillStyle = cols[i % 4]; g.beginPath(); g.ellipse(Math.random() * s, Math.random() * s, 8 + Math.random() * 18, 5 + Math.random() * 10, Math.random() * 3, 0, TAU); g.fill(); }
  speckle(g, s, 600, 30, 160, 2);
}, 1);

/* ================= terrain heightmap ================= */
const MAP_R = 500, WORLD = 1100, HG = 2; // grid spacing 2m
const HN = Math.floor(WORLD / HG) + 1;
const heights = new Float32Array(HN * HN);
const TOWNS = [
  { name: 'الميناء', x: -250, z: 210, r: 62, kind: 'port' },
  { name: 'المصنع', x: 235, z: 175, r: 64, kind: 'factory' },
  { name: 'القرية', x: -60, z: -40, r: 66, kind: 'village' },
  { name: 'الحصن', x: 40, z: -300, r: 52, kind: 'fort' },
  { name: 'المزرعة', x: -270, z: -190, r: 58, kind: 'farm' },
  { name: 'المحطة', x: 290, z: -170, r: 52, kind: 'station' },
  { name: 'الشاطئ', x: 60, z: 330, r: 52, kind: 'beach' },
  { name: 'المحجر', x: 130, z: 20, r: 48, kind: 'quarry' }
];
function rawHeight(x, z) {
  const r = Math.hypot(x, z);
  const base = 6 + fbm(x / 170 + 11.3, z / 170 - 4.1, 4) * 12 + fbm(x / 40, z / 40, 2) * 0.8;
  let k = clamp((488 - r) / 85, 0, 1); k = k * k * (3 - 2 * k);
  let h = -7 * (1 - k) + base * k;
  // fort hill
  const d = Math.hypot(x - 40, z + 300); h += 18 * Math.exp(-(d * d) / 5200);
  for (const t of TOWNS) {
    const dd = Math.hypot(x - t.x, z - t.z), w = 1 - smooth(t.r * 0.75, t.r + 26, dd);
    if (w > 0) { const flat = t.kind === 'port' || t.kind === 'beach' ? 2.2 : (t.kind === 'fort' ? 16 : 5); h = lerp(h, flat, w); }
  }
  return h;
}
for (let j = 0; j < HN; j++) for (let i = 0; i < HN; i++) heights[j * HN + i] = rawHeight(-WORLD / 2 + i * HG, -WORLD / 2 + j * HG);
function groundH(x, z) {
  const fx = (x + WORLD / 2) / HG, fz = (z + WORLD / 2) / HG;
  const i = clamp(Math.floor(fx), 0, HN - 2), j = clamp(Math.floor(fz), 0, HN - 2);
  const u = fx - i, v = fz - j;
  const a = heights[j * HN + i], b = heights[j * HN + i + 1], c = heights[(j + 1) * HN + i], d = heights[(j + 1) * HN + i + 1];
  return lerp(lerp(a, b, u), lerp(c, d, u), v);
}
function slopeAt(x, z) { return Math.abs(groundH(x + 2, z) - groundH(x - 2, z)) / 4 + Math.abs(groundH(x, z + 2) - groundH(x, z - 2)) / 4; }

/* ================= obstacles ================= */
const walls = [];    // {x0,x1,z0,z1,y0,y1}
const circs = [];    // {x,z,r,y0,y1}
const CELL = 16, GN = Math.ceil(WORLD / CELL);
const gridW = Array.from({ length: GN * GN }, () => []);
const gridC = Array.from({ length: GN * GN }, () => []);
const cellOf = (v) => clamp(Math.floor((v + WORLD / 2) / CELL), 0, GN - 1);
function addWall(x0, x1, z0, z1, y0, y1) {
  const w = { x0, x1, z0, z1, y0, y1, st: 0 }; const id = walls.length; walls.push(w);
  for (let cz = cellOf(z0); cz <= cellOf(z1); cz++) for (let cx = cellOf(x0); cx <= cellOf(x1); cx++) gridW[cz * GN + cx].push(id);
  return w;
}
function addCirc(x, z, r, y0, y1) {
  const c = { x, z, r, y0, y1, st: 0 }; const id = circs.length; circs.push(c);
  for (let cz = cellOf(z - r); cz <= cellOf(z + r); cz++) for (let cx = cellOf(x - r); cx <= cellOf(x + r); cx++) gridC[cz * GN + cx].push(id);
  return c;
}
const buildings = []; // {x0,x1,z0,z1,doors:[{ox,oz,ix,iz}],roofIdx}
function inBuilding(x, z) { for (const b of buildings) if (x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1) return b; return null; }
function pushOut(x, z, r, y) {
  // resolve circle (x,z,r) against nearby walls/circles; returns [x,z]
  for (let it = 0; it < 2; it++) {
    const cx0 = cellOf(x - r), cx1 = cellOf(x + r), cz0 = cellOf(z - r), cz1 = cellOf(z + r);
    for (let cz = cz0; cz <= cz1; cz++) for (let cx = cx0; cx <= cx1; cx++) {
      const wl = gridW[cz * GN + cx];
      for (let k = 0; k < wl.length; k++) {
        const w = walls[wl[k]];
        if (w.y0 > groundH(x, z) + 2.0 + (w.base || 0) && w.y0 > 2.1) continue;
        const px = clamp(x, w.x0, w.x1), pz = clamp(z, w.z0, w.z1);
        let dx = x - px, dz = z - pz, d2 = dx * dx + dz * dz;
        if (d2 < r * r) {
          if (d2 < 1e-8) { // inside box
            const l = x - w.x0, rr = w.x1 - x, t = z - w.z0, bb = w.z1 - z, m = Math.min(l, rr, t, bb);
            if (m === l) x = w.x0 - r; else if (m === rr) x = w.x1 + r; else if (m === t) z = w.z0 - r; else z = w.z1 + r;
          } else { const d = Math.sqrt(d2), push = (r - d) / d; x += dx * push; z += dz * push; }
        }
      }
      const cl = gridC[cz * GN + cx];
      for (let k = 0; k < cl.length; k++) {
        const c = circs[cl[k]];
        const dx = x - c.x, dz = z - c.z, rr = r + c.r, d2 = dx * dx + dz * dz;
        if (d2 < rr * rr && d2 > 1e-8) { const d = Math.sqrt(d2), push = (rr - d) / d; x += dx * push; z += dz * push; }
      }
    }
  }
  return [x, z];
}

/* ================= terrain mesh ================= */
const terrain = (() => {
  const SEG = 216;
  const geo = new THREE.PlaneGeometry(WORLD, WORLD, SEG, SEG);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position, n = pos.count;
  const col = new Float32Array(n * 3);
  const uv = geo.attributes.uv;
  const roads = [];
  const links = [[0, 2], [2, 3], [2, 7], [7, 1], [1, 5], [0, 4], [4, 2], [6, 1], [2, 6], [3, 5]];
  const segDist = (px, pz, ax, az, bx, bz) => { const abx = bx - ax, abz = bz - az; const t = clamp(((px - ax) * abx + (pz - az) * abz) / (abx * abx + abz * abz), 0, 1); return Math.hypot(px - (ax + abx * t), pz - (az + abz * t)); };
  for (const [a, b] of links) roads.push([TOWNS[a].x, TOWNS[a].z, TOWNS[b].x, TOWNS[b].z]);
  const cG = new THREE.Color(), cT = new THREE.Color();
  for (let i = 0; i < n; i++) {
    const x = pos.getX(i), z = pos.getZ(i), h = groundH(x, z);
    pos.setY(i, h);
    const r = Math.hypot(x, z);
    const slope = slopeAt(x, z);
    const nz = fbm(x / 30 + 3, z / 30 + 9, 3), nz2 = fbm(x / 9, z / 9, 2);
    cG.setRGB(0.30 + nz * 0.07 + nz2 * 0.03, 0.43 + nz * 0.09, 0.19 + nz * 0.04); // grass
    if (nz > 0.28) cG.lerp(cT.setRGB(0.50, 0.46, 0.22), 0.5); // dry patches
    if (h < 1.6) cG.lerp(cT.setRGB(0.74, 0.67, 0.50), clamp((1.6 - h) / 1.4, 0, 1)); // sand
    if (h < 0) cG.lerp(cT.setRGB(0.42, 0.38, 0.30), clamp(-h / 2, 0, 1));
    if (slope > 0.55) cG.lerp(cT.setRGB(0.42, 0.40, 0.37), clamp((slope - 0.55) * 1.6, 0, 1)); // rock
    let rd = 99; for (const q of roads) rd = Math.min(rd, segDist(x, z, q[0], q[1], q[2], q[3]));
    if (rd < 3.2 && h > 1) cG.lerp(cT.setRGB(0.36, 0.34, 0.32), smooth(3.2, 1.8, rd) * 0.9);
    for (const t of TOWNS) { const dd = Math.hypot(x - t.x, z - t.z); if (dd < t.r * 0.8) cG.lerp(cT.setRGB(0.47, 0.44, 0.38), smooth(t.r * 0.8, t.r * 0.35, dd) * 0.65); }
    col[i * 3] = cG.r; col[i * 3 + 1] = cG.g; col[i * 3 + 2] = cG.b;
    uv.setXY(i, (x + WORLD / 2) / WORLD, (z + WORLD / 2) / WORLD);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.computeVertexNormals();
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, map: texGround, roughness: 0.95, metalness: 0 });
  const m = new THREE.Mesh(geo, mat); m.receiveShadow = true; scene.add(m);
  const water = new THREE.Mesh(new THREE.PlaneGeometry(3000, 3000), new THREE.MeshStandardMaterial({ color: 0x1f5d7a, roughness: 0.18, metalness: 0.2, transparent: true, opacity: 0.88 }));
  water.rotation.x = -Math.PI / 2; water.position.y = 0; scene.add(water);
  return m;
})();

/* ================= world population ================= */
const M4 = new THREE.Matrix4(), Qt = new THREE.Quaternion(), V3 = new THREE.Vector3(), S3 = new THREE.Vector3(), EUL = new THREE.Euler();
function mkInst(geo, mat, max) { const m = new THREE.InstancedMesh(geo, mat, max); m.count = 0; m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false; scene.add(m); return m; }
function addInst(im, x, y, z, sx, sy, sz, ry, color, rx) {
  EUL.set(rx || 0, ry || 0, 0); Qt.setFromEuler(EUL); V3.set(x, y, z); S3.set(sx, sy, sz); M4.compose(V3, Qt, S3);
  const i = im.count++; im.setMatrixAt(i, M4); if (color !== undefined) im.setColorAt(i, new THREE.Color(color)); return i;
}
const boxG = new THREE.BoxGeometry(1, 1, 1);
const iWall = mkInst(boxG, new THREE.MeshStandardMaterial({ map: texWall, roughness: 0.92 }), 2500);
const iFloor = mkInst(boxG, new THREE.MeshStandardMaterial({ map: texConcrete, roughness: 0.95 }), 200);
const iRoof = mkInst(boxG, new THREE.MeshStandardMaterial({ map: texRoof, roughness: 0.85 }), 200);
const iGlass = mkInst(boxG, new THREE.MeshStandardMaterial({ color: 0x24323f, roughness: 0.1, metalness: 0.6 }), 800);
const iCrate = mkInst(boxG, new THREE.MeshStandardMaterial({ map: texMetal, roughness: 0.7 }), 800);
iGlass.castShadow = false;
const iTrim = mkInst(boxG, new THREE.MeshStandardMaterial({ roughness: 0.8 }), 1200);
const roofIdx = [];
const buildingDefs = {
  village: { cols: ['#d9c9a8', '#e6dccb', '#c8b79a', '#cfcfc6'], roof: ['#8a3f2e', '#6e4a38', '#7a5a45'], n: 8, size: [[8, 7], [10, 8], [7, 6]] },
  port: { cols: ['#9fa6aa', '#b4b4aa', '#8f9aa0'], roof: ['#4f5a63', '#6b4a3a', '#46525a'], n: 7, size: [[16, 10], [12, 9], [9, 7]] },
  factory: { cols: ['#a0a0a0', '#8d8f90', '#b3aea3'], roof: ['#555b60', '#6a6d70'], n: 7, size: [[22, 14], [14, 10], [10, 8]] },
  fort: { cols: ['#8e8a7f', '#a09b8c'], roof: ['#5a5750', '#6c675c'], n: 6, size: [[12, 9], [9, 9], [14, 8]] },
  farm: { cols: ['#b6492f', '#d3c6a3', '#c5b790'], roof: ['#5e4636', '#7a4a3a'], n: 6, size: [[18, 10], [9, 7], [12, 8]] },
  station: { cols: ['#c9c2b0', '#a9aeb2', '#bdbab0'], roof: ['#4b5a66', '#5f4d44'], n: 6, size: [[20, 9], [9, 7], [10, 8]] },
  beach: { cols: ['#eadfc5', '#f0ece0', '#d9ccb0'], roof: ['#3f7d8c', '#a86a4c', '#c0b08a'], n: 7, size: [[9, 8], [8, 7], [11, 8]] },
  quarry: { cols: ['#a89f8c', '#9a9283'], roof: ['#5e564a'], n: 4, size: [[11, 8], [9, 7]] }
};
const lootSpots = []; // {x,z,y,b}
function makeBuilding(cx, cz, w, d, def, doorSide) {
  const x0 = cx - w / 2, x1 = cx + w / 2, z0 = cz - d / 2, z1 = cz + d / 2;
  const gy = groundH(cx, cz); const H = 3.2, T = 0.35;
  const wc = mpick(def.cols);
  addInst(iFloor, cx, gy + 0.08, cz, w + 0.4, 0.3, d + 0.4, 0, 0x9a9a95);
  const door = { ox: 0, oz: 0, ix: 0, iz: 0 };
  const sides = [[x0, z0, x1, z0, 0, -1], [x0, z1, x1, z1, 0, 1], [x0, z0, x0, z1, -1, 0], [x1, z0, x1, z1, 1, 0]];
  sides.forEach((s, si) => {
    const horiz = s[1] === s[3]; const len = horiz ? w : d;
    const mid = horiz ? (s[0] + s[2]) / 2 : (s[1] + s[3]) / 2;
    const seg = (a, b) => { // along axis from a..b
      if (b - a < 0.2) return;
      if (horiz) { addWall(a, b, s[1] - T / 2, s[1] + T / 2, gy, gy + H); addInst(iWall, (a + b) / 2, gy + H / 2 + 0.15, s[1], b - a, H, T, 0, wc); }
      else { addWall(s[0] - T / 2, s[0] + T / 2, a, b, gy, gy + H); addInst(iWall, s[0], gy + H / 2 + 0.15, (a + b) / 2, T, H, b - a, 0, wc); }
    };
    const a0 = horiz ? s[0] : s[1], a1 = horiz ? s[2] : s[3];
    if (si === doorSide || (len > 15 && si === (doorSide ^ 1))) {
      const gap = 1.7, p = mid;
      seg(a0 - T / 2, p - gap / 2); seg(p + gap / 2, a1 + T / 2);
      if (horiz) { addInst(iWall, p, gy + 2.7, s[1], gap, 1.0, T, 0, wc); addWall(p - gap / 2, p + gap / 2, s[1] - T / 2, s[1] + T / 2, gy + 2.4, gy + H); }
      else { addInst(iWall, s[0], gy + 2.7, p, T, 1.0, gap, 0, wc); addWall(s[0] - T / 2, s[0] + T / 2, p - gap / 2, p + gap / 2, gy + 2.4, gy + H); }
      if (si === doorSide) { if (horiz) { addInst(iTrim, p - gap / 2 - 0.05, gy + 1.25, s[1], 0.1, 2.5, T + 0.05, 0, 0x4a3a2c); addInst(iTrim, p + gap / 2 + 0.05, gy + 1.25, s[1], 0.1, 2.5, T + 0.05, 0, 0x4a3a2c); addInst(iTrim, p - gap / 2 + 0.1, gy + 1.2, s[1] + s[5] * 0.5, 0.06, 2.3, 0.85, 0.5, 0x6a4a30); addInst(iFloor, p, gy + 0.1, s[1] + s[5] * 1.1, 2.2, 0.2, 1.1, 0, 0x8d8a82); } else { addInst(iTrim, s[0], gy + 1.25, p - gap / 2 - 0.05, T + 0.05, 2.5, 0.1, 0, 0x4a3a2c); addInst(iTrim, s[0], gy + 1.25, p + gap / 2 + 0.05, T + 0.05, 2.5, 0.1, 0, 0x4a3a2c); addInst(iTrim, s[0] + s[4] * 0.5, gy + 1.2, p - gap / 2 + 0.1, 0.85, 2.3, 0.06, 0.5, 0x6a4a30); addInst(iFloor, s[0] + s[4] * 1.1, gy + 0.1, p, 1.1, 0.2, 2.2, 0, 0x8d8a82); } }
      if (si === doorSide) { door.ox = horiz ? p : s[0] + s[4] * 2.0; door.oz = horiz ? s[1] + s[5] * 2.0 : p; door.ix = horiz ? p : s[0] - s[4] * 1.8; door.iz = horiz ? s[1] - s[5] * 1.8 : p; }
    } else {
      seg(a0 - T / 2, a1 + T / 2);
      // windows
      const nW = Math.max(1, Math.floor(len / 4));
      for (let k = 0; k < nW; k++) {
        const p = a0 + (k + 0.5) * len / nW;
        if (horiz) { addInst(iTrim, p, gy + 1.7, s[1], 1.55, 1.25, T + 0.03, 0, 0xe8e2d4); addInst(iGlass, p, gy + 1.7, s[1] + s[5] * 0.02, 1.3, 1.0, T + 0.06, 0); }
        else { addInst(iTrim, s[0], gy + 1.7, p, T + 0.03, 1.25, 1.55, 0, 0xe8e2d4); addInst(iGlass, s[0] + s[4] * 0.02, gy + 1.7, p, T + 0.06, 1.0, 1.3, 0); }
      }
    }
  });
  // roof
  const ri = addInst(iRoof, cx, gy + H + 0.4, cz, w + 1.2, 0.35, d + 1.2, 0, mpick(def.roof));
  const b = { x0: x0 - 0.2, x1: x1 + 0.2, z0: z0 - 0.2, z1: z1 + 0.2, doors: [door], ri, rx: cx, ry: gy + H + 0.4, rz: cz, rw: w + 1.2, rd: d + 1.2, gy };
  buildings.push(b);
  // interior crates + loot spots
  const nl = 2 + ((mr() * 3) | 0);
  for (let k = 0; k < nl; k++) {
    const lx = mrand(x0 + 1.2, x1 - 1.2), lz = mrand(z0 + 1.2, z1 - 1.2);
    lootSpots.push({ x: lx, z: lz, y: gy + 0.25, b });
    if (k === 0) addInst(iCrate, lx + 1, gy + 0.55, lz + 0.4, 1.0, 0.9, 0.9, mrand(0, 3), 0x7a6a4f);
  }
  return b;
}
function overlaps(list, x0, x1, z0, z1, pad) { for (const b of list) if (x0 < b.x1 + pad && x1 > b.x0 - pad && z0 < b.z1 + pad && z1 > b.z0 - pad) return true; return false; }
(function genTowns() {
  for (const t of TOWNS) {
    const def = buildingDefs[t.kind]; let tries = 0, n = 0;
    while (n < def.n && tries++ < 200) {
      const sz = mpick(def.size); const a = mr() * TAU, rr = Math.sqrt(mr()) * (t.r - 12);
      const cx = t.x + Math.cos(a) * rr, cz = t.z + Math.sin(a) * rr; const w = sz[0], d = sz[1];
      if (overlaps(buildings, cx - w / 2, cx + w / 2, cz - d / 2, cz + d / 2, 5)) continue;
      if (groundH(cx, cz) < 0.8 || Math.hypot(cx, cz) > 455) continue;
      const side = ((Math.atan2(t.z - cz, t.x - cx) > 0) ? 1 : 0); // door faces the town centre roughly
      makeBuilding(cx, cz, w, d, def, mr() < 0.5 ? side : (mr() < 0.5 ? 0 : 1)); n++;
    }
  }
  // lone houses
  for (let i = 0, tries = 0; i < 12 && tries < 300; tries++) {
    const a = mr() * TAU, rr = mrand(60, 400), cx = Math.cos(a) * rr, cz = Math.sin(a) * rr;
    if (groundH(cx, cz) < 1.2 || slopeAt(cx, cz) > 0.25) continue;
    if (TOWNS.some(t => Math.hypot(cx - t.x, cz - t.z) < t.r + 20)) continue;
    if (overlaps(buildings, cx - 6, cx + 6, cz - 5, cz + 5, 6)) continue;
    makeBuilding(cx, cz, 9, 7, buildingDefs.village, mr() < 0.5 ? 0 : 1); i++;
  }
  // flat concrete walls / cover in towns
  for (const t of TOWNS) for (let i = 0; i < 6; i++) {
    const a = mr() * TAU, rr = mrand(8, t.r), x = t.x + Math.cos(a) * rr, z = t.z + Math.sin(a) * rr;
    if (overlaps(buildings, x - 3, x + 3, z - 3, z + 3, 3) || groundH(x, z) < 0.8) continue;
    const g = groundH(x, z), alongX = mr() < 0.5, L = mrand(3, 6);
    if (alongX) { addWall(x - L / 2, x + L / 2, z - 0.3, z + 0.3, g, g + 1.5); addInst(iWall, x, g + 0.75, z, L, 1.5, 0.6, 0, 0x8d8a82); }
    else { addWall(x - 0.3, x + 0.3, z - L / 2, z + L / 2, g, g + 1.5); addInst(iWall, x, g + 0.75, z, 0.6, 1.5, L, 0, 0x8d8a82); }
  }
  iWall.instanceMatrix.needsUpdate = true; if (iWall.instanceColor) iWall.instanceColor.needsUpdate = true;
  for (const im of [iFloor, iRoof, iGlass, iCrate, iTrim]) { im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; }
})();

function setRoofVisible(b, vis) {
  const s = vis ? 1 : 0.0001;
  EUL.set(0, 0, 0); Qt.setFromEuler(EUL); V3.set(b.rx, b.ry, b.rz); S3.set(b.rw * s, 0.35 * s, b.rd * s); M4.compose(V3, Qt, S3);
  iRoof.setMatrixAt(b.ri, M4); iRoof.instanceMatrix.needsUpdate = true;
}

// trees, rocks, bushes
(function genNature() {
  const trunkG = new THREE.CylinderGeometry(0.22, 0.32, 5, 7); trunkG.translate(0, 2.5, 0);
  const coneG = new THREE.ConeGeometry(2.1, 4.2, 8); coneG.translate(0, 0, 0);
  const blobG = new THREE.IcosahedronGeometry(2.4, 1);
  const rockG = new THREE.IcosahedronGeometry(1, 1);
  const bushG = new THREE.IcosahedronGeometry(0.8, 1);
  const mTrunk = new THREE.MeshStandardMaterial({ map: texBark, roughness: 1 });
  const mLeaf = new THREE.MeshStandardMaterial({ map: texLeaf, roughness: 0.9, flatShading: true });
  const mRock = new THREE.MeshStandardMaterial({ map: texConcrete, roughness: 1, flatShading: true });
  const iT = mkInst(trunkG, mTrunk, 900), iC1 = mkInst(coneG, mLeaf, 900), iC2 = mkInst(coneG, mLeaf, 900), iB = mkInst(blobG, mLeaf, 400);
  const iR = mkInst(rockG, mRock, 200), iBush = mkInst(bushG, mLeaf, 500); iBush.castShadow = false;
  let nt = 0;
  for (let tries = 0; tries < 6000 && nt < 850; tries++) {
    const x = mrand(-470, 470), z = mrand(-470, 470);
    const g = groundH(x, z); if (g < 1.8 || Math.hypot(x, z) > 460) continue;
    if (fbm(x / 60 + 7, z / 60 - 3, 3) < -0.05 && mr() < 0.85) continue;
    if (slopeAt(x, z) > 0.7) continue;
    if (TOWNS.some(t => Math.hypot(x - t.x, z - t.z) < t.r * 0.55 + 4 * mr())) continue;
    if (overlaps(buildings, x - 2, x + 2, z - 2, z + 2, 4)) continue;
    const s = mrand(0.8, 1.5), tone = new THREE.Color().setHSL(mrand(0.22, 0.31), mrand(0.3, 0.5), mrand(0.22, 0.34));
    if (mr() < 0.72) { addInst(iT, x, g, z, s, s * 0.9, s, 0); addInst(iC1, x, g + 3.3 * s, z, s * 1.2, s * 1.3, s * 1.2, mr() * 6, tone); addInst(iC2, x, g + 5.2 * s, z, s * 0.85, s, s * 0.85, mr() * 6, tone); }
    else { addInst(iT, x, g, z, s, s * 0.8, s, 0); addInst(iB, x, g + 5.0 * s, z, s * 1.2, s * 0.9, s * 1.2, mr() * 6, tone); }
    addCirc(x, z, 0.4 * s, g, g + 5); nt++;
  }
  let nr = 0;
  for (let tries = 0; tries < 3000 && nr < 150; tries++) {
    const x = mrand(-470, 470), z = mrand(-470, 470), g = groundH(x, z);
    if (g < 0.4 || Math.hypot(x, z) > 470 || overlaps(buildings, x - 3, x + 3, z - 3, z + 3, 3)) continue;
    const s = mrand(0.8, 2.6); const gv = mrand(0.4, 0.6);
    addInst(iR, x, g + s * 0.35, z, s * mrand(1, 1.5), s * mrand(0.6, 1), s * mrand(1, 1.4), mr() * 6, new THREE.Color(gv, gv * 0.97, gv * 0.92));
    addCirc(x, z, s * 0.95, g, g + s); nr++;
  }
  for (let tries = 0, nb = 0; tries < 3000 && nb < 420; tries++) {
    const x = mrand(-460, 460), z = mrand(-460, 460), g = groundH(x, z); if (g < 1.5) continue;
    addInst(iBush, x, g + 0.35, z, mrand(0.8, 1.5), mrand(0.6, 1), mrand(0.8, 1.5), mr() * 6, new THREE.Color().setHSL(mrand(0.2, 0.3), 0.4, mrand(0.2, 0.3))); nb++;
  }
  const iGr = mkInst(new THREE.ConeGeometry(0.09, 0.6, 4), new THREE.MeshStandardMaterial({ roughness: 1 }), 11000); iGr.castShadow = false; iGr.receiveShadow = false;
  for (let tries = 0, ng = 0; tries < 9000 && ng < 3600; tries++) {
    const x = mrand(-440, 440), z = mrand(-440, 440), g = groundH(x, z); if (g < 1.8 || slopeAt(x, z) > 0.5) continue;
    if (overlaps(buildings, x - 1, x + 1, z - 1, z + 1, 1)) continue;
    const c = new THREE.Color().setHSL(mrand(0.17, 0.27), mrand(0.35, 0.55), mrand(0.26, 0.4));
    for (let k = 0; k < 3; k++) addInst(iGr, x + mrand(-0.35, 0.35), g + 0.25, z + mrand(-0.35, 0.35), mrand(0.8, 1.4), mrand(0.7, 1.5), mrand(0.8, 1.4), mr() * 6, c, mrand(-0.3, 0.3));
    ng++;
  }
  for (const im of [iT, iC1, iC2, iB, iR, iBush, iGr]) { im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; }
})();

/* ================= weapons ================= */
const WEAPONS = {
  pistol: { n: 'جارد-٩', ammo: 'light', dmg: 24, rate: 0.16, mag: 15, reload: 1.5, spread: 1.6, range: 90, pellets: 1, auto: false, recoil: 0.012, tier: 1, snd: 1.3 },
  smg: { n: 'دبور-٣٠', ammo: 'light', dmg: 17, rate: 0.065, mag: 30, reload: 1.9, spread: 2.6, range: 80, pellets: 1, auto: true, recoil: 0.008, tier: 2, snd: 1.2 },
  ar1: { n: 'فهد-١٦', ammo: 'rifle', dmg: 26, rate: 0.088, mag: 30, reload: 2.3, spread: 1.8, range: 190, pellets: 1, auto: true, recoil: 0.010, tier: 4, snd: 0.9 },
  ar2: { n: 'كاسر-٤٧', ammo: 'rifle', dmg: 34, rate: 0.105, mag: 30, reload: 2.6, spread: 2.2, range: 175, pellets: 1, auto: true, recoil: 0.015, tier: 4, snd: 0.8 },
  shotgun: { n: 'قاصف', ammo: 'shell', dmg: 12, rate: 0.85, mag: 5, reload: 2.6, spread: 7, range: 45, pellets: 8, auto: false, recoil: 0.05, tier: 3, snd: 0.6 },
  sniper: { n: 'نسر-٩٨', ammo: 'rifle', dmg: 95, rate: 1.5, mag: 5, reload: 3.2, spread: 0.2, range: 400, pellets: 1, auto: false, recoil: 0.06, tier: 5, snd: 0.5 }
};
const ZOOMS = { pistol: [[52, 'نقطة']], smg: [[50, 'نقطة']], shotgun: [[55, 'نقطة']], ar1: [[50, 'نقطة'], [36, '×٢'], [20, '×٤']], ar2: [[50, 'نقطة'], [36, '×٢'], [20, '×٤']], sniper: [[20, '×٤'], [10, '×٨']] };
const AMMO_N = { light: 'خفيفة', rifle: 'بنادق', shell: 'خرطوش' };
/* ===== baked geometry helpers (vertex-coloured, merged => few draw calls) ===== */
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color();
const matCache = new Map();
function stdMat(color, rough = 0.85, metal = 0, map) { const k = color + '_' + rough + '_' + (map ? 'm' : ''); if (!matCache.has(k)) matCache.set(k, new THREE.MeshStandardMaterial(Object.assign({ color, roughness: rough, metalness: metal }, map ? { map } : {}))); return matCache.get(k); }
function bake(geo, color, p = [0, 0, 0], r = [0, 0, 0], s = [1, 1, 1], o = {}) {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  _e.set(r[0], r[1], r[2]); _q.setFromEuler(_e); _p.set(p[0], p[1], p[2]); _s.set(s[0], s[1], s[2]); _m.compose(_p, _q, _s); g.applyMatrix4(_m);
  const pos = g.attributes.position, nor = g.attributes.normal, n = pos.count, col = new Float32Array(n * 3);
  const c2 = o.camo ? new THREE.Color(o.camo[0]) : null, c3 = o.camo ? new THREE.Color(o.camo[1]) : null, cs = o.camoS || 7;
  for (let i = 0; i < n; i++) {
    _c.set(color);
    if (o.camo) { const nz = fbm(pos.getX(i) * cs + 3.1 + (o.seed || 0), pos.getY(i) * cs + pos.getZ(i) * cs * 0.8, 2); if (nz > 0.05) _c.lerp(c2, smooth(0.05, 0.22, nz)); if (nz < -0.18) _c.lerp(c3, smooth(-0.18, -0.34, nz)); }
    const ny = nor.getY(i); let k = 0.9 + 0.1 * vnoise(pos.getX(i) * 40, pos.getY(i) * 40 + pos.getZ(i) * 31) ; if (ny < -0.2) k *= 0.78 + 0.22 * (1 + ny); if (o.fold) k *= 1 - 0.07 * Math.max(0, Math.sin(pos.getY(i) * o.fold));
    col[i * 3] = _c.r * k; col[i * 3 + 1] = _c.g * k; col[i * 3 + 2] = _c.b * k;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); if (g.attributes.uv) g.deleteAttribute('uv'); return g;
}
function mergeG(list) {
  let n = 0; for (const g of list) n += g.attributes.position.count;
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3); let o = 0;
  for (const g of list) { pos.set(g.attributes.position.array, o * 3); nor.set(g.attributes.normal.array, o * 3); col.set(g.attributes.color.array, o * 3); o += g.attributes.position.count; }
  const m = new THREE.BufferGeometry(); m.setAttribute('position', new THREE.BufferAttribute(pos, 3)); m.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); m.setAttribute('color', new THREE.BufferAttribute(col, 3)); return m;
}
const vcMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, metalness: 0.05 });
const vcMetal = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.65 });
const SPH = (r, w = 14, h = 10) => new THREE.SphereGeometry(r, w, h);
const CAP = (r, l, a = 6, b = 12) => new THREE.CapsuleGeometry(r, l, a, b);
const CYL = (r1, r2, l, s = 12) => new THREE.CylinderGeometry(r1, r2, l, s, 1);
const BX = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const R90 = Math.PI / 2;

/* ================= guns ================= */
const gunGeoCache = {};
function gunGeo(type) {
  if (gunGeoCache[type]) return gunGeoCache[type];
  const L = [], M = 0x2b2e31, D = 0x15171a, W = 0x6a4a30, add = (g, c, p, r, s) => L.push(bake(g, c, p, r, s));
  const body = (len, z0) => add(BX(0.058, 0.085, len), M, [0, 0, z0]);
  const bar = (r, len, z) => add(CYL(r, r, len, 10), D, [0, 0.012, z], [R90, 0, 0]);
  if (type === 'pistol') { add(BX(0.045, 0.06, 0.2), M, [0, 0.01, 0.08]); add(BX(0.04, 0.11, 0.055), D, [0, -0.07, 0.01], [0.2, 0, 0]); bar(0.013, 0.06, 0.2); }
  else if (type === 'smg') { body(0.36, 0.1); add(BX(0.036, 0.2, 0.05), D, [0, -0.14, 0.12]); add(BX(0.04, 0.1, 0.055), D, [0, -0.08, -0.04], [0.2, 0, 0]); bar(0.013, 0.2, 0.4); add(BX(0.035, 0.05, 0.2), D, [0, 0, -0.2]); add(BX(0.02, 0.025, 0.06), D, [0, 0.055, 0.2]); }
  else if (type === 'shotgun') { add(BX(0.05, 0.075, 0.38), W, [0, 0, -0.04]); bar(0.02, 0.8, 0.4); add(CYL(0.026, 0.026, 0.4, 10), M, [0, -0.03, 0.3], [R90, 0, 0]); add(BX(0.05, 0.1, 0.2), W, [0, -0.04, -0.3], [0.15, 0, 0]); }
  else if (type === 'sniper') { body(0.7, 0.1); bar(0.013, 0.7, 0.75); add(CYL(0.026, 0.026, 0.3, 12), D, [0, 0.1, 0.1], [R90, 0, 0]); add(CYL(0.034, 0.034, 0.05, 12), D, [0, 0.1, 0.27], [R90, 0, 0]); add(BX(0.048, 0.11, 0.3), W, [0, -0.03, -0.35], [0.1, 0, 0]); add(BX(0.036, 0.11, 0.05), D, [0, -0.1, 0.02], [0.2, 0, 0]); add(BX(0.02, 0.04, 0.4), M, [0.03, -0.06, 0.2]); }
  else { const c = type === 'ar2' ? W : M; body(0.5, 0.12); add(BX(0.052, 0.07, 0.3), c, [0, 0, 0.5]); bar(0.013, 0.25, 0.82); add(BX(0.05, 0.13, 0.065), D, [0, -0.11, 0.22], [type === 'ar2' ? 0.45 : 0.1, 0, 0]); add(BX(0.04, 0.1, 0.055), D, [0, -0.08, -0.02], [0.2, 0, 0]); add(BX(0.052, 0.09, 0.3), c, [0, -0.015, -0.33], [0.05, 0, 0]); add(BX(0.03, 0.035, 0.12), D, [0, 0.062, 0.15]); add(BX(0.014, 0.035, 0.02), D, [0, 0.06, 0.74]); }
  return gunGeoCache[type] = mergeG(L);
}
function mkGun(type) {
  const g = new THREE.Group(); const m = new THREE.Mesh(gunGeo(type), vcMetal); g.add(m);
  g.userData.muzzle = type === 'pistol' ? 0.24 : type === 'smg' ? 0.5 : type === 'shotgun' ? 0.8 : type === 'sniper' ? 1.1 : 0.96; return g;
}

/* ================= humans ================= */
const SKINS = [0xe8b896, 0xd0956f, 0x8d5a3b, 0xf3cdb0, 0x6b4430, 0xc99872];
const HAIRC = [0x1b1410, 0x3a2a1c, 0x6b4a2a, 0x111111, 0x8a6a35, 0x2a1d15, 0x5a2a1a];
const TOPC = [0xd9d6cf, 0x3d4a5c, 0x6a3a34, 0x4b5a42, 0x1f2124, 0x8a7a5a, 0x7a8896, 0xb89a4a, 0x2f4a4a];
const PANTC = [0x34445e, 0x2b3a54, 0x4a4d3a, 0x1f2124, 0x5a5444, 0x3c3f46];
const LOOKS = {
  11: { f: 1, skin: 0xe8b896, hair: 0x3a2418, hs: 'bob', top: 'tank', topC: 0xe6e2da, bot: 'shorts', botC: 0x5a5d60, sock: 1, shoe: 'sneaker' },
  27: { f: 0, skin: 0xd0956f, hair: 0x1b1410, hs: 'hood', top: 'hoodie', topC: 0x3d4a5c, bot: 'jeans', botC: 0x34445e, shoe: 'boot' },
  53: { f: 1, skin: 0xc99872, hair: 0x2a1d15, hs: 'pony', top: 'jacket', topC: 0x2c2f33, bot: 'jeans', botC: 0x2b3a54, shoe: 'boot' },
  81: { f: 0, skin: 0x6b4430, hair: 0x111111, hs: 'afro', top: 'shirt', topC: 0xd9d6cf, bot: 'cargo', botC: 0x4a4d3a, shoe: 'boot' }
};
function lookFor(seed) {
  if (LOOKS[seed]) return LOOKS[seed];
  const r = mulberry(seed * 13 + 5), pk = (a) => a[(r() * a.length) | 0], f = r() < 0.38 ? 1 : 0;
  return { f, skin: pk(SKINS), hair: pk(HAIRC), hs: pk(f ? ['bob', 'pony', 'long', 'short', 'hood'] : ['short', 'buzz', 'afro', 'short', 'hood', 'buzz']), top: pk(['tshirt', 'tshirt', 'hoodie', 'jacket', 'shirt', 'tank']), topC: pk(TOPC), bot: pk(['jeans', 'jeans', 'cargo', 'cargo', 'shorts']), botC: pk(PANTC), sock: r() < 0.3 ? 1 : 0, shoe: pk(['boot', 'boot', 'sneaker']) };
}
const humanGeoCache = new Map();
function humanGeos(seed) {
  if (humanGeoCache.has(seed)) return humanGeoCache.get(seed);
  const lk = lookFor(seed), f = lk.f, skin = lk.skin, hair = lk.hair, G = {};
  const cs = (seed * 7) % 23; const tO = { fold: 55, seed: cs }, pO = { fold: 70, seed: cs + 4 };
  const topC = lk.topC, botC = lk.botC, longSl = lk.top === 'hoodie' || lk.top === 'jacket' || lk.top === 'shirt';
  const darker = (c, k) => new THREE.Color(c).multiplyScalar(k).getHex();
  const W = f ? 0.9 : 1.0, SH = f ? 0.205 : 0.225; G.shx = SH;
  // pelvis + legs top
  { const L = []; const pc = lk.bot === 'shorts' ? botC : botC;
    L.push(bake(SPH(0.15, 18, 12), pc, [0, 0.95, 0], [0, 0, 0], [(f ? 1.3 : 1.18), 0.82, 0.86], pO));
    L.push(bake(CYL(0.158, 0.17, 0.05, 18), darker(botC, 0.55), [0, 1.03, 0], [0, 0, 0], [(f ? 1.18 : 1.08), 1, 0.8]));
    L.push(bake(BX(0.045, 0.035, 0.012), 0x9a8a60, [0, 1.03, 0.138])); G.pelvis = mergeG(L); }
  // torso
  { const L = [];
    const trunk = lk.top === 'tank' ? topC : topC;
    // chest
    L.push(bake(SPH(0.15, 20, 14), trunk, [0, 1.34, 0], [0, 0, 0], [1.22 * W + (f ? 0 : 0.1), 1.12, 0.82], tO));
    // abdomen/waist
    L.push(bake(CYL(0.135 * W + 0.012, f ? 0.108 : 0.125, 0.24, 18), trunk, [0, 1.17, 0], [0, 0, 0], [1.12, 1, 0.78], tO));
    if (f) for (const sx of [-1, 1]) L.push(bake(SPH(0.062, 12, 9), trunk, [0.062 * sx, 1.32, 0.095], [0, 0, 0], [1, 1, 0.9], tO));
    // shoulders (skin for tank, else cloth)
    for (const sx of [-1, 1]) L.push(bake(SPH(0.07, 12, 9), lk.top === 'tank' ? skin : trunk, [(SH - 0.01) * sx, 1.455, 0], [0, 0, 0], [1, 0.95, 1], tO));
    if (lk.top === 'tank') { L.push(bake(CYL(0.15 * W + 0.02, 0.15 * W + 0.02, 0.05, 18), skin, [0, 1.48, 0], [0, 0, 0], [1.1, 1, 0.78])); for (const sx of [-1, 1]) L.push(bake(BX(0.045, 0.1, 0.17), trunk, [0.085 * sx, 1.45, 0.0])); }
    // belt
    L.push(bake(CYL(0.13, 0.13, 0.035, 18), 0x3a2a1c, [0, 1.07, 0], [0, 0, 0], [1.1 * W + (f ? 0 : 0.05), 1, 0.8])); L.push(bake(BX(0.04, 0.03, 0.01), 0xb8a060, [0, 1.07, 0.1 * 0.9 + 0.012]));
    // collar / hood / jacket details
    if (lk.top === 'hoodie') { L.push(bake(SPH(0.1, 12, 9), darker(topC, 0.9), [0, 1.52, -0.07], [0, 0, 0], [1.25, 0.7, 0.8])); L.push(bake(CYL(0.095, 0.105, 0.07, 14), darker(topC, 0.85), [0, 1.51, 0.0])); L.push(bake(BX(0.22, 0.07, 0.03), darker(topC, 0.85), [0, 1.0, 0.1])); }
    else if (lk.top === 'jacket') { for (const sx of [-1, 1]) L.push(bake(BX(0.06, 0.09, 0.04), darker(topC, 1.2), [0.045 * sx, 1.5, 0.08], [0, 0, 0.5 * sx])); L.push(bake(CYL(0.095, 0.105, 0.07, 14), darker(topC, 1.15), [0, 1.52, 0.0])); L.push(bake(BX(0.012, 0.5, 0.01), 0x1a1a1a, [0, 1.25, 0.125])); L.push(bake(BX(0.05, 0.002, 0.01), 0x1a1a1a, [0, 1.3, 0.125])); }
    else if (lk.top === 'shirt') { L.push(bake(CYL(0.092, 0.1, 0.045, 14), topC, [0, 1.52, 0.0])); for (let i = 0; i < 5; i++) L.push(bake(SPH(0.008, 5, 4), 0x888888, [0, 1.42 - i * 0.075, 0.122])); L.push(bake(BX(0.025, 0.2, 0.01), 0x1f2124, [0, 1.25, 0.128])); }
    else L.push(bake(CYL(0.058, 0.066, 0.1, 12), skin, [0, 1.53, 0.0]));
    if (lk.top !== 'tank' && lk.top !== 'shirt') L.push(bake(CYL(0.058, 0.066, 0.06, 12), skin, [0, 1.565, 0.0]));
    G.torso = mergeG(L); }
  // head
  { const L = []; const hr = f ? 0.098 : 0.105;
    L.push(bake(SPH(hr, 22, 16), skin, [0, 1.655, 0.005], [0, 0, 0], [0.9, 1.14, 1.0]));
    L.push(bake(SPH(hr * 0.72, 14, 10), skin, [0, 1.6, 0.03], [0, 0, 0], [f ? 0.95 : 1.05, 0.85, 1.0])); // jaw
    L.push(bake(SPH(0.019, 8, 6), skin, [0, 1.632, 0.1], [0, 0, 0], [0.9, 1.2, 1.1])); // nose
    L.push(bake(SPH(0.012, 6, 5), darker(skin, 0.8), [0.014, 1.622, 0.095])); L.push(bake(SPH(0.012, 6, 5), darker(skin, 0.8), [-0.014, 1.622, 0.095]));
    for (const sx of [-1, 1]) {
      L.push(bake(SPH(0.025, 8, 6), skin, [0.093 * sx, 1.648, 0.0], [0, 0, 0], [0.5, 1.1, 0.8]));
      L.push(bake(SPH(0.0165, 8, 6), 0xf2eee8, [0.036 * sx, 1.66, 0.088], [0, 0, 0], [1.25, 0.8, 0.5])); L.push(bake(SPH(0.0095, 8, 6), f ? 0x4a3020 : 0x20140c, [0.036 * sx, 1.66, 0.094], [0, 0, 0], [1, 1, 0.6]));
      L.push(bake(CAP(0.0055, 0.034, 2, 4), darker(hair, 0.9), [0.037 * sx, 1.69, 0.092], [0, 0, R90 + 0.12 * sx], [1, 1, 0.6]));
      L.push(bake(SPH(0.02, 8, 6), darker(skin, 0.93), [0.036 * sx, 1.655, 0.082], [0, 0, 0], [1.2, 0.5, 0.4]));
    }
    L.push(bake(CAP(0.0075, 0.03, 2, 4), f ? 0xb04a50 : 0x9a5a50, [0, 1.585, 0.095], [0, 0, R90], [1, 1, 0.6]));
    // hair
    const hs = lk.hs, hc = (g, p, r, s) => L.push(bake(g, hair, p, r, s));
    if (hs === 'short') hc(SPH(0.111, 18, 10, 0, TAU, 0, Math.PI * 0.58), [0, 1.672, -0.006], [-0.1, 0, 0], [0.94, 1.1, 1.04]);
    else if (hs === 'buzz') hc(SPH(0.108, 16, 9, 0, TAU, 0, Math.PI * 0.52), [0, 1.67, -0.003], [-0.05, 0, 0], [0.92, 1.1, 1.02]);
    else if (hs === 'bob') { hc(SPH(0.112, 18, 10, 0, TAU, 0, Math.PI * 0.6), [0, 1.674, -0.006], [-0.1, 0, 0], [0.97, 1.1, 1.07]); hc(CYL(0.112, 0.105, 0.16, 18), [0, 1.6, -0.025], [0, 0, 0], [0.98, 1, 1.0]); for (const sx of [-1, 1]) hc(CAP(0.02, 0.1, 4, 8), [0.09 * sx, 1.64, 0.03], [0, 0, 0.1 * sx]); }
    else if (hs === 'pony') { hc(SPH(0.111, 18, 10, 0, TAU, 0, Math.PI * 0.62), [0, 1.672, -0.006], [-0.1, 0, 0], [0.95, 1.1, 1.06]); hc(SPH(0.04, 10, 8), [0, 1.66, -0.125]); hc(CAP(0.028, 0.2, 4, 8), [0, 1.53, -0.15], [0.18, 0, 0]); L.push(bake(CYL(0.03, 0.03, 0.02, 8), 0xaa3a3a, [0, 1.655, -0.118], [R90, 0, 0])); }
    else if (hs === 'long') { hc(SPH(0.112, 18, 10, 0, TAU, 0, Math.PI * 0.62), [0, 1.672, -0.006], [-0.1, 0, 0], [0.97, 1.1, 1.07]); hc(CAP(0.095, 0.2, 6, 12), [0, 1.52, -0.07], [0.05, 0, 0], [1.05, 1, 0.55]); }
    else if (hs === 'afro') { hc(SPH(0.15, 14, 10), [0, 1.7, -0.015], [0, 0, 0], [1.0, 0.95, 1.0]); for (let i = 0; i < 9; i++) { const a = i / 9 * TAU; hc(SPH(0.05, 6, 5), [Math.cos(a) * 0.12, 1.7 + Math.sin(i * 2.3) * 0.05, -0.015 + Math.sin(a) * 0.11]); } }
    else if (hs === 'hood') { L.push(bake(SPH(0.128, 18, 12, 0, TAU, 0, Math.PI * 0.74), darker(topC, 0.9), [0, 1.66, -0.01], [-0.18, 0, 0], [1.0, 1.1, 1.1])); }
    if (hs === 'hood' && lk.top !== 'hoodie') { /* hooded: keep hair front */ hc(SPH(0.1, 12, 8, 0, TAU, 0, Math.PI * 0.4), [0, 1.705, 0.03], [-0.5, 0, 0]); }
    G.head = mergeG(L);
  }
  // limbs
  const seg = (r1, r2, len, col, o) => bake(CYL(r1, r2, len, 14), col, [0, -len / 2, 0], [0, 0, 0], [1, 1, 1], o);
  const joint = (r, col, o) => bake(SPH(r, 12, 9), col, [0, 0, 0], [0, 0, 0], [1, 1, 1], o);
  { const L = [], sl = (lk.top === 'tank') ? null : topC;
    L.push(seg(0.054, 0.045, 0.27, skin)); L.push(joint(0.054, skin));
    if (sl) { const len = longSl ? 0.27 : 0.15; L.push(bake(CYL(0.062, 0.062 - (longSl ? 0.012 : 0.004), len, 14), sl, [0, -len / 2 + 0.01, 0], [0, 0, 0], [1, 1, 1], tO)); L.push(bake(SPH(0.062, 12, 9), sl, [0, 0.01, 0], [0, 0, 0], [1, 1, 1], tO)); }
    G.upper = mergeG(L); }
  { const L = [], sl = longSl ? topC : null, shy = 0.25;
    L.push(seg(0.044, 0.034, shy, skin)); L.push(joint(0.045, skin));
    if (sl) { L.push(bake(CYL(0.052, 0.046, 0.22, 14), sl, [0, -0.11, 0], [0, 0, 0], [1, 1, 1], tO)); L.push(bake(CYL(0.047, 0.047, 0.025, 14), darker(sl, 0.8), [0, -0.225, 0])); }
    L.push(bake(SPH(0.04, 10, 8), skin, [0, -0.275, 0.006], [0, 0, 0], [1, 1.2, 0.8])); L.push(bake(SPH(0.015, 6, 5), skin, [0.028, -0.262, 0.024]));
    if (!f) L.push(bake(CYL(0.037, 0.037, 0.02, 10), 0x2a2a2a, [0, -0.245, 0]));
    G.fore = mergeG(L); }
  const shorts = lk.bot === 'shorts', cargo = lk.bot === 'cargo';
  { const L = [], len = 0.44; L.push(seg(0.088, 0.064, len, skin)); L.push(joint(0.088, shorts ? skin : botC, pO)); L.push(joint(0.064, skin));
    const cl = shorts ? 0.27 : len; L.push(bake(CYL(0.092, shorts ? 0.082 : 0.07, cl, 16), botC, [0, -cl / 2 + 0.01, 0], [0, 0, 0], [1, 1, 1], pO)); L.push(bake(SPH(0.092, 12, 9), botC, [0, 0.01, 0], [0, 0, 0], [1, 1, 1], pO));
    if (cargo) { L.push(bake(BX(0.03, 0.12, 0.12), darker(botC, 0.85), [-0.085, -0.22, 0.02])); L.push(bake(BX(0.12, 0.05, 0.02), darker(botC, 0.8), [0, -0.1, 0.085])); }
    G.thigh = mergeG(L); }
  { const L = [], len = 0.42; const boot = lk.shoe === 'boot', shc = boot ? 0x1c1a18 : 0xe8e8e8;
    L.push(seg(0.063, 0.046, len, skin)); L.push(joint(0.063, shorts ? skin : botC, pO));
    if (!shorts) { L.push(bake(CYL(0.066, 0.052, 0.3, 14), botC, [0, -0.15, 0], [0, 0, 0], [1, 1, 1], pO)); if (cargo || lk.top === 'jacket') L.push(bake(SPH(0.058, 10, 8), 0x1c1d1f, [0, 0.0, 0.035], [0, 0, 0], [1, 1.35, 0.7])); }
    else if (lk.sock) { L.push(bake(CYL(0.067, 0.052, 0.3, 14), 0x23252a, [0, -0.15, 0])); L.push(bake(CYL(0.068, 0.068, 0.03, 14), 0x23252a, [0, -0.005, 0])); }
    if (boot) { L.push(bake(CYL(0.056, 0.057, 0.13, 12), shc, [0, -0.36, 0])); L.push(bake(CAP(0.052, 0.13, 4, 10), shc, [0, -0.43, 0.065], [R90, 0, 0], [1, 1, 1])); L.push(bake(BX(0.108, 0.022, 0.25), 0x0d0d0d, [0, -0.475, 0.07])); }
    else { L.push(bake(CYL(0.052, 0.054, 0.07, 12), 0xdddddd, [0, -0.385, 0])); L.push(bake(CAP(0.052, 0.12, 4, 10), shc, [0, -0.44, 0.06], [R90, 0, 0], [1, 0.8, 1])); L.push(bake(BX(0.108, 0.022, 0.25), 0xf4f4f0, [0, -0.475, 0.07])); L.push(bake(BX(0.05, 0.01, 0.01), 0x3a6a9a, [0, -0.41, 0.115])); }
    G.shin = mergeG(L); }
  // ===== equipment (separate so it appears only when equipped) =====
  { const L = []; // helmet
    L.push(bake(SPH(0.128, 20, 12, 0, TAU, 0, Math.PI * 0.56), 0xffffff, [0, 1.67, 0.0], [0, 0, 0], [1.0, 1.0, 1.1])); L.push(bake(CYL(0.13, 0.135, 0.016, 20), 0x222426, [0, 1.658, 0.0], [0, 0, 0], [1.0, 1, 1.1]));
    L.push(bake(BX(0.02, 0.08, 0.012), 0x222426, [0.098, 1.615, 0.02], [0, 0, 0.1])); L.push(bake(BX(0.02, 0.08, 0.012), 0x222426, [-0.098, 1.615, 0.02], [0, 0, -0.1])); L.push(bake(BX(0.14, 0.02, 0.012), 0x222426, [0, 1.575, 0.07]));
    L.push(bake(CYL(0.02, 0.02, 0.05, 8), 0x333333, [0, 1.7, 0.1], [R90, 0, 0])); G.helm = mergeG(L); }
  { const L = []; // vest
    L.push(bake(CAP(0.158, 0.17, 8, 16), 0xffffff, [0, 1.31, 0.012], [0, 0, 0], [1.28 * W + (f ? 0 : 0.08), 1, 0.9], { fold: 50 }));
    for (const x of [-0.1, 0, 0.1]) L.push(bake(CAP(0.03, 0.06, 4, 8), 0x2c2f33, [x, 1.2, 0.15], [0, 0, 0], [1.1, 1, 0.7]));
    for (const sx of [-1, 1]) L.push(bake(BX(0.05, 0.1, 0.2), 0x333639, [0.14 * sx, 1.46, 0.0], [0, 0, 0.2 * sx])); L.push(bake(BX(0.12, 0.09, 0.02), 0x2c2f33, [0, 1.38, 0.15]));
    G.vestG = mergeG(L); }
  { const L = []; // backpack
    L.push(bake(CAP(0.13, 0.2, 6, 12), 0xffffff, [0, 1.3, -0.17], [0, 0, 0], [1.1, 1, 0.78], { fold: 40 })); L.push(bake(BX(0.2, 0.14, 0.06), 0xdddddd, [0, 1.2, -0.27])); L.push(bake(CYL(0.035, 0.035, 0.28, 8), 0xcccccc, [0, 1.3, -0.28], [0, 0, R90])); G.pack = mergeG(L); }
  humanGeoCache.set(seed, G); return G;
}
const helmMats = [null, 0x4a5240, 0x6a6a52, 0x2b2e33].map((c) => c && new THREE.MeshStandardMaterial({ color: c, vertexColors: true, roughness: 0.5, metalness: 0.2 }));
const vestMats = [null, 0x5a604c, 0x42495a, 0x2e3033].map((c) => c && new THREE.MeshStandardMaterial({ color: c, vertexColors: true, roughness: 0.85 }));
function makeHuman(seed) {
  const G = humanGeos(seed), SH = G.shx;
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const mesh = (geo, parent, pos, mat) => { const m = new THREE.Mesh(geo, mat || vcMat); m.castShadow = true; if (pos) m.position.set(pos[0], pos[1], pos[2]); parent.add(m); return m; };
  mesh(G.pelvis, body);
  const torso = new THREE.Group(); torso.position.set(0, 1.1, 0); body.add(torso);
  mesh(G.torso, torso, [0, -1.1, 0]); const head = mesh(G.head, torso, [0, -1.1, 0]);
  const helm = mesh(G.helm, torso, [0, -1.1, 0], helmMats[1]), vestM = mesh(G.vestG, torso, [0, -1.1, 0], vestMats[1]), pack = mesh(G.pack, torso, [0, -1.1, 0], vestMats[1]); helm.visible = vestM.visible = pack.visible = false;
  const leg = (sx) => { const g = new THREE.Group(); g.position.set(sx, 0.93, 0); body.add(g); mesh(G.thigh, g); const k = new THREE.Group(); k.position.set(0, -0.44, 0); g.add(k); mesh(G.shin, k); return { g, k }; };
  const legL = leg(0.1), legR = leg(-0.1);
  const arm = (sx) => { const g = new THREE.Group(); g.position.set(sx, 0.36, 0); torso.add(g); mesh(G.upper, g); const e = new THREE.Group(); e.position.set(0, -0.27, 0); g.add(e); mesh(G.fore, e); return { g, e }; };
  const armL = arm(SH), armR = arm(-SH);
  const gunHold = new THREE.Group(); gunHold.position.set(-0.1, 0.28, 0.2); torso.add(gunHold);
  return { root, body, torso, legL, legR, armL, armR, head, helm, vestM, pack, hl: { visible: true }, vest: { visible: true }, gunHold, gun: null, curGun: null, gl: -1, gv: -1 };
}
function updateGear(h, e) {
  const hl = e.helmet ? e.helmet.lvl : 0, vl = e.vest ? e.vest.lvl : 0;
  if (h.gl !== hl) { h.gl = hl; h.helm.visible = hl > 0; if (hl) h.helm.material = helmMats[hl]; }
  if (h.gv !== vl) { h.gv = vl; h.vestM.visible = vl > 0; h.pack.visible = vl > 0; if (vl) { h.vestM.material = vestMats[vl]; h.pack.material = vestMats[vl]; h.pack.scale.setScalar(vl === 1 ? 0.85 : vl === 2 ? 1 : 1.15); } }
}
function setHumanGun(h, type) {
  if (h.curGun === type) return; h.curGun = type;
  if (h.gun) { h.gunHold.remove(h.gun); h.gun = null; }
  if (type) { h.gun = mkGun(type); h.gunHold.add(h.gun); }
}
function poseHuman(h, e, t) {
  const sp = e.speed || 0, A = clamp(sp / 4.5, 0, 1.35) * 0.62;
  e.walkPh = (e.walkPh || 0) + sp * 1.55 * t; const ph = e.walkPh;
  const s1 = Math.sin(ph), s2 = Math.sin(ph + Math.PI), breathe = Math.sin(performance.now() * 0.002 + (e.seed || 0)) * 0.012;
  if (e.crouch) {
    h.body.position.y = -0.36; h.legL.g.rotation.x = -1.05 + s1 * A * 0.3; h.legR.g.rotation.x = -1.05 + s2 * A * 0.3; h.legL.k.rotation.x = 1.9; h.legR.k.rotation.x = 1.9;
  } else {
    h.body.position.y = -Math.abs(Math.cos(ph)) * 0.035 * A * 2 + breathe * 0.3;
    h.legL.g.rotation.x = s1 * A * 1.15; h.legR.g.rotation.x = s2 * A * 1.15;
    h.legL.k.rotation.x = A * 1.5 * Math.max(0, Math.cos(ph)); h.legR.k.rotation.x = A * 1.5 * Math.max(0, Math.cos(ph + Math.PI));
  }
  h.body.rotation.x = e.prone ? 1.5 : clamp(sp * (e.sprint ? 0.028 : 0.012), 0, e.sprint ? 0.24 : 0.1);
  if (e.prone) { h.body.position.y = 0.14; h.legL.g.rotation.x = s1 * A * 0.35; h.legR.g.rotation.x = s2 * A * 0.35; }
  if (h.gun) {
    const p = e.pitch || 0;
    h.torso.rotation.set(p * 0.35 + 0.02, -0.18 + s1 * 0.03 * A, 0);
    h.armR.g.rotation.set(-0.95 + p * 0.55, 0.1, 0.05); h.armR.e.rotation.set(-1.0, 0.15, 0);
    h.armL.g.rotation.set(-1.0 + p * 0.55, -0.5, -0.25); h.armL.e.rotation.set(-0.9, -0.25, 0);
    h.gunHold.rotation.set(p * 0.55, 0.12, 0);
    if (e.sprint) { h.torso.rotation.x = 0.12; h.armR.g.rotation.set(-0.45 + s2 * 0.5 * A, 0.1, 0.05); h.armR.e.rotation.set(-1.1, 0.15, 0); h.armL.g.rotation.set(-0.7 + s1 * 0.5 * A, -0.45, -0.2); h.armL.e.rotation.set(-1.0, -0.2, 0); h.gunHold.rotation.set(0.45, 0.12, 0); }
  } else {
    h.torso.rotation.set(0.03 + A * 0.07 + breathe, s1 * 0.12 * A, 0);
    h.armL.g.rotation.set(s2 * A * 1.0, 0, -0.07); h.armR.g.rotation.set(s1 * A * 1.0, 0, 0.07);
    h.armL.e.rotation.set(-0.25 - A * 0.5 * Math.max(0, Math.cos(ph + Math.PI)), 0, 0); h.armR.e.rotation.set(-0.25 - A * 0.5 * Math.max(0, Math.cos(ph)), 0, 0);
  }
}

/* clouds */
const clouds = new THREE.Group();
(function () { const m = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.8, fog: false, depthWrite: false }); for (let i = 0; i < 16; i++) { const g = new THREE.Group(); const a = mr() * TAU, r = mrand(150, 520); for (let k = 0; k < 5; k++) { const s = new THREE.Mesh(new THREE.SphereGeometry(mrand(18, 34), 8, 6), m); s.position.set(k * 24 - 48 + mrand(-6, 6), mrand(-4, 6), mrand(-12, 12)); s.scale.y = 0.38; g.add(s); } g.position.set(Math.cos(a) * r, mrand(190, 260), Math.sin(a) * r); g.rotation.y = mr() * 3; clouds.add(g); } scene.add(clouds); })();

/* ================= props: roads, vehicles, barriers, fences, towers ================= */
(function genProps() {
  const rr = mulberry(777), rp = (a) => a[(rr() * a.length) | 0], rn = (a, b) => a + rr() * (b - a);
  const mk = (max, mat, shadow = true) => { const m = mkInst(boxG, mat, max); m.castShadow = shadow; return m; };
  const iMark = mk(700, new THREE.MeshStandardMaterial({ roughness: 0.9 }), false);
  const iPole = mk(900, new THREE.MeshStandardMaterial({ color: 0x555a5e, roughness: 0.6, metalness: 0.4 }));
  const iBar = mk(300, new THREE.MeshStandardMaterial({ map: texConcrete, roughness: 0.95 }));
  const iCont = mk(120, new THREE.MeshStandardMaterial({ map: texMetal, roughness: 0.6, metalness: 0.3 }));
  const iPanel = mk(500, new THREE.MeshStandardMaterial({ color: 0x9aa0a4, roughness: 0.5, metalness: 0.5, transparent: true, opacity: 0.32, side: THREE.DoubleSide }), false);
  const links = [[0, 2], [2, 3], [2, 7], [7, 1], [1, 5], [0, 4], [4, 2], [6, 1], [2, 6], [3, 5]];
  const free = (x0, x1, z0, z1, pad) => !overlaps(buildings, x0, x1, z0, z1, pad);
  // road markings + poles
  for (const [a, b] of links) {
    const A = TOWNS[a], B = TOWNS[b], L = Math.hypot(B.x - A.x, B.z - A.z), dx = (B.x - A.x) / L, dz = (B.z - A.z) / L, ry = Math.atan2(dx, dz);
    for (let s = 20; s < L - 20; s += 7) {
      const x = A.x + dx * s, z = A.z + dz * s, g = groundH(x, z); if (g < 0.9 || Math.hypot(x, z) > 470) continue;
      if (!free(x - 1, x + 1, z - 1, z + 1, 0.5)) continue;
      addInst(iMark, x, g + 0.07, z, 0.16, 0.05, 2.8, ry, 0xe8dfa0);
    }
    for (let s = 35; s < L - 20; s += 45) {
      const side = ((s / 45) | 0) % 2 ? 1 : -1, x = A.x + dx * s - dz * 5.2 * side, z = A.z + dz * s + dx * 5.2 * side, g = groundH(x, z); if (g < 0.9 || Math.hypot(x, z) > 470) continue;
      if (!free(x - 1, x + 1, z - 1, z + 1, 1)) continue;
      addInst(iPole, x, g + 3.5, z, 0.16, 7, 0.16, 0, 0x6a5a48); addInst(iPole, x, g + 6.9, z, 0.2, 0.18, 1.6, ry, 0x6a5a48); addInst(iPole, x, g + 6.9, z + 0, 0.5, 0.1, 0.3, ry, 0xf0e8c0);
    }
  }
  // vehicles
  const VCOL = [0x8a2f2a, 0x2f4a6a, 0xc8c8c4, 0x2a2d30, 0x6a6e48, 0xb88a2a, 0x555a60, 0x3a5a4a];
  const wheel = (L, x, y, z) => L.push(bake(CYL(0.36, 0.36, 0.26, 14), 0x161616, [x, y, z], [0, 0, R90]));
  const vGeo = {};
  function vehicle(type, col) {
    const key = type + col; if (vGeo[key]) return vGeo[key]; const L = [], gl = 0x1b2630;
    if (type === 'car') { L.push(bake(BX(1.8, 0.55, 4.2), col, [0, 0.62, 0])); L.push(bake(BX(1.62, 0.5, 2.1), gl, [0, 1.12, -0.2])); L.push(bake(BX(1.56, 0.08, 1.9), col, [0, 1.4, -0.2])); L.push(bake(BX(1.7, 0.12, 0.3), 0x222222, [0, 0.4, 2.05])); }
    else if (type === 'pickup') { L.push(bake(BX(1.9, 0.6, 5.0), col, [0, 0.68, 0])); L.push(bake(BX(1.7, 0.6, 1.6), gl, [0, 1.25, 0.6])); L.push(bake(BX(1.64, 0.08, 1.4), col, [0, 1.56, 0.6])); L.push(bake(BX(1.8, 0.35, 1.7), col, [0, 1.05, -1.5])); }
    else if (type === 'van') { L.push(bake(BX(2.0, 1.9, 5.2), col, [0, 1.3, 0])); L.push(bake(BX(1.8, 0.7, 0.1), gl, [0, 1.75, 2.62])); L.push(bake(BX(2.02, 0.12, 5.0), 0xdddddd, [0, 2.3, 0])); }
    else { L.push(bake(BX(2.4, 3.0, 5.8), 0xd8d6d0, [0, 2.0, -1.2])); L.push(bake(BX(2.3, 1.8, 1.8), col, [0, 1.5, 2.6])); L.push(bake(BX(2.0, 0.6, 0.1), gl, [0, 2.1, 3.52])); L.push(bake(BX(2.2, 0.35, 8.4), 0x2a2a2a, [0, 0.55, 0.2])); }
    const hz = type === 'truck' ? 2.8 : type === 'pickup' ? 1.6 : 1.3; for (const sx of [-0.92, 0.92]) for (const sz of [-hz, hz]) wheel(L, sx, 0.36, sz);
    return vGeo[key] = mergeG(L);
  }
  const vMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4, metalness: 0.45 });
  const park = [];
  function placeVehicle(x, z, ry, type) {
    const g = groundH(x, z); if (g < 0.9 || slopeAt(x, z) > 0.2) return false;
    const horiz = Math.abs(Math.sin(ry)) > 0.7, hl = type === 'truck' ? 4.4 : 2.7, hw = 1.3, ex = horiz ? hl : hw, ez = horiz ? hw : hl;
    if (!free(x - ex, x + ex, z - ez, z + ez, 1.5)) return false; for (const p of park) if (Math.abs(p[0] - x) < ex + p[2] && Math.abs(p[1] - z) < ez + p[3]) return false;
    park.push([x, z, ex, ez]);
    const m = new THREE.Mesh(vehicle(type, rp(VCOL)), vMat); m.position.set(x, g, z); m.rotation.y = ry; m.castShadow = true; m.receiveShadow = true; scene.add(m);
    addWall(x - ex, x + ex, z - ez, z + ez, g, g + (type === 'car' ? 1.5 : type === 'pickup' ? 1.6 : 2.6)); return true;
  }
  const kindVeh = { port: ['truck', 'van', 'pickup'], factory: ['truck', 'pickup', 'van'], village: ['car', 'car', 'pickup'], fort: ['pickup', 'van'], farm: ['pickup', 'truck'], station: ['car', 'van', 'car'], beach: ['car', 'van'], quarry: ['truck', 'pickup'] };
  for (const t of TOWNS) {
    for (let i = 0, n = 0; i < 80 && n < 7; i++) { const a = rr() * TAU, r = rn(6, t.r - 6); if (placeVehicle(t.x + Math.cos(a) * r, t.z + Math.sin(a) * r, rr() < 0.5 ? 0 : R90 + (rr() < 0.5 ? 0 : Math.PI), rp(kindVeh[t.kind]))) n++; }
  }
  // roadside cars on roads
  for (const [a, b] of links) { const A = TOWNS[a], B = TOWNS[b], L = Math.hypot(B.x - A.x, B.z - A.z), dx = (B.x - A.x) / L, dz = (B.z - A.z) / L; for (let k = 0; k < 2; k++) { const s = rn(70, L - 70); placeVehicle(A.x + dx * s - dz * 3.2, A.z + dz * s + dx * 3.2, Math.atan2(dx, dz) + (rr() < 0.5 ? 0 : Math.PI), rp(['car', 'pickup', 'van'])); } }
  // jersey barriers + fences
  const barrier = (x, z, alongX) => { const g = groundH(x, z), L = 3.2; if (g < 0.9) return; const ex = alongX ? L / 2 : 0.4, ez = alongX ? 0.4 : L / 2; if (!free(x - ex, x + ex, z - ez, z + ez, 1)) return; addInst(iBar, x, g + 0.5, z, alongX ? L : 0.7, 1.0, alongX ? 0.7 : L, 0, 0x9a978f); addInst(iBar, x, g + 0.15, z, alongX ? L + 0.1 : 1.0, 0.3, alongX ? 1.0 : L + 0.1, 0, 0x8a877f); addWall(x - ex, x + ex, z - ez, z + ez, g, g + 1.0); };
  for (const t of TOWNS) { for (let i = 0; i < 4; i++) { const a = rr() * TAU, r = rn(10, t.r), x = t.x + Math.cos(a) * r, z = t.z + Math.sin(a) * r, ax = rr() < 0.5; for (let k = 0; k < 3; k++) barrier(x + (ax ? k * 3.3 : 0), z + (ax ? 0 : k * 3.3), ax); } }
  const fence = (x, z, len, alongX) => { const n = Math.ceil(len / 3); for (let k = 0; k < n; k++) { const px = x + (alongX ? k * 3 : 0), pz = z + (alongX ? 0 : k * 3), g = groundH(px, pz); if (g < 0.9 || !free(px - 1.6, px + 1.6, pz - 1.6, pz + 1.6, 0.6)) continue; addInst(iPole, px, g + 1.0, pz, 0.1, 2.0, 0.1, 0, 0x6a6e72); addInst(iPole, px + (alongX ? 1.5 : 0), g + 1.95, pz + (alongX ? 0 : 1.5), alongX ? 3 : 0.06, 0.06, alongX ? 0.06 : 3, 0, 0x6a6e72); addInst(iPanel, px + (alongX ? 1.5 : 0), g + 1.0, pz + (alongX ? 0 : 1.5), alongX ? 3 : 0.03, 1.8, alongX ? 0.03 : 3, 0, 0xaab0b4); addWall(alongX ? px : px - 0.08, alongX ? px + 3 : px + 0.08, alongX ? pz - 0.08 : pz, alongX ? pz + 0.08 : pz + 3, g, g + 1.8); } };
  for (const t of TOWNS) { if (t.kind === 'beach') continue; for (let i = 0; i < 4; i++) { const a = rr() * TAU, r = rn(14, t.r), x = t.x + Math.cos(a) * r, z = t.z + Math.sin(a) * r, ax = rr() < 0.5; fence(x, z, rn(9, 24), ax); if (rr() < 0.6) fence(x + (ax ? 0 : 0), z + (ax ? 0 : 0), rn(9, 18), !ax); } }
  // containers at the port and factory
  for (const ti of [0, 1]) { const t = TOWNS[ti]; for (let i = 0, n = 0; i < 60 && n < 8; i++) { const a = rr() * TAU, r = rn(8, t.r - 6), x = t.x + Math.cos(a) * r, z = t.z + Math.sin(a) * r, g = groundH(x, z), ax = rr() < 0.5, w = ax ? 12 : 2.6, d = ax ? 2.6 : 12; if (g < 0.9 || !free(x - w / 2, x + w / 2, z - d / 2, z + d / 2, 2)) continue; let ok = true; for (const p of park) if (Math.abs(p[0] - x) < w / 2 + p[2] && Math.abs(p[1] - z) < d / 2 + p[3]) ok = false; if (!ok) continue; park.push([x, z, w / 2, d / 2]); const col = rp([0x9a3a2a, 0x2a5a8a, 0x3a7a4a, 0xc89a30, 0x8a8a8a]); addInst(iCont, x, g + 1.3, z, w, 2.6, d, 0, col); addWall(x - w / 2, x + w / 2, z - d / 2, z + d / 2, g, g + 2.6); if (rr() < 0.4) { addInst(iCont, x, g + 3.9, z, w, 2.6, d, 0, rp([0x9a3a2a, 0x2a5a8a, 0xc89a30])); addWall(x - w / 2, x + w / 2, z - d / 2, z + d / 2, g + 2.6, g + 5.2); } n++; } }
  // landmark towers: radio tower at the factory, water tower in the village
  function lattice(cx, cz, h, w0) {
    const g = groundH(cx, cz); const red = 0xc9302c, wht = 0xeeeeee;
    for (let k = 0; k < 8; k++) { const y0 = g + k * h / 8, yh = h / 8, w = w0 * (1 - k * 0.1), col = k % 2 ? wht : red;
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) addInst(iPole, cx + sx * w / 2, y0 + yh / 2, cz + sz * w / 2, 0.35, yh + 0.1, 0.35, 0, col);
      addInst(iPole, cx, y0 + yh, cz - w / 2, w, 0.2, 0.2, 0, col); addInst(iPole, cx, y0 + yh, cz + w / 2, w, 0.2, 0.2, 0, col); addInst(iPole, cx - w / 2, y0 + yh, cz, 0.2, 0.2, w, 0, col); addInst(iPole, cx + w / 2, y0 + yh, cz, 0.2, 0.2, w, 0, col);
      addInst(iPole, cx, y0 + yh / 2, cz - w / 2, 0.14, yh * 1.3, 0.14, 0, col, 0.5); addInst(iPole, cx, y0 + yh / 2, cz + w / 2, 0.14, yh * 1.3, 0.14, 0, col, -0.5); }
    addInst(iPole, cx, g + h + 4, cz, 0.3, 8, 0.3, 0, 0xcccccc); addWall(cx - w0 / 2, cx + w0 / 2, cz - w0 / 2, cz + w0 / 2, g, g + h);
  }
  { const t = TOWNS[1]; for (let i = 0; i < 40; i++) { const x = t.x + rn(-t.r, t.r) * 0.9, z = t.z + rn(-t.r, t.r) * 0.9; if (free(x - 5, x + 5, z - 5, z + 5, 4) && groundH(x, z) > 1.5) { lattice(x, z, 46, 7); break; } } }
  { const t = TOWNS[2]; for (let i = 0; i < 60; i++) { const x = t.x + rn(-t.r, t.r) * 0.8, z = t.z + rn(-t.r, t.r) * 0.8; if (free(x - 5, x + 5, z - 5, z + 5, 4) && groundH(x, z) > 1.5) { const g = groundH(x, z); for (const sx of [-1, 1]) for (const sz of [-1, 1]) addInst(iPole, x + sx * 2, g + 5.5, z + sz * 2, 0.35, 11, 0.35, 0, 0x6a6e72); const tank = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.2, 4.2, 18), new THREE.MeshStandardMaterial({ color: 0x9aa6a8, roughness: 0.5, metalness: 0.5 })); tank.position.set(x, g + 13, z); tank.castShadow = true; scene.add(tank); const cap = new THREE.Mesh(new THREE.ConeGeometry(3.3, 1.8, 18), tank.material); cap.position.set(x, g + 16, z); scene.add(cap); addWall(x - 2.3, x + 2.3, z - 2.3, z + 2.3, g, g + 11); break; } } }
  for (const im of [iMark, iPole, iBar, iCont, iPanel]) { im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; }
})();

/* ================= state ================= */
const ents = []; const items = []; let player = null;
let state = 'lobby'; // lobby, mm, plane, play, over
let T = 0, matchT = 0, aliveN = 0, rank = 0, paused = false;
const feedEl = $('feed');
const NAMES = ['ظل_الصحراء', 'نمر٧٧', 'صقر_الليل', 'أبو_خالد', 'سهم', 'عقرب', 'الشبح', 'ذئب_منفرد', 'قناص٩٩', 'فارس', 'رعد', 'الأسطورة', 'كوبرا', 'نيزك', 'البركان', 'الغامض', 'أسد', 'عاصفة', 'مطرقة', 'ظلام', 'الصياد', 'برق', 'تنين', 'الوحش', 'سيف', 'نسر٢٠', 'غضب', 'ملك_الجزيرة', 'درع', 'خنجر', 'كابتن_زيزو', 'الجوكر', 'صاروخ', 'ريفال', 'حارس', 'مغوار', 'ياسو', 'جنرال', 'بطل_الحارة', 'ليث', 'شهاب', 'رماح', 'الغراب', 'ندّاهة', 'سنان', 'فيصل٣٣', 'مهاب', 'زعيم', 'مدفع', 'قيصر', 'رامبو'];
const DIFF = [{ n: 'سهل', err: 0.055, react: 1.1, sight: 70, dm: 0.75 }, { n: 'عادي', err: 0.032, react: 0.7, sight: 90, dm: 1.0 }, { n: 'صعب', err: 0.019, react: 0.4, sight: 110, dm: 1.2 }];
let look = parseInt(localStorage.getItem('jz_look') || '0');

/* ================= audio ================= */
let actx = null, noiseBuf = null;
function initAudio() {
  if (actx) { if (actx.state === 'suspended') actx.resume(); return; }
  try { actx = new (window.AudioContext || window.webkitAudioContext)(); const n = actx.sampleRate * 0.5; noiseBuf = actx.createBuffer(1, n, actx.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1; } catch (e) { actx = null; }
}
function sfx(kind, x, z, pitch) {
  if (!actx || !settings.sound) return;
  let vol = 1, pan = 0;
  if (x !== undefined && player) { const dx = x - player.x, dz = z - player.z, d = Math.hypot(dx, dz); vol = clamp(1 - d / 260, 0, 1); vol *= vol; if (vol < 0.01) return; const rx = -Math.cos(player.yaw) * dx + Math.sin(player.yaw) * dz; pan = clamp(rx / (d + 1), -1, 1); }
  const t0 = actx.currentTime;
  const g = actx.createGain(); const p = actx.createStereoPanner ? actx.createStereoPanner() : null; if (p) { p.pan.value = pan; g.connect(p); p.connect(actx.destination); } else g.connect(actx.destination);
  if (kind === 'shot') {
    const s = actx.createBufferSource(); s.buffer = noiseBuf; const f = actx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 3500 * (pitch || 1) * (vol < 0.3 ? 0.35 : 1); s.connect(f); f.connect(g);
    g.gain.setValueAtTime(0.5 * vol, t0); g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.22); s.start(t0); s.stop(t0 + 0.25);
    const o = actx.createOscillator(); o.frequency.setValueAtTime(140 * (pitch || 1), t0); o.frequency.exponentialRampToValueAtTime(40, t0 + 0.12); const og = actx.createGain(); og.gain.setValueAtTime(0.6 * vol, t0); og.gain.exponentialRampToValueAtTime(0.001, t0 + 0.14); o.connect(og); og.connect(g); o.start(t0); o.stop(t0 + 0.16);
  } else {
    const o = actx.createOscillator(); o.type = kind === 'hit' ? 'square' : 'sine'; o.frequency.value = kind === 'hit' ? 1400 : kind === 'pick' ? 700 : 300; o.connect(g);
    g.gain.setValueAtTime(0.12, t0); g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.09); o.start(t0); o.stop(t0 + 0.1);
  }
}

/* ================= fx ================= */
const tracers = [], parts = [];
const trM = new THREE.MeshBasicMaterial({ color: 0xffe9a0, fog: false });
for (let i = 0; i < 24; i++) { const m = new THREE.Mesh(boxG, trM); m.visible = false; m.userData.life = 0; scene.add(m); tracers.push(m); }
const pM = [new THREE.MeshBasicMaterial({ color: 0x7a6a50 }), new THREE.MeshBasicMaterial({ color: 0xb01818 }), new THREE.MeshBasicMaterial({ color: 0xcfcfcf })];
for (let i = 0; i < 50; i++) { const m = new THREE.Mesh(boxG, pM[0]); m.visible = false; m.scale.setScalar(0.07); m.userData = { life: 0, v: new THREE.Vector3() }; scene.add(m); parts.push(m); }
let trI = 0, pI = 0;
function tracer(ox, oy, oz, hx, hy, hz) {
  const m = tracers[trI++ % tracers.length]; const dx = hx - ox, dy = hy - oy, dz = hz - oz, L = Math.hypot(dx, dy, dz); if (L < 1) return;
  m.position.set((ox + hx) / 2, (oy + hy) / 2, (oz + hz) / 2); m.scale.set(0.025, 0.025, Math.min(L, 40)); m.lookAt(hx, hy, hz); if (L > 40) { const k = 20 / L; m.position.set(ox + dx * k, oy + dy * k, oz + dz * k); }
  m.visible = true; m.userData.life = 0.06;
}
function spark(x, y, z, kind, n = 4) { for (let i = 0; i < n; i++) { const m = parts[pI++ % parts.length]; m.material = pM[kind]; m.position.set(x, y, z); m.userData.v.set(rand(-2, 2), rand(1, 3.5), rand(-2, 2)); m.userData.life = 0.5; m.visible = true; } }

/* ================= entities & items ================= */
function mkEnt(isPlayer, name, seed) {
  return { id: ents.length, isPlayer, name, seed, x: 0, y: 0, z: 0, yaw: rand(0, TAU), pitch: 0, vy: 0, hp: 100, vest: { lvl: 0, dur: 0 }, helmet: { lvl: 0, dur: 0 }, weapons: [null, null], cur: 0, ammo: { light: 0, rifle: 0, shell: 0 }, meds: { band: 0, kit: 0 }, alive: true, air: true, kills: 0, speed: 0, crouch: false, bloom: 0, mesh: null, state: 'plane', tier: 'far', gear: 0, wp: [], thinkT: rand(0, 1), loot: 0, lootT: 0, healT: 0, healKind: null, target: null, seeT: 0, reactT: 0, burstT: 0, restT: 0, strafe: 1, strafeT: 0, sideT: 0, stuckT: 0, lx: 0, lz: 0, goal: null, jumpAt: 0, fallT: 1, fallDur: 1, jx: 0, jz: 0, tx: 0, tz: 0, duelT: rand(0, 2) };
}
const curW = (e) => e.weapons[e.cur];
function wInst(t) { return { t, mag: WEAPONS[t].mag, rl: 0, cd: 0 }; }
function rollItem(x, z, y) {
  const r = Math.random();
  if (r < 0.34) { const t = pickW(); items.push({ type: 'w', sub: t, n: 1, x, y, z }); const a = WEAPONS[t].ammo; items.push({ type: 'a', sub: a, n: a === 'shell' ? 10 : 30, x: x + 0.7, y, z: z + 0.5 }); }
  else if (r < 0.58) { const a = pick(['light', 'rifle', 'rifle', 'shell']); items.push({ type: 'a', sub: a, n: a === 'shell' ? 10 : 30, x, y, z }); }
  else if (r < 0.70) items.push({ type: 'v', sub: Math.random() < 0.6 ? 1 : Math.random() < 0.8 ? 2 : 3, n: 1, x, y, z });
  else if (r < 0.78) items.push({ type: 'h', sub: Math.random() < 0.6 ? 1 : Math.random() < 0.8 ? 2 : 3, n: 1, x, y, z });
  else items.push({ type: 'm', sub: Math.random() < 0.65 ? 'band' : 'kit', n: Math.random() < 0.5 ? 2 : 1, x, y, z });
}
function pickW() { const r = Math.random() * 100; return r < 18 ? 'pistol' : r < 36 ? 'smg' : r < 54 ? 'ar1' : r < 68 ? 'ar2' : r < 90 ? 'shotgun' : 'sniper'; }
function itemName(it) {
  if (it.type === 'w') return WEAPONS[it.sub].n;
  if (it.type === 'a') return 'ذخيرة ' + AMMO_N[it.sub] + ' ×' + it.n;
  if (it.type === 'v') return 'سترة واقية م' + it.sub; if (it.type === 'h') return 'خوذة م' + it.sub;
  return (it.sub === 'band' ? 'ضمادات' : 'علبة إسعاف') + ' ×' + it.n;
}
function itemMesh(it) {
  const g = new THREE.Group();
  const add = (geo, mat, y = 0) => { const m = new THREE.Mesh(geo, mat); m.position.y = y; g.add(m); return m; };
  if (it.type === 'w') { const gun = mkGun(it.sub); gun.scale.setScalar(1.25); gun.position.y = 0.18; g.add(gun); }
  else if (it.type === 'a') { add(new THREE.BoxGeometry(0.3, 0.16, 0.2), stdMat(it.sub === 'rifle' ? 0x6b7a3a : it.sub === 'light' ? 0xb09030 : 0xa03a2a, 0.6), 0.1); }
  else if (it.type === 'v') { add(new THREE.BoxGeometry(0.46, 0.5, 0.2), stdMat([0, 0x8a8f78, 0x5f6b88, 0x7a5a8a][it.sub], 0.8), 0.3); }
  else if (it.type === 'h') { const m = add(new THREE.SphereGeometry(0.2, 10, 8, 0, TAU, 0, Math.PI / 2), stdMat([0, 0x8a8f78, 0x5f6b88, 0x7a5a8a][it.sub], 0.5), 0.1); }
  else { add(new THREE.BoxGeometry(0.3, 0.2, 0.22), stdMat(it.sub === 'band' ? 0xe8e8e8 : 0xc9302c, 0.6), 0.12); add(new THREE.BoxGeometry(0.1, 0.205, 0.05), stdMat(0xffffff, 0.5), 0.12); }
  const rare = (it.type === 'w' && (it.sub === 'sniper' || it.sub === 'ar2')) || ((it.type === 'v' || it.type === 'h') && it.sub === 3);
  const col = it.type === 'w' ? 0xffb347 : it.type === 'a' ? 0xffee66 : it.type === 'm' ? 0x66ff99 : 0x66c8ff;
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, rare ? 14 : 2.2, 6, 1, true), new THREE.MeshBasicMaterial({ color: rare ? 0xff6a3a : col, transparent: true, opacity: 0.38, fog: false, depthWrite: false }));
  beam.position.y = rare ? 7 : 1.1; g.add(beam);
  g.position.set(it.x, it.y + 0.03, it.z); g.traverse(o => { o.castShadow = false; });
  return g;
}
function dropItemsOf(e) {
  const y = groundH(e.x, e.z);
  e.weapons.forEach((w, i) => { if (w) items.push({ type: 'w', sub: w.t, n: 1, x: e.x + rand(-0.8, 0.8), y, z: e.z + rand(-0.8, 0.8) }); });
  for (const k of ['light', 'rifle', 'shell']) if (e.ammo[k] > 5) items.push({ type: 'a', sub: k, n: e.ammo[k], x: e.x + rand(-1, 1), y, z: e.z + rand(-1, 1) });
  if (e.vest.lvl) items.push({ type: 'v', sub: e.vest.lvl, n: 1, x: e.x + 0.8, y, z: e.z });
  if (e.helmet.lvl) items.push({ type: 'h', sub: e.helmet.lvl, n: 1, x: e.x - 0.8, y, z: e.z });
  if (e.meds.band) items.push({ type: 'm', sub: 'band', n: e.meds.band, x: e.x, y, z: e.z + 0.9 });
  if (e.meds.kit) items.push({ type: 'm', sub: 'kit', n: e.meds.kit, x: e.x, y, z: e.z - 0.9 });
}
// returns true if picked up
function tryPickup(e, it, manual) {
  if (it.type === 'a') { e.ammo[it.sub] = Math.min(e.ammo[it.sub] + it.n, 240); return true; }
  if (it.type === 'm') { e.meds[it.sub] = Math.min(e.meds[it.sub] + it.n, 10); return true; }
  if (it.type === 'v') { if (it.sub > e.vest.lvl || (manual && it.sub !== e.vest.lvl)) { e.vest = { lvl: it.sub, dur: [0, 60, 80, 100][it.sub] }; return true; } return false; }
  if (it.type === 'h') { if (it.sub > e.helmet.lvl || (manual && it.sub !== e.helmet.lvl)) { e.helmet = { lvl: it.sub, dur: [0, 50, 70, 90][it.sub] }; return true; } return false; }
  if (it.type === 'w') {
    if (e.weapons.some(w => w && w.t === it.sub)) { e.ammo[WEAPONS[it.sub].ammo] += 20; return !manual ? false : true; }
    const free = e.weapons.indexOf(null);
    if (free >= 0) { e.weapons[free] = wInst(it.sub); if (!curW(e)) e.cur = free; return true; }
    if (manual || (!e.isPlayer && WEAPONS[it.sub].tier > WEAPONS[curW(e).t].tier)) {
      const old = curW(e); items.push({ type: 'w', sub: old.t, n: 1, x: e.x + 0.6, y: groundH(e.x, e.z), z: e.z + 0.6, fresh: 1 }); e.weapons[e.cur] = wInst(it.sub); return true;
    }
  }
  return false;
}
function giveRandom(e) { // used for far bots abstracting loot
  const r = Math.random();
  if (r < 0.45) { const t = pickW(); if (tryPickup(e, { type: 'w', sub: t, n: 1 }, false)) { } e.ammo[WEAPONS[t].ammo] += 60; }
  else if (r < 0.6) tryPickup(e, { type: 'v', sub: Math.random() < 0.6 ? 1 : 2, n: 1 }, false);
  else if (r < 0.7) tryPickup(e, { type: 'h', sub: Math.random() < 0.6 ? 1 : 2, n: 1 }, false);
  else if (r < 0.85) e.meds.band += 2; else e.meds.kit += 1;
  e.gear++;
}
function gearScore(e) { let s = 1; const w = curW(e); if (w) s += WEAPONS[w.t].tier * 1.2; s += e.vest.lvl * 0.6 + e.helmet.lvl * 0.4 + e.meds.band * 0.1 + e.meds.kit * 0.2; return s * (0.4 + e.hp / 160); }

/* ================= ray casting ================= */
let stampN = 0;
function castRay(ox, oy, oz, dx, dy, dz, maxD, ign, noEnt) {
  let best = maxD, hitEnt = null, head = false, hitKind = 0;
  for (let t = 1.5; t < best; t += 1.5) { const x = ox + dx * t, y = oy + dy * t, z = oz + dz * t; if (y < groundH(x, z)) { best = t; hitKind = 1; break; } }
  stampN++;
  for (let s = 0; s <= best + 4; s += 8) {
    const px = ox + dx * s, pz = oz + dz * s; const cx = cellOf(px), cz = cellOf(pz);
    for (let gz = Math.max(0, cz - 1); gz <= Math.min(GN - 1, cz + 1); gz++) for (let gx = Math.max(0, cx - 1); gx <= Math.min(GN - 1, cx + 1); gx++) {
      const wl = gridW[gz * GN + gx];
      for (let k = 0; k < wl.length; k++) {
        const w = walls[wl[k]]; if (w.st === stampN) continue; w.st = stampN;
        let t0 = 0, t1 = best;
        const sl = (o, d, a, b) => { if (Math.abs(d) < 1e-9) return o >= a && o <= b; let ta = (a - o) / d, tb = (b - o) / d; if (ta > tb) { const q = ta; ta = tb; tb = q; } t0 = Math.max(t0, ta); t1 = Math.min(t1, tb); return t0 <= t1; };
        if (sl(ox, dx, w.x0, w.x1) && sl(oy, dy, w.y0, w.y1) && sl(oz, dz, w.z0, w.z1) && t0 < best) { best = t0; hitKind = 2; }
      }
      const cl = gridC[gz * GN + gx];
      for (let k = 0; k < cl.length; k++) {
        const c = circs[cl[k]]; if (c.st === stampN) continue; c.st = stampN;
        const fx = ox - c.x, fz = oz - c.z, a = dx * dx + dz * dz, b = fx * dx + fz * dz, cc = fx * fx + fz * fz - c.r * c.r, disc = b * b - a * cc;
        if (a > 1e-9 && disc >= 0) { const t = (-b - Math.sqrt(disc)) / a; if (t > 0 && t < best) { const y = oy + dy * t; if (y >= c.y0 && y <= c.y1) { best = t; hitKind = 2; hitEnt = null; } } }
      }
    }
  }
  if (!noEnt) for (const e of ents) {
    if (e === ign || !e.alive || e.air) continue;
    const fx = ox - e.x, fz = oz - e.z; if (Math.abs(fx) > best + 2 || Math.abs(fz) > best + 2) continue;
    const a = dx * dx + dz * dz, b = fx * dx + fz * dz, cc = fx * fx + fz * fz - 0.2, disc = b * b - a * cc;
    if (a > 1e-9 && disc >= 0) { const t = (-b - Math.sqrt(disc)) / a; if (t > 0 && t < best) { const y = oy + dy * t, h = e.crouch ? 1.25 : 1.8; if (y >= e.y && y <= e.y + h) { best = t; hitEnt = e; head = y > e.y + h - 0.3; hitKind = 3; } } }
  }
  return { t: best, ent: hitKind === 3 ? hitEnt : null, head, kind: hitKind, x: ox + dx * best, y: oy + dy * best, z: oz + dz * best };
}
const losClear = (a, b) => { const ox = a.x, oy = a.y + 1.5, oz = a.z, tx = b.x - ox, ty = b.y + 1.3 - oy, tz = b.z - oz, d = Math.hypot(tx, ty, tz); const r = castRay(ox, oy, oz, tx / d, ty / d, tz / d, d, a); return r.ent === b || r.t >= d - 0.5; };

/* ================= combat ================= */
function feed(txt, cls) { const d = document.createElement('div'); d.textContent = txt; if (cls) d.className = cls; feedEl.prepend(d); while (feedEl.children.length > 5) feedEl.lastChild.remove(); setTimeout(() => d.remove(), 7000); }
function damage(t, amt, head, by, wname) {
  if (!t.alive || t.air) return;
  if (t.isPlayer) amt *= DIFF[settings.diff].dm;
  if (head) { amt *= 2.2; if (t.helmet.lvl) { amt *= [1, 0.7, 0.55, 0.4][t.helmet.lvl]; t.helmet.dur -= amt * 0.5; if (t.helmet.dur <= 0) t.helmet = { lvl: 0, dur: 0 }; } }
  else if (t.vest.lvl) { const ab = [0, 0.35, 0.5, 0.65][t.vest.lvl]; t.vest.dur -= amt * ab; amt *= 1 - ab; if (t.vest.dur <= 0) t.vest = { lvl: 0, dur: 0 }; }
  t.hp -= amt; t.healT = 0;
  if (t.isPlayer) { flash(); const a = Math.atan2(by.x - t.x, by.z - t.z); showDir(a); }
  if (t.hp <= 0) kill(t, by, wname, head);
  else if (!t.isPlayer && by && !t.target) { t.target = by; t.seeT = 0; t.reactT = DIFF[settings.diff].react * 0.5; }
}
function kill(t, by, wname, head) {
  t.hp = 0; t.alive = false; aliveN--; dropItemsOf(t); t.deadT = 0;
  if (by && by !== t) by.kills++;
  feed((by && by !== t ? by.name : 'الدائرة') + '  ⟵  ' + t.name + (wname ? '  [' + wname + ']' : '') + (head ? ' 🎯' : ''), by && by.isPlayer ? 'me' : (t.isPlayer ? 'dead' : ''));
  if (t.isPlayer) { rank = aliveN + 1; endMatch(false, by); }
  else if (aliveN === 1 && player.alive) { endMatch(true); }
  updateHudCounts();
}
function shoot(e, ox, oy, oz, dx, dy, dz) {
  const w = curW(e); const W = WEAPONS[w.t];
  w.mag--; w.cd = W.rate;
  const spread = (W.spread + (e.bloom || 0) * 4) * (e.adsT > 0.6 ? 0.45 : 1) * Math.PI / 180;
  sfx('shot', e.x, e.z, W.snd);
  if (e.isPlayer) { e.bloom = Math.min((e.bloom || 0) + 0.15, 1.2); e.pitch += W.recoil * rand(0.7, 1.3); e.yaw += rand(-0.3, 0.3) * W.recoil; shotKick = 1; }
  let drawn = false;
  for (let p = 0; p < W.pellets; p++) {
    let ax = dx + (Math.random() - 0.5) * spread * 2, ay = dy + (Math.random() - 0.5) * spread * 2, az = dz + (Math.random() - 0.5) * spread * 2; const l = Math.hypot(ax, ay, az); ax /= l; ay /= l; az /= l;
    const r = castRay(ox, oy, oz, ax, ay, az, W.range, e);
    if (!drawn || p < 3) tracer(ox + ax * 0.8, oy - 0.1 + ay * 0.8, oz + az * 0.8, r.x, r.y, r.z); drawn = true;
    if (r.ent) { let dmg = W.dmg * (1 - clamp((r.t - 60) / 400, 0, 0.35)); spark(r.x, r.y, r.z, 1, 3); damage(r.ent, dmg, r.head, e, W.n); if (e.isPlayer) hitMarker(r.head); }
    else if (r.kind) spark(r.x, r.y, r.z, r.kind === 1 ? 0 : 2, 2);
  }
  if (w.mag <= 0) startReload(e);
}
function startReload(e) {
  const w = curW(e); if (!w || w.rl > 0) return; const W = WEAPONS[w.t];
  if (w.mag >= W.mag || e.ammo[W.ammo] <= 0) return; w.rl = W.reload; if (e.isPlayer) toast('إعادة التعبئة...');
}
function updateWeapon(e, dt) {
  e.weapons.forEach(w => { if (!w) return; if (w.cd > 0) w.cd -= dt; });
  const w = curW(e); if (!w) return;
  if (w.rl > 0) { w.rl -= dt; if (w.rl <= 0) { const W = WEAPONS[w.t]; const need = W.mag - w.mag, take = Math.min(need, e.ammo[W.ammo]); w.mag += take; e.ammo[W.ammo] -= take; w.rl = 0; } }
  e.bloom = Math.max(0, (e.bloom || 0) - dt * 1.2);
}

/* ================= movement ================= */
function moveEnt(e, vx, vz, dt) {
  let nx = e.x + vx * dt, nz = e.z + vz * dt;
  const r = Math.hypot(nx, nz); if (r > MAP_R - 10) { const k = (MAP_R - 10) / r; nx *= k; nz *= k; }
  const p = pushOut(nx, nz, 0.42, e.y); nx = p[0]; nz = p[1];
  if (groundH(nx, nz) < -1.0) return false;
  e.x = nx; e.z = nz; return true;
}

/* ================= zone ================= */
const PHASES = [{ wait: 55, shrink: 45, r: 340, dps: 1.5 }, { wait: 40, shrink: 35, r: 235, dps: 3 }, { wait: 35, shrink: 30, r: 150, dps: 5 }, { wait: 30, shrink: 25, r: 90, dps: 8 }, { wait: 25, shrink: 25, r: 45, dps: 12 }, { wait: 20, shrink: 25, r: 6, dps: 16 }];
const zone = { cx: 0, cz: 0, r: MAP_R, ncx: 0, ncz: 0, nr: MAP_R, ph: -1, t: 0, mode: 'wait', dps: 0, scx: 0, scz: 0, sr: MAP_R };
function zoneNext() {
  zone.ph++; if (zone.ph >= PHASES.length) { zone.ph = PHASES.length - 1; return; }
  const P = PHASES[zone.ph]; zone.scx = zone.cx; zone.scz = zone.cz; zone.sr = zone.r;
  const a = Math.random() * TAU, off = Math.random() * Math.max(0, zone.r - P.r) * 0.75;
  zone.ncx = zone.cx + Math.cos(a) * off; zone.ncz = zone.cz + Math.sin(a) * off; zone.nr = P.r; zone.mode = 'wait'; zone.t = P.wait; zone.dps = P.dps;
  toast('منطقة آمنة جديدة على الخريطة');
}
function updateZone(dt) {
  if (zone.ph < 0) { zoneNext(); return; }
  zone.t -= dt;
  if (zone.mode === 'wait') { if (zone.t <= 0) { zone.mode = 'shrink'; zone.t = PHASES[zone.ph].shrink; toast('⚠ الدائرة تضيق!'); } }
  else { const k = 1 - clamp(zone.t / PHASES[zone.ph].shrink, 0, 1); zone.cx = lerp(zone.scx, zone.ncx, k); zone.cz = lerp(zone.scz, zone.ncz, k); zone.r = lerp(zone.sr, zone.nr, k); if (zone.t <= 0) { if (zone.ph >= PHASES.length - 1) { zone.t = 9999; } else zoneNext(); } }
  for (const e of ents) if (e.alive && !e.air) { if (Math.hypot(e.x - zone.cx, e.z - zone.cz) > zone.r) { e.hp -= zone.dps * dt; if (e.isPlayer) flash(0.25); if (e.hp <= 0) kill(e, null, ''); } }
}
const zoneMesh = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 220, 64, 1, true), new THREE.MeshBasicMaterial({ color: 0x2f7bff, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false, fog: false }));
zoneMesh.position.y = 60; zoneMesh.visible = false; scene.add(zoneMesh);
const nextRing = new THREE.Mesh(new THREE.RingGeometry(0.985, 1, 64), new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide, transparent: true, opacity: 0.6, fog: false }));
nextRing.rotation.x = -Math.PI / 2; nextRing.visible = false; scene.add(nextRing);

/* ================= bots ================= */
let shotKick = 0, hitT = 0, flashT = 0;
const plane = { sx: 0, sz: 0, dx: 1, dz: 0, spd: 38, len: 1120, t: 0, mesh: null };
const planePos = () => [plane.sx + plane.dx * plane.spd * plane.t, plane.sz + plane.dz * plane.spd * plane.t];
function setupPlane() {
  const th = Math.random() * TAU; plane.dx = Math.cos(th); plane.dz = Math.sin(th);
  const off = rand(-130, 130), px = -plane.dz, pz = plane.dx;
  plane.sx = -plane.dx * 560 + px * off; plane.sz = -plane.dz * 560 + pz * off; plane.t = 0;
  const g = new THREE.Group(); const m = stdMat(0xc9ccd0, 0.5, 0.3), m2 = stdMat(0x2d3b57, 0.5, 0.3);
  const add = (geo, mat, x, y, z) => { const o = new THREE.Mesh(geo, mat); o.position.set(x, y, z); g.add(o); return o; };
  const fus = add(new THREE.CylinderGeometry(2.4, 2, 24, 12), m, 0, 0, 0); fus.rotation.x = Math.PI / 2; add(new THREE.ConeGeometry(2.4, 5, 12), m2, 0, 0, 14.5).rotation.x = Math.PI / 2;
  add(new THREE.BoxGeometry(34, 0.5, 5), m, 0, -0.5, 1); add(new THREE.BoxGeometry(11, 0.4, 3.5), m, 0, 0, -11); add(new THREE.BoxGeometry(0.5, 5, 3.5), m2, 0, 2.5, -11);
  g.rotation.y = Math.atan2(plane.dx, plane.dz); g.position.y = 170; scene.add(g); plane.mesh = g;
}
function makeBots() {
  const names = NAMES.slice().sort(() => Math.random() - 0.5);
  for (let i = 0; i < 50; i++) {
    const b = mkEnt(false, names[i % names.length] + (i >= names.length ? i : ''), 1000 + i * 37);
    const T0 = Math.random() < 0.8 ? pick(TOWNS) : { x: rand(-300, 300), z: rand(-300, 300), r: 40 };
    const a = Math.random() * TAU, rr = Math.sqrt(Math.random()) * T0.r * 0.7; b.tx = T0.x + Math.cos(a) * rr; b.tz = T0.z + Math.sin(a) * rr;
    const tc = ((b.tx - plane.sx) * plane.dx + (b.tz - plane.sz) * plane.dz) / plane.spd;
    b.jumpAt = clamp(tc - rand(0, 7), 1.5, 27); b.state = 'plane'; ents.push(b); aliveN++;
  }
}
function jumpBot(b) { const [px, pz] = planePos(); b.jx = px; b.jz = pz; b.x = px; b.z = pz; b.y = 170; const d = Math.hypot(b.tx - px, b.tz - pz); b.fallDur = clamp(d / 20, 10, 42); b.fallT = 0; b.state = 'chute'; b.air = true; }
function updateDrop(b, dt) {
  if (b.state === 'plane') { const [px, pz] = planePos(); b.x = px; b.z = pz; b.y = 170; if (plane.t >= b.jumpAt) jumpBot(b); return; }
  b.fallT += dt; const k = clamp(b.fallT / b.fallDur, 0, 1), e = 1 - (1 - k) * (1 - k);
  b.x = lerp(b.jx, b.tx, e); b.z = lerp(b.jz, b.tz, e); const g = groundH(b.x, b.z); b.y = lerp(170, g, k);
  b.yaw = Math.atan2(b.tx - b.jx, b.tz - b.jz);
  if (k >= 1) { b.air = false; b.state = 'play'; b.y = g; const p = pushOut(b.x, b.z, 0.42, b.y); b.x = p[0]; b.z = p[1]; if (groundH(b.x, b.z) < -0.8) { b.x *= 0.97; b.z *= 0.97; } b.thinkT = 0; }
}
function route(b, gx, gz) {
  const bb = inBuilding(b.x, b.z), gb = inBuilding(gx, gz), wp = [];
  if (bb && bb !== gb) { const d = bb.doors[0]; wp.push([d.ix, d.iz], [d.ox, d.oz]); }
  if (gb && gb !== bb) { const d = gb.doors[0]; wp.push([d.ox, d.oz], [d.ix, d.iz]); }
  wp.push([gx, gz]); b.wp = wp;
}
const dist2 = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
function needWeapon(b) { return !b.weapons[0] && !b.weapons[1]; }
function botThink(b) {
  const D = DIFF[settings.diff]; const w = curW(b);
  // enemy search
  let seen = null, bd = 1e9;
  for (const e of ents) { if (e === b || !e.alive || e.air) continue; const d = dist2(b, e); if (d < D.sight && d < bd && !(e.isPlayer && e.hiddenInBush)) { if (losClear(b, e)) { seen = e; bd = d; } } }
  if (seen) { if (b.target !== seen) { b.target = seen; b.reactT = D.react * rand(0.7, 1.3); } b.seeT = 0; }
  else if (b.target) { b.seeT += 0.3; if (b.seeT > 4 || !b.target.alive) { b.target = null; } }
  // weapon switching
  if (w && w.mag <= 0 && b.ammo[WEAPONS[w.t].ammo] <= 0) { const o = b.weapons[1 - b.cur]; if (o && (o.mag > 0 || b.ammo[WEAPONS[o.t].ammo] > 0)) b.cur = 1 - b.cur; }
  if (b.target && b.seeT < 0.5) return;
  // heal
  if (!b.target && b.hp < 65 && !b.healKind) { if (b.meds.kit && b.hp < 50) { b.healKind = 'kit'; b.healT = 5; return; } if (b.meds.band && b.hp < 70) { b.healKind = 'band'; b.healT = 2.5; return; } }
  // goal
  const dz = Math.hypot(b.x - zone.ncx, b.z - zone.ncz), outNow = Math.hypot(b.x - zone.cx, b.z - zone.cz) > zone.r - 8;
  if (outNow || dz > zone.nr - 12 && (zone.mode === 'shrink' || zone.t < 25)) { const a = Math.random() * TAU, rr = Math.random() * zone.nr * 0.5; route(b, zone.ncx + Math.cos(a) * rr, zone.ncz + Math.sin(a) * rr); b.goalKind = 'zone'; return; }
  if (b.wp.length && b.goalKind !== 'zone' && Math.random() < 0.85) return;
  let best = null, bdist = 1e9;
  const wantW = needWeapon(b), cw = curW(b), lowAmmo = cw && b.ammo[WEAPONS[cw.t].ammo] < 30 && cw.mag < 10;
  for (const it of items) {
    const d = Math.hypot(it.x - b.x, it.z - b.z); if (d > (wantW ? 130 : 60) || d > bdist) continue;
    let ok = false;
    if (it.type === 'w') ok = wantW || (!b.weapons[1] || b.weapons[0] === null) || WEAPONS[it.sub].tier > WEAPONS[curW(b).t].tier;
    else if (it.type === 'a') ok = lowAmmo || (cw && it.sub === WEAPONS[cw.t].ammo && b.ammo[it.sub] < 90);
    else if (it.type === 'v') ok = it.sub > b.vest.lvl; else if (it.type === 'h') ok = it.sub > b.helmet.lvl;
    else ok = b.meds.band + b.meds.kit < 4;
    if (ok) { best = it; bdist = d; }
  }
  if (best) { route(b, best.x, best.z); b.goalKind = 'item'; b.goalItem = best; return; }
  if (wantW) { let bs = null, bdd = 1e9; for (const s of lootSpots) { const d = Math.hypot(s.x - b.x, s.z - b.z); if (d < bdd && d > 3) { bdd = d; bs = s; } } if (bs && Math.random() < 0.6) { route(b, bs.x, bs.z); b.goalKind = 'spot'; return; } }
  const a = Math.random() * TAU, rr = rand(20, 70); let gx = b.x + Math.cos(a) * rr, gz = b.z + Math.sin(a) * rr;
  if (Math.hypot(gx - zone.cx, gz - zone.cz) > zone.r - 10) { gx = zone.cx + rand(-20, 20); gz = zone.cz + rand(-20, 20); }
  route(b, gx, gz); b.goalKind = 'roam';
}
function aiReal(b, dt) {
  const D = DIFF[settings.diff];
  b.thinkT -= dt; if (b.thinkT <= 0) { b.thinkT = 0.28; botThink(b); }
  updateWeapon(b, dt);
  if (b.healKind) { b.healT -= dt; b.speed = 0; if (b.healT <= 0) { if (b.healKind === 'kit' && b.meds.kit) { b.hp = Math.min(100, b.hp + 75); b.meds.kit--; } else if (b.meds.band) { b.hp = Math.min(75, Math.max(b.hp, b.hp + 15)); b.meds.band--; } b.healKind = null; } return; }
  let vx = 0, vz = 0, spd = 3.8;
  const tg = b.target && b.target.alive && b.seeT < 3 ? b.target : null; const w = curW(b);
  if (tg) {
    const dx = tg.x - b.x, dz = tg.z - b.z, d = Math.hypot(dx, dz) || 1, ty = Math.atan2(dx, dz);
    let df = ty - b.yaw; while (df > Math.PI) df -= TAU; while (df < -Math.PI) df += TAU; b.yaw += clamp(df, -7 * dt, 7 * dt);
    b.pitch = clamp(Math.atan2((tg.y + 1.2) - (b.y + 1.5), d), -0.5, 0.5);
    const W = w ? WEAPONS[w.t] : null; const want = !W ? 8 : W.range < 60 ? 12 : W.tier <= 2 ? 25 : W.tier === 5 ? 90 : 45;
    const fx = dx / d, fz = dz / d; b.strafeT -= dt; if (b.strafeT <= 0) { b.strafeT = rand(0.8, 2); b.strafe = Math.random() < 0.5 ? 1 : -1; }
    if (d > want * 1.25) { vx = fx; vz = fz; spd = 5.2; } else if (d < want * 0.55) { vx = -fx * 0.8; vz = -fz * 0.8; spd = 3.6; } else { vx = -fz * b.strafe; vz = fx * b.strafe; spd = 2.8; }
    if (!W) { vx = fx; vz = fz; spd = 5.5; }
    b.reactT -= dt;
    if (W && b.reactT <= 0 && b.seeT < 0.6 && Math.abs(df) < 0.14 && w.rl <= 0) {
      if (b.restT > 0) b.restT -= dt; else {
        b.burstT -= dt; if (b.burstT <= 0) { b.restT = rand(0.25, W.auto ? 0.9 : 0.4); b.burstT = rand(0.5, 1.3); }
        else if (w.cd <= 0 && w.mag > 0 && d < W.range * 0.85) {
          const er = D.err * (0.7 + d / 60); const ay = Math.atan2(dx, dz) + (Math.random() - 0.5) * 2 * er, ap = b.pitch + (Math.random() - 0.5) * er;
          shoot(b, b.x, b.y + 1.5, b.z, Math.cos(ap) * Math.sin(ay), Math.sin(ap), Math.cos(ap) * Math.cos(ay));
        } else if (w.mag <= 0) startReload(b);
      }
    }
    if (w && w.mag <= 0 && w.rl <= 0 && b.ammo[W.ammo] > 0 && (!tg || dist2(b, tg) > 15)) startReload(b);
  } else {
    if (w && w.mag < WEAPONS[w.t].mag * 0.4 && b.ammo[WEAPONS[w.t].ammo] > 0) startReload(b);
    if (b.wp.length) {
      const q = b.wp[0], dx = q[0] - b.x, dz = q[1] - b.z, d = Math.hypot(dx, dz);
      if (d < (b.wp.length > 1 ? 0.9 : 1.2)) { b.wp.shift(); } else { vx = dx / d; vz = dz / d; spd = b.goalKind === 'zone' ? 6 : 4.2; let df = Math.atan2(dx, dz) - b.yaw; while (df > Math.PI) df -= TAU; while (df < -Math.PI) df += TAU; b.yaw += clamp(df, -6 * dt, 6 * dt); b.pitch *= 0.9; }
    }
  }
  if (b.sideT > 0) { b.sideT -= dt; const t = vx; vx = -vz * b.strafe + vx * 0.2; vz = t * b.strafe + vz * 0.2; }
  const x0 = b.x, z0 = b.z;
  if (vx || vz) { const l = Math.hypot(vx, vz); moveEnt(b, vx / l * spd, vz / l * spd, dt); }
  b.speed = Math.hypot(b.x - x0, b.z - z0) / Math.max(dt, 0.001);
  b.stuckT += dt; if (b.stuckT > 0.8) { if ((vx || vz) && Math.hypot(b.x - b.lx, b.z - b.lz) < 0.6) { b.sideT = 0.7; b.strafe = Math.random() < 0.5 ? 1 : -1; if (b.wp.length > 1 && Math.random() < 0.3) b.wp.shift(); } b.lx = b.x; b.lz = b.z; b.stuckT = 0; }
  b.y = groundH(b.x, b.z);
  // pickups
  for (let i = items.length - 1; i >= 0; i--) { const it = items[i]; if (Math.abs(it.x - b.x) < 1.4 && Math.abs(it.z - b.z) < 1.4) { if (tryPickup(b, it, false)) { removeItem(i); if (b.goalItem === it) b.wp = []; } } }
  // crouch walking when slow? keep stand
}
function aiFar(b, dt) {
  b.thinkT -= dt;
  if (b.thinkT <= 0) {
    b.thinkT = rand(1.5, 3);
    const outNow = Math.hypot(b.x - zone.cx, b.z - zone.cz) > zone.r - 10, nxt = Math.hypot(b.x - zone.ncx, b.z - zone.ncz) > zone.nr - 15;
    if (outNow || (nxt && (zone.mode === 'shrink' || zone.t < 30))) { const a = Math.random() * TAU, rr = Math.random() * zone.nr * 0.5; b.tx = zone.ncx + Math.cos(a) * rr; b.tz = zone.ncz + Math.sin(a) * rr; }
    else if (b.gear < 5) { let bt = TOWNS[0], bd = 1e9; for (const t of TOWNS) { const d = Math.hypot(t.x - b.x, t.z - b.z) + Math.random() * 60; if (d < bd) { bd = d; bt = t; } } b.tx = bt.x + rand(-20, 20); b.tz = bt.z + rand(-20, 20); }
    else { const a = Math.random() * TAU, rr = Math.random() * zone.r * 0.7; b.tx = zone.cx + Math.cos(a) * rr; b.tz = zone.cz + Math.sin(a) * rr; }
    if (b.hp < 60 && b.meds.band + b.meds.kit > 0) { if (b.meds.kit && b.hp < 50) { b.meds.kit--; b.hp = Math.min(100, b.hp + 70); } else if (b.meds.band) { b.meds.band--; b.hp = Math.min(75, b.hp + 15); } }
  }
  const dx = b.tx - b.x, dz = b.tz - b.z, d = Math.hypot(dx, dz);
  if (d > 2) { const nx = b.x + dx / d * 5 * dt, nz = b.z + dz / d * 5 * dt; if (groundH(nx, nz) > -0.8 && Math.hypot(nx, nz) < MAP_R - 10) { b.x = nx; b.z = nz; } else b.thinkT = 0; b.yaw = Math.atan2(dx, dz); }
  b.y = groundH(b.x, b.z);
  let inTown = null; for (const t of TOWNS) if (Math.hypot(t.x - b.x, t.z - b.z) < t.r) inTown = t;
  if (inTown && b.gear < 6) { b.lootT += dt; if (b.lootT > 5) { b.lootT = 0; giveRandom(b); } }
  b.duelT -= dt;
  if (b.duelT <= 0) {
    b.duelT = 2.5;
    for (const o of ents) {
      if (o === b || !o.alive || o.air || o.tier !== 'far' || o.isPlayer) continue; if (Math.hypot(o.x - b.x, o.z - b.z) > 32) continue;
      if (!curW(b) && !curW(o)) continue;
      const pa = gearScore(b), pb = gearScore(o), win = Math.random() < pa / (pa + pb) ? b : o, lose = win === b ? o : b;
      for (let k = 0; k < 3; k++) setTimeout(() => sfx('shot', b.x, b.z, 0.8), k * 180);
      win.hp -= rand(5, 55) * clamp(gearScore(lose) / gearScore(win), 0.3, 1.5); if (win.hp < 8) win.hp = 8;
      const cw = curW(win); kill(lose, win, cw ? WEAPONS[cw.t].n : ''); break;
    }
  }
}

/* ================= player ================= */
let joy = { x: 0, y: 0 }, keys = {}, fireHeld = false, fireEdge = false, jumpReq = false, pickReq = false, lookDX = 0, lookDY = 0;
function newPlayer() {
  player = mkEnt(true, 'أنتِ', 7); player.seed = [11, 27, 53, 81][look]; player.state = 'plane'; ents.push(player); aliveN++;
  player.air = true; player.pitch = -0.3; player.yaw = Math.atan2(plane.dx, plane.dz); player.pickCand = null;
}
function playerJump() { if (player.state !== 'plane') return; const [px, pz] = planePos(); player.x = px; player.z = pz; player.y = 170; player.state = 'chute'; player.fallT = 0; state = 'play'; toast('استخدمي العصا للأمام للغطس، وللجانب للتوجيه'); }
function usePlayerHeal(kind) {
  if (state !== 'play' || player.healKind || !player.alive) return;
  if (kind === 'band' && player.meds.band > 0 && player.hp < 75) { player.healKind = 'band'; player.healT = 2.5; player.healMax = 2.5; }
  else if (kind === 'kit' && player.meds.kit > 0 && player.hp < 100) { player.healKind = 'kit'; player.healT = 5; player.healMax = 5; }
  else toast(kind === 'band' && player.hp >= 75 ? 'الضمادات تعالج حتى ٧٥ فقط' : 'لا يوجد');
}
function updatePlayer(dt) {
  const p = player;
  const zf = p.state === 'play' ? (camera.fov / 70) : 1; p.ads = !!p.ads && p.state === 'play' && p.alive && !!curW(p); p.adsT = lerp(p.adsT || 0, p.ads ? 1 : 0, clamp(dt * 10, 0, 1));
  const lk = settings.sens * (0.35 + 0.65 * zf); p.yaw -= lookDX * 0.0055 * lk; p.pitch = clamp(p.pitch - lookDY * 0.0045 * lk, -1.15, 1.2); lookDX = lookDY = 0;
  if (keys.ArrowLeft) p.yaw += 2 * dt; if (keys.ArrowRight) p.yaw -= 2 * dt;
  let mx = joy.x, my = joy.y; if (keys.KeyW) my += 1; if (keys.KeyS) my -= 1; if (keys.KeyD) mx += 1; if (keys.KeyA) mx -= 1;
  const ml = Math.hypot(mx, my); if (ml > 1) { mx /= ml; my /= ml; }
  const fx = Math.sin(p.yaw), fz = Math.cos(p.yaw), rx = -Math.cos(p.yaw), rz = Math.sin(p.yaw);
  if (p.state === 'plane') { const [px, pz] = planePos(); p.x = px; p.z = pz; p.y = 170; if (jumpReq || plane.t > plane.len / plane.spd) { jumpReq = false; playerJump(); } jumpReq = false; return; }
  if (p.state === 'chute') {
    const dive = clamp(my, 0, 1), hs = 12 + 20 * dive, vs = 9 + 28 * dive; p.fallT += dt;
    const g = groundH(p.x, p.z); let h2 = hs, v2 = vs; if (p.y - g < 90) { h2 = Math.min(hs, 18); v2 = Math.min(vs, 9 + (p.y - g) * 0.1); }
    p.x += (fx * (my > 0 ? h2 : 6) + rx * mx * 9) * dt; p.z += (fz * (my > 0 ? h2 : 6) + rz * mx * 9) * dt; p.y -= v2 * dt; p.chute = (p.y - g) < 90 || dive < 0.3;
    const r = Math.hypot(p.x, p.z); if (r > MAP_R + 80) { p.x *= (MAP_R + 80) / r; p.z *= (MAP_R + 80) / r; }
    if (p.y <= g + 0.05) { p.state = 'play'; p.air = false; p.pitch = 0; p.y = Math.max(g, 0); state = 'play'; toast('هبطتِ! ابحثي عن سلاح'); if (groundH(p.x, p.z) < -1) { p.x *= 0.95; p.z *= 0.95; } }
    return;
  }
  // ground
  const wantFire0 = fireHeld || keys.fire;
  const run = (ml > 0.93 && my > 0.25) || keys.ShiftLeft;
  if (run && !p.sprintLock) p.autoSpr = true; else if (!run) p.autoSpr = false;
  p.prone = !!keys.prone; p.crouch = !!keys.crouch || p.prone;
  let sp = !!(p.autoSpr || keys.sprint) && ml > 0.1 && !p.crouch && !p.healKind && !wantFire0 && p.reloadT === undefined;
  if (p.adsT > 0.5) sp = false;
  p.sprint = sp;
  let spd = p.prone ? 1.2 : p.crouch ? 2.1 : sp ? 8.4 : (ml > 0.6 ? 5.6 : 4.0 * clamp(ml / 0.6 + 0.15, 0.35, 1));
  if (!p.prone && !p.crouch && !sp && ml > 0.1) spd = Math.max(spd, 2.2);
  if (p.healKind) spd *= 0.55; if (p.y > groundH(p.x, p.z) + 0.2) spd *= 0.92; if (p.ads) spd *= 0.6;
  const tvx = (fx * my + rx * mx) * spd, tvz = (fz * my + rz * mx) * spd; const acc = ml > 0.05 ? 7 : 11; p.vx = lerp(p.vx || 0, tvx, clamp(dt * acc, 0, 1)); p.vz = lerp(p.vz || 0, tvz, clamp(dt * acc, 0, 1));
  const x0 = p.x, z0 = p.z; moveEnt(p, p.vx, p.vz, dt); p.speed = Math.hypot(p.x - x0, p.z - z0) / Math.max(dt, 0.001);
  const g = groundH(p.x, p.z);
  if ((jumpReq || keys.Space) && p.y <= g + 0.05) { if (p.crouch) { keys.crouch = false; keys.prone = false; } else p.vy = 5.4; }
  jumpReq = false; p.vy -= 16 * dt; p.y += p.vy * dt; if (p.y < g) { p.y = g; p.vy = 0; }
  updateWeapon(p, dt);
  if (p.healKind) { p.healT -= dt; if (p.healT <= 0) { if (p.healKind === 'kit') { p.hp = Math.min(100, p.hp + 75); p.meds.kit--; } else { p.hp = Math.min(75, Math.max(p.hp, p.hp + 15)); p.meds.band--; } p.healKind = null; toast('تم العلاج'); } }
  // firing with soft aim assist
  const w = curW(p), wantFire = fireHeld || keys.fire;
  if (w && wantFire && !p.healKind) {
    const W = WEAPONS[w.t];
    let tgt = null, bs = 1e9; for (const e of ents) { if (e === p || !e.alive || e.air) continue; const dx = e.x - p.x, dz = e.z - p.z, d = Math.hypot(dx, dz); if (d > Math.min(W.range, 110)) continue; let da = Math.atan2(dx, dz) - p.yaw; while (da > Math.PI) da -= TAU; while (da < -Math.PI) da += TAU; if (Math.abs(da) < 0.38 && Math.abs(da) + d * 0.001 < bs) { bs = Math.abs(da) + d * 0.001; tgt = e; } }
    if (tgt && settings.assist !== false) { const dx = tgt.x - p.x, dz = tgt.z - p.z, d = Math.hypot(dx, dz); let da = Math.atan2(dx, dz) - p.yaw; while (da > Math.PI) da -= TAU; while (da < -Math.PI) da += TAU; p.yaw += da * clamp(dt * 4, 0, 1); p.pitch += (Math.atan2(tgt.y + 1.25 - (p.y + 1.5), d) - p.pitch) * clamp(dt * 4, 0, 1); }
    if (w.cd <= 0 && w.mag > 0 && w.rl <= 0 && (W.auto || fireEdge)) {
      const head = new THREE.Vector3(p.x, p.y + (p.crouch ? 1.15 : 1.55), p.z);
      const d = new THREE.Vector3(Math.cos(p.pitch) * Math.sin(p.yaw), Math.sin(p.pitch), Math.cos(p.pitch) * Math.cos(p.yaw));
      const o = head.clone().addScaledVector(d, 3.5); const r = castRay(o.x, o.y, o.z, d.x, d.y, d.z, 250, p);
      const mo = new THREE.Vector3(p.x + Math.sin(p.yaw) * 0.5, head.y - 0.15, p.z + Math.cos(p.yaw) * 0.5);
      let dir = new THREE.Vector3(r.x - mo.x, r.y - mo.y, r.z - mo.z); if (dir.length() < 5) dir = d.clone(); dir.normalize();
      shoot(p, mo.x, mo.y, mo.z, dir.x, dir.y, dir.z);
    } else if (w.mag <= 0 && w.rl <= 0) startReload(p);
  }
  fireEdge = false;
  // pickups
  p.pickCand = null; let bd = 3;
  for (let i = items.length - 1; i >= 0; i--) {
    const it = items[i], d = Math.hypot(it.x - p.x, it.z - p.z); if (d > 3) continue;
    const auto = it.type === 'a' || it.type === 'm' || (it.type === 'w' && !it.fresh && p.weapons.indexOf(null) >= 0);
    if (auto && d < 1.9) { if (tryPickup(p, it, false)) { sfx('pick'); toast('+ ' + itemName(it)); removeItem(i); continue; } }
    if (d < bd && (it.type === 'w' || it.type === 'v' || it.type === 'h')) { bd = d; p.pickCand = it; }
  }
  if (pickReq) { pickReq = false; if (p.pickCand) { const idx = items.indexOf(p.pickCand); if (tryPickup(p, p.pickCand, true)) { sfx('pick'); removeItem(idx); } } }
}
function removeItem(i) { const it = items[i]; if (it.mesh) { scene.remove(it.mesh); } items.splice(i, 1); }

/* ================= HUD ================= */
let toastT = 0;
function toast(msg) { const t = $('toast'); t.textContent = msg; t.style.opacity = 1; clearTimeout(toastT); toastT = setTimeout(() => t.style.opacity = 0, 2200); }
function flash(a = 0.5) { flashT = Math.max(flashT, a); }
function showDir(a) { const el = $('dir'); el.style.opacity = 1; el.dataset.a = a; el.dataset.t = 1; if (navigator.vibrate) try { navigator.vibrate(30); } catch (e) { } }
function hitMarker(head) { const h = $('hitm'); h.className = head ? 'head' : ''; h.style.opacity = 1; hitT = 0.15; sfx('hit'); }
function updateHudCounts() { $('alive').textContent = aliveN; $('kills').textContent = player ? player.kills : 0; }
function updateHud() {
  const p = player; if (!p) return;
  $('hpFill').style.width = clamp(p.hp, 0, 100) + '%'; $('hpTxt').textContent = Math.ceil(Math.max(0, p.hp));
  $('arFill').style.width = (p.vest.lvl ? clamp(p.vest.dur / [1, 60, 80, 100][p.vest.lvl] * 100, 0, 100) : 0) + '%'; $('arTxt').textContent = (p.vest.lvl ? '🛡' + p.vest.lvl : '') + (p.helmet.lvl ? ' ⛑' + p.helmet.lvl : '');
  for (let i = 0; i < 2; i++) { const w = p.weapons[i], el = $('ws' + i); el.textContent = w ? WEAPONS[w.t].n : '—'; el.className = 'ws' + (p.cur === i ? ' on' : ''); }
  const w = curW(p); $('ammoTxt').textContent = w ? (w.rl > 0 ? '⟳' : w.mag) + ' / ' + p.ammo[WEAPONS[w.t].ammo] : '';
  $('bandBtn').textContent = '🩹 ' + p.meds.band; $('kitBtn').textContent = '➕ ' + p.meds.kit;
  const pb = $('pickBtn'); if (p.pickCand && state === 'play') { pb.style.display = 'block'; pb.textContent = 'خدي: ' + itemName(p.pickCand); } else pb.style.display = 'none';
  const cb = $('cast'); if (p.healKind) { cb.style.display = 'block'; cb.firstElementChild.style.width = (1 - p.healT / p.healMax) * 100 + '%'; } else cb.style.display = 'none';
  let zt = ''; if (zone.ph >= 0) { const s = Math.max(0, Math.ceil(zone.t)), mm = Math.floor(s / 60), ss = ('0' + (s % 60)).slice(-2); zt = zone.mode === 'wait' ? 'الدائرة تضيق بعد ' + mm + ':' + ss : 'الدائرة تضيق الآن! ' + mm + ':' + ss; if (Math.hypot(p.x - zone.cx, p.z - zone.cz) > zone.r && p.alive && !p.air && state === 'play') zt = '⚠ خارج المنطقة الآمنة! ادخلي الدائرة'; }
  $('zoneTxt').textContent = zt; $('bf').className = (p.alive && state === 'play' && Math.hypot(p.x - zone.cx, p.z - zone.cz) > zone.r) ? 'out' : '';
  $('planeBtn').style.display = p.state === 'plane' ? 'block' : 'none'; $('combat').style.display = p.state === 'play' ? 'block' : 'none';
  $('crouchBtn').textContent = keys.crouch ? '⬇' : '🧎'; $('proneBtn').style.background = keys.prone ? 'rgba(255,170,30,.8)' : ''; $('scopeBtn').style.background = p.ads ? 'rgba(255,170,30,.8)' : '';
  const zl = zoomList(p), big = p.ads && zl && curZoomFov(p) <= 22; $('zoomBtn').style.display = p.ads && zl && zl.length > 1 ? 'flex' : 'none'; if (zl) $('zoomBtn').textContent = zl[Math.min(p.zi || 0, zl.length - 1)][1];
  $('scopeOv').style.display = big && p.adsT > 0.8 ? 'block' : 'none'; $('redDot').style.display = p.ads && !big && p.adsT > 0.6 ? 'block' : 'none'; $('cross').style.display = p.ads ? 'none' : 'block'; $('sprintBtn').classList.toggle('on', !!p.sprintLock || !!p.sprint);
  updateHudCounts(); drawMini();
}
const mini = $('mini'), mg = mini.getContext('2d');
function drawMini() {
  const S = mini.width, k = S / 1040, c = S / 2; mg.clearRect(0, 0, S, S);
  mg.save(); mg.beginPath(); mg.arc(c, c, c - 1, 0, TAU); mg.clip(); mg.fillStyle = '#1b4a63'; mg.fillRect(0, 0, S, S);
  mg.fillStyle = '#6f8c4e'; mg.beginPath(); mg.arc(c, c, 470 * k, 0, TAU); mg.fill(); mg.fillStyle = 'rgba(255,255,255,.75)'; mg.font = '9px sans-serif'; mg.textAlign = 'center';
  for (const t of TOWNS) { mg.fillStyle = '#4a5d38'; mg.beginPath(); mg.arc(c + t.x * k, c + t.z * k, t.r * k * 0.5, 0, TAU); mg.fill(); }
  mg.strokeStyle = '#3b8cff'; mg.lineWidth = 2; mg.beginPath(); mg.arc(c + zone.cx * k, c + zone.cz * k, zone.r * k, 0, TAU); mg.stroke();
  mg.strokeStyle = '#fff'; mg.lineWidth = 1.5; mg.beginPath(); mg.arc(c + zone.ncx * k, c + zone.ncz * k, zone.nr * k, 0, TAU); mg.stroke();
  if (player.state === 'plane') { mg.strokeStyle = '#fff'; mg.setLineDash([4, 3]); mg.beginPath(); mg.moveTo(c + plane.sx * k, c + plane.sz * k); mg.lineTo(c + (plane.sx + plane.dx * plane.len) * k, c + (plane.sz + plane.dz * plane.len) * k); mg.stroke(); mg.setLineDash([]); }
  mg.translate(c + player.x * k, c + player.z * k); mg.rotate(-player.yaw + Math.PI); mg.fillStyle = '#ffb020'; mg.beginPath(); mg.moveTo(0, -7); mg.lineTo(5, 6); mg.lineTo(-5, 6); mg.closePath(); mg.fill();
  mg.restore();
}

/* ================= input ================= */
const hud = $('hud'); let moveId = null, lookId = null, fireId = null, jc = { x: 0, y: 0 }, lastLook = { x: 0, y: 0 };
const JR = 56; const PX = (e) => rotMode ? e.clientY : e.clientX, PY = (e) => rotMode ? innerWidth - e.clientX : e.clientY;
function onBtn(id, fn) { const el = $(id); el.addEventListener('pointerdown', (e) => { e.stopPropagation(); e.preventDefault(); initAudio(); fn(e); }); }
hud.addEventListener('pointerdown', (e) => {
  if (state === 'lobby' || e.target.closest('.btn')) return; initAudio();
  if (PX(e) < VW() * 0.42 && moveId === null) { moveId = e.pointerId; jc = { x: PX(e), y: PY(e) }; const b = $('joyBase'); b.style.display = 'block'; b.style.left = PX(e) - JR + 'px'; b.style.top = PY(e) - JR + 'px'; $('joyKnob').style.transform = 'translate(0,0)'; }
  else if (lookId === null && PX(e) >= VW() * 0.42) { lookId = e.pointerId; lastLook = { x: PX(e), y: PY(e) }; }
});
addEventListener('pointermove', (e) => {
  if (e.pointerId === moveId) { let dx = PX(e) - jc.x, dy = PY(e) - jc.y; const l = Math.hypot(dx, dy); if (l > JR) { dx *= JR / l; dy *= JR / l; } joy.x = dx / JR; joy.y = -dy / JR; $('joyKnob').style.transform = `translate(${dx}px,${dy}px)`; }
  else if (e.pointerId === lookId || e.pointerId === fireId) { const L = e.pointerId === lookId ? lastLook : (lastLook2 = lastLook2 || { x: PX(e), y: PY(e) }); lookDX += PX(e) - L.x; lookDY += PY(e) - L.y; L.x = PX(e); L.y = PY(e); }
  else if (document.pointerLockElement) { lookDX += e.movementX; lookDY += e.movementY; }
});
let lastLook2 = null;
function endPtr(e) { if (e.pointerId === moveId) { moveId = null; joy.x = joy.y = 0; $('joyBase').style.display = 'none'; } if (e.pointerId === lookId) lookId = null; if (e.pointerId === fireId) { fireId = null; fireHeld = false; lastLook2 = null; $('fireBtn').classList.remove('down'); } }
addEventListener('pointerup', endPtr); addEventListener('pointercancel', endPtr);
onBtn('fireBtn', (e) => { fireHeld = true; fireEdge = true; fireId = e.pointerId; lastLook2 = { x: PX(e), y: PY(e) }; $('fireBtn').classList.add('down'); });
function zoomList(p) { const w = curW(p); return w ? ZOOMS[w.t] : null; }
function curZoomFov(p) { const z = zoomList(p); if (!z) return 70; return z[Math.min(p.zi || 0, z.length - 1)][0]; }
function setAds(v) { const p = player; if (!p || p.state !== 'play' || !p.alive) return; if (v && !curW(p)) { toast('لا يوجد سلاح'); return; } p.ads = v; if (v) { const z = zoomList(p); p.zi = Math.min(p.zi || 0, z.length - 1); } }
onBtn('scopeBtn', () => setAds(!(player && player.ads)));
onBtn('zoomBtn', () => { const p = player; const z = p && zoomList(p); if (!z) return; p.zi = ((p.zi || 0) + 1) % z.length; toast('التكبير ' + z[p.zi][1]); });
onBtn('proneBtn', () => { keys.prone = !keys.prone; if (keys.prone) keys.crouch = false; });
onBtn('sprintBtn', () => { if (!player) return; player.sprintLock = !player.sprintLock; keys.sprint = player.sprintLock; $('sprintBtn').classList.toggle('on', player.sprintLock); });
onBtn('viewBtn', () => { settings.fpp = !settings.fpp; saveSettings(); toast(settings.fpp ? 'منظور الشخص الأول' : 'منظور الشخص الثالث'); });
onBtn('swapBtn', () => { settings.side = -settings.side; saveSettings(); });
onBtn('jumpBtn', () => { jumpReq = true; }); onBtn('planeBtn', () => { jumpReq = true; });
onBtn('crouchBtn', () => { keys.crouch = !keys.crouch; if (keys.crouch) keys.prone = false; }); onBtn('reloadBtn', () => { if (player) startReload(player); });
onBtn('pickBtn', () => { pickReq = true; }); onBtn('bandBtn', () => usePlayerHeal('band')); onBtn('kitBtn', () => usePlayerHeal('kit'));
onBtn('ws0', () => { if (player && player.weapons[0]) player.cur = 0; }); onBtn('ws1', () => { if (player && player.weapons[1]) player.cur = 1; });
onBtn('pauseBtn', () => setPause(true)); $('resumeBtn').onclick = () => setPause(false); $('quitBtn').onclick = () => location.reload();
function setPause(v) { paused = v; $('pausePanel').style.display = v ? 'flex' : 'none'; }
document.addEventListener('visibilitychange', () => { if (document.hidden && state === 'play') setPause(true); });
addEventListener('keydown', (e) => { keys[e.code] = true; if (e.code === 'KeyR' && player) startReload(player); if (e.code === 'Digit1' && player && player.weapons[0]) player.cur = 0; if (e.code === 'Digit2' && player && player.weapons[1]) player.cur = 1; if (e.code === 'KeyE') pickReq = true; if (e.code === 'KeyC') keys.crouch = !keys.crouch; if (e.code === 'KeyZ') keys.prone = !keys.prone; if (e.code === 'KeyV') settings.fpp = !settings.fpp; if (e.code === 'KeyQ' && player) setAds(!player.ads); if (e.code === 'KeyH') usePlayerHeal('band'); if (e.code === 'KeyJ') usePlayerHeal('kit'); if (e.code === 'Space' && state === 'plane') jumpReq = true; if (e.code === 'Escape') setPause(!paused); });
addEventListener('keyup', (e) => { keys[e.code] = false; });
canvas.addEventListener('mousedown', (e) => { if (state === 'play' || state === 'plane') { initAudio(); if (e.button === 0) { if (!document.pointerLockElement && e.pointerType === 'mouse') { try { canvas.requestPointerLock(); } catch (x) { } } keys.fire = true; fireEdge = true; } } });
addEventListener('mouseup', () => { keys.fire = false; });
addEventListener('contextmenu', (e) => e.preventDefault());

/* ================= meshes for people ================= */
const chuteG = new THREE.SphereGeometry(2.6, 14, 8, 0, TAU, 0, Math.PI / 2);
const chuteM = new THREE.MeshStandardMaterial({ color: 0xd8572a, roughness: 0.8, side: THREE.DoubleSide });
function ensureMesh(e) {
  if (e.mesh) return e.mesh;
  const h = makeHuman(e.seed); h.chute = new THREE.Mesh(chuteG, chuteM); h.chute.position.y = 4.2; h.chute.visible = false; h.root.add(h.chute);
  scene.add(h.root); e.mesh = h; h.curGun = '?'; return h;
}
function syncMesh(e, dt, show) {
  if (!show) { if (e.mesh && e.mesh.root.visible) e.mesh.root.visible = false; return; }
  const h = ensureMesh(e); h.root.visible = true;
  updateGear(h, e); setHumanGun(h, e.air ? null : (curW(e) ? curW(e).t : null));
  h.root.position.set(e.x, e.y, e.z); h.root.rotation.y = e.yaw;
  if (!e.alive) { h.root.rotation.x = -1.45; h.root.position.y = e.y + 0.18; h.chute.visible = false; h.gunHold.visible = false; return; }
  h.chute.visible = !!e.air || !!e.chute; h.root.position.y = e.air ? e.y - 0.0 : e.y;
  if (e.air) { h.legL.g.rotation.x = 0.3; h.legR.g.rotation.x = 0.15; h.armL.g.rotation.set(-2.6, 0, -0.4); h.armR.g.rotation.set(-2.6, 0, 0.4); h.armL.e.rotation.x = h.armR.e.rotation.x = 0; h.torso.rotation.x = 0; }
  else poseHuman(h, e, dt);
}

/* ================= match flow ================= */
let lobbyH = null, lobbySpot = { x: 0, z: 0 }, lobbyT = 0;
function findOpen() {
  const cands = [[-120, 120], [0, 150], [150, 100], [-150, -120], [90, -130], [-30, 250], [-200, 20]];
  for (const c of cands) for (let k = 0; k < 40; k++) { const x = c[0] + rand(-30, 30), z = c[1] + rand(-30, 30); if (groundH(x, z) > 3 && !overlaps(buildings, x - 8, x + 8, z - 8, z + 8, 4) && !circs.some(q => Math.hypot(q.x - x, q.z - z) < 9)) return { x, z }; }
  return { x: 0, z: 0 };
}
function setupLobby() {
  lobbySpot = findOpen(); if (lobbyH) scene.remove(lobbyH.root);
  lobbyH = makeHuman([11, 27, 53, 81][look]); lobbyH.root.position.set(lobbySpot.x, groundH(lobbySpot.x, lobbySpot.z), lobbySpot.z); scene.add(lobbyH.root);
  setHumanGun(lobbyH, null); poseHuman(lobbyH, { speed: 0, pitch: 0 }, 0);
  lobbyH.root.rotation.y = 0.5;
}
function populateItems() {
  for (const s of lootSpots) { rollItem(s.x, s.z, s.y); if (Math.random() < 0.45) rollItem(s.x + rand(-1, 1), s.z + rand(-1, 1), s.y); }
  for (const t of TOWNS) for (let i = 0; i < 14; i++) { const a = Math.random() * TAU, rr = Math.random() * t.r, x = t.x + Math.cos(a) * rr, z = t.z + Math.sin(a) * rr; if (inBuilding(x, z) || groundH(x, z) < 0.5) continue; rollItem(x, z, groundH(x, z)); }
  for (let i = 0; i < 60; i++) { const a = Math.random() * TAU, rr = Math.random() * 420, x = Math.cos(a) * rr, z = Math.sin(a) * rr; if (inBuilding(x, z) || groundH(x, z) < 1) continue; rollItem(x, z, groundH(x, z)); }
}
function startMatch() {
  ents.length = 0; items.length = 0; aliveN = 0;
  setupPlane(); makeBots(); newPlayer(); populateItems();
  zone.cx = zone.cz = 0; zone.r = MAP_R; zone.ph = -1; zone.t = 0; matchT = 0; zone.mode = 'wait';
  if (lobbyH) lobbyH.root.visible = false;
  $('lobby').style.display = 'none'; $('mmScr').style.display = 'none'; hud.style.display = 'block';
  zoneMesh.visible = true; nextRing.visible = true; state = 'plane'; updateHudCounts();
  toast('اضغطي «اقفز» للنزول، الجزيرة تحت!');
}
function matchmaking() {
  initAudio(); state = 'mm'; $('lobby').style.display = 'none'; $('mmScr').style.display = 'flex';
  let n = 1, cd = 5; const el = $('mmTxt'), tick = setInterval(() => { n = Math.min(51, n + 3 + ((Math.random() * 6) | 0)); el.textContent = 'جاري البحث عن لاعبين... ' + n + ' / ٥١'; if (n >= 51) { clearInterval(tick); const c = setInterval(() => { el.textContent = 'المباراة تبدأ خلال ' + cd + '...'; cd--; if (cd < 0) { clearInterval(c); startMatch(); } }, 700); } }, 160);
}
function endMatch(win, killer) {
  if (state === 'over') return; state = 'over'; if (win) rank = 1;
  const mins = Math.floor(matchT / 60), secs = ('0' + Math.floor(matchT % 60)).slice(-2);
  setTimeout(() => {
    $('endScr').style.display = 'flex'; $('endTitle').textContent = win ? '🏆 آخر ناجية! الفوز لكِ' : 'خسرتِ هذه الجولة';
    $('endStats').innerHTML = `المركز: <b>#${rank}</b> من ٥١<br>الضحايا: <b>${player.kills}</b><br>مدة البقاء: <b>${mins}:${secs}</b>` + (!win && killer && killer !== player ? `<br>قتلك: <b>${killer.name}</b>` : (!win ? '<br>السبب: الدائرة' : ''));
    const best = JSON.parse(localStorage.getItem('jz_best') || '{"rank":99,"kills":0}'); if (rank < best.rank) best.rank = rank; if (player.kills > best.kills) best.kills = player.kills; localStorage.setItem('jz_best', JSON.stringify(best));
  }, win ? 1200 : 2200);
}
$('endBtn').onclick = () => location.reload();

/* ================= camera ================= */
const camV = new THREE.Vector3(), headV = new THREE.Vector3();
function updateCamera(dt) {
  if (state === 'lobby' || state === 'mm') {
    lobbyT += dt * 0.25; const r = 2.7, c = lobbySpot, g = groundH(c.x, c.z);
    camera.position.set(c.x + Math.sin(lobbyT) * r, g + 1.35, c.z + Math.cos(lobbyT) * r); camera.lookAt(c.x, g + 1.0, c.z); return;
  }
  const p = player; if (!p) return;
  if (p.state === 'plane') { const [px, pz] = planePos(); const bx = -plane.dx, bz = -plane.dz; camera.position.set(px + bx * 26 + -plane.dz * 8, 182, pz + bz * 26 + plane.dx * 8); camera.lookAt(px, 168, pz); return; }
  const d = new THREE.Vector3(Math.cos(p.pitch) * Math.sin(p.yaw), Math.sin(p.pitch), Math.cos(p.pitch) * Math.cos(p.yaw));
  const rv = new THREE.Vector3(-Math.cos(p.yaw), 0, Math.sin(p.yaw));
  const dead = !p.alive; const t = Math.min(1, dt * 22), hy = p.prone ? 0.6 : p.crouch ? 1.2 : 1.6;
  if (p.sx === undefined || Math.hypot(p.sx - p.x, p.sz - p.z) > 6) { p.sx = p.x; p.sy = p.y + hy; p.sz = p.z; }
  p.sx += (p.x - p.sx) * t; p.sz += (p.z - p.sz) * t; p.sy += (p.y + hy - p.sy) * Math.min(1, dt * 12);
  headV.set(p.sx, p.sy, p.sz);
  const zf = curZoomFov(p), adsT = p.adsT || 0, scoped = adsT > 0.5 && zf <= 22, fpp = settings.fpp && p.state === 'play';
  let dist = p.state === 'chute' ? 7 : fpp ? 0.02 : lerp(2.8, 2.1, adsT), side = p.state === 'chute' || fpp ? 0 : lerp(0.6, 0.35, adsT) * settings.side;
  if (scoped) { dist = 0.02; side = 0; }
  p.hideSelf = fpp || scoped || (adsT > 0.6 && dist < 1);
  camV.copy(headV).addScaledVector(d, -dist).addScaledVector(rv, side); camV.y += (dist < 0.1 ? 0 : 0.2);
  if (dist > 0.1) {
  const vx = camV.x - headV.x, vy = camV.y - headV.y, vz = camV.z - headV.z, L = Math.hypot(vx, vy, vz);
  const r = castRay(headV.x, headV.y, headV.z, vx / L, vy / L, vz / L, L, p, true); if (r.kind === 2 && r.t < L) { const k = Math.max(0.4, r.t - 0.25) / L; camV.set(headV.x + vx * k, headV.y + vy * k, headV.z + vz * k); } }
  const gg = groundH(camV.x, camV.z) + 0.35; if (camV.y < gg) camV.y = gg;
  if (p.mesh) p.mesh.root.visible = !p.hideSelf || !p.alive;
  camera.position.copy(camV); camera.lookAt(headV.x + d.x * 40 + rv.x * side, headV.y + d.y * 40 + 0.0, headV.z + d.z * 40 + rv.z * side);
  const baseFov = 70 + (p.sprint ? 7 : 0) + shotKick * 2; camera.fov = lerp(baseFov, zf, adsT); camera.updateProjectionMatrix(); shotKick *= 0.85;
}

/* ================= main loop ================= */
let badWin = 0; let last = performance.now(), tierT = 0, hudT = 0, itemT = 0, roofB = null, fpsAcc = 0, fpsN = 0, fpsT = 0;
function frame(now) {
  requestAnimationFrame(frame); const __p0 = performance.now();
  let dt = Math.min(0.05, (now - last) / 1000); last = now; T += dt;
  if (paused) { renderer.render(scene, camera); return; }
  if (state === 'lobby' || state === 'mm') { updateCamera(dt); renderer.render(scene, camera); return; }
  const p = player;
  matchT += dt; plane.t += dt;
  if (plane.mesh) { const [px, pz] = planePos(); plane.mesh.position.set(px, 170, pz); if (plane.t > plane.len / plane.spd + 8) { scene.remove(plane.mesh); plane.mesh = null; } }
  if (state !== 'over' || p.alive) updatePlayer(dt);
  updateZone(dt);
  tierT -= dt; const retier = tierT <= 0; if (retier) tierT = 0.5;
  for (const e of ents) {
    if (e.isPlayer) continue;
    if (!e.alive) { e.deadT = (e.deadT || 0) + dt; continue; }
    if (e.air || e.state === 'plane' || e.state === 'chute') { updateDrop(e, dt); if (e.state === 'play') e.tier = 'far'; continue; }
    const d = Math.hypot(e.x - p.x, e.z - p.z);
    if (retier) { if (e.tier === 'far' && d < 230) { e.tier = 'real'; e.wp = []; e.thinkT = 0; } else if (e.tier === 'real' && d > 280 && !e.target) e.tier = 'far'; }
    if (e.tier === 'real') aiReal(e, dt); else aiFar(e, dt);
  }
  // meshes
  for (const e of ents) {
    if (e.isPlayer) { syncMesh(e, dt, p.state !== 'plane'); continue; }
    const d = Math.hypot(e.x - p.x, e.z - p.z);
    const show = e.alive ? (e.air ? (d < 260 && e.state !== 'plane') : d < 150 && e.tier === 'real') : (d < 120 && (e.deadT || 0) < 40);
    syncMesh(e, dt, show);
  }
  // fx
  for (const m of tracers) if (m.visible) { m.userData.life -= dt; if (m.userData.life <= 0) m.visible = false; }
  for (const m of parts) if (m.visible) { m.userData.life -= dt; m.userData.v.y -= 9 * dt; m.position.addScaledVector(m.userData.v, dt); if (m.userData.life <= 0) m.visible = false; }
  if (hitT > 0) { hitT -= dt; if (hitT <= 0) $('hitm').style.opacity = 0; }
  flashT = Math.max(0, flashT - dt * 1.2); $('flash').style.opacity = flashT;
  const dr = $('dir'); if (dr.style.opacity > 0) { dr.dataset.t -= dt * 0.8; dr.style.opacity = Math.max(0, dr.dataset.t); const a = parseFloat(dr.dataset.a) - p.yaw; dr.style.transform = `rotate(${(-a * 180 / Math.PI + 180)}deg)`; }
  // items near
  itemT -= dt; if (itemT <= 0) {
    itemT = 0.4;
    for (const it of items) { const d = Math.hypot(it.x - p.x, it.z - p.z); if (d < 55 && !it.mesh) { it.mesh = itemMesh(it); scene.add(it.mesh); } else if (d > 75 && it.mesh) { scene.remove(it.mesh); it.mesh = null; } }
    const b = p.state === 'play' ? inBuilding(p.x, p.z) : null; if (b !== roofB) { if (roofB) setRoofVisible(roofB, true); if (b) setRoofVisible(b, false); roofB = b; }
  }
  for (const it of items) if (it.mesh && it.type === 'w') it.mesh.rotation.y += dt * 0.8;
  // zone visuals
  zoneMesh.scale.set(zone.r, 1, zone.r); zoneMesh.position.set(zone.cx, 60, zone.cz);
  nextRing.scale.set(zone.nr, zone.nr, 1); nextRing.position.set(zone.ncx, 0.6, zone.ncz); nextRing.visible = zone.mode === 'wait' && zone.ph >= 0;
  sun.target.position.set(p.x, p.y, p.z); sun.position.set(p.x + 80, p.y + 120, p.z + 50);
  updateCamera(dt);
  skyDome.position.copy(camera.position); clouds.rotation.y += dt * 0.004;
  hudT -= dt; if (hudT <= 0) { hudT = 0.1; updateHud(); }
  // adaptive quality
  if (state === 'play' && p.state === 'play') { fpsAcc += dt; fpsN++; fpsT += dt; if (fpsT > 8) { const fps = fpsN / fpsAcc; if (fps < 18) badWin++; else badWin = 0; if (settings.quality === 'auto' && badWin >= 2 && qName !== 'low') { applyQuality(qName === 'high' ? 'med' : 'low', true); badWin = 0; } fpsAcc = fpsN = fpsT = 0; } }
  const __p1 = performance.now(); renderer.render(scene, camera); const __p2 = performance.now(); window.__perf = { js: __p1 - __p0, gl: __p2 - __p1 };
}
function applyQuality(name, auto) {
  qName = name; Q = QUALITY[name]; sun.castShadow = Q.shadows; scene.fog.far = Q.fog; resize(); if (auto && player) toast('تم خفض الجودة تلقائياً لتحسين السرعة');
}

/* ================= lobby UI ================= */
const QN = { auto: 'تلقائي', low: 'منخفضة', med: 'متوسطة', high: 'عالية' };
function refreshLobbyUI() {
  $('diffBtn').textContent = 'الصعوبة: ' + DIFF[settings.diff].n; $('qualBtn').textContent = 'الجودة: ' + QN[settings.quality]; $('sndBtn').textContent = settings.sound ? '🔊 الصوت' : '🔇 الصوت'; $('sensBtn').textContent = 'الحساسية: ' + settings.sens.toFixed(1); $('lookBtn').textContent = '👤 تغيير المظهر';
  const best = JSON.parse(localStorage.getItem('jz_best') || 'null'); $('bestTxt').textContent = best ? `أفضل مركز #${best.rank} · أكثر ضحايا ${best.kills}` : 'لم تلعبي جولة بعد';
}
$('diffBtn').onclick = () => { settings.diff = (settings.diff + 1) % 3; saveSettings(); refreshLobbyUI(); };
const SENS = [0.5, 0.7, 1, 1.3, 1.7, 2.2]; $('sensBtn').onclick = () => { const i = SENS.findIndex(v => Math.abs(v - settings.sens) < 0.05); settings.sens = SENS[(i + 1) % SENS.length]; saveSettings(); refreshLobbyUI(); };
$('qualBtn').onclick = () => { const o = ['auto', 'low', 'med', 'high']; settings.quality = o[(o.indexOf(settings.quality) + 1) % 4]; saveSettings(); applyQuality(settings.quality === 'auto' ? 'high' : settings.quality); refreshLobbyUI(); };
$('sndBtn').onclick = () => { settings.sound = !settings.sound; saveSettings(); refreshLobbyUI(); };
$('lookBtn').onclick = () => { look = (look + 1) % 4; localStorage.setItem('jz_look', look); setupLobby(); };
function goLandscape() {
  const d = document.documentElement; let p; try { p = d.requestFullscreen ? d.requestFullscreen({ navigationUI: 'hide' }) : Promise.resolve(); } catch (e) { p = Promise.resolve(); }
  Promise.resolve(p).catch(() => { }).then(() => { try { screen.orientation.lock('landscape').catch(() => { }); } catch (e) { } setTimeout(resize, 400); });
  try { navigator.wakeLock && navigator.wakeLock.request('screen').catch(() => { }); } catch (e) { }
}
addEventListener('pointerdown', () => goLandscape(), { once: true });
$('startBtn').onclick = () => { goLandscape(); matchmaking(); };
let deferred = null;
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferred = e; $('installBtn').style.display = 'block'; });
$('installBtn').onclick = async () => { if (deferred) { deferred.prompt(); await deferred.userChoice; deferred = null; $('installBtn').style.display = 'none'; } };
addEventListener('appinstalled', () => { $('installBtn').style.display = 'none'; });
if (!(matchMedia('(display-mode: standalone)').matches || navigator.standalone)) $('tipTxt').style.display = 'block';
if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').then(() => { navigator.serviceWorker.ready.then(() => { $('offTxt').textContent = '✔ جاهزة للعب بدون إنترنت'; $('offTxt').style.color = '#7dff9a'; }); }).catch(() => { });

resize(); setupLobby(); refreshLobbyUI(); $('loading').style.display = 'none';
requestAnimationFrame(frame);
window.__g = { get state() { return state; }, get player() { return player; }, ents, items, zone, startMatch, plane, TOWNS, groundH, get aliveN() { return aliveN; }, castRay, playerJump, settings };
