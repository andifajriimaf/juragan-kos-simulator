import { designerPrize,groupPose,rank } from '../game/core/studioDesign.ts';
import { decorChange } from '../game/core/homeVisit.ts';
import { seasonalItems,weeklyItem,type FurnitureSku } from '../game/core/ownerFurniture.ts';
import { floorPlan } from '../game/core/ownerFloorPlan.ts';
import { claimGift } from '../game/core/ownerCollections.ts';
import { construction } from './decorConstruction';
import { wallDrag } from './decorWallDrag';
import { createHomeStudio,decorPhoto,placementEffect } from './homeStudio';
import { awardContest } from '../game/core/decorFestival.ts';
import { awardDecor,readLook,readOwnerLife,roomStats,type HomeLook } from '../game/core/ownerLife.ts';
import { createDecorShop, type DecorShopHost } from './ownerDecorShop';
import { buyCart, layoutError, snapFurniture } from '../game/core/ownerDecorTrade.ts';
import { formatRp } from '../data/data.ts';
import { createDecorGuides } from './decorGuides';
import { decorCamera } from './decorCamera';
import * as THREE from 'three';
import { furnitureLabel, placementError, type Layout, type PieceId } from '../game/core/ownerDecor.ts';
import { isPartitionId, PARTITION_LIMIT, type PartitionKind } from '../game/core/ownerPartitions.ts';
import { ownerRoomSize } from '../game/core/ownerRoom.ts';
import { roomSku } from '../game/core/ownerRoomProducts.ts';
import { isRoomSku, isWeekly, isSpecial, isOwnedId, OWNER_FURNITURE_CATALOG, type OwnedId, type OwnedFurniture, readOwnerFurniture, OWNER_FURNITURE_LIMIT } from '../game/core/ownerFurniture.ts';
import type { Furniture } from '../world/ownerLayout';
import type { OwnerRoomScene } from '../world/ownerRoomScene';
import { toStagePoint } from './interactions/touchPick';
import { createDecorPicker } from './decorPicker';
import { createDecorToolbar } from './ownerDecorToolbar';
import './ownerDecorEditor.css';

export function openDecorEditor(room: OwnerRoomScene, player: THREE.Object3D, scene: THREE.Scene,
  renderer: THREE.WebGLRenderer, host: DecorShopHost, finish: (layout?: Layout, next?: 'renovate' | 'visit' | 'tenant') => void) {
  const layout = room.layout;
  const before = layout.snapshot();
  const life=readOwnerLife(host.wallet.ownerLife);
  const initialLamp=room.lampEnabled;
  const initialLook=readLook(life.look);
  const effect=placementEffect();
  const day=host.wallet.day??1;
  const { styles,dye,designs,album,tasks,visit,focus,ui, status, shopButton, iso, plan, title, wallet, buy, abort, prompt, summary, accept, reject,
    furnitureCatalog, store, undo, redo, reset, cancel, save, renovate, info,
    leftView, rightView, rotate, move, place, contextual, name, closePanels } = createDecorToolbar();
  document.body.append(ui);
  document.body.classList.add('decor-open');

  const { width, depth, centerX, centerZ } = ownerRoomSize(layout.house);
  const center = room.group.position.clone();
  center.x += centerX;
  center.z += centerZ;
  center.y += 1.5;
  const oldFog = scene.fog;
  const wasVisible = player.visible;
  scene.fog = null;
  player.visible = false;
  room.setEditing(true);
  const photo=()=>decorPhoto(renderer,scene,room,center,width,depth);
  const firstPhoto=photo();
  const guides = createDecorGuides(room.group, scene, width, depth, layout.items[0]);
  const ray = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const point = new THREE.Vector3();
  const floor = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const { refreshItems, pick } = createDecorPicker(room, furnitureCatalog);
  refreshItems();
  let selected = layout.get('bed');
  let hasSelection = false;
  let dirty = true;
  let closed = false;
  let pointerId = -1, dx = 0, dz = 0;
  let placeNext = false;
  let groupChanged=false;
  let trial: OwnedFurniture | undefined;
  const trials:OwnedFurniture[]=[];
  const favorites=life.wishlist??=[];
  const group=new Set<PieceId>();
  let snapping=true, photoMode=false;
  const total=()=>trials.reduce((sum,p)=>sum+OWNER_FURNITURE_CATALOG[p.sku].price,0);
  const cartLabel=()=>trials.length>1?trials.length+' perabot':furnitureLabel(selected);
  let overhead = false;

  type Step = { pose: Layout; item: PieceId; look: HomeLook };
  const past: Step[] = [], future: Step[] = [];
  function record(pose: Layout) {
    if (trial) return;
    past.push({ pose, item: selected.id,look:readLook(life.look) });
    if (past.length > 40) past.shift();
    future.length = 0;
  }
  function replay(from: Step[], to: Step[]) {
    if (trial) return;
    stopDrag();
    const step = from.pop();
    if (!step) return;
    to.push({ pose: layout.snapshot(), item: selected.id,look:readLook(life.look) });
    effect.stop();
    layout.restore(step.pose);
    life.look=step.look;room.applyLook(life.look);
    group.clear();
    selected = layout.items.find(p => p.id === step.item) ?? layout.get('bed');
    refreshItems();
    hasSelection = true;
    closePanels();
    placeNext = false;
    refresh();
  }
  undo.onclick = () => replay(past, future);
  redo.onclick = () => replay(future, past);
  let dragWall: ReturnType<typeof wallDrag>;
  let dragStart: Layout | undefined;
  function stopDrag() {
    builder.interrupted();
    if (pointerId === -1) return;
    pointerId = -1;
    dragWall = undefined;
    if (dragStart) {
      const start = dragStart[selected.id];
      if (start && (start.x !== selected.x || start.z !== selected.z || start.anchor !== selected.anchor)) {
        record(dragStart);
        if(isPartitionId(selected.id)) room.applyLook(life.look);
        if(!placementError(selected,layout.items,layout.house))effect.start(selected);
      }
      dragStart = undefined;
    }
    refresh();
  }
  function refresh() {
    undo.disabled = !past.length;
    redo.disabled = !future.length;
    const mounted = !!selected.mount && selected.mount !== 'floor';
    contextual.hidden = !hasSelection || pointerId !== -1;
    diagonal.hidden=mounted || !isOwnedId(selected.id) || selected.sku==='bed' || selected.sku==='queenBed';
    duplicate.hidden=!!trial || !selected.sku || isSpecial(selected.sku);
    together.hidden=!!trial || mounted || isPartitionId(selected.id);
    together.textContent=(group.has(selected.id)?'− Grup':'+ Grup')+(group.size?' ('+group.size+')':'');
    fine.hidden=selected.mount!=='surface';
    name.textContent = furnitureLabel(selected) + (trial ? '\n' + formatRp(total()) : '');
    buy.hidden = abort.hidden = !trial;
    extra.hidden=!trial;
    pop.hidden=trials.length<2;
    const locked=trials.some(({sku})=>isSpecial(sku)&&sku!==weeklyItem(day)&&!seasonalItems(day).includes(sku));
    const art = selected.mount === 'wall';
    place.hidden = mounted && !art;
    place.setAttribute('aria-label',art ? 'Pindah ke dinding atau partisi' : 'Ketuk lantai untuk menaruh');
    place.textContent = placeNext ? 'Batal pindah' : 'Pindah';
    rotate.hidden = mounted;
    move.textContent=selected.mount==='surface'?'Geser / pindah':'Pindah titik';
    move.setAttribute('aria-label',move.textContent);
    move.hidden = art || !mounted || selected.mount === 'window';
    place.disabled = !hasSelection || (mounted && !art);
    if (!mounted) selected.root.position.y = dragStart ? 0.14 : 0;
    const error = placementError(selected, layout.items, layout.house) ||
      layoutError(layout.items, layout.house, !dragStart);
    const full = layout.inventory.items.length+trials.length > OWNER_FURNITURE_LIMIT;
    const paymentError = trial && (locked?'Koleksi ini hanya bisa dicoba':full ? 'Kapasitas furnitur penuh' :
      host.wallet.money < total() ? 'Saldo belum cukup' : '');
    buy.disabled = !!error || !!paymentError || !trial || pointerId !== -1;
    guides.update(selected, hasSelection, mounted, overhead, !!error);
    save.disabled = !!error || !!trial || pointerId !== -1;
    const partition = isPartitionId(selected.id);
    dye.textContent=selected.id.startsWith('partition-window-') ? 'Ukuran & cat' : partition ? 'Cat rumah' : 'Warna';
    dye.setAttribute('aria-label',partition ? dye.textContent : 'Warna perabot');
    store.hidden = !!trial || (!partition && !isOwnedId(selected.id));
    store.textContent = partition ? 'Bongkar' : 'Ke gudang';
    store.setAttribute('aria-label', store.textContent);
    store.title = partition ? 'Bongkar partisi' : layout.items.some(p=>p.anchor===selected.id) ? 'Barang di atasnya juga kembali ke gudang' : 'Simpan barang';
    furnitureCatalog.select(hasSelection ? selected.id : '');
    status.textContent = error || paymentError || (placeNext && art ? 'Ketuk dinding atau tembok partisi' : placeNext ? (partition ? 'Ketuk lantai untuk memasang partisi' : 'Ketuk lantai untuk menaruh perabot') :
      mounted && hasSelection ? (art && !selected.anchor?.includes('@') ? 'Seret hiasan untuk mengatur posisi' : layout.mountLabel(selected)) : dragStart ? 'Lepas untuk cek jalur' :
      hasSelection ? '✓ Posisi pas' : 'Ketuk atau seret perabot');
    if(hasSelection && !dragStart && pointerId===-1 && !error && !paymentError && life.look.names?.length){
      const plan=floorPlan(layout.house,layout.partitions);
      const zone=plan.at(selected.x,selected.z);
      const label=zone>0 && life.look.names.find(n=>plan.at(n.x,n.z)===zone);
      if(label)status.textContent=label.name+' · '+status.textContent;
    }
    status.classList.toggle('decor-error', !!error || !!paymentError);
    place.setAttribute('aria-pressed', String(placeNext));
    dirty = true;
  }
  function choose(p: Furniture, fromScene = false) {
    stopDrag();
    if (p !== selected && placementError(selected, layout.items, layout.house)) {
      furnitureCatalog.select(selected.id);
      status.textContent = 'Geser dulu ke posisi hijau';
      return;
    }
    selected = p;
    if (p.anchor && (!fromScene || overhead || p.mount !== 'wall')) view(false, p.anchor);
    hasSelection = true;
    closePanels();
    placeNext = false;
    refresh();
  }
  function project(e: PointerEvent) {
    const pt = toStagePoint(e.clientX, e.clientY, document.body.classList.contains('auto-landscape-rotated'),
      window.innerWidth, window.innerHeight);
    pointer.set(2 * pt.x / pt.w - 1, 1 - 2 * pt.y / pt.h);
    ray.setFromCamera(pointer, camera);
    ray.ray.intersectPlane(floor, point);
    point.sub(room.group.position);
  }
  function drag() {
    if (selected.mount === 'wall') {
      const pose = dragWall?.();
      if (!pose || selected.anchor === pose.anchor) return;
      dragStart ??= layout.snapshot();
      layout.move(selected,pose);
      refresh();
      return;
    }
    const { x, z } = snapFurniture(selected, layout.house, point.x + dx, point.z + dz, layout.partitions,layout.items,snapping,group);
    if (selected.x === x && selected.z === z) return;
    dragStart ??= layout.snapshot();
    if(group.has(selected.id)) {
      const tx=x-selected.x,tz=z-selected.z;
      for(const item of layout.items) if(item!==selected && group.has(item.id))
        layout.move(item,{x:item.x+tx,z:item.z+tz,turn:item.turn});
    }
    layout.move(selected, { x, z, turn: selected.turn });
    refresh();
  }
  const listeners = new AbortController();
  const { signal } = listeners;
  const { photoView,camera, focus:focusItem, turn, resize, startPan, setView } = decorCamera(room, width, depth, center, renderer.domElement,
    ui, signal, () => { dirty = true; }, stopDrag);
  function view(planMode: boolean, anchor?: string) {
    overhead = planMode;
    iso.setAttribute('aria-pressed', String(!overhead));
    plan.setAttribute('aria-pressed', String(overhead));
    leftView.textContent = overhead ? '−' : '◀';
    rightView.textContent = overhead ? '+' : '▶';
    leftView.setAttribute('aria-label', overhead ? 'Perkecil' : 'Kamera kiri');
    rightView.setAttribute('aria-label', overhead ? 'Perbesar' : 'Kamera kanan');
    setView(overhead, anchor, selected.turn);
    refresh();
  }
  const builder=construction(ui,room,life,()=>record(layout.snapshot()),panel=>{
    if(panel) {selected=panel;hasSelection=true;refreshItems()}
    room.applyLook(life.look);
    refresh();
  },()=>{dirty=true});
  function beginBuild(action:'wall'|number) {
    if(trial) return;
    stopDrag();
    closePanels();
    effect.stop();
    placeNext=hasSelection=false;
    view(true);
    builder.start(action);
  }
  const studio=createHomeStudio({ui,room,life,day,selected:()=>selected,closePanels,
    build:beginBuild,
    compare(){
      guides.update(selected,false,false,false,false);
      try {return [firstPhoto,photo()] as const}
      finally {resize();refresh()}
    },
    wallet:host.wallet,portraits:host.portraits,tenantName:host.tenantName,
    preview(look){room.applyLook(look);dirty=true},
    purchased(name,amount){
      wallet.textContent=formatRp(host.wallet.money);
      host.paintBought?.(name,amount);
    },
    finishLook(){stopDrag();effect.stop();placeNext=false;refresh()},
    valid:()=>layoutError(layout.items,layout.house),
    beforeChange:()=>record(layout.snapshot()),
    update(restored){
      if(restored){group.clear();selected=layout.get('bed');hasSelection=false;refreshItems()}
      room.applyLook(life.look);refresh();
    },
  });
  function tool(parent:Element,label:string,action:()=>void) {
    const b=document.createElement('button'); b.type='button'; b.textContent=label;
    b.onclick=action;parent.append(b);return b;
  }
  const extra=document.createElement('select');
  extra.className='sandbox-add';
  extra.ariaLabel='Tambah di sandbox';
  extra.add(new Option('＋ Sandbox',''));
  for(const sku of Object.keys(OWNER_FURNITURE_CATALOG) as FurnitureSku[]){
    const p=OWNER_FURNITURE_CATALOG[sku];
    extra.add(new Option(p.name+' · '+formatRp(p.price),sku));
  }
  contextual.append(extra);
  const pop=tool(contextual,'Hapus terakhir',()=>{
    if(trials.length<2)return;
    effect.stop();layout.store(trials.pop()!.id);
    selected=layout.get(trials.at(-1)!.id);
    refreshItems();refresh();
  });
  extra.onchange=async()=>{
    if(!extra.value||!trial)return;
    const sku=extra.value as FurnitureSku,base=trial;
    extra.value='';extra.disabled=true;
    try{
      const reason=await prepare([sku],()=>trial===base&&!signal.aborted,true);
      if(reason)status.textContent=reason;
    }finally{extra.disabled=false}
  };
  const options=ui.querySelector('.decor-options')!;
  tool(options,'Undang penghuni',()=>{
    if(!host.hasTenant){closePanels();status.textContent='Belum ada penghuni kos yang bisa diundang.';return}
    closePanels();requestExit('tenant');
  });
  const snap=tool(options,'Magnet aktif',()=>{
    snapping=!snapping;snap.textContent=snapping?'Magnet aktif':'Magnet mati';
  });
  tool(options,'Lepas grup',()=>{group.clear();closePanels();refresh()});
  const diagonal=tool(contextual,'↻ 45°',()=>{
    record(layout.snapshot());layout.move(selected,{x:selected.x,z:selected.z,turn:(selected.turn+.5)%4});refresh();
  });
  const together=tool(contextual,'+ Grup',()=>{
    if(group.has(selected.id))group.delete(selected.id);else group.add(selected.id);
    refresh();status.textContent='Tambahkan perabot lain, lalu seret salah satu anggota grup.';
  });
  const duplicate=tool(contextual,'Duplikat',()=>{if(selected.sku)shop.duplicate(selected.sku)});
  const fine=document.createElement('span');contextual.append(fine);
  for(const [key,dir,label] of [['offset',-1,'← 1 cm'],['offset',1,'1 cm →'],['inset',-1,'↑ 1 cm'],['inset',1,'↓ 1 cm']] as const) tool(fine,label,()=>{
    const pose={...selected,[key]:(selected[key]??0)+dir};
    const why=placementError(pose,layout.items,layout.house);
    if(why){status.textContent=why;return}
    record(layout.snapshot());layout.move(selected,pose);refresh();
  });
  const shutter=document.createElement('div');shutter.className='interior-photo';ui.append(shutter);
  function togglePhoto(){
    closePanels();photoMode=!photoMode;photoView(photoMode?'Masuk':'Keluar');ui.classList.toggle('photo-mode',photoMode);
    hasSelection=false;refresh();
  }
  tool(options,'Mode foto',togglePhoto);
  for(const mode of ['Lebar','Rendah','Detail'] as const)tool(shutter,mode,()=>photoView(mode));
  tool(shutter,'↶',()=>turn(-1));tool(shutter,'↷',()=>turn(1));
  tool(shutter,'Simpan foto',()=>{
    renderer.render(scene,camera);
    const link=document.createElement('a');link.download='Rumah-Juragan-'+day+'.jpg';
    link.href=renderer.domElement.toDataURL('image/jpeg',.94);link.click();
  });
  tool(shutter,'Selesai',togglePhoto);
  styles.onclick=()=>studio.open('Tema');
  dye.onclick=()=>studio.open('Warna');
  designs.onclick=()=>studio.open('Desain');
  album.onclick=()=>studio.open('Album');
  tasks.onclick=()=>studio.open('Tantangan');
  focus.onclick=()=>{closePanels();focusItem(selected.x,selected.z)};
  visit.onclick=()=>{closePanels();requestExit('visit')};
  iso.onclick = () => view(false);
  plan.onclick = () => view(true);
  leftView.onclick = () => turn(-1);
  rightView.onclick = () => turn(1);
  ui.addEventListener('pointerdown', e => {
    if(photoMode){if(e.target===ui)startPan();return}
    if(studio.visible){if(e.target===ui)studio.hide();return}
    effect.stop();
    if (!prompt.hidden || !shop.panel.hidden || e.target !== ui || pointerId !== -1 || e.button !== 0) return;
    if (ui.classList.contains('decor-panel-open')) { closePanels(); return; }
    project(e);
    if(builder.active) {builder.begin(e.pointerId,point);return}
    if (!placeNext) {
      const p = pick(ray);
      if (trial && p !== selected) {
        if(!p || !trials.some(t=>t.id===p.id)) return startPan();
        choose(p,true);
      }
      if (!p) {
        if (!placementError(selected, layout.items, layout.house)) {
          hasSelection = false;
          refresh();
        }
        closePanels();
        return startPan();
      }
      const wasPlan = overhead;
      if (!trial) choose(p,true);
      if (selected !== p || (p.mount && p.mount !== 'floor' && (p.mount !== 'wall' || wasPlan))) return;
    }
    if (selected.mount === 'wall') {
      dragWall = wallDrag(layout,room.group.position,ray.ray,selected,placeNext);
      if (!dragWall) {
        status.textContent = 'Ketuk sisi tembok yang terlihat di mode 3D';
        return;
      }
      effect.stop();
    }
    pointerId = e.pointerId;
    ui.setPointerCapture(pointerId);
    contextual.hidden = true;
    dx = placeNext ? 0 : selected.x - point.x;
    dz = placeNext ? 0 : selected.z - point.z;
    if (placeNext) {
      placeNext = false;
      refresh();
      drag();
    }
  }, { signal });
  ui.addEventListener('pointermove', e => {
    if(builder.active) {project(e);builder.move(e.pointerId,point);return}
    if (e.pointerId !== pointerId) return;
    project(e);
    drag();
  }, { signal });
  ui.addEventListener('pointerup',e=>{
    if(builder.active && e.target===ui) {project(e);builder.end(e.pointerId,point)}
  },{signal});
  ui.addEventListener('pointercancel',()=>builder.interrupted(),{signal});
  ui.addEventListener('lostpointercapture', e => {
    if (e.pointerId === pointerId) stopDrag();
  }, { signal });
  furnitureCatalog.bind(id => choose(layout.get(id)), install, install,()=>beginBuild('wall'));
  function install(id: OwnedId | PartitionKind) {
    stopDrag();
    if (layoutError(layout.items, layout.house)) {
      status.textContent = 'Selesaikan posisi merah terlebih dahulu.';
      status.classList.add('decor-error');
      return;
    }
    const previous = layout.snapshot();
    const p = isOwnedId(id) ? layout.install(id) : layout.installPartition(id);
    if (!p) {
      if (!isOwnedId(id) && layout.partitions.length >= PARTITION_LIMIT) {
        status.textContent = `Maksimal ${PARTITION_LIMIT} partisi. Bongkar satu dulu.`;
        status.classList.add('decor-error');
        return;
      }
      const entry = layout.warehouse.find(q=>q.id===id);
      const kind = entry && OWNER_FURNITURE_CATALOG[entry.sku].mount;
      status.textContent = kind === 'surface' ? 'Perlu ruang kosong di meja, nakas atau rak.' :
        kind === 'wall' || kind === 'window' ? 'Belum ada tempat di dinding atau jendela.' :
        'Belum ada ruang yang cukup. Geser perabot atau perluas rumah.';
      status.classList.add('decor-error');
      return;
    }
    record(previous);
    selected = p;
    if (p.anchor) view(false, p.anchor);
    hasSelection = true;
    closePanels();
    placeNext = isPartitionId(p.id);
    room.applyLook(life.look);
    effect.start(p);
    refreshItems();
    refresh();
  }
  store.onclick = () => {
    stopDrag();
    if (trial || (!isOwnedId(selected.id) && !isPartitionId(selected.id))) return;
    record(layout.snapshot());
    group.delete(selected.id);
    layout.store(selected.id);
    if(isPartitionId(selected.id)) {
      delete life.look.colors[selected.id];
      delete life.look.sides?.[selected.id+'+'];
      delete life.look.sides?.[selected.id+'-'];
      room.applyLook(life.look);
    }
    selected = layout.get('bed');
    hasSelection = false;
    placeNext = false;
    refreshItems();
    refresh();
  };
  rotate.onclick = () => {
    stopDrag();
    record(layout.snapshot());
    layout.move(selected, { x: selected.x, z: selected.z, turn: (selected.turn + 1) % 4 });
    if(isPartitionId(selected.id)) room.applyLook(life.look);
    refresh();
  };
  move.onclick = () => {
    stopDrag();
    if (selected.mount && selected.mount !== 'floor') {
      const previous = layout.snapshot();
      if (layout.cycleMount(selected)) { record(previous); view(false, selected.anchor); }
      else { status.textContent = 'Tidak ada titik lain yang kosong dan sesuai.'; }
      return;
    }
  };
  place.onclick = () => {
    stopDrag();
    closePanels();
    if (overhead && selected.mount === 'wall') view(false,selected.anchor);
    placeNext = !placeNext;
    refresh();
  };
  reset.onclick = () => {
    closePanels();
    placeNext = false;
    stopDrag();
    record(layout.snapshot());
    group.clear();
    layout.restore({});
    life.look=readLook();room.applyLook(life.look);
    selected = layout.get('bed');
    hasSelection = false;
    refreshItems();
    refresh();
    status.textContent = 'Posisi awal dipulihkan; barang belanja kembali ke gudang. Simpan untuk menerapkan.';
  };
  function close(commit: boolean, next?: 'renovate' | 'visit' | 'tenant') {
    if (closed) return;
    stopDrag();
    if (commit) {
      if (trial) return;
      const error = layoutError(layout.items, layout.house);
      if (error) {
        status.textContent = error;
        status.classList.add('decor-error');
        return;
      }
    } else {
      layout.restore(before);
      if(room.lampEnabled!==initialLamp)room.toggleLamp();
      room.applyLook(initialLook);
    }
    effect.stop();
    closed = true;
    resizeObserver.disconnect();
    listeners.abort();
    ui.remove();
    document.body.classList.remove('decor-open');
    builder.dispose();
    guides.dispose();
    if(commit) {
      const pose=layout.snapshot();
      if(firstPhoto && (JSON.stringify(before)!==JSON.stringify(pose)||JSON.stringify(initialLook)!==JSON.stringify(life.look))){
        const after=photo();
        if(after){life.album.unshift({day,before:firstPhoto,after});life.album.length=Math.min(3,life.album.length)}
      }
      const change=decorChange(before,pose,initialLook,life.look,layout.inventory.items);
      if(change)life.lastChange=change;
      const stats=roomStats(pose,life.look,layout.inventory);
      const reward=awardDecor(life,stats);
      for(const id of studio.pending){
        if(claimGift(host.wallet,life,pose,id,!!host.tenantName)){
          layout.savedInventory=host.wallet.ownerFurniture;
          layout.inventory=readOwnerFurniture(layout.savedInventory);
          host.collectionPrize?.(OWNER_FURNITURE_CATALOG[id].name);
        }
      }
      if(studio.entered && awardContest(host.wallet,life,stats)){
        layout.savedInventory=host.wallet.ownerFurniture;
        layout.inventory=readOwnerFurniture(layout.savedInventory);
        host.prize?.();
      }
      if(designerPrize(host.wallet,life)){
        layout.savedInventory=host.wallet.ownerFurniture;
        layout.inventory=readOwnerFurniture(layout.savedInventory);
        host.collectionPrize?.('Trofi Master Interior');
      }
      if(reward>0){host.wallet.money+=reward;host.reward?.(reward)}
      host.wallet.ownerLife=life;
      room.savedLook=life.look;
    }
    player.visible = wasVisible;
    scene.fog = oldFog;
    room.setEditing(false);
    room.group.updateMatrixWorld(true);
    renderer.shadowMap.needsUpdate = true;
    finish(commit ? layout.snapshot() : undefined, next);
  }
  function syncStock() {
    layout.savedInventory = host.wallet.ownerFurniture;
    layout.inventory = readOwnerFurniture(layout.savedInventory);
    refreshItems();
  }
  function studioMenu(body:HTMLElement,done:()=>void){
    const level=rank(life);
    const note=document.createElement('span');
    note.className='ds-rank';
    note.textContent=level.label+' · '+level.points+' poin · '+(life.trophy?'Trofi diterima':'6 poin untuk trofi. Selesaikan tantangan, koleksi, dan lomba.');
    body.append(note);
    tool(body,'Simpan grup ('+group.size+')',()=>{
      if(group.size<2){note.textContent='Pilih minimal dua perabot lewat + Grup.';return}
      const error=layoutError(layout.items,layout.house);
      if(error){note.textContent=error;return}
      const saved=groupPose(layout.snapshot(),group);
      if(Object.keys(saved).length<2){note.textContent='Pilih ulang grup.';return}
      life.groups=[saved,...life.groups??[]].slice(0,3);
      groupChanged=true;done();status.textContent='Preset dibuat. Simpan dekor untuk menyimpan tiga preset terakhir.';
    });
    life.groups?.forEach((saved,i)=>tool(body,'Pakai grup '+(i+1)+' · '+Object.keys(saved).length,()=>{
      const members=layout.items.filter(p=>saved[p.id]&&(!p.mount||p.mount==='floor')&&!isPartitionId(p.id));
      if(members.length!==Object.keys(saved).length){note.textContent='Pasang lagi semua anggota grup dari gudang.';return}
      const previous=layout.snapshot();
      for(const item of members)layout.move(item,saved[item.id]!);
      const error=layoutError(layout.items,layout.house);
      if(error){
        for(const item of members)layout.move(item,previous[item.id]!);
        note.textContent=error;return;
      }
      record(previous);group.clear();members.forEach(p=>group.add(p.id));
      selected=members[0];hasSelection=true;done();refreshItems();refresh();
    }));
  }
  const shop=createDecorShop(ui,layout,host,studioMenu,room.catalogAssets,signal,favorites,prepare,
    item=>install(item.id),syncStock,install);
  async function prepare(list:FurnitureSku[],current:()=>boolean,append=false){
    const invalid = layoutError(layout.items, layout.house);
    if (invalid) return invalid;
    if(!list.length || trials.length+list.length>OWNER_FURNITURE_LIMIT) return 'Keranjang penuh.';
    for(const sku of new Set(list)) if (!isWeekly(sku) && !isRoomSku(sku) && !roomSku(sku)) {
      if (!room.catalogAssets) return 'Model tidak tersedia.';
      await room.catalogAssets.ensure(sku);
      if (!room.catalogAssets.has(sku)) return 'Model belum bisa dimuat.';
    }
    if (!current() || (trial&&!append)) return '';
    const start=trials.length;
    group.clear();
    list.sort((a,b)=>Number(OWNER_FURNITURE_CATALOG[a].mount==='surface')-Number(OWNER_FURNITURE_CATALOG[b].mount==='surface'));
    for(const sku of list) {
    const p = layout.preview(sku,trials.length,list.length===1);
    if (!p || !isOwnedId(p.id)) {
      for(const previous of trials.splice(start).reverse())layout.store(previous.id);
      const kind = OWNER_FURNITURE_CATALOG[sku].mount;
      return kind === 'surface' ? 'Perlu ruang kosong di meja, nakas atau rak.' :
        kind === 'floor' ? 'Belum ada ruang kosong yang cukup.' : 'Titik pemasangan tidak tersedia.';
    }
    trials.push({id:p.id,sku});
    }
    trial=trials[0];
    const p=layout.get(trials[start].id);
    room.applyLook(life.look);
    selected = p;
    hasSelection = true;
    placeNext = false;
    effect.start(p);
    ui.classList.add('decor-trying');
    title.textContent = trials.length>1?'Coba '+cartLabel():'Mode coba';
    cancel.setAttribute('aria-label', 'Kembali ke toko');
    wallet.textContent = formatRp(host.wallet.money);
    refreshItems();
    view(p.anchor ? false : overhead, p.anchor);
    return '';
  }
  function openShop() {
    if (trial) return;
    stopDrag();
    closePanels();
    placeNext = false;
    refresh();
    shop.open();
  }
  function discardTrial() {
    if (!trial) return;
    stopDrag();
    for(const p of trials.reverse()) layout.store(p.id);
    trials.length=0;
    trial = undefined;
    selected = layout.get('bed');
    hasSelection = placeNext = false;
    ui.classList.remove('decor-trying');
    title.textContent = 'Dekor Rumah';
    cancel.setAttribute('aria-label', 'Batal');
    refreshItems();
    openShop();
  }
  shopButton.onclick = openShop;
  abort.onclick = discardTrial;
  let exit:'visit'|'tenant'|'renovate'='renovate';
  renovate.onclick = () => requestExit('renovate');
  function requestExit(next:'visit'|'tenant'|'renovate') {
    exit=next;
    if (closed || trial || !shop.panel.hidden || !prompt.hidden) return;
    stopDrag();
    closePanels();
    const changed = groupChanged || JSON.stringify(favorites)!==JSON.stringify(host.wallet.ownerLife?.wishlist??[]) || studio.pending.size>0 || studio.entered || studio.slotChanged || JSON.stringify(life.look)!==JSON.stringify(initialLook) || layout.items.length !== Object.keys(before).length || layout.items.some(p => {
      const old = before[p.id];
      return !old || old.x !== p.x || old.z !== p.z || old.turn !== p.turn || old.anchor !== p.anchor || old.span !== p.span || (old.inset??0)!==(p.inset??0) || (old.offset??0)!==(p.offset??0);
    });
    if (!changed) return close(next!=='renovate',next);
    const error = layoutError(layout.items, layout.house);
    if (error) {
      status.textContent = error;
      status.classList.add('decor-error');
      return;
    }
    summary.textContent = next==='tenant'?'Simpan dan undang penghuni?':next==='visit'?'Simpan dekor dan undang Pak RT?':'Simpan dekor sebelum renovasi?';
    info.textContent = next==='tenant'?'Satu penghuni akan mampir ke rumahmu.':next==='visit'?'Pak RT Hendra akan mampir melihat rumahmu.':'Biaya renovasi baru dikenakan setelah kamu memilih dan menyetujui upgrade.';
    accept.textContent = 'Simpan & lanjut';
    prompt.hidden = false;
    reject.focus();
  };
  buy.onclick = () => {
    if (!trial || buy.disabled) return;
    info.textContent = 'Posisi baru dan perubahan dekor akan disimpan.';
    accept.textContent = 'Konfirmasi';
    summary.textContent = 'Beli ' + cartLabel() + ' seharga ' +
      formatRp(total()) + '?';
    prompt.hidden = false;
    reject.focus();
  };
  reject.onclick = () => { prompt.hidden = true; };
  accept.onclick = () => {
    if (prompt.hidden || closed) return;
    prompt.hidden = true;
    if (!trial) return close(true, exit);
    const result = buyCart(host.wallet, trials, layout.snapshot(), layout.items, layout.house);
    if (!result.ok) {
      status.textContent = result.reason;
      status.classList.add('decor-error');
      return;
    }
    trial = undefined;
    layout.saved = host.wallet.ownerDecor;
    syncStock();
    host.traded(result.name, -result.amount, true);
    close(true);
  };
  function back() {
    if(photoMode){togglePhoto();return}
    if(builder.active)builder.stop();
    else if(studio.visible)studio.hide();
    else if (!prompt.hidden) prompt.hidden = true;
    else if (trial) discardTrial();
    else if (!shop.panel.hidden) shop.back();
    else close(false);
  }
  cancel.onclick = back;
  save.onclick = () => close(true);
  window.addEventListener('keydown', e => {
    e.stopImmediatePropagation();
    if (e.key === 'Escape') back();
    if (!prompt.hidden && e.key === 'Tab') {
      e.preventDefault();
      (document.activeElement === accept ? reject : accept).focus();
    }
  }, { capture: true, signal });
  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(renderer.domElement);
  window.addEventListener('resize', resize, { signal });
  window.addEventListener('focus', resize, { signal });
  renderer.domElement.addEventListener('webglcontextrestored', resize, { signal });
  view(false);
  if (host.startInShop) openShop();
  return {
    render() {
      if (!effect.tick() && !dirty) return;
      renderer.render(scene, camera);
      dirty = false;
    },
    back,
    cancel: () => close(false),
  };
}
