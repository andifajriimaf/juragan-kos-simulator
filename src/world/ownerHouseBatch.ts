import { OCCLUDER_MIN_DIM } from './occlusion.ts';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Gabung bagian statis di dalam satu grup sebelum tag interaksi. Material, UV dan flag
// shadow dipertahankan; panggil sekali saat renovasi, bukan di render loop.
export function batchOwnerHouseParts(root: THREE.Group): void {
  batchStaticParts(root, 'annex');
}

// Template kamar masih dimiliki loader dan belum diklon. Hanya gabungkan
// bagian datar tanpa transform agar atribut vertex tetap persis seperti GLB.
export function batchRoomFurniture(root: THREE.Group): void {
  batchStaticParts(root, 'room');
}

const identity = new THREE.Matrix4();

function isStaticRoomPart(mesh: THREE.Mesh, root: THREE.Group): boolean {
  return (
    mesh.parent === root && mesh.children.length === 0 && mesh.visible &&
    mesh.name !== 'Plane001' && mesh.matrix.equals(identity) &&
    !(mesh instanceof THREE.SkinnedMesh) && !(mesh instanceof THREE.InstancedMesh) &&
    !mesh.morphTargetInfluences && mesh.renderOrder === 0
  );
}

// Only pass dedicated static groups. Keep shared box buffers and the original
// cast/receive flags, including those on theme-controlled exterior materials.
export function batchBuildingParts(root: THREE.Group): void {
  batchStaticParts(root, 'building', false);
}

// Static, non-interactive children only. Source boxes may be shared with other rooms.
export function batchStaticFurniture(root: THREE.Group): void {
  root.traverse(obj => { if (obj instanceof THREE.Mesh) obj.castShadow = false; });
  batchStaticParts(root, 'annex', false);
}

// Simpan geometri lokal untuk penyuntingan. Saat bermain hanya batch yang terlihat.
export function batchDecor(root: THREE.Group): () => void {
  const sources: THREE.Mesh[] = [];
  const merged: THREE.Mesh[] = [];
  batchStaticParts(root, 'annex', true, { sources, merged });
  return () => {
    for (const mesh of sources) mesh.visible = true;
    for (const mesh of merged) {
      mesh.removeFromParent();
      mesh.geometry.dispose();
    }
  };
}

function batchStaticParts(root: THREE.Group, mode: 'room' | 'annex' | 'building', disposeSources = true,
  editable?: { sources: THREE.Mesh[]; merged: THREE.Mesh[] }): void {
  root.updateMatrixWorld(true);
  const inverse = root.matrixWorld.clone().invert();
  const transform = new THREE.Matrix4();
  const batches = new Map<string, THREE.Mesh[]>();
  const palette=new Set<THREE.Mesh>();
  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh) || Array.isArray(obj.material) || obj.material.transparent) return;
    if (obj instanceof THREE.InstancedMesh || obj instanceof THREE.SkinnedMesh) return;
    if (mode === 'building' && obj.geometry instanceof THREE.BoxGeometry) {
      const { width, height, depth } = obj.geometry.parameters;
      if (Math.max(width, height, depth) >= OCCLUDER_MIN_DIM) return;
    }
    if (mode === 'room' && !isStaticRoomPart(obj, root)) return;
    if (obj.geometry.morphAttributes.position?.length || obj.geometry.morphAttributes.normal?.length) return;
    const mat=obj.material;
    if(obj.name==='studio-extra'||Object.hasOwn(obj,'onBeforeRender'))return;
    const bake=editable && !mat.userData.decorFinish && mat instanceof THREE.MeshStandardMaterial && !mat.vertexColors &&
      !mat.emissive.getHex() && !mat.normalMap && !mat.alphaMap && !mat.metalness;
    if(bake)palette.add(obj);
    const key = [
      bake ? [mat.map?.uuid,mat.roughness>=.7?"matte":mat.roughness,mat.side].join(':') : mat.uuid, obj.castShadow, obj.receiveShadow, bake || Boolean(obj.geometry.index),
      Object.keys(obj.geometry.attributes).sort().join('/'),
    ].join('|');
    const list = batches.get(key);
    if (list) list.push(obj);
    else batches.set(key, [obj]);
  });
  for (const meshes of batches.values()) {
    if (meshes.length < 2) continue;
    const first = meshes[0];
    const pieces = mode === 'room' ? meshes.map(mesh => mesh.geometry) : meshes.map((mesh) => {
      transform.multiplyMatrices(inverse, mesh.matrixWorld);
      const g=(palette.has(mesh) && mesh.geometry.index?mesh.geometry.toNonIndexed():mesh.geometry.clone()).applyMatrix4(transform);
      if(palette.has(mesh)){
        const attr=new THREE.BufferAttribute(new Float32Array(g.attributes.position.count*3),3);
        const rgb=(mesh.material as THREE.MeshStandardMaterial).color;
        for(let i=0;i<attr.count;i++)attr.setXYZ(i,rgb.r,rgb.g,rgb.b);
        g.setAttribute('color',attr);
      }
      return g;
    });
    const merged = mergeGeometries(pieces);
    if (mode !== 'room') {
      for (const piece of pieces) piece.dispose();
    }
    if (!merged) continue;
    let material=first.material;
    if(palette.has(first)){
      const copy=(first.material as THREE.MeshStandardMaterial).clone();
      copy.color.setHex(0xffffff);copy.vertexColors=true;
      material=copy;
      merged.addEventListener('dispose',()=>copy.dispose());
    }
    const batch = new THREE.Mesh(merged, material);
    batch.castShadow = first.castShadow;
    batch.receiveShadow = first.receiveShadow;
    for (const mesh of meshes) {
      if (editable) {
        mesh.visible = false;
        editable.sources.push(mesh);
      } else mesh.removeFromParent();
      if (disposeSources) mesh.geometry.dispose();
    }
    editable?.merged.push(batch);
    root.add(batch);
  }
}

// Bake diffuse colour only for compatible opaque parts of one furniture item.
// Objects remain individually pickable, including after toggling editor mode.
export function batchFurniturePalette(root:THREE.Group) {
  const groups=new Map<string,THREE.Mesh<THREE.BufferGeometry,THREE.MeshStandardMaterial>[]>();
  for(const m of root.children){
    if(!(m instanceof THREE.Mesh) || Object.hasOwn(m,'onBeforeRender') || m.children.length || m instanceof THREE.InstancedMesh ||
      !(m.material instanceof THREE.MeshStandardMaterial)) continue;
    const a=m.material;
    if(a.transparent||a.vertexColors||a.emissive.getHex()||a.normalMap||a.alphaMap||a.metalness>.1)continue;
    const key=[a.map?.uuid??'',a.side,a.metalness,a.roughness>=.7?"matte":a.roughness,m.castShadow,m.receiveShadow].join('/');
    const list=groups.get(key)??[];
    list.push(m);groups.set(key,list);
  }
  for(const list of groups.values()){
    if(list.length<2)continue;
    const parts=list.map(m=>{
      m.updateMatrix();
      const g=(m.geometry.index?m.geometry.toNonIndexed():m.geometry.clone()).applyMatrix4(m.matrix);
      const rgb=m.material.color,attr=new THREE.BufferAttribute(new Float32Array(g.attributes.position.count*3),3);
      for(let i=0;i<attr.count;i++)attr.setXYZ(i,rgb.r,rgb.g,rgb.b);
      g.setAttribute('color',attr);
      return g;
    });
    const geometry=mergeGeometries(parts);
    parts.forEach(g=>g.dispose());
    if(!geometry)continue;
    const first=list[0], mat=first.material.clone();
    mat.vertexColors=true;mat.color.setHex(0xffffff);
    const merged=new THREE.Mesh(geometry,mat);
    merged.castShadow=first.castShadow;merged.receiveShadow=first.receiveShadow;
    for(const m of list){m.removeFromParent();m.geometry.dispose()}
    root.add(merged);
  }
}
