// Lalu lintas kendaraan Pasar RT 04. Memakai mesin aturan yang sama dengan jalan raya
// depan KosKita (`updateTrafficSystem`): rem mendadak + balon omelan saat Juragan berada
// di lajur, berhenti ramah sebelum zebra cross, antre di belakang kendaraan lain, putar
// roda, suara mesin, & collider solid. Bedanya hanya batas putar kendaraan mengikuti
// panjang jalan pasar (`MARKET_TRAFFIC_PROFILE`).

import * as THREE from 'three';
import { trimScenery } from './marketScenery.ts';
import type { AABB } from '../KosWorld.ts';
import { buildRealisticCar, type VehicleFactoryHost } from '../vehicleFactory.ts';
import { mountCozyVehicle } from '../cozyVehicles.ts';
import { makeOmelanSprite as createOmelanSprite } from '../signTextures.ts';
import {
  MARKET_TRAFFIC_PROFILE,
  getNearestRoadVehicleKind,
  getPassingVehicleSound,
  isVehicleNearRoadCrossing,
  type TrafficPlayerPosition,
} from '../roadTraffic.ts';
import {
  updateTrafficSystem,
  type TrafficUpdateContext,
  type TrafficVehicleEntity,
} from '../streetTrafficSystem.ts';

const CAR_HALF_LEN = 2.25;
const CAR_HALF_WIDTH = 1.02;
/** Titik acuan jauh saat update dipanggil tanpa posisi pemain (mis. mode foto). */
const IDLE_PLAYER_POS: TrafficPlayerPosition = { x: 0, z: -999 };

interface MarketVehicleSpec {
  x: number;
  z: number;
  dir: 1 | -1;
  speed: number;
  color: number;
  isMpv: boolean;
  model: 'mpv' | 'van';
}

const MARKET_VEHICLE_SPECS: readonly MarketVehicleSpec[] = [
  // Lajur kiri (arah +X di sisi utara) & lajur kanan (arah -X di sisi selatan), senada jalan KosKita
  { x: -18, z: 9.65, dir: 1, speed: 5.0, color: 0x41988e, isMpv: true, model: 'mpv' },
  { x: 20, z: 12.85, dir: -1, speed: 5.0, color: 0x72bfaf, isMpv: true, model: 'van' },
];

interface MarketTrafficVehicle extends TrafficVehicleEntity {
  /** Collider solid kendaraan, diperbarui tiap frame tanpa alokasi baru. */
  readonly collider: AABB;
}

export interface MarketTrafficHost {
  readonly scene: THREE.Scene;
  readonly colliders: AABB[];
  readonly vehicleHost: VehicleFactoryHost;
}

export class MarketTraffic {
  private readonly vehicles: MarketTrafficVehicle[] = [];
  private readonly ctx: TrafficUpdateContext;
  private readonly host: MarketTrafficHost;
  private readonly passingSoundOut: { kind: 'motor' | 'car'; proximity: number } = { kind: 'motor', proximity: 0 };

  constructor(host: MarketTrafficHost) {
    this.host = host;
    this.ctx = {
      vehicles: this.vehicles,
      activeOjolScooter: null,
      ojolHonkCooldown: 0,
      makeOmelanSprite: (text) => createOmelanSprite(text),
      onTrafficHonk: null,
    };
    this.buildVehicles();
  }

  private buildVehicles(): void {
    for (let i = 0; i < MARKET_VEHICLE_SPECS.length; i++) {
      const sp = MARKET_VEHICLE_SPECS[i];
      const built = buildRealisticCar(this.host.vehicleHost, sp.color, sp.isMpv);
      built.group.position.set(sp.x, 0.02, sp.z);
      built.group.rotation.y = sp.dir === 1 ? 0 : Math.PI;
      this.host.scene.add(built.group);
      const collider: AABB = {
        minX: sp.x - CAR_HALF_LEN,
        maxX: sp.x + CAR_HALF_LEN,
        minZ: sp.z - CAR_HALF_WIDTH,
        maxZ: sp.z + CAR_HALF_WIDTH,
        floor: 1,
      };
      const v: MarketTrafficVehicle = {
        kind: sp.isMpv ? 'mpv' : 'car',
        group: built.group,
        wheels: built.wheels,
        baseSpeed: sp.speed,
        currentSpeed: sp.speed,
        dir: sp.dir,
        laneZ: sp.z,
        halfLen: CAR_HALF_LEN,
        halfWidth: CAR_HALF_WIDTH,
        omelanSprite: null,
        omelanTimer: 0,
        lastOmelanIdx: -1,
        collider,
      };
      this.vehicles.push(v);
      this.host.colliders.push(collider);
      void mountCozyVehicle(built.group, sp.model, this.host.vehicleHost.isMobileGpu)
        .then((wheels) => {
          if (!wheels.length) return;
          v.wheels = wheels;
          // Keep wheels, collisions and motion independent. The mobile
          // body has a dedicated index and no depth pass. Reject only
          // whole triangle runs outside the camera at the road edges.
          const body = built.group.getObjectByName('Body');
          if (!(body instanceof THREE.Mesh) || body.castShadow || !body.geometry.index) return;
          const counts: number[] = [];
          const count = body.geometry.index.count;
          const stride = 3 * 128;
          for (let i = 0; i < count; i += stride) counts.push(Math.min(stride, count - i));
          trimScenery(body, counts, 0, 1);
        })
        .catch(() => {
          // Tetap pakai mobil prosedural bila GLB gagal dimuat.
        });
    }
  }

  /** Update kendaraan pasar: rem, zebra cross, antre, putar roda, & collider (nol alokasi). */
  update(dt: number, playerPos?: TrafficPlayerPosition | null): void {
    if (!Number.isFinite(dt) || dt <= 0) return;
    this.ctx.ojolHonkCooldown = updateTrafficSystem(
      this.ctx,
      dt,
      playerPos ?? IDLE_PLAYER_POS,
      1,
      1,
      Number.POSITIVE_INFINITY,
      MARKET_TRAFFIC_PROFILE
    );
    for (let i = 0; i < this.vehicles.length; i++) {
      const v = this.vehicles[i];
      const x = v.group.position.x;
      const c = v.collider;
      c.minX = x - CAR_HALF_LEN;
      c.maxX = x + CAR_HALF_LEN;
      c.minZ = v.laneZ - CAR_HALF_WIDTH;
      c.maxZ = v.laneZ + CAR_HALF_WIDTH;
    }
  }

  /** Jenis kendaraan pasar terdekat saat Juragan menyeberang (untuk klakson & toast zona). */
  getNearestRoadVehicleKind(x: number, z: number): 'motor' | 'car' | null {
    return getNearestRoadVehicleKind(this.vehicles, x, z);
  }

  /** Suara mesin kendaraan pasar yang melintas dekat Juragan (sinkron dengan ambience). */
  getPassingVehicleSound(px: number, pz: number): { kind: 'motor' | 'car'; proximity: number } | null {
    return getPassingVehicleSound(this.vehicles, px, pz, this.passingSoundOut);
  }

  /** True bila ada kendaraan pasar yang terlalu dekat untuk menyeberang di (x, z). */
  isVehicleNearRoadCrossing(x: number, z: number): boolean {
    return isVehicleNearRoadCrossing(this.vehicles, x, z);
  }

  dispose(): void {
    for (let i = 0; i < this.vehicles.length; i++) {
      const idx = this.host.colliders.indexOf(this.vehicles[i].collider);
      if (idx >= 0) this.host.colliders.splice(idx, 1);
    }
    this.vehicles.length = 0;
  }
}
