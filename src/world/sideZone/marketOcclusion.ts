import * as THREE from 'three';

type Section = { first: number; end: number; box: THREE.Box3 };
type Entry = {
  geometry: THREE.BufferGeometry;
  position: THREE.BufferAttribute;
  version: number;
  index: THREE.BufferAttribute | null;
  count: number;
  sections: Section[];
};

const prepared = new WeakMap<THREE.Mesh, Entry>();
const STRIDE = 96 * 3;
const MAX_BOXES = 256;
const MAX_TRIANGLES = 2304;

// Only opt in rigid market kits with an immutable original index prefix.
// Shops already have conservative bounds for the same runs used for rendering.
export function prepareMarketOccluder(mesh: THREE.Mesh, sections?: Section[]) {
  const geometry = mesh.geometry;
  const { position } = geometry.attributes;
  const index = geometry.index;
  const count = Math.min(geometry.drawRange.count, index?.count ?? position.count);
  if (!(position instanceof THREE.BufferAttribute) || position.usage !== THREE.StaticDrawUsage ||
      geometry.drawRange.start || count < 900 || count % 3 || count > STRIDE * MAX_BOXES ||
      mesh instanceof THREE.SkinnedMesh || mesh instanceof THREE.InstancedMesh) return;

  if (!sections) {
    sections = [];
    const point = new THREE.Vector3();
    for (let first = 0; first < count; first += STRIDE) {
      const end = Math.min(first + STRIDE, count);
      const box = new THREE.Box3();
      for (let i = first; i < end; i++) {
        box.expandByPoint(point.fromBufferAttribute(position, index ? index.getX(i) : i));
      }
      sections.push({ first, end, box });
    }
  }
  if (sections.at(-1)?.end !== count) return;
  prepared.set(mesh, { geometry, position, version: position.version, index, count, sections });
}

// Fading needs only a yes/no per object. Never change the mesh's raycast,
// material, index or draw range. Undefined requests the normal Three raycast.
export class MarketOcclusion {
  private boxes = 0;
  private triangles = 0;
  private readonly inverse = new THREE.Matrix4();
  private readonly local = new THREE.Ray();
  private readonly box = new THREE.Box3();
  private readonly hit = new THREE.Vector3();
  private readonly a = new THREE.Vector3();
  private readonly b = new THREE.Vector3();
  private readonly c = new THREE.Vector3();

  begin() {
    this.boxes = MAX_BOXES;
    this.triangles = MAX_TRIANGLES;
  }

  intersects(mesh: THREE.Mesh, caster: THREE.Raycaster): boolean | undefined {
    const entry = prepared.get(mesh);
    if (!entry || entry.sections.length > this.boxes) return;
    const { geometry, index, position, count, sections } = entry;
    const material = mesh.material;
    if (mesh.geometry !== geometry || geometry.index !== index || geometry.attributes.position !== position ||
        position.version !== entry.version || geometry.groups.length || mesh.morphTargetInfluences ||
        geometry.drawRange.start !== 0 || Math.min(geometry.drawRange.count, index?.count ?? position.count) !== count ||
        Array.isArray(material) || mesh.raycast !== THREE.Mesh.prototype.raycast ||
        mesh.getVertexPosition !== THREE.Mesh.prototype.getVertexPosition || !mesh.matrixWorld.determinant()) return;
    if (!mesh.layers.test(caster.layers)) return false;

    this.boxes -= sections.length;
    this.inverse.copy(mesh.matrixWorld).invert();
    const ray = this.local.copy(caster.ray).applyMatrix4(this.inverse);
    const farSq = caster.ray.at(caster.far, this.hit).applyMatrix4(this.inverse).distanceToSquared(ray.origin);
    for (let i = 0; i < sections.length; i++) {
      const part = sections[i];
      const box = this.box.copy(part.box).expandByScalar(0.001);
      if (!box.containsPoint(ray.origin) &&
          (!ray.intersectBox(box, this.hit) || this.hit.distanceToSquared(ray.origin) > farSq + 0.001)) continue;
      const triangles = (part.end - part.first) / 3;
      if (triangles > this.triangles) return;
      this.triangles -= triangles;
      for (let j = part.first; j < part.end; j += 3) {
        mesh.getVertexPosition(index ? index.getX(j) : j, this.a);
        mesh.getVertexPosition(index ? index.getX(j + 1) : j + 1, this.b);
        mesh.getVertexPosition(index ? index.getX(j + 2) : j + 2, this.c);
        const hit = material.side === THREE.BackSide
          ? ray.intersectTriangle(this.c, this.b, this.a, true, this.hit)
          : ray.intersectTriangle(this.a, this.b, this.c, material.side === THREE.FrontSide, this.hit);
        if (!hit) continue;
        const distance = caster.ray.origin.distanceTo(hit.applyMatrix4(mesh.matrixWorld));
        if (distance >= caster.near && distance <= caster.far) return true;
      }
    }
    return false;
  }
}
