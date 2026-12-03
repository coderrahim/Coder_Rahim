// Shared track definition (local frame: x = downhill direction, y = up, z = lateral).
// The whole track is tilted by SLOPE; physics applies tilted gravity instead.
export const SLOPE = 24 * Math.PI / 180;
export const R = 0.35;          // marble radius
export const HW = 3.0;          // half track width
export const WALL_H = 1.3;      // wall height above floor
export const FINISH_X = 67;
export const GATE_T = 2.2;      // gate opens (video seconds)
export const START = [[1.5, -2.1], [1.5, -0.7], [1.5, 0.7], [1.5, 2.1]];

export function buildTrack() {
  const P = [];
  const box = (x, y, z, hx, hy, hz, rotY = 0, role = 'floor', color = null) => P.push({ kind: 'box', pos: [x, y, z], half: [hx, hy, hz], rotY, role, color });
  const cylY = (x, y, z, r, hh, role, color) => P.push({ kind: 'cyl', axis: 'y', pos: [x, y, z], r, hh, role, color });
  const cylZ = (x, y, z, r, hh, role, color) => P.push({ kind: 'cyl', axis: 'z', pos: [x, y, z], r, hh, role, color });

  // Sections: [x0, x1, floor level]
  const S = [[-2, 19, 0], [19, 37, -1.2], [37, 53, -2.4], [53, 76, -3.6]];
  for (const [x0, x1, lv] of S) {
    box((x0 + x1) / 2, lv - 0.2, 0, (x1 - x0) / 2, 0.2, HW + 0.3);
    for (const s of [-1, 1]) box((x0 + x1) / 2, lv + WALL_H / 2 - 0.1, s * (HW + 0.15), (x1 - x0) / 2, WALL_H / 2 + 0.1, 0.15, 0, 'wall');
  }
  box(-2.15, 0.6, 0, 0.15, 0.8, HW + 0.3, 0, 'wall');
  box(76.15, -3.6 + 0.6, 0, 0.15, 0.8, HW + 0.3, 0, 'wall');
  for (const [x, lv] of [[19, -1.2], [37, -2.4], [53, -3.6]]) for (const s of [-1, 1])
    box(x, lv + 1.2, s * (HW + 0.15), 1.0, 1.3, 0.15, 0, 'wall');

  // --- Section 1: peg field (pachinko) with wall bumps so no lane is free ---
  let row = 0;
  for (let x = 6.5; x <= 17; x += 3.0, row++) {
    if (row % 2 === 0) {
      for (const z of [-1.2, 0, 1.2]) cylY(x, 0.45, z, 0.15, 0.45, 'peg', 0xffffff);
    } else for (const z of [-1.8, -0.6, 0.6, 1.8]) cylY(x, 0.45, z, 0.15, 0.45, 'peg', 0xffffff);
  }
  // --- Section 2: speed bump, spinner, bump, funnel ---
  cylZ(22, -1.2 - 0.07, 0, 0.27, HW, 'bump', 0xff8a1f);
  P.push({ kind: 'spinner', pos: [26.5, -1.2 + 0.3, -1.4], len: 1.4, speed: 1.7, phase: 0, color: 0xff3ea5 });
  P.push({ kind: 'spinner', pos: [29.5, -1.2 + 0.3, 1.4], len: 1.4, speed: -1.9, phase: 1.2, color: 0x2ee6ff });
  cylZ(32, -1.2 - 0.07, 0, 0.27, HW, 'bump', 0xff8a1f);
  for (const s of [-1, 1]) {
    const ang = Math.atan2(HW - 0.55, 3.0);
    box(35.0, -1.2 + 0.55, s * (0.55 + HW) / 2, Math.hypot(3.0, HW - 0.55) / 2, 0.55, 0.1, s * ang, 'board', 0xffd84a);
  }
  // --- Section 3: zig-zag baffles + bumpers ---
  [[40, -1], [43.8, 1], [47.6, -1]].forEach(([x, s]) =>
    box(x, -2.4 + 0.5, s * (HW - 0.85), 1.9, 0.5, 0.1, s * 0.5, 'board', 0x9b6bff));
  cylY(51, -2.4 + 0.5, -1.0, 0.42, 0.5, 'bumper', 0xff3355);
  cylY(51, -2.4 + 0.5, 1.0, 0.42, 0.5, 'bumper', 0xff3355);
  // --- Section 4: bumper posts, last bump, finish straight ---
  cylY(56, -3.6 + 0.5, 0, 0.45, 0.5, 'bumper', 0xff3355);
  cylY(59, -3.6 + 0.5, -1.5, 0.45, 0.5, 'bumper', 0xff3355);
  cylY(59, -3.6 + 0.5, 1.5, 0.45, 0.5, 'bumper', 0xff3355);
  cylZ(62.5, -3.6 - 0.09, 0, 0.27, HW, 'bump', 0xff8a1f);
  // braking step after the finish so marbles stop on camera
  box(73, -3.6 + 0.2, 0, 3, 0.25, HW, 0, 'floor');
  // start gate (kinematic)
  P.push({ kind: 'gate', pos: [3.4, 0.5, 0], half: [0.12, 0.5, HW], color: 0x33cc66 });
  return P;
}
export function spinnerAngle(p, t) { return p.phase + p.speed * Math.max(0, t - GATE_T + 1.0); }
export function gateY(p, t) { return p.pos[1] + Math.max(0, Math.min(1, (t - GATE_T) / 0.35)) * 2.2; }
