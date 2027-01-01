import {visibleMotion,retroFan} from './decorDetails';
import { glow } from '../game/core/ownerCollections.ts';
import { roomProductModel } from './ownerRoomProducts';
import { roomSku } from '../game/core/ownerRoomProducts.ts';
import { weeklyModel } from './ownerWeeklyModel';
import { roomModel } from './ownerRoomModel';
import { isRoomSku, isWeekly } from '../game/core/ownerFurniture.ts';
import { tintFurniture } from './ownerFinish';
import * as THREE from 'three';
import { OWNER_FURNITURE_CATALOG, type FurnitureSku } from '../game/core/ownerFurniture.ts';
import type { OwnerRoomAssets } from './ownerRoomAssets';

/** Normalize catalogue models to the authoritative collision footprint and attachment origin. */
export function createCatalogModel(sku: FurnitureSku, assets?: OwnerRoomAssets): THREE.Group {
  if (isRoomSku(sku)) return roomModel(sku);
  if(roomSku(sku)) return roomProductModel(sku);
  if(isWeekly(sku)) return weeklyModel(sku);
  const spec = OWNER_FURNITURE_CATALOG[sku];
  const wall = spec.mount === 'wall' || spec.mount === 'window';
  const root = new THREE.Group();
  root.userData.ownMaterials = true;
  const model = assets?.create(sku);
  if (!model) {
    // Distinct temporary volume when the asynchronous GLB catalogue is not yet loaded.
    const placeholder = new THREE.Mesh(new THREE.BoxGeometry(spec.width, spec.height, spec.depth),
      new THREE.MeshStandardMaterial({ color: 0xb19c78, roughness: .9 }));
    placeholder.position.set(0, spec.height/2, wall ? spec.depth/2 : 0);
    placeholder.castShadow = true;
    root.add(placeholder);
    if (assets) {
      // Keep the same pivot, collider and editor selection while the GLB arrives.
      let disposed = false;
      placeholder.geometry.addEventListener('dispose', () => { disposed = true; });
      void assets.ensure(sku).then(() => {
        if (disposed || !assets.has(sku)) return;
        const loaded = assets.create(sku);
        if (!loaded) return;
        root.remove(placeholder);
        placeholder.geometry.dispose();
        placeholder.material.dispose();
        attachModel(root, sku, loaded);
        if (root.userData.interactable) loaded.traverse(obj => {
          obj.userData.interactable = root.userData.interactable;
        });
        if(root.userData.homeTone || root.userData.parts) tintFurniture(root,root.userData.homeTone??0,root.userData.parts,root.userData.finish);
        if(root.userData.bulb){
          const [tone,strength]=root.userData.bulb;
          loaded.traverse(obj=>{
            if(!(obj instanceof THREE.Mesh))return;
            for(const mat of Array.isArray(obj.material)?obj.material:[obj.material]){
              if(!(mat instanceof THREE.MeshStandardMaterial))continue;
              mat.userData.originalGlow=mat.emissive.getHex();
              mat.emissive.setHex(tone?glow[tone]:mat.userData.originalGlow||glow[0]);
              mat.emissiveIntensity=.17*strength;
            }
          });
        }
        assets.onInstalled?.();
      });
    }
    return root;
  }
  attachModel(root, sku, model);
  return root;
}

function attachModel(root: THREE.Group, sku: FurnitureSku, model: THREE.Group) {
  const spec = OWNER_FURNITURE_CATALOG[sku];
  const wall = spec.mount === 'wall' || spec.mount === 'window';
  const oriented = new THREE.Group().add(model);
  if(sku==="fan")retroFan(model);
  // Legacy wardrobe footprint was narrow on X and long on Z.
  if (sku === 'wardrobe') model.rotation.y = -Math.PI/2;
  const bounds = new THREE.Box3().setFromObject(oriented);
  const size = bounds.getSize(new THREE.Vector3());
  oriented.scale.set(spec.width/size.x, spec.height/size.y, spec.depth/size.z);
  const scaled = new THREE.Box3().setFromObject(oriented);
  oriented.position.set(-(scaled.min.x+scaled.max.x)/2,-scaled.min.y,
    wall ? -scaled.min.z : -(scaled.min.z+scaled.max.z)/2);
  if (sku === 'curtains') model.traverse(o=>{
    if (!(o instanceof THREE.Mesh)) return;
    const scale=o.scale.x;
    if(!Array.isArray(o.material)&&o.material.name!=='curtains_metal')
      visibleMotion(o,t=>{o.scale.x=scale*(.993+.007*Math.sin(t*1.65))},24);
    for (const m of Array.isArray(o.material)?o.material:[o.material])
      if (m instanceof THREE.MeshStandardMaterial && /Ivory cotton/.test(m.name)) m.color.setHex(0x9aaf79);
  });
  if (sku==='wall_shelf') {
    const cap=new THREE.Mesh(new THREE.BoxGeometry(spec.width,.026,spec.depth),
      new THREE.MeshStandardMaterial({color:0xb97844,roughness:.82}));
    cap.position.set(0,spec.height-.013,spec.depth/2);
    root.add(cap);
  }
  root.add(oriented);
}
