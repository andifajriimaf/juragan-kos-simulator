import * as THREE from 'three';

// Only the Kos material factory opts in. Custom props, fades, decals and
// interactable replacements keep their own shaders and render states.
type Surface = THREE.MeshStandardMaterial | THREE.MeshLambertMaterial;
const surfaces = new WeakSet<Surface>();

export function registerKosSurface(m: Surface): void {
  surfaces.add(m);
}

function plain(m: Surface): boolean {
  return m.visible && m.opacity === 1 && !m.transparent && !m.alphaTest && !m.alphaHash && !m.alphaMap &&
    !m.vertexColors && !m.flatShading && !m.wireframe && !m.emissiveMap && !m.emissive.r && !m.emissive.g && !m.emissive.b &&
    !m.displacementMap && !m.bumpMap && !m.lightMap && !m.aoMap && !m.envMap && !m.clippingPlanes?.length &&
    !m.polygonOffset && !m.stencilWrite && m.depthWrite && m.depthTest && m.colorWrite && m.fog && m.toneMapped &&
    m.side === THREE.FrontSide && m.depthFunc === THREE.LessEqualDepth && !m.dithering &&
    !m.premultipliedAlpha && !m.alphaToCoverage && m.blending === THREE.NormalBlending &&
    m.onBeforeCompile === THREE.Material.prototype.onBeforeCompile;
}

export function surfaceKey(m: THREE.Material): string {
  if ((m instanceof THREE.MeshLambertMaterial || m instanceof THREE.MeshStandardMaterial) &&
      surfaces.has(m) && plain(m)) {
    const key = [m.type, m.map?.uuid, m.normalMap?.uuid, m.normalScale.x, m.normalScale.y];
    if (m instanceof THREE.MeshStandardMaterial) key.push(m.roughness, m.metalness, m.roughnessMap?.uuid, m.metalnessMap?.uuid);
    return key.join(':');
  }
  return m.uuid;
}

// Weather and paint can change after collection. Only the live diffuse
// color goes into the instance attribute. Diverging surfaces draw normally.
export function matchesSurface(m: Surface, reference: Surface): boolean {
  if (!plain(m) || m.map !== reference.map || m.normalMap !== reference.normalMap ||
      m.normalMapType !== reference.normalMapType || !m.normalScale.equals(reference.normalScale)) return false;
  if (m instanceof THREE.MeshStandardMaterial && reference instanceof THREE.MeshStandardMaterial) {
    return m.roughness === reference.roughness && m.metalness === reference.metalness &&
      m.roughnessMap === reference.roughnessMap && m.metalnessMap === reference.metalnessMap;
  }
  return m instanceof THREE.MeshLambertMaterial && reference instanceof THREE.MeshLambertMaterial;
}

// Small props (coat hangers, washer doors, chair legs) often allocate separate
// geometries. Parameters alone don't prove equality after e.g. translate().
// Compare the actual buffers once when the shop is rebuilt, never per frame.
function identical(a: THREE.BufferGeometry, b: THREE.BufferGeometry): boolean {
  if (a === b) return true;
  if (a.drawRange.count !== b.drawRange.count || a.drawRange.start !== b.drawRange.start ||
      a.index?.count !== b.index?.count) return false;
  if (a.index && b.index) {
    for (let i = 0; i < a.index.count; i++) if (a.index.array[i] !== b.index.array[i]) return false;
  }
  const keys = Object.keys(a.attributes);
  if (keys.length !== Object.keys(b.attributes).length) return false;
  for (const key of keys) {
    const u = a.attributes[key], v = b.attributes[key];
    if (!(u instanceof THREE.BufferAttribute) || !(v instanceof THREE.BufferAttribute) ||
        u.itemSize !== v.itemSize || u.normalized !== v.normalized || u.array.constructor !== v.array.constructor ||
        u.array.length !== v.array.length) return false;
    for (let i = 0; i < u.array.length; i++) if (u.array[i] !== v.array[i]) return false;
  }
  return true;
}

export function shopGeometryKey(g: THREE.BufferGeometry, shapes: Map<string, THREE.BufferGeometry>): string {
  // Different koi can share a moving part only when all vertex colors,
  // positions and normals match. Keep every pivot and swim path independent.
  if (g.userData.koiBody || g.userData.koiTail) {
    const key = (g.userData.koiTail ? 'tail' : 'body') + g.attributes.position.count;
    const first = shapes.get(key);
    if (!first) shapes.set(key, g);
    else if (identical(g, first)) return first.uuid;
    return g.uuid;
  }
  if (!(g instanceof THREE.BoxGeometry || g instanceof THREE.CylinderGeometry || g instanceof THREE.TorusGeometry ||
        g instanceof THREE.PlaneGeometry || g instanceof THREE.CircleGeometry || g instanceof THREE.SphereGeometry)) return g.uuid;
  const key = g.type + JSON.stringify(g.parameters);
  const first = shapes.get(key);
  if (!first) shapes.set(key, g);
  else if (identical(g, first)) return first.uuid;
  return g.uuid;
}
