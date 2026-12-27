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
  for (const [x, w, rise] of [[-1,.065,.09],[-.92,.16,.06],[-.80,.25,.034],[-.55,.32,.016],[-.25,.35,.004],[0,.36,0],[.25,.35,.006],[.5,.32,.018],[.75,.25,.04],[.93,.14,.075],[1.05,.025,.12]]) {
    const y = .17 + rise;
    sections.push([
      [x,-.13+rise,-w*.67], [x,.09+rise,-w], [x,y,-w], [x,y,-w*.86],
      [x,.005+rise,-w*.65], [x,.005+rise,w*.65], [x,y,w*.86], [x,y,w],
      [x,.09+rise,w], [x,-.13+rise,w*.67],
    ]);
  }
  const paint = [0xa26a43,0x467b6e,0xf4ca91,0xbd8858,0x925f3b,0xbd8858,0xf4ca91,0x467b6e,0xa26a43,0x794e34];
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
  function plank(x: number, y: number, z: number, length: number, width: number, angle: number, color: number, taper = 1) {
    const point = (u: number, v: number, h: number): Point =>
      [x + u*Math.cos(angle) - v*Math.sin(angle), y+h, z + u*Math.sin(angle) + v*Math.cos(angle)];
    const l = length/2, w = width/2;
    const ring = (h: number) => [point(-l,-w*taper,h), point(l,-w,h), point(l,w,h), point(-l,w*taper,h)];
    const a = ring(0), b = ring(.03);
    face(b[0],b[1],b[2],b[3],color);
    face(a[0],a[1],a[2],a[3],0x804126);
    for (let i=0;i<4;i++) {
      const j=(i+1)%4;
      face(a[i],a[j],b[j],b[i],0x99562d);
    }
  }
  // Three interior floorboards and two warm timber thwarts.
  for (const z of [-.125,0,.125]) plank(0,.014,z,1.15,.115,0,0xb77b4b);
  for (const x of [-.4,.4]) {
    plank(x,.12,0,.18,.58,0,0xe9b77f);
    plank(x,.085,0,.07,.52,0,0x8c5a36);
  }
  // Distinct slender shaft and flared paddle blade, nested safely inside the hull.
  plank(-.14,.16,.045,1.04,.035,-.24,0xf5ce9b);
  plank(.52,.16,-.115,.34,.135,-.24,0xc28650,.28);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(vertices,3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors,3));
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({
    vertexColors:true, side:THREE.DoubleSide, roughness:.84,
  }));
  mesh.name = "lake_rowboat";
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}
