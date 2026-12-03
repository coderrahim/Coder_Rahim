// Euler XYZ (radians) -> quaternion {x,y,z,w}, matching THREE.Euler default order.
export function eulerQuat([x, y, z]) {
  const c1 = Math.cos(x / 2), c2 = Math.cos(y / 2), c3 = Math.cos(z / 2);
  const s1 = Math.sin(x / 2), s2 = Math.sin(y / 2), s3 = Math.sin(z / 2);
  return { x: s1 * c2 * c3 + c1 * s2 * s3, y: c1 * s2 * c3 - s1 * c2 * s3, z: c1 * c2 * s3 + s1 * s2 * c3, w: c1 * c2 * c3 - s1 * s2 * s3 };
}
export const NAMES = ['RED', 'YELLOW', 'GREEN', 'PURPLE'];
export const COLORS = [0xff2a2a, 0xffd21a, 0x22dd55, 0xa34dff];
export const CSS = ['#ff2a2a', '#ffd21a', '#22dd55', '#a34dff'];
// monotone time map helper: list of [videoT, simT] knots, linear between.
export function knots(K) { return t => { if (t <= K[0][0]) return K[0][1]; for (let i = 0; i < K.length - 1; i++) if (t <= K[i + 1][0]) { const a = K[i], b = K[i + 1]; return a[1] + (b[1] - a[1]) * (t - a[0]) / (b[0] - a[0]); } const a = K[K.length - 2], b = K[K.length - 1]; return b[1] + (t - b[0]) * (b[1] - a[1]) / (b[0] - a[0]); }; }
