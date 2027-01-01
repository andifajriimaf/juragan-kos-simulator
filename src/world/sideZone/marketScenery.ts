import * as THREE from 'three';

// Market only. Never mutate the original range used for picking or walls.
// Keep a contiguous scratch region for visible runs in the same GPU buffer.
const reuseBudget = new WeakMap<THREE.Scene, number>();
const trimBudget = new WeakMap<THREE.Scene, number>();
const MAX_INDEX_BYTES = 128 * 1024;
export function beginMarketTrim(scene: THREE.Scene) {
  trimBudget.set(scene, MAX_INDEX_BYTES);
  reuseBudget.set(scene, 512);
}

// Rigid LOD decides whether the packed run can win before we touch its buffer.
type DetailRange = { start: number; count: number };
const detailLimit = new WeakMap<THREE.Mesh, DetailRange | undefined>();
export function setMarketDetailLimit(mesh: THREE.Mesh, range: DetailRange | undefined) {
  detailLimit.set(mesh, range);
}

type Section = { first: number; end: number; box: THREE.Box3 };

function marketSections(mesh: THREE.Mesh, sections: Section[], count: number) {
  const geo = mesh.geometry;
  const source = geo.index;
  if (!source) return;
  const data = source.array instanceof Uint16Array ? new Uint16Array(count * 2) : new Uint32Array(count * 2);
  data.set(source.array);
  geo.setIndex(new THREE.BufferAttribute(data, 1).setUsage(THREE.DynamicDrawUsage));
  geo.setDrawRange(0, count);

  // A slot is valid only while this exact immutable section occupies it.
  // Zero is outside the scratch half, including for a section at source 0.
  const slots = new Uint32Array(sections.length);
  let packedIndex = geo.index;
  const upload = { start: count, count: 0 };
  const visible = new Uint8Array(sections.length);
  visible.fill(1);
  const previous = new THREE.Matrix4().makeScale(0, 0, 0);
  const projection = new THREE.Matrix4();
  const frustum = new THREE.Frustum();
  const prior = mesh.onBeforeRender;
  let start = 0, length = count, deferred = false, skipped = false;
  mesh.onBeforeRender = function(renderer, scene, camera, geometry, material, group) {
    prior.call(this, renderer, scene, camera, geometry, material, group);
    const index = geo.index;
    if (!index || (camera as THREE.ArrayCamera).isArrayCamera) return;
    if (packedIndex !== index) {
      packedIndex = index;
      slots.fill(0);
      deferred = true;
    }
    projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(mesh.matrixWorld);
    const limit = detailLimit.get(mesh);
    // A fade or return to close detail can happen with the same visible sections.
    const retry = deferred || (skipped && !limit);
    if (!projection.equals(previous) || retry) {
      previous.copy(projection);
      frustum.setFromProjectionMatrix(projection);
      let first = count, end = 0, needed = 0, changed = retry;
      for (let i = 0; i < sections.length; i++) {
        const part = sections[i];
        const show = frustum.intersectsBox(part.box) ? 1 : 0;
        if (show !== visible[i]) changed = true;
        visible[i] = show;
        if (!show) continue;
        first = Math.min(first, part.first);
        end = part.end;
        needed += part.end - part.first;
      }
      if (changed) {
        // Always cover every visible section. If busy, include internal gaps
        // for this draw and retry even if the camera has stopped.
        start = needed ? first : 0;
        length = end - start;
        deferred = skipped = false;
        if (length > needed) {
          const cost = needed * index.array.BYTES_PER_ELEMENT;
          const budget = trimBudget.get(scene) ?? MAX_INDEX_BYTES;
          if (cost <= budget) {
            trimBudget.set(scene, budget - cost);
            // Keep the same budget/order and strict LOD comparison as before.
            length = needed;
            if (limit && limit.count < needed) {
              skipped = true;
              start = limit.start;
              length = limit.count;
              geo.setDrawRange(start, length);
              return;
            }
            // A camera pan can drop the head of an already packed run.
            // Reuse only exact, contiguous slots. Never move a pending upload
            // or shift a later write away from its normal destination.
            const remaining = reuseBudget.get(scene) ?? 0;
            if (sections.length <= remaining && !index.updateRanges.length &&
                (mesh.parent?.name === 'marketV4Shops' || mesh.name === 'village-hills')) {
              reuseBudget.set(scene, remaining - sections.length);
              let begin = 0, next = 0;
              for (let i = 0; i < sections.length; i++) {
                if (!visible[i]) continue;
                if (!begin) begin = next = slots[i];
                if (next < count || slots[i] !== next) break;
                next += sections[i].end - sections[i].first;
              }
              if (begin > count && next - begin === needed) {
                start = begin;
                geo.setDrawRange(start, needed);
                return;
              }
            }
            let offset = count;
            let low = count * 2, high = 0;
            for (let i = 0; i < sections.length; i++) {
              if (!visible[i]) { slots[i] = 0; continue; }
              const part = sections[i];
              const next = offset + part.end - part.first;
              if (slots[i] !== offset) {
                slots[i] = offset;
                index.array.copyWithin(offset, part.first, part.end);
                low = Math.min(low, offset);
                high = next;
              }
              offset = next;
            }
            // A shorter prefix can use the previous bytes without uploading.
            if (high === 0) {
              geo.setDrawRange(count, needed);
              start = count;
              length = needed;
              return;
            }
            // Another pass may run before WebGL consumes the pending range.
            for (const pending of index.updateRanges) {
              low = Math.min(low, pending.start);
              high = Math.max(high, pending.start + pending.count);
            }
            start = count;
            upload.count = needed;
            upload.start = low;
            if (low !== count || high !== offset) upload.count = high - low;
            index.clearUpdateRanges();
            index.updateRanges.push(upload);
            index.needsUpdate = true;
          } else deferred = cost <= MAX_INDEX_BYTES;
        } else slots.fill(0);
      }
    }
    geo.setDrawRange(start, length);
  };
  mesh.onAfterRender = () => geo.setDrawRange(0, count);
}

// Dedicated non-casting scenery only. Pack visible indexed sections into
// a single draw, preserving their order. Keep the rest at the end so the
// complete geometry is still available for raycasts and subsequent views.
export function trimScenery(mesh: THREE.Mesh, counts: number[], sway = 0, runSize = 6, market = false) {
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
  if (market && index && start === index.count) {
    marketSections(mesh, sections, start);
    return sections;
  }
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
  if (counts.length > 1) return trimScenery(mesh, counts, 0, 1, true);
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
