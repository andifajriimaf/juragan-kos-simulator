import { escapeHtml } from '../html.ts';

const paths = {
  wa: 'M4 17a9 9 0 1 1 4 3L3 21z M8 8q1 6 7 7l1-2-2-1-1 1q-2-1-2-2l1-1-1-2z',
  shop: 'M4 11v10h16V11M2 8l3-5h14l3 5q0 5-5 2-2 3-5 0-3 3-5 0-5 3-5-2ZM9 21v-6h6v6M9 3 7 9m8-6 2 6',
  rooms: 'M3 21h18M6 21V4h12v17M9 7h6v4H9zM14 15h1',
  search: 'M16 16l5 5M18 10a8 8 0 1 1-16 0 8 8 0 1 1 16 0',
  close: 'M6 6l12 12M18 6 6 18',
  back: 'M15 5l-7 7 7 7',
  filter: 'M3 6h18M6 12h12M10 18h4',
  down: 'M6 9l6 6 6-6',
  gear: 'M3 7h6m4 0h8M3 17h11m4 0h3M9 7a2 2 0 1 0 4 0 2 2 0 1 0-4 0m5 10a2 2 0 1 0 4 0 2 2 0 1 0-4 0',
  info: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 11v5m0-9v.5',
};

export function phoneIcon(icon: keyof typeof paths): string {
  return `<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[icon]}"/></svg>`;
}

export function slimMenu(title: string, trigger: string, body: string): string {
  return `<details class="slim-menu">
    <summary aria-label="${escapeHtml(title)}">${trigger}</summary>
    <div class="slim-panel">
      <div class="slim-title"><b>${escapeHtml(title)}</b>
        <button type="button" aria-label="Tutup" data-slim-close>${phoneIcon('close')}</button>
      </div>
      ${body}
    </div>
  </details>`;
}

export function slimSearch(key: 'room' | 'waquery', placeholder: string, filters: string, active: boolean): string {
  const noun = key === 'room' ? 'kamar' : 'chat';
  return `<div class="slim-tools${active ? ' filtered' : ''}">
    <label>${phoneIcon('search')}<input type="search" aria-label="Cari ${noun}" placeholder="${placeholder}" data-hp-filter="${key}"></label>
    ${slimMenu('Saring ' + noun, phoneIcon('filter'), filters)}
  </div>`;
}

export function closeSlimMenu(root: HTMLElement): boolean {
  const menu = root.querySelector<HTMLDetailsElement>('.slim-menu[open]');
  if (!menu) return false;
  menu.open = false;
  menu.querySelector('summary')?.focus({ preventScroll: true });
  return true;
}
