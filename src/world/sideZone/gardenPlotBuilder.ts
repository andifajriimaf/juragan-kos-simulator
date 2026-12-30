import { KosSceneryRow } from '../kosSceneryRow.ts';
import { gardenSoil } from './gardenSoil.ts';
// Kebun alami: satu instanced mesh tanah + satu batch per jenis/tahap tanaman.
import * as THREE from 'three';
import type { AABB } from '../KosWorld';
import type { GardenCropId, LeftLotGardenState } from '../../types';
import { computeGoldHarvestChance, getGardenPlotInteractLabel, getPlotVisualStage } from '../../game/sideZone/gardenRules.ts';
import { GARDEN_FIELD_CELLS, GARDEN_FIELD_MAX, gardenUpgradePosition, gardenFieldSpec, emptyFieldPlot } from '../../game/sideZone/gardenField.ts';
import { buildGardenCropGeometry, type GardenCropVisualStage } from './gardenCropMeshes.ts';
import { tagInteractable } from '../kosUtils.ts';
import { disposeObject3D } from '../disposeObject.ts';

const DRY = new THREE.Color(0x9c7048);
const WET = new THREE.Color(0x583d28);
const GRASS = new THREE.Color(0x92865a);
const CELL_OFFSETS: readonly (readonly [number, number])[] = [[-.31,.24],[.30,.24],[0,-.30]];
interface CropRef { mesh: THREE.InstancedMesh; index: number; seedling: boolean }

export class GardenPlotBuilder {
  public readonly group = new THREE.Group();
  public readonly colliders: AABB[] = []; // petak rata tanah bisa dilalui
  public readonly interactables: THREE.Mesh[] = [];
  private readonly rows: KosSceneryRow[] = [];
  private readonly view = new THREE.Frustum();
  private readonly soil: THREE.InstancedMesh;
  private readonly gold: THREE.InstancedMesh;
  private readonly batches = new Map<string, THREE.InstancedMesh>();
  private readonly cropMat = new THREE.MeshStandardMaterial({vertexColors:true, roughness:.86, side:THREE.DoubleSide});
  private getBatch(id: GardenCropId, stage: GardenCropVisualStage): THREE.InstancedMesh {
    const key = id + ':' + stage;
    let mesh = this.batches.get(key);
    if (!mesh) {
      mesh = new THREE.InstancedMesh(buildGardenCropGeometry(id, stage, CELL_OFFSETS, .035), this.cropMat, GARDEN_FIELD_MAX);
      mesh.count=0; mesh.visible=false;
      // Bounds are rebuilt only when the plot layout changes. Seedlings can
      // temporarily scale during a planting animation, so keep that batch uncullable.
      mesh.frustumCulled=stage!=='seedling';
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      this.group.add(mesh);
      this.batches.set(key, mesh);
      // Sprouts can change scale every tick. Keep those on the original path.
      if (mesh.frustumCulled) this.addRow(mesh);
    }
    return mesh;
  }
  private readonly byPlot: (CropRef | null)[] = Array.from({length:GARDEN_FIELD_MAX}, () => null);
  private readonly matrix = new THREE.Matrix4();
  private readonly scratch = new THREE.Object3D();
  private readonly tint = new THREE.Color();
  private readonly soilIndex = new Int16Array(GARDEN_FIELD_MAX);
  private renderedKey = '';
  private readonly scene?: THREE.Scene;
  constructor(scene?: THREE.Scene) {
    this.scene = scene;
    this.group.name = 'left_lot_garden_plots';
    const geo = gardenSoil();
    this.soil = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({roughness:.95,vertexColors:true}), GARDEN_FIELD_MAX);
    this.soil.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.soil.receiveShadow = true;
    this.soil.frustumCulled = true;
    this.group.add(this.soil);
    this.gold = new THREE.InstancedMesh(new THREE.OctahedronGeometry(.064,0),new THREE.MeshBasicMaterial({color:0xfacc15}),GARDEN_FIELD_MAX);
    this.gold.frustumCulled=true;this.gold.count=0;this.gold.visible=false;this.group.add(this.gold);
    const triggerGeo = new THREE.BoxGeometry(1.36,.65,1.52);
    const triggerMat = new THREE.MeshBasicMaterial({visible:false});
    GARDEN_FIELD_CELLS.forEach((cell,i) => {
      const trigger = new THREE.Mesh(triggerGeo,triggerMat);
      trigger.position.set(cell.x,.33,cell.z);
      tagInteractable(trigger,{id:`left_lot_garden_plot_${i}`,kind:'left_lot_garden_plot',label:`Petak #${i+1}`,gardenPlotIndex:i});
      this.interactables.push(trigger); this.group.add(trigger);
    });
    this.syncState();
    // Soil tint storage is created by the initial sync.
    this.addRow(this.soil);
    this.addRow(this.gold);
  }
  private addRow(source: THREE.InstancedMesh): void {
    if (!this.scene) return;
    const row = new KosSceneryRow(source);
    row.mount(this.scene);
    this.rows.push(row);
  }
  // Only the display copy is packed. Animation, harvesting and interaction
  // always index the original arrays, even when the camera is turned away.
  prepareView(camera: THREE.Camera, refresh: boolean): void {
    this.restoreView();
    if (!(camera instanceof THREE.PerspectiveCamera) || 'isArrayCamera' in camera ||
        !(camera.layers.mask & 1) || this.scene?.overrideMaterial) return;
    this.view.setFromProjectionMatrix(this.matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    for (let i = 0; i < this.rows.length; i++) this.rows[i].sync(this.view, refresh);
  }
  restoreView(): void {
    for (let i = 0; i < this.rows.length; i++) this.rows[i].restore();
  }
  /** Rebuild instance tables only on a changed garden state (not each frame). */
  public syncState(garden?: LeftLotGardenState): void {
    const tier = gardenFieldSpec(garden?.fieldLevel);
    const key = tier.level + ':' + (garden?.plots.slice(0,tier.count).map(p=>`${p.crop??''},${p.growthDays},${+p.wateredToday},${+!!p.tilled},${p.careCount??0},${p.fertilizedCount??0}`).join(';') ?? '');
    if(key===this.renderedKey)return;
    this.renderedKey=key;
    const marker = gardenUpgradePosition(tier.level);
    this.soil.count=0; this.gold.count=0; this.soilIndex.fill(-1);
    for (const mesh of this.batches.values()) mesh.count=0;
    for (let i=0;i<GARDEN_FIELD_MAX;i++) {
      const cell=GARDEN_FIELD_CELLS[i];const open=i<tier.count;
      const trigger=this.interactables[i];
      // Only the next upgrade marker is targetable; future plots remain untouched grass.
      trigger.visible=open||i===tier.count;
      if (open) trigger.position.set(cell.x,.33,cell.z);
      else if (trigger.visible) trigger.position.set(marker.x,.33,marker.z);
      this.byPlot[i]=null;
      const plot=garden?.plots[i]??emptyFieldPlot(open);
      const meta=trigger.userData.interactable as {label:string};
      meta.label=open?getGardenPlotInteractLabel(plot,i):'Perluas kebun';
      if(!open)continue;
      this.matrix.makeRotationY((i % 2) * Math.PI + .018 * Math.sin(i * 4)).setPosition(cell.x,.028,cell.z);
      const soilIndex=this.soil.count++;
      this.soilIndex[i]=soilIndex;
      this.soil.setMatrixAt(soilIndex,this.matrix);
      this.soil.setColorAt(soilIndex,plot.tilled||plot.crop?(plot.wateredToday?WET:DRY):GRASS);
      const stage=getPlotVisualStage(plot);
      if(!plot.crop||stage==='locked'||stage==='empty')continue;
      const mesh=this.getBatch(plot.crop,stage);
      const index=mesh.count++;
      this.matrix.makeTranslation(cell.x,0,cell.z);
      mesh.setMatrixAt(index,this.matrix);
      this.byPlot[i]={mesh,index,seedling:stage==='seedling'};
      if(stage==='ready'&&computeGoldHarvestChance(plot)>=.3){
        this.matrix.makeTranslation(cell.x,.93,cell.z);this.gold.setMatrixAt(this.gold.count++,this.matrix);
      }
    }
    this.soil.instanceMatrix.needsUpdate=true;
    this.soil.computeBoundingSphere();
    this.gold.visible=this.gold.count>0;this.gold.instanceMatrix.needsUpdate=true;
    if(this.gold.visible)this.gold.computeBoundingSphere();
    if(this.soil.instanceColor)this.soil.instanceColor.needsUpdate=true;
    for(const m of this.batches.values()){
      m.visible=m.count>0;m.instanceMatrix.needsUpdate=true;
      if(m.visible&&m.frustumCulled)m.computeBoundingSphere();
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
    for (const row of this.rows) row.dispose();
    this.rows.length = 0;
    this.group.traverse(o=>{if(o instanceof THREE.InstancedMesh)o.dispose()});
    disposeObject3D(this.group);if(this.batches.size===0)this.cropMat.dispose();this.group.removeFromParent();this.batches.clear();
  }
}
