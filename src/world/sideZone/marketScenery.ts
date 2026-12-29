import * as THREE from 'three';

// Dedicated non-casting scenery only. Pack visible indexed sections into
// a single draw, preserving their order. Keep the rest at the end so the
// complete geometry is still available for raycasts and subsequent views.
export function trimScenery(mesh: THREE.Mesh, counts: number[], sway = 0, runSize = 6) {
  const geo = mesh.geometry;
  const { position } = geo.attributes;
  const point = new THREE.Vector3();
  let start = 0;
  // Bound a small run of contiguous parts together to cap per-view CPU work.
  const runs: number[] = [];
  for (let i = 0; i < counts.length; i++) {
    const k = Math.floor(i/runSize);
    runs[k] = (runs[k] ?? 0) + counts[i];
  }
  const sections = runs.map(count => {
    const box = new THREE.Box3();
    const first = start;
    for (let i = 0; i < count; i++, start++) {
      box.expandByPoint(point.fromBufferAttribute(position, geo.index ? geo.index.getX(start) : start));
    }
    box.expandByScalar(sway);
    return { first, end: start, box };
  });
  const index = geo.index;
  const original = index?.array.slice();
  const visible = new Uint8Array(sections.length);
  visible.fill(1);
  let length = start;
  const previous = new THREE.Matrix4().makeScale(0, 0, 0);
  const projection = new THREE.Matrix4();
  const frustum = new THREE.Frustum();
  const prior = mesh.onBeforeRender;
  mesh.onBeforeRender = function(renderer, scene, camera, geometry, material, group) {
    prior.call(this, renderer, scene, camera, geometry, material, group);
    if ((camera as THREE.ArrayCamera).isArrayCamera) return;
    projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(mesh.matrixWorld);
    if (index && original && start === index.count) {
      if (!projection.equals(previous)) {
        previous.copy(projection);
        frustum.setFromProjectionMatrix(projection);
        let changed = false;
        for (let i = 0; i < sections.length; i++) {
          const next = frustum.intersectsBox(sections[i].box) ? 1 : 0;
          if (next !== visible[i]) { changed = true; visible[i] = next; }
        }
        if (changed) {
          let offset = 0;
          for (let pass = 1; pass >= 0; pass--) {
            for (let i = 0; i < sections.length; i++) {
              if (visible[i] !== pass) continue;
              const section = sections[i];
              for (let j = section.first; j < section.end; j++) index.array[offset++] = original[j];
            }
            if (pass === 1) length = offset;
          }
          index.needsUpdate = true;
        }
      }
      geo.setDrawRange(0, length);
      return;
    }
    frustum.setFromProjectionMatrix(projection);
    let first = 0, last = sections.length-1;
    while (first <= last && !frustum.intersectsBox(sections[first].box)) first++;
    while (last > first && !frustum.intersectsBox(sections[last].box)) last--;
    if (first > last) geo.setDrawRange(0, 0);
    else geo.setDrawRange(sections[first].first, sections[last].end-sections[first].first);
  };
  mesh.onAfterRender = () => geo.setDrawRange(0, Infinity);
}

// Rigid meshes only. Keep index buffers private to a single draw owner.
export function trimMarketMesh(mesh: THREE.Mesh, triangles = 96) {
  const index = mesh.geometry.index;
  if (!index || mesh.castShadow || mesh.geometry.groups.length || mesh.geometry.userData.shared) return;
  const counts: number[] = [];
  const stride = triangles * 3;
  for (let i = 0; i < index.count; i += stride) counts.push(Math.min(stride, index.count - i));
  if (counts.length > 1) trimScenery(mesh, counts, 0, 1);
}

// Static gate and alley trim from the coloured kit uses unindexed triangles.
// Index once so the renderer can skip internal sections, not just both ends.
export function trimMarketAssembly(root: THREE.Group) {
  const owners = new Map<THREE.BufferGeometry, number>();
  root.traverse(obj => {
    if (obj instanceof THREE.Mesh) owners.set(obj.geometry, (owners.get(obj.geometry) ?? 0) + 1);
  });
  root.traverse(obj => {
    if (!(obj instanceof THREE.Mesh) || obj instanceof THREE.InstancedMesh || obj.castShadow ||
        obj.geometry.userData.shared || owners.get(obj.geometry) !== 1 ||
        Array.isArray(obj.material) || obj.material.transparent) return;
    const geo = obj.geometry;
    if (!geo.index && geo.attributes.position.count >= 384 && geo.attributes.position.count < 65536) {
      const index = new Uint16Array(geo.attributes.position.count);
      for (let i = 0; i < index.length; i++) index[i] = i;
      geo.setIndex(new THREE.BufferAttribute(index, 1));
    }
    trimMarketMesh(obj, 48);
  });
}
