import * as THREE from 'three';
import { FIELD_EAST_X, FIELD_FRONT_Z } from '../../game/sideZone/lakeMapLayout.ts';
import { makeCanvasTexture } from '../kosUtils.ts';
import { Kit } from './gardenKit.ts';

function marketFace(): THREE.Texture {
  return makeCanvasTexture(512, 160, (ctx, w, h) => {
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
    ctx.fillStyle = '#fff8de';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '900 104px sans-serif';
    ctx.fillText('PASAR', 318, 85, 338);
  });
}

export function buildMarketSignpost(texture: THREE.Texture = marketFace()): THREE.Group {
  const group = new THREE.Group();
  group.name = 'lake_market_signpost';
  // Extend the last fence post above its cap, inside the existing collider.
  group.position.set(FIELD_EAST_X, 0, FIELD_FRONT_Z);
  const wood = new Kit(group, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .88 }));
  wood.cyl(0x885132, 0, 1.85, 0, .084, .10, 1.52);
  wood.cyl(0xe6ae69, 0, 2.58, 0, .13, .13, .08);
  wood.add(new THREE.ConeGeometry(.19, .16, 8), 0xb45736, 0, 2.70, 0);
  wood.box(0x784329, 0, 2.02, .15, 2.82, .94, .14);
  wood.box(0xd5914c, 0, 2.02, .22, 2.74, .86, .04);
  wood.finish();

  // Face the southern road. The first leg to the market is straight across the pier.
  const face = new THREE.Mesh(new THREE.PlaneGeometry(2.70, .84),
    new THREE.MeshBasicMaterial({ map: texture, toneMapped: false }));
  face.position.set(0, 2.02, .244);
  group.add(face);
  return group;
}
