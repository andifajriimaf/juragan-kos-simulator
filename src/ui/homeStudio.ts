import * as THREE from 'three';
import {
  challenges,
  designError,
  readLook,
  roomStats,
  paints,
  lights,
  floors,
  swatches,
  dyes,
  themes,
  type HomeLook,
  type OwnerLife,
} from '../game/core/ownerLife.ts';
import type { OwnerRoomScene } from '../world/ownerRoomScene';
import type { Furniture } from '../world/ownerLayout';
import { partitionKind } from '../game/core/ownerPartitions.ts';
import { furnitureLabel } from '../game/core/ownerDecor.ts';
import { formatRp } from '../data/data.ts';
import { isReducedMotionActive } from './settings/motionPref.ts';
import './homeStudio.css';

interface Host {
  ui: HTMLElement;
  room: OwnerRoomScene;
  life: OwnerLife;
  day: number;
  selected(): Furniture;
  beforeChange(): void;
  update(restored: boolean): void;
  valid(): string;
  closePanels(): void;
  finishLook(): void;
  build(action:'wall'|number):void;
  showSide(turn:number):void;
}
const tabs = ['Tema', 'Dinding', 'Lantai', 'Lampu', 'Tantangan', 'Desain', 'Album'] as const;
type Tab = (typeof tabs)[number] | 'Warna';
function el<K extends keyof HTMLElementTagNameMap>(tag: K, text = '') {
  const node = document.createElement(tag);
  node.textContent = text;
  return node;
}
function button(label: string, action: () => void, selected?: boolean) {
  const b = el('button', label);
  b.type = 'button';
  b.onclick = action;
  if (selected !== undefined) b.setAttribute('aria-pressed', String(selected));
  return b;
}
export function createHomeStudio(host: Host) {
  const { life, room, ui } = host;
  const layout = room.layout;
  const panel = el('section');
  panel.className = 'home-studio';
  panel.hidden = true;
  const header = el('div'),
    nav = el('div'),
    body = el('div'),
    hint = el('div');
  nav.className = 'hs-tabs';
  header.className = 'hs-head';
  body.className = 'hs-content';
  hint.className = 'hs-hint';
  hint.setAttribute('role', 'status');
  header.append(nav, button('Tutup', hide));
  panel.append(header, body, hint);
  ui.append(panel);
  let roomOnly=false, side='+', outside=0;
  const outer=['','back','left','right'];
  const wallNames=['Semua','Belakang','Kiri','Kanan'];
  function setSide(key:string,tone:number) {
    const sides={...life.look.sides};
    if(tone) sides[key]=tone;
    else delete sides[key];
    apply({sides});
  }
  let current: Tab = 'Tema',
    slotChanged = false,
    replace = -1;
  function stats() {
    return roomStats(layout.snapshot(), life.look, layout.inventory);
  }
  function hide() {
    panel.hidden = true;
    ui.classList.remove('studio-open');
    replace = -1;
  }
  function switchTo(tab: Tab) {
    current = tab;
    replace = -1;
    body.scrollTop = 0;
    body.scrollLeft = 0;
    render();
  }
  function apply(patch: Partial<HomeLook>) {
    host.beforeChange();
    life.look = { ...life.look, ...patch };
    host.update(false);
    render();
  }
  function choices(options: string[], value: number, change: (i: number) => void, palette?: string[]) {
    options.forEach((label, i) => {
      const b = button(
        label,
        () => {
          if (i !== value) change(i);
        },
        value === i,
      );
      if (palette) {
        const sample = el('span');
        sample.className = 'hs-sample';
        sample.style.backgroundColor = palette[i];
        b.prepend(sample);
      }
      body.append(b);
    });
  }
  function designs() {
    life.designs.forEach((d, i) => {
      const row = el('div');
      row.append(
        el('strong', 'Desain ' + (i + 1)),
        el('span', d ? 'Hari ' + d.day + ' · Lv. ' + d.tier : 'Kosong'),
      );
      if (d)
        row.append(
          button('Pakai', () => {
            const why = designError(d, layout.house, layout.snapshot(), layout.inventory);
            if (why) {
              hint.textContent = why;
              return;
            }
            host.beforeChange();
            layout.restore(d.layout);
            life.look = readLook(d.look);
            host.update(true);
            hide();
          }),
        );
      row.append(
        button(d ? (replace === i ? 'Ya, timpa' : 'Timpa') : 'Simpan', () => {
          const err = host.valid();
          if (err) {
            hint.textContent = err;
            return;
          }
          if (d && replace !== i) {
            replace = i;
            render();
            hint.textContent = 'Timpa desain lama dengan tata ruang saat ini?';
            return;
          }
          life.designs[i] = {
            layout: layout.snapshot(),
            look: readLook(life.look),
            day: host.day,
            tier: room.progress.house,
          };
          slotChanged = true;
          replace = -1;
          render();
          hint.textContent = 'Desain siap. Ketuk Simpan di editor untuk menyimpan perubahan.';
        }),
      );
      body.append(row);
    });
  }
  function render() {
    const scroll = nav.scrollLeft;
    nav.replaceChildren();
    if (current === 'Warna') {
      const item=host.selected(), kind=partitionKind(item.id);
      if(kind) {
        if(kind==='window') {
          const resize=(delta:number)=>{
            const span=Math.round((item.width+delta)*10)/10;
            if(span<1 || span>3.6) return;
            host.beforeChange();
            layout.move(item,{x:item.x,z:item.z,turn:item.turn,span});
            host.update(false);
            render();
          };
          const smaller=button('−',()=>resize(-.2)), larger=button('+',()=>resize(.2));
          smaller.disabled=item.width<=1;
          larger.disabled=item.width>=3.6;
          smaller.setAttribute('aria-label','Persempit jendela');
          larger.setAttribute('aria-label','Perlebar jendela');
          nav.append(smaller,el('strong',item.width.toFixed(1)+' m'),larger);
        }
        for(const key of ['+','-']) nav.append(button(key==='+'?'Sisi A':'Sisi B',()=>{
          side=key;
          host.showSide((item.turn+(key==='+'?0:2))%4);
          render();
        },side===key));
      } else nav.append(el('strong', 'Warna · ' + furnitureLabel(item)));
    }
    else for (const t of tabs) nav.append(button(t, () => switchTo(t), t === current));
    nav.scrollLeft = scroll;
    panel.dataset.tab = current;
    body.replaceChildren();
    const look = life.look;
    const s = stats();
    hint.textContent = 'Kenyamanan ' + s.score + '/100 · Bonus istirahat +' + s.bonus + ' energi';
    switch (current) {
      case 'Warna': {
        const id = host.selected().id;
        if(partitionKind(id)) {
          const key=id+side;
          choices(dyes,look.sides?.[key]??0,i=>setSide(key,i),swatches);
          hint.textContent=host.valid() || 'Pilih sisi tembok untuk mengecat secara terpisah';
          break;
        }
        choices(
          dyes,
          look.colors[id] ?? 0,
          (i) => {
            const colors = { ...look.colors };
            if (i) colors[id] = i;
            else delete colors[id];
            apply({ colors });
          },
          swatches,
        );
        break;
      }
      case 'Tema':
        for (const { name, wall, floor, lamp } of themes)
          body.append(
            button(
              name,
              () => apply({ wall, floor, lamp }),
              look.wall === wall && look.floor === floor && look.lamp === lamp,
            ),
          );
        body.append(button('Asli', () => apply({ wall: 0, floor: 0, lamp: 0, sides:undefined,rooms:undefined })));
        break;
      case 'Dinding':
        const key=outer[outside];
        body.append(button('Cat · '+wallNames[outside]+' ▸',()=>{
          outside=(outside+1)%outer.length;
          render();
        }),button('Tarik tembok',()=>{hide();host.build('wall')}));
        hint.textContent='Ketuk Cat untuk memilih dinding. Pilih partisi di denah untuk mengecat tiap sisinya.';
        choices(paints, key ? look.sides?.[key]??0 : look.wall, (wall) => {
          if(key) setSide(key,wall);
          else apply({wall});
        }, [
          '#ddc9ab',
          '#ffefd7',
          '#afc5ac',
          '#d99778',
          '#a9c9d6',
          '#f6e7c9',
          '#e5c998',
        ]);
        break;
      case 'Lantai':
        body.append(button(roomOnly?'Per ruang ▸':'Seluruh rumah ▸',()=>{roomOnly=!roomOnly;render()}));
        hint.textContent=roomOnly?'Pilih motif lalu ketuk ruangan tertutup. Asli menghapus motif ruang.':'Ketuk Seluruh rumah untuk beralih ke satu ruang.';
        choices(floors, roomOnly ? -1 : look.floor, (floor) => {
          if(roomOnly) {hide();host.build(floor)}
          else apply({floor,rooms:undefined});
        }, [
          '#d8aa74',
          '#d8a46c',
          '#936142',
          '#e9e2d1',
          '#f5e1bd',
          '#b7ab99',
        ]);
        break;
      case 'Lampu':
        choices(lights, look.lamp, (lamp) => apply({ lamp }), ['#ffe2b0', '#ffb66b', '#fff6e5', '#efac83']);
        if (!room.lampEnabled)
          hint.textContent = 'Saklar sedang mati. Nyalakan lampu rumah untuk melihat cahayanya.';
        break;
      case 'Desain':
        designs();
        break;
      case 'Tantangan':
        for (const c of challenges) {
          const card = el('div');
          const done = life.awards.includes(c.id);
          card.append(
            el('strong', c.label),
            el('span', c.goal),
            el('b', done ? '✓ Selesai' : (c.done(s) ? '✓ Simpan · ' : '') + formatRp(c.amount)),
          );
          body.append(card);
        }
        hint.textContent += ' · Hadiah satu kali saat menyimpan.';
        break;
      case 'Album':
        for (const photo of life.album) {
          const pair = el('div');
          pair.append(el('strong', 'Hari ' + photo.day));
          for (const [caption, src] of [
            ['Sebelum', photo.before],
            ['Sesudah', photo.after],
          ]) {
            const fig = el('figure'),
              img = el('img');
            img.src = src;
            img.alt = caption;
            fig.append(img, el('figcaption', caption));
            pair.append(fig);
          }
          body.append(pair);
        }
        if (!life.album.length) body.append(el('span', 'Simpan perubahan dekor untuk membuat foto pertamamu.'));
        hint.textContent = 'Tiga renovasi terakhir · Geser untuk melihat foto sebelumnya.';
        break;
    }
  }
  function open(tab: Tab) {
    host.closePanels();
    host.finishLook();
    side='+';
    if(tab==='Warna' && partitionKind(host.selected().id)) host.showSide(host.selected().turn);
    panel.hidden = false;
    ui.classList.add('studio-open');
    switchTo(tab);
  }
  return {
    open,
    hide,
    get visible() {
      return !panel.hidden;
    },
    get slotChanged() {
      return slotChanged;
    },
  };
}

// Animasi lokal memakai loop editor yang sudah ada, tanpa timer atau RAF kedua.
export function placementEffect() {
  let current: THREE.Group | undefined,
    start = 0;
  function stop() {
    if (current) current.scale.y = 1;
    current = undefined;
  }
  return {
    start(p: Furniture) {
      stop();
      if (isReducedMotionActive()) return;
      current = p.root;
      start = performance.now();
    },
    stop,
    tick() {
      if (!current) return false;
      const t = (performance.now() - start) / 255;
      if (t >= 1) stop();
      else current.scale.y = 1 - 0.1 * Math.cos(t * Math.PI * 2.5) * (1 - t) ** 2;
      return true;
    },
  };
}

// Dua foto kecil per renovasi, sudut tetap agar perbedaannya mudah terlihat.
export function decorPhoto(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  room: OwnerRoomScene,
  center: THREE.Vector3,
  width: number,
  depth: number,
) {
  try {
    const span = Math.max(width * 0.66, depth * 0.48 + 1.6);
    const camera = new THREE.OrthographicCamera(-span, span, span * 0.85, -span * 0.85, 0.1, 80);
    camera.position.copy(center).add(new THREE.Vector3(5, 17, 20));
    camera.lookAt(center);
    room.setDecorView(1, 1);
    const c = document.createElement('canvas');
    c.width = 272;
    c.height = 232;
    const ctx = c.getContext('2d');
    if (!ctx) return '';
    const source = renderer.domElement;
    const aspect = source.width / Math.max(1, source.height);
    camera.right = span * 0.85 * aspect;
    camera.left = -camera.right;
    if (camera.right < span) {
      camera.top = span / aspect;
      camera.bottom = -camera.top;
      camera.left = -span;
      camera.right = span;
    }
    camera.updateProjectionMatrix();
    renderer.render(scene, camera);
    const scale = Math.max(c.width / source.width, c.height / source.height);
    const w = source.width * scale,
      h = source.height * scale;
    ctx.drawImage(source, (c.width - w) / 2, (c.height - h) / 2, w, h);
    const jpeg = c.toDataURL('image/jpeg', 0.64);
    return jpeg.length <= 24000 ? jpeg : '';
  } catch {
    return '';
  }
}
