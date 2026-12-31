// Lalu lintas kendaraan Pasar RT 04. Memakai mesin aturan yang sama dengan jalan raya
// depan KosKita (`updateTrafficSystem`): rem mendadak + balon omelan saat Juragan berada
// di lajur, berhenti ramah sebelum zebra cross, antre di belakang kendaraan lain, putar
// roda, suara mesin, & collider solid. Bedanya hanya batas putar kendaraan mengikuti
// panjang jalan pasar (`MARKET_TRAFFIC_PROFILE`).

import * as THREE from 'three';
import { trimMarketMesh } from './marketScenery.ts';
import { marketAxles } from './marketAxles.ts';
import { loadMarketModel } from './marketModels';
import type { AABB } from '../KosWorld.ts';
import { computeStreetCrowdLevels, computeStreetCrowdLevelsInto } from '../streetCrowdSchedule.ts';
import { buildRealisticCar, type VehicleFactoryHost } from '../vehicleFactory.ts';
import { installMarketRigidDetail } from './marketDetail.ts';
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
  pendingTravel: number;
  axles: THREE.Object3D[];
}

export interface MarketTrafficHost {
  readonly scene: THREE.Scene;
  readonly colliders: AABB[];
  readonly vehicleHost: VehicleFactoryHost;
}

export class MarketTraffic {
  private readonly frustum = new THREE.Frustum();
  private readonly projection = new THREE.Matrix4();
  private readonly carBounds = new THREE.Sphere(new THREE.Vector3(), 3.5);
  private readonly parked: THREE.Object3D[] = [];
  private readonly vehicles: MarketTrafficVehicle[] = [];
  private readonly levels = computeStreetCrowdLevels(12);
  private readonly ctx: TrafficUpdateContext;
  private readonly host: MarketTrafficHost;
  private readonly passingSoundOut: { kind: 'motor' | 'car'; proximity: number } = { kind: 'motor', proximity: 0 };

  constructor(host: MarketTrafficHost) {
    this.host = host;
    this.ctx = {
      initialPlacement: true,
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
      const built = { group: new THREE.Group(), wheels: [] as THREE.Object3D[] };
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
        wheels: built.wheels, axles: built.wheels, pendingTravel: 0,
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
      const fallback = () => {
        if (!built.group.parent) return;
        const car = buildRealisticCar(this.host.vehicleHost, sp.color, sp.isMpv);
        built.group.add(...car.group.children);
        v.wheels = car.wheels;
      };
      void mountCozyVehicle(built.group, sp.model, this.host.vehicleHost.isMobileGpu, loadMarketModel)
        .then(wheels => {
          if (!wheels.length) return fallback();
          v.wheels = v.axles = marketAxles(wheels);
          // The market has no headlight registry. Its old beam was permanently transparent.
          const body = built.group.getObjectByName('Body');
          if (body instanceof THREE.Mesh) {
            trimMarketMesh(body, 64);
            installMarketRigidDetail(body, sp.model, 16);
          }
          if (v.axles.length === 2) v.axles.forEach((axle, i) => {
            if (axle instanceof THREE.Mesh) installMarketRigidDetail(axle, sp.model + i, 14);
          });
        }, fallback);
    }
  }

  syncSchedule(hour: number, raining: boolean): void {
    computeStreetCrowdLevelsInto(this.levels, hour, raining);
  }

  /** Update kendaraan pasar: rem, zebra cross, antre, putar roda, & collider (nol alokasi). */
  update(dt: number, playerPos?: TrafficPlayerPosition | null, camera?: THREE.Camera): void {
    if (!Number.isFinite(dt) || dt <= 0) return;
    // Mobile vehicles cast no shadows. Accumulate wheel travel outside the frame;
    // motion, wrapping, audio, braking and collider updates still run normally.
    if (camera && this.host.vehicleHost.isMobileGpu) {
      camera.updateWorldMatrix(true, false);
      this.frustum.setFromProjectionMatrix(this.projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    }
    for (const car of this.vehicles) {
      if (!car.axles.length) continue;
      this.carBounds.center.copy(car.group.position);
      this.carBounds.center.y += 1;
      car.wheels = camera && this.host.vehicleHost.isMobileGpu && !this.frustum.intersectsSphere(this.carBounds)
        ? this.parked : car.axles;
    }
    this.ctx.ojolHonkCooldown = updateTrafficSystem(
      this.ctx,
      dt,
      playerPos ?? IDLE_PLAYER_POS,
      this.levels.trafficDensity,
      1,
      Number.POSITIVE_INFINITY,
      MARKET_TRAFFIC_PROFILE
    );
    for (let i = 0; i < this.vehicles.length; i++) {
      const v = this.vehicles[i];
      if (v.wheels === this.parked) v.pendingTravel += v.currentSpeed * dt;
      if (v.pendingTravel && camera) {
        this.carBounds.center.copy(v.group.position);
        this.carBounds.center.y += 1;
      }
      if (v.pendingTravel && (v.wheels !== this.parked || !camera || this.frustum.intersectsSphere(this.carBounds))) {
        for (const wheel of v.axles) wheel.rotation.z -= v.pendingTravel * wheel.userData.radiansPerMeter;
        v.pendingTravel = 0;
      }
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
      this.vehicles[i].group.removeFromParent();
      const idx = this.host.colliders.indexOf(this.vehicles[i].collider);
      if (idx >= 0) this.host.colliders.splice(idx, 1);
    }
    this.vehicles.length = 0;
  }
}
