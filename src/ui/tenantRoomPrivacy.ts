// Privasi kamar penghuni: aturan izin masuk saat penghuni ada di kamar, minta izin
// lewat dialog RPG, & menegur Juragan saat jam tidur/istirahat. Dipisah dari main.ts.

import type { GameState, RoomState } from '../types';
import { sfx } from '../audio/index';
import { getRoomCenterX } from '../game/tenant/tenantSchedule';
import { FLOOR2_Y } from '../world/KosWorld';
import type { CharacterGesture, QuaterniusCharOptions } from '../world/QuaterniusCharacterLoader';
import type { NpcDialogueUI } from './dialogue/NpcDialogueUI';

type Tenant = NonNullable<RoomState['tenant']>;
type DialogueCfg = Parameters<NpcDialogueUI['open']>[0];

/** Bagian JuraganKosGame yang dibaca & ditulis logika privasi kamar. */
export interface TenantRoomPrivacyHost {
  readonly state: GameState;
  readonly world: {
    isTenantRigInsideRoom(roomIdx: number): boolean;
    getTenantWalkState(roomIdx: number): 'moving_in' | 'walking_back' | 'in_room_brief' | null;
    isTenantRigSleeping(roomIdx: number): boolean;
    playTenantGesture(roomIdx: number, gesture: CharacterGesture, duration?: number): void;
  };
  readonly playerPos: { readonly x: number; readonly y: number; readonly z: number };
  readonly roomPrivacyPermitted: Set<number>;
  readonly isStarted: boolean;
  readonly isModalOpen: boolean;
  readonly isDialogueVisible: boolean;
  roomPrivacyCooldown: number;
  movePlayerTo(x: number, y: number, z: number): void;
  setWalkTarget(x: number, z: number): void;
  playDoor(): void;
  syncAndSave(): void;
  getJuraganCallName(): string;
  openRpgDialogue(cfg: DialogueCfg): void;
  portraitForTenant(t: Tenant | { id?: string; name: string; shirtColor: number; archetype?: string; hasHijab?: boolean }): QuaterniusCharOptions;
  portraitImageForTenant(t: { name: string; archetypeLabel?: string; shirtColor?: number; skinColor?: number }): string;
  toast(msg: string): void;
  closeModal(): void;
}

/** Keluar dari kamar ke depan pintunya, tutup pintu, & cabut izin masuk. */
export function stepOutOfRoomState(host: TenantRoomPrivacyHost, roomIdx: number): void {
  const room = host.state.rooms[roomIdx];
  const cx = getRoomCenterX(roomIdx);
  const outY = room.floor === 2 ? FLOOR2_Y : 0;
  host.movePlayerTo(cx, outY, -1.95);
  host.setWalkTarget(cx, -1.95);
  room.doorOpen = false;
  room.bathDoorOpen = false;
  room.invitedIn = false;
  host.roomPrivacyPermitted.delete(roomIdx);
  host.playDoor();
  host.syncAndSave();
}

/** Apakah penghuni kamar ini benar-benar sedang berada di dalam kamarnya. */
export function isTenantPhysicallyInRoomState(host: TenantRoomPrivacyHost, roomIdx: number): boolean {
  const room = host.state.rooms[roomIdx];
  const t = room?.tenant;
  if (!t) return false;
  // Physical presence wins over the schedule: a tenant visibly inside counts as in-room
  // even when their scheduled activity still says otherwise (e.g. just walked back in).
  if (host.world.isTenantRigInsideRoom(roomIdx)) return true;
  const act = t.activity || 'in_room';
  const walkState = host.world.getTenantWalkState(roomIdx);
  return (
    walkState === 'in_room_brief' ||
    ((act === 'in_room' || act === 'sleeping') && walkState !== 'moving_in' && walkState !== 'walking_back')
  );
}

/** Minta izin sopan ke penghuni sebelum melakukan aksi di kamar yang sedang ditempati. */
export function requestTenantRoomPermissionState(
  host: TenantRoomPrivacyHost,
  roomIdx: number,
  actionDesc: string,
  onGranted: () => void
): void {
  const room = host.state.rooms[roomIdx];
  const t = room?.tenant;
  const act = t?.activity || 'in_room';
  const tenantInRoom = isTenantPhysicallyInRoomState(host, roomIdx);
  if (!tenantInRoom || host.roomPrivacyPermitted.has(roomIdx)) {
    onGranted();
    return;
  }

  const title = host.getJuraganCallName();
  sfx.playClick();
  host.openRpgDialogue({
    speakerName: `${t!.name} (Penghuni Kamar ${room.id})`,
    speakerRole: `Privasi Kamar ${room.id}`,
    text: `Kamar ${room.id} sedang ditempati ${t!.name}. Minta izin dulu sebelum ${actionDesc}?`,
    portrait: host.portraitForTenant(t!),
    portraitImage: host.portraitImageForTenant(t!),
    choices: [
      {
        label: `"Permisi ${t!.name}, boleh saya ${actionDesc}?"`,
        sublabel: 'Minta izin sopan ke penghuni kamar',
        tone: 'primary',
        onSelect: () => {
          const hasUrgentIssue = Boolean(room.lampBroken || (t!.complaint && !t!.complaint.resolved));
          const wantsPrivacy =
            !hasUrgentIssue &&
            (host.world.isTenantRigSleeping(roomIdx) ||
              host.state.timeOfDay >= 20.8 ||
              Math.random() < 0.22);
          if (wantsPrivacy) {
            sfx.playClick();
            host.world.playTenantGesture(roomIdx, 'shake', 1.0);
            host.openRpgDialogue({
              speakerName: t!.name,
              speakerRole: `Penghuni Kamar ${room.id}`,
              text:
                act === 'sleeping' || host.state.timeOfDay >= 20.8
                  ? `"Maaf ${title}, saya mau tidur dulu ya. Lagi nggak bisa diganggu, boleh saya istirahat sebentar?"`
                  : `"Maaf ${title}, saya lagi nggak bisa diganggu dulu ya. Boleh nanti aja?"`,
              portrait: host.portraitForTenant(t!),
              portraitImage: host.portraitImageForTenant(t!),
              choices: [
                {
                  label: 'Oh iya maaf, saya keluar dulu ya.',
                  sublabel: `Keluar dari Kamar ${room.id} & tutup pintu`,
                  tone: 'primary',
                  onSelect: () => {
                    host.closeModal();
                    stepOutOfRoomState(host, roomIdx);
                    host.roomPrivacyCooldown = 8;
                    host.toast(`Kamu keluar dari Kamar ${room.id} agar ${t!.name} bisa istirahat.`);
                  },
                },
              ],
            });
            return;
          }
          host.roomPrivacyPermitted.add(roomIdx);
          host.world.playTenantGesture(roomIdx, 'nod', 1.0);
          host.toast(`${t!.name}: "Oh iya silakan ${title}, nggak apa-apa kok!"`);
          host.closeModal();
          onGranted();
        },
      },
      {
        label: 'Oh maaf, nggak jadi deh.',
        onSelect: () => {
          sfx.playClick();
          host.closeModal();
        },
      },
    ],
  });
}

/** Cek tiap frame: Juragan masuk kamar penghuni saat jam tidur/istirahat → ditegur sopan. */
export function checkTenantRoomPrivacyState(host: TenantRoomPrivacyHost, dt: number): void {
  if (!host.isStarted) return;
  if (host.roomPrivacyCooldown > 0) host.roomPrivacyCooldown = Math.max(0, host.roomPrivacyCooldown - dt);

  const px = host.playerPos.x;
  const py = host.playerPos.y;
  const pz = host.playerPos.z;
  const playerFloor: 1 | 2 = py > 1.8 ? 2 : 1;

  // Clear visit permissions whenever Juragan is outside rooms
  if (pz > -3.45) {
    host.roomPrivacyPermitted.clear();
    return;
  }

  if (host.isModalOpen || host.isDialogueVisible || host.roomPrivacyCooldown > 0) return;

  for (let i = 0; i < host.state.rooms.length; i++) {
    const room = host.state.rooms[i];
    if (!room.tenant || room.floor !== playerFloor) continue;
    const cx = getRoomCenterX(i);
    if (Math.abs(px - cx) > 1.85 || pz > -3.7) continue;

    const t = room.tenant;
    if (!isTenantPhysicallyInRoomState(host, i)) continue;
    const act = t.activity || 'in_room';
    const hasUrgentIssue = Boolean(room.lampBroken || (t.complaint && !t.complaint.resolved));
    const isBedtime = host.world.isTenantRigSleeping(i) || host.state.timeOfDay >= 20.8;
    const wantsAlone = host.state.timeOfDay >= 13.0 && host.state.timeOfDay <= 14.0 && !room.invitedIn;

    if (!hasUrgentIssue && (isBedtime || wantsAlone)) {
      const title = host.getJuraganCallName();
      host.roomPrivacyCooldown = 12;
      sfx.playClick();
      host.world.playTenantGesture(i, 'wave', 1.1);
      host.openRpgDialogue({
        speakerName: t.name,
        speakerRole: `Penghuni Kamar ${room.id}`,
        text: isBedtime
          ? `"Permisi ${title}, sudah malam nih saya mau tidur dulu ya. Boleh saya istirahat sekarang?"`
          : `"Maaf ${title}, saya lagi nggak bisa diganggu dulu ya. Boleh saya minta privasi sebentar?"`,
        portrait: host.portraitForTenant(t),
        portraitImage: host.portraitImageForTenant(t),
        choices: [
          {
            label: isBedtime ? 'Oh iya, selamat istirahat ya!' : 'Oh iya maaf, saya keluar dulu ya.',
            sublabel: `Keluar dari Kamar ${room.id} & tutup pintu`,
            tone: 'primary',
            onSelect: () => {
              host.closeModal();
              stepOutOfRoomState(host, i);
              host.toast(`Kamu keluar dari Kamar ${room.id} supaya ${t.name} bisa istirahat.`);
            },
          },
        ],
      });
      break;
    }
  }
}
