// Video 2: "Midnight Marble Drop" - vertical marble run (board in the x/y plane, depth z).
import { eulerQuat } from '../common/math.mjs';
export const GATE_T = 2.2, FINISH_Y = -41, R = 0.35, HWX = 5, DEPTH = 0.55;
const G = 9.81 * (+(globalThis.process?.env?.GF) || 3.2);
export const meta = { duration: 20, fps: 30, hz: 240, gravity: [0, -G, 0], forceThreshold: 3 };

export const SHELVES = [ // [y, dir] dir=+1 slopes down to the right (gap on right)
  [-11, 1], [-14.4, -1], [-17.8, 1], [-26.5, -1]];
export const SHELF_ANG = 0.27;

export function build(rnd) {
  const P = [];
  const box = (pos, half, rot, role, extra = {}) => P.push({ kind: 'box', pos, half, rot, role, ...extra });
  const zcyl = (x, y, r, role, extra = {}) => P.push({ kind: 'cyl', pos: [x, y, 0], r, hh: DEPTH, rot: [Math.PI / 2, 0, 0], role, ...extra });
  // backboard, front glass, side walls
  box([0, -19.5, -DEPTH - 0.1], [HWX + 0.4, 23.5, 0.1], [0, 0, 0], 'back');
  box([0, -19.5, DEPTH + 0.1], [HWX + 0.4, 23.5, 0.1], [0, 0, 0], 'glass', { friction: 0.05 });
  for (const s of [-1, 1]) box([s * (HWX + 0.2), -19.5, 0], [0.2, 23.5, DEPTH + 0.2], [0, 0, 0], 'frame', { friction: 0.1 });
  // hopper gate (kinematic)
  P.push({ kind: 'box', pos: [0, 0, 0], half: [2.6, 0.15, DEPTH], role: 'gate', kin: true, id: 'gate' });
  for (const s of [-1, 1]) box([s * 2.75, 1.0, 0], [0.15, 1.2, DEPTH], [0, 0, 0], 'frame');
  // peg field
  for (let r = 0, y = -2.2; r < 6; r++, y -= 1.3) {
    const xs = r % 2 ? [-3.5, -2.1, -0.7, 0.7, 2.1, 3.5] : [-2.8, -1.4, 0, 1.4, 2.8];
    for (const x of xs) zcyl(x, y, 0.15, 'peg', { friction: 0, restitution: 0.5 });
  }
  // zig-zag shelves
  SHELVES.forEach(([y, d], k) => {
    const L = 2 * HWX - 1.5, cx = -d * 0.75;
    box([cx, y, 0], [L / 2, 0.15, DEPTH], [0, 0, -d * SHELF_ANG], 'shelf', { friction: 0.5, restitution: 0.25 });
    if (k === 1 || k === 3) for (const u of [-1.6, 1.6]) { // little speed bumps on the shelf
      const x = cx + u, yy = y - d * Math.tan(SHELF_ANG) * u + 0.13;
      zcyl(x, yy, 0.18, 'bump', { friction: 0.4, restitution: 0.4 });
    }
  });
  // timed lifting gates near the low end of shelves 2 and 4 (bunch the pack, reshuffle order)
  [[1, 0.0], [3, 0.7]].forEach(([k, off]) => {
    const [y, d] = SHELVES[k], cx = -d * 0.75, u = d * 3.3, ys = y - d * Math.tan(SHELF_ANG) * u + 0.15 / Math.cos(SHELF_ANG);
    P.push({ kind: 'box', pos: [cx + u, ys + 0.55, 0], half: [0.1, 0.55, DEPTH * 0.95], role: 'stopper', kin: true, id: 'stop' + k, period: 1.9, open: 1.0, off, friction: 0.2, restitution: 0.3 });
  });
  // spinning wheels + centre bumper
  P.push({ kind: 'box', pos: [-2.4, -22.2, 0], half: [1.7, 0.12, DEPTH * 0.95], role: 'wheel', kin: true, id: 'w1', spin: 2.2, phase: 0, compound: [{ offset: [0, 0, 0] }, { offset: [0, 0, 0], rot: [0, 0, Math.PI / 2] }], friction: 0.2, restitution: 0.5 });
  P.push({ kind: 'box', pos: [2.4, -22.2, 0], half: [1.7, 0.12, DEPTH * 0.95], role: 'wheel', kin: true, id: 'w2', spin: -2.5, phase: 0.6, compound: [{ offset: [0, 0, 0] }, { offset: [0, 0, 0], rot: [0, 0, Math.PI / 2] }], friction: 0.2, restitution: 0.5 });
  zcyl(0, -22.2, 0.45, 'bumper', { restitution: 0.95, friction: 0 });
  // funnel to centre
  for (const s of [-1, 1]) box([s * 3.0, -32.6, 0], [2.15, 0.12, DEPTH], [0, 0, s * 0.55], 'funnel', { friction: 0.1 });
  // bumper triangle
  [[0, -35], [-1.9, -36.6], [1.9, -36.6], [-3.6, -38.2], [0, -38.2], [3.6, -38.2]].forEach(([x, y]) => zcyl(x, y, 0.42, 'bumper', { restitution: 0.95, friction: 0 }));
  // floor / bins
  box([0, -43.2, 0], [HWX, 0.2, DEPTH], [0, 0, 0], 'floor', { friction: 0.8, restitution: 0.1 });
  for (const x of [-2.5, 0, 2.5]) box([x, -42.5, 0], [0.08, 0.6, DEPTH], [0, 0, 0], 'frame');
  const order = [0, 1, 2, 3].sort(() => rnd() - 0.5);
  const racers = order.map((slot, i) => ({ kind: 'ball', r: R, density: 2.5, friction: 0.6, restitution: 0.45,
    pos: [-1.8 + slot * 1.2 + (rnd() - 0.5) * 0.25, 0.6 + rnd() * 0.3, (rnd() - 0.5) * 0.1] }));
  return { parts: P, racers };
}
export function kinPose(p, t) {
  if (p.id === 'gate') { const k = Math.max(0, Math.min(1, (t - GATE_T) / 0.35)); return { pos: [p.pos[0] - k * 7, p.pos[1], p.pos[2]], quat: { x: 0, y: 0, z: 0, w: 1 } }; }
  if (p.role === 'stopper') { const ph = ((t - p.off) % p.period + p.period) % p.period, o = ph < p.open ? Math.min(1, ph / 0.12, (p.open - ph) / 0.12) : 0; return { pos: [p.pos[0], p.pos[1] + o * 1.3, p.pos[2]], quat: { x: 0, y: 0, z: 0, w: 1 } }; }
  const a = p.phase + p.spin * t;
  return { pos: p.pos, quat: eulerQuat([0, 0, a]) };
}
export function evaluate(rec) {
  const F = rec.frames, fps = rec.fps, ft = [99, 99, 99, 99];
  for (let i = 0; i < 4; i++) for (let f = 1; f < F.length; f++) {
    const y0 = F[f - 1][i * 7 + 1], y1 = F[f][i * 7 + 1];
    if (y0 > FINISH_Y && y1 <= FINISH_Y) { ft[i] = (f - 1 + (y0 - FINISH_Y) / (y0 - y1)) / fps; break; }
  }
  const rank = [0, 1, 2, 3].sort((a, b) => ft[a] - ft[b]);
  let leader = -1, changes = 0, spread = 0;
  const leaders = new Set();
  F.forEach((fr, f) => {
    const t = f / fps; if (t < GATE_T + 1.5 || t >= ft[rank[0]]) return;
    const ys = [0, 1, 2, 3].map(i => fr[i * 7 + 1]);
    spread = Math.max(spread, Math.max(...ys) - Math.min(...ys));
    let best = ys.indexOf(Math.min(...ys));
    if (leader >= 0 && best !== leader && ys[leader] - ys[best] < 0.4) best = leader;
    if (best !== leader) { if (leader >= 0) changes++; leader = best; leaders.add(best); }
  });
  return { ft, rank, summary: { ft: ft.map(x => +x.toFixed(2)), margin: +(ft[rank[1]] - ft[rank[0]]).toFixed(2), changes, leaders: leaders.size, spread: +spread.toFixed(1) } };
}
