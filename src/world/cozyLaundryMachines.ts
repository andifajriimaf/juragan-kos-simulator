import { bindDoors, bindLaundryHint } from './laundryMotion.ts';
import * as THREE from 'three';
import { ColoredParts } from './coloredParts.ts';
import { makeBadgeSprite, tagInteractable } from './kosUtils.ts';
import { makeSoapFoamTexture } from './laundryRealismEnhancements.ts';
import type { SideBusinessHost } from './sideBusinessBuilder.ts';

// One cabinet geometry per shop, including both bezels, brass pulls and reflections.
// Only clothes, wash effects, LEDs and the badge change at runtime.
function cabinet(premium: boolean, closed = true) {
  const p = new ColoredParts();
  const width = premium ? 0.96 : 0.78;
  const edge = premium ? 0x194840 : 0x407789;
  const trim = premium ? 0xdfa752 : 0x89bfd3;
  const radius = premium ? 0.305 : 0.28;
  p.box(0xfff2da, width, 1.86, 0.68, 0, 0.97, 0);
  p.box(edge, width - 0.04, 0.065, 0.62, 0, 0.035, 0);
  for (const y of [0.45, 1.38]) {
    p.add(new THREE.PlaneGeometry(width, 0.145), edge, 0, y + 0.375, 0.342);
    p.add(new THREE.PlaneGeometry(0.185, 0.05), trim, -width * 0.29, y + 0.375, 0.345);
    p.add(new THREE.CircleGeometry(0.045, 8), 0xffde99, 0, y + 0.375, 0.345);
    if (!closed) {
      p.add(new THREE.CircleGeometry(radius, 16), 0x162932, 0, y, 0.351);
      continue;
    }
    p.add(new THREE.RingGeometry(radius - 0.043, radius, 16), trim, 0, y, 0.354);
    p.add(new THREE.CircleGeometry(radius - 0.043, 16), 0x192a35, 0, y, 0.354);
    p.add(new THREE.CircleGeometry(radius - 0.063, 16), y > 1 ? 0x436465 : 0x36505a, 0, y, 0.356);
    p.add(new THREE.RingGeometry(0.176, 0.197, 5, 1, y > 1 ? 1.58 : 1.88, 0.96), 0x89afb7, 0, y, 0.359);
    p.box(edge, 0.045, 0.132, 0.038, radius - 0.013, y, 0.368);
  }
  return p.finish();
}

function foldedLoad() {
  const p = new ColoredParts();
  const cloth = [[-0.08, -0.056, 0xe78551], [0.08, -0.04, 0x64b6bf], [0, 0.048, 0xffd88e]];
  cloth.forEach(([x, y, color], layer) => {
    p.add(new THREE.CircleGeometry(0.095, 7).scale(1.1, 0.78, 1), color, x, y, 0.002 * layer);
  });
  return p.finish();
}

export function buildLaundryTowers(host: SideBusinessHost, parent: THREE.Group, premium: boolean) {
  const body = cabinet(premium);
  const shell = cabinet(premium, false);
  const radius = premium ? 0.305 : 0.28;
  const rim = new ColoredParts();
  rim.add(new THREE.RingGeometry(radius - 0.043, radius, 16), premium ? 0xdfa752 : 0x89bfd3, radius, 0, 0);
  rim.add(new THREE.CircleGeometry(radius - 0.043, 16), 0x36505a, radius, 0, 0);
  rim.box(0x244550, 0.045, 0.132, 0.038, radius * 2 - 0.013, 0, 0.014);
  const hatch = rim.finish();
  const loads = foldedLoad();
  const finish = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62 });
  const display = new THREE.PlaneGeometry(0.129, 0.053);
  const lens = new THREE.CircleGeometry(0.207, 16);
  const wash = new THREE.MeshBasicMaterial({
    map: makeSoapFoamTexture(), transparent: true, opacity: 0.6, depthWrite: false,
  });
  const heat = new THREE.MeshBasicMaterial({
    color: 0xff9d43, transparent: true, opacity: 0.35, depthWrite: false,
  });
  const z = premium ? -3.18 : -0.92;
  const positions = premium ? [-0.65, 0.45, 1.55] : [-0.88, 0, 0.88];
  if (premium) {
    const decor = new THREE.InstancedMesh(body, finish, 4);
    [-4.2, -3.15, 2.65, 3.75].forEach((x, i) => {
      decor.setMatrixAt(i, new THREE.Matrix4().makeTranslation(x, 0.14, z));
    });
    parent.add(decor);
  }
  positions.forEach((x, index) => {
    const group = new THREE.Group();
    group.position.set(x, 0.14, z);
    const closed = new THREE.Mesh(body, finish);
    group.add(closed);
    bindDoors(group, closed, shell, hatch, radius);
    if (index === 0) bindLaundryHint(group);
    const drum = (y: number, effect: THREE.Material) => {
      const spin = new THREE.Group();
      spin.position.set(0, y, 0.364);
      const pile = new THREE.Group();
      pile.add(new THREE.Mesh(loads, finish));
      pile.visible = false;
      spin.add(pile);
      const disc = new THREE.Mesh(lens, effect);
      disc.position.set(0, y, 0.373);
      disc.visible = false;
      const led = new THREE.MeshStandardMaterial({ color: 0x96abb0, emissive: 0x64748b });
      const light = new THREE.Mesh(display, led);
      light.position.set(premium ? 0.28 : 0.23, y + 0.375, 0.346);
      group.add(spin, disc, light);
      return { spin, pile, disc, led };
    };
    const bottom = drum(0.45, wash);
    const top = drum(1.38, heat);
    const badge = makeBadgeSprite(`M${index + 1}`, '#64748b');
    badge.scale.setScalar(premium ? 0.56 : 0.38);
    badge.position.set(0, 2.18, 0.4);
    group.add(badge);
    tagInteractable(group, {
      id: `laundry_machine_${index}`, kind: 'laundry_machine', laundryIndex: index,
      label: `Mesin Cuci & Pengering #${index + 1}`,
    });
    parent.add(group);
    host.interactables.push(group);
    host.laundryMachines.push({
      group, baseX: x, badge, lastBadgeKey: `M${index + 1}|#64748b`,
      drumSpinGroup: bottom.spin, clothesPile: bottom.pile, waterDisc: bottom.disc, ledMat: bottom.led,
      dryerSpinGroup: top.spin, dryerClothesPile: top.pile, dryerGlowDisc: top.disc, dryerLedMat: top.led,
    });
  });
}
