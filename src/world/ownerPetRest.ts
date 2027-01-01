import type { Group } from 'three';
import { buildPetCatMesh,buildPetDogMesh,type PetParts } from './petMeshes';
import { removeAndDispose } from './disposeObject';
import type { OwnerLayout } from './ownerLayout';
import {halfWidth,halfDepth,atOffset} from '../game/core/ownerDecor.ts';

export class PetRest {
  private signature=-1;
  private pets:Group[]=[];
  private editing=false;
  invalidate(editing=this.editing) {
    this.editing=editing;
    this.signature=-1;
    for(const pet of this.pets)if(pet)pet.visible=false;
  }
  step(group:Group,layout:OwnerLayout,cat:boolean,dog:boolean,dt:number) {
    if(this.editing)return;
    const key=Number(cat)+2*Number(dog);
    if(key!==this.signature){
      this.signature=key;
      const spots:{x:number,z:number}[]=[];
      if(key) for(const rug of layout.items){
        if(rug.id!=='rug' && rug.id!=='mat' && rug.sku!=='rug') continue;
        for(const dx of rug.width>=1.4?[-.34,.34]:[0]){
          const spot=atOffset(rug,dx,0);
          if(layout.items.some(q=>q.solid && Math.abs(q.x-spot.x)<halfWidth(q)+.31 &&
            Math.abs(q.z-spot.z)<halfDepth(q)+.36))continue;
          if(spots.some(q=>Math.hypot(q.x-spot.x,q.z-spot.z)<.65))continue;
          spots.push(spot);
        }
      }
      for(const [index,owned] of [cat,dog].entries()){
        let pet=this.pets[index];
        if(!owned) {
          if(pet){removeAndDispose(group,pet);delete this.pets[index]}
          continue;
        }
        const spot=spots.shift();
        if(!spot){if(pet)pet.visible=false;continue}
        if(!pet){
          pet=this.pets[index]=index===0?buildPetCatMesh().group:buildPetDogMesh();
          pet.traverse(o=>{if(o.type==='Sprite')o.visible=false});
          group.add(pet);
        }
        pet.visible=true;pet.position.set(spot.x,.055,spot.z);pet.rotation.y=index?-.35:.35;
      }
    }
    for(const pet of this.pets) if(pet?.visible){
      const parts=pet.userData.petParts as PetParts|undefined;
      if(parts?.animation){pet.scale.setScalar(.8);parts.animation.step('Sleep',dt)}
      else pet.scale.set(.78,.5,.78);
    }
  }
}
