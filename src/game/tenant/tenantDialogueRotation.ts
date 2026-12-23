// 6.5.7: rotasi kalimat penghuni supaya sapaan yang sama tidak muncul berulang
// kali saat pemain menemui penghuni berkali-kali dalam satu hari.
// Memori disimpan kecil (maks 3 kalimat terakhir per penghuni) di
// `StoryProgress.recentTenantLines`, aman untuk save lama (field opsional).
// Murni: tanpa DOM/Three.js; pemanggil yang memutuskan kapan menulis state.

import type { GameState } from '../../types.ts';
import { ensureStoryProgress } from '../../story/story.ts';

/** Berapa kalimat terakhir yang diingat per penghuni. */
export const TENANT_LINE_MEMORY = 3;

/** Kunci memori stabil per penghuni di satu kamar. */
export function tenantLineMemoryKey(roomId: number, tenantName: string): string {
  return `r${roomId}:${tenantName.trim().toLowerCase()}`;
}

function nameSalt(text: string): number {
  let hash = 0;
  for (let i = 0; i < text.length; i++) hash = (hash * 31 + text.charCodeAt(i)) | 0;
  return Math.abs(hash);
}

/** Kalimat terakhir yang sudah dipakai penghuni ini (urutan terlama → terbaru). */
export function getRecentTenantLines(state: GameState, key: string): readonly string[] {
  const sp = ensureStoryProgress(state);
  const memory = sp.recentTenantLines?.[key];
  return Array.isArray(memory) ? memory : [];
}

/**
 * Pilih kalimat dari daftar dengan sebaran deterministik (nama + hari + jam),
 * melompati kalimat yang masih ada di memori agar tidak langsung berulang.
 */
export function pickRotatingLine(
  lines: readonly string[],
  seed: number,
  recent: readonly string[] = []
): string {
  if (lines.length === 0) return '';
  const lastIndex = recent.length ? lines.indexOf(recent[recent.length - 1]) : -1;
  // Start after the last spoken line; a fixed seed with short memory otherwise
  // cycles through only the first four lines and starves later contextual lines.
  const start = lastIndex >= 0 ? (lastIndex + 1) % lines.length : Math.abs(Math.floor(seed)) % lines.length;
  for (let i = 0; i < lines.length; i++) {
    const candidate = lines[(start + i) % lines.length];
    if (!recent.includes(candidate)) return candidate;
  }
  // Jika seluruh pool pernah muncul, pilih yang paling lama dipakai.
  return recent.find((line) => lines.includes(line)) ?? lines[start];
}

/** Benih rotasi dari nama penghuni, hari, dan jam (dibulatkan per 30 menit). */
export function tenantLineSeed(name: string, day: number, hour: number): number {
  const slot = Math.floor((hour % 24) * 2);
  return nameSalt(name) + day * 7 + slot * 3;
}

/** Catat kalimat yang baru dipakai agar tidak muncul lagi dalam beberapa kali berikutnya. */
export function rememberTenantLine(state: GameState, key: string, line: string): void {
  if (!line) return;
  const sp = ensureStoryProgress(state);
  const store = (sp.recentTenantLines ??= {});
  const active = new Set(state.rooms.flatMap(room => room.tenant ? [tenantLineMemoryKey(room.id, room.tenant.name)] : []));
  for (const k of Object.keys(store)) if (!active.has(k) && k !== key) delete store[k];
  const memory = Array.isArray(store[key]) ? store[key] : [];
  const next = memory.filter((entry) => entry !== line);
  next.push(line);
  while (next.length > TENANT_LINE_MEMORY) next.shift();
  store[key] = next;
}
