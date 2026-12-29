import type * as THREE from 'three';
import { createGltfLoader } from './gltfLoader';
import { disposeObject3D, registerOwnedGltfTextures } from './disposeObject';

export const COZY_VEHICLES = {
  city: './models/vehicles/cozy-city.glb',
  scooter: './models/vehicles/cozy-scooter.glb',
  mpv: './models/vehicles/cozy-mpv.glb',
  van: './models/vehicles/cozy-van.glb',
} as const;

export type CozyVehicle = keyof typeof COZY_VEHICLES;
const CAR_WHEELS = ['Wheel_FL', 'Wheel_FR', 'Wheel_BL', 'Wheel_BR'];
const SCOOTER_WHEELS = ['pneu', 'pneu_arr'];

/** One GLB per slot. Keep the existing driver, beam, collider and traffic state. */
export async function mountCozyVehicle(
  group: THREE.Group,
  kind: CozyVehicle,
  mobile: boolean,
  load?: (url: string) => ReturnType<ReturnType<typeof createGltfLoader>['loadAsync']>
): Promise<THREE.Object3D[]> {
  const url = `${COZY_VEHICLES[kind]}?v=3`;
  const { scene } = await (load ? load(url) : createGltfLoader().loadAsync(url));
  registerOwnedGltfTextures(scene);
  const names = kind === 'scooter' ? SCOOTER_WHEELS : CAR_WHEELS;
  const wheels: THREE.Object3D[] = [];
  for (const name of names) {
    const wheel = scene.getObjectByName(name);
    if (!wheel || !group.parent) {
      disposeObject3D(scene);
      return [];
    }
    // Models face +X with axle along Z, as in the procedural fallback.
    wheel.userData.radiansPerMeter = 1 / (kind === 'scooter' ? 0.258 : 0.382);
    wheels.push(wheel);
  }
  scene.traverse((node) => {
    // The slot moves the entire vehicle. Only the named axles spin locally.
    if (!wheels.includes(node)) {
      node.updateMatrix();
      node.matrixAutoUpdate = false;
    }
    node.castShadow = !mobile;
    node.receiveShadow = true;
  });
  for (const part of [...group.children]) {
    if (part.name === 'BikeRider' || part.name === 'vehicle_headlight_beam') continue;
    group.remove(part);
    disposeObject3D(part);
  }
  group.add(scene);
  return wheels;
}
