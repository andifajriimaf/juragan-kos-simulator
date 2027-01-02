import { deferAbsentVisual } from './marketTransforms.ts';
import { warmActorLod } from '../characters/actorLod.ts';
// Warga & pedagang di Pasar Kampung RT 04: satu penjual berdiri di depan tiap kios/ruko
// (pembelian lewat obrolan dengan penjualnya), sisanya warga yang berjalan satu arah
// di trotoar utara & selatan pasar lalu masuk lagi dari ujung seberang saat sampai ujung
// (sama seperti pejalan kaki depan kos, tidak berbalik arah).
// Karakter memakai loader yang sama dengan pejalan kaki depan kos, dan pembaruan
// animasi memakai satu `update(dt)` tanpa alokasi per frame.

import { activeActorCount, computeStreetCrowdLevels, isPedestrianNight } from '../streetCrowdSchedule.ts';
import { marketPoseStep, type MarketPosition } from './marketAnimation';
import { MarketUmbrellas } from './marketUmbrellas.ts';
import type { MarketEntrance } from './marketEntrance';
import { MarketNpcShadow } from './marketNpcShadow';
import * as THREE from 'three';
import type { MarketShopId } from '../../types';
import { type AnimatedFbxCharacter, quaterniusChars } from '../QuaterniusCharacterLoader';
import { tagInteractable } from '../kosUtils';
import type { AABB } from '../KosWorld';
import { getMarketGroundY, MARKET_NORTH_SELLER_Z, MARKET_SOUTH_SELLER_Z } from './marketGround';
import { isMarketShopOpen } from '../../game/sideZone/marketHours';
import { defaultNpcModel } from '../tenantModels';
import { loadMarketV4Npc, marketV4NpcUrl } from './marketV4Assets';

export interface MarketVillagerHost {
  readonly entrances: readonly MarketEntrance[];
  readonly scene: THREE.Scene;
  readonly interactables: THREE.Object3D[];
  /** Daftar collider zona pasar; tiap warga menambahkan kotak solidnya sendiri. */
  readonly colliders: AABB[];
}

/** Setengah lebar kotak tabrakan warga (sama dengan aktor ber-rig di KosKita). */
const VILLAGER_COLLIDER_HALF = 0.28;

/** Satu warga pasar: pedagang yang berdiri atau pejalan satu arah di trotoar. */
interface MarketVillagerSpec {
  id: string;
  name: string;
  asset: string;
  height: number;
  role: string;
  gender: 'male' | 'female';
  shirt: number;
  pants: number;
  skin: number;
  hair: number;
  /** Posisi awal (x, z). */
  x: number;
  z: number;
  /** Hadapan karakter (radian). */
  yaw: number;
  /** Kecepatan jalan; 0 = berdiri menjaga dagangan. */
  speed: number;
  /** Batas ujung kiri-kanan saat berjalan; sampai ujung, pejalan masuk lagi dari ujung seberang. */
  minX: number;
  maxX: number;
  /** Toko Pasar RT 04 yang dijaga penjual ini (khusus pedagang yang berdiri). */
  marketShop?: MarketShopId;
  /** Urutan masuk saat ramai, bergantian antar trotoar meski model dimuat asinkron. */
  walkRank?: number;
}

export interface MarketVillagers {
  /** Menunggu karakter GLB selesai dimuat; aman dipanggil sekali saja. */
  load(immediate?: boolean): void;
  warmRainMaterial(): void;
  warmIndices(): Promise<unknown>;
  prepareRain(camera: THREE.Camera): void;
  prepareShadows(camera: THREE.Camera, refresh: boolean): boolean;
  restoreShadows(): void;
  /** Animasi jalan/idle + pejalan yang sampai ujung masuk lagi dari ujung seberang (nol alokasi). */
  update(dt: number, playerPos?: MarketPosition, camera?: THREE.Camera): void;
  /** Masuk peta saat malam tidak mengulang animasi pulang. */
  resetForEntry(): void;
  syncOpenHours(timeOfDay: number): void;
  /** Payung muncul saat hujan, sama seperti pejalan kaki depan kos. */
  setRaining(isRaining: boolean): void;
  /** Lepas mixer & karakter saat scene pasar dibuang. */
  dispose(): void;
}

const UMBRELLA_COLORS = [0xef4444, 0x3b82f6, 0xf59e0b, 0x10b981] as const;

/**
 * Warga pasar: 7 penjual berdiri menjaga tiap kios/ruko + 4 pejalan di kedua trotoar.
 * Satu penjual per toko: Bibit & Tani, Pancing & Tas, Furnitur & Mebel, Elektronik,
 * Sanitasi, Cat/Dekor/Material, & Pet Shop.
 * Posisi mengikuti tata letak pasar (pedagang berdiri di depan ruko pada trotoar masing-masing,
 * pejalan memakai dua lajur terpisah di tiap trotoar).
 */
const MARKET_VILLAGER_SPECS: readonly MarketVillagerSpec[] = [
  {
    id: 'market_villager_seed',
    name: 'Bu Tarmi',
    asset: 'tarmi',
    height: 1.57,
    role: 'Pedagang Bibit & Tani',
    gender: 'female',
    shirt: 0x15803d,
    pants: 0x365314,
    skin: 0xd9a066,
    hair: 0x2f221a,
    x: -13.4,
    z: MARKET_NORTH_SELLER_Z,
    yaw: 0,
    speed: 0,
    minX: -13.4,
    maxX: -13.4,
    marketShop: 'seed',
  },
  {
    id: 'market_villager_fishing',
    name: 'Bang Ujang',
    asset: 'ujang',
    height: 1.7,
    role: 'Penjaga Toko Pancing',
    gender: 'male',
    shirt: 0x0369a1,
    pants: 0x1e293b,
    skin: 0xc9884e,
    hair: 0x1c1917,
    x: -3.1,
    z: MARKET_NORTH_SELLER_Z,
    yaw: 0,
    speed: 0,
    minX: -3.1,
    maxX: -3.1,
    marketShop: 'fishing',
  },
  {
    id: 'market_villager_furniture',
    name: 'Pak Harun',
    asset: 'harun',
    height: 1.67,
    role: 'Pemilik Toko Mebel',
    gender: 'male',
    shirt: 0x9a3412,
    pants: 0x292524,
    skin: 0xb87a4b,
    hair: 0x111827,
    x: 7.0,
    z: MARKET_NORTH_SELLER_Z,
    yaw: 0,
    speed: 0,
    minX: 7.0,
    maxX: 7.0,
    marketShop: 'furniture',
  },
  {
    id: 'market_villager_electronics',
    name: 'Pak Darma',
    asset: 'darma',
    height: 1.72,
    role: 'Penjual Toko Elektronik',
    gender: 'male',
    shirt: 0x0e7490,
    pants: 0x1e293b,
    skin: 0xd6a271,
    hair: 0x1f2937,
    x: 14.4,
    z: MARKET_NORTH_SELLER_Z,
    yaw: 0,
    speed: 0,
    minX: 14.4,
    maxX: 14.4,
    marketShop: 'electronics',
  },
  {
    id: 'market_villager_sanitation',
    name: 'Bu Lilis',
    asset: 'lilis',
    height: 1.56,
    role: 'Penjual Toko Sanitasi',
    gender: 'female',
    shirt: 0x14b8a6,
    pants: 0x334155,
    skin: 0xe0b184,
    hair: 0x1f2937,
    x: -12.7,
    z: MARKET_SOUTH_SELLER_Z,
    yaw: Math.PI,
    speed: 0,
    minX: -12.7,
    maxX: -12.7,
    marketShop: 'sanitation',
  },
  {
    id: 'market_villager_decor_material',
    name: 'Bu Wati',
    asset: 'wati',
    height: 1.6,
    role: 'Penjual Toko Cat & Material',
    gender: 'female',
    shirt: 0xc2410c,
    pants: 0x44403c,
    skin: 0xd9a066,
    hair: 0x111827,
    x: 0.9,
    z: MARKET_SOUTH_SELLER_Z,
    yaw: Math.PI,
    speed: 0,
    minX: 0.9,
    maxX: 0.9,
    marketShop: 'decor_material',
  },
  {
    id: 'market_villager_pet',
    name: 'Mbak Sinta',
    asset: 'sinta',
    height: 1.64,
    role: 'Penjaga Pet Shop',
    gender: 'female',
    shirt: 0x9333ea,
    pants: 0x1e293b,
    skin: 0xe8bd93,
    hair: 0x3f2a1d,
    x: 10.3,
    z: MARKET_SOUTH_SELLER_Z,
    yaw: Math.PI,
    speed: 0,
    minX: 10.3,
    maxX: 10.3,
    marketShop: 'pet',
  },
  {
    id: 'market_villager_walk_1',
    name: 'Mbak Rina',
    asset: 'rina',
    height: 1.64,
    role: 'Warga Belanja',
    gender: 'female',
    shirt: 0xdb2777,
    pants: 0x334155,
    skin: 0xe8bd93,
    hair: 0x1f2937,
    x: -14,
    walkRank: 1,
    z: 5.85,
    yaw: Math.PI / 2,
    speed: 1.25,
    minX: -20.5,
    maxX: 20.5,
  },
  {
    id: 'market_villager_walk_2',
    name: 'Mas Dedi',
    asset: 'dedi',
    height: 1.73,
    role: 'Warga Belanja',
    gender: 'male',
    shirt: 0x2563eb,
    pants: 0x1f2937,
    skin: 0xd6a271,
    hair: 0x111827,
    x: 6,
    walkRank: 3,
    z: 6.9,
    yaw: -Math.PI / 2,
    speed: 1.15,
    minX: -20.5,
    maxX: 20.5,
  },
  {
    id: 'market_villager_walk_3',
    name: 'Bu Yati',
    asset: 'yati',
    height: 1.53,
    role: 'Warga Belanja',
    gender: 'female',
    shirt: 0xf59e0b,
    pants: 0x44403c,
    skin: 0xc98f5f,
    hair: 0x292524,
    x: -8,
    walkRank: 4,
    z: 15.6,
    yaw: Math.PI / 2,
    speed: 1.1,
    minX: -18,
    maxX: 18,
  },
  {
    id: 'market_villager_walk_4',
    name: 'Koh Ahong',
    asset: 'ahong',
    height: 1.67,
    role: 'Warga Belanja',
    gender: 'male',
    shirt: 0x0f766e,
    pants: 0x1e293b,
    skin: 0xe2b98d,
    hair: 0x0b0b0b,
    x: 12,
    walkRank: 2,
    z: 16.65,
    yaw: -Math.PI / 2,
    speed: 1.3,
    minX: -18,
    maxX: 18,
  },
];

interface MarketVillagerEntity {
  poseElapsed: number;
  outside: boolean;
  rig: AnimatedFbxCharacter;
  release?: () => void;
  spec: MarketVillagerSpec;
  dir: 1 | -1;
  umbrellaColor: number;
  collider: AABB;
  entrance?: MarketEntrance;
  present: boolean;
}

export function buildMarketVillagers(host: MarketVillagerHost): MarketVillagers {
  const villagers: MarketVillagerEntity[] = [];
  const sellers = new Map<MarketShopId, MarketVillagerEntity>();
  const umbrellas = new MarketUmbrellas();
  const shadows = new MarketNpcShadow();
  let frame = 0;
  let raining = false;
  let disposed = false;
  const indices: Promise<void>[] = [];
  let loadTimer = 0;
  let started = false;
  let lastOpenMinute = -1;
  let currentTimeOfDay = 9;
  let entering = true;
  const walkerCount = MARKET_VILLAGER_SPECS.filter(spec => spec.walkRank !== undefined).length;
  const walkerLimit = () => activeActorCount(walkerCount, computeStreetCrowdLevels(currentTimeOfDay, raining).pedestrianDensity);
  let activeWalkers = walkerLimit();

  const attachCollider = (collider: AABB): void => {
    if (host.colliders.indexOf(collider) < 0) host.colliders.push(collider);
  };

  const syncCollider = (v: MarketVillagerEntity) => {
    const { x, z } = v.rig.group.position;
    v.collider.minX = x - VILLAGER_COLLIDER_HALF;
    v.collider.maxX = x + VILLAGER_COLLIDER_HALF;
    v.collider.minZ = z - VILLAGER_COLLIDER_HALF;
    v.collider.maxZ = z + VILLAGER_COLLIDER_HALF;
  };

  const setVillagerPresent = (v: MarketVillagerEntity, present: boolean): void => {
    if (v.present === present) return;
    v.poseElapsed = 0;
    v.present = present;
    v.rig.group.visible = present;
    if (present) {
      const x = v.spec.speed === 0 ? v.spec.x : v.dir === 1 ? v.spec.minX : v.spec.maxX;
      v.rig.group.position.set(x, getMarketGroundY(x, v.spec.z), v.spec.z);
      syncCollider(v);
      v.rig.group.rotation.y = v.spec.yaw;
      attachCollider(v.collider);
    } else {
      const idx = host.colliders.indexOf(v.collider);
      if (idx >= 0) host.colliders.splice(idx, 1);
    }
  };

  const syncWalkers = () => {
    activeWalkers = walkerLimit();
    const night = isPedestrianNight(currentTimeOfDay);
    for (const v of villagers) {
      // Sore hari tunggu ujung jalur. Saat malam lepas juga collider yang tersisa.
      if (v.spec.walkRank === undefined) continue;
      if (night || v.spec.walkRank <= activeWalkers) setVillagerPresent(v, !night);
    }
  };

  const mount = (rig: AnimatedFbxCharacter, spec: MarketVillagerSpec, index: number, release?: () => void) => {
    if (disposed) {
      if (release) release();
      else rig.dispose?.();
      return;
    }
    // Allocate the animation texture under the loader instead of at first visibility.
    rig.group.traverse(node => {
      if (node instanceof THREE.SkinnedMesh && !node.skeleton.boneTexture) node.skeleton.computeBoneTexture();
    });
    deferAbsentVisual(rig.group);
    const pending = warmActorLod(rig.group);
    if (pending) indices.push(pending);
    // Penjual hanya datang saat jam buka tokonya; di luar jam buka dia sudah pulang.
    const sellerShop = spec.marketShop;
    const present = sellerShop ? isMarketShopOpen(sellerShop, currentTimeOfDay) : (spec.walkRank ?? 1) <= activeWalkers;
    rig.group.position.set(spec.x, getMarketGroundY(spec.x, spec.z), spec.z);
    rig.group.rotation.y = spec.yaw;
    rig.group.visible = present;
    rig.setWalking(spec.speed > 0);
    tagInteractable(rig.group, {
      id: spec.id,
      kind: 'street_npc',
      label: spec.marketShop
        ? `🛒 Beli di ${spec.name} (${spec.role})`
        : `Ngobrol dengan ${spec.name} (${spec.role})`,
      npcName: spec.name,
      npcRole: spec.role,
      npcModel: release
        ? { glb: marketV4NpcUrl(spec.asset), height: spec.height, gender: spec.gender }
        : defaultNpcModel(spec.gender),
      ...(spec.marketShop ? { marketShop: spec.marketShop } : {}),
    });
    const umbrellaColor = UMBRELLA_COLORS[index % UMBRELLA_COLORS.length];
    rig.setUmbrella(raining, umbrellaColor);
    host.scene.add(rig.group);
    if (raining) umbrellas.register(host.scene, rig.group, MARKET_VILLAGER_SPECS.length);
    if (!sellerShop || present) host.interactables.push(rig.group);
    // Warga solid: pemain tidak bisa menembus pedagang/pejalan pasar.
    const collider: AABB = {
      minX: spec.x - VILLAGER_COLLIDER_HALF,
      maxX: spec.x + VILLAGER_COLLIDER_HALF,
      minZ: spec.z - VILLAGER_COLLIDER_HALF,
      maxZ: spec.z + VILLAGER_COLLIDER_HALF,
      floor: 1,
    };
    if (present) attachCollider(collider);
    // Hadapan +π/2 berarti menghadap +X (jalan ke +X), -π/2 menghadap -X.
    // Pejalan kaki berjalan searah hadapannya, tanpa berbalik arah di ujung.
    const entrance = sellerShop ? host.entrances.find(e => e.shop === sellerShop) : undefined;
    const entity: MarketVillagerEntity = {
      entrance, poseElapsed: 0, outside: false, rig, release, spec,
      dir: spec.yaw > 0 ? 1 : -1, umbrellaColor, collider, present,
    };
    villagers.push(entity);
    if (sellerShop) sellers.set(sellerShop, entity);
  };

  const spawn = async (spec: MarketVillagerSpec, index: number): Promise<void> => {
    try {
      const loaded = await loadMarketV4Npc(spec.asset, spec.height, umbrellas.create);
      mount(loaded.rig, spec, index, loaded.release);
      return;
    } catch {
      if (disposed) return;
      // A failed V4 download still uses the existing shared lightweight NPC.
    }
    try {
      const rig = await quaterniusChars.createAsync({
        gender: spec.gender,
        outfitStyle: spec.gender === 'female' ? 'polo' : 'shirt',
        bodyBuild: 45,
        heightRatio: 47,
        accessory: 'none',
        skinColor: spec.skin,
        hairColor: spec.hair,
        shirtColor: spec.shirt,
        pantsColor: spec.pants,
      });
      mount(rig, spec, index);
    } catch {
      // Preserve the old failure behavior if both models cannot load.
    }
  };

  const loadLane = async (lane: number) => {
    // Max two unique models in flight. Sellers are first, followed by walkers.
    for (let i = lane; i < MARKET_VILLAGER_SPECS.length && !disposed; i += 2) {
      await spawn(MARKET_VILLAGER_SPECS[i], i);
    }
  };

  return {
    warmIndices: () => Promise.all(indices),
    warmRainMaterial() {
      // Three compiles hidden meshes too. One rig covers the shared hardware
      // and canopy shader variants without creating eleven umbrellas at boot.
      const first = villagers[0];
      if (raining || !first || first.rig.group.getObjectByName('marketUmbrella')) return;
      first.rig.setUmbrella(true, first.umbrellaColor);
      try {
        umbrellas.register(host.scene, first.rig.group, MARKET_VILLAGER_SPECS.length);
      } finally {
        first.rig.setUmbrella(false, first.umbrellaColor);
      }
    },
    prepareRain(camera) { if (raining) umbrellas.prepare(camera); },
    prepareShadows(camera, refresh) {
      shadows.begin(camera);
      if (!refresh) {
        for (const v of villagers) {
          if (shadows.prepare(v.rig.group, false)) {
            refresh = true;
            break;
          }
        }
      }
      if (!refresh && raining) refresh = umbrellas.prepareShadows(false);
      if (refresh) {
        if (raining) umbrellas.prepareShadows(true);
        shadows.reset();
        for (const v of villagers) shadows.prepare(v.rig.group, true);
      }
      return refresh;
    },
    restoreShadows() {
      umbrellas.restore();
      shadows.restore();
    },
    load(immediate = false) {
      if (disposed || (started && !loadTimer)) return;
      started = true;
      const begin = () => {
        loadTimer = 0;
        if (disposed) return;
        void loadLane(0);
        void loadLane(1);
      };
      if (immediate) {
        if (loadTimer) window.clearTimeout(loadTimer);
        begin();
      } else if (!loadTimer) {
        // Cinematic/preload can defer NPCs; portal readiness starts them immediately.
        loadTimer = window.setTimeout(begin, 1200);
      }
    },
    update(dt: number, playerPos?: MarketPosition, camera?: THREE.Camera) {
      if (dt <= 0) return;
      entering = false;
      frame++;
      // Controls have already moved the camera. Use this frame's frustum,
      // including the entire swept shadow, even in the no-shadow preset.
      if (camera) {
        camera.updateWorldMatrix(true, false);
        shadows.begin(camera);
      }
      for (let i = 0; i < villagers.length; i++) {
        const v = villagers[i];
        if (!v.rig.group.visible) continue;
        const pos = v.rig.group.position;
        if (!Number.isFinite(pos.x) || !Number.isFinite(pos.y) || !Number.isFinite(pos.z)) {
          pos.set(v.spec.x, getMarketGroundY(v.spec.x, v.spec.z), v.spec.z);
          syncCollider(v);
        }
        if (v.entrance?.closing) {
          if (v.entrance.advance(v.rig.group, dt)) {
            v.rig.setWalking(false);
            setVillagerPresent(v, false);
            continue;
          }
          syncCollider(v);
        }
        v.poseElapsed += dt;
        const step = v.spec.speed * dt * v.dir;
        const wraps = step > 0 ? pos.x + step >= v.spec.maxX : step < 0 && pos.x + step <= v.spec.minX;
        const outside = !!camera && !wraps && !shadows.intersects(pos);
        const poseDt = marketPoseStep(pos, playerPos, frame + i, v.poseElapsed, dt, outside, v.outside);
        v.outside = outside;
        if (poseDt > 0) {
          v.rig.update(poseDt);
          v.poseElapsed -= poseDt;
        }
        // Gerak dan tabrakan harus tetap sinkron setiap frame.
        if (v.spec.speed <= 0) continue;
        const g = v.rig.group;
        g.position.x += step;
        // Sampai di ujung trotoar: warga hilang & masuk lagi dari ujung seberang,
        // bukan berbalik arah (sama seperti pejalan kaki depan kos).
        if (wraps && v.spec.walkRank !== undefined && v.spec.walkRank > activeWalkers) {
          setVillagerPresent(v, false);
          continue;
        }
        if (wraps) g.position.x = v.dir === 1 ? v.spec.minX : v.spec.maxX;
        v.collider.minX = g.position.x - VILLAGER_COLLIDER_HALF;
        v.collider.maxX = g.position.x + VILLAGER_COLLIDER_HALF;
      }
    },
    resetForEntry() {
      entering = true;
      lastOpenMinute = -1;
    },
    syncOpenHours(timeOfDay: number) {
      if (!Number.isFinite(timeOfDay)) return;
      const normalized = ((timeOfDay % 24) + 24) % 24;
      const minute = Math.floor(normalized * 60);
      if (minute === lastOpenMinute) return;
      lastOpenMinute = minute;
      currentTimeOfDay = normalized;
      syncWalkers();
      for (const entrance of host.entrances) {
        const open = isMarketShopOpen(entrance.shop, normalized);
        // The notice still works if both NPC downloads failed.
        const seller = sellers.get(entrance.shop);
        const wasClosing = entrance.closing;
        entrance.sync(open, !entering && !!seller?.present);
        if (!seller) continue;
        if (wasClosing ? entrance.closing : seller.present === open) continue;
        const group = seller.rig.group;
        const index = host.interactables.indexOf(group);
        if (!open && index >= 0) host.interactables.splice(index, 1);
        if (open && index < 0) host.interactables.push(group);
        seller.rig.setWalking(entrance.closing);
        seller.rig.setUmbrella(raining && open, seller.umbrellaColor);
        if (raining && open) umbrellas.register(host.scene, group, MARKET_VILLAGER_SPECS.length);
        if (wasClosing) setVillagerPresent(seller, false);
        if (!entrance.closing) setVillagerPresent(seller, open);
      }
    },
    setRaining(isRaining: boolean) {
      if (raining === isRaining) return;
      raining = isRaining;
      syncWalkers();
      shadows.invalidateRain();
      for (let i = 0; i < villagers.length; i++) {
        villagers[i].rig.setUmbrella(raining && !villagers[i].entrance?.closing, villagers[i].umbrellaColor);
        if (raining) umbrellas.register(host.scene, villagers[i].rig.group, MARKET_VILLAGER_SPECS.length);
      }
    },
    dispose() {
      disposed = true;
      umbrellas.dispose();
      if (loadTimer) {
        window.clearTimeout(loadTimer);
        loadTimer = 0;
      }
      for (let i = 0; i < villagers.length; i++) {
        const v = villagers[i];
        if (v.release) v.release();
        else v.rig.dispose?.();
        v.rig.group.removeFromParent();
        const interaction = host.interactables.indexOf(v.rig.group);
        if (interaction >= 0) host.interactables.splice(interaction, 1);
        const idx = host.colliders.indexOf(v.collider);
        if (idx >= 0) host.colliders.splice(idx, 1);
      }
      sellers.clear();
      villagers.length = 0;
    },
  };
}
