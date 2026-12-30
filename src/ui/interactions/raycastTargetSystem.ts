import * as THREE from 'three';
import type { GameState, InteractableInfo } from '../../types';
import { resolveInteractionLabel } from '../../game/core/interactionLabels.ts';
import { readCachedWorldPosition } from '../../world/kosUtils.ts';

export interface RaycastTargetHost {
  readonly state: GameState;
  readonly started: boolean;
  readonly isSitting?: boolean;
  readonly modalOpen: boolean;
  /** True selama cutscene/dialog intro Pak RT: sembunyikan prompt & target info. */
  readonly pakRtIntroLocked?: boolean;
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
  /** Label info objek target di tengah bawah layar (HP/touch, UX penempatan HUD). */
  readonly elTargetInfo?: HTMLElement | null;
  /** True di perangkat sentuh: label info bawah juga menampilkan alasan objek terkunci. */
  readonly touchUi?: boolean;
  currentTarget: InteractableInfo | null;
  setInteractHighlight(pos: THREE.Vector3 | null): void;
  isInteractableSkipped(info: InteractableInfo, worldPos?: THREE.Vector3, dist?: number): boolean;
  /** Alasan singkat kenapa objek ini sedang dilewati (null kalau tidak ada alasan jelas). */
  unavailableReason?(info: InteractableInfo, worldPos?: THREE.Vector3, dist?: number): string | null;
}

const nearbyTargetsScratch: THREE.Object3D[] = [];
const nearbyUnavailableScratch: THREE.Object3D[] = [];
const benchWorldPosScratch = new THREE.Vector3();
const benchForwardScratch = new THREE.Vector3();
const benchQuatScratch = new THREE.Quaternion();
const reasonWorldPosScratch = new THREE.Vector3();
const PET_INTERACT_MAX_DIST = 1.45;
const DOOR_INTERACT_MAX_DIST = 1.55;
/** Jangkauan fallback objek biasa (pemain harus hampir menyentuhnya). */
export const INTERACT_MAX_DIST = 2.35;
export const INTERACT_MAX_DIST_ISO = 2.65;
/**
 * Rumpun rumput liar kecil: harus benar-benar berdiri di sampingnya (± satu langkah).
 * Sebelumnya ikut jangkauan objek biasa (2,35 m / 4,5 m saat dibidik) sehingga tombol
 * "Cabut Rumput Liar" sudah muncul padahal pemain masih jauh.
 */
export const WEED_INTERACT_MAX_DIST = 1.2;
/** Jarak pemain→objek terkunci supaya alasannya ditampilkan di label bawah. */
const UNAVAILABLE_REASON_MAX_DIST = 1.35;
let lastPromptVisible = false;
let lastPromptText = '';
let lastTouchText = '';
let touchDetail = '';
const TOUCH_ACTION_LENGTH = 26;
let lastTargetInfoText = '';
let lastTargetInfoVisible = false;

function isPetKind(kind: InteractableInfo['kind']): boolean {
  return kind === 'pet_cat' || kind === 'pet_dog';
}

function isDoorKind(kind: InteractableInfo['kind']): boolean {
  return (
    kind === 'door' ||
    kind === 'bath_door' ||
    kind === 'owner_room_entry' ||
    kind === 'owner_room_exit'
  );
}

/** Jangkauan interaksi (meter) untuk satu jenis objek pada mode kamera saat ini. */
export function interactMaxDistance(kind: InteractableInfo['kind'], isIso: boolean): number {
  if (isPetKind(kind)) return PET_INTERACT_MAX_DIST;
  if (isDoorKind(kind)) return DOOR_INTERACT_MAX_DIST;
  if (kind === 'weed') return WEED_INTERACT_MAX_DIST;
  return isIso ? INTERACT_MAX_DIST_ISO : INTERACT_MAX_DIST;
}

export function isPlayerNearBenchFront(obj: THREE.Object3D, playerPos: THREE.Vector3): boolean {
  let benchRoot = obj;
  while (
    benchRoot.parent &&
    (benchRoot.parent.userData.interactable as InteractableInfo | undefined)?.kind === 'garden_bench'
  ) {
    benchRoot = benchRoot.parent;
  }
  benchRoot.getWorldPosition(benchWorldPosScratch);
  const dx = playerPos.x - benchWorldPosScratch.x;
  const dz = playerPos.z - benchWorldPosScratch.z;
  if (dx * dx + dz * dz > 1.5 * 1.5) return false;
  benchRoot.getWorldQuaternion(benchQuatScratch);
  benchForwardScratch.set(0, 0, 1).applyQuaternion(benchQuatScratch);
  const forwardDot = dx * benchForwardScratch.x + dz * benchForwardScratch.z;
  return forwardDot >= -0.15;
}

export function updateRaycastTarget(host: RaycastTargetHost): void {
  const isIso = host.cameraMode === 'isometric';

  if (!host.started || host.modalOpen || host.pakRtIntroLocked) {
    host.currentTarget = null;
    host.setInteractHighlight(null);
    if (lastPromptVisible) {
      lastPromptVisible = false;
      host.elPrompt.classList.add('hidden');
      host.elTouchInteract.classList.add('hidden');
    }
    if (lastTargetInfoVisible || lastTargetInfoText !== '') {
      lastTargetInfoVisible = false;
      lastTargetInfoText = '';
      host.elTargetInfo?.classList.add('hidden');
    }
    return;
  }

  let found: InteractableInfo | null = null;
  let hasFoundPos = false;
  nearbyUnavailableScratch.length = 0;
  const collectUnavailable = host.touchUi && host.unavailableReason !== undefined;

  if (!isIso) {
    host.rayNdc.set(0, 0);
    host.raycaster.setFromCamera(host.rayNdc, host.camera);
    host.raycaster.far = 7.2;
    host.rayHits.length = 0;
    nearbyTargetsScratch.length = 0;
    for (const obj of host.interactables) {
      if (!obj.visible) continue;
      readCachedWorldPosition(obj, host.rayWorldPos);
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
        if (info.kind === 'garden_bench' && !isPlayerNearBenchFront(hit.object, host.playerPos)) {
          continue;
        }
        readCachedWorldPosition(hit.object, host.rayWorldPos);
        const d = host.rayWorldPos.distanceTo(host.playerPos);
        const maxHitDist =
          info.kind === 'weed'
            ? WEED_INTERACT_MAX_DIST
            : isPetKind(info.kind)
              ? PET_INTERACT_MAX_DIST
              : isDoorKind(info.kind)
                ? DOOR_INTERACT_MAX_DIST
                : 4.5;
        if (d <= maxHitDist && !host.isInteractableSkipped(info, host.rayWorldPos, d)) {
          found = info;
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
    const maxRange = isIso ? INTERACT_MAX_DIST_ISO : INTERACT_MAX_DIST;
    let bestScore = Infinity;
    const worldPos = host.rayWorldPos;
    for (const obj of host.interactables) {
      // Filter jarak dulu (aritmetika murah) sebelum menelusuri rantai parent & cek skip.
      readCachedWorldPosition(obj, worldPos);
      const dy = worldPos.y - host.playerPos.y;
      if (dy < -1.15 || dy > 2.85) continue;
      const objInfo = obj.userData.interactable as InteractableInfo | undefined;
      const infoRange = objInfo ? interactMaxDistance(objInfo.kind, isIso) : maxRange;
      const ddx = worldPos.x - host.playerPos.x;
      const ddz = worldPos.z - host.playerPos.z;
      const d2 = ddx * ddx + ddz * ddz;
      // Reuse this pass for the locked-object prompt, including weeds with
      // a smaller interaction radius. Preserve original order and tie rules.
      if (collectUnavailable && objInfo && d2 <= UNAVAILABLE_REASON_MAX_DIST * UNAVAILABLE_REASON_MAX_DIST) {
        nearbyUnavailableScratch.push(obj);
      }
      if (d2 >= infoRange * infoRange) continue;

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

      const d = Math.sqrt(d2);
      const info = objInfo;
      if (info && !host.isInteractableSkipped(info, worldPos, d)) {
        if (info.kind === 'garden_bench' && !isPlayerNearBenchFront(obj, host.playerPos)) {
          continue;
        }
        let bias = 0;
        if (info.kind === 'banner_kos') {
          bias = -1.35;
        } else if (info.kind === 'door') {
          bias = -0.65;
        } else if (info.kind === 'lamp') {
          const rm = info.roomIndex !== undefined ? host.state.rooms[info.roomIndex] : undefined;
          bias = rm?.lampBroken ? -0.95 : -0.35;
        } else if (info.kind === 'lake_bench') {
          bias = -0.65;
        } else if (info.kind === 'garden_bench') {
          bias = 0.7;
        } else if (info.kind === 'placed_plant') {
          bias = 0.45;
        } else if (info.kind === 'street_npc' && !info.marketShop) {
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
          host.highlightPos.copy(host.rayWorldPos);
          hasFoundPos = true;
        }
      }
    }
  }

  host.currentTarget = found;
  host.setInteractHighlight(found && hasFoundPos ? host.highlightPos : null);

  let promptLabel = '';
  let reasonText = '';
  if (found) {
    // Label diambil dari state terkini tiap frame (pintu kosong/terisi, lampu rusak/normal)
    // sehingga prompt ikut berubah tanpa perlu keluar-masuk fokus.
    promptLabel = resolveInteractionLabel(found, host.state);
    if (found.kind === 'lake_bench' && host.isSitting) promptLabel = 'Berdiri';
    if (found.kind === 'street_npc' && !found.marketShop) {
      const dc = host.state.dailyChores;
      const doneToday =
        dc &&
        dc.day === host.state.day &&
        ((dc.helpedStreetNpcIds?.includes(found.id) ?? false) ||
          (dc.promotedStreetNpcIds?.includes(found.id) ?? false));
      if (doneToday) promptLabel = `${promptLabel} · Sudah hari ini`;
    }
  } else if (host.touchUi && host.unavailableReason) {
    reasonText = nearestUnavailableReason(host, nearbyUnavailableScratch);
  }

  nearbyUnavailableScratch.length = 0;
  nearbyTargetsScratch.length = 0;
  host.rayHits.length = 0;

  if (found && promptLabel !== lastPromptText) {
    const split = promptLabel.indexOf(' (');
    const action = split < 0 ? promptLabel : promptLabel.slice(0, split).trim() || promptLabel;
    const truncate = action.length > TOUCH_ACTION_LENGTH;
    const touchText = truncate ? `${action.slice(0, TOUCH_ACTION_LENGTH - 1).trimEnd()}…` : action;
    // Avoid duplicating the action but retain any condition or truncated text.
    touchDetail = truncate ? promptLabel : split < 0 ? '' : promptLabel.slice(split + 1);
    lastPromptText = promptLabel;
    host.elPromptLabel.textContent = promptLabel;
    if (touchText !== lastTouchText) {
      lastTouchText = touchText;
      host.elTouchInteract.textContent = touchText;
    }
  }
  const detail = host.touchUi ? touchDetail : promptLabel;
  const targetInfoText = found ? (detail ? `🎯 ${detail}` : '') : reasonText ? `⛔ ${reasonText}` : '';
  if (targetInfoText !== lastTargetInfoText) {
    lastTargetInfoText = targetInfoText;
    if (host.elTargetInfo) host.elTargetInfo.textContent = targetInfoText;
  }
  const showTargetInfo = targetInfoText !== '';
  if (showTargetInfo !== lastTargetInfoVisible) {
    lastTargetInfoVisible = showTargetInfo;
    host.elTargetInfo?.classList.toggle('hidden', !showTargetInfo);
  }

  if (found) {
    if (!lastPromptVisible) {
      lastPromptVisible = true;
      host.elPrompt.classList.remove('hidden');
      host.elTouchInteract.classList.remove('hidden');
    }
  } else if (lastPromptVisible) {
    lastPromptVisible = false;
    host.elPrompt.classList.add('hidden');
    host.elTouchInteract.classList.add('hidden');
  }
}

/** Alasan objek terkunci terdekat (yang sedang dilewati aturan skip) untuk label bawah. */
function nearestUnavailableReason(host: RaycastTargetHost, nearby: readonly THREE.Object3D[]): string {
  const getReason = host.unavailableReason;
  if (!getReason) return '';
  let bestDist = UNAVAILABLE_REASON_MAX_DIST;
  let bestDistSq = bestDist * bestDist;
  let bestReason = '';
  for (const obj of nearby) {
    const info = obj.userData.interactable as InteractableInfo | undefined;
    if (!info) continue;
    // Filter jarak & tinggi dulu sebelum menelusuri rantai parent (hemat CPU tiap raycast).
    readCachedWorldPosition(obj, reasonWorldPosScratch);
    const dy = reasonWorldPosScratch.y - host.playerPos.y;
    if (dy < -1.15 || dy > 2.85) continue;
    const ddx = reasonWorldPosScratch.x - host.playerPos.x;
    const ddz = reasonWorldPosScratch.z - host.playerPos.z;
    const d2 = ddx * ddx + ddz * ddz;
    if (d2 > bestDistSq) continue;
    let visible = true;
    let cur: THREE.Object3D | null = obj;
    while (cur) {
      if (!cur.visible) {
        visible = false;
        break;
      }
      cur = cur.parent;
    }
    if (!visible) continue;
    const d = Math.sqrt(d2);
    if (d > bestDist) continue;
    if (!host.isInteractableSkipped(info, reasonWorldPosScratch, d)) continue;
    const reason = getReason(info, reasonWorldPosScratch, d);
    if (!reason) continue;
    bestDist = d;
    bestDistSq = d2;
    bestReason = reason;
  }
  return bestReason;
}
