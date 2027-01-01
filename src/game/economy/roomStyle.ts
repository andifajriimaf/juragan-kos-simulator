import type { FurnitureType, RoomState, TenantArchetype } from '../../types.ts';
import { ECONOMY_CONFIG } from '../../data/economyConfig.ts';
import { FURNITURE_CATALOG } from '../../data/data.ts';

interface Style {
  title: string;
  items: FurnitureType[];
  guests: TenantArchetype[];
}
const styles: Style[] = [
  { title: 'Sudut belajar', items: ['meja', 'lemari'], guests: ['mahasiswa', 'anak_rantau'] },
  { title: 'Studio kreatif', items: ['poster', 'tanaman', 'karpet'], guests: ['kreator', 'desainer'] },
  { title: 'Ruang gaming', items: ['meja_bagus', 'ac', 'poster'], guests: ['gamer'] },
  { title: 'Kantor nyaman', items: ['meja_bagus', 'lemari', 'ac'], guests: ['wfh', 'karyawan'] },
  { title: 'Istirahat premium', items: ['kasur_mewah', 'ac', 'shower'], guests: ['karyawan', 'anak_rantau'] },
  { title: 'Hemat sejuk', items: ['kipas', 'karpet'], guests: ['mahasiswa', 'anak_rantau'] },
];

function usable(room: RoomState, id: FurnitureType): boolean {
  return Boolean(room.furniture[id]) &&
    (room.furnitureCondition?.[id] ?? 100) >= ECONOMY_CONFIG.maintenance.brokenThreshold;
}

function installed(room: RoomState, id: FurnitureType): boolean {
  return usable(room, id) || (id === 'meja' && usable(room, 'meja_bagus'));
}

export function matchesStyle(room: RoomState): boolean {
  if (!room.tenant || !room.furniture) return false;
  for (const style of styles) {
    if (!style.guests.includes(room.tenant.archetype)) continue;
    let complete = true;
    for (const id of style.items) if (!installed(room, id)) { complete = false; break; }
    if (complete) return true;
  }
  return false;
}

export const styleGuide = styles.map(s => ({
  title: s.title,
  guests: s.guests.join(' / ').replaceAll('_', ' ').replace('wfh', 'WFH'),
  items: s.items.map(id => FURNITURE_CATALOG.find(f => f.id === id)?.name).join(', '),
}));

export function roomStyle(room: RoomState, guest = room.tenant?.archetype) {
  const options = styles.map(style => {
    const missing = style.items.filter(id => !installed(room, id));
    const fit = !!guest && style.guests.includes(guest);
    return { ...style, missing, fit };
  });
  const best = options.sort((a, b) => Number(!a.missing.length) === Number(!b.missing.length)
    ? Number(b.fit) - Number(a.fit) || a.missing.length / a.items.length - b.missing.length / b.items.length
    : a.missing.length - b.missing.length)[0];
  const next = best.missing[0];
  const item = FURNITURE_CATALOG.find(f => f.id === next)?.name;
  return {
    title: best.title,
    complete: !next,
    bonus: !next && best.fit ? 5 : 0,
    label: next ? best.title + ' · ' + (room.furniture[next] ? 'Servis ' : 'Tambah ') + item
      : best.title + ' ✓ · Cocok untuk ' + best.guests.join(' / ').replaceAll('_', ' ').replace('wfh', 'WFH'),
  };
}
