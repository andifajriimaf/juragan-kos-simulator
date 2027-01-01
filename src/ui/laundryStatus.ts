import type { GameState, LaundryMachineState } from '../types.ts';
import { laundryPhaseSeconds, needsService } from '../game/economy/laundryOperations.ts';
import { isRiniOnDuty } from '../game/core/laundryShop.ts';

export function machineStatus(st: GameState, m: LaundryMachineState): string {
  switch (m.status) {
    case 'idle': return needsService(m) ? 'Perlu servis' : 'Kosong';
    case 'prep_wash': return needsService(m) ? 'Perlu servis' : 'Menunggu sabun';
    case 'washed': return 'Siap dikeringkan';
    case 'done': return 'Siap diambil';
    default: {
      const dry = m.status === 'drying';
      const staff = isRiniOnDuty(st);
      const remaining = (1 - m.progress) * laundryPhaseSeconds(st, dry, staff);
      const total = remaining + (!dry && staff ? laundryPhaseSeconds(st, true, true) : 0);
      return `${dry ? 'Kering' : 'Cuci'} ${Math.round(m.progress * 100)}% · ±${Math.ceil(total)} dtk${!dry && !staff ? ' lagi untuk cuci' : ' hingga kering'}`;
    }
  }
}
