import * as THREE from 'three';
import { FIELD_EAST_X, FIELD_FRONT_Z, SALE_LOT } from '../../game/sideZone/lakeMapLayout.ts';
import { makeCanvasTexture } from '../kosUtils.ts';
import { Kit } from './gardenKit.ts';

function directionFace(labels: readonly [string] | readonly [string, string]): THREE.Texture {
  return makeCanvasTexture(512, labels.length === 1 ? 160 : 280, (ctx, w, h) => {
    ctx.fillStyle = '#c48243';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#164b39';
    ctx.beginPath();
    ctx.roundRect(5, 5, w - 10, h - 10, 22);
    ctx.fill();
    ctx.strokeStyle = '#f5bd66';
    ctx.lineWidth = 5;
    ctx.stroke();
    // A solid arrow stays legible even when mobile fonts lack arrow glyphs.
    ctx.save();
    ctx.translate(0, (h - 160) / 2);
    ctx.fillStyle = '#ffda78';
    ctx.beginPath();
    ctx.moveTo(77, 26);
    ctx.lineTo(133, 84);
    ctx.lineTo(94, 84);
    ctx.lineTo(94, 133);
    ctx.lineTo(60, 133);
    ctx.lineTo(60, 84);
    ctx.lineTo(21, 84);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = '#fff8de';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '900 104px sans-serif';
    labels.forEach((label, i) => {
      ctx.fillText(label, 318, h / 2 + 5 + (i - (labels.length - 1) / 2) * 118, 338);
    });
  });
}

function signpost(texture: THREE.Texture, faceHeight: number, baseY: number): THREE.Group {
  const group = new THREE.Group();
  const centerY = 2.02;
  const capY = centerY + faceHeight / 2 + .14;
  const wood = new Kit(group, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .88 }));
  wood.cyl(0x885132, 0, (baseY + capY) / 2, 0, .084, .10, capY - baseY);
  wood.cyl(0xe6ae69, 0, capY, 0, .13, .13, .08);
  wood.add(new THREE.ConeGeometry(.19, .16, 8), 0xb45736, 0, capY + .12, 0);
  wood.box(0x784329, 0, centerY, .15, 2.82, faceHeight + .10, .14);
  wood.box(0xd5914c, 0, centerY, .22, 2.74, faceHeight + .02, .04);
  wood.finish();

  const face = new THREE.Mesh(new THREE.PlaneGeometry(2.70, faceHeight),
    new THREE.MeshBasicMaterial({ map: texture, toneMapped: false }));
  face.position.set(0, centerY, .244);
  group.add(face);
  return group;
}

export function buildMarketSignpost(texture: THREE.Texture = directionFace(['PASAR'])): THREE.Group {
  // Extend the last fence post above its cap, inside the existing collider.
  const group = signpost(texture, .84, 1.09);
  group.name = 'lake_market_signpost';
  group.position.set(FIELD_EAST_X, 0, FIELD_FRONT_Z);
  return group;
}

export function buildKosGardenSignpost(texture: THREE.Texture = directionFace(['KOSAN', 'KEBUN'])): THREE.Group {
  // Both routes start across the pier. Stand inside the lot in both ownership states.
  const group = signpost(texture, 1.47, 0);
  group.name = 'lake_kos_garden_signpost';
  group.position.set(SALE_LOT.maxX - .35, 0, SALE_LOT.minZ + .35);
  group.rotation.y = Math.PI;
  return group;
}
