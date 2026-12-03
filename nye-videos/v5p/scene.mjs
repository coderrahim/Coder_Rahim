// Video 5: "Midnight Clock Knockout" - last marble left on the clock face at midnight wins.
export const GATE_T = 2.2, MIDNIGHT = 16.6, CR = 6.0, R = 0.42, OUT_Y = -2.5;
const G = 9.81 * (+(globalThis.process?.env?.GF) || 1.5);
export const meta = { duration: 20, fps: 30, hz: 240, gravity: [0, -G, 0], impactDv: 0.8,
  soundPriority: ['racer', 'hand', 'bumper', 'rim', 'clock'] };
const WM = 2 * Math.PI / (+(globalThis.process?.env?.LAP) || 8), WH = 2 * Math.PI / 14;

// quaternion helpers
const qmul = (a, b) => ({ w: a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z, x: a.w * b.x + a.x * b.w + a.y * b.z - a.z * b.y, y: a.w * b.y - a.x * b.z + a.y * b.w + a.z * b.x, z: a.w * b.z + a.x * b.y - a.y * b.x + a.z * b.w });
const qax = (x, y, z, a) => ({ x: x * Math.sin(a / 2), y: y * Math.sin(a / 2), z: z * Math.sin(a / 2), w: Math.cos(a / 2) });
const qrot = (q, v) => { const p = qmul(qmul(q, { w: 0, x: v[0], y: v[1], z: v[2] }), { w: q.w, x: -q.x, y: -q.y, z: -q.z }); return [p.x, p.y, p.z]; };
export const ease = x => x < 0 ? 0 : x > 1 ? 1 : x * x * (3 - 2 * x);
// wobbling tilt of the whole clock (grows over time, settles flat at midnight)
export function tiltQ(t) {
  const amp = (0.035 + 0.085 * ease((t - GATE_T) / 12)) * (1 - ease((t - MIDNIGHT) / 0.8)) * ease(t / 0.5 - 2);
  const ph = 0.85 * t;
  return qmul(qax(1, 0, 0, amp * Math.cos(ph)), qax(0, 0, 1, amp * Math.sin(ph)));
}
// hand angle about +y: pi/2 points to 12 o'clock (-z). Clockwise motion until midnight.
export function handAngle(kind, t) {
  const tc = Math.min(Math.max(t, GATE_T - 0.2), MIDNIGHT);
  return Math.PI / 2 + (kind === 'minute' ? WM : WH) * (MIDNIGHT - tc);
}

export function build(rnd) {
  const P = [];
  const comp = [{ kind: 'cyl', r: CR, hh: 0.3, offset: [0, -0.3, 0] }];
  const N = 40;
  for (let k = 0; k < N; k++) { const a = k / N * 2 * Math.PI; comp.push({ kind: 'box', half: [CR * Math.PI / N + 0.02, 0.14, 0.09], offset: [Math.cos(a) * (CR - 0.09), 0.14, -Math.sin(a) * (CR - 0.09)], rot: [0, a + Math.PI / 2, 0], role: 'rim' }); }
  comp.push({ kind: 'cyl', r: 0.45, hh: 0.45, offset: [0, 0.45, 0] });
  // round bumpers at 12, 3, 6, 9
  for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2; comp.push({ kind: 'cyl', r: 0.45, hh: 0.3, offset: [Math.cos(a) * 4.1, 0.3, -Math.sin(a) * 4.1], restitution: 0.95, friction: 0 }); }
  P.push({ kind: 'cyl', pos: [0, 0, 0], r: CR, hh: 0.3, role: 'clock', kin: true, id: 'clock', compound: comp, friction: 0.45, restitution: 0.3 });
  P.push({ kind: 'box', pos: [0, 0, 0], half: [2.0, 0.2, 0.16], role: 'hand', kin: true, id: 'hour', hand: 'hour', compound: [{ offset: [1.85, 0.32, 0] }], friction: 0.3, restitution: 0.5 });
  P.push({ kind: 'box', pos: [0, 0, 0], half: [2.85, 0.16, 0.11], role: 'hand', kin: true, id: 'minute', hand: 'minute', compound: [{ offset: [3.0, 0.62, 0] }], friction: 0.3, restitution: 0.6 });
  const racers = [0, 1, 2, 3].map(i => {
    const a = Math.PI / 4 + i * Math.PI / 2 + (rnd() - 0.5) * 0.4, r = 2.4 + rnd() * 1.2;
    return { kind: 'ball', r: R, density: 2.0, friction: 0.5, restitution: 0.5, angDamp: 0.2, pos: [Math.cos(a) * r, R + 0.05, -Math.sin(a) * r] };
  });
  return { parts: P, racers };
}
export function kinPose(p, t) {
  const q = tiltQ(t);
  if (p.role === 'clock') return { pos: [0, 0, 0], quat: q };
  return { pos: qrot(q, [0, 0, 0]), quat: qmul(q, qax(0, 1, 0, handAngle(p.hand, t))) };
}
export function evaluate(rec) {
  const F = rec.frames, fps = rec.fps;
  const out = [0, 1, 2, 3].map(i => { for (let f = 0; f < F.length; f++) if (F[f][i * 7 + 1] < OUT_Y) return f / fps; return 99; });
  const rank = [0, 1, 2, 3].sort((a, b) => out[b] - out[a]);
  const o = [...out].sort((a, b) => a - b);
  const ann = o[2] < 99 ? o[2] : 99;
  const ft = [0, 1, 2, 3].map(i => i === rank[0] ? ann : 99);
  return { ft, rank, out, ann, summary: { out: out.map(x => +x.toFixed(2)), survivors: out.filter(x => x > 50).length, o: o.map(x => +x.toFixed(2)) } };
}
