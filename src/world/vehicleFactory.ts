import { setRigBounds } from './rigBounds.ts';
import * as THREE from 'three';
import { quaterniusChars } from './QuaterniusCharacterLoader';

export interface VehicleFactoryHost {
  readonly isMobileGpu: boolean;
  readonly vehicleHeadlightMats?: THREE.MeshBasicMaterial[];
  mat(color: number, roughness?: number, map?: THREE.Texture): THREE.MeshStandardMaterial;
  addBox(
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    material: THREE.Material,
    parent?: THREE.Object3D,
    castShadow?: boolean,
    receiveShadow?: boolean
  ): THREE.Mesh;
}

let sharedHeadlightBeamTex: THREE.CanvasTexture | null = null;
let sharedHeadlightBeamGeo: THREE.PlaneGeometry | null = null;

/** Tekstur gradien 64×64 shared untuk sorot lampu depan mobil/motor di aspal (0 PointLight baru). */
export function getVehicleHeadlightBeamTexture(): THREE.CanvasTexture | null {
  if (sharedHeadlightBeamTex) return sharedHeadlightBeamTex;
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const grad = ctx.createRadialGradient(8, 32, 2, 28, 32, 34);
  grad.addColorStop(0.0, 'rgba(255, 248, 210, 0.95)');
  grad.addColorStop(0.45, 'rgba(254, 240, 138, 0.42)');
  grad.addColorStop(1.0, 'rgba(254, 240, 138, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = false;
  tex.minFilter = THREE.LinearFilter;
  tex.userData.shared = true;
  sharedHeadlightBeamTex = tex;
  return tex;
}

export function disposeVehicleFactorySharedResources(): void {
  if (sharedHeadlightBeamTex) {
    sharedHeadlightBeamTex.dispose();
    sharedHeadlightBeamTex = null;
  }
  if (sharedHeadlightBeamGeo) {
    sharedHeadlightBeamGeo.dispose();
    sharedHeadlightBeamGeo = null;
  }
}

export function attachVehicleHeadlightBeam(
  parent: THREE.Object3D,
  frontX: number,
  isBike: boolean,
  registry?: THREE.MeshBasicMaterial[]
): void {
  if (!sharedHeadlightBeamGeo) {
    sharedHeadlightBeamGeo = new THREE.PlaneGeometry(1, 1);
    sharedHeadlightBeamGeo.rotateX(-Math.PI / 2);
  }
  const tex = getVehicleHeadlightBeamTexture();
  const beamParams: THREE.MeshBasicMaterialParameters = {
    color: 0xfef3c7,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  };
  if (tex) beamParams.map = tex;
  const beamMat = new THREE.MeshBasicMaterial(beamParams);
  beamMat.userData.mutable = true;
  registry?.push(beamMat);
  const beam = new THREE.Mesh(sharedHeadlightBeamGeo, beamMat);
  beam.name = 'vehicle_headlight_beam';
  const len = isBike ? 3.2 : 4.4;
  const wid = isBike ? 1.35 : 2.25;
  beam.scale.set(len, 1, wid);
  beam.position.set(frontX + len * 0.45, 0.045, 0);
  parent.add(beam);
}

export function buildRealisticCar(host: VehicleFactoryHost, color: number, isMpv: boolean): { group: THREE.Group; wheels: THREE.Object3D[] } {
  const car = new THREE.Group();
  const wheels: THREE.Object3D[] = [];
  const mats = createCarMaterials(host, color);
  const { bodyW, halfL } = buildCarBody(host, car, isMpv, mats);
  buildCarGlasshouse(host, car, isMpv, mats, bodyW, halfL);
  buildCarLights(host, car, mats, halfL);
  buildCarWheels(host, car, isMpv, mats, wheels, bodyW);
  return { group: car, wheels };
}

function createCarMaterials(host: VehicleFactoryHost, color: number) {
  // Use lightweight MeshStandardMaterial on mobile GPUs; reserve clearcoat MeshPhysicalMaterial for desktop!
  const paintMat = host.isMobileGpu
    ? new THREE.MeshStandardMaterial({
        color,
        roughness: 0.22,
        metalness: 0.42,
      })
    : new THREE.MeshPhysicalMaterial({
        color,
        roughness: 0.16,
        metalness: 0.42,
        clearcoat: 0.9,
        clearcoatRoughness: 0.1,
        envMapIntensity: 1.5,
      });
  const glassMat = host.isMobileGpu
    ? new THREE.MeshStandardMaterial({
        color: 0x0b1628,
        roughness: 0.12,
        metalness: 0.28,
      })
    : new THREE.MeshPhysicalMaterial({
        color: 0x0b1628,
        roughness: 0.06,
        metalness: 0.2,
        clearcoat: 1.0,
        envMapIntensity: 2.0,
      });
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.15, metalness: 0.88, envMapIntensity: 1.8 });
  const bumperMat = host.mat(0x181c22, 0.72);
  const tireMat = host.mat(0x121418, 0.88);
  const brakeMat = host.mat(0xb91c1c, 0.45);
  const plateMat = host.mat(0x0f172a, 0.4);
  const plateTextMat = host.mat(0xf8fafc, 0.5);
  const hlMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfef08a, emissiveIntensity: 1.25 });
  const turnMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xf59e0b, emissiveIntensity: 0.55 });
  const tlMat = new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xdc2626, emissiveIntensity: 1.05 });
  return { paintMat, glassMat, chromeMat, bumperMat, tireMat, brakeMat, plateMat, plateTextMat, hlMat, turnMat, tlMat };
}

function buildCarBody(host: VehicleFactoryHost, car: THREE.Group, isMpv: boolean, mats: ReturnType<typeof createCarMaterials>): { bodyW: number; halfL: number } {
  const { paintMat, glassMat, chromeMat, bumperMat, tireMat, brakeMat, plateMat, plateTextMat, hlMat, turnMat, tlMat } = mats;
  // Sculpted side-profile body (sloped hood, windshield, roofline, trunk) extruded across car width
  const len = isMpv ? 3.55 : 3.35;
  const halfL = len / 2;
  const bodyW = 1.42;
  const profile = new THREE.Shape();
  if (isMpv) {
    profile.moveTo(-halfL, 0.3);
    profile.lineTo(halfL, 0.3);
    profile.lineTo(halfL + 0.05, 0.56);
    profile.lineTo(halfL - 0.08, 0.78);
    profile.lineTo(halfL - 0.85, 0.88);
    profile.lineTo(halfL - 1.32, 1.38);
    profile.lineTo(-halfL + 0.28, 1.38);
    profile.lineTo(-halfL + 0.04, 0.92);
    profile.lineTo(-halfL - 0.03, 0.45);
    profile.closePath();
  } else {
    profile.moveTo(-halfL, 0.28);
    profile.lineTo(halfL, 0.28);
    profile.lineTo(halfL + 0.06, 0.52);
    profile.lineTo(halfL - 0.1, 0.74);
    profile.lineTo(halfL - 0.95, 0.82);
    profile.lineTo(halfL - 1.45, 1.26);
    profile.lineTo(-halfL + 0.88, 1.26);
    profile.lineTo(-halfL + 0.35, 0.84);
    profile.lineTo(-halfL - 0.02, 0.72);
    profile.lineTo(-halfL - 0.04, 0.4);
    profile.closePath();
  }
  const bodyGeo = new THREE.ExtrudeGeometry(profile, {
    depth: bodyW,
    bevelEnabled: true,
    bevelThickness: 0.06,
    bevelSize: 0.05,
    bevelSegments: 3,
  });
  bodyGeo.translate(0, 0, -bodyW / 2);
  const bodyMesh = new THREE.Mesh(bodyGeo, paintMat);
  bodyMesh.castShadow = true;
  bodyMesh.receiveShadow = true;
  car.add(bodyMesh);

  // Matte lower bumper / side skirt
  host.addBox(len + 0.14, 0.18, bodyW + 0.16, 0, 0.28, 0, bumperMat, car);
  // Front air intake + chrome grille slats
  host.addBox(0.08, 0.24, 0.88, halfL + 0.08, 0.52, 0, bumperMat, car, false, false);
  for (const gy of [0.46, 0.52, 0.58]) {
    host.addBox(0.09, 0.026, 0.82, halfL + 0.09, gy, 0, chromeMat, car, false, false);
  }
  // Indonesian black license plates front & rear
  for (const px of [halfL + 0.13, -halfL - 0.11]) {
    host.addBox(0.03, 0.11, 0.36, px, 0.35, 0, plateMat, car, false, false);
    host.addBox(0.034, 0.045, 0.26, px, 0.35, 0, plateTextMat, car, false, false);
  }
  return { bodyW, halfL };
}

function buildCarGlasshouse(host: VehicleFactoryHost, car: THREE.Group, isMpv: boolean, mats: ReturnType<typeof createCarMaterials>, bodyW: number, halfL: number): void {
  const { paintMat, glassMat, chromeMat, bumperMat, tireMat, brakeMat, plateMat, plateTextMat, hlMat, turnMat, tlMat } = mats;
  // Windshield & rear glass positioned flush OUTSIDE the beveled slope (exact profile midpoint + outward normal offset!)
  const cabTopY = isMpv ? 1.38 : 1.26;
  const fLen = isMpv ? 0.64 : 0.62;
  const frontGlass = new THREE.Mesh(new THREE.BoxGeometry(0.04, fLen, bodyW - 0.14), glassMat);
  if (isMpv) {
    frontGlass.position.set(halfL - 1.085 + 0.062, 1.13 + 0.058, 0);
    frontGlass.rotation.z = Math.atan2(0.47, 0.5);
  } else {
    frontGlass.position.set(halfL - 1.2 + 0.058, 1.04 + 0.064, 0);
    frontGlass.rotation.z = Math.atan2(0.5, 0.44);
  }
  car.add(frontGlass);
  // Subtle dark wiper blades at base of front windshield
  for (const wz of [-0.26, 0.22]) {
    host.addBox(0.025, 0.02, 0.34, isMpv ? halfL - 0.83 : halfL - 0.94, isMpv ? 0.94 : 0.89, wz, bumperMat, car, false, false);
  }

  const rLen = isMpv ? 0.48 : 0.62;
  const rearGlass = new THREE.Mesh(new THREE.BoxGeometry(0.04, rLen, bodyW - 0.14), glassMat);
  if (isMpv) {
    rearGlass.position.set(-halfL + 0.16 - 0.068, 1.15 + 0.036, 0);
    rearGlass.rotation.z = -Math.atan2(0.24, 0.46);
  } else {
    rearGlass.position.set(-halfL + 0.615 - 0.054, 1.05 + 0.066, 0);
    rearGlass.rotation.z = -Math.atan2(0.53, 0.42);
  }
  car.add(rearGlass);

  const sideWinLen = isMpv ? 1.75 : 1.2;
  const sideWinX = isMpv ? -0.22 : -0.16;
  host.addBox(sideWinLen, 0.34, bodyW + 0.13, sideWinX, cabTopY - 0.24, 0, glassMat, car, false, false);
  host.addBox(0.09, 0.36, bodyW + 0.145, sideWinX + 0.05, cabTopY - 0.24, 0, bumperMat, car, false, false);
  for (const sz of [-(bodyW / 2 + 0.075), bodyW / 2 + 0.075]) {
    host.addBox(0.14, 0.035, 0.03, sideWinX + 0.3, 0.74, sz, chromeMat, car, false, false);
    host.addBox(0.14, 0.035, 0.03, sideWinX - 0.48, 0.74, sz, chromeMat, car, false, false);
    // Door seam line
    host.addBox(0.012, 0.42, 0.012, sideWinX + 0.05, 0.6, sz, bumperMat, car, false, false);
  }

  // Side mirrors on stalks
  for (const side of [-1, 1]) {
    const mz = side * (bodyW / 2 + 0.16);
    host.addBox(0.06, 0.04, 0.14, halfL - 1.0, 0.86, side * (bodyW / 2 + 0.08), bumperMat, car, false, false);
    host.addBox(0.12, 0.09, 0.14, halfL - 0.98, 0.9, mz, paintMat, car, false, false);
  }
}

function buildCarLights(host: VehicleFactoryHost, car: THREE.Group, mats: ReturnType<typeof createCarMaterials>, halfL: number): void {
  const { paintMat, glassMat, chromeMat, bumperMat, tireMat, brakeMat, plateMat, plateTextMat, hlMat, turnMat, tlMat } = mats;
  // LED headlights + amber turn signals + LED taillights
  for (const lz of [-0.5, 0.5]) {
    host.addBox(0.1, 0.12, 0.3, halfL + 0.06, 0.63, lz, hlMat, car, false, false);
    host.addBox(0.1, 0.05, 0.12, halfL + 0.06, 0.53, lz * 1.18, turnMat, car, false, false);
    host.addBox(0.1, 0.13, 0.32, -halfL - 0.06, 0.62, lz, tlMat, car, false, false);
  }
  attachVehicleHeadlightBeam(car, halfL + 0.05, false, host.vehicleHeadlightMats);
  const exhaustTip = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.16, 10), chromeMat);
  exhaustTip.rotation.z = Math.PI / 2;
  exhaustTip.position.set(-halfL - 0.1, 0.22, 0.44);
  car.add(exhaustTip);
}

function buildCarWheels(host: VehicleFactoryHost, car: THREE.Group, isMpv: boolean, mats: ReturnType<typeof createCarMaterials>, wheels: THREE.Object3D[], bodyW: number): void {
  const { paintMat, glassMat, chromeMat, bumperMat, tireMat, brakeMat, plateMat, plateTextMat, hlMat, turnMat, tlMat } = mats;
  // Tires with 5-spoke alloy rims & red brake calipers
  const wheelXs = isMpv ? [-1.12, 1.12] : [-1.04, 1.04];
  for (const wx of wheelXs) {
    for (const wz of [-(bodyW / 2 + 0.02), bodyW / 2 + 0.02]) {
      const wGroup = new THREE.Group();
      wGroup.position.set(wx, 0.31, wz);
      const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.31, 0.31, 0.22, 22), tireMat);
      tire.rotation.x = Math.PI / 2;
      wGroup.add(tire);
      const rimOuter = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.23, 18), chromeMat);
      rimOuter.rotation.x = Math.PI / 2;
      wGroup.add(rimOuter);
      const rimInner = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.235, 14), bumperMat);
      rimInner.rotation.x = Math.PI / 2;
      wGroup.add(rimInner);
      for (let s = 0; s < 5; s++) {
        const sp = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.038, 0.24), chromeMat);
        sp.rotation.z = (s * Math.PI) / 5;
        wGroup.add(sp);
      }
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.25, 10), chromeMat);
      hub.rotation.x = Math.PI / 2;
      wGroup.add(hub);
      const caliper = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.12, 0.16), brakeMat);
      caliper.position.set(0.1, 0.06, 0);
      wGroup.add(caliper);
      car.add(wGroup);
      wheels.push(wGroup);
    }
  }
}

export function buildRealisticMotorbike(host: VehicleFactoryHost, bodyColor: number, helmetColor: number): { group: THREE.Group; wheels: THREE.Object3D[] } {
  const bike = new THREE.Group();
  const wheels: THREE.Object3D[] = [];
  const mats = createMotorbikeMaterials(host, bodyColor);
  buildMotorbikeWheels(host, bike, mats, wheels);
  buildMotorbikeBody(host, bike, mats);
  buildMotorbikeControls(host, bike, mats);
  attachVehicleHeadlightBeam(bike, 0.85, true, host.vehicleHeadlightMats);
  buildMotorbikeRider(host, bike, helmetColor);

  return { group: bike, wheels };
}

function createMotorbikeMaterials(host: VehicleFactoryHost, bodyColor: number) {
  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: bodyColor,
    roughness: 0.2,
    metalness: 0.35,
    clearcoat: 0.85,
    envMapIntensity: 1.4,
  });
  const darkMat = host.mat(0x16181d, 0.78);
  const seatMat = host.mat(0x1e242c, 0.85);
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.16, metalness: 0.85, envMapIntensity: 1.7 });
  const discMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.3, metalness: 0.8 });
  const hlMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfef08a, emissiveIntensity: 1.25 });
  const tlMat = new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xdc2626, emissiveIntensity: 1.05 });
  return { bodyMat, darkMat, seatMat, chromeMat, discMat, hlMat, tlMat };
}

function buildMotorbikeWheels(host: VehicleFactoryHost, bike: THREE.Group, mats: ReturnType<typeof createMotorbikeMaterials>, wheels: THREE.Object3D[]): void {
  const { bodyMat, darkMat, seatMat, chromeMat, discMat, hlMat, tlMat } = mats;
  // Tires with 5-spoke alloy wheels + brake discs
  for (const wx of [-0.64, 0.64]) {
    const wGroup = new THREE.Group();
    wGroup.position.set(wx, 0.27, 0);
    const tire = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.072, 12, 24), darkMat);
    wGroup.add(tire);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.022, 8, 20), chromeMat);
    wGroup.add(rim);
    for (let s = 0; s < 5; s++) {
      const sp = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.026, 0.04), chromeMat);
      sp.rotation.z = (s * Math.PI) / 5;
      wGroup.add(sp);
    }
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.02, 16), discMat);
    disc.rotation.x = Math.PI / 2;
    disc.position.z = 0.05;
    wGroup.add(disc);
    bike.add(wGroup);
    wheels.push(wGroup);
  }
}

function buildMotorbikeBody(host: VehicleFactoryHost, bike: THREE.Group, mats: ReturnType<typeof createMotorbikeMaterials>): void {
  const { bodyMat, darkMat, seatMat, chromeMat, discMat, hlMat, tlMat } = mats;
  // Telescopic front forks + front fender
  for (const fz of [-0.09, 0.09]) {
    const fork = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.024, 0.7, 8), chromeMat);
    fork.position.set(0.55, 0.58, fz);
    fork.rotation.z = 0.3;
    bike.add(fork);
  }
  const frontFender = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.05, 0.16), bodyMat);
  frontFender.position.set(0.66, 0.55, 0);
  frontFender.rotation.z = -0.12;
  bike.add(frontFender);

  // Matic scooter floorboard + sculpted extruded rear body
  host.addBox(0.92, 0.11, 0.38, -0.02, 0.3, 0, darkMat, bike);
  const rearBodyShape = new THREE.Shape();
  rearBodyShape.moveTo(-0.84, 0.5);
  rearBodyShape.lineTo(-0.02, 0.32);
  rearBodyShape.lineTo(0.06, 0.6);
  rearBodyShape.lineTo(-0.2, 0.74);
  rearBodyShape.lineTo(-0.78, 0.76);
  rearBodyShape.closePath();
  const rearGeo = new THREE.ExtrudeGeometry(rearBodyShape, {
    depth: 0.36,
    bevelEnabled: true,
    bevelThickness: 0.04,
    bevelSize: 0.03,
    bevelSegments: 2,
  });
  rearGeo.translate(0, 0, -0.18);
  const rearBody = new THREE.Mesh(rearGeo, bodyMat);
  rearBody.castShadow = true;
  bike.add(rearBody);

  // Front leg shield fairing + inner deck + headlight cowl
  const shield = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.74, 0.46), bodyMat);
  shield.position.set(0.47, 0.68, 0);
  shield.rotation.z = -0.28;
  shield.castShadow = true;
  bike.add(shield);
  host.addBox(0.1, 0.52, 0.34, 0.34, 0.6, 0, darkMat, bike, false, false);
  // Rear mudguard + plate
  const rearFender = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.3, 0.16), darkMat);
  rearFender.position.set(-0.86, 0.42, 0);
  rearFender.rotation.z = -0.35;
  bike.add(rearFender);
  host.addBox(0.03, 0.09, 0.17, -0.93, 0.46, 0, host.mat(0x0f172a, 0.4), bike, false, false);

  // Seat + chrome grab rail
  host.addBox(0.72, 0.13, 0.34, -0.26, 0.8, 0, seatMat, bike);
  host.addBox(0.2, 0.045, 0.34, -0.68, 0.81, 0, chromeMat, bike, false, false);
}

function buildMotorbikeControls(host: VehicleFactoryHost, bike: THREE.Group, mats: ReturnType<typeof createMotorbikeMaterials>): void {
  const { bodyMat, darkMat, seatMat, chromeMat, discMat, hlMat, tlMat } = mats;
  // Handlebar + cowl + stalk mirrors + headlight + taillight
  host.addBox(0.07, 0.07, 0.72, 0.42, 1.05, 0, darkMat, bike, false, false);
  host.addBox(0.18, 0.14, 0.28, 0.47, 1.04, 0, bodyMat, bike, false, false);
  for (const mz of [-0.28, 0.28]) {
    const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.18, 6), darkMat);
    stalk.position.set(0.42, 1.14, mz);
    stalk.rotation.x = mz > 0 ? -0.35 : 0.35;
    bike.add(stalk);
    host.addBox(0.04, 0.07, 0.11, 0.42, 1.23, mz * 1.18, darkMat, bike, false, false);
  }
  host.addBox(0.12, 0.11, 0.24, 0.6, 0.9, 0, hlMat, bike, false, false);
  host.addBox(0.08, 0.1, 0.22, -0.82, 0.68, 0, tlMat, bike, false, false);
  // Muffler + heat guard + rear shock
  const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.068, 0.66, 12), darkMat);
  exhaust.rotation.z = Math.PI / 2 + 0.18;
  exhaust.position.set(-0.46, 0.37, 0.24);
  bike.add(exhaust);
  const guard = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.08, 0.03), chromeMat);
  guard.position.set(-0.46, 0.38, 0.3);
  guard.rotation.z = 0.18;
  bike.add(guard);
  const shock = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.36, 8), host.mat(0xdc2626, 0.4));
  shock.position.set(-0.56, 0.46, -0.17);
  shock.rotation.z = -0.25;
  bike.add(shock);
}

function buildMotorbikeRider(host: VehicleFactoryHost, bike: THREE.Group, helmetColor: number): void {
  // Rider: real smooth 3D GLB character seated on the motorcycle (ojol-smooth.glb / smooth civilian riders!)
  const riderGroup = new THREE.Group();
  riderGroup.name = 'BikeRider';
  const isOjolBike = helmetColor === 0x16a34a;
  const riderPool = [
    './models/smooth/mahasiswa.glb',
    './models/smooth/pekerja.glb',
    './models/smooth/atlet.glb',
    './models/smooth/karyawan.glb',
  ];
  const riderGlbUrl = isOjolBike
    ? './models/smooth/ojol-smooth.glb'
    : riderPool[Math.abs(helmetColor) % riderPool.length];
  // Keep bike hidden until its 3D GLB rider is seated on it (no riderless ghost bikes ever!)
  bike.visible = false;
  quaterniusChars
    .createAsync({
      gender: 'male',
      outfitStyle: 'polo',
      accessory: 'none',
      skinColor: 0xe6b89c,
      hairColor: 0x1c1917,
      shirtColor: isOjolBike ? 0x15803d : 0x334155,
      pantsColor: 0x1e293b,
      isOjol: isOjolBike,
      customGlbUrl: isOjolBike ? undefined : riderGlbUrl,
      customGlbHeight: 1.68,
    })
    .then((rig) => {
      if (isOjolBike) rig.group.traverse((obj) => {
        obj.frustumCulled = false;
      });
      rig.group.position.set(-0.215, 0.39, 0);
      rig.group.rotation.order = 'YXZ';
      rig.group.rotation.set(0.1, Math.PI / 2, 0);
      riderGroup.add(rig.group);
      bike.updateMatrixWorld(true);
      rig.setWalking(false);
      rig.setSitting(true);
      rig.setRiding?.(true);
      // safeDt is clamped to 0.05s inside rig.update(), so step 25x after attaching to reach 100% seated pose!
      for (let step = 0; step < 25; step++) {
        rig.update(0.05);
      }
      if (!isOjolBike) setRigBounds(rig.group, 1.68);
      bike.visible = true;
    })
    .catch(() => {
      // Keep riderless bike hidden if GLB fails to load
      bike.visible = false;
    });
  bike.add(riderGroup);
}

