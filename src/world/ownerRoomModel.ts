import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { OWNER_FURNITURE_CATALOG, type RoomSku } from '../game/core/ownerFurniture.ts';

// Build once per placement. Vertex colours keep all parts in one draw call.
export function roomModel(sku: RoomSku) {
  const { width: w, height: h, depth: d } = OWNER_FURNITURE_CATALOG[sku];
  const wood = 0xb57849, honey = 0xe3af75, dark = 0x624134, cream = 0xffedcd;
  const sage = 0x83ab91, brass = 0xeaa849, iron = 0x343b41, enamel = 0xeee7d7;
  const parts: THREE.BufferGeometry[] = [];
  function add(shape: THREE.BufferGeometry, color: number, x: number, y: number, z: number) {
    const g = shape.index ? shape.toNonIndexed() : shape;
    if (g !== shape) shape.dispose();
    g.translate(x,y,z);
    g.deleteAttribute('uv');
    const count = g.getAttribute('position').count;
    const rgb = new THREE.Color(color);
    const colors = new THREE.BufferAttribute(new Float32Array(3 * count), 3);
    for (let i=0; i<count; i++) colors.setXYZ(i, rgb.r, rgb.g, rgb.b);
    g.setAttribute('color', colors);
    parts.push(g);
  }
  function box(a:number,b:number,c:number,x:number,y:number,z:number,color:number,r=0) {
    add(r ? new RoundedBoxGeometry(a,b,c,1,r) : new THREE.BoxGeometry(a,b,c),color,x,y,z);
  }
  function disc(radius:number, height:number, x:number,y:number,z:number,color:number) {
    add(new THREE.CylinderGeometry(radius,radius,height,16),color,x,y,z);
  }
  function legs(height:number) {
    for (const i of [-1,1]) for (const j of [-1,1])
      box(.065,height,.065,i*(w/2-.09),height/2,j*(d/2-.085),dark);
  }
  function drawers(height:number, count:number, color:number) {
    legs(.12);
    box(w-.06,height-.18,d-.09,0,height/2+.03,-.025,wood);
    const step=(height-.2)/count;
    for (let i=0;i<count;i++) {
      const y=.13+step*(i+.5);
      box(w-.085,step-.014,.04,0,y,d/2-.055,i%2 ? honey : color,.012);
      box(.13,.022,.035,0,y,d/2-.0175,brass);
    }
    box(w,.06,d,0,height-.03,0,honey,.022);
  }
  switch (sku) {
    case 'sofa':
    case 'armchair': {
      const cloth = sku==='sofa' ? sage : 0xcd795c;
      legs(.14);
      box(w-.06,.23,d-.04,0,.235,0,cloth,.06);
      box(w-.1,h-.32,.19,0,(h+.32)/2,-d/2+.095,cloth,.08);
      for (const sign of [-1,1]) {
        box(.15,.37,d-.06,sign*(w/2-.075),.425,.01,cloth,.07);
        if (sku==='sofa')
          box(.26,.28,.13,sign*.5,.58,-.08,sign===1 ? cream : brass,.055);
      }
      box(w-.3,.14,d-.2,0,.39,.1,sku==='sofa' ? 0xaac7a3 : 0xe89c78,.06);
      break;
    }
    case 'sink':
    case 'stove':
      drawers(.84,2,sage);
      if (sku==='sink') {
        box(.63,.015,.35,0,.8475,.045,iron,.007);
        box(.56,.012,.29,0,.86,.045,0x91abad,.006);
        disc(.023,.35,0,1.015,-.2,brass);
        box(.046,.046,.24,0,1.167,-.1,brass,.02);
        disc(.023,.085,0,1.14,0,brass);
      } else {
        box(w-.06,.04,d-.05,0,.86,0,iron,.018);
        for (const sign of [-1,1]) {
          disc(.135,.02,sign*.21,.89,-.04,0x7c8488);
          disc(.1,.01,sign*.21,.905,-.04,iron);
          disc(.026,.03,sign*.075,.895,.19,brass);
        }
      }
      break;
    case 'pantry':
      drawers(.69,2,cream);
      box(w,.83,.035,0,1.105,-d/2+.018,wood);
      for (const sign of [-1,1]) box(.04,.83,d,sign*(w/2-.02),1.105,0,honey);
      for (let i=0;i<2;i++) {
        const y=.69+i*.4;
        box(w,.045,d,0,y+.3775,0,honey);
        for (let j=-1;j<=1;j++) {
          const size=.16+.045*(j+1);
          disc(.082,size,j*.215,y+size/2,0,[sage,enamel,0xb95e45][j+1]);
          disc(.086,.028,j*.215,y+size+.014,0,dark);
        }
      }
      break;
    case 'vanity':
      legs(.59);
      box(w,.17,d,0,.675,0,honey,.025);
      box(w-.1,.11,.025,0,.675,d/2,cream);
      for (const [r,z,color] of [[.38,-.18,wood],[.343,-.15,0xbcd9d8]]) {
        add(new THREE.CylinderGeometry(r,r,.04,32).rotateX(Math.PI/2).scale(.78,1,1),color,0,1.14,z);
      }
      break;
    case 'files':
    case 'drawers':
      drawers(h,3,sku==='files' ? sage : cream);
      break;
    case 'bench':
    case 'coffeeTable':
    case 'writingDesk':
    case 'diningTable':
      legs(h-.07);
      box(w,.07,d,0,h-.035,0,sku==='bench' ? sage : honey,.03);
      if (sku==='coffeeTable') box(w-.1,.04,d-.1,0,.14,0,wood,.015);
      else if (sku==='writingDesk') {
        box(.42,.13,d-.12,.39,h-.135,0,sage,.016);
        box(.14,.02,.03,.39,h-.135,d/2-.045,brass);
      } else box(w-.17,.085,d-.16,0,h-.1125,0,wood);
  }
  const geometry = mergeGeometries(parts)!;
  parts.forEach(p => p.dispose());
  geometry.computeBoundingBox();
  const bounds = geometry.boundingBox!;
  const size = bounds.getSize(new THREE.Vector3());
  const center = bounds.getCenter(new THREE.Vector3());
  geometry.translate(-center.x,-bounds.min.y,-center.z).scale(w/size.x,h/size.y,d/size.z);
  const mesh = new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({vertexColors:true,roughness:.84}));
  mesh.receiveShadow = true;
  const root = new THREE.Group();
  root.userData.ownMaterials = true;
  return root.add(mesh);
}
