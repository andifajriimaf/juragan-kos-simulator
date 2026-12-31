import type { GameState, WhatsAppMessage } from '../../types.ts';
import { LAUNDRY_CLOSE_HOUR } from '../../data/data.ts';
import { closeLaundryShop, isRiniOnDuty, openLaundryShop } from '../core/laundryShop.ts';
import { isStaffOnStrike } from './staffSalary.ts';

export const RINI_THREAD = 'Mbak Rini::0';
export function riniGreeting(st: GameState): string {
  return st.player?.gender === 'female' || st.player?.useIbuKosModel ? 'Mbak' : 'Mas';
}

export function riniAvailable(st: GameState): boolean {
  return st.sideBusiness === 'laundry' && !!st.laundryStaffHired && !isStaffOnStrike(st, 'rini', st.day);
}

export function canAnswerLaundryWa(st: GameState, msg: WhatsAppMessage): boolean {
  const l = st.laundry;
  if (!l || !msg.laundryPermission || msg.day !== st.day || msg.replyText || !riniAvailable(st)) return false;
  if (msg.laundryPermission === 'close') return !!l.acceptingOrders;
  return !l.acceptingOrders && l.closedByRiniDay !== st.day && isRiniOnDuty(st);
}

// Satu permintaan per tindakan per hari. Papan atau waktu tidur bisa memajukan izin tutup.
export function requestLaundryWa(st: GameState, earlyClose = false): WhatsAppMessage | undefined {
  const l = st.laundry;
  if (!l || !riniAvailable(st) || l.closedByRiniDay === st.day) return;
  const close = !!l.acceptingOrders;
  if (close ? !earlyClose && st.timeOfDay < LAUNDRY_CLOSE_HOUR : !isRiniOnDuty(st)) return;
  const action = close ? 'close' : 'open';
  const id = `wa_rini_${st.day}_${action}`;
  const history = st.whatsappMessages ??= [];
  if (history.some(m => m.id === id)) return;
  const minutes = Math.floor(st.timeOfDay * 60);
  const greeting = riniGreeting(st);
  const msg: WhatsAppMessage = {
    id, laundryPermission: action, day: st.day, roomIndex: -1, roomId: 0,
    senderName: 'Mbak Rini', senderRole: 'Staf Laundry', avatarUrl: '', read: false,
    timeLabel: `${String(Math.floor(minutes / 60)).padStart(2, '0')}.${String(minutes % 60).padStart(2, '0')}`,
    text: close
      ? `${greeting}, boleh saya tutup Laundry sampai besok? Cucian yang sudah diterima tetap aman, ya.`
      : `${greeting}, saya sudah siap. Boleh saya buka Laundry sekarang?`,
  };
  history.push(msg);
  return msg;
}

export function answerLaundryWa(st: GameState, id: string, allow: boolean): boolean {
  const msg = st.whatsappMessages?.find(m => m.id === id);
  const l = st.laundry;
  if (!l || !msg || !canAnswerLaundryWa(st, msg)) return false;
  msg.read = true;
  if (!allow) {
    msg.laundryDeferred = true;
    return true;
  }
  if (msg.laundryPermission === 'open') {
    openLaundryShop(l);
    msg.replyText = 'Boleh, buka sekarang ya, Rini.';
  } else {
    closeLaundryShop(l);
    l.closedByRiniDay = st.day;
    msg.replyText = 'Boleh ditutup. Terima kasih, Rini!';
  }
  return true;
}
