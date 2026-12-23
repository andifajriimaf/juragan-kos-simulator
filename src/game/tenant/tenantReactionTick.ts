// 6.5.3 & 6.5.4: tick reaksi penghuni — dipanggil saat jam permainan berganti.
// Tugasnya sempit: deteksi fasilitas baru, masalah kamar baru, masalah yang sudah
// beres, dan halaman kotor; lalu kirim satu WA (+ notifikasi) dari penghuni terkait.
// Semua pembatasan (sekali per fasilitas, sekali per kamar/hari, sekali/hari untuk
// halaman) disimpan di `StoryProgress` supaya tidak mengulang setelah muat save.

import type { GameState } from '../../types.ts';
import { ensureStoryProgress } from '../../story/story.ts';
import {
  activeTrashCount,
  buildCleanlinessGripe,
  buildDefectGripe,
  buildDefectThanks,
  buildFacilityReaction,
  describeRoomDefects,
  detectNewFacilities,
  listHomeFacilities,
  trashAtRoom,
  type RoomDefectToken,
} from './tenantReactionRules.ts';

export interface TenantReactionHost {
  readonly state: GameState;
  /** Kirim WA dari penghuni kamar ini (teks sudah final). */
  pushWa(roomIndex: number, text: string): void;
  /** Notifikasi ringan (mengikuti setelan jenis notifikasi milik pemain). */
  notify(message: string): void;
  syncAndSave(): void;
}

/** Batas jumlah WA reaksi per tick supaya tidak membanjiri HP Juragan. */
export const MAX_REACTIONS_PER_TICK = 2;

const DEFECT_TOKENS: readonly RoomDefectToken[] = ['lampu', 'bocor', 'furnitur', 'sampah'];

/** Ubah tanda simpanan (`lampu|sampah`) kembali jadi token yang dikenal saja. */
function parseSignature(signature: string): RoomDefectToken[] {
  if (!signature || signature === '-') return [];
  return signature
    .split('|')
    .filter((token): token is RoomDefectToken => DEFECT_TOKENS.includes(token as RoomDefectToken));
}

function reactionDayKey(kind: 'room' | 'yard', roomId = 0): string {
  return kind === 'yard' ? 'yard' : `room:${roomId}`;
}

function occupiedRoomIndexes(state: GameState): number[] {
  const list: number[] = [];
  state.rooms?.forEach((room, index) => {
    if (room.tenant) list.push(index);
  });
  return list;
}

interface ReactionPass {
  /** Jumlah WA yang benar-benar terkirim. */
  sent: number;
  /** True bila ada penanda baru di `StoryProgress` yang perlu ikut disimpan. */
  changed: boolean;
}

/** Fasilitas yang belum pernah direaksi: pilih satu & kirim pujian dari penghuni. */
function reactToNewFacilities(host: TenantReactionHost, budget: number): ReactionPass {
  const sp = ensureStoryProgress(host.state);
  const current = listHomeFacilities(host.state);
  const seen = sp.seenFacilityReactions ? [...sp.seenFacilityReactions] : [];
  const fresh = detectNewFacilities(seen, current);
  if (fresh.length === 0) return { sent: 0, changed: false };
  const occupants = occupiedRoomIndexes(host.state);
  // Belum ada penghuni: catat saja agar tidak muncul sebagai "baru" saat kamar terisi.
  if (occupants.length === 0) {
    sp.seenFacilityReactions = [...seen, ...fresh];
    return { sent: 0, changed: true };
  }
  const id = fresh[0];
  const roomIndex = occupants[host.state.day % occupants.length];
  const room = host.state.rooms[roomIndex];
  const tenant = room?.tenant;
  if (!tenant) return { sent: 0, changed: false };
  if (budget <= 0) return { sent: 0, changed: false };
  const text = buildFacilityReaction(id, tenant.name, host.state.day);
  // Simpan hanya fasilitas yang diproses; fasilitas lain mendapat giliran berikutnya.
  sp.seenFacilityReactions = [...seen, id];
  if (!text) return { sent: 0, changed: true };
  host.pushWa(roomIndex, text);
  host.notify(`${tenant.name} (K.${room.id}) memuji fasilitas baru kosan.`);
  return { sent: 1, changed: true };
}

/** Keluhan baru & ucapan syukur saat masalah kamar muncul/beres (maks 1 WA per kamar/hari). */
function reactToRoomDefects(host: TenantReactionHost, budget: number): ReactionPass {
  const st = host.state;
  const sp = ensureStoryProgress(st);
  const memory = (sp.roomDefectSignatures ??= {});
  const dayMap = (sp.tenantReactionDayByKey ??= {});
  let sent = 0;
  let changed = false;

  for (const room of st.rooms) {
    if (!room.tenant && Object.hasOwn(memory, String(room.id))) {
      delete memory[String(room.id)];
      delete dayMap[reactionDayKey('room', room.id)];
      changed = true;
    }
  }
  for (const roomIndex of occupiedRoomIndexes(st)) {
    const room = st.rooms[roomIndex];
    const tenant = room?.tenant;
    if (!tenant) continue;
    const summary = describeRoomDefects(room, trashAtRoom(st.trashSpots, roomIndex));
    const previous = memory[String(room.id)] ?? '-';
    if (previous === summary.signature) continue;
    if (sent >= budget) continue;
    const key = reactionDayKey('room', room.id);
    if (dayMap[key] === st.day) continue;
    // Jangan buang perubahan yang belum memperoleh giliran WA.
    memory[String(room.id)] = summary.signature;
    changed = true;

    const previousTokens = parseSignature(previous);
    const newTokens = summary.tokens.filter((token) => !previousTokens.includes(token));
    const fixedTokens = previousTokens.filter((token) => !summary.tokens.includes(token));

    let text: string | null = null;
    if (newTokens.length > 0) {
      text = buildDefectGripe(newTokens, tenant.name, st.day);
    } else if (fixedTokens.length > 0) {
      text = buildDefectThanks(fixedTokens, tenant.name, st.day);
    }
    if (!text) continue;

    host.pushWa(roomIndex, text);
    host.notify(
      newTokens.length > 0
        ? `${tenant.name} (K.${room.id}) mengeluh: ${summary.labels[0] ?? 'ada masalah baru'}.`
        : `${tenant.name} (K.${room.id}) berterima kasih karena masalahnya sudah beres.`
    );
    dayMap[key] = st.day;
    sent += 1;
  }
  return { sent, changed };
}

/** Reaksi terhadap halaman yang kotor (maks sekali per hari permainan). */
function reactToDirtyYard(host: TenantReactionHost, budget: number): ReactionPass {
  if (budget <= 0) return { sent: 0, changed: false };
  const st = host.state;
  const sp = ensureStoryProgress(st);
  const yardCount = activeTrashCount(st.trashSpots);
  if (yardCount < 3) return { sent: 0, changed: false };
  const dayMap = (sp.tenantReactionDayByKey ??= {});
  const key = reactionDayKey('yard');
  if (dayMap[key] === st.day) return { sent: 0, changed: false };
  const occupants = occupiedRoomIndexes(st);
  if (occupants.length === 0) return { sent: 0, changed: false };
  const roomIndex = occupants[(st.day + yardCount) % occupants.length];
  const room = st.rooms[roomIndex];
  const tenant = room?.tenant;
  if (!tenant) return { sent: 0, changed: false };
  const text = buildCleanlinessGripe(yardCount, tenant.name, st.day);
  if (!text) return { sent: 0, changed: false };
  host.pushWa(roomIndex, text);
  host.notify(`${tenant.name} (K.${room.id}) mengeluh sampah halaman mulai menumpuk.`);
  dayMap[key] = st.day;
  return { sent: 1, changed: true };
}

/**
 * Jalankan seluruh reaksi penghuni yang relevan saat ini. Aman dipanggil berkala:
 * pengulangan dicegah lewat tanda di `StoryProgress`, bukan timer.
 */
export function tickTenantReactions(host: TenantReactionHost): void {
  const st = host.state;
  if (!st.rooms || st.rooms.length === 0) return;
  const facility = reactToNewFacilities(host, MAX_REACTIONS_PER_TICK);
  const defects = reactToRoomDefects(host, MAX_REACTIONS_PER_TICK - facility.sent);
  const yard = reactToDirtyYard(host, MAX_REACTIONS_PER_TICK - facility.sent - defects.sent);
  const changed = facility.changed || defects.changed || yard.changed;
  if (changed) host.syncAndSave();
}
