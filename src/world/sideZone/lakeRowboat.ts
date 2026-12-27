import * as THREE from 'three';

// Cross sections run along local X. Both ends lift above the waterline.
export function buildRowboat(): THREE.Mesh {
  const vertices: number[] = [];
  const colors: number[] = [];
  const tint = new THREE.Color();
  type Point = [number, number, number];
  function face(a: Point, b: Point, c: Point, d: Point, color: number) {
    vertices.push(...a, ...b, ...c, ...a, ...c, ...d);
    tint.setHex(color);
    for (let i = 0; i < 6; i++) colors.push(tint.r, tint.g, tint.b);
  }
  const sections: Point[][] = [];
  for (const [x, w, rise] of [[-1,.08,.08],[-.84,.245,.035],[-.5,.33,.01],[0,.36,0],[.5,.33,.01],[.84,.22,.045],[1.05,.025,.12]]) {
    const y = .17 + rise;
    sections.push([
      [x,-.13+rise,-w*.67], [x,.09+rise,-w], [x,y,-w], [x,y,-w*.86],
      [x,.005+rise,-w*.65], [x,.005+rise,w*.65], [x,y,w*.86], [x,y,w],
      [x,.09+rise,w], [x,-.13+rise,w*.67],
    ]);
  }
  const paint = [0xa75c34,0x398b84,0xffca80,0xb57343,0x824327,0xb57343,0xffca80,0x398b84,0xa75c34,0x733922];
  for (let i = 1; i < sections.length; i++) {
    const a = sections[i-1], b = sections[i];
    paint.forEach((color, j) => {
      const k = (j+1) % paint.length;
      face(a[j], b[j], b[k], a[k], color);
    });
  }
  for (const s of [sections[0], sections[sections.length-1]]) {
    face(s[0],s[2],s[7],s[9],0xb67140);
  }
  function plank(x: number, y: number, z: number, length: number, width: number, angle: number, color: number) {
    const point = (u: number, v: number, h: number): Point =>
      [x + u*Math.cos(angle) - v*Math.sin(angle), y+h, z + u*Math.sin(angle) + v*Math.cos(angle)];
    const l = length/2, w = width/2;
    const ring = (h: number) => [point(-l,-w,h), point(l,-w,h), point(l,w,h), point(-l,w,h)];
    const a = ring(0), b = ring(.03);
    face(b[0],b[1],b[2],b[3],color);
    face(a[0],a[1],a[2],a[3],0x804126);
    for (let i=0;i<4;i++) {
      const j=(i+1)%4;
      face(a[i],a[j],b[j],b[i],0x99562d);
    }
  }
  for (const x of [-.4,.4]) plank(x,.12,0,.18,.58,0,0xedaa64);
  plank(-.13,.155,.03,1.12,.035,-.27,0xffce82);
  plank(.55,.155,-.158,.3,.117,-.27,0xd38a48);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(vertices,3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors,3));
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({
    vertexColors:true, side:THREE.DoubleSide, roughness:.84,
  }));
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}
