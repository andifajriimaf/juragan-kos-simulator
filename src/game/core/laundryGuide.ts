import type { LaundryState } from '../../types.ts';
import { assignedLaundryMachine, freeLaundryMachine, needsService } from '../economy/laundryOperations.ts';

// Nonnegative values identify a specific machine. Shared by HUD and world cues.
export type LaundryTarget = number | 'stain' | 'iron' | 'return' | 'accept' | 'busy' | 'full' | 'service' | 'idle';

export function laundryTarget(l: LaundryState): LaundryTarget {
  const held = l.held;
  if (held?.clean) return held.ironed === false ? 'iron' : 'return';
  if (held?.stainCleaned === false) return 'stain';
  const free = freeLaundryMachine(l);
  if (held) return free >= 0 ? free : 'full';
  const assigned = assignedLaundryMachine(l);
  let prep = -1, washed = -1, done = -1, busy = false, broken = false;
  for (let i = 0; i < l.machines.length; i++) {
    const m = l.machines[i];
    if (i === assigned && m.status !== 'idle') {
      busy = true;
      continue;
    }
    if (m.status === 'done' && done < 0) done = i;
    if (m.status === 'washed' && washed < 0) washed = i;
    if (m.status === 'prep_wash' && prep < 0 && !needsService(m)) prep = i;
    if (m.status === 'washing' || m.status === 'drying') busy = true;
    if (needsService(m)) broken = true;
  }
  if (done >= 0) return done;
  if (washed >= 0) return washed;
  if (prep >= 0) return prep;
  if (l.acceptingOrders && free >= 0) {
    for (const c of l.customers) if (c.status === 'waiting_dropoff') return 'accept';
  }
  if (busy) return 'busy';
  if (broken && free < 0) return 'service';
  return 'idle';
}

export function getLaundryStepGuide(l: LaundryState): string {
  const target = laundryTarget(l);
  const prefix = l.acceptingOrders === false ? 'Tutup · ' : '';
  if (typeof target === 'number') {
    const number = target + 1;
    switch (l.machines[target].status) {
      case 'done': return prefix + 'Ambil cucian · Mesin ' + number;
      case 'washed': return prefix + 'Pindah ke pengering · Mesin ' + number;
      case 'prep_wash': return prefix + 'Isi deterjen · Mesin ' + number;
      default: return prefix + 'Masukkan ke Mesin Cuci ' + number;
    }
  }
  switch (target) {
    case 'stain': return prefix + 'Bersihkan · Papan Cek Noda';
    case 'iron': return prefix + 'Rapikan · Setrika Uap';
    case 'return': return prefix + 'Serahkan ke ' + l.held?.customerName + ' · Meja konter';
    case 'accept': return 'Terima cucian di konter';
    case 'full': return prefix + 'Mesin Cuci belum tersedia';
    case 'service': return prefix + 'Servis mesin di HP';
    case 'busy': return prefix + 'Cucian sedang diproses';
    default: return l.acceptingOrders ? 'Menunggu pelanggan' : 'Laundry tutup';
  }
}
