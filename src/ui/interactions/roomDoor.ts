// Interaksi pintu kamar kos: buka/tutup pintu, ketuk pintu & minta izin masuk,
// kunci saat penghuni pergi/tidur, titip kresek Bu Dewi & paket Ojol di depan
// pintu, plus pintu kamar mandi (WC). Dipindah dari `performInteraction` di
// `main.ts` supaya tiap kelompok interaksi punya modul sendiri; semua teks &
// urutan cabangnya tidak diubah.

import type { GameState, RoomState } from '../../types.ts';
import type { DialogueOpenConfig } from '../dialogue/NpcDialogueUI.ts';
import { sfx } from '../../audio/index.ts';

/** Anak kos di kamar (bagian `RoomState` yang dipakai interaksi pintu). */
export type DoorTenant = NonNullable<RoomState['tenant']>;

/** Bagian `JuraganKosGame` yang dipakai interaksi pintu kamar. */
export interface RoomDoorHost {
  currentState(): GameState;
  /** Posisi Z pemain (dipakai untuk tahu Juragan masih di luar kamar). */
  playerPosZ(): number;
  /** Minta izin penghuni sebelum membuka pintu/bathroom (WA atau dialog). */
  requestTenantRoomPermission(roomIndex: number, what: string, onAllow: () => void): void;
  openModal(title: string, html: string): void;
  closeModal(): void;
  toast(msg: string, variant?: 'ok' | 'warn' | 'danger'): void;
  syncAndSave(): void;
  refreshTenantActivities(): void;
  openRpgDialogue(cfg: DialogueOpenConfig): void;
  portraitForTenant(t: DoorTenant, roomIdx?: number): DialogueOpenConfig['portrait'];
  portraitImageForTenant(t: DoorTenant): string;
  playPlayerGesture(gesture: 'repair' | 'knock' | 'drop', duration?: number): void;
  playTenantGesture(roomIndex: number, gesture: 'wave', duration?: number): void;
  getTenantWalkState?(roomIndex: number): 'moving_in' | 'walking_back' | 'in_room_brief' | null;
  /** True when the tenant rig is physically inside the room bounds right now (source of truth over the schedule activity). */
  isTenantInsideRoom?(roomIndex: number): boolean;
  /** True when the tenant rig is in the lying-down sleeping pose. */
  isTenantSleeping?(roomIndex: number): boolean;
  /** Catat aktivitas harian (Paket COD / titip kresek) untuk misi & target harian. */
  recordDailyActivity?(): void;
  /** Tandai paket COD sudah diantar hari ini (checklist Tugas Harian). */
  markCodDelivered?(): void;
}

/** Schedule activity corrected by physical presence: a tenant visibly inside (but whose schedule still says e.g. waiting_ojol/out) counts as home; a tenant scheduled as sleeping but visibly sitting awake also counts as home and awake. */
function resolveDoorAct(host: RoomDoorHost, roomIndex: number, rawAct: string): string {
  if (rawAct === 'sleeping' && host.isTenantSleeping && !host.isTenantSleeping(roomIndex) && host.isTenantInsideRoom?.(roomIndex)) {
    return 'in_room';
  }
  if (rawAct !== 'sleeping' && host.isTenantInsideRoom?.(roomIndex)) return 'in_room';
  return rawAct;
}

/** Pintu kamar mandi (WC) di dalam kamar: buka/tutup, minta izin ke penghuni. */
export function performBathDoorInteraction(host: RoomDoorHost, roomIndex: number): void {
  const room = host.currentState().rooms[roomIndex];
  if (!room.bathDoorOpen) {
    host.requestTenantRoomPermission(roomIndex, 'membuka & cek kamar mandi (WC)', () => {
      room.bathDoorOpen = true;
      sfx.playDoor(true);
      host.syncAndSave();
    });
  } else {
    room.bathDoorOpen = false;
    sfx.playDoor(false);
    host.syncAndSave();
  }
}

/** Pintu kamar: antar titipan/paket, ketuk & minta izin masuk, atau buka-tutup. */
export function performRoomDoorInteraction(host: RoomDoorHost, roomIndex: number): void {
  const st = host.currentState();
  const room = st.rooms[roomIndex];
  if (!room) return;
  const isOutsideRoom = host.playerPosZ() > -3.55;
  const carryingKresekForThisRoom = Boolean(
    st.buDewiOrder && st.buDewiOrder.pickedUp && !st.buDewiOrder.placedAtDoor && st.buDewiOrder.roomIndex === roomIndex
  );

  if (carryingKresekForThisRoom && isOutsideRoom && st.buDewiOrder && !room.doorOpen) {
    handleKresekDoorDelivery(host, st, room, roomIndex);
    return;
  }
  const carryingForThisRoom = Boolean(
    st.ojolOrder?.active && st.ojolOrder.pickedUp && !st.ojolOrder.placedAtDoor && st.ojolOrder.roomIndex === roomIndex
  );

  if (carryingForThisRoom && isOutsideRoom && handleOjolDoorDelivery(host, st, room, roomIndex)) return;
  if (!room.doorOpen && room.tenant && isOutsideRoom) {
    const t = room.tenant;
    const rawAct = t.activity || 'in_room';
    const walkState = host.getTenantWalkState?.(roomIndex) ?? null;
    const act = resolveDoorAct(
      host,
      roomIndex,
      walkState === 'in_room_brief' ? 'in_room' : rawAct
    );
    const hasLampRepairRequest = Boolean(
      room.lampBroken || (t.complaint && !t.complaint.resolved && t.complaint.kind === 'mati_lampu')
    );
    if (hasLampRepairRequest && (act !== 'in_room' || walkState === 'moving_in' || walkState === 'walking_back')) {
      room.doorOpen = true;
      sfx.playDoor(true);
      host.toast(`🔑 Masuk pakai kunci cadangan — ${t.name} minta benerin lampu Kamar ${room.id}.`);
      host.syncAndSave();
      return;
    }
    if (walkState === 'moving_in') {
      sfx.playClick();
      host.toast(`🚶 ${t.name} sedang jalan menuju Kamar ${room.id}. Tunggu sebentar ya sampai dia masuk kamar!`);
      return;
    }
    if (walkState === 'walking_back') {
      sfx.playClick();
      host.toast(`🚶 ${t.name} sedang jalan balik ke Kamar ${room.id}. Tunggu sebentar ya!`);
      return;
    }
    sfx.playKnock();
    host.playPlayerGesture('knock', 1.0);
    if (act === 'sleeping') {
      // Do NOT wake sleeping tenants — let them rest peacefully!
      sfx.playClick();
      host.toast(`Zzz... ${t.name} sedang tidur pulas di Kamar ${room.id}. Biarkan istirahat dulu ya, jangan dibangunkan!`);
      return;
    }
    if (act !== 'in_room') {
      // Occupied room is locked whenever tenant is away or hanging out outside (all blocks)
      sfx.playAlert();
      host.toast(
        `🔒 Kamar ${room.id} dikunci — ${t.name} sedang tidak ada di kamar. Tidak bisa masuk tanpa penghuni (kecuali ada WA minta benerin lampu).`,
        'warn'
      );
      return;
    }
    if (act === 'in_room') {
      // Ask polite permission before entering an occupied room while tenant is awake!
      sfx.playClick();
      host.openRpgDialogue({
        speakerName: `Pintu Kamar ${room.id}`,
        speakerRole: `${t.name} sedang bersantai di kasur`,
        text: `Tok tok tok... "Permisi ${t.name}, boleh saya masuk ke Kamar ${room.id} sebentar?"`,
        portrait: host.portraitForTenant(t, roomIndex),
        portraitImage: host.portraitImageForTenant(t),
        choices: [
          {
            label: `Minta Izin Masuk ke Kamar ${room.id}`,
            sublabel: `${t.name} akan mempersilakan masuk & berdiri menghadapmu`,
            tone: 'primary',
            onSelect: () => {
              room.doorOpen = true;
              room.invitedIn = true;
              sfx.playDoor(true);
              host.playTenantGesture(roomIndex, 'wave', 1.2);
              host.toast(`${t.name}: "Eh iya Juragan, silakan masuk aja!"`);
              host.syncAndSave();
              host.closeModal();
            },
          },
          {
            label: 'Nanti aja deh (tidak jadi masuk)',
            onSelect: () => {
              sfx.playClick();
              host.closeModal();
            },
          },
        ],
      });
      return;
    }
  }
  room.doorOpen = !room.doorOpen;
  if (!room.doorOpen) room.invitedIn = false;
  sfx.playDoor(room.doorOpen);
  host.syncAndSave();
}

function handleOjolDoorDelivery(host: RoomDoorHost, st: GameState, room: GameState['rooms'][number], roomIndex: number): boolean {
    const order = st.ojolOrder;
    const act = resolveDoorAct(host, roomIndex, room.tenant?.activity || 'in_room');
    const isLockedOrAway = !room.doorOpen && (act === 'sleeping' || act === 'out' || !room.tenant);
    if (isLockedOrAway || !room.doorOpen) {
      sfx.playClick();
      host.openModal(
        `📦 Antar ${order.itemLabel} — Kamar ${room.id}`,
        `
                <div class="dialog-bubble">
                  <strong>${order.tenantName} (Kamar ${room.id})</strong>
                  <p style="margin:6px 0 0;font-size:13.5px;">
                    ${
                      act === 'sleeping'
                        ? `${order.tenantName} sedang tidur & pintu terkunci. Taruh paketnya di depan pintu — nanti pas bangun langsung dia ambil sendiri & kirim WA makasih.`
                        : act !== 'in_room'
                        ? `${order.tenantName} sedang tidak di kamar & pintu terkunci. Taruh paketnya di depan pintu — nanti langsung dia ambil sendiri & kirim WA makasih!`
                        : `Pintu Kamar ${room.id} tertutup. Taruh paket di depan pintu (nanti dia langsung ambil sendiri) atau ketuk pintu dulu?`
                    }
                  </p>
                </div>
                <div style="display:flex;flex-direction:column;gap:8px;margin-top:8px;">
                  <button class="btn-success" id="btn-drop-pkg-door">📦 Taruh di Depan Pintu Kamar ${room.id}</button>
                  ${
                    act === 'in_room'
                      ? `<button class="btn-secondary" id="btn-open-door-pkg">🚪 Ketuk &amp; Buka Pintu Kamar</button>`
                      : ''
                  }
                </div>
              `
      );
      document.getElementById('btn-drop-pkg-door')?.addEventListener('click', () => {
        order.placedAtDoor = true;
        order.notifiedViaWa = true;
        host.recordDailyActivity?.();
        host.markCodDelivered?.();
        sfx.playPlace();
        host.playPlayerGesture('drop', 0.95);
        host.closeModal();
        const isAwakeHere = act === 'in_room';
        host.toast(
          isAwakeHere
            ? `Paket ditaruh rapi di depan pintu Kamar ${room.id}! ${order.tenantName} langsung ambil sendiri & kirim WA makasih.`
            : `Paket ditaruh rapi di depan pintu Kamar ${room.id}! Begitu ${order.tenantName} bangun/pulang, langsung dia ambil sendiri & kirim WA makasih.`
        );
        host.syncAndSave();
        if (isAwakeHere) host.refreshTenantActivities();
      });
      document.getElementById('btn-open-door-pkg')?.addEventListener('click', () => {
        host.closeModal();
        room.doorOpen = true;
        sfx.playDoor(true);
        host.syncAndSave();
      });
      return true;
    }
  return false;
}

function handleKresekDoorDelivery(host: RoomDoorHost, st: GameState, room: GameState['rooms'][number], roomIndex: number): void {
    const bdOrder = st.buDewiOrder;
    if (!bdOrder) return;
    const act = resolveDoorAct(host, roomIndex, room.tenant?.activity || 'in_room');
    if (!room.doorOpen) {
      sfx.playClick();
      host.openModal(
        `🛍️ Antar ${bdOrder.itemLabel} — Kamar ${room.id}`,
        `
                <div class="dialog-bubble">
                  <strong>${bdOrder.tenantName} (Kamar ${room.id})</strong>
                  <p style="margin:6px 0 0;font-size:13.5px;">
                    ${
                      act === 'sleeping'
                        ? `${bdOrder.tenantName} sedang tidur & pintu terkunci. Taruh kresek makanannya di depan pintu — nanti pas bangun langsung dia ambil sendiri & kirim WA makasih.`
                        : act !== 'in_room'
                        ? `${bdOrder.tenantName} sedang tidak di kamar & pintu terkunci. Taruh kresek makanannya di depan pintu — nanti langsung dia ambil sendiri & kirim WA makasih!`
                        : `Pintu Kamar ${room.id} tertutup. Taruh kresek di depan pintu (nanti dia langsung ambil sendiri) atau ketuk pintu dulu?`
                    }
                  </p>
                </div>
                <div style="display:flex;flex-direction:column;gap:8px;margin-top:8px;">
                  <button class="btn-success" id="btn-drop-kresek-door">🛍️ Taruh Kresek di Depan Pintu Kamar ${room.id}</button>
                  ${
                    act === 'in_room'
                      ? `<button class="btn-secondary" id="btn-open-door-kresek">🚪 Ketuk &amp; Buka Pintu Kamar</button>`
                      : ''
                  }
                </div>
              `
      );
      document.getElementById('btn-drop-kresek-door')?.addEventListener('click', () => {
        if (st.buDewiOrder !== bdOrder || bdOrder.placedAtDoor) return;
        bdOrder.placedAtDoor = true;
        bdOrder.deliveredHour = st.timeOfDay;
        bdOrder.payoutReceived = false;
        bdOrder.notifiedViaWa = false;
        host.recordDailyActivity?.();
        sfx.playPlace();
        host.playPlayerGesture('drop', 0.95);
        host.closeModal();
        const isAwakeHere = act === 'in_room';
        host.toast(
          isAwakeHere
            ? `Kresek ${bdOrder.itemLabel} ditaruh rapi di depan pintu Kamar ${room.id}! ${bdOrder.tenantName} langsung ambil sendiri & kirim WA makasih.`
            : `Kresek ${bdOrder.itemLabel} ditaruh rapi di depan pintu Kamar ${room.id}! Begitu ${bdOrder.tenantName} bangun/pulang, langsung dia ambil sendiri & kirim WA makasih.`
        );
        host.syncAndSave();
        if (isAwakeHere) host.refreshTenantActivities();
      });
      document.getElementById('btn-open-door-kresek')?.addEventListener('click', () => {
        room.doorOpen = true;
        sfx.playDoor(true);
        host.closeModal();
        host.syncAndSave();
      });
      return;
    }
}

