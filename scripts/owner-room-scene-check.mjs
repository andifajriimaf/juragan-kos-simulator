// Run: node scripts/owner-room-scene-check.mjs
// Canvas stubs are for texture creation only; this test does not render pixels.
import { createServer } from 'vite';
import { Ray, Box3, Vector3, Scene, Group } from 'three';
import assert from 'node:assert/strict';
import { resolvePlayerCollisions } from '../src/controls/collision.ts';

const PLAYER_RADIUS = 0.3; // PlayerControls.playerRadius
const state = { upgrades: {}, rooms: [] };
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
    }, { get(t, p) { return p in t ? t[p] : nop; } });
    canvas.getContext = () => ctx;
    return canvas;
  },
};
const vite = await createServer({
  configFile: false,
  server: { middlewareMode: true, hmr: false, watch: null },
  appType: 'custom',
});
try {
  const { wallDrag } = await vite.ssrLoadModule('/src/ui/decorWallDrag.ts');
  const { buyPlacedFurniture, layoutError } = await vite.ssrLoadModule('/src/game/core/ownerDecorTrade.ts');
  const { readOwnerFurniture } = await vite.ssrLoadModule('/src/game/core/ownerFurniture.ts');
  const { OwnerRoomScene } = await vite.ssrLoadModule('/src/world/ownerRoomScene.ts');
  const { syncOwnerHouseFacade, OWNER_HOME_FACADE_NAME } = await vite.ssrLoadModule('/src/world/ownerHouseFacade.ts');
  const { disposeObject3D } = await vite.ssrLoadModule('/src/world/disposeObject.ts');
  const {
    getOwnerRoomWalkBounds, ownerRoomSize, OWNER_ROOM_ORIGIN_X, OWNER_ROOM_ORIGIN_Z,
    OWNER_ROOM_ENTRY, OWNER_ROOM_WAKE_SPOT,
  } = await vite.ssrLoadModule('/src/game/core/ownerRoom.ts');
  const { roomProducts } = await vite.ssrLoadModule('/src/game/core/ownerRoomProducts.ts');
  const { createCatalogModel } = await vite.ssrLoadModule('/src/world/ownerCatalogModels.ts');
  for (const [sku, spec] of Object.entries(roomProducts)) {
    const model = createCatalogModel(sku);
    const dimensions = new Box3().setFromObject(model).getSize(new Vector3());
    assert.ok(dimensions.distanceTo(new Vector3(spec.width,spec.height,spec.depth)) < 1e-5, sku);
    assert.equal(model.children.length,1);
    assert.ok(model.children[0].geometry.attributes.position.count/3 <= 2200,sku);
    disposeObject3D(model);
  }
  for (const support of ['wall_shelf','teaTable']) {
    const room = new OwnerRoomScene({house:4,bed:1,desk:1,storage:1,lounge:1});
    const layout = room.layout;
    const inventory = {nextId:4,items:['miniPot','journals',support].map((sku,i)=>({id:'owned-'+(i+1),sku}))};
    layout.load({},inventory);
    room.setEditing(true);
    const parent = layout.install('owned-3');
    const plant = layout.install('owned-1');
    const books = layout.install('owned-2');
    assert.ok(parent && plant && books,support);
    assert.equal(books.anchor,parent.id);
    assert.ok(books.offset);
    assert.equal(layoutError(layout.items,4),'');
    const checkModels = () => {
      for(const id of ['owned-1','owned-2','owned-3']) {
        const item=layout.get(id);
        const world=item.root.getWorldPosition(new Vector3());
        assert.ok(Math.abs(world.x-OWNER_ROOM_ORIGIN_X-item.x)<1e-5,id);
        assert.ok(Math.abs(world.z-OWNER_ROOM_ORIGIN_Z-item.z)<1e-5,id);
      }
    };
    checkModels();
    const saved = layout.snapshot();
    if (support==='teaTable') {
      layout.move(parent,{x:2,z:0,turn:1});
      assert.ok(Math.abs(books.z+books.offset/100)<1e-5);
      assert.equal(plant.x,2);
      checkModels();
    }
    layout.store(parent.id);
    assert.ok(!layout.items.some(p=>p.sku));
    layout.load(saved,inventory);
    checkModels();
    assert.deepEqual(layout.snapshot(),saved);
    assert.equal(layoutError(layout.items,4),'');
    disposeObject3D(room.group);
  }
  let previousWidth = 0;
  let baseMeshes = 0;
  const scene = new Scene();
  const { buildOwnerHomeEntrance } = await vite.ssrLoadModule('/src/world/ownerRoomDoor.ts');
  const entries = [];
  const gate = buildOwnerHomeEntrance(scene, entries);
  assert.equal(entries[0], gate);
  assert.equal(gate.children.length, 2);
  assert.equal(gate.getObjectByName('ownerHomePlaque').userData.interactable.id, 'owner_room_entry_door');
  scene.remove(gate);
  disposeObject3D(gate);
  const facade = new Group();
  facade.name = OWNER_HOME_FACADE_NAME;
  scene.add(facade);
  for (let tier = 1; tier <= 4; tier++) {
    const progress = { house: tier, bed: tier, desk: tier, storage: tier, lounge: tier };
    const room = new OwnerRoomScene(progress);
    room.group.visible = true; // As when entering the room.
    room.group.updateMatrixWorld(true);
    const size = new Box3().setFromObject(room.group).getSize(new Vector3());
    const bounds = getOwnerRoomWalkBounds(tier);
    let meshes = 0;
    // Batched furniture keeps hidden originals for the decor editor.
    room.group.traverseVisible((obj) => { if (obj.isMesh) meshes++; });
    assert.ok(meshes > 0, 'room visible');
    if (tier === 1) baseMeshes = meshes;
    assert.ok(meshes <= baseMeshes + 100, 'annex mesh budget');
    assert.ok(size.x > previousWidth);
    assert.ok(Math.abs(size.z - ownerRoomSize(tier).depth) < 0.1, 'lantai memanjang ke belakang');
    assert.equal(room.getInteractables().length, 4);
    assert.equal(new Set(room.getInteractables()).size, 4);
    assert.ok(room.colliders.every((c) => c.minX < c.maxX && c.minZ < c.maxZ));
    // Same circle and indoor collision rules as applyPlayerMovement.
    const collides = (x, z) => resolvePlayerCollisions(
      { x, y: OWNER_ROOM_ENTRY.y, z }, PLAYER_RADIUS, room.colliders, state, false);
    assert.ok(!collides(OWNER_ROOM_ENTRY.x, OWNER_ROOM_ENTRY.z));
    assert.ok(!collides(OWNER_ROOM_WAKE_SPOT.x, OWNER_ROOM_WAKE_SPOT.z));
    if (tier > 1) {
      const z = OWNER_ROOM_ORIGIN_Z + 0.25;
      for (let x = OWNER_ROOM_ORIGIN_X + 3.7; x < bounds.maxX - 0.6; x += 0.1) {
        assert.ok(!collides(x, z), `Lv${tier} annex corridor at ${x.toFixed(2)}`);
      }
      assert.ok(collides(bounds.maxX, z), `Lv${tier} wardrobe remains solid`);
    }
    // Trial, rejection, cancellation and save/reload use the real room collider array.
    const { layout } = room;
    room.setEditing(true);
    const before = layout.snapshot();
    const clock = layout.get('homeClock');
    const ray = new Ray(room.group.position.clone().add(new Vector3(clock.x,2,3)),new Vector3(0,0,-1));
    const drag = wallDrag(layout,room.group.position,ray,clock,false);
    ray.origin.y += .15;
    assert.equal(drag().anchor,'back@-215,201');
    ray.origin.x += .24;
    assert.equal(drag().anchor,'back@-191,201');
    const solids = room.colliders.length;
    if (tier > 1) {
      const partition = layout.installPartition('wall');
      assert.ok(partition);
      const pose = { x: 0, z: -3.6, turn: 0 };
      layout.move(partition, pose);
      assert.equal(layoutError(layout.items, tier), '');
      const art = layout.get('homeClock');
      const initial = layout.snapshot();
      ray.origin.copy(room.group.position).add(new Vector3(.23,1.755,3));
      const place = wallDrag(layout,room.group.position,ray,art,true);
      assert.equal(place().anchor,partition.id+'+@23,156');
      layout.move(art,place());
      assert.equal(layoutError(layout.items,tier),'');
      assert.equal(art.root.position.y,1.56);
      const attached = layout.snapshot();
      layout.move(partition,{...pose,turn:1});
      assert.equal(art.turn,1);
      assert.ok(Math.abs(art.z-(pose.z-.23))<1e-6);
      layout.restore(attached);
      assert.deepEqual(layout.snapshot(),attached);
      layout.store(partition.id);
      assert.equal(art.anchor,art.initial.anchor);
      layout.restore(initial);
      const snapshot = layout.snapshot();
      if (tier < 4) {
        const expanded = new OwnerRoomScene({ ...progress, house: tier + 1 });
        expanded.layout.load(snapshot);
        const upgraded = expanded.layout.snapshot();
        for (const [id, saved] of Object.entries(snapshot)) {
          const expected = {...saved};
          if (saved.anchor?.startsWith('back@')) expected.z = ownerRoomSize(tier+1).back+.16;
          if (saved.anchor?.startsWith('right@')) expected.x = ownerRoomSize(tier+1).right-.16;
          assert.deepEqual(upgraded[id], expected, 'upgrade preserves ' + id);
        }
        assert.equal(layoutError(expanded.layout.items, tier + 1), '');
        disposeObject3D(expanded.group);
      }
      layout.store(partition.id);
      assert.equal(room.colliders.length, solids);
      layout.load(snapshot);
      const panel = layout.get(partition.id);
      assert.equal(panel.root.children.length, 1, 'one mesh per panel');
      assert.equal(room.colliders.length, solids + 1);
      const x = OWNER_ROOM_ORIGIN_X, z = OWNER_ROOM_ORIGIN_Z + pose.z;
      assert.ok(collides(x, z + .18));
      assert.ok(!collides(x + 1.4, z));
      room.updateWallCutaway(x, z - 2, x, z + 1);
      assert.ok(panel.root.scale.y < 1, 'wall cutaway');
      room.updateWallCutaway(x, z + 2, x, z + 1);
      assert.equal(panel.root.scale.y, 1);
      room.setEditing(true);
      layout.move(panel, { ...pose, turn: 1 });
      assert.ok(collides(x + .18, z + .7), 'rotation updates collision');
      assert.ok(!collides(x + .7, z));
      layout.restore(before);
      assert.equal(room.colliders.length, solids);
      assert.equal(layout.partitions.length, 0);
      assert.equal(panel.root.parent, null);
      for (const kind of ['wood','glass','arch']) {
        const gate = layout.installPartition(kind);
        assert.ok(gate);
        layout.move(gate,pose);
        assert.equal(layoutError(layout.items,tier),'');
        assert.ok(!collides(x,z) && collides(x+.75,z));
        layout.move(gate,{...pose,turn:1});
        assert.ok(!collides(x,z) && collides(x,z+.75));
        layout.store(gate.id);
        assert.equal(room.colliders.length,solids);
      }
      const windowPanel=layout.installPartition('window');
      layout.move(windowPanel,{...pose,span:3});
      const resized=layout.snapshot();
      layout.restore(resized);
      assert.equal(windowPanel.root.scale.x,1.5);
      assert.ok(collides(x+1.4,z) && !collides(x+1.85,z));
      layout.restore(before);
      const long=layout.drawWall({...pose,span:3.6});
      const look={wall:0,floor:0,lamp:0,colors:{},rooms:[{x:1,z:1,finish:5}],sides:{[long.id+'+']:2,[long.id+'-']:3}};
      room.applyLook(look);
      const zone=room.group.getObjectByName('owner-floor-zone');
      assert.ok(zone);
      room.applyLook(look);
      assert.equal(room.group.getObjectByName('owner-floor-zone'),zone);
      const {normal,color}=long.root.children[0].geometry.attributes;
      const tints=new Set();
      for(let i=0;i<normal.count;i++) if(Math.abs(normal.getZ(i))>.99) tints.add(color.getX(i));
      assert.ok(tints.size>=4,'two face colors and wooden trim');
      assert.ok(collides(x+1.7,z));
      const footprint={...long.collider};
      const wallMesh=long.root.children[0];
      const meshCount=long.root.children.length;
      for(let wall=7;wall<=12;wall++){
        room.applyLook({...look,wall,sides:undefined});
        const map=wallMesh.material.map;
        assert.ok(map?.isCanvasTexture);
        let shared=0;
        room.group.traverse(o=>{if(o.isMesh && o.material.map===map)shared++});
        assert.equal(shared,4,'three outer walls and one partition share a tile');
        assert.equal(long.root.children.length,meshCount);
        assert.deepEqual(long.collider,footprint);
        room.applyLook({...look,wall,sides:undefined});
        assert.equal(wallMesh.material.map,map);
        for(const sign of [-1,1]){
          const values=new Set();
          for(let i=0;i<normal.count;i++) if(normal.getZ(i)*sign>.99)values.add(color.getX(i));
          assert.ok(values.has(1) && values.size>=3,'paint both faces and keep wooden trim');
        }
      }
      room.applyLook(look);
      assert.equal(wallMesh.material.map,null);
      room.updateWallCutaway(x+1.88,z-2,x+1.88,z+1);
      assert.ok(long.root.scale.y<1);
      assert.deepEqual(long.collider,footprint);
      layout.restore(before);
      room.applyLook({wall:0,floor:0,lamp:0,colors:{}});
      assert.equal(zone.parent,null);
      const door = layout.installPartition('door');
      assert.ok(door);
      layout.move(door,pose);
      const withDoor = layout.snapshot();
      layout.load(withDoor);
      const installed = layout.get(door.id);
      assert.equal(room.colliders.length, solids + 2);
      assert.ok(!collides(x,z) && collides(x+.75,z), 'doorway is open between solid jambs');
      room.updateWallCutaway(x,z+3,x,z+2,.25);
      assert.equal(installed.doors[1].position.x,.25);
      room.updateWallCutaway(x,z+3,x,z+.8,.25);
      assert.equal(installed.doors[1].position.x,.75);
      room.setEditing(true);
      layout.move(installed,{...pose,turn:1});
      assert.ok(!collides(x,z) && collides(x,z+.75), 'rotated doorway');
      layout.restore(before);
      assert.equal(room.colliders.length,solids);
      assert.ok(layout.indoorTargets.some(obj=>obj.userData.interactable.id==='home-sofa'));
      room.applyLook({ wall:5, floor:4, lamp:1, colors:{sofa:3} });
      assert.equal(layout.get('sofa').root.userData.homeTone,3);
      room.applyLook({ wall:0, floor:0, lamp:0, colors:{} });
      assert.equal(layout.get('sofa').root.userData.homeTone,0);
    }
    const wallet = { money: 1250000 };
    for (const sku of ['beanbag', 'curtains', 'wall_clock', 'rug']) {
      const piece = layout.preview(sku);
      assert.ok(piece, `Lv${tier}: preview ${sku}`);
      if (sku === 'curtains') {
        const z = piece.root.getWorldPosition(new Vector3()).z;
        assert.ok(Math.abs(z - OWNER_ROOM_ORIGIN_Z - ownerRoomSize(tier).back - .22) < 1e-5);
      }
      assert.equal(layout.preview(sku), undefined, 'one trial at a time');
      assert.equal(layout.inventory.items.length, 0);
      assert.equal(room.colliders.length, solids + Number(piece.solid));
      layout.store(piece.id);
      assert.equal(piece.root.parent, null);
      assert.equal(room.colliders.length, solids);
      assert.deepEqual(layout.snapshot(), before);
    }
    assert.equal(layout.preview('laptop'), undefined, 'no eligible purchased table');
    const trial = layout.preview('beanbag');
    const pose = { x: trial.x, z: trial.z, turn: 1 };
    const order = { id: trial.id, sku: trial.sku };
    layout.move(trial, { x: 0, z: 1.3, turn: 0 });
    assert.ok(collides(OWNER_ROOM_ENTRY.x, OWNER_ROOM_ENTRY.z));
    assert.equal(buyPlacedFurniture(wallet, order, layout.snapshot(), layout.items, tier).ok, false);
    assert.deepEqual(wallet, { money: 1250000 });
    layout.move(trial, pose);
    assert.equal(layoutError(layout.items, tier), '');
    assert.ok(buyPlacedFurniture(wallet, order, layout.snapshot(), layout.items, tier).ok);
    assert.equal(wallet.money, 1115000);
    assert.equal(readOwnerFurniture(wallet.ownerFurniture).items.length, 1);
    room.setEditing(false);
    layout.load(wallet.ownerDecor, wallet.ownerFurniture);
    assert.equal(room.colliders.length, solids + 1);
    assert.ok(collides(OWNER_ROOM_ORIGIN_X + pose.x, OWNER_ROOM_ORIGIN_Z + pose.z));
    assert.ok(!collides(OWNER_ROOM_ENTRY.x, OWNER_ROOM_ENTRY.z));
    assert.deepEqual(layout.snapshot()[order.id], pose);
    layout.load(before);
    assert.equal(room.colliders.length, solids);
    assert.equal(room.toggleLamp(), false);
    assert.equal(room.toggleLamp(), true);
    syncOwnerHouseFacade(scene, tier);
    assert.equal(facade.children.length, tier === 1 ? 0 : 1);
    const current = facade.children[0];
    let facadeMeshes = 0;
    current?.traverseVisible(obj => { if (obj.isMesh) facadeMeshes++; });
    if (tier > 1) assert.ok(facadeMeshes > 0 && facadeMeshes <= 6, 'batched facade');
    syncOwnerHouseFacade(scene, tier);
    assert.equal(facade.children[0], current, 'unchanged facade reused');
    console.log('Lv' + tier + ': ' + meshes + ' meshes, ' + room.colliders.length + ' colliders, width ' + size.x.toFixed(2) + 'm');
    previousWidth = size.x;
    disposeObject3D(room.group);
  }
  syncOwnerHouseFacade(scene, 1);
  assert.equal(facade.children.length, 0);
  console.log('Owner room geometry, traversable annex, facade reset and disposal: PASS');
} finally {
  await vite.close();
  delete globalThis.document;
}
