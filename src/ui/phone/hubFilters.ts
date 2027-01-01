import type { GameState } from '../../types.ts';
import { ECONOMY_CONFIG } from '../../data/economyConfig.ts';

export function filterPhoneRows(root: HTMLElement, st: GameState) {
  const value = (key: string) => root.querySelector<HTMLInputElement | HTMLSelectElement>(
    '[data-hp-filter="' + key + '"]'
  )?.value.trim().toLowerCase() ?? '';
  const roomTools = root.querySelector('.rooms-header + .slim-tools');
  if (roomTools) {
    const filtered = Boolean(value('status')) || !!roomTools.querySelector('.room-filter-chip.active:not([data-room-filter="all"])');
    roomTools.classList.toggle('filtered', filtered);
  }
  const flow = value('flow'), cat = value('cat'), days = Number(value('age'));
  const query = value('room'), status = value('status');
  const txQuery = value('txquery'), txSort = value('txsort'), waQuery = value('waquery');
  const includesWords = (haystack: string, needle: string) =>
    needle.split(/\s+/).every(word => haystack.toLowerCase().includes(word));
  const catalogEmpty = root.querySelector<HTMLElement>('[data-empty-catalog]');
  if (catalogEmpty) {
    const mode = value('renov'), requested = value('need'), words = value('product');
    let shown = 0;
    root.querySelectorAll<HTMLElement>('.renov-item, .shop-grid-card').forEach(card => {
      const name = card.dataset.productName ?? card.querySelector('b')?.textContent ?? '';
      const buy = mode === 'buy' && card.querySelector('.buy:enabled') && card.dataset.owned !== 'true';
      card.hidden = mode === 'buy' ? !buy : mode === 'new' ? card.classList.contains('installed')
        : mode === '' && ((!!requested && !card.classList.contains('shop-requested')) ||
          !includesWords(name + ' ' + (card.querySelector('summary b')?.textContent ?? ''), words));
      if (!card.hidden) shown++;
    });
    catalogEmpty.hidden = shown > 0;
    root.querySelectorAll<HTMLElement>('.phone-shop-body > .phone-sub-heading').forEach(heading => {
      heading.hidden = !heading.nextElementSibling?.querySelector('.shop-grid-card:not([hidden])');
    });
  }
  const transactionHeader = root.querySelector('.bank-header .bank-sub');
  const search = root.querySelector('.agenda-search');
  if (transactionHeader && search) {
    const label = flow === 'in' ? 'Uang masuk' : flow === 'out' ? 'Uang keluar' : 'Semua transaksi';
    const subtitle = cat || days ? 'Filter aktif' : label;
    if (transactionHeader.textContent !== subtitle) transactionHeader.textContent = subtitle;
    search.classList.toggle('filtered', Boolean(flow || cat || days || txSort));
  }
  const txRows = Array.from(root.querySelectorAll<HTMLElement>('[data-flow]'));
  // Stable ordering within the original list; restore the initial order on reset.
  txRows.forEach((row, index) => { row.dataset.txOrder ??= String(index); });
  if (txRows.length > 1) {
    const original = (a: HTMLElement, b: HTMLElement) => Number(a.dataset.txOrder) - Number(b.dataset.txOrder);
    const sorted = [...txRows].sort((a, b) => txSort === 'amount' ? Number(b.dataset.txAmount) - Number(a.dataset.txAmount) || original(a, b) :
      txSort === 'old' ? Number(b.dataset.age) - Number(a.dataset.age) || original(b, a) : original(a, b));
    const parent = txRows[0].parentElement;
    if (parent && sorted.some((row, i) => row !== txRows[i])) {
      for (const row of sorted) parent.appendChild(row);
    }
  }
  let matches = 0;
  root.querySelectorAll<HTMLElement>('[data-flow], [data-room-card], [data-wa-search]').forEach(row => {
    const d = row.dataset;
    let show = false;
    if (d.roomCard) {
      const r = st.rooms.find(room => room.id === Number(d.roomCard));
      if (r) {
        const search = [r.id, r.name, r.tenant?.name, 'Blok ' + (r.block ?? 'A')].join(' ').toLowerCase();
        const broken = r.lampBroken || Object.entries(r.furnitureCondition ?? {}).some(([key, condition]) =>
          r.furniture[key as keyof typeof r.furniture] && Number(condition) < ECONOMY_CONFIG.maintenance.brokenThreshold);
        show = includesWords(search, query) && (!status || (status === 'broken' ? broken : r.tenant?.rentStatus === status));
      }
    } else if (d.waSearch !== undefined) {
      show = includesWords(d.waSearch, waQuery);
    } else {
      show = includesWords(row.textContent ?? '', txQuery) && (!flow || d.flow === flow) && (!cat || d.cat === cat) && (!days || Number(d.age) < days);
    }
    row.hidden = !show;
    if (show) matches++;
  });
  const empty = root.querySelector<HTMLElement>('[data-hp-empty]');
  if (empty) empty.hidden = matches > 0 || (!!root.querySelector('[data-hp-filter="waquery"]') && !waQuery);
}
