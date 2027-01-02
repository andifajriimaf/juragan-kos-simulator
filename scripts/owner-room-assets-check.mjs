// Run: node scripts/owner-room-assets-check.mjs
// Actual GLB parsing, scene geometry and interaction checks; no WebGL context needed.
import { createServer } from 'vite';
import { Box3, Vector3, Mesh, MeshStandardMaterial, InstancedMesh } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
// Cost of the visible room in one unculled pass, excluding shadows and HUD.
function roomBudget(root) {
  let draws = 0, triangles = 0;
  root.traverseVisible(mesh => {
    if (!mesh.isMesh) return;
    draws += Array.isArray(mesh.material) ? mesh.geometry.groups.length : 1;
    const vertices = mesh.geometry.index ?? mesh.geometry.attributes.position;
    triangles += vertices.count / 3 * (mesh.isInstancedMesh ? mesh.count : 1);
  });
  return { draws, triangles };
}
const nop = () => {};
globalThis.document = {
  createElement(type) {
    if (type !== 'canvas') throw new Error(type);
    const canvas = { width: 0, height: 0 };
    const ctx = new Proxy({
      canvas,
      createLinearGradient: () => ({ addColorStop: nop }),
      createRadialGradient: () => ({ addColorStop: nop }),
      measureText: () => ({ width: 10 }),
    }, { get: (t, p) => p in t ? t[p] : nop });
    canvas.getContext = () => ctx;
    return canvas;
  },
};
const vite = await createServer({ configFile: false, server: { middlewareMode: true, hmr: false, watch: null }, appType: 'custom' });
try {
  const { OwnerRoomScene } = await vite.ssrLoadModule('/src/world/ownerRoomScene.ts');
  const { OwnerRoomAssets, OWNER_ASSET_IDS } = await vite.ssrLoadModule('/src/world/ownerRoomAssets.ts');
  const { disposeObject3D } = await vite.ssrLoadModule('/src/world/disposeObject.ts');
  const { placementError, accessError } = await vite.ssrLoadModule('/src/game/core/ownerDecor.ts');
  const loader = new GLTFLoader();
  const load = async id => {
    const bytes = await fs.readFile(new URL('../public/models/props/owner-room-level1/' + id + '.glb', import.meta.url));
    return (await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '')).scene;
  };
  const requests = [];
  const assets = new OwnerRoomAssets(id => { requests.push(id); return load(id); });
  await assets.load();
  assert.equal(requests.length, 22);
  assert.ok(!assets.has('hamper'));
  const lazy = new OwnerRoomScene(undefined, assets);
  const inventory = { nextId: 4, items: [1, 2, 3].map(n => ({ id: 'owned-' + n, sku: 'hamper' })) };
  lazy.layout.load({}, inventory);
  lazy.setEditing(true);
  const firstLazy = lazy.layout.install('owned-1');
  const removed = lazy.layout.install('owned-2');
  assert.ok(firstLazy && removed);
  lazy.layout.store('owned-2');
  const pose = lazy.layout.snapshot();
  const restoredLazy = new OwnerRoomScene(undefined, assets);
  restoredLazy.layout.load(pose, inventory);
  await assets.ensure('hamper');
  assert.equal(requests.filter(id => id === 'hamper').length, 1);
  assert.ok(firstLazy.root.getObjectByName('cozy_hamper'));
  assert.ok(!removed.root.getObjectByName('cozy_hamper'));
  assert.ok(restoredLazy.layout.get('owned-1').root.getObjectByName('cozy_hamper'));
  assert.deepEqual(restoredLazy.layout.snapshot(), pose);
  disposeObject3D(lazy.group);
  disposeObject3D(restoredLazy.group);
  await Promise.all(OWNER_ASSET_IDS.map(id => assets.ensure(id)));
  assert.ok(assets.ready);
  assert.equal(OWNER_ASSET_IDS.length, 36);
  const lounge = new OwnerRoomScene(undefined, assets);
  const tvInventory = { nextId: 3, items: [{ id: 'owned-1', sku: 'desk' }, { id: 'owned-2', sku: 'tv' }] };
  const layout = lounge.layout;
  layout.load({}, tvInventory);
  assert.ok(layout.install('owned-1'));
  const before = layout.snapshot();
  layout.load({ ...before, 'owned-2': { ...before['owned-1'], anchor: 'owned-1' } }, tvInventory);
  const tv = layout.get('owned-2');
  assert.ok(tv?.collider && tv.mount === 'floor' && !tv.anchor);
  assert.deepEqual(layout.snapshot()['owned-1'], before['owned-1']);
  assert.ok(!placementError(tv, layout.items, layout.house) && !accessError(layout.items, layout.house));
  const budget = roomBudget(tv.root);
  assert.ok(budget.draws === 1 && budget.triangles > 0 && budget.triangles <= 1200);
  const savedTV = layout.snapshot();
  layout.load(savedTV, tvInventory);
  assert.deepEqual(layout.snapshot(), savedTV);
  disposeObject3D(lounge.group);
  for (const id of ['radio', 'fan', 'wall_clock', 'curtains', 'plant', 'succulent']) {
    const model = assets.create(id);
    const { triangles } = roomBudget(model);
    assert.ok(triangles > 0 && triangles <= 1700, id);
    disposeObject3D(model);
  }
  const room = new OwnerRoomScene(undefined, assets);
  room.group.updateMatrixWorld(true);
  for (const id of OWNER_ASSET_IDS) {
    assert.ok(assets.has(id), id + ' loaded');
    // All 36 models load; only the original 22 belong to the starter room.
    if (!['bed','desk','chair','wardrobe','rug','plant','succulent','ledger','desk_lamp','wall_clock','calendar','family_photo','coat_hooks','window','curtains','books','doormat','pendant_light','wall_switch','door','floor_wood','wall_panel'].includes(id)) continue;
    const name = ['floor_wood', 'wall_panel'].includes(id) ? 'cozy_' + id + '_tiles' : 'cozy_' + id;
    const model = room.group.getObjectByName(name);
    assert.ok(model, id + ' placed');
    assert.ok(new Box3().setFromObject(model).getSize(new Vector3()).length() > 0, id + ' has geometry');
  }
  assert.equal(room.layout.items.filter(p => p.mount !== 'wall').length, 6);
  assert.equal(room.layout.items.filter(p => p.mount === 'wall').length, 5);
  assert.equal(room.getInteractables().length, 4);
  assert.deepEqual(room.getInteractables().map(o => o.userData.interactable.id), [
    'owner_room_exit_door', 'owner_room_light_switch', 'owner_room_bed', 'owner_room_desk'
  ]);
  for (const root of room.getInteractables()) root.traverse(obj => {
    assert.equal(obj.userData.interactable.id, root.userData.interactable.id, 'interaction tag propagated');
  });
  for (const item of room.layout.items) {
    assert.equal(placementError(item, room.layout.items, 1), '', item.id + ' default placement');
  }
  assert.equal(accessError(room.layout.items, 1), '', 'walk paths');
  const floor = room.group.getObjectByName('cozy_floor_wood_tiles');
  const tileMeshes = floor.children.filter(o => o instanceof InstancedMesh);
  assert.ok(tileMeshes.length > 0 && tileMeshes.every(m => m.count === 48));
  let bulb;
  room.group.getObjectByName('cozy_pendant_light').traverse(o => {
    if (o instanceof Mesh && o.material instanceof MeshStandardMaterial && o.material.name === 'Pillow linen') bulb = o.material;
  });
  assert.ok(bulb);
  assert.equal(room.toggleLamp(), false); assert.ok(bulb.emissiveIntensity < 0.1);
  assert.equal(room.toggleLamp(), true); assert.ok(bulb.emissiveIntensity > 1);
  const old = room.layout.snapshot();
  const bed = room.layout.get('bed');
  const oldCollider = { ...bed.collider };
  room.setEditing(true);
  room.layout.move(bed, { x: -1.7, z: -.8, turn: 1 });
  assert.notDeepEqual(bed.collider, oldCollider);
  assert.ok(bed.root.getObjectByName('cozy_bed'));
  room.layout.restore(old);
  room.setEditing(false);
  assert.deepEqual(room.layout.snapshot(), old);
  assert.deepEqual(bed.collider, oldCollider);
  const wardrobe = room.layout.get('wardrobe');
  // The original decor footprint is narrow X and long Z; rotate the GLB inside the root.
  const size = new Box3().setFromObject(wardrobe.root).getSize(new Vector3());
  assert.ok(size.x <= .65 && size.z <= 1.23, 'wardrobe collider dimensions');
  // Purchased pieces stay in storage until placed; unique IDs persist across room rebuilds.
  const { buyOwnerFurniture } = await vite.ssrLoadModule('/src/game/core/ownerFurniture.ts');
  const wallet = { money: 1_000_000, ownerDecor: room.layout.snapshot() };
  assert.ok(buyOwnerFurniture(wallet, 'plant').ok);
  assert.ok(buyOwnerFurniture(wallet, 'plant').ok);
  assert.ok(buyOwnerFurniture(wallet, 'rug').ok);
  room.layout.load(wallet.ownerDecor, wallet.ownerFurniture);
  room.setEditing(true);
  assert.equal(room.layout.warehouse.length, 3);
  const beforeInstall = room.layout.snapshot();
  const first = room.layout.install('owned-1');
  assert.ok(first && first.collider && first.root.getObjectByName('cozy_plant'), 'purchased GLB installed');
  const second = room.layout.install('owned-2');
  assert.ok(second && second.root !== first.root, 'separate instances');
  assert.equal(room.layout.warehouse.length, 1);
  assert.equal(accessError(room.layout.items, 1), '');
  const placed = room.layout.snapshot();
  room.layout.store('owned-1');
  assert.equal(room.layout.warehouse.length, 2);
  assert.ok(!room.layout.colliders.includes(first.collider), 'stored collider removed');
  room.layout.restore(placed);
  assert.equal(room.layout.warehouse.length, 1);
  room.layout.restore(beforeInstall);
  assert.equal(room.layout.warehouse.length, 3, 'cancel restores warehouse');
  const reloaded = new OwnerRoomScene(undefined, assets);
  reloaded.layout.load(placed, wallet.ownerFurniture);
  assert.equal(reloaded.layout.warehouse.length, 1);
  assert.deepEqual(reloaded.layout.snapshot(), placed);
  disposeObject3D(reloaded.group);

  // Independent saves can reuse an ID for completely different models.
  const slots = new OwnerRoomScene(undefined, assets);
  const slotPose = { ...slots.layout.snapshot(), 'owned-1': { x: 1.1, z: 0, turn: 0 } };
  const baseColliders = slots.colliders.length;
  for (const sku of ['chair', 'wardrobe', 'chair']) {
    const previous = slots.layout.items.find(p => p.id === 'owned-1');
    slots.layout.load(slotPose, { nextId: 2, items: [{ id: 'owned-1', sku }] });
    const item = slots.layout.get('owned-1');
    assert.ok(item.root.getObjectByName('cozy_' + sku), 'loaded model for ' + sku);
    assert.equal(slots.colliders.length, baseColliders + 1);
    assert.ok(!slots.colliders.includes(previous?.collider), 'old collider removed');
    assert.ok(Math.abs(item.collider.maxZ - item.collider.minZ - (sku === 'chair' ? 0.46 : 1.22)) < 1e-6);
  }
  disposeObject3D(slots.group);

  // The new cabinet blocks the wake spot without overlapping the rotated bed.
  const custom = { ...beforeInstall, bed: { x: 0, z: -0.6, turn: 2 }, plant: { x: -2, z: 1.8, turn: 0 } };
  const upgraded = new OwnerRoomScene({ ...room.progress, storage: 2 }, assets);
  upgraded.layout.load(custom);
  const afterUpgrade = upgraded.layout.snapshot();
  for (const [id, pose] of Object.entries(custom)) assert.deepEqual(afterUpgrade[id], pose, id);
  assert.equal(accessError(upgraded.layout.items, 1), '');
  assert.ok(upgraded.layout.items.every(p => !placementError(p, upgraded.layout.items, 1)));
  upgraded.layout.load(afterUpgrade);
  assert.deepEqual(upgraded.layout.snapshot(), afterUpgrade);
  disposeObject3D(upgraded.group);

  // Previously accepted layouts must remain editable without losing furniture.
  const legacy = new OwnerRoomScene({ ...room.progress, house: 2 }, assets);
  const blocked = legacy.layout.snapshot();
  // The extended rear wall leaves a detour behind the first three wardrobes.
  const items = [-1.7, -0.1, 1.5, -3.25, -4.8].map((z, i) => {
    const id = 'owned-' + (i + 1);
    blocked[id] = { x: 3.2, z, turn: 0 };
    return { id, sku: 'wardrobe' };
  });
  legacy.layout.load(blocked, { nextId: 6, items });
  assert.deepEqual(legacy.layout.snapshot(), blocked);
  assert.match(accessError(legacy.layout.items, 2), /ruang tambahan/);
  const legacyUpgrade = new OwnerRoomScene({ ...legacy.progress, storage: 2 }, assets);
  legacyUpgrade.layout.load(blocked, { nextId: 6, items });
  assert.equal(legacyUpgrade.layout.warehouse.length, 0);
  for (const { id } of items) assert.deepEqual(legacyUpgrade.layout.snapshot()[id], blocked[id]);
  disposeObject3D(legacyUpgrade.group);
  legacy.setEditing(true);
  legacy.layout.store('owned-3');
  assert.equal(accessError(legacy.layout.items, 2), '');
  disposeObject3D(legacy.group);
  // Every catalogue model is parsed and normalized to its collision surface.
  const { OWNER_FURNITURE_CATALOG, isWeekly, isRoomSku } = await vite.ssrLoadModule('/src/game/core/ownerFurniture.ts');
  const { createCatalogModel } = await vite.ssrLoadModule('/src/world/ownerCatalogModels.ts');
  const { roomSku } = await vite.ssrLoadModule('/src/game/core/ownerRoomProducts.ts');
  assert.equal(Object.keys(OWNER_FURNITURE_CATALOG).length,111);
  for (const [sku,spec] of Object.entries(OWNER_FURNITURE_CATALOG)) {
    if(isWeekly(sku)) continue;
    const model = createCatalogModel(sku,assets);
    if(['fan','ceilingFan','aquarium','linen','floral','sheer','curtains'].includes(sku)){
      let animated=false;
      model.traverse(mesh=>{if(Object.hasOwn(mesh,'onBeforeRender'))animated=true});
      assert.ok(animated,sku+' visible-only motion');
    }
    assert.ok(roomBudget(model).triangles <= 4000, sku + ' shop budget');
    if(!roomSku(sku) && !isRoomSku(sku)) assert.ok(model.getObjectByName('cozy_'+sku),sku+' actual GLB');
    const b = new Box3().setFromObject(model), size=b.getSize(new Vector3());
    assert.ok(Math.abs(size.x-spec.width)<.001 && Math.abs(size.y-spec.height)<.001 && Math.abs(size.z-spec.depth)<.001,sku+' footprint');
    assert.ok(Math.abs(b.min.y)<.001,sku+' pivot');
    disposeObject3D(model);
  }
  // Surface, wall, window: install, follow parent, restore, store, no orphan.
  const { kits } = await vite.ssrLoadModule('/src/game/core/decorFestival.ts');
  const { showcases } = await vite.ssrLoadModule('/src/game/core/ownerCollections.ts');
  const { layoutError: kitError } = await vite.ssrLoadModule('/src/game/core/ownerDecorTrade.ts');
  for (const house of [1,2,3,4]) {
    const studio = new OwnerRoomScene({...room.progress,house},assets);
    studio.setEditing(true);
    const layout=studio.layout;
    const initial=layout.snapshot();
    for(const [name,kit] of Object.entries({...kits,...showcases,beranda:['porchSeat','gardenLight','palm'],kopi:['island','brewer','cups'],mandi:['tub','screenGlass'],plafon:['ceilingFan','chandelier','ivy'],rak:['wall_shelf','cactus','fruit'],pajangan:['writingDesk','aquarium','coralLamp','jadePot'],lampu:['gardenLight','gardenLight'],komputer:['writingDesk','monitor'],hariRaya:['ketupatMat','pineMat'],festival:['crescentMat','fireworkMat','championSeat']})) {
      const trial=[];
      for(const sku of kit) {
        const item=layout.preview(sku,trial.length,false);
        assert.ok(item,'Lv'+house+' '+name+' '+sku);
        trial.push(item);
      }
      assert.equal(kitError(layout.items,house),'','Lv'+house+' '+name);
      if(name==='lampu'){
        const [a,b]=trial;
        studio.applyLook({wall:0,floor:0,lamp:3,colors:{},lamps:{[a.id]:[1,0],[b.id]:[4,1]}});
        assert.equal(a.root.children[0].material.emissiveIntensity,0);
        assert.ok(b.root.children[0].material.emissiveIntensity>0);
      }
      if(name==='komputer'){
        const [desk,monitor]=trial;
        assert.equal(monitor.anchor,desk.id);
        assert.equal(monitor.collider,undefined);
        studio.setEditing(false);
        assert.ok(layout.indoorTargets.includes(monitor.root));
        studio.setEditing(true);
      }
      if(name==='plafon'){
        const lamp=trial[1];
        const mat=lamp.root.children[0].material;
        studio.applyLook({wall:0,floor:0,lamp:0,colors:{},automatic:true,lamps:{[lamp.id]:[3,3]}});
        studio.setLampForHour(12);
        assert.equal(mat.emissiveIntensity,0);
        studio.setLampForHour(18);
        assert.ok(mat.emissiveIntensity>1);
        assert.equal(mat.emissive.getHex(),0xec7985);
        studio.setLampForHour(7);
        assert.equal(mat.emissiveIntensity,0);
      }
      for(const item of trial.reverse()) layout.store(item.id);
      assert.deepEqual(layout.snapshot(),initial);
    }
    disposeObject3D(studio.group);
  }
  const mountedRoom = new OwnerRoomScene(undefined,assets);
  const mountWallet = { money: 10_000_000, ownerDecor: mountedRoom.layout.snapshot() };
  for (const sku of ['desk','nightstand','laptop','radio','wall_clock','painting','curtains']) assert.ok(buyOwnerFurniture(mountWallet,sku).ok);
  mountedRoom.layout.load(mountWallet.ownerDecor,mountWallet.ownerFurniture);
  mountedRoom.setEditing(true);
  const ml = mountedRoom.layout;
  assert.equal(ml.install('owned-3'),undefined,'no tabletop before placing support');
  const deskExtra = ml.install('owned-1'); assert.ok(deskExtra,'extra desk');
  const laptop = ml.install('owned-3'); assert.ok(laptop,'laptop placement');
  assert.equal(laptop.anchor,deskExtra.id);
  assert.equal(laptop.root.position.y,deskExtra.top);
  assert.equal(laptop.collider,undefined);
  const oldPos = {x:deskExtra.x,z:deskExtra.z,turn:deskExtra.turn};
  ml.move(deskExtra,{...oldPos,turn:(oldPos.turn+1)%4});
  assert.equal(laptop.turn,deskExtra.turn);
  ml.move(deskExtra,oldPos);
  const clockExtra = ml.install('owned-5'); assert.ok(clockExtra,'clock slot');
  const priorAnchor = clockExtra.anchor;
  assert.ok(ml.cycleMount(clockExtra),'cycle wall slot');
  assert.notEqual(clockExtra.anchor,priorAnchor);
  assert.ok(ml.install('owned-6'),'painting slot');
  const curtain = ml.install('owned-7'); assert.ok(curtain,'window slot');
  assert.equal(curtain.anchor,'window');
  const cotton = root => {
    let color;
    root.traverse(o => {
      if (o.isMesh && o.material.name === 'Ivory cotton') color = o.material.color.getHex();
    });
    return color;
  };
  assert.equal(cotton(curtain.root), 0x9aaf79);
  assert.notEqual(cotton(mountedRoom.group.getObjectByName('owner-original-curtains')), 0x9aaf79);
  assert.equal(mountedRoom.group.getObjectByName('owner-original-curtains').visible,false);
  const saved = ml.snapshot();
  assert.equal(saved['owned-3'].anchor,deskExtra.id);
  assert.equal(saved['owned-7'].anchor,'window');
  ml.store('owned-7');
  assert.equal(mountedRoom.group.getObjectByName('owner-original-curtains').visible,true);
  ml.store(deskExtra.id);
  assert.ok(ml.warehouse.some(q=>q.id==='owned-3'),'support and laptop returned');
  ml.restore(saved);
  assert.equal(ml.get('owned-3').anchor,'owned-1');
  const restored = new OwnerRoomScene(undefined,assets);
  restored.layout.load(saved,mountWallet.ownerFurniture);
  assert.deepEqual(restored.layout.snapshot(),saved);
  assert.equal(restored.layout.get('owned-7').root.position.y,1.04);
  disposeObject3D(restored.group);
  disposeObject3D(mountedRoom.group);
  disposeObject3D(room.group);
  for (let tier = 1; tier <= 4; tier++) {
    const progress = { house: tier, bed: tier, desk: tier, storage: tier, lounge: tier };
    const rebuilt = new OwnerRoomScene(progress, assets);
    rebuilt.group.visible = true;
    const { draws, triangles } = roomBudget(rebuilt.group);
    console.log('Lv' + tier, draws, 'draws,', triangles, 'triangles');
    const [maxDraws, maxTriangles] = [[44, 20500], [82, 19500], [93, 22000], [106, 25000]][tier - 1];
    assert.ok(draws > 0 && draws <= maxDraws && triangles <= maxTriangles, 'furnished interior budget');
    assert.equal(rebuilt.getInteractables().length, 4);
    assert.equal(Boolean(rebuilt.layout.get('bed').root.getObjectByName('cozy_bed')), tier === 1);
    assert.equal(Boolean(rebuilt.layout.get('desk').root.getObjectByName('cozy_desk')), tier === 1);
    assert.ok(rebuilt.group.getObjectByName('cozy_floor_wood_tiles'));
    assert.ok(rebuilt.group.getObjectByName('cozy_window'));
    if (tier === 4) {
      rebuilt.setEditing(true);
      for (const id of ['plant1', 'plant2', 'plant3']) {
        const pot = roomBudget(rebuilt.layout.get(id).root);
        assert.equal(pot.draws, 1, id);
        assert.ok(pot.triangles <= 340);
      }
      rebuilt.setEditing(false);
      const extras = ['hamper', 'radio', 'fan', 'desk', 'bookshelf', 'plant']
        .map((sku, i) => ({ id: 'owned-' + (i + 1), sku }));
      rebuilt.layout.load(rebuilt.layout.snapshot(), { nextId: 7, items: extras });
      rebuilt.setEditing(true);
      // Desk first so the radio has a support.
      for (const i of [3, 0, 1, 2, 4, 5]) assert.ok(rebuilt.layout.install(extras[i].id), extras[i].sku);
      rebuilt.setEditing(false);
      const furnished = roomBudget(rebuilt.group);
      assert.ok(furnished.draws <= 115 && furnished.triangles <= 33000, 'Lv4 + six purchases');
      console.log('Lv4 + six purchases', furnished);
    }
    disposeObject3D(rebuilt.group);
  }
  const mixed = new OwnerRoomScene({ house: 4, bed: 1, desk: 1, storage: 1, lounge: 1 }, assets);
  mixed.group.visible = true;
  const baseline = roomBudget(mixed.group);
  console.log('Lv4 + starter furniture', baseline);
  assert.ok(baseline.draws <= 90 && baseline.triangles <= 30000);
  for (const sku of ['painting', 'shoe_rack', 'hamper', 'bed']) {
    const items = [1, 2, 3].map(n => ({ id: 'owned-' + n, sku }));
    mixed.layout.load({}, { nextId: 4, items });
    mixed.setEditing(true);
    for (const item of items) assert.ok(mixed.layout.install(item.id), sku);
    mixed.setEditing(false);
    const budget = roomBudget(mixed.group);
    assert.equal(budget.draws - baseline.draws, 3, sku);
    assert.ok(budget.triangles - baseline.triangles <= 5700, sku);
  }
  disposeObject3D(mixed.group);
  // Missing asset must retain old mesh and identical gameplay ID; other loaded resources work.
  const partial = new OwnerRoomAssets(id => id === 'bed' ? Promise.reject(new Error('missing')) : load(id));
  const savedWarn = console.warn;
  try {
    console.warn = nop;
    await partial.load();
  } finally { console.warn = savedWarn; }
  const fallback = new OwnerRoomScene(undefined, partial);
  assert.equal(fallback.layout.get('bed').root.getObjectByName('cozy_bed'), undefined);
  assert.ok(fallback.layout.get('desk').root.getObjectByName('cozy_desk'));
  assert.equal(fallback.getInteractables()[2].userData.interactable.id, 'owner_room_bed');
  disposeObject3D(fallback.group);
  partial.dispose();
  assets.dispose();
  assert.ok(!assets.ready && !assets.has('bed'));
  console.log('PASS: all 36 GLBs / 111 regular, seasonal and prize models, 6 movable pieces, 4 interaction roots, collision, rotation, lamp, instancing, all tiers, partial load fallback, purchased items, warehouse, restore, persistence and disposal');
} finally {
  await vite.close();
  delete globalThis.document;
}
