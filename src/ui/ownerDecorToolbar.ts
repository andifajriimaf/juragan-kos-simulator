import { createDecorCatalog } from './ownerDecorCatalog';

// DOM-only controls for the decor editor. The canvas remains the main interaction surface.
export function createDecorToolbar() {
  const ui = document.createElement('div');
  ui.className = 'decor-ui';
  ui.setAttribute('role', 'dialog');
  ui.setAttribute('aria-label', 'Dekor Rumah');
  const group = (className: string) => {
    const el = document.createElement('div');
    el.className = className;
    return el;
  };
  const button = (label: string, name = label) => {
    const el = document.createElement('button');
    el.type = 'button';
    el.textContent = label;
    el.setAttribute('aria-label', name);
    return el;
  };
  const status = group('decor-status');
  status.setAttribute('role', 'status');
  const top = group('decor-top');
  const heading = group('decor-heading');
  const title = document.createElement('strong');
  title.textContent = 'Dekor Rumah';
  const cancel = button('‹', 'Batal'), save = button('Simpan');
  save.className = 'decor-save';
  const undo = button('↶', 'Urungkan'), redo = button('↷', 'Ulangi');
  const more = button('⋯', 'Opsi dekorasi');
  const options = group('decor-options decor-panel');
  options.id = 'decor-options';
  const reset = button('Reset tata letak'), place = button('Pindah', 'Ketuk lantai untuk menaruh');
  const styles=button('Gaya','Gaya rumah'),dye=button('Warna','Warna perabot');
  styles.className='decor-style';dye.className='decor-dye';
  const designs=button('Desain tersimpan'), album=button('Album renovasi'), tasks=button('Tantangan dekor'), visit=button('Undang Pak RT'), focus=button('Fokus perabot');
  options.append(designs,album,tasks,visit,focus,reset);
  heading.append(cancel, title, styles);
  const actions = group('decor-top-actions');
  actions.append(undo, redo, more, save);
  const views = group('decor-views');
  const iso = button('3D'), plan = button('Denah');
  views.append(iso, plan);
  const wallet = group('decor-wallet');
  top.append(heading, views, wallet, actions);

  const dock = group('decor-dock');
  const leftView = button('◀', 'Kamera kiri'), rightView = button('▶', 'Kamera kanan');
  const catalog = button('Perabot ▴', 'Buka katalog perabot');
  catalog.className = 'decor-catalog-toggle';
  const shopButton = button('Toko', 'Toko Furnitur');
  shopButton.className = 'decor-shop-toggle';
  const renovate = button('Renovasi', 'Renovasi Rumah');
  renovate.className = 'decor-renovate';
  dock.append(catalog, shopButton, renovate);
  const camera = group('decor-camera');
  camera.append(leftView, rightView);

  const furnitureCatalog = createDecorCatalog(closePanels);
  const inventoryBar = furnitureCatalog.panel;

  const contextual = group('decor-selection');
  contextual.hidden = true;
  const name = document.createElement('span');
  name.className = 'decor-item-name';
  const rotate = button('↻ Putar', 'Putar 90°');
  const move = button('Pindah titik');
  const store = button('Ke gudang');
  const buy = button('Beli & Pasang'), abort = button('Batal', 'Batal mencoba');
  buy.className = 'ds-primary';
  contextual.append(name, place, rotate, move, dye, store, abort, buy);
  const prompt = group('decor-confirm');
  prompt.hidden = true;
  const summary = document.createElement('strong');
  const info = document.createElement('span');
  const accept = button('Konfirmasi'), reject = button('Kembali');
  accept.className = 'ds-primary';
  prompt.append(summary, info, reject, accept);

  function closePanels() {
    options.hidden = inventoryBar.hidden = true;
    more.setAttribute('aria-expanded', 'false');
    catalog.setAttribute('aria-expanded', 'false');
    catalog.textContent = 'Perabot ▴';
    ui.classList.remove('decor-panel-open', 'decor-catalog-open');
  }
  function toggle(panel: HTMLElement, trigger: HTMLButtonElement) {
    const opening = panel.hidden;
    closePanels();
    if (!opening) return;
    panel.hidden = false;
    trigger.setAttribute('aria-expanded', 'true');
    if (trigger === catalog) {
      catalog.textContent = 'Perabot ▾';
      ui.classList.add('decor-catalog-open');
    }
    ui.classList.add('decor-panel-open');
  }
  more.setAttribute('aria-controls', options.id);
  catalog.setAttribute('aria-controls', inventoryBar.id);
  more.onclick = () => toggle(options, more);
  catalog.onclick = () => toggle(inventoryBar, catalog);
  closePanels();
  ui.append(top, options, inventoryBar, status, contextual, dock, camera, prompt);
  return { styles,dye,designs,album,tasks,visit,focus,ui, status, shopButton, renovate, info, iso, plan, title, wallet, buy, abort, prompt, summary, accept, reject, furnitureCatalog, store, undo, redo, reset, cancel, save,
    leftView, rightView, rotate, move, place, contextual, name, closePanels };
}
