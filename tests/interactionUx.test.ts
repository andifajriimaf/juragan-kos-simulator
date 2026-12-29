import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import * as THREE from 'three';
import { createInitialState } from '../src/game/save/saveState.ts';
import { resolveInteractionLabel } from '../src/game/core/interactionLabels.ts';
import { repairRoomAc, roomAcNeedsRepair } from '../src/game/core/roomAcState.ts';
import { interactionUnavailableReason } from '../src/game/core/interactionUnavailable.ts';
import type { InteractionProbe } from '../src/game/core/interactionRules.ts';
import {
  pickTouchInteractable,
  toStagePoint,
  TOUCH_PICK_RADIUS_PX,
  type TouchPickHost,
} from '../src/ui/interactions/touchPick.ts';
import {
  beginHudActivity,
  computeTimedActivity,
  createHudActivityCache,
  createHudActivitySnapshot,
  endHudActivity,
  formatActivityRemaining,
  readTimedActivity,
  renderHudActivity,
  type HudActivityElements,
} from '../src/ui/hud/activityProgress.ts';
import { fillActiveLaundryActivity, isPlayerInsideLaundryZone } from '../src/game/core/laundryActivity.ts';
import { LAUNDRY_BASIC_LOT, LAUNDRY_LOT } from '../src/world/laundryBounds.ts';
import { PHONE_GUIDE_STEPS, renderHomeTab } from '../src/ui/phone/homeTab.ts';
import type { GameState, InteractableInfo } from '../src/types.ts';

const at = (kind: InteractableInfo['kind'], extra: Partial<InteractableInfo> = {}): InteractableInfo => ({
  id: `test_${kind}`,
  kind,
  label: 'Tes',
  ...extra,
});

const probe = (overrides: Partial<InteractionProbe> = {}): InteractionProbe => ({
  player: { x: 0, y: 0, z: 0 },
  isSitting: false,
  carryingPlant: false,
  ojolReadyForPickup: true,
  ...overrides,
});

test('label pintu kamar mengikuti keadaan: kosong = Periksa, terisi = Ketuk/Tutup, menunggak = Tagih Sewa', () => {
  const st = createInitialState('normal');
  const door = at('door', { id: 'door_0', roomIndex: 0, label: 'Buka Pintu Kamar 101' });
  assert.equal(resolveInteractionLabel(door, st), `Periksa Kamar ${st.rooms[0].id}`);

  st.rooms[0].tenant = { name: 'Rina', activity: 'in_room' } as NonNullable<typeof st.rooms[0]['tenant']>;
  st.rooms[0].doorOpen = false;
  assert.equal(resolveInteractionLabel(door, st), `Ketuk Pintu Kamar ${st.rooms[0].id}`);
  st.rooms[0].doorOpen = true;
  assert.equal(resolveInteractionLabel(door, st), `Tutup Pintu Kamar ${st.rooms[0].id}`);
  // Menunggak: aksi tagih sewa didahulukan dari buka/tutup pintu.
  st.rooms[0].doorOpen = false;
  st.rooms[0].tenant!.rentStatus = 'late';
  assert.equal(resolveInteractionLabel(door, st), `Tagih Sewa Kamar ${st.rooms[0].id}`);
  st.rooms[0].tenant!.rentStatus = 'due';
  assert.equal(resolveInteractionLabel(door, st), `Tagih Sewa Kamar ${st.rooms[0].id}`);
});

test('label penghuni: keluhan didahulukan, lalu tagih sewa, lalu ngobrol', () => {
  const st = createInitialState('normal');
  st.rooms[0].tenant = { name: 'Rina', activity: 'in_room' } as NonNullable<typeof st.rooms[0]['tenant']>;
  const tenant = at('tenant', { id: 'tenant_0', roomIndex: 0, label: 'Ngobrol / Tagih Sewa: Rina' });
  assert.equal(resolveInteractionLabel(tenant, st), 'Ngobrol: Rina');
  st.rooms[0].tenant!.rentStatus = 'late';
  assert.equal(resolveInteractionLabel(tenant, st), 'Tagih Sewa: Rina');
  st.rooms[0].tenant!.complaint = {
    id: 'c1',
    kind: 'mati_lampu',
    message: 'Lampu mati',
    rewardMoney: 0,
    resolved: false,
  };
  assert.equal(resolveInteractionLabel(tenant, st), 'Dengarkan Keluhan Rina');
});

test('label kasur malam, AC rusak, mesin laundry selesai, warung Bu Dewi, & paket Ojol', () => {
  const st = createInitialState('normal');
  const bed = at('bed_sleep', { id: 'bed_0', roomIndex: 0, label: 'Kasur Kamar' });
  st.timeOfDay = 13;
  assert.equal(resolveInteractionLabel(bed, st), `Kasur Kamar ${st.rooms[0].id}`);
  st.timeOfDay = 21.5;
  assert.equal(resolveInteractionLabel(bed, st), `Tidur di Kasur Kamar ${st.rooms[0].id}`);

  // AC: "Perbaiki AC" hanya kalau rusak / ada keluhan AC.
  const ac = at('ac', { id: 'ac_0', roomIndex: 0, label: 'AC Kamar' });
  st.rooms[0].furniture.ac = true;
  st.rooms[0].furnitureCondition = { ...st.rooms[0].furnitureCondition, ac: 90 };
  assert.equal(resolveInteractionLabel(ac, st), `Cek AC Kamar ${st.rooms[0].id}`);
  assert.equal(roomAcNeedsRepair(st.rooms[0]), false);
  st.rooms[0].furnitureCondition = { ...st.rooms[0].furnitureCondition, ac: 20 };
  assert.equal(resolveInteractionLabel(ac, st), `Perbaiki AC Kamar ${st.rooms[0].id}`);
  assert.equal(roomAcNeedsRepair(st.rooms[0]), true);
  assert.equal(repairRoomAc(st.rooms[0]), true);
  assert.equal(roomAcNeedsRepair(st.rooms[0]), false);

  // Mesin laundry selesai → "Ambil Cucian".
  const machine = at('laundry_machine', { id: 'laundry_machine_0', laundryIndex: 0, label: 'Mesin Cuci & Pengering #1' });
  st.sideBusiness = 'laundry';
  st.laundry!.machines = [
    { status: 'idle', customerId: null, customerName: '', clothesCount: 0, progress: 0 },
    { status: 'done', customerId: 'c1', customerName: 'Rina', clothesCount: 2, progress: 1 },
  ];
  assert.equal(resolveInteractionLabel(machine, st), 'Mesin Cuci & Pengering #1');
  assert.equal(
    resolveInteractionLabel({ ...machine, laundryIndex: 1 }, st),
    'Ambil Cucian #2'
  );

  // Warung Bu Dewi: buka → beli; ada titipan → ambil titipan; tutup → info buka 17.00.
  const tenda = at('warung_tenda', { id: 'warung_tenda', label: 'Warung Pecel Bu Dewi' });
  st.timeOfDay = 19;
  assert.equal(resolveInteractionLabel(tenda, st), 'Beli di Warung Bu Dewi');
  st.buDewiOrder = {
    roomIndex: 0,
    tenantName: 'Rina',
    itemLabel: 'Pecel Ayam',
    cost: 22_000,
    tip: 2_000,
    pickedUp: false,
    day: 1,
  };
  assert.equal(resolveInteractionLabel(tenda, st), 'Ambil Titipan Pecel Ayam Bu Dewi');
  st.buDewiOrder = null;
  st.timeOfDay = 10;
  assert.equal(resolveInteractionLabel(tenda, st), 'Warung Bu Dewi (buka 17.00)');

  // Kurir Ojol siap → "Ambil Paket".
  st.ojolOrder = { ...st.ojolOrder, active: true, itemLabel: 'Paket Shopee', tenantName: 'Budi' };
  assert.equal(resolveInteractionLabel(at('ojol_courier', { id: 'ojol_courier' }), st), 'Ambil Paket Paket Shopee (Budi)');

  // Tanaman pot kering → "Siram"; sudah disiram → label angkat/pindah.
  const plant = at('placed_plant', { id: 'plant_p1', label: 'Angkat / Pindahkan Pohon Bonsai' });
  st.customPlants = [{ id: 'p1', kind: 'bonsai', x: 0, z: 2 }];
  assert.equal(resolveInteractionLabel(plant, st), 'Siram Pohon Bonsai');
  st.customPlants[0].wateredDay = st.day;
  assert.equal(resolveInteractionLabel(plant, st), 'Angkat / Pindahkan Pohon Bonsai');
});

test('label lampu kamar: Perbaiki hanya saat rusak, selain itu Sakelar', () => {
  const st = createInitialState('normal');
  const bulb = at('lamp', { id: 'lamp_0', roomIndex: 0, label: 'Sakelar Lampu Kamar 101' });
  st.rooms[0].lampBroken = false;
  assert.equal(resolveInteractionLabel(bulb, st), `Sakelar Lampu Kamar ${st.rooms[0].id}`);
  st.rooms[0].lampBroken = true;
  assert.equal(resolveInteractionLabel(bulb, st), `Perbaiki Lampu Kamar ${st.rooms[0].id}`);
  // Sakelar dinding punya label sendiri dan tidak ikut diubah.
  const sw = at('lamp', { id: 'lamp_switch_0', roomIndex: 0, label: 'Saklar Lampu & Kipas Kamar 101' });
  assert.equal(resolveInteractionLabel(sw, st), 'Saklar Lampu & Kipas Kamar 101');
  // Objek tanpa kamar tetap memakai label aslinya.
  assert.equal(resolveInteractionLabel(at('wifi', { label: 'Cek / Restart Router WiFi' }), st), 'Cek / Restart Router WiFi');
});

test('alasan singkat saat objek terkunci / belum bisa dipakai', () => {
  const st = createInitialState('normal');
  assert.equal(
    interactionUnavailableReason(at('furniture_slot'), st, probe()),
    'Pasang furnitur lewat HP → Toko Online'
  );
  assert.match(interactionUnavailableReason(at('elevator', { id: 'elevator_f1' }), st, probe()) ?? '', /Lantai 2/);
  st.upgrades.lantai_2 = true;
  st.upgrades.lahan_baru = true;
  assert.equal(
    interactionUnavailableReason(at('elevator', { id: 'elevator_f2' }), st, probe()),
    'Naik lift dulu ke Lt.2'
  );
  assert.equal(
    interactionUnavailableReason(at('elevator', { id: 'elevator_f1' }), st, probe({ player: { x: 0, y: 3.4, z: 0 } })),
    'Naik lift dulu ke Lt.1'
  );
  assert.equal(
    interactionUnavailableReason(at('placed_plant'), st, probe({ carryingPlant: true })),
    'Turunkan tanaman yang sedang dibawa dulu'
  );
  assert.equal(
    interactionUnavailableReason(at('ojol_courier'), st, probe({ ojolReadyForPickup: false })),
    'Tunggu kurir berhenti & buka bagasi'
  );
  assert.equal(
    interactionUnavailableReason(at('street_npc'), st, probe({ isSitting: true })),
    'Berdiri dulu untuk mengobrol'
  );
  assert.equal(
    interactionUnavailableReason(at('left_lot_fishing_spot'), st, probe({ player: { x: 1.5, y: 0, z: -2.2 } })),
    'Berdiri di dek dermaga untuk memancing'
  );
  // Objek luar saat Juragan di dalam kamar.
  const inside = probe({ player: { x: 0, y: 0, z: -5 }, worldPos: { x: 0, y: 0, z: 0 } });
  assert.equal(interactionUnavailableReason(at('trash'), st, inside), 'Objek di luar kamar — keluar dulu');
  assert.equal(interactionUnavailableReason(at('door'), st, inside), null);
  // Tidak ada alasan untuk kasus yang memang bukan penghalang (mis. lampu terlalu jauh).
  assert.equal(
    interactionUnavailableReason(at('lamp', { roomIndex: 0 }), st, probe({ player: { x: 0, y: 0, z: -4.5 } })),
    null
  );
});

test('toStagePoint menukar sumbu saat layar diputar (auto-landscape-rotated)', () => {
  assert.deepEqual(toStagePoint(120, 80, false, 800, 400), { x: 120, y: 80, w: 800, h: 400 });
  assert.deepEqual(toStagePoint(120, 80, true, 400, 800), { x: 80, y: 280, w: 800, h: 400 });
});

test('pickTouchInteractable memilih objek dalam radius jari & melewati yang disembunyikan/dilewati', () => {
  const camera = new THREE.PerspectiveCamera(55, 16 / 9, 0.1, 60);
  camera.position.set(0, 3, 8);
  camera.lookAt(0, 1, 0);
  camera.updateMatrixWorld(true);
  camera.updateProjectionMatrix();
  const viewW = 800;
  const viewH = 450;

  const makeObj = (info: InteractableInfo, x: number, y: number, z: number, visible = true) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.1));
    mesh.position.set(x, y, z);
    mesh.visible = visible;
    mesh.userData.interactable = info;
    mesh.updateMatrixWorld(true);
    return { mesh, info };
  };

  const playerPos = new THREE.Vector3(0, 0, 2.6);
  const small = makeObj(at('wifi', { label: 'Cek / Restart Router WiFi' }), 0, 1.2, 1.6);
  const hidden = makeObj(at('notice_board'), 0, 1.2, 1.4, false);
  const skipped = makeObj(at('door', { roomIndex: 0 }), 0, 1.2, 1.2);

  const objects: THREE.Object3D[] = [small.mesh, hidden.mesh, skipped.mesh];
  const host: TouchPickHost = {
    interactables: objects,
    camera,
    playerPos,
    isIsometric: false,
    isInteractableSkipped: (info) => info.kind === 'door',
  };

  // Proyeksikan objek kecil ke koordinat panggung, lalu tap sedikit meleset (≤ radius jari).
  const ndc = small.mesh.position.clone().project(camera);
  const sx = (ndc.x * 0.5 + 0.5) * viewW;
  const sy = (-ndc.y * 0.5 + 0.5) * viewH;
  const offset = Math.min(10, TOUCH_PICK_RADIUS_PX - 2);
  assert.equal(pickTouchInteractable(host, sx + offset, sy, false, viewW, viewH)?.id, small.info.id);

  // Tap jauh dari objek → tidak ada yang terpilih.
  assert.equal(pickTouchInteractable(host, sx + TOUCH_PICK_RADIUS_PX + 60, sy + 200, false, viewW, viewH), null);

  // Objek yang dilewati aturan skip tidak pernah terpilih walau tap tepat di atasnya.
  const skippedNdc = skipped.mesh.position.clone().project(camera);
  const skipX = (skippedNdc.x * 0.5 + 0.5) * viewW;
  const skipY = (-skippedNdc.y * 0.5 + 0.5) * viewH;
  // Geser pemain ke dekat pintu supaya pintu yang dilewati rule ada dalam jangkauan.
  const doorHost: TouchPickHost = {
    interactables: [skipped.mesh],
    camera,
    playerPos: new THREE.Vector3(0, 0, 2.2),
    isIsometric: false,
    isInteractableSkipped: () => true,
  };
  assert.equal(pickTouchInteractable(doorHost, skipX, skipY, false, viewW, viewH), null);
});

test('formatActivityRemaining & computeTimedActivity menghitung sisa waktu dengan benar', () => {
  assert.equal(formatActivityRemaining(0), '0 dtk');
  assert.equal(formatActivityRemaining(-2), '0 dtk');
  assert.equal(formatActivityRemaining(4.24), '4,2 dtk');
  assert.equal(formatActivityRemaining(12.4), '13 dtk');
  assert.deepEqual(computeTimedActivity(3, 6), { pct: 50, remainingSec: 3, done: false });
  assert.deepEqual(computeTimedActivity(9, 6), { pct: 100, remainingSec: 0, done: true });
  assert.deepEqual(computeTimedActivity(1, 0), { pct: 100, remainingSec: 0, done: true });
});

test('bar aktivitas HUD: mulai, tulis DOM sekali, lalu hilang saat selesai/dibatalkan', () => {
  const classes = new Set<string>(['hidden']);
  const attrs = new Map<string, string>();
  const root = {
    classList: {
      add: (n: string) => classes.add(n),
      remove: (n: string) => classes.delete(n),
      contains: (n: string) => classes.has(n),
    },
    setAttribute: (k: string, v: string) => attrs.set(k, v),
  };
  const name: { textContent: string } = { textContent: '' };
  const time: { textContent: string } = { textContent: '' };
  const fill = { style: { width: '' } };
  const els = {
    root,
    name,
    time,
    fill,
  } as unknown as HudActivityElements;

  // Elemen asli sudah benar: panggilan ini mengembalikan bentuk yang sama.
  const elsTyped: HudActivityElements = {
    root: root as unknown as HTMLElement,
    name: name as unknown as HTMLElement,
    time: time as unknown as HTMLElement,
    fill: fill as unknown as HTMLElement,
  };
  const cache = createHudActivityCache();
  const snap = createHudActivitySnapshot();

  endHudActivity();
  beginHudActivity('🏗️ Mengecat Fasad', 6, 1000);
  readTimedActivity(3000, snap);
  assert.equal(snap.active, true);
  assert.equal(snap.label, '🏗️ Mengecat Fasad');
  assert.equal(snap.pct, 33);
  assert.equal(snap.remainingSec, 4);
  renderHudActivity(elsTyped, cache, snap);
  assert.equal(classes.has('hidden'), false);
  assert.equal(name.textContent, '🏗️ Mengecat Fasad');
  assert.equal(time.textContent, '4,0 dtk');
  assert.equal(fill.style.width, '33%');
  assert.equal(attrs.get('aria-hidden'), 'false');

  // Panggilan berikutnya dengan nilai sama tidak menulis DOM lagi.
  name.textContent = 'sentinel';
  renderHudActivity(elsTyped, cache, snap);
  assert.equal(name.textContent, 'sentinel');

  // Durasi habis → aktivitas berhenti otomatis & bar disembunyikan.
  readTimedActivity(8000, snap);
  assert.equal(snap.active, false);
  renderHudActivity(elsTyped, cache, snap);
  assert.equal(classes.has('hidden'), true);
  assert.equal(attrs.get('aria-hidden'), 'true');
  assert.ok(els);

  // Tombol Lewati memanggil endHudActivity → bar langsung hilang.
  beginHudActivity('📡 Memasang Router WiFi', 1.6, 1000);
  readTimedActivity(1500, snap);
  assert.equal(snap.active, true);
  endHudActivity();
  readTimedActivity(1500, snap);
  assert.equal(snap.active, false);
});

test('fillActiveLaundryActivity melaporkan mesin cuci & pengering yang sedang jalan', () => {
  const st = {
    day: 1,
    upgrades: { laundry_mewah: false },
    laundryStaffHired: false,
    laundry: {
      machines: [
        { status: 'idle', customerId: null, customerName: '', clothesCount: 0, progress: 0 },
        { status: 'washing', customerId: 'c1', customerName: 'Rina', clothesCount: 2, progress: 0.5 },
      ],
    },
  } as unknown as GameState;
  const out = createHudActivitySnapshot();
  fillActiveLaundryActivity(st, out);
  assert.equal(out.active, true);
  assert.match(out.label, /Mesin 2 mencuci — Rina/);
  assert.equal(out.pct, 50);
  assert.ok(out.remainingSec > 0);

  const dry = {
    ...st,
    laundry: {
      machines: [{ status: 'drying', customerId: 'c2', customerName: 'Budi', clothesCount: 1, progress: 0.25 }],
    },
  } as unknown as GameState;
  fillActiveLaundryActivity(dry, out);
  assert.match(out.label, /Mesin 1 mengeringkan — Budi/);

  const idle = { ...st, laundry: { machines: [{ status: 'done', customerId: null, customerName: '', clothesCount: 0, progress: 1 }] } } as unknown as GameState;
  fillActiveLaundryActivity(idle, out);
  assert.equal(out.active, false);
});

test('bar aktivitas mesin Laundry hanya tampil saat pemain berada di dalam ruang Laundry', () => {
  assert.equal(isPlayerInsideLaundryZone('kos', LAUNDRY_LOT.centerX, LAUNDRY_LOT.centerZ, true), true);
  assert.equal(isPlayerInsideLaundryZone('kos', 7.45, 1.65, true), false); // kolam tengah halaman
  assert.equal(isPlayerInsideLaundryZone('kos', LAUNDRY_LOT.centerX, LAUNDRY_LOT.centerZ, false), false);
  assert.equal(isPlayerInsideLaundryZone('left_lot', LAUNDRY_LOT.centerX, LAUNDRY_LOT.centerZ, true), false);
  assert.equal(isPlayerInsideLaundryZone('kos', LAUNDRY_BASIC_LOT.centerX, LAUNDRY_BASIC_LOT.centerZ, false), true);
  assert.equal(isPlayerInsideLaundryZone('kos', LAUNDRY_BASIC_LOT.centerX, LAUNDRY_BASIC_LOT.centerZ, true), false);

  const mainSrc = readFileSync(resolve('src/main.ts'), 'utf8');
  assert.ok(mainSrc.includes('isPlayerInsideLaundryZone('));
  assert.ok(mainSrc.includes('fillActiveLaundryActivity(this.state, snap)'));
  const flowsSrc = readFileSync(resolve('src/ui/interactions/laundryUiFlows.ts'), 'utf8');
  assert.ok(flowsSrc.includes("host.activeZone === 'kos'"));
});

test('UX-56: ikon HP Juragan dikelompokkan per fungsi tanpa menghilangkan aplikasi', () => {
  const html = renderHomeTab(createInitialState(), { phoneTheme: 'daylight', showPhoneGuide: false });
  assert.ok(!html.includes('data-app="theme"'));
  assert.ok(!PHONE_GUIDE_STEPS.some(step => step.appId === 'theme'));
  assert.ok(html.includes('phone-app-section-title'), 'bagian ikon per fungsi harus ada');
  for (const app of ['wa', 'calendar', 'billing', 'rooms', 'tugas', 'peta', 'bank', 'laporan', 'cuaca', 'shop', 'renovasi', 'staf', 'rival']) {
    assert.ok(html.includes(`data-app="${app}"`), `aplikasi ${app} harus tetap ada di beranda HP`);
  }
  const css = readFileSync(resolve('src/style.css'), 'utf8');
  assert.ok(css.includes('.phone-app-section-title {'));
});

test('Warung Bu Dewi bukan usaha Juragan: state & logika usaha warung pemain sudah dihapus', () => {
  const st = createInitialState();
  assert.equal('warung' in st, false);
  assert.equal('warungTendaOwned' in st, false);
  const mainSrc = readFileSync(resolve('src/main.ts'), 'utf8');
  assert.equal(mainSrc.includes('ensureWarung'), false);
  assert.equal(mainSrc.includes('tickWarung'), false);
  assert.equal(mainSrc.includes('warungTendaOwned'), false);
  const saveSrc = readFileSync(resolve('src/game/save/saveState.ts'), 'utf8');
  assert.ok(saveSrc.includes("rawSideBiz === 'warung' ? 'none'"));
  // Warung tenda tetap ada di dunia sebagai tempat beli / ambil titipan Bu Dewi.
  const businessSrc = readFileSync(resolve('src/ui/interactions/business.ts'), 'utf8');
  assert.ok(businessSrc.includes('performWarungTendaInteraction'));
  assert.equal(businessSrc.includes('performWarungCustomerInteraction'), false);
});

test('wiring: label kontekstual, alasan terkunci, area sentuh, bar aktivitas, & getar terpasang', () => {
  const raycastSrc = readFileSync(resolve('src/ui/interactions/raycastTargetSystem.ts'), 'utf8');
  assert.ok(raycastSrc.includes('resolveInteractionLabel(found, host.state)'));
  assert.ok(raycastSrc.includes('nearestUnavailableReason'));
  assert.ok(raycastSrc.includes('unavailableReason'));

  const mainSrc = readFileSync(resolve('src/main.ts'), 'utf8');
  assert.ok(mainSrc.includes('unavailableInteractionReason'));
  assert.ok(mainSrc.includes('pickTouchInteractableAt'));
  assert.ok(mainSrc.includes('updateActivityBar(now,'));
  assert.ok(mainSrc.includes('fillActiveLaundryActivity(this.state, snap)'));

  const bindSrc = readFileSync(resolve('src/ui/worldInputBindings.ts'), 'utf8');
  assert.ok(bindSrc.includes('host.pickTouchInteractableAt?.('));

  const constructionSrc = readFileSync(resolve('src/ui/expansionConstructionBanner.ts'), 'utf8');
  assert.ok(constructionSrc.includes('beginHudActivity('));
  assert.ok(constructionSrc.includes('endHudActivity()'));
  const routerSrc = readFileSync(resolve('src/ui/routerInstallFx.ts'), 'utf8');
  assert.ok(routerSrc.includes('beginHudActivity('));
  assert.ok(routerSrc.includes('endHudActivity()'));

  const effectsSrc = readFileSync(resolve('src/audio/effects.ts'), 'utf8');
  for (const fn of ['playDoor', 'playPlace', 'playSweep', 'playRepair', 'playBell']) {
    const body = effectsSrc.match(new RegExp(`${fn}\\([^)]*\\)\\s*\\{([\\s\\S]*?)\\n  \\}`));
    assert.ok(body, `${fn} harus ada di effects.ts`);
    assert.match(body[1], /triggerHaptic\(/, `${fn} harus memberi getar ringan`);
  }

  const html = readFileSync(resolve('index.html'), 'utf8');
  for (const id of ['hud-activity-bar', 'hud-activity-name', 'hud-activity-time', 'hud-activity-fill']) {
    assert.ok(html.includes(`id="${id}"`), `${id} harus ada di index.html`);
  }
  const css = readFileSync(resolve('src/style.css'), 'utf8');
  assert.ok(css.includes('.hud-activity-bar {'));
  assert.ok(css.includes('body.auto-landscape-rotated > #hud-activity-bar'));
});
