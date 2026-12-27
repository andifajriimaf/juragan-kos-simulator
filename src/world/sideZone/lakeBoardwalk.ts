import * as THREE from 'three';
import type { AABB } from '../KosWorld';
import { PIER_WEST, PIER_EAST, PIER_NORTH, PIER_SOUTH } from '../../game/sideZone/pierLayout.ts';
import { LAKE_MAX_X, LAKE_MAX_Z, LAKE_MIN_Z } from './lakeShoreLayout.ts';
import { Kit } from './gardenKit.ts';
import { buildLakeLantern } from './lakeCozyDock.ts';

// One shared plank batch, plus one merged trim mesh for the entire deck.
export class LakeBoardwalk {
  readonly group = new THREE.Group();
  readonly north: AABB = {minX: PIER_WEST, maxX: PIER_EAST, minZ: LAKE_MIN_Z, maxZ: PIER_NORTH, floor: 1};
  readonly south: AABB = {minX: PIER_WEST, maxX: PIER_EAST, minZ: PIER_SOUTH, maxZ: LAKE_MAX_Z + .15, floor: 1};
  readonly furniture: AABB[] = [];
  private readonly deck: THREE.InstancedMesh;

  constructor(wood: THREE.Material, bulb: THREE.MeshStandardMaterial) {
    this.group.name = 'lake_boardwalk';
    const trim = new THREE.MeshStandardMaterial({vertexColors:true, roughness:.9});
    const lamp = buildLakeLantern(bulb);
    const boards: THREE.Matrix4[] = [];
    const width = PIER_EAST - PIER_WEST;
    const center = (PIER_WEST + PIER_EAST) / 2;
    const kit = new Kit(this.group, trim);
    const span = (from: number, to: number, entrance = false) => {
      const length = to - from, mid = (to+from)/2;
      const count = Math.ceil(length/.33), step = length/count;
      for (let i=0;i<count;i++) {
        boards.push(new THREE.Matrix4().makeScale(1,1,step-.014)
          .setPosition(center,.28,from+(i+.5)*step));
      }
      for (const x of [PIER_WEST+.1, PIER_EAST-.1]) {
        kit.box(0x784329,x,.19,mid,.13,.10,length);
        const n = Math.ceil(length/1.85);
        for (let i=0;i<n;i++) {
          const z=from+(i+.5)*length/n;
          if (entrance && x<center) continue;
          kit.cyl(0x855238,x,.19,z,.083,.10,.54);
          kit.cyl(0xe6bf80,x,.415,z,.09,.09,.042);
        }
      }
      if (entrance) return;
      // Shore side only. Keep the entire lake-facing edge open for casting.
      const x=PIER_WEST+.12;
      for (const z of [from+.09,to-.09]) kit.box(0x845033,x,.59,z,.12,.59,.12);
      kit.box(0xd59c58,x,.85,mid,.10,.09,length);
      if (length<2) return;
      this.furniture.push(
        {minX:PIER_WEST,maxX:x+.42,minZ:mid-.64,maxZ:mid+.64,floor:1},
        {minX:PIER_WEST,maxX:x+.14,minZ:from+.3,maxZ:from+.58,floor:1},
      );
      const light = lamp.clone();
      light.position.set(x,.315,from+.44);
      this.group.add(light);
      for (const dz of [-.45,.45]) {
        kit.box(0x65432c,x+.22,.49,mid+dz,.34,.35,.09);
      }
      for (const dx of [.11,.32]) kit.box(0xd29453,x+dx,.68,mid,.19,.06,1.27);
      kit.box(0xb47640,x,.99,mid,.08,.18,1.27);
    };
    // Leave the landing clear, then repeat seats and lamps along the shore.
    span(-3.14,-1.26,true);
    span(-1.26,PIER_SOUTH);
    span(-4.4,-3.14);
    span(-9.4,-4.4);
    span(-14.4,-9.4);
    span(PIER_NORTH,-14.4);
    kit.finish();
    this.deck = new THREE.InstancedMesh(new THREE.BoxGeometry(width,.07,1),wood,boards.length);
    boards.forEach((matrix,i) => {
      this.deck.setMatrixAt(i,matrix);
      this.deck.setColorAt(i,new THREE.Color([0xfff6e7,0xe7d3b6,0xf3e4ca][i%3]));
    });
    this.deck.receiveShadow=true;
    this.deck.computeBoundingSphere();
    this.group.add(this.deck);
  }

  dispose(): void { this.deck.dispose(); }
}
