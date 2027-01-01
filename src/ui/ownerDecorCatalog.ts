import tvImage from './decorAssets/tv.webp';
import { roomSku,roomIcons } from '../game/core/ownerRoomProducts.ts';
import { PARTITIONS, PARTITION_KINDS, partitionKind, type PartitionKind } from '../game/core/ownerPartitions.ts';
import type { PieceId } from '../game/core/ownerDecor.ts';
import { ROOM_ICONS, isRoomSku, isWeekly, type OwnedId } from '../game/core/ownerFurniture.ts';
import roomAtlas from './decorAssets/rooms.webp';
import atlas from './decorAssets/furniture.webp';
import thumbnails from './decorAssets/furniture.json';

export interface DecorCard<Id extends PieceId = PieceId> {
  id: Id;
  label: string;
  thumbnail: string;
}

const { cols, rows, frames } = thumbnails;
const roomFrames = Object.keys(ROOM_ICONS); // 4 × 3, in catalogue order
const thumbnailFrames = new Map(Object.entries(frames));
const SWIPE_THRESHOLD = 7;

// The atlas is rendered offline from the existing room and catalogue models.
// No GLB loads, WebGL work, or per-frame thumbnail rendering in the editor.
export function createDecorCatalog(close: () => void) {
  const panel = document.createElement('div');
  panel.className = 'decor-inventory decor-panel';
  panel.id = 'decor-inventory';
  const header = document.createElement('div');
  header.className = 'decor-catalog-header';
  const tabs = document.createElement('div');
  tabs.className = 'decor-catalog-tabs';

  const button = (text: string) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = text;
    return b;
  };
  const roomTab = button('Di rumah');
  const warehouseTab = button('Gudang (0)');
  const partitionTab = button('Dinding');
  partitionTab.className = 'decor-partition-tab';
  const hide = button('Tutup ▾');
  hide.onclick = close;
  tabs.append(roomTab, warehouseTab, partitionTab);
  header.append(tabs, hide);
  const strip = document.createElement('div');
  strip.className = 'decor-card-strip';
  strip.setAttribute('aria-label', 'Kartu perabot');
  panel.append(header, strip);

  let room: readonly DecorCard[] = [];
  let warehouse: readonly DecorCard<OwnedId>[] = [];
  let tab: 'room' | 'warehouse' | 'partition' = 'room';
  let selected: PieceId | '' = '';
  let onChoose: (id: PieceId) => void = () => {};
  let drawWall=()=>{};
  let onPartition: (kind: PartitionKind) => void = () => {};
  let onInstall: (id: OwnedId) => void = () => {};

  function card(entry: DecorCard, action: () => void, stored: boolean) {
    const b = button('');
    b.className = 'decor-furniture-card';
    b.dataset.piece = entry.id;
    b.setAttribute('aria-label', stored ? 'Pasang ' + entry.label : entry.label);
    if (!stored) b.setAttribute('aria-pressed', String(selected === entry.id));
    const visual = decorThumbnail(entry.thumbnail);
    const label = document.createElement('span');
    label.className = 'decor-card-label';
    label.textContent = entry.label;
    b.append(visual, label);
    if (stored) {
      const install = document.createElement('span');
      install.className = 'decor-card-install';
      install.textContent = 'Pasang';
      b.append(install);
    }
    b.onclick = e => { if (!isSwiping() || e.detail === 0) action(); };
    return b;
  }
  function render(resetScroll = false) {
    const offset = resetScroll ? 0 : strip.scrollLeft;
    roomTab.setAttribute('aria-pressed', String(tab === 'room'));
    partitionTab.setAttribute('aria-pressed', String(tab === 'partition'));
    warehouseTab.setAttribute('aria-pressed', String(tab === 'warehouse'));
    warehouseTab.textContent = 'Gudang (' + warehouse.length + ')';
    strip.replaceChildren();
    if (tab === 'room') {
      for (const p of room) strip.append(card(p, () => onChoose(p.id), false));
    } else if (tab === 'partition') {
      const draw = button('Tarik tembok');
      draw.className='decor-furniture-card';
      draw.prepend(decorThumbnail('room/partition-wall-1'));
      draw.onclick=()=>{if(!isSwiping()) drawWall()};
      strip.append(draw);
      for (const kind of PARTITION_KINDS) {
        const id = `partition-${kind}-1` as const;
        strip.append(card({ id, label: PARTITIONS[kind].label, thumbnail: 'room/' + id },
          () => onPartition(kind), true));
      }
    } else {
      for (const p of warehouse) strip.append(card(p, () => onInstall(p.id), true));
      if (!warehouse.length) {
        const empty = document.createElement('p');
        empty.className = 'decor-catalog-empty';
        empty.textContent = 'Gudang masih kosong.';
        strip.append(empty);
      }
    }
    strip.scrollLeft = offset;
  }
  roomTab.onclick = () => { if (tab !== 'room') { tab = 'room'; render(true); } };
  warehouseTab.onclick = () => { if (tab !== 'warehouse') { tab = 'warehouse'; render(true); } };

  partitionTab.onclick = () => { if (tab !== 'partition') { tab = 'partition'; render(true); } };
  const isSwiping = bindDecorSwipe(strip);

  return {
    panel,
    bind(choose: (id: PieceId) => void, install: (id: OwnedId) => void, add: (kind: PartitionKind) => void, draw:()=>void) {
      drawWall=draw;
      onChoose = choose; onInstall = install; onPartition = add;
    },
    render(items: readonly DecorCard[], stored: readonly DecorCard<OwnedId>[]) {
      room = items; warehouse = stored; render();
    },
    select(id: PieceId | '') {
      if (selected === id) return;
      selected = id;
      if (tab === 'room') for (const b of strip.querySelectorAll<HTMLButtonElement>('.decor-furniture-card')) {
        b.setAttribute('aria-pressed', String(b.dataset.piece === id));
      }
    },
  };
}

export function decorThumbnail(key: string) {
  const visual = document.createElement('span');
  visual.className = 'decor-card-thumbnail';
  visual.setAttribute('aria-hidden', 'true');
  if (key === 'room/calendar' || key === 'room/hooks') {
    visual.textContent = key === 'room/calendar' ? '📅' : '🧥';
    visual.classList.add('decor-rare');
    return visual;
  }
  if (key === 'room/homeClock') key = 'sku/wall_clock';
  if (key === 'room/homePhoto' || key === 'room/smallPhoto') key = 'sku/family_photo';
  const sku = key.slice(4);
  if(key==='sku/tv'){visual.style.background='center / contain no-repeat url('+tvImage+')';return visual}
  if (key.startsWith('sku/') && isRoomSku(sku)) {
    const index = roomFrames.indexOf(sku);
    visual.style.backgroundImage = `url("${roomAtlas}")`;
    visual.style.backgroundSize = "400% 300%";
    visual.style.backgroundPosition = `${index % 4 / 3 * 100}% ${Math.floor(index / 4) * 50}%`;
    return visual;
  }
  if(key.startsWith('sku/') && roomSku(sku)){
    visual.textContent=roomIcons[sku];
    visual.classList.add('decor-rare');
    return visual;
  }
  if(key.startsWith('sku/') && isWeekly(sku)){
    visual.textContent={lantern:'🏮',orchid:'🪻',rattanLamp:'💡',stool:'🪑'}[sku];
    visual.classList.add('decor-rare');
    return visual;
  }
  const kind = partitionKind(key.slice(5));
  if (kind) {
    visual.dataset.partition = kind;
    return visual;
  }
  const index = thumbnailFrames.get(key) ?? thumbnailFrames.get('room/plant');
  if (index !== undefined) {
    visual.style.backgroundImage = `url("${atlas}")`;
    visual.style.backgroundSize = `${cols * 100}% ${rows * 100}%`;
    visual.style.backgroundPosition = `${index % cols / (cols - 1) * 100}% ${Math.floor(index / cols) / (rows - 1) * 100}%`;
  }
  return visual;
}

export function bindDecorSwipe(strip: HTMLElement) {
  // The editor disables native touch gestures on its whole canvas. Handle a
  // horizontal swipe here without leaking it to furniture drag/camera pan.
  let activePointer = -1, start = 0, startScroll = 0, swiping = false;
  const axis = (e: PointerEvent) =>
    document.body.classList.contains('auto-landscape-rotated') ? e.clientY : e.clientX;
  strip.onpointerdown = e => {
    if (e.button !== 0 || activePointer !== -1) return;
    activePointer = e.pointerId;
    start = axis(e);
    startScroll = strip.scrollLeft;
    swiping = false;
    // Touch pointers already get implicit capture on the pressed button.
    // Capture the strip only once a swipe is confirmed, not on a tap.
  };
  strip.onpointermove = e => {
    if (e.pointerId !== activePointer) return;
    const delta = axis(e) - start;
    if (!swiping && Math.abs(delta) >= SWIPE_THRESHOLD) {
      swiping = true;
      strip.setPointerCapture(e.pointerId);
    }
    if (swiping) {
      strip.scrollLeft = startScroll - delta;
      e.preventDefault();
    }
  };
  const end = (e: PointerEvent) => { if (e.pointerId === activePointer) activePointer = -1; };
  strip.onpointerup = end;
  strip.onpointercancel = end;
  strip.onpointerleave = e => { if (!swiping && e.pointerType === 'mouse') end(e); };
  strip.onlostpointercapture = e => { if (e.target === strip) end(e); };
  strip.onwheel = e => {
    if (strip.scrollWidth <= strip.clientWidth) return;
    strip.scrollLeft += Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
    e.preventDefault();
  };

  return () => swiping;
}
