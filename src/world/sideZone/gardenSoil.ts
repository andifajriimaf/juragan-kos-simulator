import * as THREE from 'three';

// Neutral vertex tints preserve the grass, wet and dry colors of each instance.
export function gardenSoil(): THREE.BufferGeometry {
  const points: number[] = [], tones: number[] = [];
  const border = [
    [-.65,-.58],[-.51,-.73],[.45,-.75],[.64,-.62],
    [.67,.5],[.48,.73],[-.46,.74],[-.67,.55],
  ];
  const indices: number[] = [];
  function vertex(x: number, y: number, z: number, light: number) {
    points.push(x,y,z);
    tones.push(light,light,light);
  }
  for (const [scale, height, shade] of [[1,-.066,.48],[.92,-.012,.84],[.79,.004,1.12]]) {
    for (const [x,z] of border) vertex(x*scale,height,z*scale,shade);
  }
  vertex(0,.009,0,1);
  for (let i=0;i<8;i++) {
    const j=(i+1)%8;
    for (const offset of [0,8]) {
      const a=i+offset,b=j+offset;
      indices.push(a,a+8,b,b,a+8,b+8);
    }
    indices.push(24,16+j,16+i);
  }
  // Small uneven clods baked into the same geometry, never added as scene nodes.
  for (let i=0;i<23;i++) {
    const x=.49*Math.sin(i*4.27), z=.55*Math.cos(i*2.38);
    const r=.018+.009*(i%5), n=points.length/3;
    const shade=i%3===0 ? 1.48 : .73;
    vertex(x-r,0,z,shade);
    vertex(x,.002,z-r*.76,shade);
    vertex(x+r,0,z,shade);
    vertex(x,0,z+r*.76,shade);
    vertex(x+.005,.016+r*.3,z,shade);
    for (let j=0;j<4;j++) indices.push(n+j,n+4,n+(j+1)%4);
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(points,3));
  geo.setAttribute('color',new THREE.Float32BufferAttribute(tones,3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}
