// Video 3: "Champagne Cork Challenge" - corks launched down a party table, smashing glasses and bottles.
import { knots } from '../common/math.mjs';
export const POP = 6.0, TABLE_END = 34, HWZ = 3.2, CORK_R = 0.24, CORK_HH = 0.2;
export const LANES = [-2.25, -0.75, 0.75, 2.25];
export const BOTTLE = { x: -1.2, tilt: 0.62, h: 3.0 }; // bottle base x, tilt toward +x (rad)
// slow motion during flight: video t -> sim t
export const timeMap = knots([[0, 0], [6.15, 6.15], [10.6, 7.85], [20, 17.25]]);
export const meta = { duration: 20, fps: 30, hz: 360, gravity: [0, -9.81, 0], timeMap, impactDv: 0.7,
  soundPriority: ['racer', 'glass_prop', 'bottle_prop', 'bucket', 'wall', 'table', 'floor'] };
export const mouth = z => [BOTTLE.x + Math.sin(BOTTLE.tilt) * (BOTTLE.h + 0.35), Math.cos(BOTTLE.tilt) * (BOTTLE.h + 0.35), z];

export function build(rnd) {
  const P = [];
  const box = (pos, half, role, extra = {}) => P.push({ kind: 'box', pos, half, role, ...extra });
  // table top + side guards + end wall
  box([TABLE_END / 2 - 2, -0.2, 0], [TABLE_END / 2 + 2, 0.2, HWZ + 0.3], 'table', { friction: 0.55, restitution: 0.35 });
  for (const s of [-1, 1]) box([TABLE_END / 2 - 2, 1.5, s * (HWZ + 0.12)], [TABLE_END / 2 + 2, 1.5, 0.12], 'wall', { friction: 0.2, restitution: 0.5 });
  box([TABLE_END + 0.1, 2.5, 0], [0.12, 2.5, HWZ + 0.3], 'wall', { restitution: 0.3 });
  // champagne coupe tower (dynamic), rows along z, stacked
  const GR = 0.42, GH = 0.32;
  let id = 0;
  [4, 3, 2, 1].forEach((n, row) => {
    for (let a = 0; a < n; a++) for (let k = 0; k < n; k++) P.push({ kind: 'cyl', pos: [8.5 + (a - (n - 1) / 2) * 0.88, GH + row * GH * 2, (k - (n - 1) / 2) * 0.88], r: GR, hh: GH, role: 'glass_prop', dynamic: true, sleep: true, density: 0.35, friction: 0.5, restitution: 0.2, id: 'g' + id++ });
  });
  // second smaller tower
  [2, 1].forEach((n, row) => {
    for (let a = 0; a < n; a++) for (let k = 0; k < n; k++) P.push({ kind: 'cyl', pos: [15.5 + (a - (n - 1) / 2) * 0.88, GH + row * GH * 2, 1.2 + (k - (n - 1) / 2) * 0.88], r: GR, hh: GH, role: 'glass_prop', dynamic: true, sleep: true, density: 0.35, friction: 0.4, restitution: 0.25, id: 'g' + id++ });
  });
  // ice buckets (fixed)
  for (const [x, z] of [[12, -1.9], [20, 1.8]]) P.push({ kind: 'cyl', pos: [x, 0.55, z], r: 0.6, hh: 0.55, role: 'bucket', friction: 0.3, restitution: 0.5 });
  // standing bottles = bowling pins (dynamic)
  [[23, 0], [24, -0.7], [24, 0.7], [25, -1.4], [25, 0], [25, 1.4], [18, -1.2]].forEach(([x, z], k) =>
    P.push({ kind: 'cyl', pos: [x, 0.8, z], r: 0.28, hh: 0.8, role: 'bottle_prop', dynamic: true, sleep: true, density: 0.6, friction: 0.5, restitution: 0.3, id: 'b' + k }));
  // racers = corks, held inside the bottles until POP
  const racers = LANES.map((z, i) => {
    const sp = 9.6 + rnd() * 2.6, yaw = (rnd() - 0.5) * 0.12, pitch = BOTTLE.tilt + (rnd() - 0.5) * 0.12;
    return { kind: 'cyl', r: CORK_R, hh: CORK_HH, density: 0.5, friction: 0.6, restitution: 0.45, linDamp: 0.25, angDamp: 3.0,
      pos: mouth(z), rot: [0, 0, -BOTTLE.tilt], held: true, release: POP,
      vel: [sp * Math.sin(pitch) * Math.cos(yaw), sp * Math.cos(pitch), sp * Math.sin(yaw)], angvel: [(rnd() - .5) * 30, (rnd() - .5) * 10, -12 - rnd() * 14] };
  });
  return { parts: P, racers };
}
export function kinPose(p, t) { return { pos: p.pos, quat: { x: 0, y: 0, z: 0, w: 1 } }; }
export function evaluate(rec) {
  const F = rec.frames, fps = rec.fps, NF = F.length;
  const fx = i => F[NF - 1][i * 7];
  const rank = [0, 1, 2, 3].sort((a, b) => fx(b) - fx(a));
  // settle time: when all corks have (almost) stopped
  let settle = 20;
  for (let f = Math.round((POP + 2) * fps); f < NF - 1; f++) {
    let mv = 0; for (let i = 0; i < 4; i++) mv = Math.max(mv, Math.hypot(F[f + 1][i * 7] - F[f][i * 7], F[f + 1][i * 7 + 2] - F[f][i * 7 + 2]) * fps);
    if (mv < 0.08) { let ok = true; for (let g = f; g < Math.min(NF - 1, f + 15); g++) for (let i = 0; i < 4; i++) if (Math.hypot(F[g + 1][i * 7] - F[g][i * 7], F[g + 1][i * 7 + 2] - F[g][i * 7 + 2]) * fps > 0.08) ok = false; if (ok) { settle = f / fps; break; } }
  }
  let leader = -1, changes = 0; const leaders = new Set();
  for (let f = Math.round(POP * fps) + 6; f < NF; f++) {
    const xs = [0, 1, 2, 3].map(i => F[f][i * 7]); let best = xs.indexOf(Math.max(...xs));
    if (leader >= 0 && best !== leader && xs[best] - xs[leader] < 0.3) best = leader;
    if (best !== leader) { if (leader >= 0) changes++; leader = best; leaders.add(best); }
  }
  const dist = [0, 1, 2, 3].map(i => +(fx(i) - mouth(0)[0]).toFixed(2));
  const ft = [0, 1, 2, 3].map(i => i === rank[0] ? settle : 99);
  return { ft, rank, settle, dist, summary: { dist, margin: +(fx(rank[0]) - fx(rank[1])).toFixed(2), changes, leaders: leaders.size, settle: +settle.toFixed(2), maxX: +Math.max(...dist).toFixed(1) } };
}
