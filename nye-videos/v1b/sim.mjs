// Physics simulation (Rapier). Usage: node sim.mjs search <from> <to> | node sim.mjs run <seed>
import RAPIER from '@dimforge/rapier3d-compat';
import fs from 'fs';
import { buildTrack, SLOPE, R, START, FINISH_X, GATE_T, spinnerAngle, gateY } from './track.mjs';
await RAPIER.init();

const NAMES = ['RED', 'YELLOW', 'GREEN', 'PURPLE'];
const DUR = 20, FPS = 30, SUB = 8, DT = 1 / (FPS * SUB);
const qY = a => ({ x: 0, y: Math.sin(a / 2), z: 0, w: Math.cos(a / 2) });

function simulate(seed) {
  let s = seed * 9301 + 49297; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const g = 9.81 * (+process.env.GF || 1.8), world = new RAPIER.World({ x: g * Math.sin(SLOPE), y: -g * Math.cos(SLOPE), z: 0 });
  world.timestep = DT;
  world.integrationParameters.maxCcdSubsteps = 4;
  const kin = [];
  for (const p of buildTrack()) {
    if (p.kind === 'box') {
      const b = world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(...p.pos).setRotation(qY(p.rotY)));
      world.createCollider(RAPIER.ColliderDesc.cuboid(...p.half).setFriction(p.role === 'floor' ? 0.5 : 0.05).setRestitution(p.role === 'floor' ? 0.2 : 0.55), b);
    } else if (p.kind === 'cyl') {
      const rot = p.axis === 'z' ? { x: Math.SQRT1_2, y: 0, z: 0, w: Math.SQRT1_2 } : { x: 0, y: 0, z: 0, w: 1 };
      const b = world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(...p.pos).setRotation(rot));
      world.createCollider(RAPIER.ColliderDesc.cylinder(p.hh, p.r).setFriction(p.role === 'bump' ? 0.4 : 0.0).setRestitution(p.role === 'bumper' ? 0.95 : 0.6), b);
    } else if (p.kind === 'spinner') {
      const b = world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(...p.pos));
      world.createCollider(RAPIER.ColliderDesc.cuboid(p.len, 0.25, 0.09).setFriction(0.3).setRestitution(0.6), b);
      world.createCollider(RAPIER.ColliderDesc.cylinder(0.3, 0.16).setFriction(0.3), b);
      kin.push({ b, upd: t => b.setNextKinematicRotation(qY(spinnerAngle(p, t))) });
    } else if (p.kind === 'gate') {
      const b = world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(...p.pos));
      world.createCollider(RAPIER.ColliderDesc.cuboid(...p.half), b);
      kin.push({ b, upd: t => b.setNextKinematicTranslation({ x: p.pos[0], y: gateY(p, t), z: p.pos[2] }) });
    }
  }
  const order = [0, 1, 2, 3].sort(() => rnd() - 0.5); // shuffle lanes
  const balls = order.map((lane, i) => {
    const [x, z] = START[lane];
    const b = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(x + (rnd() - .5) * .6, R + 0.3 + rnd() * .3, z + (rnd() - .5) * .2)
      .setCcdEnabled(true).setLinearDamping(0.05).setAngularDamping(0.15));
    world.createCollider(RAPIER.ColliderDesc.ball(R).setDensity(2.5).setFriction(0.6).setRestitution(0.45), b);
    return b;
  });
  const frames = [], ft = [99, 99, 99, 99], prevX = [0, 0, 0, 0];
  for (let f = 0; f <= DUR * FPS; f++) {
    const fr = [];
    balls.forEach((b, i) => { const p = b.translation(), q = b.rotation(); fr.push(+p.x.toFixed(4), +p.y.toFixed(4), +p.z.toFixed(4), +q.x.toFixed(4), +q.y.toFixed(4), +q.z.toFixed(4), +q.w.toFixed(4)); });
    frames.push(fr);
    for (let k = 0; k < SUB; k++) {
      const t = (f * SUB + k) * DT;
      kin.forEach(o => o.upd(t + DT));
      world.step();
      balls.forEach((b, i) => { const x = b.translation().x; if (ft[i] > 90 && prevX[i] < FINISH_X && x >= FINISH_X) ft[i] = t + DT * (FINISH_X - prevX[i]) / Math.max(1e-6, x - prevX[i]); prevX[i] = x; });
    }
  }
  // lead changes after the gate opens
  let leader = -1, changes = 0, leaders = new Set();
  frames.forEach((fr, f) => {
    const t = f / FPS; if (t < GATE_T + 1.2) return;
    let best = 0; for (let i = 1; i < 4; i++) if (fr[i * 7] > fr[best * 7]) best = i;
    if (ft.some(x => x <= t)) return;
    if (best !== leader) { if (leader >= 0) changes++; leader = best; leaders.add(best); }
  });
  const rank = [0, 1, 2, 3].sort((a, b) => ft[a] - ft[b]);
  let spread = 0; frames.forEach((fr, f) => { const t = f / FPS; if (t < GATE_T || t > Math.min(...ft)) return; const xs = [0, 7, 14, 21].map(k => fr[k]); spread = Math.max(spread, Math.max(...xs) - Math.min(...xs)); });
  return { seed, frames, ft, rank, changes, leaders: leaders.size, margin: ft[rank[1]] - ft[rank[0]], spread };
}

const [mode, a, b] = process.argv.slice(2);
if (mode === 'search') {
  for (let sd = +a; sd < +b; sd++) {
    const r = simulate(sd);
    console.log(sd, 'win', NAMES[r.rank[0]], 'ft', r.ft.map(x => x.toFixed(2)).join(' '), 'margin', r.margin.toFixed(2), 'chg', r.changes, 'leaders', r.leaders, 'spread', r.spread.toFixed(1), 'last', Math.max(...r.ft).toFixed(1));
  }
} else {
  const r = simulate(+a);
  fs.writeFileSync(new URL('./race.json', import.meta.url), JSON.stringify({ seed: r.seed, ft: r.ft, frames: r.frames }));
  console.log('saved', NAMES[r.rank[0]], r.ft, r.changes);
}
