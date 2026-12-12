import * as THREE from 'three';
import { makeWoodTexture } from './stylized.ts';

export interface GateSignHost {
  mat(color: number, roughness?: number, map?: THREE.Texture): THREE.Material;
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

export interface ArchedGateSign {
  group: THREE.Group;
  /** Main arched board mesh (material group 0 = caps with sign texture, group 1 = wood rim). */
  board: THREE.Mesh;
}

function archedShape(width: number, springY: number, peakY: number): THREE.Shape {
  const hw = width / 2;
  const s = new THREE.Shape();
  s.moveTo(-hw, 0);
  s.lineTo(-hw, springY);
  s.quadraticCurveTo(-hw, peakY, 0, peakY);
  s.quadraticCurveTo(hw, peakY, hw, springY);
  s.lineTo(hw, 0);
  s.closePath();
  return s;
}

function ribbonShape(width: number): THREE.Shape {
  const hw = width / 2;
  const s = new THREE.Shape();
  s.moveTo(-hw, 0.1);
  s.quadraticCurveTo(0, 0.52, hw, 0.1);
  s.lineTo(hw, -0.14);
  s.quadraticCurveTo(0, 0.26, -hw, -0.14);
  s.closePath();
  return s;
}

function makeLantern(host: GateSignHost, ironMat: THREE.Material, glassMat: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.12, 6), ironMat);
  cap.position.y = 0.16;
  cap.castShadow = true;
  g.add(cap);
  const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.1, 0.2, 6), glassMat);
  glass.position.y = 0;
  g.add(glass);
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.09, 0.04, 6), ironMat);
  base.position.y = -0.12;
  g.add(base);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.045, 0.012, 6, 12), ironMat);
  ring.position.y = 0.26;
  g.add(ring);
  void host;
  return g;
}

/**
 * Arched wooden gate sign with ribbon sub-sign, wrought-iron scroll brackets and
 * hanging lanterns at both ends (the reference-photo style). Board caps use the
 * sign texture (material group 0); rim uses wood. Origin at board bottom-center.
 */
export function buildArchedGateSign(
  host: GateSignHost,
  opts: { width: number; mainTex: THREE.Texture; subTex: THREE.Texture; variant?: 'arch' | 'flat' }
): ArchedGateSign {
  const group = new THREE.Group();
  const W = opts.width;
  const ironMat = new THREE.MeshStandardMaterial({ color: 0x27272a, roughness: 0.45, metalness: 0.75 });
  const goldMat = host.mat(0xf59e0b, 0.35);
  const woodMat = host.mat(0xffffff, 0.72, makeWoodTexture('#8a5a33', '#6e4525'));
  const lampGlassMat = new THREE.MeshStandardMaterial({
    color: 0xffd9a0,
    emissive: 0xfbbf24,
    emissiveIntensity: 2.2,
    roughness: 0.4,
  });

  let board: THREE.Mesh;
  if (opts.variant === 'flat') {
    // Original flat board (taller than wide per feedback): straight red sign texture
    // on both faces, wood edges, small flat sub-plank centered below.
    const capMat = new THREE.MeshBasicMaterial({ map: opts.mainTex });
    board = new THREE.Mesh(new THREE.BoxGeometry(W, 1.15, 0.07), [
      woodMat,
      woodMat,
      woodMat,
      woodMat,
      capMat,
      capMat,
    ]);
    board.position.y = 0.575;
    board.castShadow = true;
    group.add(board);
    const subBoard = new THREE.Mesh(new THREE.BoxGeometry(W * 0.62, 0.3, 0.05), [
      woodMat,
      woodMat,
      woodMat,
      woodMat,
      new THREE.MeshBasicMaterial({ map: opts.subTex }),
      new THREE.MeshBasicMaterial({ map: opts.subTex }),
    ]);
    subBoard.position.set(0, -0.22, 0);
    subBoard.castShadow = true;
    group.add(subBoard);
  } else {
    // Main arched board (extruded; caps carry the curved-lettering texture)
    const mainTex = opts.mainTex;
    mainTex.wrapS = THREE.ClampToEdgeWrapping;
    mainTex.wrapT = THREE.ClampToEdgeWrapping;
    mainTex.repeat.set(1 / W, 1 / 1.05);
    mainTex.offset.set(0.5, 0);
    const boardGeo = new THREE.ExtrudeGeometry(archedShape(W, 0.55, 1.05), {
      depth: 0.07,
      bevelEnabled: true,
      bevelThickness: 0.015,
      bevelSize: 0.02,
      bevelSegments: 1,
      curveSegments: 24,
    });
    boardGeo.translate(0, 0, -0.035);
    const capMat = new THREE.MeshBasicMaterial({ map: mainTex });
    board = new THREE.Mesh(boardGeo, [capMat, woodMat]);
    board.castShadow = true;
    group.add(board);

    // Ribbon sub-sign hanging below the board center
    const subTex = opts.subTex;
    subTex.wrapS = THREE.ClampToEdgeWrapping;
    subTex.wrapT = THREE.ClampToEdgeWrapping;
    const subW = W * 0.62;
    subTex.repeat.set(1 / subW, 1 / 0.66);
    subTex.offset.set(0.5, 0.14 / 0.66);
    const subGeo = new THREE.ExtrudeGeometry(ribbonShape(subW), {
      depth: 0.05,
      bevelEnabled: false,
      curveSegments: 24,
    });
    subGeo.translate(0, 0, -0.025);
    const subBoard = new THREE.Mesh(subGeo, [new THREE.MeshBasicMaterial({ map: subTex }), woodMat]);
    subBoard.position.set(0, -0.55, 0);
    subBoard.castShadow = true;
    group.add(subBoard);
  }

  // Scroll brackets + lanterns at both ends (iron curls sweeping out from the board ends)
  for (const side of [-1, 1]) {
    const scroll = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.035, 8, 20, Math.PI * 1.25), ironMat);
    scroll.position.set(side * (W / 2 + 0.18), 0.82, 0);
    scroll.rotation.z = side > 0 ? Math.PI * 0.85 : Math.PI * 0.15 + Math.PI * 0.85;
    scroll.castShadow = true;
    group.add(scroll);
    const dropRod = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.34, 8), ironMat);
    dropRod.position.set(side * (W / 2 + 0.22), 0.62, 0);
    group.add(dropRod);
    const lantern = makeLantern(host, ironMat, lampGlassMat);
    lantern.position.set(side * (W / 2 + 0.22), 0.32, 0);
    group.add(lantern);
    const finial = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 8), goldMat);
    finial.position.set(side * (W / 2 + 0.05), 0.62, 0);
    group.add(finial);
  }

  return { group, board };
}
