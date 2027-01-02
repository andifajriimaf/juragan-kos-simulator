import { Quaternion, Vector3, type AnimationClip } from 'three';

// Hanya salinan Walk dalam template. Sumbu Z menghadap depan pada kedua rig pemilik.
export function refineOwnerWalk(walk: AnimationClip, modelUrl?: string): void {
  const model = modelUrl?.match(/(?:^|\/)pemilik-(pria|wanita)\.glb(?:[?#]|$)/)?.[1];
  if (!model) return;
  const track = (name: string) => walk.tracks.find(t => t.name === name);
  const hips = track('Hips.position');
  const twist = track('Hips.quaternion');
  const left = track('LeftUpLeg.quaternion');
  const right = track('RightUpLeg.quaternion');
  if (!hips || !left || !right) return;

  // Lebar pangkal paha dan jarak pergelangan kaki berbeda pada tiap model.
  const angle = model === 'pria' ? 0.061 : 0.039;
  const axis = new Vector3();
  const rotation = new Quaternion();
  const correction = new Quaternion();
  for (const thigh of [left, right]) {
    for (let i = 0; i < thigh.times.length; i++) {
      axis.set(0, 0, 1);
      // Ubah sumbu depan ke ruang lokal paha saat pinggul ikut berputar.
      if (twist && twist.times[i] === thigh.times[i]) {
        axis.applyQuaternion(rotation.fromArray(twist.values, i * 4).invert());
      }
      correction.setFromAxisAngle(axis, thigh === left ? -angle : angle);
      rotation.fromArray(thigh.values, i * 4).premultiply(correction).normalize().toArray(thigh.values, i * 4);
    }
  }
  for (let i = 0; i < hips.values.length; i += 3) hips.values[i] *= 0.7;
}
