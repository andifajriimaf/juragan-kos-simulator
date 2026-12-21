import type { GameState } from '../../types.ts';
import { ECONOMY_CONFIG } from '../../data/economyConfig.ts';

export function filterPhoneRows(root: HTMLElement, st: GameState) {
  const value = (key: string) => root.querySelector<HTMLInputElement | HTMLSelectElement>(
    '[data-hp-filter="' + key + '"]'
  )?.value.trim().toLowerCase() ?? '';
  const flow = value('flow'), cat = value('cat'), days = Number(value('age'));
  const query = value('room'), status = value('status');
  let matches = 0;
  root.querySelectorAll<HTMLElement>('[data-flow], [data-room-card]').forEach(row => {
    const d = row.dataset;
    let show = false;
    if (d.roomCard) {
      const r = st.rooms.find(room => room.id === Number(d.roomCard));
      if (r) {
        const search = [r.id, r.name, r.tenant?.name, 'Blok ' + (r.block ?? 'A')].join(' ').toLowerCase();
        const broken = r.lampBroken || Object.entries(r.furnitureCondition ?? {}).some(([key, condition]) =>
          r.furniture[key as keyof typeof r.furniture] && Number(condition) < ECONOMY_CONFIG.maintenance.brokenThreshold);
        show = search.includes(query) && (!status || (status === 'broken' ? broken : r.tenant?.rentStatus === status));
      }
    } else {
      show = (!flow || d.flow === flow) && (!cat || d.cat === cat) && (!days || Number(d.age) < days);
    }
    row.hidden = !show;
    if (show) matches++;
  });
  const empty = root.querySelector<HTMLElement>('[data-hp-empty]');
  if (empty) empty.hidden = matches > 0;
}
