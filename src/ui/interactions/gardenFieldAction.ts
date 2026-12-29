// Interaksi kontekstual: satu tombol dunia untuk cangkul, siram, panen.
import {CAN_CAPACITY, gardenWater, refillGardenCan, getPlotVisualStage, hoeGardenPlot, waterGardenPlot, harvestGardenPlot, enableGardenField} from '../../game/sideZone/gardenRules.ts';
import {openLeftLotGardenModal, type LeftLotGardenModalHost} from '../modals/leftLotGardenModal.ts';
import {sfx} from '../../audio/index.ts';

export function performPumpAction(host: LeftLotGardenModalHost): void {
  if (!refillGardenCan(host.currentState())) {
    host.toast('💧 Alat siram masih penuh.');
    return;
  }
  sfx.playWaterPlant();
  host.syncAndSave();
  host.toast(`💧 Air terisi penuh · ${CAN_CAPACITY}/${CAN_CAPACITY}`);
}

export function performGardenFieldAction(host:LeftLotGardenModalHost,index:number):void{
  const state=host.currentState(), garden=enableGardenField(state), plot=garden.plots[index];
  if(!plot)return;
  const stage=getPlotVisualStage(plot);
  if(stage==='locked'||(stage==='empty'&&plot.tilled)|| (stage!=='empty'&&stage!=='ready'&&plot.wateredToday)){
    openLeftLotGardenModal(host,index);return;
  }
  if(stage==='empty'){
    const result=hoeGardenPlot(state,index);
    if(!result.ok){host.toast(result.reason??'Gagal mencangkul.','warn');return}
    sfx.playPlace();host.syncGardenVisuals();host.playGardenAnim?.('hoe',index);host.toast('⛏️ Tanah siap ditanami. Pilih bibit.');
  }else if(stage==='ready'){
    const result=harvestGardenPlot(state,index,'bag');
    if(!result.ok){host.toast(result.reason??'Gagal panen.','warn');openLeftLotGardenModal(host,index);return}
    sfx.playHarvestPop();host.syncGardenVisuals();host.playGardenAnim?.('harvest',index,0x4ade80,result.crop?.id);
    host.toast(`🧺 ${result.crop?.name??'Sayur'} masuk tas${result.isGold?' · ★ Emas':''}!`);
  }else{
    const result=waterGardenPlot(state,index);
    if(!result.ok){host.toast(result.reason??'Gagal menyiram.','warn');return}
    sfx.playWaterPlant();host.syncGardenVisuals();host.playGardenAnim?.('water',index,0x38bdf8);
    host.toast(`💧 Petak disiram · Air ${gardenWater(garden)}/${CAN_CAPACITY}${gardenWater(garden) ? '' : ' · Isi ulang di pompa kiri gerbang.'}`);
  }
  host.syncGardenVisuals();host.syncAndSave();host.refreshPhone();
}
