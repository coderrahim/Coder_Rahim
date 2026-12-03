// Shared Three.js stage, UI overlay and effects for the physics videos.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { NAMES, CSS, COLORS } from './math.mjs';
export { THREE };
export const W = 1920, H = 1080;
let seed = 7; export const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
export const ease = x => x < 0 ? 0 : x > 1 ? 1 : x * x * (3 - 2 * x);

export function setup({ skyTop = [.02, .02, .08], skyMid = [.18, .07, .32], skyLow = [.55, .2, .45], exposure = 1.1, fov = 45, stars = true } = {}) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  renderer.setSize(W, H); renderer.setPixelRatio(1);
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = exposure;
  document.body.prepend(renderer.domElement);
  const scene = new THREE.Scene();
  scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
  const v3 = a => `vec3(${a.map(x => x.toFixed(3)).join(',')})`;
  scene.add(new THREE.Mesh(new THREE.SphereGeometry(900, 32, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    vertexShader: 'varying vec3 p;void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec3 p;void main(){float h=normalize(p).y;vec3 col=mix(${v3(skyLow)},${v3(skyMid)},smoothstep(-.05,.15,h));col=mix(col,${v3(skyTop)},smoothstep(.15,.7,h));gl_FragColor=vec4(col,1.);}`
  })));
  if (stars) {
    const g = new THREE.BufferGeometry(), a = [];
    for (let i = 0; i < 1800; i++) { const th = rnd() * 6.283, ph = Math.acos(rnd() * .95); a.push(800 * Math.sin(ph) * Math.cos(th), 800 * Math.cos(ph), 800 * Math.sin(ph) * Math.sin(th)); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(a, 3));
    scene.add(new THREE.Points(g, new THREE.PointsMaterial({ color: 0xffffff, size: 1.6, sizeAttenuation: false, fog: false })));
  }
  const camera = new THREE.PerspectiveCamera(fov, W / H, .1, 2000);
  return { renderer, scene, camera };
}

export function keyLight(scene, extent = 25) {
  scene.add(new THREE.HemisphereLight(0x8899ff, 0x221133, 0.7));
  const sun = new THREE.DirectionalLight(0xfff0dd, 2.3); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -extent, right: extent, top: extent, bottom: -extent, near: 1, far: 200 }); sun.shadow.bias = -.0004;
  scene.add(sun, sun.target); return sun;
}

export const mat = (c, em = .25, o = {}) => new THREE.MeshPhysicalMaterial({ color: c, emissive: c, emissiveIntensity: em, roughness: .2, metalness: .3, clearcoat: 1, ...o });

// Build a mesh for a physics part definition (box / cyl / compound), given a material.
export function partMesh(p, material) {
  const list = p.compound || [{}];
  const g = new THREE.Group();
  for (const c of list) {
    const q = { ...p, ...c };
    let m;
    if (q.kind === 'box') m = new THREE.Mesh(new THREE.BoxGeometry(q.half[0] * 2, q.half[1] * 2, q.half[2] * 2), material);
    else if (q.kind === 'cyl') m = new THREE.Mesh(new THREE.CylinderGeometry(q.r, q.r, q.hh * 2, 40), material);
    else if (q.kind === 'ball') m = new THREE.Mesh(new THREE.SphereGeometry(q.r, 32, 20), material);
    else if (q.kind === 'cone') m = new THREE.Mesh(new THREE.ConeGeometry(q.r, q.hh * 2, 32), material);
    if (c.offset) m.position.set(...c.offset);
    if (c.rot) m.rotation.set(...c.rot);
    m.castShadow = true; m.receiveShadow = true; g.add(m);
  }
  g.position.set(...p.pos); if (p.rot) g.rotation.set(...p.rot);
  return g;
}

export function marbleTex(hex) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 256; const x = c.getContext('2d'); x.fillStyle = hex; x.fillRect(0, 0, 512, 256);
  x.strokeStyle = 'rgba(255,255,255,.85)'; x.lineWidth = 18;
  for (let i = 0; i < 3; i++) { x.beginPath(); for (let s = 0; s <= 512; s += 8) x.lineTo(s, 128 + Math.sin(s / 512 * 6.283 * 2 + i * 2) * 60 + (i - 1) * 40); x.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
export function makeMarble(i, R) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(R, 48, 32), new THREE.MeshPhysicalMaterial({ map: marbleTex(CSS[i]), roughness: .05, clearcoat: 1, clearcoatRoughness: .02 }));
  m.castShadow = true; return m;
}
// floating colour marker + golden winner halo
export function makeMarker(scene, i, size = 1) {
  const g = new THREE.Group();
  const cone = new THREE.Mesh(new THREE.ConeGeometry(.22 * size, .45 * size, 24), new THREE.MeshBasicMaterial({ color: COLORS[i] })); cone.rotation.x = Math.PI; g.add(cone);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(.2 * size, .04 * size, 8, 24), new THREE.MeshBasicMaterial({ color: 0xffffff })); ring.position.y = .24 * size; ring.rotation.x = Math.PI / 2; g.add(ring);
  scene.add(g); return g;
}
export function makeHalo(scene, r) { const h = new THREE.Mesh(new THREE.TorusGeometry(r, .06, 10, 48), new THREE.MeshBasicMaterial({ color: 0xffd84a })); h.visible = false; scene.add(h); return h; }

// Confetti + fireworks around a world position
export function celebration(scene, center, winnerColor, { spread = 4, height = 4.5, fwDist = 25, fwHeight = 14 } = {}) {
  const pal = [0xff2a2a, 0xffd21a, 0x22dd55, 0xa34dff, 0xffffff, 0x33ccff];
  const CN = 900, conf = new THREE.InstancedMesh(new THREE.PlaneGeometry(.16, .09), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), CN); const cd = [];
  for (let i = 0; i < CN; i++) { cd.push({ o: new THREE.Vector3((rnd() - .5) * spread, height + rnd() * 1.5, (rnd() - .5) * spread * 1.4), v: new THREE.Vector3((rnd() - .5) * 4, 1 + rnd() * 4, (rnd() - .5) * 5), w: rnd() * 10, a: new THREE.Vector3(rnd(), rnd(), rnd()).normalize() }); conf.setColorAt(i, new THREE.Color(pal[i % 6])); }
  conf.visible = false; conf.frustumCulled = false; scene.add(conf);
  const bursts = [];
  for (let b = 0; b < 8; b++) {
    const n = 220, g = new THREE.BufferGeometry(), dirs = [];
    for (let i = 0; i < n; i++) dirs.push(new THREE.Vector3(rnd() - .5, rnd() - .5, rnd() - .5).normalize().multiplyScalar(.8 + rnd() * .2));
    g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(n * 3), 3));
    const p = new THREE.Points(g, new THREE.PointsMaterial({ color: b % 2 ? winnerColor : pal[b % 6], size: 5, sizeAttenuation: false, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    p.frustumCulled = false; scene.add(p);
    bursts.push({ p, dirs, t0: .2 + b * .4, c: center.clone().add(new THREE.Vector3((rnd() - .5) * fwDist * 1.6, fwHeight + rnd() * fwHeight, -fwDist - rnd() * fwDist * .8)) });
  }
  const M = new THREE.Matrix4(), q = new THREE.Quaternion(), P = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
  return {
    fireworkTimes: bursts.map(b => b.t0),
    update(ct) {
      conf.visible = ct > 0;
      if (ct > 0) { cd.forEach((c, i) => { P.copy(c.o).addScaledVector(c.v, ct); P.y -= ct * ct * 1.6; P.x += Math.sin(ct * 3 + c.w) * .3; P.add(center); q.setFromAxisAngle(c.a, ct * c.w); M.compose(P, q, one); conf.setMatrixAt(i, M); }); conf.instanceMatrix.needsUpdate = true; }
      bursts.forEach(b => {
        const bt = ct - b.t0; b.p.visible = bt > 0 && bt < 2.2; if (!b.p.visible) return;
        const a = b.p.geometry.attributes.position, rad = fwHeight * .85 * (1 - Math.exp(-bt * 2.5));
        b.dirs.forEach((d, i) => a.setXYZ(i, b.c.x + d.x * rad, b.c.y + d.y * rad - bt * bt * 1.2, b.c.z + d.z * rad)); a.needsUpdate = true; b.p.material.opacity = Math.max(0, 1 - bt / 2.2);
      });
    }
  };
}

// HTML overlay: title, countdown, ranking board, winner text
export function makeUI({ accent = '#c9a0ff', chipW = 270 } = {}) {
  const st = document.createElement('style');
  st.textContent = `html,body{margin:0;width:${W}px;height:${H}px;overflow:hidden;background:#000;font-family:'Arial Black',Arial,sans-serif}
canvas{display:block}#ui{position:absolute;inset:0;pointer-events:none}
#title{position:absolute;top:40px;width:100%;text-align:center;color:#fff;font-size:64px;letter-spacing:6px;text-shadow:0 4px 20px #000,0 0 30px ${accent}}
#sub{position:absolute;top:128px;width:100%;text-align:center;color:#ffe9a8;font-size:42px;text-shadow:0 4px 20px #000}
#count{position:absolute;top:50%;width:100%;text-align:center;transform:translateY(-50%);color:#fff;font-size:260px;text-shadow:0 8px 40px #000,0 0 60px #ffd84a}
#win{position:absolute;bottom:110px;width:100%;text-align:center;font-size:150px;-webkit-text-stroke:5px #fff}
#board{position:absolute;top:30px;left:30px}
.chip{display:flex;align-items:center;gap:14px;padding:8px 20px 8px 10px;background:rgba(0,0,0,.6);border-radius:40px;color:#fff;font-size:30px;position:absolute;width:${chipW}px}
.chip i{margin-left:auto;font-style:normal;font-size:24px;color:#ffe9a8}
.chip.out{opacity:.45}
.dot{width:38px;height:38px;border-radius:50%;box-shadow:inset -6px -6px 12px rgba(0,0,0,.4),inset 4px 4px 8px rgba(255,255,255,.5)}`;
  document.head.appendChild(st);
  const ui = document.createElement('div'); ui.id = 'ui';
  ui.innerHTML = '<div id="title"></div><div id="sub"></div><div id="count"></div><div id="win"></div><div id="board"></div>';
  document.body.appendChild(ui);
  const $ = id => document.getElementById(id);
  const chips = NAMES.map((n, i) => { const c = document.createElement('div'); c.className = 'chip'; c.innerHTML = `<span class="dot" style="background:${CSS[i]}"></span><b></b><span>${n}</span><i></i>`; $('board').appendChild(c); return c; });
  return {
    title(text, sub = '') { $('title').textContent = text; $('sub').textContent = sub; },
    // classic 3-2-1 countdown starting at t0, each step dt, then goText for 0.9 s
    countdown(t, t0 = 0, dt = .55, goText = 'GO!') {
      const k = (t - t0) / dt, c = $('count');
      c.textContent = t < t0 ? '' : k < 1 ? '3' : k < 2 ? '2' : k < 3 ? '1' : t < t0 + 3 * dt + .9 ? goText : '';
      const tp = k % 1; c.style.transform = `translateY(-50%) scale(${k < 3 ? 1.3 - tp * .3 : 1 + (k - 3) * .1})`; c.style.color = k >= 3 ? '#ffd84a' : '#fff';
    },
    // rows: [{i, text, out, done}] already sorted
    board(rows, visible = true) {
      $('board').style.opacity = visible ? 1 : 0;
      rows.forEach((r, k) => { const c = chips[r.i]; c.style.top = (k * 62) + 'px'; c.querySelector('b').textContent = (k + 1) + '.'; c.querySelector('i').textContent = r.text || ''; c.classList.toggle('out', !!r.out); c.style.outline = r.gold ? '3px solid #ffd84a' : 'none'; });
    },
    win(i, wt, label) {
      const w = $('win'); w.textContent = wt > 0 ? (label || NAMES[i] + ' WINS!') : ''; w.style.color = CSS[i];
      w.style.textShadow = `0 10px 40px #000,0 0 80px ${CSS[i]}`; w.style.transform = `scale(${wt > 0 ? Math.min(1, .3 + wt * 3) + Math.sin(wt * 6) * .03 : 0})`;
    }
  };
}

// centre + span of points over a smoothing window. pts(f) -> array of Vector3
export function frameStats(pts, f, NF, win = 12) {
  const mn = new THREE.Vector3(), mx = new THREE.Vector3(); let n = 0;
  for (let k = -win; k <= win; k++) {
    const ff = Math.min(NF - 1, Math.max(0, f + k)), P = pts(ff);
    const lo = new THREE.Vector3(1e9, 1e9, 1e9), hi = new THREE.Vector3(-1e9, -1e9, -1e9); for (const p of P) { lo.min(p); hi.max(p); }
    mn.add(lo); mx.add(hi); n++;
  }
  mn.divideScalar(n); mx.divideScalar(n);
  return { c: mn.clone().add(mx).multiplyScalar(.5), span: mx.clone().sub(mn) };
}
export function checkerTex(cols, rows, px = 8) {
  const c = document.createElement('canvas'); c.width = cols * px; c.height = rows * px; const x = c.getContext('2d');
  for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) { x.fillStyle = (i + j) % 2 ? '#111' : '#fff'; x.fillRect(i * px, j * px, px, px); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
export function textTex(text, { w = 1024, h = 160, bg = '#111', fg = '#fff', font = 'bold 110px Arial Black' } = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d');
  if (bg) { x.fillStyle = bg; x.fillRect(0, 0, w, h); } x.fillStyle = fg; x.font = font; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(text, w / 2, h / 2 + 5);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
