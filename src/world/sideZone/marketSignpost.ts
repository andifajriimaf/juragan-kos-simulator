import * as THREE from 'three';
import { FIELD_EAST_X, SALE_LOT } from '../../game/sideZone/lakeMapLayout.ts';
import { PIER_NORTH, PIER_SOUTH, PIER_WEST } from '../../game/sideZone/pierLayout.ts';
import type { AABB } from '../KosWorld.ts';
import { makeCanvasTexture } from '../kosUtils.ts';
import { Kit } from './gardenKit.ts';

const TURN = THREE.MathUtils.degToRad(55);
const SHOULDER_INSET = .19;
const BASE_RADIUS = .094;
const WIDTH = 1.46, HEIGHT = .415, ROW_HEIGHT = 148;
const BOARD_Z = .067, DEPTH = .043;
const LABELS = [
  { text: 'Kosan', color: '#185336', y: 2.06 },
  { text: 'Kebun', color: '#236540', y: 1.575 },
  { text: 'Pasar', color: '#185336', y: 2.06 },
] as const;

// Same outline for the metal, its painted edge and the text mesh. Mirror the
// outline at the other landing, never the lettering.
const LEFT = [[.012, .5], [.18, .02], [.99, .02], [.99, .98], [.18, .98]] as const;
const RIGHT = LEFT.map(([u, v]) => [1 - u, v] as const);
const SIGNS = [
  { name: 'lake_kos_garden_signpost', fenceX: SALE_LOT.maxX, z: PIER_NORTH + SHOULDER_INSET,
    yaw: Math.PI - TURN, outline: LEFT, rows: [0, 1] },
  { name: 'lake_market_signpost', fenceX: FIELD_EAST_X, z: PIER_SOUTH - SHOULDER_INSET,
    yaw: TURN, outline: RIGHT, rows: [2] },
] as const;

function signAtlas(): THREE.Texture {
  return makeCanvasTexture(512, ROW_HEIGHT * LABELS.length, (ctx, width) => {
    ctx.lineJoin = 'round';
    ctx.font = 'bold 105px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const { outline, rows } of SIGNS) {
      const path = new Path2D();
      for (const [u, v] of outline) path.lineTo(u * width, v * ROW_HEIGHT);
      path.closePath();
      for (const row of rows) {
        ctx.save();
        ctx.translate(0, row * ROW_HEIGHT);
        ctx.beginPath();
        ctx.rect(0, 0, width, ROW_HEIGHT);
        ctx.clip();
        ctx.fillStyle = LABELS[row].color;
        ctx.fillRect(0, 0, width, ROW_HEIGHT);
        ctx.lineWidth = 22;
        ctx.strokeStyle = '#f2f6df';
        ctx.stroke(path);
        ctx.lineWidth = 9;
        ctx.strokeStyle = '#195438';
        ctx.stroke(path);
        ctx.fillStyle = '#fffef5';
        ctx.fillText(LABELS[row].text, width * (outline === LEFT ? .56 : .44), ROW_HEIGHT / 2 + 4, 351);
        ctx.restore();
      }
    }
  });
}

/** Two static meshes per landing, culled independently, sharing one atlas. */
export function addPierSignposts(scene: THREE.Scene, colliders: AABB[], texture = signAtlas()): void {
  const metal = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .67, metalness: .06 });
  const paint = new THREE.MeshBasicMaterial({ map: texture, toneMapped: false });
  for (const { name, fenceX, z, yaw, outline, rows } of SIGNS) {
    const group = new THREE.Group();
    group.name = name;
    const x = (fenceX + PIER_WEST) / 2;
    group.position.set(x, 0, z);
    group.rotation.y = yaw;
    const kit = new Kit(group, metal);
    // The foot and cap already close the tube.
    kit.add(new THREE.CylinderGeometry(.042, .049, 2.26, 10, 1, true), 0xd0d5ce, 0, 1.13, 0);
    kit.cyl(0x727e7c, 0, .09, 0, .082, BASE_RADIUS, .18, 6);
    kit.cyl(0xb8c2bd, 0, 2.275, 0, .051, .053, .035, 6);

    const left = outline === LEFT;
    const offset = left ? -.105 : .105;
    const points = outline.map(([u, v]) => new THREE.Vector2((u - .5) * WIDTH + offset, (.5 - v) * HEIGHT));
    const shape = new THREE.Shape(points);
    const positions: number[] = [], uv: number[] = [], indices: number[] = [];
    for (const row of rows) {
      const y = LABELS[row].y;
      kit.add(new THREE.ExtrudeGeometry(shape, { depth: DEPTH, bevelEnabled: false }), 0x1f533b, 0, y, BOARD_Z);
      const start = positions.length / 3;
      for (const [i, point] of points.entries()) {
        const [u, v] = outline[i];
        positions.push(point.x, point.y + y, BOARD_Z + DEPTH + .003);
        uv.push(u, 1 - (row + v) / LABELS.length);
      }
      // Reverse winding on the mirrored pentagon so both faces point toward the road.
      for (let i = start + 1; i < start + points.length - 1; i++) {
        if (left) indices.push(start, i + 1, i);
        else indices.push(start, i, i + 1);
      }
    }
    kit.finish();
    const faces = new THREE.BufferGeometry();
    faces.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    faces.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    faces.setIndex(indices);
    group.add(new THREE.Mesh(faces, paint));
    scene.add(group);
    colliders.push({ minX: x - BASE_RADIUS, maxX: x + BASE_RADIUS,
      minZ: z - BASE_RADIUS, maxZ: z + BASE_RADIUS, floor: 1 });
  }
}
