import * as THREE from 'three';
import type { KosThemeId } from '../types';

const ROOF_TILE_COUNT = 25;
const ROOF_TILE_STEP = 0.55;
const ROOF_TILE_SPAN = (ROOF_TILE_COUNT - 1) * ROOF_TILE_STEP;
const ROOF_ACCENT_PROFILE: Record<KosThemeId, readonly [number, number, number]> = {
  klasik: [1, 1, 1],
  minimalis: [1, 0.62, 1.12],
  industrial: [1.08, 0.82, 1.12],
  japandi: [0.94, 0.84, 0.94],
  sultan: [1.08, 1.24, 1.08],
};

interface RoofTileRow {
  startIndex: number;
  count: number;
  y: number;
  z: number;
}

const RIDGE_ROWS: readonly RoofTileRow[] = [{ startIndex: 0, count: ROOF_TILE_COUNT, y: 4.72, z: -4.45 }];
const EAVE_ROWS: readonly RoofTileRow[] = [
  { startIndex: 0, count: ROOF_TILE_COUNT, y: 3.26, z: -0.34 },
  { startIndex: ROOF_TILE_COUNT, count: ROOF_TILE_COUNT, y: 3.32, z: -11.03 },
];

export interface RoofAccentTiles {
  ridge: THREE.InstancedMesh;
  eaves: THREE.InstancedMesh;
}

/** Build once-only, instanced cap tiles for the roof ridge and its front/rear eaves. */
export function addRoofAccentTiles(
  roofGroup: THREE.Group,
  ridgeMaterial: THREE.Material,
  fasciaMaterial: THREE.Material
): RoofAccentTiles {
  const ridgeGeometry = new THREE.CylinderGeometry(0.2, 0.2, 0.62, 12, 1, true, 0, Math.PI);
  ridgeGeometry.rotateZ(Math.PI / 2);
  const ridge = new THREE.InstancedMesh(ridgeGeometry, ridgeMaterial, ROOF_TILE_COUNT);
  ridge.name = 'kos-roof-ridge-cap-tiles';
  ridge.instanceMatrix.setUsage(THREE.StaticDrawUsage);
  setRoofTileRows(ridge, RIDGE_ROWS, ROOF_ACCENT_PROFILE.klasik);
  ridge.castShadow = true;
  ridge.receiveShadow = true;

  const eaveGeometry = new THREE.CylinderGeometry(0.11, 0.11, 0.54, 10, 1, true, 0, Math.PI);
  eaveGeometry.rotateZ(Math.PI / 2);
  const eaves = new THREE.InstancedMesh(eaveGeometry, fasciaMaterial, ROOF_TILE_COUNT * 2);
  eaves.name = 'kos-roof-eave-cap-tiles';
  eaves.instanceMatrix.setUsage(THREE.StaticDrawUsage);
  setRoofTileRows(eaves, EAVE_ROWS, ROOF_ACCENT_PROFILE.klasik);
  eaves.castShadow = true;
  eaves.receiveShadow = true;

  roofGroup.add(ridge, eaves);
  ridge.userData.kosThemeId = 'klasik';
  eaves.userData.kosThemeId = 'klasik';
  return { ridge, eaves };
}

/** Reprofile the static tile instances only when the selected theme changes. */
export function setRoofAccentTheme(tiles: RoofAccentTiles, themeId: KosThemeId): void {
  if (tiles.ridge.userData.kosThemeId === themeId && tiles.eaves.userData.kosThemeId === themeId) return;
  const profile = ROOF_ACCENT_PROFILE[themeId];
  setRoofTileRows(tiles.ridge, RIDGE_ROWS, profile);
  setRoofTileRows(tiles.eaves, EAVE_ROWS, profile);
  tiles.ridge.userData.kosThemeId = themeId;
  tiles.eaves.userData.kosThemeId = themeId;
}

function setRoofTileRows(
  mesh: THREE.InstancedMesh,
  rows: readonly RoofTileRow[],
  profile: readonly [number, number, number]
): void {
  const tile = new THREE.Object3D();
  tile.scale.set(...profile);
  for (const row of rows) {
    for (let index = 0; index < row.count; index++) {
      tile.position.set(-ROOF_TILE_SPAN / 2 + index * ROOF_TILE_STEP, row.y, row.z);
      tile.updateMatrix();
      mesh.setMatrixAt(row.startIndex + index, tile.matrix);
    }
  }
  mesh.instanceMatrix.needsUpdate = true;
}
