import * as T from 'three';
import { ease as e, clamp as cl } from './timeline';
const { sin, cos, PI: pi } = Math;
const lerp = T.MathUtils.lerp;
function add(parent: T.Group, mesh: T.Mesh, x: number, y: number, z: number) {
  mesh.position.set(x, y, z);
  parent.add(mesh);
  return mesh;
}
// Half-face shell with ear guards, liner, brow trim, chin strap and hinge buttons.
export function passengerHelmet(female: boolean) {
  const helmet = new T.Group();

  const dark = new T.MeshLambertMaterial({ color: 0x17222a, side: T.DoubleSide });
  const finish = (col: number) =>
    new T.MeshPhongMaterial({ color: col, specular: 0x858585, shininess: 24, side: T.DoubleSide });
  const green = finish(0x16905c),
    almond = finish(0xffeac1);
  function shell(a: number, v: number, r = 1) {
    let f = e((cos(a) - 0.27) / 0.45),
      side = e((cos(a) + 0.5) / 0.85);
    let b = (pi * 0.5 - 0.13 * f) * Math.min(1, v / 0.64);
    return new T.Vector3(
      0.18 * r * sin(a) * sin(b),
      0.193 + 0.209 * r * cos(b) - cl((v - 0.64) / 0.36) * (0.156 + 0.026 * side) * (1 - f),
      -0.015 + 0.206 * r * cos(a) * sin(b),
    );
  }
  function patch(h: (x: number) => number, m: T.Material, lo: number, hi: number, u: number, v: number, r = 1) {
    let g = new T.BufferGeometry(),
      p = [],
      idx = [];
    for (let i = 0; i <= u; i++)
      for (let j = 0; j <= v; j++) {
        p.push(...shell(lerp(lo, hi, i / u), h(j / v), r).toArray());
        if (i && j) {
          let k = i * (v + 1) + j;
          idx.push(k - v - 2, k - 1, k, k, k - v - 1, k - v - 2);
        }
      }
    g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    helmet.add(new T.Mesh(g, m));
  }
  function piping(points: T.Vector3[], r: number, m: T.Material) {
    helmet.add(new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(points), points.length, r, 5, false), m));
  }
  patch((x) => x, green, -pi, pi, 64, 16);
  patch((x) => x, dark, -pi, pi, 48, 12, 0.941);
  for (let a of [0, pi]) patch((x) => x, almond, a - 0.129, a + 0.129, 8, 24, 1.009);
  piping(
    Array.from({ length: 121 }, (_, i) => shell((i * pi) / 60, 1)),
    0.012,
    dark,
  );
  piping(
    Array.from({ length: 51 }, (_, i) => shell(-0.8 + (1.6 * i) / 50, 0.64, 1.02)),
    0.012,
    dark,
  );
  for (let s of [-1, 1]) {
    let o = add(helmet, new T.Mesh(new T.CylinderGeometry(0.031, 0.031, 0.014, 24), dark), s * 0.18, 0.175, 0.008);
    o.rotation.z = pi / 2;
    o = add(helmet, new T.Mesh(new T.CylinderGeometry(0.017, 0.017, 0.018, 20), almond), s * 0.18, 0.175, 0.008);
    o.rotation.z = pi / 2;
    piping(
      [
        new T.Vector3(s * 0.143, 0.043, 0.029),
        new T.Vector3(s * 0.104, 0.012, 0.057),
        new T.Vector3(s * 0.054, -0.012, 0.076),
        new T.Vector3(0, -0.011, 0.08),
      ],
      0.009,
      dark,
    );
  }
  helmet.position.y = 0.005;

  if (female) helmet.scale.set(1.12, 1, 1.09);
  return helmet;
}
