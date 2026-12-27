import * as THREE from 'three';

// Preserve one draw per batch. Trim only whole contiguous sections at its
// ends, without moving vertices or uploading a new index buffer each frame.
export function trimScenery(mesh: THREE.Mesh, counts: number[], sway = 0) {
  const geo = mesh.geometry;
  const { position } = geo.attributes;
  const point = new THREE.Vector3();
  let start = 0;
  // Bound a small run of contiguous parts together to cap per-view CPU work.
  const runs: number[] = [];
  for (let i = 0; i < counts.length; i++) {
    const k = Math.floor(i/6);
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
  const projection = new THREE.Matrix4();
  const frustum = new THREE.Frustum();
  const prior = mesh.onBeforeRender;
  mesh.onBeforeRender = function(renderer, scene, camera, geometry, material, group) {
    prior.call(this, renderer, scene, camera, geometry, material, group);
    if ((camera as THREE.ArrayCamera).isArrayCamera) return;
    projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(mesh.matrixWorld);
    frustum.setFromProjectionMatrix(projection);
    let first = 0, last = sections.length-1;
    while (first <= last && !frustum.intersectsBox(sections[first].box)) first++;
    while (last > first && !frustum.intersectsBox(sections[last].box)) last--;
    if (first > last) geo.setDrawRange(0, 0);
    else geo.setDrawRange(sections[first].first, sections[last].end-sections[first].first);
  };
  mesh.onAfterRender = () => geo.setDrawRange(0, Infinity);
}
