// Interior Rumah Juragan (kamar pribadi pemilik kos): ruang 7,2 × 5,4 m bergaya
// rumah hangat — kasur bersprei, meja catatan, lemari, rak buku, karpet tenun, kipas,
// tanaman, jendela bergorden, jam dinding, kalender, & barang sehari-hari. Dibangun
// terpisah dari halaman kos lalu hanya ditampilkan saat pemain masuk (lihat
// `KosWorld.enterOwnerRoom`), jadi tidak menambah collider/peta kamar kos.
// Tanpa alokasi objek di render loop.

import * as THREE from 'three';
import { OwnerLayout } from './ownerLayout';
import { OwnerRoomAssets, ownerFloorTiles, ownerWallTiles } from './ownerRoomAssets';
import { segmentIntersectsBox2D, tagInteractable } from './kosUtils';
import {
  OWNER_ROOM_BED_LOCAL,
  OWNER_ROOM_DESK_CHAIR_LOCAL,
  OWNER_ROOM_ORIGIN_X,
  OWNER_ROOM_ORIGIN_Z,
  OWNER_ROOM_HALF_WIDTH,
  OWNER_ROOM_HALF_DEPTH,
  OWNER_ROOM_ANNEX_WIDTH,
} from '../game/core/ownerRoom.ts';
import { normalizeOwnerHouse, type OwnerHouseProgress } from '../game/core/ownerHouseProgress';
import { batchOwnerHouseParts } from './ownerHouseBatch';
import { buildOwnerHouseAnnex } from './ownerHouseFurnishings';
import { addBox, addPlane, addSphere, createOwnerRoomMaterials, type OwnerRoomMaterials } from './ownerRoomKit';
import {
  makeCalendarTexture,
  makeClockFaceTexture,
  makeDoorMatTexture,
  makeFamilyPhotoTexture,
  makeLedgerPageTexture,
  makeRugTexture,
} from './ownerRoomTextures';
import {
  buildOwnerBed,
  buildOwnerBedsideTable,
  buildOwnerChair,
  buildOwnerDesk,
} from './ownerRoomFurniture';
import {
  buildOwnerBookshelf,
  buildOwnerLowCabinet,
  buildOwnerWardrobe,
} from './ownerRoomStorage';
import {
  addOwnerWindowCurtains,
  buildOwnerCoatHooks,
  buildOwnerFan,
  buildOwnerHamper,
  buildOwnerPlant,
  buildOwnerPowerStrip,
  buildOwnerRug,
  buildOwnerSatchel,
  buildOwnerSlippers,
  buildOwnerWallCalendar,
  buildOwnerWallClock,
  buildOwnerWasteBin,
  buildOwnerWindowSillDecor,
} from './ownerRoomDecor';

const ROOM_HALF_W = OWNER_ROOM_HALF_WIDTH;
const ROOM_HALF_D = OWNER_ROOM_HALF_DEPTH;
const WALL_H = 3.0;
const WALL_T = 0.12;
const FRONT_DOOR_Z = 2.62;
const BACK_WALL_Z = -ROOM_HALF_D + 0.08;
/** Terang lampu ruangan (candela): hangat terang saat malam, lembut saat siang sudah terang matahari. */
const LAMP_NIGHT_INTENSITY = 7.5;
const LAMP_DAY_INTENSITY = 2.4;
/** Pendar bohlam: terang saat lampu menyala, redup saat dimatikan lewat saklar. */
const BULB_ON_EMISSIVE = 1.4;
const BULB_OFF_EMISSIVE = 0.06;

export class OwnerRoomScene {
  public readonly group = new THREE.Group();
  /** Collider perabot (koordinat dunia) supaya Juragan tidak menembus kasur/meja. */
  public readonly layout: OwnerLayout;
  get colliders() { return this.layout.colliders; }
  private readonly interactables: THREE.Object3D[] = [];
  private readonly overhead = new THREE.Group();
  private readonly backWallGroup = new THREE.Group();
  private readonly leftWallGroup = new THREE.Group();
  private readonly rightWallGroup = new THREE.Group();
  private readonly materials: OwnerRoomMaterials = createOwnerRoomMaterials();
  /** Lampu utama ruangan — dinyalakan terang saat gelap, lembut saat siang. */
  private readonly lamp = new THREE.PointLight(0xffe2b0, LAMP_DAY_INTENSITY, 18, 1.1);
  private lampNight = false;
  /** Status saklar lampu (bawaan menyala, sama seperti kamar kos). */
  private lampOn = true;
  private bulbMat: THREE.MeshStandardMaterial | null = null;

  private readonly annexWidth: number;
  private readonly annexLamp: THREE.PointLight | null;
  public readonly progress: OwnerHouseProgress;

  constructor(progress = normalizeOwnerHouse(undefined), public readonly assets?: OwnerRoomAssets) {
    this.progress = progress;
    this.layout = new OwnerLayout(this.group, progress.house);
    this.annexWidth = (progress.house - 1) * OWNER_ROOM_ANNEX_WIDTH;
    this.annexLamp = this.annexWidth > 0 ? new THREE.PointLight(0xffe2b0, LAMP_DAY_INTENSITY, 12, 1.1) : null;
    this.group.name = 'ownerRoomGroup';
    this.group.position.set(OWNER_ROOM_ORIGIN_X, 0, OWNER_ROOM_ORIGIN_Z);
    this.group.visible = false;
    // Occlusion dunia memakai batas area halaman; interior rumah diurus cutaway sendiri.
    this.group.userData.noOcclusion = true;

    const photoMat = new THREE.MeshStandardMaterial({ map: makeFamilyPhotoTexture(), roughness: 0.72 });
    const clockFaceMat = new THREE.MeshStandardMaterial({ map: makeClockFaceTexture(), roughness: 0.5 });
    const calendarMat = new THREE.MeshStandardMaterial({ map: makeCalendarTexture(), roughness: 0.88 });
    const ledgerMat = new THREE.MeshStandardMaterial({ map: makeLedgerPageTexture(), roughness: 0.9 });
    const rugTopMat = new THREE.MeshStandardMaterial({ map: makeRugTexture(), roughness: 0.96 });
    const doorMatTopMat = new THREE.MeshStandardMaterial({ map: makeDoorMatTexture(), roughness: 0.96 });

    this.buildShell(photoMat, clockFaceMat, calendarMat, doorMatTopMat);
    this.buildFurniture(photoMat, ledgerMat, rugTopMat);
    this.layout.factory = sku => {
      const m = this.materials;
      const model = sku === 'rug' || sku === 'plant' || sku === 'chair' || sku === 'wardrobe' ? this.assets?.create(sku) : undefined;
      if (model) {
        if (sku === 'rug') model.scale.set(.84, .72, .648);
        if (sku === 'plant') model.scale.set(.72, .91, .72);
        if (sku === 'chair') model.scale.set(1, .93, .93);
        if (sku === 'wardrobe') { model.rotation.y = -Math.PI / 2; model.scale.z = .84; }
        const root = new THREE.Group().add(model);
        root.userData.ownMaterials = true;
        return root;
      }
      switch (sku) {
        case 'rug': {
          const rug = buildOwnerRug(m, rugTopMat);
          rug.scale.set(.6, 1, .6);
          return new THREE.Group().add(rug);
        }
        case 'plant': return buildOwnerPlant(m);
        case 'chair': return buildOwnerChair(m, 1);
        case 'wardrobe': return buildOwnerWardrobe(m, 1);
        case 'nightstand': return buildOwnerBedsideTable(m, 1);
        case 'fan': return buildOwnerFan(m);
        case 'hamper': return buildOwnerHamper(m);
        case 'bin': return buildOwnerWasteBin(m);
      }
    };
    if (progress.house > 1) {
      const annex = new THREE.Group();
      annex.name = 'ownerHouseAnnex';
      buildOwnerHouseAnnex(annex, this.materials, this.layout, progress.house, progress.lounge);
      batchOwnerHouseParts(annex);
      this.group.add(annex);
    }
    this.layout.setEditing(false);
    if (this.annexLamp) {
      this.annexLamp.position.set(ROOM_HALF_W + this.annexWidth / 2, 2.5, 0.1);
      this.group.add(this.annexLamp);
    }
    // Dispose local fallback materials not attached to the final room. Shared
    // procedural maps are owned by the world, not by the room.
    const usedMaterials = new Set<THREE.Material>();
    this.group.traverse(obj => {
      if (!(obj instanceof THREE.Mesh)) return;
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const mat of mats) usedMaterials.add(mat);
    });
    const fallbackMaterials = [
      photoMat, clockFaceMat, calendarMat, ledgerMat, rugTopMat, doorMatTopMat,
      ...Object.values(this.materials).flat(),
    ];
    for (const mat of fallbackMaterials) {
      if (usedMaterials.has(mat)) continue;
      if (mat.map && !mat.map.userData.shared) mat.map.dispose();
      mat.dispose();
    }
  }

  private buildShell(
    photoMat: THREE.Material,
    clockFaceMat: THREE.Material,
    calendarMat: THREE.Material,
    doorMatTopMat: THREE.Material
  ): void {
    const g = this.group;
    const m = this.materials;

    // Lantai papan kayu & plint.
    const floor = ownerFloorTiles(this.assets, ROOM_HALF_W * 2 + this.annexWidth, ROOM_HALF_D * 2, this.annexWidth / 2);
    if (floor) {
      // Solid backing under the tiny plank seams, at the original room footprint.
      addBox(g, ROOM_HALF_W * 2 + this.annexWidth, 0.03, ROOM_HALF_D * 2,
        this.annexWidth / 2, -0.085, 0, m.floorTrim, false, true);
      g.add(floor);
    } else addBox(g, ROOM_HALF_W * 2, 0.1, ROOM_HALF_D * 2, 0, -0.05, 0, m.floor, false, true);
    if (!this.assets?.has('wall_panel')) {
      addBox(g, 7.0, 0.12, 0.06, 0, 0.06, BACK_WALL_Z + 0.09, m.floorTrim, false, true);
      addBox(g, 0.06, 0.12, 5.2, -3.47, 0.06, 0, m.floorTrim, false, true);
      addBox(g, 0.06, 0.12, 5.2, 3.47 + this.annexWidth, 0.06, 0, m.floorTrim, false, true);
    }

    // Ekspansi hanya dibangun bila terbeli, dengan lantai bertekstur berulang per ruang.
    for (let i = 0; i < this.progress.house - 1; i++) {
      const x = ROOM_HALF_W + (i + 0.5) * OWNER_ROOM_ANNEX_WIDTH;
      if (!floor) addBox(g, OWNER_ROOM_ANNEX_WIDTH, 0.1, ROOM_HALF_D * 2, x, -0.05, 0, m.floor, false, true);
      if (!this.assets?.has('wall_panel')) addBox(this.backWallGroup, OWNER_ROOM_ANNEX_WIDTH, WALL_H, WALL_T, x, WALL_H / 2, BACK_WALL_Z, m.wall);
      addBox(this.backWallGroup, OWNER_ROOM_ANNEX_WIDTH, 0.08, 0.06, x, 2.95, BACK_WALL_Z + 0.07, m.wallTrim, false, true);
      if (!this.assets?.has('wall_panel')) addBox(g, OWNER_ROOM_ANNEX_WIDTH, 0.12, 0.06, x, 0.06, BACK_WALL_Z + 0.09, m.floorTrim, false, true);
    }

    // Dinding belakang (ikut jendela, gorden, jam, & bingkai foto agar cutaway-nya rapi).
    const backWall = ownerWallTiles(this.assets, ROOM_HALF_W * 2 + this.annexWidth, this.annexWidth / 2, BACK_WALL_Z + 0.05, 0);
    if (backWall) this.backWallGroup.add(backWall);
    else addBox(this.backWallGroup, ROOM_HALF_W * 2, WALL_H, WALL_T, 0, WALL_H / 2, BACK_WALL_Z, m.wall);
    const window = this.assets?.create('window');
    if (window) {
      window.position.set(0, 1.04, BACK_WALL_Z + 0.07);
      this.backWallGroup.add(window);
    } else {
      addBox(this.backWallGroup, 1.7, 1.25, 0.04, 0, 1.75, BACK_WALL_Z + 0.07, m.glass, false, false);
      for (const fy of [1.08, 2.42]) addBox(this.backWallGroup, 1.9, 0.09, 0.14, 0, fy, BACK_WALL_Z + 0.1, m.woodDark);
      for (const fx of [-0.9, 0.9]) addBox(this.backWallGroup, 0.09, 1.42, 0.14, fx, 1.75, BACK_WALL_Z + 0.1, m.woodDark);
      addBox(this.backWallGroup, 0.05, 1.25, 0.06, 0, 1.75, BACK_WALL_Z + 0.11, m.woodDark, false, false);
      addBox(this.backWallGroup, 1.7, 0.05, 0.06, 0, 1.75, BACK_WALL_Z + 0.11, m.woodDark, false, false);
      addBox(this.backWallGroup, 2.1, 0.09, 0.28, 0, 1.02, BACK_WALL_Z + 0.16, m.wallTrim);
    }
    // Gorden berlipat & tongkatnya.
    const curtains = this.assets?.create('curtains');
    if (curtains) {
      curtains.position.set(0, 1.04, BACK_WALL_Z + 0.14);
      this.backWallGroup.add(curtains);
    } else {
      addBox(this.backWallGroup, 2.3, 0.05, 0.05, 0, 2.5, BACK_WALL_Z + 0.15, m.woodDark, false, false);
      addOwnerWindowCurtains(this.backWallGroup, m, BACK_WALL_Z);
    }
    // Barang kecil di ambang jendela.
    if (this.assets?.has('succulent') && this.assets.has('books')) {
      const succulent = this.assets.create('succulent');
      const books = this.assets.create('books');
      if (succulent && books) {
        succulent.scale.setScalar(0.55);
        succulent.position.set(-0.59, 1.073, BACK_WALL_Z + 0.18);
        books.position.set(0.62, 1.073, BACK_WALL_Z + 0.18);
        this.backWallGroup.add(succulent, books);
      }
    } else {
      const sillDecor = buildOwnerWindowSillDecor(m);
      sillDecor.position.set(0, 1.065, BACK_WALL_Z + 0.16);
      this.backWallGroup.add(sillDecor);
    }
    // Dua bingkai foto keluarga di dinding belakang (di atas meja).
    for (const [px, py, rot, scale] of [
      [1.55, 2.05, 0, 1],
      [2.15, 1.88, -0.08, 0.82],
    ] as const) {
      const frame = new THREE.Group();
      frame.position.set(px, py, BACK_WALL_Z + 0.08);
      frame.rotation.z = rot;
      frame.scale.setScalar(scale);
      const picture = this.assets?.create('family_photo');
      if (picture) {
        picture.position.y = -0.17;
        frame.add(picture);
      } else {
        addBox(frame, 0.42, 0.34, 0.03, 0, 0, 0, m.woodDark);
        const face = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.26), photoMat);
        face.position.z = 0.018;
        frame.add(face);
      }
      this.backWallGroup.add(frame);
    }
    // Jam dinding di atas kasur.
    const newClock = this.assets?.create('wall_clock');
    const clock = newClock ?? buildOwnerWallClock(m, clockFaceMat);
    clock.position.set(-2.15, newClock ? 1.86 : 2.05, BACK_WALL_Z + 0.08);
    this.backWallGroup.add(clock);
    // Lis plafon kayu.
    addBox(this.backWallGroup, ROOM_HALF_W * 2, 0.08, 0.06, 0, 2.95, BACK_WALL_Z + 0.07, m.wallTrim, false, true);
    batchOwnerHouseParts(this.backWallGroup);
    this.group.add(this.backWallGroup);

    // Dinding kiri & kanan + lis plafon + kalender & gantungan baju.
    const leftWall = ownerWallTiles(this.assets, ROOM_HALF_D * 2, -ROOM_HALF_W + 0.12, 0, Math.PI / 2);
    if (leftWall) this.leftWallGroup.add(leftWall);
    else addBox(this.leftWallGroup, WALL_T, WALL_H, ROOM_HALF_D * 2, -ROOM_HALF_W + 0.06, WALL_H / 2, 0, m.wall);
    addBox(this.leftWallGroup, 0.08, 0.08, ROOM_HALF_D * 2, -ROOM_HALF_W + 0.12, 2.95, 0, m.wallTrim, false, true);

    const rightWall = ownerWallTiles(this.assets, ROOM_HALF_D * 2, ROOM_HALF_W - 0.12, 0, -Math.PI / 2);
    if (rightWall) this.rightWallGroup.add(rightWall);
    else addBox(this.rightWallGroup, WALL_T, WALL_H, ROOM_HALF_D * 2, ROOM_HALF_W - 0.06, WALL_H / 2, 0, m.wall);
    addBox(this.rightWallGroup, 0.08, 0.08, ROOM_HALF_D * 2, ROOM_HALF_W - 0.12, 2.95, 0, m.wallTrim, false, true);
    const newCalendar = this.assets?.create('calendar');
    const calendar = newCalendar ?? buildOwnerWallCalendar(m, calendarMat);
    calendar.position.set(ROOM_HALF_W - 0.145, newCalendar ? 1.65 : 1.85, -1.5);
    calendar.rotation.y = -Math.PI / 2;
    this.rightWallGroup.add(calendar);
    const newHooks = this.assets?.create('coat_hooks');
    const hooks = newHooks ?? buildOwnerCoatHooks(m);
    hooks.position.set(ROOM_HALF_W - 0.145, newHooks ? 1.29 : 1.78, 2.1);
    hooks.rotation.y = -Math.PI / 2;
    this.rightWallGroup.add(hooks);
    batchOwnerHouseParts(this.rightWallGroup);
    this.rightWallGroup.position.x = this.annexWidth;
    this.group.add(this.leftWallGroup, this.rightWallGroup);

    // Tiang sudut depan (sisi depan sengaja terbuka supaya kamera leluasa melihat masuk).
    for (const px of [-ROOM_HALF_W + 0.12, ROOM_HALF_W - 0.12 + this.annexWidth]) {
      addBox(this.overhead, 0.2, WALL_H, 0.2, px, WALL_H / 2, FRONT_DOOR_Z, m.wallTrim);
    }

    // Pintu keluar di sisi depan dengan kusen, engsel, & pelat tendang.
    const doorGroup = new THREE.Group();
    doorGroup.position.set(0, 0, FRONT_DOOR_Z);
    const door = this.assets?.create('door');
    if (door) {
      door.rotation.y = Math.PI;
      doorGroup.add(door);
    } else {
      const doorMat = new THREE.MeshStandardMaterial({ color: 0x2f6f5e, roughness: 0.72 });
      const doorPanelMat = new THREE.MeshStandardMaterial({ color: 0x275c4f, roughness: 0.74 });
      addBox(doorGroup, 0.1, 2.24, 0.16, -0.52, 1.12, 0, m.woodDark);
      addBox(doorGroup, 0.1, 2.24, 0.16, 0.52, 1.12, 0, m.woodDark);
      addBox(doorGroup, 1.14, 0.1, 0.16, 0, 2.2, 0, m.woodDark);
      addBox(doorGroup, 0.07, 2.32, 0.07, -0.6, 1.16, 0.02, m.woodDark);
      addBox(doorGroup, 0.07, 2.32, 0.07, 0.6, 1.16, 0.02, m.woodDark);
      addBox(doorGroup, 1.27, 0.07, 0.07, 0, 2.3, 0.02, m.woodDark);
      addBox(doorGroup, 0.9, 2.08, 0.08, 0, 1.04, 0, doorMat);
      addBox(doorGroup, 0.68, 0.8, 0.03, 0, 1.38, -0.055, doorPanelMat, false, false);
      addBox(doorGroup, 0.68, 0.72, 0.03, 0, 0.52, -0.055, doorPanelMat, false, false);
      addBox(doorGroup, 0.86, 0.16, 0.02, 0, 0.18, 0.055, m.metalSteel, false, false);
      for (const hy of [0.45, 1.1, 1.75]) {
        addBox(doorGroup, 0.035, 0.11, 0.028, -0.465, hy, 0.05, m.brass, false, false);
      }
      addSphere(doorGroup, 0.05, 0.34, 1.02, -0.09, m.brass, 8, 5, false, false);
    }
    batchOwnerHouseParts(doorGroup);
    tagInteractable(doorGroup, {
      id: 'owner_room_exit_door',
      kind: 'owner_room_exit',
      label: 'Keluar Rumah Juragan',
    });
    g.add(doorGroup);
    this.interactables.push(doorGroup);

    // Saklar lampu di dinding kiri dekat pintu (seperti saklar kamar kos).
    const switchGroup = new THREE.Group();
    switchGroup.position.set(-ROOM_HALF_W + 0.13, 1.32, 2.0);
    const wallSwitch = this.assets?.create('wall_switch');
    if (wallSwitch) {
      wallSwitch.rotation.y = Math.PI / 2;
      wallSwitch.position.y = -0.09;
      switchGroup.add(wallSwitch);
    } else {
      addBox(switchGroup, 0.03, 0.2, 0.13, 0, 0, 0, m.white, false);
      addBox(switchGroup, 0.05, 0.085, 0.055, 0.03, 0.02, 0, m.dark, false, false);
    }
    tagInteractable(switchGroup, {
      id: 'owner_room_light_switch',
      kind: 'owner_room_switch',
      label: 'Saklar Lampu Rumah',
    });
    this.leftWallGroup.add(switchGroup);
    this.interactables.push(switchGroup);

    // Lampu gantung hangat di tengah ruangan (terang saat malam, lembut saat siang).
    this.lamp.position.set(0, 2.5, 0.1);
    g.add(this.lamp);
    const pendant = this.assets?.create('pendant_light');
    if (pendant) {
      pendant.position.set(0, 3.04, 0.1);
      pendant.traverse(obj => {
        if (!(obj instanceof THREE.Mesh)) return;
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const mat of mats) {
          if (mat instanceof THREE.MeshStandardMaterial && mat.name === 'Pillow linen') {
            mat.emissive.setHex(0xffd9a1);
            mat.emissiveIntensity = BULB_ON_EMISSIVE;
            this.bulbMat = mat;
          }
        }
      });
      this.overhead.add(pendant);
      g.add(this.overhead);
    } else {
      const bulbMat = new THREE.MeshStandardMaterial({
        color: 0xfff6dc,
        roughness: 0.4,
        emissive: new THREE.Color(0xffd9a1),
        emissiveIntensity: BULB_ON_EMISSIVE,
      });
      this.bulbMat = bulbMat;
      addSphere(this.overhead, 0.11, 0, 2.58, 0.1, bulbMat, 8, 6, false, false);
      const ceilingPlateMat = new THREE.MeshStandardMaterial({
        color: 0xfff3d6,
        roughness: 0.5,
        emissive: new THREE.Color(0xffe0a3),
        emissiveIntensity: 0.85,
      });
      const ceilingPlate = new THREE.Mesh(
        new THREE.CylinderGeometry(0.14, 0.26, 0.12, 12),
        ceilingPlateMat
      );
      ceilingPlate.position.set(0, 2.92, 0.1);
      this.overhead.add(ceilingPlate);
      g.add(this.overhead);
      addBox(this.overhead, 0.03, 0.3, 0.03, 0, 2.74, 0.1, m.woodDark, false, false);
    }

    // Keset pintu anyaman "Selamat Datang".
    const mat = this.assets?.create('doormat');
    if (mat) {
      mat.position.set(0, 0.002, 2.15);
      g.add(mat);
    } else {
      addBox(g, 1, 0.02, 0.44, 0, 0.02, 2.15, m.woodDark, false);
      addPlane(g, 1, 0.44, 0, 0.031, 2.15, doorMatTopMat, false, true).rotation.x = -Math.PI / 2;
    }
  }

  private buildFurniture(
    photoMat: THREE.Material,
    ledgerMat: THREE.Material,
    rugTopMat: THREE.Material
  ): void {
    const m = this.materials;
    const addPiece = this.layout.add;

    const newBed = this.progress.bed === 1 ? this.assets?.create('bed') : undefined;
    if (newBed) newBed.scale.set(0.99, 0.94, 1);
    // Root tetap tanpa scale agar sistem dekor & titik animasi menggunakan koordinat lama.
    const bed = newBed ? new THREE.Group().add(newBed) : buildOwnerBed(m, this.progress.bed);
    addPiece('bed', bed, OWNER_ROOM_BED_LOCAL.x, OWNER_ROOM_BED_LOCAL.z, 0, [1.28, 2.16]);
    tagInteractable(bed, {
      id: 'owner_room_bed',
      kind: 'owner_room_bed',
      label: 'Tidur di Kasur Rumah Juragan',
    });
    this.interactables.push(bed);

    if (this.progress.bed > 1) {
      addPiece('slippers', buildOwnerSlippers(m), -1.28, -0.66, 0.32);
      addPiece('nightstand', buildOwnerBedsideTable(m, this.progress.bed), -1.05, -2.25, 0, [0.46, 0.4]);
    }

    const desk = this.buildDesk(ledgerMat);
    addPiece('desk', desk, 1.85, -2.2, 0, [1.16, 0.6]);
    tagInteractable(desk, {
      id: 'owner_room_desk',
      kind: 'owner_room_desk',
      label: 'Baca Buku Catatan Juragan',
    });
    this.interactables.push(desk);

    addPiece(
      'chair', this.buildChair(),
      OWNER_ROOM_DESK_CHAIR_LOCAL.x,
      OWNER_ROOM_DESK_CHAIR_LOCAL.z,
      OWNER_ROOM_DESK_CHAIR_LOCAL.facingYaw
    );
    const newWardrobe = this.progress.storage === 1 ? this.assets?.create('wardrobe') : undefined;
    if (newWardrobe) {
      newWardrobe.rotation.y = -Math.PI / 2;
      newWardrobe.scale.set(1, 1, 0.84);
    }
    const wardrobe = newWardrobe ? new THREE.Group().add(newWardrobe) : buildOwnerWardrobe(m, this.progress.storage);
    addPiece('wardrobe', wardrobe, 3.12 + this.annexWidth, 0.6, 0, [0.64, 1.22]);
    const rug = this.assets?.create('rug');
    if (rug) rug.scale.set(1.4, 0.72, 1.08);
    addPiece('rug', rug ? new THREE.Group().add(rug) : buildOwnerRug(m, rugTopMat), 0, 0.35, 0);
    const plant = this.assets?.create('plant');
    if (plant) plant.scale.set(0.72, 0.91, 0.72);
    addPiece('plant', plant ? new THREE.Group().add(plant) : buildOwnerPlant(m), -2.95, 2.1, 0, [0.44, 0.4]);

    if (this.progress.desk > 1) {
      addPiece('bin', buildOwnerWasteBin(m), 1.46, -2.3, 0);
      addPiece('satchel', buildOwnerSatchel(m), 2.75, -2.33, -0.25, [0.4, 0.34]);
      addPiece('powerStrip', buildOwnerPowerStrip(m), 0.96, -2.43, 0);
    }
    if (this.progress.storage > 1) {
      addPiece('cabinet', buildOwnerLowCabinet(m, this.progress.storage), 0, -2.34, 0, [1.32, 0.4]);
      addPiece('bookshelf', buildOwnerBookshelf(m, photoMat, this.progress.storage), -3.3, 0.85, Math.PI / 2, [0.4, 1]);
      addPiece('hamper', buildOwnerHamper(m), 3.18, 2.0, 0, [0.5, 0.5]);
    }
    if (this.progress.house > 1) {
      addPiece('fan', buildOwnerFan(m), 2.55, 1.65, -0.4, [0.5, 0.5]);
    }
  }

  private buildDesk(ledgerMat: THREE.Material): THREE.Group {
    const assets = this.assets;
    if (this.progress.desk === 1 && assets?.has('desk') && assets.has('ledger') && assets.has('desk_lamp')) {
      const desk = assets.create('desk');
      const ledger = assets.create('ledger');
      const lamp = assets.create('desk_lamp');
      if (desk && ledger && lamp) {
        desk.scale.set(1, 0.987, 0.985);
        ledger.position.set(-0.09, 0.758, 0.075);
        lamp.position.set(0.39, 0.758, -0.14);
        return new THREE.Group().add(desk, ledger, lamp);
      }
    }
    return buildOwnerDesk(this.materials, ledgerMat, this.progress.desk);
  }

  private buildChair(): THREE.Group {
    const chair = this.progress.desk === 1 ? this.assets?.create('chair') : undefined;
    if (!chair) return buildOwnerChair(this.materials, this.progress.desk);
    chair.scale.set(1, 0.93, 0.93);
    return new THREE.Group().add(chair);
  }

  setDecorView(x: number, z: number) {
    this.backWallGroup.visible = z >= 0;
    this.leftWallGroup.visible = x >= 0;
    this.rightWallGroup.visible = x <= 0;
  }

  setEditing(active: boolean) {
    this.layout.setEditing(active);
    this.overhead.visible = !active;
    this.backWallGroup.visible = true;
    this.leftWallGroup.visible = true;
    this.rightWallGroup.visible = true;
    this.interactables[0].visible = !active;
  }

  /** Objek interaktif rumah (pintu keluar, kasur, meja) untuk didaftarkan ke dunia. */
  public getInteractables(): THREE.Object3D[] {
    return this.interactables;
  }

  /** Lampu rumah ikut jam in-game: terang hangat saat gelap, lembut saat siang terang. */
  public setLampForHour(hour: number): void {
    const h = ((hour % 24) + 24) % 24;
    const dark = h < 6.5 || h >= 17;
    if (dark === this.lampNight) return;
    this.lampNight = dark;
    this.applyLampIntensity();
  }

  /** Tekan saklar lampu rumah; mengembalikan status baru (true = menyala). */
  public get lampEnabled(): boolean { return this.lampOn; }

  public toggleLamp(): boolean {
    this.lampOn = !this.lampOn;
    this.applyLampIntensity();
    return this.lampOn;
  }

  private applyLampIntensity(): void {
    const target = this.lampOn ? (this.lampNight ? LAMP_NIGHT_INTENSITY : LAMP_DAY_INTENSITY) : 0;
    if (this.lamp.intensity !== target) this.lamp.intensity = target;
    if (this.annexLamp && this.annexLamp.intensity !== target) this.annexLamp.intensity = target;
    if (this.bulbMat) {
      const emissive = this.lampOn ? BULB_ON_EMISSIVE : BULB_OFF_EMISSIVE;
      if (this.bulbMat.emissiveIntensity !== emissive) this.bulbMat.emissiveIntensity = emissive;
    }
  }

  /**
   * 360° cutaway: sembunyikan dinding yang berada di antara kamera & Juragan supaya
   * kamera bisa diputar bebas tanpa terhalang. Zero-allocation (hanya angka).
   */
  public updateWallCutaway(camX: number, camZ: number, playerX: number, playerZ: number): void {
    const ox = OWNER_ROOM_ORIGIN_X;
    const oz = OWNER_ROOM_ORIGIN_Z;
    this.backWallGroup.visible = !segmentIntersectsBox2D(
      camX,
      camZ,
      playerX,
      playerZ,
      ox - ROOM_HALF_W,
      ox + ROOM_HALF_W + this.annexWidth,
      oz - ROOM_HALF_D - 0.02,
      oz - ROOM_HALF_D + 0.2
    );
    this.leftWallGroup.visible = !segmentIntersectsBox2D(
      camX,
      camZ,
      playerX,
      playerZ,
      ox - ROOM_HALF_W - 0.02,
      ox - ROOM_HALF_W + 0.14,
      oz - ROOM_HALF_D,
      oz + ROOM_HALF_D
    );
    this.rightWallGroup.visible = !segmentIntersectsBox2D(
      camX,
      camZ,
      playerX,
      playerZ,
      ox + ROOM_HALF_W + this.annexWidth - 0.14,
      ox + ROOM_HALF_W + this.annexWidth + 0.02,
      oz - ROOM_HALF_D,
      oz + ROOM_HALF_D
    );
  }
}
