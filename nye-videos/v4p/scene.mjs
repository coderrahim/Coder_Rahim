// Video 4: "Snowy Mountain Obstacle Course" - tilted downhill course (local frame: x downhill, y up, z lateral).
import { eulerQuat } from '../common/math.mjs';
export const SLOPE = 21 * Math.PI / 180, R = 0.38, HW = 3.4, WALL_H = 1.4, FINISH_X = 69, GATE_T = 2.2;
const G = 9.81 * (+(globalThis.process?.env?.GF) || 2.0);
export const meta = { duration: 20, fps: 30, hz: 240, gravity: [G * Math.sin(SLOPE), -G * Math.cos(SLOPE), 0] };
export const SECTIONS = [[-2, 15, 0], [15, 33, -1.2], [33, 50, -2.4], [50, 76, -3.6]];

export function build(rnd) {
  const P = [];
  const box = (pos, half, rot, role, extra = {}) => P.push({ kind: 'box', pos, half, rot, role, ...extra });
  const ycyl = (x, y, z, r, hh, role, extra = {}) => P.push({ kind: 'cyl', pos: [x, y, z], r, hh, role, ...extra });
  for (const [x0, x1, lv] of SECTIONS) {
    box([(x0 + x1) / 2, lv - 0.2, 0], [(x1 - x0) / 2, 0.2, HW + 0.3], [0, 0, 0], 'floor', { friction: 0.45, restitution: 0.2 });
    for (const s of [-1, 1]) box([(x0 + x1) / 2, lv + WALL_H / 2 - 0.1, s * (HW + 0.15)], [(x1 - x0) / 2, WALL_H / 2 + 0.1, 0.15], [0, 0, 0], 'wall', { friction: 0.05, restitution: 0.5 });
  }
  box([-2.15, 0.6, 0], [0.15, 0.8, HW + 0.3], [0, 0, 0], 'wall');
  box([76.15, -3.0, 0], [0.15, 1.2, HW + 0.3], [0, 0, 0], 'wall', { restitution: 0.2 });
  for (const [x, lv] of [[15, -1.2], [33, -2.4], [50, -3.6]]) for (const s of [-1, 1]) box([x, lv + 1.3, s * (HW + 0.15)], [1.2, 1.4, 0.15], [0, 0, 0], 'wall');
  // start gate
  P.push({ kind: 'box', pos: [3.4, 0.5, 0], half: [0.12, 0.5, HW], role: 'gate', kin: true, id: 'gate' });
  // S1: tree slalom (trunks as colliders)
  [[6.5, -1.7, .3], [6.5, 1.7, .3], [8.6, 0, .45], [10.7, -1.7, .3], [10.7, 1.7, .3], [12.8, 0, .45]].forEach(([x, z, r], k) =>
    ycyl(x, 0.9, z, r, 0.9, 'tree', { friction: 0.0, restitution: 0.55, id: 't' + k }));
  // S2: pendulum hammers swinging across the track + snow mounds
  [[19, 0, 2.2], [25.5, 1.5, 2.6]].forEach(([x, ph, w], k) => P.push({ kind: 'box', pos: [x, -1.2 + 4.6, 0], half: [0.45, 0.45, 0.7], role: 'hammer', kin: true, id: 'h' + k,
    L: 4.0, amp: 0.85, w, ph, friction: 0.2, restitution: 0.7, compound: [{ offset: [0, -4.0, 0] }, { offset: [0, -2.0, 0], half: [0.06, 1.6, 0.06] }] }));
  for (const [x, z] of [[29.5, -1.8], [29.5, 1.8], [31.2, 0]]) P.push({ kind: 'ball', pos: [x, -1.2 - 0.55, z], r: 0.85, role: 'snow', friction: 0.5, restitution: 0.2 });
  // S3: piston walls from alternating sides, then a jump ramp
  [[36.5, -1, 0], [40.5, 1, 0.55], [44.5, -1, 1.1]].forEach(([x, s, ph], k) => P.push({ kind: 'box', pos: [x, -2.4 + 0.5, s * (HW - 1.0)], half: [0.35, 0.5, 1.0], role: 'piston', kin: true, id: 'p' + k, side: s, ph, friction: 0.1, restitution: 0.5 }));
  box([48.6, -2.4 + 0.05, 0], [1.4, 0.18, HW], [0, 0, 0.22], 'ramp', { friction: 0.2, restitution: 0.1 });
  // timed snow gates (lift periodically) - bunch the pack and reshuffle the order
  [[31.9, -1.2, 0], [47.0, -2.4, 0.8]].forEach(([x, lv, off], k) => P.push({ kind: 'box', pos: [x, lv + 0.55, 0], half: [0.15, 0.55, HW], role: 'stopper', kin: true, id: 's' + k, period: 2.1, open: 0.85, off, friction: 0.2, restitution: 0.3 }));
  // S4: rotating snowflake, ice blocks chicane, finish
  P.push({ kind: 'box', pos: [56.5, -3.6 + 0.35, 0], half: [2.2, 0.3, 0.13], role: 'spinner', kin: true, id: 'flake', spin: 1.6,
    compound: [{ offset: [0, 0, 0] }, { offset: [0, 0, 0], rot: [0, Math.PI / 3, 0] }, { offset: [0, 0, 0], rot: [0, 2 * Math.PI / 3, 0] }], friction: 0.1, restitution: 0.6 });
  for (const [x, z, a] of [[61.5, -1.5, 0.5], [61.5, 1.5, -0.5], [64.5, 0, 0.785]]) box([x, -3.6 + 0.4, z], [0.45, 0.4, 0.45], [0, a, 0], 'ice', { friction: 0.02, restitution: 0.6 });
  box([73, -3.6 + 0.2, 0], [3, 0.25, HW], [0, 0, 0], 'floor');
  const order = [0, 1, 2, 3].sort(() => rnd() - 0.5);
  const lanes = [-2.4, -0.8, 0.8, 2.4];
  const racers = order.map(l => ({ kind: 'ball', r: R, density: 2.0, friction: 0.6, restitution: 0.45, angDamp: 0.15,
    pos: [1.6 + (rnd() - 0.5) * 0.6, R + 0.3 + rnd() * 0.3, lanes[l] + (rnd() - 0.5) * 0.2] }));
  return { parts: P, racers };
}
export function kinPose(p, t) {
  const I = { x: 0, y: 0, z: 0, w: 1 };
  if (p.id === 'gate') return { pos: [p.pos[0], p.pos[1] + Math.max(0, Math.min(1, (t - GATE_T) / 0.35)) * 2.4, p.pos[2]], quat: I };
  if (p.role === 'stopper') { const ph = ((t - p.off) % p.period + p.period) % p.period, o = ph < p.open ? Math.min(1, ph / 0.12, (p.open - ph) / 0.12) : 0; return { pos: [p.pos[0], p.pos[1] + o * 1.5, p.pos[2]], quat: I }; }
  if (p.role === 'hammer') return { pos: p.pos, quat: eulerQuat([p.amp * Math.sin(p.w * t + p.ph), 0, 0]) };
  if (p.role === 'piston') { const c = 0.5 - 0.5 * Math.cos(2 * Math.PI * (t / 1.7) + p.ph * 2 * Math.PI / 1.7 * 1.7); return { pos: [p.pos[0], p.pos[1], p.side * (HW + 1.1 - 2.3 * c)], quat: I }; }
  if (p.role === 'spinner') return { pos: p.pos, quat: eulerQuat([0, p.spin * t, 0]) };
  return { pos: p.pos, quat: I };
}
export function evaluate(rec) {
  const F = rec.frames, fps = rec.fps, ft = [99, 99, 99, 99];
  for (let i = 0; i < 4; i++) for (let f = 1; f < F.length; f++) { const a = F[f - 1][i * 7], b = F[f][i * 7]; if (a < FINISH_X && b >= FINISH_X) { ft[i] = (f - 1 + (FINISH_X - a) / (b - a)) / fps; break; } }
  const rank = [0, 1, 2, 3].sort((a, b) => ft[a] - ft[b]);
  let leader = -1, changes = 0, spread = 0; const leaders = new Set();
  F.forEach((fr, f) => {
    const t = f / fps; if (t < GATE_T + 1.2 || t >= ft[rank[0]]) return;
    const xs = [0, 1, 2, 3].map(i => fr[i * 7]); spread = Math.max(spread, Math.max(...xs) - Math.min(...xs));
    let best = xs.indexOf(Math.max(...xs)); if (leader >= 0 && best !== leader && xs[best] - xs[leader] < 0.3) best = leader;
    if (best !== leader) { if (leader >= 0) changes++; leader = best; leaders.add(best); }
  });
  return { ft, rank, summary: { ft: ft.map(x => +x.toFixed(2)), margin: +(ft[rank[1]] - ft[rank[0]]).toFixed(2), changes, leaders: leaders.size, spread: +spread.toFixed(1), last: +Math.max(...ft).toFixed(1) } };
}
