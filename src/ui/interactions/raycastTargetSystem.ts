import * as THREE from 'three';
import type { GameState, InteractableInfo } from '../../types';

export interface RaycastTargetHost {
  readonly state: GameState;
  readonly started: boolean;
  readonly modalOpen: boolean;
  readonly camera: THREE.Camera;
  readonly raycaster: THREE.Raycaster;
  readonly cameraMode: string;
  readonly playerPos: THREE.Vector3;
  readonly interactables: ReadonlyArray<THREE.Object3D>;
  readonly rayNdc: THREE.Vector2;
  readonly rayHits: THREE.Intersection[];
  readonly rayWorldPos: THREE.Vector3;
  readonly highlightPos: THREE.Vector3;
  readonly elPrompt: HTMLElement;
  readonly elPromptLabel: HTMLElement;
  readonly elTouchInteract: HTMLElement;
  currentTarget: InteractableInfo | null;
  setInteractHighlight(pos: THREE.Vector3 | null): void;
  isInteractableSkipped(info: InteractableInfo, worldPos?: THREE.Vector3, dist?: number): boolean;
}

const nearbyTargetsScratch: THREE.Object3D[] = [];
const _benchFront = new THREE.Vector3();
const _benchQuat = new THREE.Quaternion();

export function updateRaycastTarget(host: RaycastTargetHost): void {
  const isIso = host.cameraMode === 'isometric';

  if (!host.started || host.modalOpen) {
    host.currentTarget = null;
    host.setInteractHighlight(null);
    host.elPrompt.classList.add('hidden');
    host.elTouchInteract.classList.add('hidden');
    return;
  }

  let found: InteractableInfo | null = null;
  let foundObj: THREE.Object3D | null = null;
  let hasFoundPos = false;

  if (!isIso) {
    host.rayNdc.set(0, 0);
    host.raycaster.setFromCamera(host.rayNdc, host.camera);
    host.raycaster.far = 7.2;
    host.rayHits.length = 0;
    nearbyTargetsScratch.length = 0;
    for (const obj of host.interactables) {
      if (!obj.visible) continue;
      obj.getWorldPosition(host.rayWorldPos);
      if (host.rayWorldPos.distanceToSquared(host.playerPos) <= 72.25) {
        nearbyTargetsScratch.push(obj);
      }
    }
    const hits =
      nearbyTargetsScratch.length > 0
        ? host.raycaster.intersectObjects(nearbyTargetsScratch, true, host.rayHits)
        : host.rayHits;
    for (const hit of hits) {
      let visible = true;
      let cur: THREE.Object3D | null = hit.object;
      while (cur) {
        if (!cur.visible) {
          visible = false;
          break;
        }
        cur = cur.parent;
      }
      if (!visible) continue;

      const info = hit.object.userData.interactable as InteractableInfo | undefined;
      if (info) {
        hit.object.getWorldPosition(host.rayWorldPos);
        const d = host.rayWorldPos.distanceTo(host.playerPos);
        if (d <= 4.5 && !host.isInteractableSkipped(info, host.rayWorldPos, d)) {
          found = info;
          foundObj = hit.object;
          host.highlightPos.copy(host.rayWorldPos);
          hasFoundPos = true;
          break;
        }
      }
    }
  }

  // Plain loop (tanpa closure) karena cek ini jalan tiap frame dari render loop.
  let bannerUnlocked = host.state.tenantsServed > 0;
  if (!bannerUnlocked) {
    for (const room of host.state.rooms) {
      if (room.tenant !== null) {
        bannerUnlocked = true;
        break;
      }
    }
  }
  if (found && found.kind === 'garden_bench' && bannerUnlocked && !host.state.bannerInstalled) {
    found = null;
  } else if (found && found.kind === 'lamp') {
    const rIdx = found.roomIndex ?? -1;
    const rm = host.state.rooms[rIdx];
    const hitDist = host.highlightPos.distanceTo(host.playerPos);
    if (!rm?.lampBroken && (host.playerPos.z > -5.8 || hitDist > 1.15)) {
      found = null;
    }
  } else if (found && found.kind !== 'door' && host.playerPos.z < -3.65 && host.playerPos.z > -5.45) {
    const hitDist = host.highlightPos.distanceTo(host.playerPos);
    if (hitDist > 1.75) {
      found = null;
    }
  }

  if (!found) {
    const maxRange = isIso ? 2.65 : 2.35;
    let bestScore = Infinity;
    const worldPos = host.rayWorldPos;
    for (const obj of host.interactables) {
      const objInfo = obj.userData.interactable as InteractableInfo | undefined;
      let visible = true;
      let cur: THREE.Object3D | null = objInfo?.kind === 'door' ? obj.parent : obj;
      while (cur) {
        if (!cur.visible) {
          visible = false;
          break;
        }
        cur = cur.parent;
      }
      if (!visible) continue;

      obj.getWorldPosition(worldPos);
      const dy = worldPos.y - host.playerPos.y;
      if (dy < -1.15 || dy > 2.85) continue;
      const d = Math.hypot(
        worldPos.x - host.playerPos.x,
        worldPos.z - host.playerPos.z
      );
      if (d < maxRange) {
        const info = obj.userData.interactable as InteractableInfo | undefined;
        if (info && !host.isInteractableSkipped(info, worldPos, d)) {
          let bias = 0;
          if (info.kind === 'banner_kos') {
            bias = -1.35;
          } else if (info.kind === 'door') {
            bias = -0.65;
          } else if (info.kind === 'lamp') {
            const rm = info.roomIndex !== undefined ? host.state.rooms[info.roomIndex] : undefined;
            bias = rm?.lampBroken ? -0.95 : -0.35;
          } else if (info.kind === 'garden_bench') {
            bias = 0.7;
          } else if (info.kind === 'placed_plant') {
            bias = 0.45;
          } else if (info.kind === 'street_npc') {
            const dc = host.state.dailyChores;
            const doneToday =
              dc &&
              dc.day === host.state.day &&
              ((dc.helpedStreetNpcIds?.includes(info.id) ?? false) ||
                (dc.promotedStreetNpcIds?.includes(info.id) ?? false));
            if (doneToday) bias = 0.65;
          }
          const score = d + bias;
          if (score < bestScore) {
            bestScore = score;
            found = info;
            foundObj = obj;
            host.highlightPos.copy(host.rayWorldPos);
            hasFoundPos = true;
          }
        }
      }
    }
  }

  // Benches can only be used from the FRONT (backrest side is not sittable): if the player
  // stands behind the bench, suppress the prompt/ring entirely. Seated players (dist ~0)
  // are exempt so the stand-up prompt still shows.
  if (found && found.kind === 'garden_bench' && foundObj) {
    const dx = host.playerPos.x - host.highlightPos.x;
    const dz = host.playerPos.z - host.highlightPos.z;
    const distC = Math.hypot(dx, dz);
    if (distC > 0.55) {
      foundObj.getWorldQuaternion(_benchQuat);
      _benchFront.set(0, 0, 1).applyQuaternion(_benchQuat);
      const dot = (dx / distC) * _benchFront.x + (dz / distC) * _benchFront.z;
      if (dot < -0.08) found = null;
    }
  }

  host.currentTarget = found;
  host.setInteractHighlight(found && hasFoundPos ? host.highlightPos : null);
  if (found) {
    let promptLabel = found.label;
    if (found.kind === 'street_npc') {
      const dc = host.state.dailyChores;
      const doneToday =
        dc &&
        dc.day === host.state.day &&
        ((dc.helpedStreetNpcIds?.includes(found.id) ?? false) ||
          (dc.promotedStreetNpcIds?.includes(found.id) ?? false));
      if (doneToday) promptLabel = `${found.label} · Sudah hari ini`;
    }
    host.elPromptLabel.textContent = promptLabel;
    host.elPrompt.classList.remove('hidden');
    const actionOnly = promptLabel.split(' (')[0].trim() || promptLabel;
    host.elTouchInteract.textContent =
      actionOnly.length > 26 ? `${actionOnly.slice(0, 25).trimEnd()}…` : actionOnly;
    host.elTouchInteract.classList.remove('hidden');
  } else {
    host.elPrompt.classList.add('hidden');
    host.elTouchInteract.classList.add('hidden');
  }
}
