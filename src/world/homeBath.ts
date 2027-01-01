import * as THREE from 'three';
import {visibleMotion} from './decorDetails';
import type { Furniture } from './ownerLayout';

// A single temporary draw for foam or jasmine petals. Never changes the tub collider.
export function runBath(piece:Furniture,jasmine:boolean){
  const geometry=new THREE.SphereGeometry(1,10,6);
  const material=new THREE.MeshStandardMaterial({color:jasmine?0xffedbb:0xf4ffff,roughness:.36});
  const petals=new THREE.InstancedMesh(geometry,material,16);
  const pose=new THREE.Object3D();
  for(let i=0;i<petals.count;i++){
    const a=i*2.4;
    pose.position.set(.49*Math.cos(a),0,.22*Math.sin(a));
    const radius=.023+.009*(i%3);
    pose.scale.set(radius,jasmine?.005:.019,jasmine?radius*.5:radius);
    pose.rotation.y=a;
    pose.updateMatrix();
    petals.setMatrixAt(i,pose.matrix);
  }
  petals.position.y=.592;
  visibleMotion(petals,t=>{
    petals.position.y=.592+.003*Math.sin(t*2);
    petals.position.x=.018*Math.sin(t);
  },20);
  piece.root.add(petals);
  return ()=>{
    petals.removeFromParent();
    petals.dispose();
    geometry.dispose();
    material.dispose();
  };
}
