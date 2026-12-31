import * as THREE from 'three';
import { isPartitionId } from '../game/core/ownerPartitions.ts';
import { halfDepth, halfWidth } from '../game/core/ownerDecor.ts';
import { OWNER_ROOM_HALF_DEPTH, OWNER_ROOM_HALF_WIDTH } from '../game/core/ownerRoom.ts';
import type { Furniture } from '../world/ownerLayout';

export function createDecorGuides(group: THREE.Group, scene: THREE.Scene, width: number, depth: number, initial: Furniture) {
  const lines: number[] = [];
  const front = OWNER_ROOM_HALF_DEPTH, back = front - depth;
  const left = -OWNER_ROOM_HALF_WIDTH, right = left + width;
  for (let x = left; x <= right; x += 0.3) lines.push(x, 0, back, x, 0, front);
  for (let z = back; z <= front; z += 0.3) lines.push(left, 0, z, right, 0, z);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(lines, 3));
  const grid = new THREE.LineSegments(geometry, new THREE.LineBasicMaterial({ color: 0xffeacf }));
  grid.position.y = 0.04;
  grid.material.transparent = true;
  grid.material.opacity = 0.33;
  grid.material.depthWrite = false;
  const marker = new THREE.Mesh(new THREE.PlaneGeometry(1, 1),
    new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.58, depthWrite: false }));
  marker.rotation.x = -Math.PI / 2;
  const outline = new THREE.BoxHelper(initial.root, 0x98ffac);
  outline.material.depthTest = false;
  outline.material.transparent = true;
  outline.renderOrder = 10;
  scene.add(outline);
  group.add(grid, marker);
  return {
    update(selected: Furniture, chosen: boolean, mounted: boolean, plan: boolean, invalid: boolean) {
      grid.visible = plan || (chosen && !mounted);
      marker.visible = chosen && !mounted;
      outline.visible = chosen && (mounted || isPartitionId(selected.id));
      const color = invalid ? 0xff584b : 0x93ff98;
      if (marker.visible) {
        marker.material.color.setHex(color);
        marker.position.set(selected.x, 0.055, selected.z);
        marker.scale.set(halfWidth(selected) * 2 + 0.12, halfDepth(selected) * 2 + 0.12, 1);
      }
      if (outline.visible) {
        outline.material.color.setHex(color);
        selected.root.updateWorldMatrix(true, true);
        outline.setFromObject(selected.root);
      }
    },
    dispose() {
      for (const helper of [grid, marker, outline]) {
        helper.removeFromParent();
        helper.geometry.dispose();
        helper.material.dispose();
      }
    },
  };
}
