import type { GameState } from '../../types.ts';
import { buildDailyExtraTasks } from './dailyTaskVariety.ts';

export function nextLocalActivity(st: GameState) {
  const order = st.ojolOrder;
  if (order?.active && !order.placedAtDoor) {
    const room = st.rooms[order.roomIndex];
    if (room) return { id: 'tenant', title: 'Paket untuk Kamar ' + room.id,
      hint: order.pickedUp ? 'Antar ke pintu kamar.' : 'Ambil dulu di gerbang depan kos.' };
  }
  const history = st.dailyReportHistory ?? [];
  const options = buildDailyExtraTasks(st).filter(t => !t.done &&
    (t.id !== 'lake_fish' || (st.timeOfDay >= 6 && st.timeOfDay < 18)));
  if (!options.length) return;
  const recent = (id: string) => history.reduce((days, entry) =>
    days + Number(entry.day < st.day && entry.day >= st.day - 3 && entry.completedTaskIds?.includes(id) === true), 0);
  const chosen = options.reduce((a, b) => recent(b.id) < recent(a.id) ? b : a);
  return { id: chosen.id === 'garden_crop' ? 'garden' : chosen.id === 'lake_fish' ? 'fishing' : chosen.id,
    title: chosen.title, hint: chosen.hint };
}

export function activityRecap(st: GameState): string {
  const reports = st.dailyReportHistory;
  const last = reports?.find(r => r.day === st.day - 1);
  if (!last) return '';
  const prior = reports?.find(r => r.day === st.day - 2);
  const fixes = prior ? last.complaintsTotal - prior.complaintsTotal : 0;
  const win = fixes > 0 ? fixes + ' keluhan selesai' : last.tasks?.find(t => t.done &&
    !prior?.completedTaskIds?.includes(t.id))?.title ?? (last.tasksDone ? last.tasksDone + ' tugas selesai' : '');
  const tip = nextLocalActivity(st);
  return [win && 'Kemarin · ' + win, tip && 'Hari ini · ' + tip.hint].filter(Boolean).join('  →  ');
}
