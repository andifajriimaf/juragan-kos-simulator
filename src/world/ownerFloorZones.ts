import * as THREE from 'three';
import { floorPlan, type FloorSeed } from '../game/core/ownerFloorPlan.ts';
import type { OwnerLayout } from './ownerLayout';

export class FloorZones {
  private signature = '';
  private surfaces: THREE.Mesh<THREE.BufferGeometry,THREE.MeshStandardMaterial>[] = [];
  constructor(private group:THREE.Group, private layout:OwnerLayout,
    private texture:(floor:boolean,id:number,w:number,h:number)=>THREE.Texture|null) {}

  apply(seeds?: FloorSeed[]) {
    const panels=this.layout.partitions;
    const key=seeds?.length ? JSON.stringify([seeds,panels.map(p=>[p.x,p.z,p.width,p.turn])]) : '';
    if (key===this.signature) return;
    this.signature=key;
    for(const mesh of this.surfaces) {
      mesh.removeFromParent();
      mesh.material.map?.dispose();
      mesh.material.dispose();
      mesh.geometry.dispose();
    }
    this.surfaces.length=0;
    if(!seeds?.length) return;
    const plan=floorPlan(this.layout.house,panels);
    const finishes=new Map<number,number>();
    for(const s of seeds) finishes.set(plan.at(s.x,s.z),s.finish);
    // One indexed mesh per material, continuous UVs across adjacent rectangles.
    for(const id of new Set(finishes.values())) {
      const vertices:number[]=[], uv:number[]=[], indices:number[]=[];
      for(const r of plan.rects) {
        if(finishes.get(r.room)!==id) continue;
        const i=vertices.length/3;
        for (const x of [r.left,r.right]) for (const z of [r.back,r.front]) {
          vertices.push(x,.005,z);
          uv.push(x/1.6,-z/1.6);
        }
        indices.push(i,i+1,i+2,i+2,i+1,i+3);
      }
      if (!indices.length) continue;
      const geo=new THREE.BufferGeometry();
      geo.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
      geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
      geo.setIndex(indices);
      geo.computeVertexNormals();
      const mat=new THREE.MeshStandardMaterial({map:this.texture(true,id,1.6,1.6),roughness:.86});
      const mesh=new THREE.Mesh(geo,mat);
      mesh.name='owner-floor-zone';
      mesh.receiveShadow=true;
      this.surfaces.push(mesh);
      this.group.add(mesh);
    }
  }
}
