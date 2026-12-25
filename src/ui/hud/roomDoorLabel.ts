// Label ringkas di atas pintu kamar terisi: nama penyewa & sisa hari sewa.
// Muncul saat kamera diarahkan ke pintu (pintu terisi terdekat ke tengah
// layar) lalu memudar halus saat kamera berpaling. Posisinya dijaga di area
// aman supaya tidak menutupi HUD. Tanpa alokasi objek baru di render loop.

import * as THREE from 'three';
import type { GameState, InteractableInfo } from '../../types';
import { readCachedWorldPosition } from '../../world/kosUtils.ts';
import {
  formatRoomDoorDaysLeft,
  getRoomConditionIndicator,
  getRoomDoorInfo,
} from '../../game/core/roomDoorLabel.ts';

export interface RoomDoorLabelHost {
  readonly state: GameState;
  readonly started: boolean;
  /** Disembunyikan saat modal/HP/Mode Foto/layar judul terbuka. */
  readonly hidden: boolean;
  readonly isIsometric: boolean;
  readonly camera: THREE.PerspectiveCamera;
  /** Posisi pemain: label hanya muncul saat pemain benar-benar dekat pintu. */
  readonly playerPos: THREE.Vector3;
  readonly interactables: ReadonlyArray<THREE.Object3D>;
  /** Ukuran panggung (sudah memperhitungkan mode auto-landscape-rotated). */
  readonly stageWidth: number;
  readonly stageHeight: number;
  readonly labelEl: HTMLElement | null;
  readonly nameEl: HTMLElement | null;
  readonly daysEl: HTMLElement | null;
}

// Scratch modul: dipakai ulang tiap frame supaya render loop bebas alokasi.
const doorWorld = new THREE.Vector3();
const doorAnchor = new THREE.Vector3();
const doorNdc = new THREE.Vector3();
const camForward = new THREE.Vector3();

// Cache DOM terakhir: textContent & transform hanya ditulis saat berubah.
let visibleNow = false;
let shownRoomIndex = -1;
let shownDay = -1;
let shownBillDay = -1;
let shownName = '';
let shownDaysText = '';
let shownConditionTag: string | null = null;
let lastPxX = Number.NaN;
let lastPxY = Number.NaN;
let labelW = 110;
let labelH = 40;

function isVisibleChain(obj: THREE.Object3D): boolean {
  let cur: THREE.Object3D | null = obj;
  while (cur) {
    if (!cur.visible) return false;
    cur = cur.parent;
  }
  return true;
}

function hideRoomDoorLabel(label: HTMLElement): void {
  if (!visibleNow) return;
  visibleNow = false;
  shownRoomIndex = -1;
  label.classList.remove('show');
}

export function updateRoomDoorLabel(host: RoomDoorLabelHost): void {
  const label = host.labelEl;
  if (!label) return;
  if (!host.started || host.hidden) {
    hideRoomDoorLabel(label);
    return;
  }
  const camera = host.camera;
  camera.getWorldDirection(camForward);

  // Toleransi bidik: isometrik lebih longgar (kamera selalu memandang pemain),
  // third-person harus benar-benar mengarahkan kamera ke pintu.
  const limitX = host.isIsometric ? 0.62 : 0.26;
  const limitY = host.isIsometric ? 0.62 : 0.32;

  let bestScore = 1;
  let bestRoomIndex = -1;
  let bestObj: THREE.Object3D | null = null;
  const list = host.interactables;
  for (let i = 0; i < list.length; i++) {
    const obj = list[i];
    const info = obj.userData.interactable as InteractableInfo | undefined;
    if (!info || info.kind !== 'door' || info.roomIndex === undefined) continue;
    const room = host.state.rooms[info.roomIndex];
    if (!room || !room.tenant) continue;
    if (!isVisibleChain(obj)) continue;

    readCachedWorldPosition(obj, doorWorld);
    // Hanya tampil saat pemain berada dekat pintu (di depan pintu), bukan dari jauh.
    const pdx = doorWorld.x - host.playerPos.x;
    const pdz = doorWorld.z - host.playerPos.z;
    if (pdx * pdx + pdz * pdz > 3.2 * 3.2) continue;
    if (Math.abs(doorWorld.y - host.playerPos.y) > 1.6) continue;
    const dx = doorWorld.x - camera.position.x;
    const dy = doorWorld.y - camera.position.y;
    const dz = doorWorld.z - camera.position.z;
    const dist = Math.hypot(dx, dy, dz);
    if (dist < 0.3 || dist > 80) continue;
    // Pintu harus di depan kamera, bukan di belakang punggung.
    if (dx * camForward.x + dy * camForward.y + dz * camForward.z <= 0.2) continue;

    doorNdc.copy(doorWorld).project(camera);
    if (doorNdc.z < -1 || doorNdc.z > 1) continue;
    const ax = doorNdc.x / limitX;
    const ay = doorNdc.y / limitY;
    const score = ax * ax + ay * ay;
    if (score > 1 || score >= bestScore) continue;
    bestScore = score;
    bestRoomIndex = info.roomIndex;
    bestObj = obj;
  }

  if (bestObj === null || bestRoomIndex < 0) {
    hideRoomDoorLabel(label);
    return;
  }
  const roomObj = host.state.rooms[bestRoomIndex];
  const tenant = roomObj?.tenant;
  if (!roomObj || !tenant) {
    hideRoomDoorLabel(label);
    return;
  }

  // Teks hanya disusun/ditulis saat kamar target, hari, nama penyewa, atau kondisi kamar berubah
  // (tanpa alokasi string/objek di frame biasa).
  const billDayNow = tenant.nextBillDay ?? -1;
  const condNow = getRoomConditionIndicator(roomObj);
  if (
    shownRoomIndex !== bestRoomIndex ||
    shownDay !== host.state.day ||
    shownBillDay !== billDayNow ||
    shownName !== tenant.name ||
    shownConditionTag !== condNow.tag
  ) {
    const infoRoom = getRoomDoorInfo(host.state, bestRoomIndex);
    if (!infoRoom) {
      hideRoomDoorLabel(label);
      return;
    }
    shownRoomIndex = bestRoomIndex;
    shownDay = host.state.day;
    shownBillDay = billDayNow;
    shownName = infoRoom.tenantName;
    shownConditionTag = infoRoom.conditionTag;
    if (host.nameEl) host.nameEl.textContent = infoRoom.tenantName;
    const daysText = formatRoomDoorDaysLeft(infoRoom.daysLeft, infoRoom.conditionTag);
    if (daysText !== shownDaysText) {
      shownDaysText = daysText;
      if (host.daysEl) host.daysEl.textContent = daysText;
    }
  }

  // Jangkar label sedikit di atas daun pintu.
  readCachedWorldPosition(bestObj, doorAnchor);
  doorAnchor.y += 1.15;
  doorNdc.copy(doorAnchor).project(camera);

  const w = host.stageWidth;
  const h = host.stageHeight;
  let px = (doorNdc.x * 0.5 + 0.5) * w;
  let py = (-doorNdc.y * 0.5 + 0.5) * h;

  if (!visibleNow) {
    labelW = label.offsetWidth || 110;
    labelH = label.offsetHeight || 40;
  }
  // Area aman: hindari topbar + objektif (atas), dock (bawah), dan ikon HP (kanan).
  const halfW = labelW * 0.5;
  const minPx = 12 + halfW;
  const maxPx = Math.max(minPx, w - 84 - halfW);
  const minPy = 118 + labelH;
  const maxPy = Math.max(minPy, h - 64);
  if (px < minPx) px = minPx;
  else if (px > maxPx) px = maxPx;
  if (py < minPy) py = minPy;
  else if (py > maxPy) py = maxPy;

  const roundedX = Math.round(px);
  const roundedY = Math.round(py);
  if (roundedX !== lastPxX || roundedY !== lastPxY) {
    lastPxX = roundedX;
    lastPxY = roundedY;
    label.style.transform = `translate3d(${roundedX}px, ${roundedY}px, 0) translate(-50%, -100%)`;
  }
  if (!visibleNow) {
    visibleNow = true;
    label.classList.add('show');
  }
}
