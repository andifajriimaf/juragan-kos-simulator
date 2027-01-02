import { trimScenery } from './sideZone/marketScenery.ts';
import { setRigBounds } from './rigBounds.ts';
import { ROAD_CENTER_Z, FAR_CURB_Z, NEAR_WALK_Z } from '../game/core/streetLayout.ts';
import * as THREE from 'three';
import { mountCozyVehicle } from './cozyVehicles';
import { defaultNpcModel } from './tenantModels';
import { STREET_WALKER_POOL } from './streetWalkers';
import type { StreetWalkerEntity, TrafficVehicleEntity } from './streetTrafficSystem';
import { type AnimatedFbxCharacter, quaterniusChars } from './QuaterniusCharacterLoader';
import { tagInteractable } from './kosUtils';

export interface StreetLifeHost {
  readonly scene: THREE.Scene;
  readonly interactables: THREE.Object3D[];
  readonly isMobileGpu: boolean;
  readonly isRaining: boolean;
  readonly streetWalkerPool: typeof STREET_WALKER_POOL;
  readonly streetWalkers: StreetWalkerEntity[];
  readonly trafficVehicles: TrafficVehicleEntity[];
  applyWalkerTint(root: THREE.Object3D, tintHex: number): void;
  createKresekBag(): THREE.Group;
  buildRealisticCar(bodyColor: number, isMpv: boolean): { group: THREE.Group; wheels: THREE.Object3D[] };
  buildRealisticMotorbike(bodyColor: number, helmetColor: number): { group: THREE.Group; wheels: THREE.Object3D[] };
}

/** Satu kendaraan per arah. Muat berurutan setelah aset awal kos. */
export function buildStreetLifeWorld(host: StreetLifeHost): void {
  const slots = createProceduralStreetVehicles(host);
  buildStreetPedestrians(host);
  void (async () => {
    for (const slot of slots) {
      const delay = slot.kind === 'car' ? (host.isMobileGpu ? 3200 : 1600) : (host.isMobileGpu ? 700 : 350);
      await new Promise<void>((resolve) => setTimeout(resolve, delay));
      if (!slot.group.parent || !host.trafficVehicles.includes(slot)) continue;
      try {
        const wheels = await mountCozyVehicle(slot.group, slot.kind === 'bike' ? 'scooter' : 'city', host.isMobileGpu);
        if (!wheels.length) continue;
        slot.wheels = wheels;
        // Only the dedicated, rigid body index. Axles, rider and beam are independent.
        const body = slot.group.getObjectByName('Body');
        if (!(body instanceof THREE.Mesh) || body.castShadow || !body.geometry.index) continue;
        const count = body.geometry.index.count;
        const stride = 3 * 128;
        const runs: number[] = [];
        for (let i = 0; i < count; i += stride) runs.push(Math.min(stride, count - i));
        trimScenery(body, runs, 0, 1);
      } catch {
        // Pertahankan kendaraan prosedural bila GLB gagal dimuat.
      }
    }
  })();
}

function buildStreetPedestrians(host: StreetLifeHost): void {
  // 2. Friendly pedestrian NPCs walking along the sidewalk in front of & across the kos (clickable to chat!)
  // Empat slot tersedia. Jadwal menentukan berapa yang boleh masuk dari ujung jalan.
  const walkerLanes: { laneZ: number; dir: 1 | -1; speed: number }[] = [
    { laneZ: NEAR_WALK_Z - 0.5, dir: 1, speed: 1.45 },
    { laneZ: NEAR_WALK_Z + 0.5, dir: -1, speed: 1.25 },
    { laneZ: FAR_CURB_Z + 1.34, dir: 1, speed: 1.35 },
    { laneZ: FAR_CURB_Z + 0.45, dir: -1, speed: 1.3 },
  ];
  const walkerSpecs = walkerLanes.map((lane, idx) => ({
    ...host.streetWalkerPool[idx],
    ...lane,
    poolIdx: idx,
  }));
  const mountWalker = (rig: AnimatedFbxCharacter, w: (typeof walkerSpecs)[number], idx: number, useGlb: boolean) => {
    host.applyWalkerTint(rig.group, w.tint);
    rig.group.visible = false;
    rig.group.rotation.y = w.dir === 1 ? Math.PI / 2 : -Math.PI / 2;
    rig.setWalking(true);
    setRigBounds(rig.group, w.glbHeight);
    tagInteractable(rig.group, {
      id: `street_npc_${idx}`,
      kind: 'street_npc',
      label: `Ngobrol dengan ${w.name} (${w.role})`,
      npcName: w.name,
      npcRole: w.role,
      npcModel: useGlb
        ? { gender: w.gender, glb: w.glb, height: w.glbHeight, tint: w.tint }
        : { ...defaultNpcModel(w.gender), tint: w.tint },
    });
    const umbrellaColors = [0xf38f7b, 0x81bfd7, 0xf4c36e, 0x79c6a4];
    const umbrellaColor = umbrellaColors[idx % umbrellaColors.length];
    rig.setUmbrella(host.isRaining, umbrellaColor);
    const kresekMesh = host.createKresekBag();
    rig.group.add(kresekMesh);
    host.scene.add(rig.group);
    host.interactables.push(rig.group);
    const walker: StreetWalkerEntity = {
      id: `street_npc_${idx}`,
      rig,
      umbrellaColor,
      speed: w.speed,
      dir: w.dir,
      laneZ: w.laneZ,
      zOffset: 0,
      spawnT: 0,
      kresekMesh,
      pecelPhase: 'walk',
      pecelTimer: 0,
      pecelCooldown: 0,
      poolIdx: w.poolIdx,
    };
    // Sisakan jalur yang bisa mampir ke Bu Dewi saat sore, terlepas dari urutan muat GLB.
    if (w.laneZ > ROAD_CENTER_Z && w.dir === 1) host.streetWalkers.unshift(walker);
    else host.streetWalkers.push(walker);
  };
  const spawnWalker = (w: (typeof walkerSpecs)[number], idx: number, useGlb = true) => {
    quaterniusChars
      .createAsync({
        gender: w.gender,
        streetUmbrella: true,
        outfitStyle: w.gender === 'female' ? 'polo' : 'shirt',
        bodyBuild: 42,
        heightRatio: 48,
        accessory: 'none',
        skinColor: 0xe6b89c,
        hairColor: 0x1c1917,
        shirtColor: w.shirt,
        pantsColor: 0x334155,
        ...(useGlb ? { customGlbUrl: w.glb, customGlbHeight: w.glbHeight } : {}),
      })
      .then((rig) => mountWalker(rig, w, idx, useGlb))
      .catch(() => {
        if (!useGlb) return;
        // A missing/broken GLB must never make the NPC disappear silently.
        console.warn(`Model untuk ${w.name} gagal dimuat, memakai karakter cadangan.`);
        spawnWalker(w, idx, false);
      });
  };
  // Di HP, spawn pejalan kaki GLB dijeda per orang agar create + clone skinned mesh tidak menumpuk.
  const walkerSpawnStaggerMs = host.isMobileGpu ? 260 : 0;
  window.setTimeout(() => {
    walkerSpecs.forEach((w, idx) => {
      if (walkerSpawnStaggerMs > 0) {
        window.setTimeout(() => spawnWalker(w, idx), idx * walkerSpawnStaggerMs);
      } else {
        spawnWalker(w, idx);
      }
    });
  }, 2500);
}

function createProceduralStreetVehicles(host: StreetLifeHost): TrafficVehicleEntity[] {
  const specs = [
    { kind: 'car', color: 0xf26656, x: -24, laneZ: ROAD_CENTER_Z - 1.75, dir: 1 },
    { kind: 'bike', color: 0xffb227, x: 8, laneZ: ROAD_CENTER_Z + 1.75, dir: -1 },
  ] as const;
  const slots: TrafficVehicleEntity[] = [];
  for (const v of specs) {
    const built = v.kind === 'bike'
      ? host.buildRealisticMotorbike(v.color, 0xf8faf9)
      : host.buildRealisticCar(v.color, false);
    built.group.position.set(v.x, 0.02, v.laneZ);
    built.group.rotation.y = v.dir === 1 ? 0 : Math.PI;
    host.scene.add(built.group);
    slots.push({
      kind: v.kind,
      group: built.group,
      wheels: built.wheels,
      baseSpeed: 5,
      currentSpeed: 5,
      dir: v.dir,
      laneZ: v.laneZ,
      halfLen: v.kind === 'bike' ? 1.08 : 1.99,
      halfWidth: v.kind === 'bike' ? 0.52 : 1.02,
      omelanSprite: null,
      omelanTimer: 0,
      lastOmelanIdx: -1,
    });
  }
  host.trafficVehicles.push(...slots);
  return slots;
}
