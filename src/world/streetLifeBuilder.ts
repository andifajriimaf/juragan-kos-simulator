import * as THREE from 'three';
import { createGltfLoader } from './gltfLoader';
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

/** Jeda antar-GLB kendaraan agar decode + splitCarWheelsIntoPivots tidak bikin freeze saat awal game. */
function waitStreetMs(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(() => {
      if (typeof requestAnimationFrame === 'function') {
        requestAnimationFrame(() => resolve());
      } else {
        resolve();
      }
    }, ms);
  });
}

/** Membangun lalu lintas kendaraan & pejalan kaki di jalan raya depan kos. */
export function buildStreetLifeWorld(host: StreetLifeHost): void {
  const { audiSlots, jeepSlots, bikeSlots } = createProceduralStreetVehicles(host);
  const gltfLoader = createGltfLoader();
  buildStreetPedestrians(host);

  // Tunda & antrekan upgrade GLB kendaraan supaya start game mulus (di HP menunggu antrean prop selesai).
  void (async () => {
    // Lazy-load (#4): kendaraan GLB non-awal, jangan rebut bandwidth/frame awal.
    await waitStreetMs(host.isMobileGpu ? 3200 : 1600);
    await mountCarGlbAsync(host, gltfLoader, './models/vehicles/audi_rs_q8.glb', audiSlots);
    await waitStreetMs(host.isMobileGpu ? 700 : 350);
    await mountCarGlbAsync(host, gltfLoader, './models/vehicles/jeep_compass.glb', jeepSlots);
    await waitStreetMs(host.isMobileGpu ? 700 : 350);
    await mountMotorbikeGlbAsync(host, gltfLoader, bikeSlots);
  })();
}

const carGlbTemplateCache = new Map<string, Promise<THREE.Object3D>>();

function loadCarGlbTemplate(
  gltfLoader: ReturnType<typeof createGltfLoader>,
  url: string
): Promise<THREE.Object3D> {
  let pending = carGlbTemplateCache.get(url);
  if (!pending) {
    pending = gltfLoader.loadAsync(url).then((gltf) => gltf.scene);
    carGlbTemplateCache.set(url, pending);
  }
  return pending;
}

/**
 * Pasang model mobil .glb realistis ke grup kendaraan prosedural + kembalikan pivot roda.
 * Dipakai bersama oleh lalu lintas jalan raya KosKita dan kendaraan Pasar RT 04.
 */
export async function upgradeGroupWithCarGlb(
  group: THREE.Group,
  url: string,
  color: number,
  isMobileGpu: boolean
): Promise<THREE.Object3D[]> {
  try {
    const template = await loadCarGlbTemplate(createGltfLoader(), url);
    return applyCarGlbTemplate(group, template, color, isMobileGpu);
  } catch {
    // Tetap pakai kendaraan prosedural bila GLB gagal dimuat.
    return [];
  }
}

function applyCarGlbTemplate(
  group: THREE.Group,
  template: THREE.Object3D,
  color: number,
  isMobileGpu: boolean
): THREE.Object3D[] {
  const clone = template.clone(true);
  const paintMat = new THREE.MeshStandardMaterial({
    color,
    roughness: 0.22,
    metalness: 0.55,
  });
  clone.traverse((child) => {
    if (!(child instanceof THREE.Mesh)) return;
    // Geometri & material template dipakai bersama klon zona lain (KosKita <-> Pasar): jangan ikut di-dispose.
    if (child.geometry) child.geometry.userData.shared = true;
    const srcMats = Array.isArray(child.material) ? child.material : [child.material];
    for (const m of srcMats) {
      if (m) m.userData.shared = true;
    }
    child.castShadow = !isMobileGpu;
    child.receiveShadow = true;
    if (child.name === 'CarPaint') {
      child.material = paintMat;
    } else if (child.name === 'Headlights') {
      child.material = new THREE.MeshStandardMaterial({
        color: 0xfffbeb,
        emissive: 0xfff6cc,
        emissiveIntensity: 1.6,
        roughness: 0.18,
      });
    } else if (child.name === 'Taillights') {
      child.material = new THREE.MeshStandardMaterial({
        color: 0xdc2626,
        emissive: 0xef4444,
        emissiveIntensity: 1.5,
        roughness: 0.2,
      });
    }
  });
  const wheels = splitCarWheelsIntoPivots(clone);
  const beam = group.getObjectByName('vehicle_headlight_beam');
  while (group.children.length > 0) {
    group.remove(group.children[0]);
  }
  group.add(clone);
  if (beam) group.add(beam);
  return wheels;
}

async function mountCarGlbAsync(
  host: StreetLifeHost,
  gltfLoader: ReturnType<typeof createGltfLoader>,
  url: string,
  slots: { group: THREE.Group; color: number; vehicleRefIdx: number }[]
): Promise<void> {
  try {
    const template = await loadCarGlbTemplate(gltfLoader, url);
    for (const slot of slots) {
      const wheels = applyCarGlbTemplate(slot.group, template, slot.color, host.isMobileGpu);
      host.trafficVehicles[slot.vehicleRefIdx].wheels = wheels;
    }
  } catch {
    // Tetap pakai kendaraan prosedural bila GLB gagal dimuat.
  }
}

async function mountMotorbikeGlbAsync(
  host: StreetLifeHost,
  gltfLoader: ReturnType<typeof createGltfLoader>,
  bikeSlots: { group: THREE.Group; color: number; vehicleRefIdx: number }[]
): Promise<void> {
  // Load realistic sport motorcycle (.glb) for road bikes while keeping seated rider & spinning wheels!
  try {
    const gltf = await gltfLoader.loadAsync('./models/vehicles/motor_sport.glb');
    const template = gltf.scene;
    for (const slot of bikeSlots) {
      const clone = template.clone(true);
      const paintMat = new THREE.MeshStandardMaterial({
        color: slot.color,
        roughness: 0.24,
        metalness: 0.52,
      });
      clone.traverse((child) => {
        if (!(child instanceof THREE.Mesh)) return;
        child.castShadow = !host.isMobileGpu;
        child.receiveShadow = true;
        const mats = Array.isArray(child.material) ? child.material : [child.material];
        const mapped = mats.map((m) => (m?.name === 'BikePaint' ? paintMat : m));
        child.material = Array.isArray(child.material) ? mapped : mapped[0];
      });
      // Extract front & rear wheel pivots (pneu & pneu_arr are Groups containing tire + rim) so bike tires spin smoothly!
      clone.updateMatrixWorld(true);
      const bikeWheels: THREE.Object3D[] = [];
      for (const wheelGroupName of ['pneu', 'pneu_arr']) {
        const wObj = clone.getObjectByName(wheelGroupName);
        if (!wObj || !wObj.parent) continue;
        const parentObj = wObj.parent;
        const box = new THREE.Box3().setFromObject(wObj);
        if (box.isEmpty()) continue;
        const worldCenter = new THREE.Vector3();
        box.getCenter(worldCenter);
        const localCenter = parentObj.worldToLocal(worldCenter.clone());
        const pivot = new THREE.Group();
        pivot.position.copy(localCenter);
        pivot.userData.spinAxis = 'x';
        pivot.userData.spinDir = -1;
        parentObj.add(pivot);
        pivot.updateMatrixWorld(true);
        pivot.attach(wObj);
        bikeWheels.push(pivot);
      }
      const rider = slot.group.getObjectByName('BikeRider');
      const beam = slot.group.getObjectByName('vehicle_headlight_beam');
      while (slot.group.children.length > 0) {
        slot.group.remove(slot.group.children[0]);
      }
      slot.group.add(clone);
      if (rider) slot.group.add(rider);
      if (beam) slot.group.add(beam);
      host.trafficVehicles[slot.vehicleRefIdx].wheels = bikeWheels;
    }
  } catch {
    // Tetap pakai motor prosedural bila GLB gagal dimuat.
  }
}

function buildStreetPedestrians(host: StreetLifeHost): void {
  // 2. Friendly pedestrian NPCs walking along the sidewalk in front of & across the kos (clickable to chat!)
  // Keep 4 active walkers on-screen for mobile thermals, rotating through 10 distinct neighborhood citizens on each wrap.
  const walkerLanes: { x: number; laneZ: number; dir: 1 | -1; speed: number }[] = [
    { x: -16, laneZ: 6.92, dir: 1, speed: 1.45 },
    { x: 18, laneZ: 6.92, dir: -1, speed: 1.25 },
    { x: -6, laneZ: 16.47, dir: 1, speed: 1.35 },
    { x: 12, laneZ: 16.47, dir: -1, speed: 1.3 },
  ];
  const walkerSpecs = walkerLanes.map((lane, idx) => ({
    ...host.streetWalkerPool[idx],
    ...lane,
    poolIdx: idx,
  }));
  const mountWalker = (rig: AnimatedFbxCharacter, w: (typeof walkerSpecs)[number], idx: number) => {
    host.applyWalkerTint(rig.group, w.tint);
    rig.group.position.set(w.x, 0.12, w.laneZ);
    rig.group.rotation.y = w.dir === 1 ? Math.PI / 2 : -Math.PI / 2;
    rig.setWalking(true);
    tagInteractable(rig.group, {
      id: `street_npc_${idx}`,
      kind: 'street_npc',
      label: `Ngobrol dengan ${w.name} (${w.role})`,
      npcName: w.name,
      npcRole: w.role,
    });
    const umbrellaColors = [0xef4444, 0x3b82f6, 0xf59e0b, 0x10b981];
    const umbrellaColor = umbrellaColors[idx % umbrellaColors.length];
    rig.setUmbrella(host.isRaining, umbrellaColor);
    const kresekMesh = host.createKresekBag();
    rig.group.add(kresekMesh);
    host.scene.add(rig.group);
    host.interactables.push(rig.group);
    host.streetWalkers.push({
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
    });
  };
  const spawnWalker = (w: (typeof walkerSpecs)[number], idx: number, useGlb = true) => {
    quaterniusChars
      .createAsync({
        gender: w.gender,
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
      .then((rig) => mountWalker(rig, w, idx))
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
function createProceduralStreetVehicles(host: StreetLifeHost) {
  // 1. Realistic stylized cars & motorbikes cruising along both road lanes!
  const vehicleSpecs: {
    kind: 'car' | 'mpv' | 'bike';
    color: number;
    helmet?: number;
    x: number;
    laneZ: number;
    dir: 1 | -1;
    speed: number;
  }[] = [
    // Aligned lane speeds (~5.0 m/s) centered cleanly inside widened 7m road (curbs at z=7.72 and z=14.72)
    { kind: 'car', color: 0xdc2626, x: -24, laneZ: 9.45, dir: 1, speed: 5.0 },
    { kind: 'bike', color: 0x0f172a, helmet: 0x16a34a, x: -6, laneZ: 9.45, dir: 1, speed: 5.0 },
    { kind: 'mpv', color: 0xf1f5f9, x: 14, laneZ: 9.45, dir: 1, speed: 5.0 },
    { kind: 'car', color: 0x1d4ed8, x: 26, laneZ: 12.95, dir: -1, speed: 5.0 },
    { kind: 'bike', color: 0xe11d48, helmet: 0xf8fafc, x: 8, laneZ: 12.95, dir: -1, speed: 5.0 },
    { kind: 'mpv', color: 0x1e293b, x: -12, laneZ: 12.95, dir: -1, speed: 5.0 },
  ];
  const audiSlots: { group: THREE.Group; color: number; vehicleRefIdx: number }[] = [];
  const jeepSlots: { group: THREE.Group; color: number; vehicleRefIdx: number }[] = [];
  const bikeSlots: { group: THREE.Group; color: number; vehicleRefIdx: number }[] = [];
  for (const v of vehicleSpecs) {
    const built =
      v.kind === 'bike'
        ? host.buildRealisticMotorbike(v.color, v.helmet ?? 0x1e293b)
        : host.buildRealisticCar(v.color, v.kind === 'mpv');
    built.group.position.set(v.x, 0.02, v.laneZ);
    built.group.rotation.y = v.dir === 1 ? 0 : Math.PI;
    host.scene.add(built.group);
    const refIdx = host.trafficVehicles.length;
    host.trafficVehicles.push({
      kind: v.kind,
      group: built.group,
      wheels: built.wheels,
      baseSpeed: v.speed,
      currentSpeed: v.speed,
      dir: v.dir,
      laneZ: v.laneZ,
      halfLen: v.kind === 'bike' ? 1.08 : 2.25,
      halfWidth: v.kind === 'bike' ? 0.52 : 1.02,
      omelanSprite: null,
      omelanTimer: 0,
      lastOmelanIdx: -1,
    });
    if (v.kind === 'car') {
      audiSlots.push({ group: built.group, color: v.color, vehicleRefIdx: refIdx });
    } else if (v.kind === 'mpv') {
      jeepSlots.push({ group: built.group, color: v.color, vehicleRefIdx: refIdx });
    } else {
      bikeSlots.push({ group: built.group, color: v.color, vehicleRefIdx: refIdx });
    }
  }
  return { audiSlots, jeepSlots, bikeSlots };
}

function bakeMeshToParentGeo(mesh: THREE.Mesh): THREE.BufferGeometry {
    mesh.updateMatrix();
    const src = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry;
    const posAttr = src.getAttribute('position');
    const normAttr = src.getAttribute('normal');
    const uvAttr = src.getAttribute('uv');
    const count = posAttr.count;
    const posOut = new Float32Array(count * 3);
    const normOut = normAttr ? new Float32Array(count * 3) : null;
    const uvOut = uvAttr ? new Float32Array(count * 2) : null;
    const v = new THREE.Vector3();
    const n = new THREE.Vector3();
    const uv = new THREE.Vector2();
    const normalMat = new THREE.Matrix3().getNormalMatrix(mesh.matrix);
    for (let i = 0; i < count; i++) {
      // fromBufferAttribute automatically de-normalizes KHR_mesh_quantization Int16 attributes
      v.fromBufferAttribute(posAttr, i).applyMatrix4(mesh.matrix);
      posOut[i * 3] = v.x;
      posOut[i * 3 + 1] = v.y;
      posOut[i * 3 + 2] = v.z;
      if (normAttr && normOut) {
        n.fromBufferAttribute(normAttr, i).applyMatrix3(normalMat).normalize();
        normOut[i * 3] = n.x;
        normOut[i * 3 + 1] = n.y;
        normOut[i * 3 + 2] = n.z;
      }
      if (uvAttr && uvOut) {
        uv.fromBufferAttribute(uvAttr as THREE.BufferAttribute, i);
        uvOut[i * 2] = uv.x;
        uvOut[i * 2 + 1] = uv.y;
      }
    }
    const baked = new THREE.BufferGeometry();
    baked.setAttribute('position', new THREE.BufferAttribute(posOut, 3));
    if (normOut) baked.setAttribute('normal', new THREE.BufferAttribute(normOut, 3));
    else baked.computeVertexNormals();
    if (uvOut) baked.setAttribute('uv', new THREE.BufferAttribute(uvOut, 2));
    return baked;
}

function splitCarWheelsIntoPivots(root: THREE.Object3D): THREE.Object3D[] {
    // Prefer pre-pivoted wheel nodes (e.g. jeep_compass.glb Wheel_FL/FR/BL/BR) for zero runtime splitting cost
    const namedWheels: THREE.Object3D[] = [];
    for (const wn of ['Wheel_FL', 'Wheel_FR', 'Wheel_BL', 'Wheel_BR']) {
      const w = root.getObjectByName(wn);
      if (w) {
        w.userData.spinAxis = 'x';
        w.userData.spinDir = 1;
        namedWheels.push(w);
      }
    }
    if (namedWheels.length === 4) {
      return namedWheels;
    }

    const tireMesh = root.getObjectByName('Tire') as THREE.Mesh | undefined;
    const rimsMesh = root.getObjectByName('Rims') as THREE.Mesh | undefined;
    if (!tireMesh || !tireMesh.geometry || !tireMesh.parent) return [];

    const parentObj = tireMesh.parent;
    // Bake both Tire & Rims into parentObj Float32 space so quantized Int16 scales/offsets match 1:1
    const tireBaked = bakeMeshToParentGeo(tireMesh);
    const rimsBaked = rimsMesh?.geometry ? bakeMeshToParentGeo(rimsMesh) : null;
    const tPos = tireBaked.getAttribute('position');

    // Step 1: Detect the 4 true circular wheel cylinders from each quadrant's bottom ground-contact patch.
    // This cleanly separates round tires from merged black fender flares / mudguards / underbody skirts!
    const qYMin = [Infinity, Infinity, Infinity, Infinity];
    const qYMax = [-Infinity, -Infinity, -Infinity, -Infinity];
    for (let i = 0; i < tPos.count; i++) {
      const x = tPos.getX(i), y = tPos.getY(i), z = tPos.getZ(i);
      const q = (x >= 0 ? 1 : 0) + (z >= 0 ? 2 : 0);
      if (y < qYMin[q]) qYMin[q] = y;
      if (y > qYMax[q]) qYMax[q] = y;
    }

    const bMinX = [Infinity, Infinity, Infinity, Infinity];
    const bMaxX = [-Infinity, -Infinity, -Infinity, -Infinity];
    const bMinZ = [Infinity, Infinity, Infinity, Infinity];
    const bMaxZ = [-Infinity, -Infinity, -Infinity, -Infinity];
    for (let i = 0; i < tPos.count; i++) {
      const x = tPos.getX(i), y = tPos.getY(i), z = tPos.getZ(i);
      const q = (x >= 0 ? 1 : 0) + (z >= 0 ? 2 : 0);
      const spanY = Math.max(0.01, qYMax[q] - qYMin[q]);
      if (y <= qYMin[q] + spanY * 0.08) {
        if (x < bMinX[q]) bMinX[q] = x;
        if (x > bMaxX[q]) bMaxX[q] = x;
        if (z < bMinZ[q]) bMinZ[q] = z;
        if (z > bMaxZ[q]) bMaxZ[q] = z;
      }
    }

    type WheelSpec = { cx: number; cy: number; cz: number; halfW: number; radius: number };
    const wheelSpecs: (WheelSpec | null)[] = [null, null, null, null];
    for (let q = 0; q < 4; q++) {
      if (!Number.isFinite(bMinX[q]) || !Number.isFinite(qYMin[q])) continue;
      const tireW = Math.max(0.01, bMaxX[q] - bMinX[q]);
      const fullH = Math.max(0.01, qYMax[q] - qYMin[q]);
      const radius = Math.min(fullH * 0.5, tireW * 1.42);
      wheelSpecs[q] = {
        cx: (bMinX[q] + bMaxX[q]) * 0.5,
        cy: qYMin[q] + radius,
        cz: (bMinZ[q] + bMaxZ[q]) * 0.5,
        halfW: tireW * 0.62,
        radius,
      };
    }

    const isInsideWheel = (spec: WheelSpec | null, x: number, y: number, z: number, pad = 1.07): boolean => {
      if (!spec) return false;
      if (Math.abs(x - spec.cx) > spec.halfW * pad) return false;
      const dy = y - spec.cy;
      const dz = z - spec.cz;
      return dy * dy + dz * dz <= spec.radius * spec.radius * pad * pad;
    };

    const buildBucketGeo = (b: { p: number[]; n: number[]; u: number[] }): THREE.BufferGeometry | null => {
      if (b.p.length === 0) return null;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(b.p, 3));
      if (b.n.length === b.p.length) g.setAttribute('normal', new THREE.Float32BufferAttribute(b.n, 3));
      else g.computeVertexNormals();
      if (b.u.length > 0) g.setAttribute('uv', new THREE.Float32BufferAttribute(b.u, 2));
      return g;
    };

    const splitMeshByWheels = (
      geo: THREE.BufferGeometry,
      pad: number
    ): { wheels: (THREE.BufferGeometry | null)[]; rest: THREE.BufferGeometry | null } => {
      const nonIdx = geo.index ? geo.toNonIndexed() : geo;
      const pos = nonIdx.getAttribute('position');
      const norm = nonIdx.getAttribute('normal');
      const uv = nonIdx.getAttribute('uv');
      const wheelBuckets = [
        { p: [] as number[], n: [] as number[], u: [] as number[] },
        { p: [] as number[], n: [] as number[], u: [] as number[] },
        { p: [] as number[], n: [] as number[], u: [] as number[] },
        { p: [] as number[], n: [] as number[], u: [] as number[] },
      ];
      const staticBucket = { p: [] as number[], n: [] as number[], u: [] as number[] };
      for (let i = 0; i < pos.count; i += 3) {
        const cx = (pos.getX(i) + pos.getX(i + 1) + pos.getX(i + 2)) / 3;
        const cy = (pos.getY(i) + pos.getY(i + 1) + pos.getY(i + 2)) / 3;
        const cz = (pos.getZ(i) + pos.getZ(i + 1) + pos.getZ(i + 2)) / 3;
        let matchedQ = -1;
        for (let q = 0; q < 4; q++) {
          if (isInsideWheel(wheelSpecs[q], cx, cy, cz, pad)) {
            matchedQ = q;
            break;
          }
        }
        const b = matchedQ >= 0 ? wheelBuckets[matchedQ] : staticBucket;
        for (let k = 0; k < 3; k++) {
          const idx = i + k;
          b.p.push(pos.getX(idx), pos.getY(idx), pos.getZ(idx));
          if (norm) b.n.push(norm.getX(idx), norm.getY(idx), norm.getZ(idx));
          if (uv) b.u.push(uv.getX(idx), uv.getY(idx));
        }
      }
      return {
        wheels: wheelBuckets.map(buildBucketGeo),
        rest: buildBucketGeo(staticBucket),
      };
    };

    const splitTires = splitMeshByWheels(tireBaked, 1.07);
    const splitRims = rimsBaked ? splitMeshByWheels(rimsBaked, 1.04) : { wheels: [null, null, null, null], rest: null };
    tireBaked.dispose();
    rimsBaked?.dispose();

    if (splitTires.rest) {
      const staticTireMesh = new THREE.Mesh(splitTires.rest, tireMesh.material);
      staticTireMesh.castShadow = true;
      staticTireMesh.receiveShadow = true;
      parentObj.add(staticTireMesh);
    }
    if (splitRims.rest && rimsMesh) {
      const staticRimMesh = new THREE.Mesh(splitRims.rest, rimsMesh.material);
      staticRimMesh.castShadow = true;
      staticRimMesh.receiveShadow = true;
      parentObj.add(staticRimMesh);
    }

    const wheelPivots: THREE.Object3D[] = [];
    for (let q = 0; q < 4; q++) {
      const tg = splitTires.wheels[q];
      const rg = splitRims.wheels[q];
      const spec = wheelSpecs[q];
      if ((!tg && !rg) || !spec) continue;
      const pivot = new THREE.Group();
      pivot.position.set(spec.cx, spec.cy, spec.cz);
      pivot.userData.spinAxis = 'x';
      pivot.userData.spinDir = 1;
      if (tg) {
        tg.translate(-spec.cx, -spec.cy, -spec.cz);
        const tm = new THREE.Mesh(tg, tireMesh.material);
        tm.castShadow = true;
        tm.receiveShadow = true;
        pivot.add(tm);
      }
      if (rg && rimsMesh) {
        rg.translate(-spec.cx, -spec.cy, -spec.cz);
        const rm = new THREE.Mesh(rg, rimsMesh.material);
        rm.castShadow = true;
        rm.receiveShadow = true;
        pivot.add(rm);
      }
      parentObj.add(pivot);
      wheelPivots.push(pivot);
    }
    tireMesh.visible = false;
    if (rimsMesh) rimsMesh.visible = false;
    return wheelPivots;
}


