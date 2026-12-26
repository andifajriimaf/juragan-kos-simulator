// Kebun alami: satu instanced mesh tanah + satu batch per jenis/tahap tanaman.
import * as THREE from 'three';
import type { AABB } from '../KosWorld';
import type { GardenCropId, LeftLotGardenState } from '../../types';
import { GARDEN_CROP_LIST, computeGoldHarvestChance, getGardenPlotInteractLabel, getPlotVisualStage } from '../../game/sideZone/gardenRules.ts';
import { GARDEN_FIELD_CELLS, GARDEN_FIELD_MAX, gardenFieldSpec, emptyFieldPlot } from '../../game/sideZone/gardenField.ts';
import { buildGardenCropGeometries, type GardenCropVisualStage } from './gardenCropMeshes.ts';
import { tagInteractable } from '../kosUtils.ts';
import { disposeObject3D } from '../disposeObject.ts';

const DRY = new THREE.Color(0x9c7048);
const WET = new THREE.Color(0x583d28);
const GRASS = new THREE.Color(0x648047);
const STAGES = ['seedling', 'growing', 'ready'] as const;
const CELL_OFFSETS: readonly (readonly [number, number])[] = [[-.31,.24],[.30,.24],[0,-.30]];
interface CropRef { mesh: THREE.InstancedMesh; index: number; seedling: boolean }

export class GardenPlotBuilder {
  public readonly group = new THREE.Group();
  public readonly colliders: AABB[] = []; // petak rata tanah bisa dilalui
  public readonly interactables: THREE.Mesh[] = [];
  private readonly soil: THREE.InstancedMesh;
  private readonly gold: THREE.InstancedMesh;
  private readonly batches: Record<GardenCropId, Record<GardenCropVisualStage, THREE.InstancedMesh>>;
  private readonly byPlot: (CropRef | null)[] = Array.from({length:GARDEN_FIELD_MAX}, () => null);
  private readonly matrix = new THREE.Matrix4();
  private readonly scratch = new THREE.Object3D();
  private readonly tint = new THREE.Color();
  private readonly soilIndex = new Int16Array(GARDEN_FIELD_MAX);
  private renderedKey = '';
  constructor() {
    this.group.name = 'left_lot_garden_plots';
    const shape = new THREE.Shape([
      new THREE.Vector2(-.65,-.69),new THREE.Vector2(-.52,-.76),new THREE.Vector2(.52,-.74),
      new THREE.Vector2(.68,-.58),new THREE.Vector2(.64,.64),new THREE.Vector2(.45,.76),
      new THREE.Vector2(-.53,.72),new THREE.Vector2(-.68,.48),
    ]);
    const geo = new THREE.ShapeGeometry(shape);
    geo.rotateX(-Math.PI/2);
    this.soil = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({roughness:.95}), GARDEN_FIELD_MAX);
    this.soil.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.soil.receiveShadow = true;
    this.soil.frustumCulled = false;
    this.group.add(this.soil);
    this.gold = new THREE.InstancedMesh(new THREE.OctahedronGeometry(.064,0),new THREE.MeshBasicMaterial({color:0xfacc15}),GARDEN_FIELD_MAX);
    this.gold.frustumCulled=false;this.gold.count=0;this.gold.visible=false;this.group.add(this.gold);
    const cropGeos = buildGardenCropGeometries(CELL_OFFSETS, .035);
    const cropMat = new THREE.MeshStandardMaterial({vertexColors:true, roughness:.86, side:THREE.DoubleSide});
    const batch = (id: GardenCropId, stage: GardenCropVisualStage) => {
      const m = new THREE.InstancedMesh(cropGeos[id][stage], cropMat, GARDEN_FIELD_MAX);
      m.count=0; m.visible=false; m.frustumCulled=false;
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      // Tanaman kecil tidak membuat shadow caster tambahan.
      this.group.add(m);
      return m;
    };
    this.batches = {
      kangkung:{seedling:batch('kangkung','seedling'),growing:batch('kangkung','growing'),ready:batch('kangkung','ready')},
      cabai:{seedling:batch('cabai','seedling'),growing:batch('cabai','growing'),ready:batch('cabai','ready')},
      tomat:{seedling:batch('tomat','seedling'),growing:batch('tomat','growing'),ready:batch('tomat','ready')},
      jagung:{seedling:batch('jagung','seedling'),growing:batch('jagung','growing'),ready:batch('jagung','ready')},
      sawi:{seedling:batch('sawi','seedling'),growing:batch('sawi','growing'),ready:batch('sawi','ready')},
      wortel:{seedling:batch('wortel','seedling'),growing:batch('wortel','growing'),ready:batch('wortel','ready')},
    };
    const triggerGeo = new THREE.BoxGeometry(1.36,.65,1.52);
    const triggerMat = new THREE.MeshBasicMaterial({visible:false});
    GARDEN_FIELD_CELLS.forEach((cell,i) => {
      const trigger = new THREE.Mesh(triggerGeo,triggerMat);
      trigger.position.set(cell.x,.33,cell.z);
      tagInteractable(trigger,{id:`left_lot_garden_plot_${i}`,kind:'left_lot_garden_plot',label:`Petak #${i+1}`,gardenPlotIndex:i});
      this.interactables.push(trigger); this.group.add(trigger);
    });
    this.syncState();
  }
  /** Rebuild instance tables only on a changed garden state (not each frame). */
  public syncState(garden?: LeftLotGardenState): void {
    const tier = gardenFieldSpec(garden?.fieldLevel);
    const key = tier.level + ':' + (garden?.plots.slice(0,tier.count).map(p=>`${p.crop??''},${p.growthDays},${+p.wateredToday},${+!!p.tilled},${p.careCount??0},${p.fertilizedCount??0}`).join(';') ?? '');
    if(key===this.renderedKey)return;
    this.renderedKey=key;
    this.soil.count=0; this.gold.count=0; this.soilIndex.fill(-1);
    for (const {id} of GARDEN_CROP_LIST) for (const stage of STAGES) this.batches[id][stage].count=0;
    for (let i=0;i<GARDEN_FIELD_MAX;i++) {
      const cell=GARDEN_FIELD_CELLS[i];const open=i<tier.count;
      const trigger=this.interactables[i];
      // Only the next upgrade marker is targetable; future plots remain untouched grass.
      trigger.visible=open||i===tier.count;
      this.byPlot[i]=null;
      const plot=garden?.plots[i]??emptyFieldPlot(open);
      const meta=trigger.userData.interactable as {label:string};
      meta.label=open?getGardenPlotInteractLabel(plot,i):'Perluas kebun';
      if(!open)continue;
      this.matrix.makeTranslation(cell.x,.035,cell.z);
      const soilIndex=this.soil.count++;
      this.soilIndex[i]=soilIndex;
      this.soil.setMatrixAt(soilIndex,this.matrix);
      this.soil.setColorAt(soilIndex,plot.tilled||plot.crop?(plot.wateredToday?WET:DRY):GRASS);
      const stage=getPlotVisualStage(plot);
      if(!plot.crop||stage==='locked'||stage==='empty')continue;
      const mesh=this.batches[plot.crop][stage];
      const index=mesh.count++;
      this.matrix.makeTranslation(cell.x,0,cell.z);
      mesh.setMatrixAt(index,this.matrix);
      this.byPlot[i]={mesh,index,seedling:stage==='seedling'};
      if(stage==='ready'&&computeGoldHarvestChance(plot)>=.3){
        this.matrix.makeTranslation(cell.x,.93,cell.z);this.gold.setMatrixAt(this.gold.count++,this.matrix);
      }
    }
    this.soil.instanceMatrix.needsUpdate=true;
    this.gold.visible=this.gold.count>0;this.gold.instanceMatrix.needsUpdate=true;
    if(this.soil.instanceColor)this.soil.instanceColor.needsUpdate=true;
    for(const {id} of GARDEN_CROP_LIST)for(const stage of STAGES){
      const m=this.batches[id][stage];m.visible=m.count>0;m.instanceMatrix.needsUpdate=true;
    }
  }
  public getPlotWorldCenter(index:number):readonly[number,number]|null {
    const c=GARDEN_FIELD_CELLS[index];return c?[c.x,c.z]:null;
  }
  public setWateringWetness(index:number,wetness:number):void{
    const i=this.soilIndex[index];if(i===undefined||i<0)return;
    this.soil.setColorAt(i,this.tint.lerpColors(DRY,WET,Math.max(0,Math.min(1,wetness))));
    if(this.soil.instanceColor)this.soil.instanceColor.needsUpdate=true;
  }
  public setSproutPopScale(index:number,scale:number):void{
    const ref=this.byPlot[index],cell=GARDEN_FIELD_CELLS[index];
    if(!ref?.seedling||!cell)return;
    this.scratch.position.set(cell.x,0,cell.z);this.scratch.scale.setScalar(Math.max(.05,scale));this.scratch.updateMatrix();
    ref.mesh.setMatrixAt(ref.index,this.scratch.matrix);ref.mesh.instanceMatrix.needsUpdate=true;
  }
  public resetPlotAnimOverrides(index:number):void{this.setSproutPopScale(index,1)}
  // Satu batch kilau emas, tanpa alokasi atau update per-instance saat frame.
  public updateSparkles(elapsedSec:number):void{if(this.gold.visible)this.gold.position.y=.06*Math.sin(elapsedSec*3.1)}
  public dispose():void{
    this.group.traverse(o=>{if(o instanceof THREE.InstancedMesh)o.dispose()});
    disposeObject3D(this.group);this.group.removeFromParent();
  }
}
