import * as THREE from 'three';

// Static, single-material curb stones. Three uploads instance attributes before
// mesh.onBeforeRender, so prepare the visible prefix at scene entry. Keep every
// stone in the buffer for shadows and restore the original instance IDs for picks.
export function marketCurbs(mesh: THREE.InstancedMesh) {
  const total = mesh.count;
  const attribute = mesh.instanceMatrix;
  attribute.setUsage(THREE.DynamicDrawUsage);
  const original = attribute.array;
  const packed = original.slice();
  mesh.geometry.computeBoundingBox();
  const box = mesh.geometry.boundingBox;
  if (!box) throw new Error('Missing curb bounds');
  const matrix = new THREE.Matrix4();
  const stones = Array.from({ length: total }, (_, i) => {
    mesh.getMatrixAt(i, matrix);
    return {
      box: box.clone().applyMatrix4(matrix).expandByScalar(0.01),
      data: original.subarray(i * 16, i * 16 + 16),
      visible: true,
    };
  });
  const view = new THREE.Frustum();
  const projection = new THREE.Matrix4();
  const previous = new THREE.Matrix4().makeScale(0, 0, 0);
  let count = total;
  let multiView = false;
  mesh.onBeforeRender = () => { mesh.count = multiView ? total : count; };
  mesh.onAfterRender = () => { mesh.count = total; };

  return {
    prepare(camera: THREE.Camera) {
      attribute.array = packed;
      multiView = camera instanceof THREE.ArrayCamera;
      if (multiView) return;
      projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(mesh.matrixWorld);
      if (previous.equals(projection)) return;
      previous.copy(projection);
      view.setFromProjectionMatrix(projection);
      let changed = false;
      count = 0;
      for (const stone of stones) {
        const visible = view.intersectsBox(stone.box);
        if (visible !== stone.visible) changed = true;
        stone.visible = visible;
        if (visible) count++;
      }
      if (!changed) return;
      let front = 0, back = count;
      for (const stone of stones) {
        packed.set(stone.data, (stone.visible ? front++ : back++) * 16);
      }
      attribute.needsUpdate = true;
    },
    restore() {
      attribute.array = original;
      mesh.count = total;
    },
  };
}
