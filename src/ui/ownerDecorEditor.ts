import { decorCamera } from './decorCamera';
import * as THREE from 'three';
import { accessError, furnitureLabel, halfDepth, halfWidth, placementError, type Layout, type PieceId } from '../game/core/ownerDecor.ts';
import { OWNER_ROOM_ANNEX_WIDTH, OWNER_ROOM_HALF_DEPTH, OWNER_ROOM_HALF_WIDTH } from '../game/core/ownerRoom.ts';
import { isOwnedId, OWNER_FURNITURE_CATALOG, type OwnedId } from '../game/core/ownerFurniture.ts';
import type { Furniture } from '../world/ownerLayout';
import type { OwnerRoomScene } from '../world/ownerRoomScene';
import { toStagePoint } from './interactions/touchPick';
import { createDecorToolbar } from './ownerDecorToolbar';
import './ownerDecorEditor.css';

export function openDecorEditor(room: OwnerRoomScene, player: THREE.Object3D, scene: THREE.Scene,
  renderer: THREE.WebGLRenderer, finish: (layout?: Layout) => void) {
  const layout = room.layout;
  const before = layout.snapshot();
  const { ui, status, furnitureCatalog, store, undo, redo, reset, cancel, save,
    leftView, rightView, rotate, move, place, contextual, name, closePanels } = createDecorToolbar();
  document.body.append(ui);
  document.body.classList.add('decor-open');


  const extra = (layout.house - 1) * OWNER_ROOM_ANNEX_WIDTH;
  const width = OWNER_ROOM_HALF_WIDTH * 2 + extra;
  const center = room.group.position.clone();
  center.x += extra / 2;
  center.y += 1.5;
  const oldFog = scene.fog;
  const wasVisible = player.visible;
  scene.fog = null;
  player.visible = false;
  room.setEditing(true);
  const lines: number[] = [];
  const depth = OWNER_ROOM_HALF_DEPTH;
  const left = -OWNER_ROOM_HALF_WIDTH, right = left + width;
  for (let x = left; x <= right; x += 0.3) lines.push(x, 0, -depth, x, 0, depth);
  for (let z = -depth; z <= depth; z += 0.3) lines.push(left, 0, z, right, 0, z);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(lines, 3));
  const grid = new THREE.LineSegments(geometry, new THREE.LineBasicMaterial({ color: 0xffeacf }));
  grid.position.y = 0.04;
  grid.material.transparent = true;
  grid.material.opacity = 0.33;
  grid.material.depthWrite = false;
  const marker = new THREE.Mesh(new THREE.PlaneGeometry(1, 1),
    new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.58, depthWrite: false }));
  marker.rotation.x = -Math.PI / 2;
  const outline = new THREE.BoxHelper(layout.items[0].root, 0x98ffac);
  outline.material.depthTest = false;
  outline.material.transparent = true;
  outline.renderOrder = 10;
  scene.add(outline);
  room.group.add(grid, marker);
  const ray = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const point = new THREE.Vector3();
  const floor = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const roots: THREE.Object3D[] = [];
  const owners = new Map<THREE.Object3D, Furniture>();
  function refreshItems() {
    roots.length = 0;
    owners.clear();
    for (const p of layout.items) {
      roots.push(p.root);
      p.root.traverse(obj => owners.set(obj, p));
    }
    const progress = room.progress;
    const tiers: Partial<Record<PieceId, number>> = {
      bed: progress.bed, nightstand: progress.bed, desk: progress.desk, chair: progress.desk,
      wardrobe: progress.storage, cabinet: progress.storage, bookshelf: progress.storage,
      sofa: progress.lounge, coffee: progress.lounge,
    };
    furnitureCatalog.render(layout.items.map(p => ({
      id: p.id,
      label: furnitureLabel(p) + (isOwnedId(p.id) ? ' #' + p.id.slice(6) : ''),
      thumbnail: p.sku ? 'sku/' + p.sku : 'room/' + p.id + (tiers[p.id] ? '/' + tiers[p.id] : ''),
    })), layout.warehouse.map(p => ({
      id: p.id, label: OWNER_FURNITURE_CATALOG[p.sku].name + ' #' + p.id.slice(6),
      thumbnail: 'sku/' + p.sku,
    })));
  }
  refreshItems();
  let selected = layout.get('bed');
  let hasSelection = false;
  let dirty = true;
  let closed = false;
  let pointerId = -1, dx = 0, dz = 0;
  let placeNext = false;

  type Step = { pose: Layout; item: PieceId };
  const past: Step[] = [], future: Step[] = [];
  function record(pose: Layout) {
    past.push({ pose, item: selected.id });
    if (past.length > 40) past.shift();
    future.length = 0;
  }
  function replay(from: Step[], to: Step[]) {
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
      const start = dragStart[selected.id]!;
      if (start.x !== selected.x || start.z !== selected.z) record(dragStart);
      dragStart = undefined;
    }
    refresh();
  }
  function refresh() {
    undo.disabled = !past.length;
    redo.disabled = !future.length;
    const mounted = !!selected.mount && selected.mount !== 'floor';
    grid.visible = !mounted && (!!dragStart || placeNext);
    marker.visible = hasSelection && !mounted;
    outline.visible = hasSelection;
    contextual.hidden = !hasSelection || pointerId !== -1 || placeNext;
    name.textContent = furnitureLabel(selected);
    rotate.hidden = mounted;
    move.hidden = !mounted || selected.mount === 'window';
    place.disabled = !hasSelection || mounted;
    if (!mounted) selected.root.position.y = dragStart ? 0.14 : 0;
    const error = placementError(selected, layout.items, layout.house) ||
      layout.items.map(p => placementError(p, layout.items, layout.house)).find(Boolean) || '';
    const color = error ? 0xff584b : 0x93ff98;
    marker.material.color.setHex(color);
    outline.material.color.setHex(color);
    marker.position.set(selected.x, 0.055, selected.z);
    marker.scale.set(halfWidth(selected) * 2 + 0.09, halfDepth(selected) * 2 + 0.09, 1);
    selected.root.updateWorldMatrix(true, true);
    outline.setFromObject(selected.root);
    save.disabled = layout.items.some(p => !!placementError(p, layout.items, layout.house));
    store.hidden = !isOwnedId(selected.id);
    store.title = layout.items.some(p=>p.anchor===selected.id) ? 'Barang di atasnya juga kembali ke gudang' : 'Simpan barang';
    furnitureCatalog.select(hasSelection ? selected.id : '');
    status.textContent = error || (!hasSelection ? 'Ketuk atau seret perabot' : mounted ? layout.mountLabel(selected) + (selected.mount === 'window' ? ' · Gorden menggantikan gorden awal' : ' · Pindah titik untuk lokasi lain') : placeNext ? 'Ketuk lantai untuk menaruh perabot' : 'Ketuk atau seret perabot');
    status.classList.toggle('decor-error', !!error);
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
    const snap = (n: number) => Math.round(n * 10) / 10;
    const x = snap(Math.max(left, Math.min(right, point.x + dx)));
    const z = snap(Math.max(-depth, Math.min(depth, point.z + dz)));
    if (selected.x === x && selected.z === z) return;
    dragStart ??= layout.snapshot();
    layout.move(selected, { x, z, turn: selected.turn });
    refresh();
  }
  const listeners = new AbortController();
  const { signal } = listeners;
  const { camera, turn, resize, startPan } = decorCamera(room, width, center, renderer.domElement,
    ui, signal, () => { dirty = true; }, stopDrag);
  leftView.onclick = () => turn(-1);
  rightView.onclick = () => turn(1);
  ui.addEventListener('pointerdown', e => {
    if (e.target !== ui || pointerId !== -1 || e.button !== 0) return;
    project(e);
    if (!placeNext) {
      const hit = ray.intersectObjects(roots, true)[0];
      const p = hit && owners.get(hit.object);
      if (!p) {
        if (!placementError(selected, layout.items, layout.house)) {
          hasSelection = false;
          refresh();
        }
        closePanels();
        return startPan();
      }
      choose(p);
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
  furnitureCatalog.bind(id => choose(layout.get(id)), installFromWarehouse);
  function installFromWarehouse(id: OwnedId) {
    stopDrag();
    if (layout.items.some(p => placementError(p, layout.items, layout.house))) {
      status.textContent = 'Selesaikan posisi merah terlebih dahulu.';
      status.classList.add('decor-error');
      return;
    }
    const previous = layout.snapshot();
    const p = layout.install(id);
    if (!p) {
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
    hasSelection = true;
    closePanels();
    placeNext = false;
    refreshItems();
    refresh();
  }
  store.onclick = () => {
    stopDrag();
    if (!isOwnedId(selected.id)) return;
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
      if (layout.cycleMount(selected)) { record(previous); refresh(); }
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
  function close(commit: boolean) {
    if (closed) return;
    stopDrag();
    if (commit) {
      const error = layout.items.map(p => placementError(p, layout.items, layout.house)).find(Boolean) || accessError(layout.items, layout.house);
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
    for (const helper of [grid, marker, outline]) {
      helper.removeFromParent();
      helper.geometry.dispose();
      helper.material.dispose();
    }
    player.visible = wasVisible;
    scene.fog = oldFog;
    room.setEditing(false);
    room.group.updateMatrixWorld(true);
    renderer.shadowMap.needsUpdate = true;
    finish(commit ? layout.snapshot() : undefined);
  }
  cancel.onclick = () => close(false);
  save.onclick = () => close(true);
  window.addEventListener('keydown', e => {
    e.stopImmediatePropagation();
    if (e.key === 'Escape') close(false);
  }, { capture: true, signal });
  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(renderer.domElement);
  window.addEventListener('resize', resize, { signal });
  window.addEventListener('focus', resize, { signal });
  renderer.domElement.addEventListener('webglcontextrestored', resize, { signal });
  const actionAnchor = new THREE.Vector3();
  const selectionBounds = new THREE.Box3();
  function positionActions() {
    if (contextual.hidden) return;
    selectionBounds.setFromObject(selected.root).getCenter(actionAnchor);
    actionAnchor.y = selectionBounds.max.y;
    actionAnchor.project(camera);
    const w = ui.clientWidth, h = ui.clientHeight;
    const x = (actionAnchor.x + 1) * w / 2;
    const y = (1 - actionAnchor.y) * h / 2;
    // Keep controls next to the selection without colliding with fixed toolbars.
    const margin = Math.min(w / 2, 146);
    contextual.style.left = Math.max(margin, Math.min(w - margin, x)) + 'px';
    contextual.style.top = Math.max(120, Math.min(h - 100, y - 12)) + 'px';
  }
  resize();
  refresh();
  return {
    render() {
      if (!dirty) return;
      positionActions();
      renderer.render(scene, camera);
      dirty = false;
    },
    cancel: () => close(false),
  };
}
