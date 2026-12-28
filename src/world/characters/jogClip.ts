import * as THREE from 'three';

/** In-place jog for the shared KosKita V4 skeleton. Created once per rig template,
 * never in the update loop. Leg IK keeps the stance near floor height. */
export function createJogClip(root: THREE.Group, walk: THREE.AnimationClip): THREE.AnimationClip | null {
  const hips = root.getObjectByName('Hips');
  const thigh = root.getObjectByName('LeftUpLeg');
  const shin = root.getObjectByName('LeftLeg');
  const foot = root.getObjectByName('LeftFoot');
  if (!hips || !thigh || !shin || !foot || Math.abs(shin.position.y) < 0.1 || Math.abs(shin.position.z) > 0.05) return null;
  const upper = Math.abs(shin.position.y);
  const lower = Math.abs(foot.position.y);
  const length = upper + lower;
  const duration = 0.72;
  const count = 24;
  const times = Array.from({ length: count + 1 }, (_, i) => i * duration / count);
  const tracks: THREE.KeyframeTrack[] = [];
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  function rotation(name: string, angles: (p: number) => [number, number, number]) {
    if (!root.getObjectByName(name)) return;
    const values: number[] = [];
    for (let i = 0; i <= count; i++) {
      const [x, y, z] = angles((i % count) / count);
      q.setFromEuler(e.set(x, y, z));
      values.push(q.x, q.y, q.z, q.w);
    }
    tracks.push(new THREE.QuaternionKeyframeTrack(name + '.quaternion', times, values));
  }
  const bob = (p: number) => 0.018 * Math.cos(p * Math.PI * 4);
  const base = length * 0.90;
  const positions = times.flatMap((_, i) => [hips.position.x, hips.position.y - (length - base) + bob(i / count), hips.position.z]);
  tracks.push(new THREE.VectorKeyframeTrack('Hips.position', times, positions));
  rotation('Hips', p => [0.04, 0.075 * Math.sin(p * Math.PI * 2), 0.025 * Math.cos(p * Math.PI * 2)]);
  rotation('Spine', p => [0.15, -0.10 * Math.sin(p * Math.PI * 2), -0.025 * Math.cos(p * Math.PI * 2)]);
  rotation('Head', p => [-0.12, 0, 0.015 * Math.sin(p * Math.PI * 2)]);
  for (const side of ['Left', 'Right'] as const) {
    const offset = side === 'Left' ? 0 : 0.5;
    const sign = side === 'Left' ? 1 : -1;
    const leg = (p: number) => {
      const phase = (p + offset) % 1;
      const stance = 0.47;
      const stride = length * 0.69;
      let z: number, lift: number;
      if (phase < stance) {
        z = stride * (0.5 - phase / stance);
        lift = 0;
      } else {
        const u = (phase - stance) / (1 - stance);
        z = stride * (-0.5 + u * u * (3 - 2 * u));
        lift = Math.sin(Math.PI * u) * length * 0.27;
      }
      const down = base + bob(p) - lift;
      const d = Math.min(length * 0.995, Math.max(Math.abs(upper - lower) + 0.001, Math.hypot(down, z)));
      const a = Math.atan2(z, down) + Math.acos(THREE.MathUtils.clamp((upper * upper + d * d - lower * lower) / (2 * upper * d), -1, 1));
      const b = Math.PI - Math.acos(THREE.MathUtils.clamp((upper * upper + lower * lower - d * d) / (2 * upper * lower), -1, 1));
      return [a, b] as const;
    };
    rotation(side + 'UpLeg', p => [-leg(p)[0], 0, sign * 0.018]);
    rotation(side + 'Leg', p => [leg(p)[1], 0, 0]);
    rotation(side + 'Foot', p => [leg(p)[0] - leg(p)[1], 0, 0]);
    rotation(side + 'Arm', p => [0.14 + 0.50 * Math.cos((p + offset) * Math.PI * 2), 0, sign * 0.10]);
    rotation(side + 'ForeArm', p => [-0.93 - 0.14 * Math.cos((p + offset) * Math.PI * 2), 0, 0]);
  }
  // Preserve hand/finger and translation channels from the authored walk.
  const overridden = new Set(tracks.map(t => t.name));
  for (const source of walk.tracks) {
    if (overridden.has(source.name)) continue;
    const track = source.clone();
    track.scale(duration / walk.duration);
    tracks.push(track);
  }
  return new THREE.AnimationClip('Jog', duration, tracks);
}
