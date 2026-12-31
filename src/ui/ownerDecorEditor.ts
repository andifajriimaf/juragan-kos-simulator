import { createDecorShop, type DecorShopHost } from './ownerDecorShop';
import { buyPlacedFurniture, layoutError, snapToRoom } from '../game/core/ownerDecorTrade.ts';
import { formatRp } from '../data/data.ts';
import { createDecorGuides } from './decorGuides';
import { decorCamera } from './decorCamera';
import * as THREE from 'three';
import { furnitureLabel, placementError, type Layout, type PieceId } from '../game/core/ownerDecor.ts';
import { isPartitionId, PARTITION_LIMIT, type PartitionKind } from '../game/core/ownerPartitions.ts';
import { ownerRoomSize } from '../game/core/ownerRoom.ts';
import { isOwnedId, OWNER_FURNITURE_CATALOG, type OwnedId, type OwnedFurniture, readOwnerFurniture, OWNER_FURNITURE_LIMIT } from '../game/core/ownerFurniture.ts';
import type { Furniture } from '../world/ownerLayout';
import type { OwnerRoomScene } from '../world/ownerRoomScene';
import { toStagePoint } from './interactions/touchPick';
import { createDecorPicker } from './decorPicker';
import { createDecorToolbar } from './ownerDecorToolbar';
import './ownerDecorEditor.css';

export function openDecorEditor(room: OwnerRoomScene, player: THREE.Object3D, scene: THREE.Scene,
  renderer: THREE.WebGLRenderer, host: DecorShopHost, finish: (layout?: Layout, next?: 'renovate') => void) {
  const layout = room.layout;
  const before = layout.snapshot();
  const { ui, status, shopButton, iso, plan, title, wallet, buy, abort, prompt, summary, accept, reject,
    furnitureCatalog, store, undo, redo, reset, cancel, save, renovate, info,
    leftView, rightView, rotate, move, place, contextual, name, closePanels } = createDecorToolbar();
  document.body.append(ui);
  document.body.classList.add('decor-open');

  const { width, depth, centerX, centerZ } = ownerRoomSize(layout.house);
  const center = room.group.position.clone();
  center.x += centerX;
  center.z += centerZ;
  center.y += 1.5;
  const oldFog = scene.fog;
  const wasVisible = player.visible;
  scene.fog = null;
  player.visible = false;
  room.setEditing(true);
  const guides = createDecorGuides(room.group, scene, width, depth, layout.items[0]);
  const ray = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const point = new THREE.Vector3();
  const floor = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const { refreshItems, pick } = createDecorPicker(room, furnitureCatalog);
  refreshItems();
  let selected = layout.get('bed');
  let hasSelection = false;
  let dirty = true;
  let closed = false;
  let pointerId = -1, dx = 0, dz = 0;
  let placeNext = false;
  let trial: OwnedFurniture | undefined;
  let overhead = false;

  type Step = { pose: Layout; item: PieceId };
  const past: Step[] = [], future: Step[] = [];
  function record(pose: Layout) {
    if (trial) return;
    past.push({ pose, item: selected.id });
    if (past.length > 40) past.shift();
    future.length = 0;
  }
  function replay(from: Step[], to: Step[]) {
    if (trial) return;
    stopDrag();
    const step = from.pop();
    if (!step) return;
    to.push({ pose: layout.snapshot(), item: selected.id });
    layout.restore(step.pose);
    selected = layout.items.find(p => p.id === step.item) ?? layout.get('bed');
    refreshItems();
    hasSelection = true;
    closePanels();
    placeNext = false;
    refresh();
  }
  undo.onclick = () => replay(past, future);
  redo.onclick = () => replay(future, past);
  let dragStart: Layout | undefined;
  function stopDrag() {
    if (pointerId === -1) return;
    pointerId = -1;
    if (dragStart) {
      const start = dragStart[selected.id];
      if (start && (start.x !== selected.x || start.z !== selected.z)) record(dragStart);
      dragStart = undefined;
    }
    refresh();
  }
  function refresh() {
    undo.disabled = !past.length;
    redo.disabled = !future.length;
    const mounted = !!selected.mount && selected.mount !== 'floor';
    contextual.hidden = !hasSelection || pointerId !== -1;
    name.textContent = furnitureLabel(selected) + (trial ? '\n' + formatRp(OWNER_FURNITURE_CATALOG[trial.sku].price) : '');
    buy.hidden = abort.hidden = !trial;
    place.hidden = mounted;
    place.textContent = placeNext ? 'Batal pindah' : 'Pindah';
    rotate.hidden = mounted;
    move.hidden = !mounted || selected.mount === 'window';
    place.disabled = !hasSelection || mounted;
    if (!mounted) selected.root.position.y = dragStart ? 0.14 : 0;
    const error = placementError(selected, layout.items, layout.house) ||
      layoutError(layout.items, layout.house, !dragStart);
    const full = layout.inventory.items.length >= OWNER_FURNITURE_LIMIT;
    const paymentError = trial && (full ? 'Kapasitas furnitur penuh' :
      host.wallet.money < OWNER_FURNITURE_CATALOG[trial.sku].price ? 'Saldo belum cukup' : '');
    buy.disabled = !!error || !!paymentError || !trial || pointerId !== -1;
    guides.update(selected, hasSelection, mounted, overhead, !!error);
    save.disabled = !!error || !!trial || pointerId !== -1;
    const partition = isPartitionId(selected.id);
    store.hidden = !!trial || (!partition && !isOwnedId(selected.id));
    store.textContent = partition ? 'Bongkar' : 'Ke gudang';
    store.setAttribute('aria-label', store.textContent);
    store.title = partition ? 'Bongkar partisi' : layout.items.some(p=>p.anchor===selected.id) ? 'Barang di atasnya juga kembali ke gudang' : 'Simpan barang';
    furnitureCatalog.select(hasSelection ? selected.id : '');
    status.textContent = error || paymentError || (placeNext ? (partition ? 'Ketuk lantai untuk memasang partisi' : 'Ketuk lantai untuk menaruh perabot') :
      mounted && hasSelection ? layout.mountLabel(selected) : dragStart ? 'Lepas untuk cek jalur' :
      hasSelection ? '✓ Posisi pas' : 'Ketuk atau seret perabot');
    status.classList.toggle('decor-error', !!error || !!paymentError);
    place.setAttribute('aria-pressed', String(placeNext));
    dirty = true;
  }
  function choose(p: Furniture) {
    stopDrag();
    if (p !== selected && placementError(selected, layout.items, layout.house)) {
      furnitureCatalog.select(selected.id);
      status.textContent = 'Geser dulu ke posisi hijau';
      return;
    }
    selected = p;
    if (p.anchor) view(false, p.anchor);
    hasSelection = true;
    closePanels();
    placeNext = false;
    refresh();
  }
  function project(e: PointerEvent) {
    const pt = toStagePoint(e.clientX, e.clientY, document.body.classList.contains('auto-landscape-rotated'),
      window.innerWidth, window.innerHeight);
    pointer.set(2 * pt.x / pt.w - 1, 1 - 2 * pt.y / pt.h);
    ray.setFromCamera(pointer, camera);
    ray.ray.intersectPlane(floor, point);
    point.sub(room.group.position);
  }
  function drag() {
    const { x, z } = snapToRoom(selected, layout.house, point.x + dx, point.z + dz, layout.partitions);
    if (selected.x === x && selected.z === z) return;
    dragStart ??= layout.snapshot();
    layout.move(selected, { x, z, turn: selected.turn });
    refresh();
  }
  const listeners = new AbortController();
  const { signal } = listeners;
  const { camera, turn, resize, startPan, setView } = decorCamera(room, width, depth, center, renderer.domElement,
    ui, signal, () => { dirty = true; }, stopDrag);
  function view(planMode: boolean, anchor?: string) {
    overhead = planMode;
    iso.setAttribute('aria-pressed', String(!overhead));
    plan.setAttribute('aria-pressed', String(overhead));
    leftView.textContent = overhead ? '−' : '◀';
    rightView.textContent = overhead ? '+' : '▶';
    leftView.setAttribute('aria-label', overhead ? 'Perkecil' : 'Kamera kiri');
    rightView.setAttribute('aria-label', overhead ? 'Perbesar' : 'Kamera kanan');
    setView(overhead, anchor);
    refresh();
  }
  iso.onclick = () => view(false);
  plan.onclick = () => view(true);
  leftView.onclick = () => turn(-1);
  rightView.onclick = () => turn(1);
  ui.addEventListener('pointerdown', e => {
    if (!prompt.hidden || !shop.panel.hidden || e.target !== ui || pointerId !== -1 || e.button !== 0) return;
    if (ui.classList.contains('decor-panel-open')) { closePanels(); return; }
    project(e);
    if (!placeNext) {
      const p = pick(ray);
      if (trial && p !== selected) return startPan();
      if (!p) {
        if (!placementError(selected, layout.items, layout.house)) {
          hasSelection = false;
          refresh();
        }
        closePanels();
        return startPan();
      }
      if (!trial) choose(p);
      if (selected !== p || (p.mount && p.mount !== 'floor')) return;
    }
    pointerId = e.pointerId;
    ui.setPointerCapture(pointerId);
    contextual.hidden = true;
    dx = placeNext ? 0 : selected.x - point.x;
    dz = placeNext ? 0 : selected.z - point.z;
    if (placeNext) {
      placeNext = false;
      refresh();
      drag();
    }
  }, { signal });
  ui.addEventListener('pointermove', e => {
    if (e.pointerId !== pointerId) return;
    project(e);
    drag();
  }, { signal });
  ui.addEventListener('lostpointercapture', e => {
    if (e.pointerId === pointerId) stopDrag();
  }, { signal });
  furnitureCatalog.bind(id => choose(layout.get(id)), install, install);
  function install(id: OwnedId | PartitionKind) {
    stopDrag();
    if (layoutError(layout.items, layout.house)) {
      status.textContent = 'Selesaikan posisi merah terlebih dahulu.';
      status.classList.add('decor-error');
      return;
    }
    const previous = layout.snapshot();
    const p = isOwnedId(id) ? layout.install(id) : layout.installPartition(id);
    if (!p) {
      if (!isOwnedId(id) && layout.partitions.length >= PARTITION_LIMIT) {
        status.textContent = `Maksimal ${PARTITION_LIMIT} partisi. Bongkar satu dulu.`;
        status.classList.add('decor-error');
        return;
      }
      const entry = layout.warehouse.find(q=>q.id===id);
      const kind = entry && OWNER_FURNITURE_CATALOG[entry.sku].mount;
      status.textContent = kind === 'surface' ? 'Butuh meja/nakas belanja yang kosong dan cukup lebar.' :
        kind === 'wall' || kind === 'window' ? 'Tidak ada titik dinding/jendela yang kosong dan sesuai.' :
        'Belum ada ruang yang cukup. Geser perabot atau perluas rumah.';
      status.classList.add('decor-error');
      return;
    }
    record(previous);
    selected = p;
    if (p.anchor) view(false, p.anchor);
    hasSelection = true;
    closePanels();
    placeNext = isPartitionId(p.id);
    refreshItems();
    refresh();
  }
  store.onclick = () => {
    stopDrag();
    if (trial || (!isOwnedId(selected.id) && !isPartitionId(selected.id))) return;
    record(layout.snapshot());
    layout.store(selected.id);
    selected = layout.get('bed');
    hasSelection = false;
    placeNext = false;
    refreshItems();
    refresh();
  };
  rotate.onclick = () => {
    stopDrag();
    record(layout.snapshot());
    layout.move(selected, { x: selected.x, z: selected.z, turn: (selected.turn + 1) % 4 });
    refresh();
  };
  move.onclick = () => {
    stopDrag();
    if (selected.mount && selected.mount !== 'floor') {
      const previous = layout.snapshot();
      if (layout.cycleMount(selected)) { record(previous); view(false, selected.anchor); }
      else { status.textContent = 'Tidak ada titik lain yang kosong dan sesuai.'; }
      return;
    }
  };
  place.onclick = () => {
    stopDrag();
    closePanels();
    placeNext = !placeNext;
    refresh();
  };
  reset.onclick = () => {
    closePanels();
    placeNext = false;
    stopDrag();
    record(layout.snapshot());
    layout.restore({});
    selected = layout.get('bed');
    hasSelection = false;
    refreshItems();
    refresh();
    status.textContent = 'Posisi awal dipulihkan; barang belanja kembali ke gudang. Simpan untuk menerapkan.';
  };
  function close(commit: boolean, next?: 'renovate') {
    if (closed) return;
    stopDrag();
    if (commit) {
      if (trial) return;
      const error = layoutError(layout.items, layout.house);
      if (error) {
        status.textContent = error;
        status.classList.add('decor-error');
        return;
      }
    } else layout.restore(before);
    closed = true;
    resizeObserver.disconnect();
    listeners.abort();
    ui.remove();
    document.body.classList.remove('decor-open');
    guides.dispose();
    player.visible = wasVisible;
    scene.fog = oldFog;
    room.setEditing(false);
    room.group.updateMatrixWorld(true);
    renderer.shadowMap.needsUpdate = true;
    finish(commit ? layout.snapshot() : undefined, next);
  }
  function syncStock() {
    layout.savedInventory = host.wallet.ownerFurniture;
    layout.inventory = readOwnerFurniture(layout.savedInventory);
    refreshItems();
  }
  const shop = createDecorShop(ui, layout, host, signal, async (sku, current) => {
    const invalid = layoutError(layout.items, layout.house);
    if (invalid) return invalid;
    if (!room.catalogAssets) return 'Model tidak tersedia.';
    await room.catalogAssets.ensure(sku);
    if (!current() || trial) return '';
    if (!room.catalogAssets.has(sku)) return 'Model belum bisa dimuat.';
    const p = layout.preview(sku);
    if (!p || !isOwnedId(p.id)) {
      const kind = OWNER_FURNITURE_CATALOG[sku].mount;
      return kind === 'surface' ? 'Butuh meja atau nakas belanja yang kosong dan cukup lebar.' :
        kind === 'floor' ? 'Belum ada ruang kosong yang cukup.' : 'Titik pemasangan tidak tersedia.';
    }
    trial = { id: p.id, sku };
    selected = p;
    hasSelection = true;
    placeNext = false;
    ui.classList.add('decor-trying');
    title.textContent = 'Mode coba';
    cancel.setAttribute('aria-label', 'Kembali ke toko');
    wallet.textContent = formatRp(host.wallet.money);
    refreshItems();
    view(p.anchor ? false : overhead, p.anchor);
    return '';
  }, item => install(item.id), syncStock);
  function openShop() {
    if (trial) return;
    stopDrag();
    closePanels();
    placeNext = false;
    refresh();
    shop.open();
  }
  function discardTrial() {
    if (!trial) return;
    stopDrag();
    layout.store(trial.id);
    trial = undefined;
    selected = layout.get('bed');
    hasSelection = placeNext = false;
    ui.classList.remove('decor-trying');
    title.textContent = 'Dekor Rumah';
    cancel.setAttribute('aria-label', 'Batal');
    refreshItems();
    openShop();
  }
  shopButton.onclick = openShop;
  abort.onclick = discardTrial;
  renovate.onclick = () => {
    if (closed || trial || !shop.panel.hidden || !prompt.hidden) return;
    stopDrag();
    closePanels();
    const changed = layout.items.length !== Object.keys(before).length || layout.items.some(p => {
      const old = before[p.id];
      return !old || old.x !== p.x || old.z !== p.z || old.turn !== p.turn || old.anchor !== p.anchor;
    });
    if (!changed) return close(false, 'renovate');
    const error = layoutError(layout.items, layout.house);
    if (error) {
      status.textContent = error;
      status.classList.add('decor-error');
      return;
    }
    summary.textContent = 'Simpan dekor sebelum renovasi?';
    info.textContent = 'Biaya renovasi baru dikenakan setelah kamu memilih dan menyetujui upgrade.';
    accept.textContent = 'Simpan & lanjut';
    prompt.hidden = false;
    reject.focus();
  };
  buy.onclick = () => {
    if (!trial || buy.disabled) return;
    info.textContent = 'Posisi baru dan perubahan dekor akan disimpan.';
    accept.textContent = 'Konfirmasi';
    summary.textContent = 'Beli ' + furnitureLabel(selected) + ' seharga ' +
      formatRp(OWNER_FURNITURE_CATALOG[trial.sku].price) + '?';
    prompt.hidden = false;
    reject.focus();
  };
  reject.onclick = () => { prompt.hidden = true; };
  accept.onclick = () => {
    if (prompt.hidden || closed) return;
    prompt.hidden = true;
    if (!trial) return close(true, 'renovate');
    const result = buyPlacedFurniture(host.wallet, trial, layout.snapshot(), layout.items, layout.house);
    if (!result.ok) {
      status.textContent = result.reason;
      status.classList.add('decor-error');
      return;
    }
    trial = undefined;
    layout.saved = host.wallet.ownerDecor;
    syncStock();
    host.traded(result.name, -result.amount, true);
    close(true);
  };
  function back() {
    if (!prompt.hidden) prompt.hidden = true;
    else if (trial) discardTrial();
    else if (!shop.panel.hidden) shop.close();
    else close(false);
  }
  cancel.onclick = back;
  save.onclick = () => close(true);
  window.addEventListener('keydown', e => {
    e.stopImmediatePropagation();
    if (e.key === 'Escape') back();
    if (!prompt.hidden && e.key === 'Tab') {
      e.preventDefault();
      (document.activeElement === accept ? reject : accept).focus();
    }
  }, { capture: true, signal });
  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(renderer.domElement);
  window.addEventListener('resize', resize, { signal });
  window.addEventListener('focus', resize, { signal });
  renderer.domElement.addEventListener('webglcontextrestored', resize, { signal });
  view(false);
  if (host.startInShop) openShop();
  return {
    render() {
      if (!dirty) return;
      renderer.render(scene, camera);
      dirty = false;
    },
    back,
    cancel: () => close(false),
  };
}
