import * as THREE from 'three';
import type { AABB } from '../KosWorld';
import { PIER_WEST, PIER_EAST, PIER_NORTH, PIER_SOUTH, PIER_DECK_NORTH, PIER_DECK_SOUTH } from '../../game/sideZone/pierLayout.ts';
import { DOCK_DECK_Y, getDockWalkableY } from '../../game/sideZone/gardenAnimState.ts';
import { LAKE_BENCHES, LAKE_BENCH_SEAT_TOP, LAKE_BOARDWALK_SPANS } from '../../game/sideZone/lakeBenchLayout.ts';
import { tagInteractable } from '../kosUtils.ts';
import { Kit } from './gardenKit.ts';
import { splitLakeInstances } from './lakeRenderPerf.ts';
import { buildLakeLanternBatch, lakeDeckBoard, type LakeLanternPlacement } from './lakeCozyDock.ts';

// One shared plank batch, plus one merged trim mesh for the entire deck.
export class LakeBoardwalk {
  readonly group = new THREE.Group();
  readonly sideColliders: AABB[] = [];
  readonly furniture: AABB[] = [];
  readonly interactables: THREE.Object3D[] = [];

  constructor(wood: THREE.Material, bulb: THREE.MeshStandardMaterial, extraLamps: readonly LakeLanternPlacement[] = []) {
    this.group.name = 'lake_boardwalk';
    const trim = new THREE.MeshStandardMaterial({vertexColors:true, roughness:.9});
    const lamps: LakeLanternPlacement[] = [...extraLamps];
    const boards: THREE.Matrix4[] = [];
    const hitGeo = new THREE.BoxGeometry(.46,.77,1.27);
    const hitMat = new THREE.MeshBasicMaterial({visible:false});
    const width = PIER_EAST - PIER_WEST;
    const center = (PIER_WEST + PIER_EAST) / 2;
    const kits = [new Kit(this.group, trim), new Kit(this.group, trim)];
    const span = (from: number, to: number, entrance = false) => {
      const length = to - from, mid = (to+from)/2;
      const kit = kits[mid < -9 ? 0 : 1];
      const count = Math.ceil(length/.33), step = length/count;
      for (let i=0;i<count;i++) {
        boards.push(new THREE.Matrix4().makeScale(1,1,(step-.014)/.33)
          .setPosition(center,DOCK_DECK_Y-.035,from+(i+.5)*step));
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
      const railingPosts = Math.ceil(length / 1.6);
      for (let i=0;i<=railingPosts;i++) {
        const z=from+.09+(length-.18)*i/railingPosts;
        kit.box(0x845033,x,.59,z,.12,.59,.12);
        kit.box(0xc39661,x,.90,z,.15,.06,.15);
      }
      kit.add(lakeDeckBoard(.10,.09,length),0xb9824d,x,.85,mid);
      kit.box(0x91613e,x,.53,mid,.065,.065,length);
      if (length<2) return;
      this.furniture.push({minX:PIER_WEST,maxX:x+.14,minZ:from+.3,maxZ:from+.58,floor:1});
      lamps.push([x, .315, from + .44]);
      const bench = LAKE_BENCHES.find(b => b.z === mid);
      if (!bench) return;
      this.furniture.push({minX:PIER_WEST,maxX:x+.42,minZ:mid-.64,maxZ:mid+.64,floor:1});
      const seatY = LAKE_BENCH_SEAT_TOP - .035;
      for (const dz of [-.45,.45]) {
        kit.box(0x795333,x+.30,.54,mid+dz,.34,.43,.10);
        kit.box(0x795333,x+.02,.78,mid+dz,.08,.89,.09,0,0,-.10);
      }
      for (const dx of [.075,.22,.365]) {
        kit.add(lakeDeckBoard(.135,.07,1.27),0xc5925f,x+dx,seatY,mid);
      }
      for (const y of [.94,1.105]) {
        kit.add(lakeDeckBoard(.075,.125,1.27),0xbb8451,x-.015,y,mid,0,0,-.10);
      }
      // A short invisible raycast proxy; rendered furniture stays in the single trim batch.
      const hit = new THREE.Mesh(hitGeo, hitMat);
      hit.position.set(bench.x,.72,bench.z);
      tagInteractable(hit,{id:bench.id,kind:'lake_bench',label:'Duduk di dermaga'});
      this.group.add(hit);
      this.interactables.push(hit);
    };
    // Both ramps share the same plank batch. Keep the entire width clear.
    for (const [from,to] of [[PIER_NORTH,PIER_DECK_NORTH],[PIER_DECK_SOUTH,PIER_SOUTH]]) {
      const length=to-from, step=length/5;
      const angle=Math.atan2(DOCK_DECK_Y,length)*(from===PIER_NORTH?-1:1);
      for(let i=0;i<5;i++){
        const z=from+(i+.5)*step;
        boards.push(new THREE.Matrix4().makeRotationX(angle)
          .scale(new THREE.Vector3(1,1,(step/Math.cos(angle)-.009)/.33))
          .setPosition(center,getDockWalkableY(center,z)-.035,z));
      }
      for (const x of [PIER_WEST, PIER_EAST]) {
        this.sideColliders.push({minX:x-.07,maxX:x+.07,minZ:from,maxZ:to,floor:1});
        const kit=kits[from===PIER_NORTH?0:1];
        kit.box(0x94613c,x,(DOCK_DECK_Y/2)+.10,(from+to)/2,.10,.14,length/Math.cos(angle),angle);
      }
    }
    for (const [from,to,entrance] of LAKE_BOARDWALK_SPANS) span(from,to,entrance);
    for (const kit of kits) kit.finish();
    const deck = new THREE.InstancedMesh(lakeDeckBoard(width,.07,.33),wood,boards.length);
    boards.forEach((matrix,i) => {
      deck.setMatrixAt(i,matrix);
      deck.setColorAt(i,new THREE.Color([0xfff6e7,0xe7d3b6,0xf3e4ca,0xe9cba7,0xffe5c9][(i*7+Math.floor(i/3))%5]));
    });
    deck.name = 'lake_boardwalk_planks';
    deck.receiveShadow=true;
    deck.computeBoundingSphere();
    this.group.add(...splitLakeInstances(deck, 16), buildLakeLanternBatch(bulb, lamps));
  }

}
