import * as THREE from 'three';
import { Kit } from './gardenKit.ts';
import { makeGateSignTexture } from './gateSignBoard.ts';
import { tagInteractable } from '../kosUtils.ts';
import type { AABB } from '../KosWorld.ts';
import { LAKE_GATE_X, LAKE_ROAD_NORTH_Z, LAKE_ROAD_SOUTH_Z, LAKE_ROAD_WIDTH } from '../../game/sideZone/lakeMapLayout.ts';

/** Both western street ends are scenery-only, with a full-width solid barrier. */
export function buildLakeLockedEnds(scene: THREE.Scene, colliders: AABB[], interactables: THREE.Object3D[]): void {
  const group = new THREE.Group();
  group.name = 'lake_locked_road_ends';
  const timber = new THREE.MeshStandardMaterial({vertexColors:true,roughness:.91});
  const kit = new Kit(group,timber);
  const sign = new THREE.MeshStandardMaterial({
    map: makeGateSignTexture(2.4,.8,{title:'MAP BELUM DIBUKA',subtitle:'Segera Hadir'}),
    roughness:.92, side:THREE.DoubleSide,
  });
  const hitMaterial = new THREE.MeshBasicMaterial({visible:false});
  const hitGeometry = new THREE.BoxGeometry(.85,2.3,LAKE_ROAD_WIDTH);
  for (const z of [LAKE_ROAD_NORTH_Z, LAKE_ROAD_SOUTH_Z]) {
    const x = -LAKE_GATE_X;
    const half = LAKE_ROAD_WIDTH / 2;
    for (let i=0;i<=4;i++) {
      const pz=z-half+LAKE_ROAD_WIDTH*i/4;
      kit.box(0x95613b,x,.68,pz,.20,1.36,.20);
      kit.box(0xc79456,x,1.39,pz,.25,.10,.25);
    }
    for (const y of [.43,.92]) kit.box(0xbc8852,x,y,z,.14,.15,LAKE_ROAD_WIDTH);
    const board = new THREE.Mesh(new THREE.PlaneGeometry(2.4,.8),sign);
    board.position.set(x+.12,1.48,z);
    board.rotation.y=Math.PI/2;
    group.add(board);
    colliders.push({minX:x-.13,maxX:x+.13,minZ:z-half-.1,maxZ:z+half+.1,floor:1});
    const trigger=new THREE.Mesh(hitGeometry,hitMaterial);
    trigger.position.set(x+1.05,1.15,z);
    tagInteractable(trigger,{id:z===LAKE_ROAD_NORTH_Z?'lake_north_locked':'lake_south_locked',
      kind:'street_end_locked',label:'🔒 Map belum dibuka'});
    group.add(trigger);interactables.push(trigger);
  }
  kit.finish();
  scene.add(group);
}
