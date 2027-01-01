import * as THREE from 'three';
import { trimScenery } from './marketScenery.ts';
import { Kit } from './gardenKit.ts';
import { getMarketGroundY } from './marketGround.ts';

// Soft planting only. Leave the existing trunk colliders and paths untouched.
export function plantTreeBeds(scene: THREE.Scene, spots: readonly [number, number, number][]) {
  const group = new THREE.Group();
  group.name = 'market-tree-beds';
  const kit = new Kit(group, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.94 }));
  spots.forEach(([x, z], index) => {
    const y = getMarketGroundY(x, z);
    kit.cyl(0x826349, x, y+0.014, z, 0.63, 0.67, 0.036, 14);
    kit.cyl(0x698847, x, y+0.05, z, 0.53, 0.62, 0.07, 14);
    for (let i = 0; i < 10; i++) {
      const a = i*Math.PI/5 + index;
      const dx = Math.sin(a), dz = Math.cos(a);
      const size = 0.17 + 0.055*Math.sin(3*a + index) + 0.026*Math.cos(index * 2);
      kit.add(new THREE.SphereGeometry(1, 7, 4).scale(0.23, size, 0.22),
        [0x699d50, 0x97bf58, 0x508856][(i+index)%3], x+dx*0.42, y+0.12, z+dz*0.42);
      if (i%2) continue;
      const cx = x+dx*0.46, cy = y+0.13+size, cz = z+dz*0.46;
      const petal = [0xffb642, 0xff947b, 0xffefc3][(i+index)%3];
      for (let j = 0; j < 5; j++) {
        const angle = j*Math.PI*0.4;
        const offset = 0.052*Math.cos(angle);
        const rise = 0.046*Math.sin(angle);
        kit.add(new THREE.OctahedronGeometry(0.047), petal, cx+dz*offset-dx*rise, cy+rise, cz-dx*offset-dz*rise);
      }
      kit.add(new THREE.OctahedronGeometry(0.04), 0xffd155, cx+dx*0.02, cy+0.02, cz+dz*0.02);
    }
  });
  kit.finish();
  // Each bed has the same vertex layout. Cull only whole beds.
  for (const mesh of group.children) {
    if (!(mesh instanceof THREE.Mesh) || !spots.length) continue;
    const count = mesh.geometry.attributes.position.count;
    if (count > 65535 || count % (spots.length * 3)) continue;
    const indices = new Uint16Array(count);
    for (let i = 0; i < count; i++) indices[i] = i;
    mesh.geometry.setIndex(new THREE.BufferAttribute(indices, 1));
    const sizes: number[] = [];
    for (let i = 0; i < spots.length; i++) sizes.push(count / spots.length);
    trimScenery(mesh, sizes, 0, 1, true);
  }
  scene.add(group);
}

// Three offset ripples per puddle in a single dynamic mesh, updated only during rain.
export function addRipples(group: THREE.Group) {
  const centers = group.children.map(child => child.position);
  const segments = 16;
  const count = centers.length*3;
  const geometry = new THREE.BufferGeometry();
  const pos = new THREE.BufferAttribute(new Float32Array(count*segments*6), 3).setUsage(THREE.DynamicDrawUsage);
  const colors = new THREE.BufferAttribute(new Float32Array(count*segments*8).fill(1), 4).setUsage(THREE.DynamicDrawUsage);
  const indices: number[] = [];
  const unit = Array.from({length: segments}, (_, i) => {
    const a = i*Math.PI*2/segments;
    return [Math.cos(a), Math.sin(a)];
  });
  for (let i = 0; i < count; i++) {
    for (let j = 0; j < segments; j++) {
      const a = (i*segments+j)*2, b = (i*segments+(j+1)%segments)*2;
      indices.push(a,b,a+1, b,b+1,a+1);
    }
  }
  geometry.setIndex(indices);
  geometry.setAttribute('position', pos);
  geometry.setAttribute('color', colors);
  const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({
    color: 0xc7ecff, vertexColors: true, transparent: true, depthWrite: false,
  }));
  mesh.renderOrder = 1;
  group.add(mesh);
  const offsets = Array.from({length: count}, (_, i) => 0.105*Math.cos(i*2.7));
  // Include the widest ring, lateral offset and a margin at the view edge.
  const size = new THREE.Vector3(1.12, 0.12, 0.76);
  const boxes = centers.map(c => new THREE.Box3().setFromCenterAndSize(c, size));
  const view = new THREE.Frustum(), projection = new THREE.Matrix4();
  const positions = { start: 0, count: 0 }, tint = { start: 0, count: 0 };
  let time = 0;
  function prepare(camera?: THREE.Camera) {
    if (camera) {
      projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      view.setFromProjectionMatrix(projection.multiply(mesh.matrixWorld));
    }
    let used = 0;
    for (let i = 0; i < count; i++) {
      if (camera && i % 3 === 0 && !view.intersectsBox(boxes[i / 3])) {
        i += 2;
        continue;
      }
      const center = centers[Math.floor(i/3)];
      const phase = (time*1.32+i*0.37)%1;
      const x = center.x + (i%3-1)*0.32;
      const z = center.z + offsets[i];
      const radius = 0.025+phase*0.16;
      const alpha = 0.68*(1-phase);
      for (let j = 0; j < segments; j++) {
        const v = (used*segments+j)*2;
        for (let k = 0; k < 2; k++) {
          const r = radius+k*0.011;
          pos.setXYZ(v+k, x+r*unit[j][0], center.y+0.005, z+r*unit[j][1]);
          colors.setW(v+k, alpha);
        }
      }
      used++;
    }
    geometry.setDrawRange(0, used * segments * 6);
    if (!used) return;
    positions.count = used * segments * 6;
    tint.count = used * segments * 8;
    pos.clearUpdateRanges();
    colors.clearUpdateRanges();
    pos.updateRanges.push(positions);
    colors.updateRanges.push(tint);
    pos.needsUpdate = colors.needsUpdate = true;
  }
  prepare();
  geometry.boundingSphere = boxes.reduce((box, b) => box.union(b), new THREE.Box3())
    .getBoundingSphere(new THREE.Sphere());
  return { mesh, prepare, update(t: number) { time = t; } };
}
