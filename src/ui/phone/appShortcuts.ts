import { escapeHtml } from '../html.ts';

const key = 'juragan.hp.favorites.v1';
const limit = 4;
type App = { appId: string; title: string };
let pinned: string[] = [];
try {
  const saved: unknown = JSON.parse(localStorage.getItem(key) ?? '[]');
  if (Array.isArray(saved)) pinned = [...new Set(saved.filter(id => typeof id === 'string'))].slice(0, limit);
} catch { /* Penyimpanan lokal opsional. */ }

export function shortcuts(apps: readonly App[]): string {
  const list = [...apps, { appId: 'notices', title: 'Notifikasi' }];
  pinned = pinned.filter(id => list.some(app => app.appId === id));
  const rows = list.map(({appId, title}) => {
    const active = pinned.includes(appId);
    const label = escapeHtml(title);
    return `<div data-app-row="${appId}">
      <button data-launch="${appId}">${label}</button>
      <button data-favorite-app="${appId}" aria-label="Favorit ${label}" aria-pressed="${active}" ${!active && pinned.length >= limit ? 'disabled' : ''}>${active ? '★' : '☆'}</button>
    </div>`;
  }).join('');
  return `<div class="hp-pins hp-four" role="group" aria-label="Favorit"></div>
    <div class="app-finder" hidden>
      <input type="search" data-app-query aria-label="Cari aplikasi" placeholder="Cari aplikasi">
      <small>★ Favorit · <span data-pin-count>${pinned.length}</span>/4</small>
      ${rows}<p hidden>Nama aplikasi tidak ditemukan.</p>
    </div>`;
}

export function filterApps(input: HTMLInputElement) {
  const finder = input.closest('.app-finder');
  if (!finder) return;
  const q = input.value.trim().toLowerCase();
  let count = 0;
  finder.querySelectorAll<HTMLElement>('[data-app-row]').forEach(row => {
    row.hidden = !(row.dataset.appRow + ' ' + row.textContent).toLowerCase().includes(q);
    if (!row.hidden) count++;
  });
  finder.querySelector('p')!.hidden = count > 0;
}

export function setOverview(root: HTMLElement, open: boolean) {
  const panel = root.querySelector<HTMLElement>('.phone-overview');
  const trigger = root.querySelector<HTMLButtonElement>('[data-overview]');
  if (!panel || !trigger) return;
  panel.hidden = !open;
  trigger.setAttribute('aria-expanded', String(open));
  if (open) root.scrollTop = 0;
  else trigger.focus();
}

export function setFinder(root: HTMLElement, open: boolean) {
  const finder = root.querySelector<HTMLElement>('.app-finder');
  if (!finder) return;
  finder.hidden = !open;
  const trigger = root.querySelector<HTMLButtonElement>('[data-find-app]');
  trigger?.setAttribute('aria-expanded', String(open));
  if (open) finder.querySelector('input')?.focus();
  else trigger?.focus();
}

export function toggleFavorite(root: HTMLElement, id: string) {
  if (pinned.includes(id)) pinned = pinned.filter(item => item !== id);
  else if (pinned.length < limit) pinned.push(id);
  try { localStorage.setItem(key, JSON.stringify(pinned)); } catch { /* Tetap aktif selama sesi. */ }
  root.querySelector('[data-pin-count]')!.textContent = String(pinned.length);
  const buttons = root.querySelectorAll<HTMLButtonElement>('[data-favorite-app]');
  buttons.forEach(btn => {
    const active = pinned.includes(btn.dataset.favoriteApp!);
    btn.setAttribute('aria-pressed', String(active));
    btn.textContent = active ? '★' : '☆';
    btn.disabled = !active && pinned.length >= limit;
  });
  renderPinnedIcons(root);
}

export function renderPinnedIcons(root: HTMLElement) {
  const row = root.querySelector('.hp-pins');
  if (!row) return;
  const icons = [];
  for (const id of pinned) {
    const app = root.querySelector<HTMLButtonElement>(`.phone-app-icon[data-app="${id}"]`);
    if (!app) continue;
    const icon = app.cloneNode(true) as HTMLButtonElement;
    delete icon.dataset.app;
    icon.dataset.launch = id;
    icons.push(icon);
  }
  row.replaceChildren(...icons);
}
