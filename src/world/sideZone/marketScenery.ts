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
