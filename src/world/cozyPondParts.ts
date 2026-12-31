import * as T from 'three';

// Bake only opaque parts that move together. Coordinates stay local to the
// parent (bench, fish, swaying foliage or pond), including for raycasting.
export class PondParts {
  private positions: number[] = [];
  private colors: number[] = [];

  add(shape: T.BufferGeometry, tint: number, x: number, y: number, z: number) {
    const color = new T.Color(tint);
    const p = shape.getAttribute('position');
    const count = shape.index?.count ?? p.count;
    for (let i = 0; i < count; i++) {
      const j = shape.index ? shape.index.getX(i) : i;
      this.positions.push(p.getX(j) + x, p.getY(j) + y, p.getZ(j) + z);
      this.colors.push(color.r, color.g, color.b);
    }
    shape.dispose();
  }

  box(tint: number, x: number, y: number, z: number, w: number, h: number, d: number) {
    this.add(new T.BoxGeometry(w, h, d), tint, x, y, z);
  }

  oval(tint: number, x: number, y: number, z: number, w: number, h: number, d: number, angle = 0, tilt = 0) {
    this.add(new T.IcosahedronGeometry(1).scale(w, h, d).rotateZ(tilt).rotateY(angle), tint, x, y, z);
  }

  finish(parent: T.Object3D, material: T.Material) {
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(this.positions, 3));
    geo.setAttribute('color', new T.Float32BufferAttribute(this.colors, 3));
    geo.computeVertexNormals();
    const mesh = new T.Mesh(geo, material);
    parent.add(mesh);
    return mesh;
  }
}

export function cozyKoi(index: number, material: T.Material) {
  const group = new T.Group();
  const tailPivot = new T.Group();
  const body = new PondParts();
  const cream = index === 1 ? 0xffbc42 : 0xfff5dd;
  const red = index === 4 ? 0x263347 : 0xff572a;
  // Local +Z follows the tangent used by stepKoiPondAnimation.
  body.add(new T.SphereGeometry(1, 8, 5).scale(.085, .063, .21), cream, 0, 0, 0);
  body.oval(red, 0, .043, .095, .062, .025, .067);
  if (index !== 3) body.oval(index === 2 ? 0x293041 : red, -.012, .044, -.065, .073, .027, .06);
  for (const side of [-1, 1]) {
    body.oval(cream, side * .085, 0, .01, .063, .012, .034, side * .6);
    body.oval(0x25222c, side * .046, .025, .143, .013, .013, .013);
  }
  body.finish(group, material).geometry.userData.koiBody = true;
  tailPivot.position.z = -.15;
  const tail = new PondParts();
  for (const side of [-1, 1]) tail.oval(cream, side * .035, 0, -.064, .034, .02, .093, -side * .54);
  tail.finish(tailPivot, material).geometry.userData.koiTail = true;
  group.add(tailPivot);
  return { group, tailPivot };
}

export function addLanterns(parent: T.Group, positions: number[][], material: T.Material, light: T.Material) {
  const wood = new PondParts();
  const bulbs = new T.InstancedMesh(new T.BoxGeometry(.18, .23, .18), light, positions.length);
  const matrix = new T.Matrix4();
  positions.forEach(([x, z], i) => {
    wood.box(0x795039, x, .24, z, .123, .48, .123);
    wood.box(0xb47a42, x, .46, z, .26, .05, .26);
    wood.box(0x725043, x, .045, z, .235, .09, .235);
    for (const dx of [-.096, .096]) for (const dz of [-.096, .096]) {
      wood.box(0x864227, x + dx, .59, z + dz, .024, .235, .024);
    }
    wood.add(new T.CylinderGeometry(.069, .225, .108, 4).rotateY(Math.PI / 4), 0xa75a2e, x, .756, z);
    bulbs.setMatrixAt(i, matrix.makeTranslation(x, .59, z));
  });
  wood.finish(parent, material);
  bulbs.geometry.addEventListener('dispose', () => bulbs.dispose());
  parent.add(bulbs);
}
