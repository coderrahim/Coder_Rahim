// Generic Rapier simulation + recorder shared by all physics videos.
// A scene module exports: meta, build(rnd), kinPose(part, simT), evaluate(rec)
import RAPIER from '@dimforge/rapier3d-compat';
import { eulerQuat } from './math.mjs';
await RAPIER.init();

export function simulate(scene, seed) {
  let s = (seed * 9301 + 49297) % 2147483647 || 1;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const { meta } = scene;
  const world = new RAPIER.World({ x: meta.gravity[0], y: meta.gravity[1], z: meta.gravity[2] });
  const DT = 1 / (meta.hz || 240);
  world.timestep = DT;
  world.integrationParameters.maxCcdSubsteps = 4;
  const { parts, racers } = scene.build(rnd);
  const roleOf = new Map(), kin = [], props = [];
  const AE = RAPIER.ActiveEvents.CONTACT_FORCE_EVENTS;

  function colliderDesc(p) {
    let d;
    if (p.kind === 'box') d = RAPIER.ColliderDesc.cuboid(...p.half);
    else if (p.kind === 'cyl') d = RAPIER.ColliderDesc.cylinder(p.hh, p.r);
    else if (p.kind === 'ball') d = RAPIER.ColliderDesc.ball(p.r);
    else if (p.kind === 'cone') d = RAPIER.ColliderDesc.cone(p.hh, p.r);
    d.setFriction(p.friction ?? 0.5).setRestitution(p.restitution ?? 0.4);
    if (p.density) d.setDensity(p.density);
    return d;
  }
  function addColliders(p, body, tag) {
    const list = p.compound || [p];
    for (const c of list) {
      const d = colliderDesc({ ...p, ...c });
      if (p.compound) { d.setTranslation(...(c.offset || [0, 0, 0])); if (c.rot) d.setRotation(eulerQuat(c.rot)); }
      d.setActiveEvents(AE).setContactForceEventThreshold(meta.forceThreshold ?? 5);
      const col = world.createCollider(d, body);
      roleOf.set(col.handle, tag);
    }
  }
  for (const p of parts) {
    const rot = eulerQuat(p.rot || [0, 0, 0]);
    let bd;
    if (p.kin) bd = RAPIER.RigidBodyDesc.kinematicPositionBased();
    else if (p.dynamic) bd = RAPIER.RigidBodyDesc.dynamic().setCcdEnabled(true).setLinearDamping(p.linDamp ?? 0.05).setAngularDamping(p.angDamp ?? 0.1);
    else bd = RAPIER.RigidBodyDesc.fixed();
    bd.setTranslation(...p.pos).setRotation(rot);
    const body = world.createRigidBody(bd);
    addColliders(p, body, { role: p.role || p.kind, id: p.id });
    if (p.kin) kin.push({ p, body });
    if (p.dynamic) {
      props.push({ p, body });
      if (p.sleep) body.sleep();
      if (p.vel) body.setLinvel({ x: p.vel[0], y: p.vel[1], z: p.vel[2] }, true);
      if (p.hinge) { // revolute joint to the world
        const anchorBody = world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(...p.hinge.anchor));
        const j = RAPIER.JointData.revolute({ x: 0, y: 0, z: 0 }, { x: p.hinge.anchor[0] - p.pos[0], y: p.hinge.anchor[1] - p.pos[1], z: p.hinge.anchor[2] - p.pos[2] }, { x: p.hinge.axis[0], y: p.hinge.axis[1], z: p.hinge.axis[2] });
        world.createImpulseJoint(j, anchorBody, body, true);
      }
    }
  }
  const rbodies = racers.map((r, i) => {
    const b = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(...r.pos).setRotation(eulerQuat(r.rot || [0, 0, 0]))
      .setCcdEnabled(true).setLinearDamping(r.linDamp ?? 0.05).setAngularDamping(r.angDamp ?? 0.15).setEnabled(!r.held));
    addColliders(r, b, { role: 'racer', id: i });
    return b;
  });
  const eq = new RAPIER.EventQueue(true);
  const timeMap = meta.timeMap || (t => t);
  const NF = Math.round(meta.duration * meta.fps);
  const frames = [], propFrames = [], events = [];
  let simT = 0;
  const pose = b => { const p = b.translation(), q = b.rotation(); return [p.x, p.y, p.z, q.x, q.y, q.z, q.w].map(v => +v.toFixed(4)); };
  const lastEv = new Map();
  const PRI = meta.soundPriority || ['racer', 'bumper', 'peg', 'wheel', 'spinner', 'stopper', 'gate', 'bump', 'board', 'funnel', 'shelf', 'wall', 'frame', 'glass', 'back', 'floor'];
  const rcols = rbodies.map(b => b.collider(0)), prevV = rbodies.map(b => ({ ...b.linvel() }));
  function detect() {
    rbodies.forEach((b, i) => {
      const v = b.linvel(), p = prevV[i];
      const dv = Math.hypot(v.x - p.x - meta.gravity[0] * DT, v.y - p.y - meta.gravity[1] * DT, v.z - p.z - meta.gravity[2] * DT);
      prevV[i] = { ...v };
      if (!b.isEnabled() || dv < (meta.impactDv ?? 0.9)) return;
      let best = null, other = -1;
      world.contactPairsWith(rcols[i], c => { const r = roleOf.get(c.handle); if (!r) return; const k = PRI.indexOf(r.role), kb = best ? PRI.indexOf(best) : 1e9; if (!best || (k >= 0 && k < kb)) { best = r.role; other = r.id; } });
      if (!best) return;
      if (best === 'racer' && other < i) return;
      const key = i + best; if (simT - (lastEv.get(key) ?? -1) < 0.06) return; lastEv.set(key, simT);
      const pp = b.translation();
      events.push({ simT: +simT.toFixed(4), f: +dv.toFixed(2), a: 'racer', b: best, i, x: +pp.x.toFixed(2), y: +pp.y.toFixed(2), z: +pp.z.toFixed(2) });
    });
  }
  for (let f = 0; f <= NF; f++) {
    const vt = f / meta.fps, target = timeMap(vt);
    while (simT < target - 1e-9) {
      for (const k of kin) { const ps = scene.kinPose(k.p, simT + DT); k.body.setNextKinematicTranslation({ x: ps.pos[0], y: ps.pos[1], z: ps.pos[2] }); k.body.setNextKinematicRotation(ps.quat); }
      racers.forEach((r, i) => { if (r.release !== undefined && simT >= r.release && !rbodies[i].isEnabled()) { rbodies[i].setEnabled(true); if (r.vel) rbodies[i].setLinvel({ x: r.vel[0], y: r.vel[1], z: r.vel[2] }, true); if (r.angvel) rbodies[i].setAngvel({ x: r.angvel[0], y: r.angvel[1], z: r.angvel[2] }, true); } });
      if (scene.control) scene.control(simT, rbodies, props.map(o => o.body), world);
      world.step(eq);
      simT += DT;
      detect();
    }
    frames.push(rbodies.flatMap(pose));
    propFrames.push(props.flatMap(o => pose(o.body)));
  }
  // video time for events (invert monotone time map numerically)
  const vtOf = st => { let lo = 0, hi = meta.duration; for (let k = 0; k < 40; k++) { const m = (lo + hi) / 2; if (timeMap(m) < st) lo = m; else hi = m; } return +hi.toFixed(4); };
  events.forEach(e => e.t = vtOf(e.simT));
  const rec = { seed, frames, propFrames, propRoles: props.map(o => o.p.role), events, fps: meta.fps };
  Object.assign(rec, scene.evaluate(rec));
  return rec;
}
