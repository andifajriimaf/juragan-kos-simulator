import { floorPlan } from '../game/core/ownerFloorPlan.ts';
import { OWNER_FURNITURE_CATALOG as products,OWNER_FURNITURE_LIMIT } from '../game/core/ownerFurniture.ts';
import { album,bulbs,finishes,isLamp,stylePatch,type Gift } from '../game/core/ownerCollections.ts';
import { contest,prizeStatus } from '../game/core/decorFestival.ts';
import { motifs } from '../game/core/ownerPaintCatalog.ts';
import { buyPaint, wholeRoom } from '../game/core/ownerPaint.ts';
import { paintTile } from '../world/ownerPaintTile';
import * as THREE from 'three';
import {
  challenges,
  designError,
  readLook,
  roomStats,
  type HomeState,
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
  compare():readonly [string,string];
  beforeChange(): void;
  update(restored: boolean): void;
  valid(): string;
  closePanels(): void;
  finishLook(): void;
  build(action:'wall'|number):void;
  wallet: HomeState;
  tenantName?:string;
  portraits?:import('../game/core/studioDesign.ts').Portrait[];
  purchased(name:string,amount:number):void;
  preview(look:HomeLook):void;
}
const tabs = ['Tema', 'Material', 'Dinding', 'Lantai', 'Lampu', 'Ruangan', 'Koleksi', 'Tantangan', 'Desain', 'Album', 'Bandingkan'] as const;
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
  let copy:Parameters<typeof stylePatch>[2]|undefined;
  const pending=new Set<Gift>();
  let entered=false;
  let roomOnly=false;
  let previewId:number|undefined;
  function clearPreview() {
    if(previewId!==undefined) host.preview(life.look);
    previewId=undefined;
  }
  function wallPicker() {
    const look=life.look;
    const owned=(id:number)=>!id || !!life.ownedPaint?.includes(id);
    const show=(id:number)=>{
      previewId=id;
      host.preview(wholeRoom(look,id));
      render();
    };
    if(previewId!==undefined) {
      const id=previewId, motif=motifs.find(m=>m.id===id);
      const price=owned(id)?0:motif?.price??0;
      const confirm=button(price?'Beli & pakai · '+formatRp(price):'Pakai di seluruh rumah',()=>{
        if(price && motif) {
          const result=buyPaint(host.wallet,id);
          if(!result.ok){hint.textContent=result.reason;return}
          life.ownedPaint=host.wallet.ownerLife?.ownedPaint;
          if(result.amount) host.purchased(motif.name,result.amount);
        }
        previewId=undefined;
        apply({...wholeRoom(look,id),sides:undefined});
        hint.textContent='Semua dinding dan partisi diperbarui. Simpan dekor untuk menetapkan tampilan.';
      });
      confirm.disabled=host.wallet.money<price;
      confirm.className='hs-paint-confirm';
      body.append(el('strong',motif?.name??'Asli'),button('Batal',()=>{clearPreview();render()}),confirm);
      hint.textContent=confirm.disabled?'Saldo belum cukup · '+formatRp(host.wallet.money):
        price?'Saldo '+formatRp(host.wallet.money)+' · Beli sekali, pakai ulang gratis meski dekor dibatalkan.':
        'Pratinjau semua dinding dan kedua sisi partisi.';
      return;
    }
    hint.textContent='Ketuk motif untuk pratinjau seluruh rumah, termasuk kedua sisi partisi.';
    for(const m of motifs) {
      const active=look.wall===m.id;
      const b=button('',()=>show(m.id),active);
      b.className='hs-paint';
      b.dataset.paint=String(m.id);
      const sample=paintTile(m.id,128);
      sample.setAttribute('aria-hidden','true');
      b.append(sample,el('strong',m.name),el('span',active?'Terpasang':owned(m.id)?'Dimiliki':formatRp(m.price)));
      body.append(b);
    }
    body.append(button('Asli',()=>show(0),!look.wall&&!look.sides));
  }
  let current: Tab = 'Tema',
    slotChanged = false,
    replace = -1;
  function stats() {
    return roomStats(layout.snapshot(), life.look, layout.inventory);
  }
  function hide() {
    clearPreview();
    panel.hidden = true;
    ui.classList.remove('studio-open');
    replace = -1;
  }
  let history:OwnerLife['album'][number]|undefined;
  function switchTo(tab: Tab,photo?:OwnerLife['album'][number]) {
    history=photo;
    clearPreview();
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
  let part=-1;
  function render() {
    const scroll = nav.scrollLeft;
    nav.replaceChildren();
    if (current === 'Warna') {
      const item=host.selected(), kind=partitionKind(item.id);
      if(kind) {
        if(kind==='window' && previewId===undefined) {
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
        nav.append(el('strong','Cat seluruh rumah'));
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
          wallPicker();
          break;
        }
        ['Semua','Kayu','Kain','Rangka'].forEach((label,i)=>nav.append(button(label,()=>{part=i-1;render()},part===i-1)));
        const available=dyes.map((name,i)=>i===7&&!life.awards.includes('kitchenSet')||i===8&&!life.awards.includes('spa')?'🔒 '+name:name);
        choices(
          available,
          part<0 ? look.colors[id] ?? 0 : look.parts?.[id]?.[part] ?? 0,
          (i) => {
            if(available[i]!==dyes[i]) {hint.textContent='Selesaikan tantangan '+(i===7?'Dapur impian':'Spa di rumah');return}
            const parts={...look.parts};
            if(part>=0){
              const tones=[...(parts[id]??[0,0,0])];
              tones[part]=i;
              parts[id]=tones;
              apply({parts});
              return;
            }
            delete parts[id];
            const colors = { ...look.colors };
            if (i) colors[id] = i;
            else delete colors[id];
            apply({ colors,parts });
          },
          swatches,
        );
        break;
      }
      case 'Material': {
        const piece=host.selected();
        if(piece.sku==='snapshot'){
          hint.textContent='Pilih potret ilustrasi untuk bingkai.';
          for(const portrait of host.portraits??[])body.append(button(portrait.name,()=>apply({photos:{...look.photos,[piece.id]:portrait}}),look.photos?.[piece.id]?.name===portrait.name));
          break;
        }
        if(['bed','queenBed','sofa','loungeSeat'].includes(piece.sku??piece.id)){
          choices(['Tanpa aksen','Bantal sage','Duo batik','Rajut madu'],look.fabric?.[piece.id]??0,
            n=>apply({fabric:{...look.fabric,[piece.id]:n}}));
        }
        const item=host.selected(),id=item.id;
        if(partitionKind(id)){hint.textContent='Pilih perabot untuk mengganti bahan.';break}
        hint.textContent='Bahan · '+furnitureLabel(item)+' · Salin mencakup warna dan bahan.';
        body.append(button('Salin gaya',()=>{
          copy={tone:look.colors[id]??0,parts:[...look.parts?.[id]??[]],finish:look.materials?.[id]??0};
          render();hint.textContent='Gaya disalin. Pilih perabot lain lalu buka Material → Tempel gaya.';
        }));
        if(copy)body.append(button('Tempel gaya',()=>apply(stylePatch(look,id,copy!))));
        choices(finishes,look.materials?.[id]??0,finish=>apply({materials:{...look.materials,[id]:finish}}),
          ['#fff6e4','#a8683e','#deb376','#935773','#bcc4c6','#e3d9ba']);
        break;
      }
      case 'Ruangan': {
        const plan=floorPlan(layout.house,layout.partitions);
        for(let i=1;i<=plan.count;i++){
          const tile=plan.rects.find(r=>r.room===i);
          if(!tile)continue;
          const card=el('div'),input=el('input');
          input.maxLength=28;
          input.value=look.names?.find(n=>plan.at(n.x,n.z)===i)?.name??'';
          input.placeholder='Ruang '+i;
          input.setAttribute('aria-label','Nama ruang '+i);
          const piece=layout.items.find(p=>plan.at(p.x,p.z)===i);
          card.append(el('strong',input.placeholder+(piece?' · '+furnitureLabel(piece):'')),input,
            button('Terapkan',()=>{
              const names=(look.names??[]).filter(n=>plan.at(n.x,n.z)!==i);
              if(input.value.trim())names.push({x:(tile.left+tile.right)/2,z:(tile.front+tile.back)/2,name:input.value.trim()});
              apply({names:names.slice(-64)});
            }));
          body.append(card);
        }
        hint.textContent='Sekat tertutup membagi ruangan. Kosongkan nama untuk menghapusnya.';
        break;
      }
      case 'Koleksi': {
        const data=album(host.wallet,layout.snapshot(),host.day);
        const gift=(id:Gift,card:HTMLElement)=>{
          if(life.gifts?.includes(id)){card.append(el('b','✓ Hadiah diterima'));return}
          if(!data[id]){card.append(el('b','Hadiah · '+products[id].name));return}
          card.append(button(pending.has(id)?'✓ Ambil saat simpan':'Ambil '+products[id].name,()=>{
            if(pending.has(id))pending.delete(id);
            else if(layout.inventory.items.length+pending.size>=OWNER_FURNITURE_LIMIT){
              hint.textContent='Kosongkan satu slot gudang dulu.';return;
            }else pending.add(id);
            render();
          },pending.has(id)));
        };
        const task=el('div');
        task.append(el('strong',host.tenantName?'Pesanan '+host.tenantName:'Pesanan penghuni'));
        if(host.tenantName){
          task.append(el('span','Pasang di rumah · '+data.request.name+' · minggu '+Math.ceil(host.day/7)),
            el('span',data.request.items.map(id=>(data.installed.has(id)?'✓ ':'○ ')+products[id].name).join(' · ')));
          gift('coralLamp',task);
        }else task.append(el('span','Pesanan muncul setelah kamar kos terisi.'));
        body.append(task);
        for(const c of data.collections){
          const card=el('div');
          card.append(el('strong',c.name),el('span',c.items.map(id=>(data.owned.has(id)?'✓ ':'○ ')+products[id].name).join(' · ')));
          if(c.complete||!data.jadePot)gift('jadePot',card);
          body.append(card);
        }
        hint.textContent='Lengkapi satu tema dan pesanan penghuni. Tiap hadiah bisa diambil sekali. Coba di Toko → Showroom.';
        break;
      }
      case 'Tema':
        hint.textContent='Tema mengatur lantai dan lampu. Pilih motif cat di Dinding.';
        for (const { name, floor, lamp } of themes)
          body.append(
            button(
              name,
              () => apply({ floor, lamp }),
              look.floor === floor && look.lamp === lamp,
            ),
          );
        body.append(button('Asli', () => apply({ floor: 0, lamp: 0, rooms:undefined })));
        break;
      case 'Dinding':
        if(previewId===undefined) body.append(button('Tarik tembok',()=>{hide();host.build('wall')}));
        wallPicker();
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
          '#b7ab99','#eee9df','#a37658','#d9c58d',
        ]);
        break;
      case 'Lampu': {
        const {id,sku}=host.selected();
        body.append(button(look.automatic?'Otomatis malam ✓':'Otomatis malam',()=>apply({automatic:!look.automatic}),!!look.automatic));
        const fixtures=layout.items.filter(item=>isLamp(item.sku));
        if(fixtures.length){
          const mood=(tone:number,power:number,lamp:number)=>{
            const lamps={...look.lamps};
            for(const light of fixtures)lamps[light.id]=[tone,power];
            apply({lamp,lamps});
          };
          body.append(button('Senja hangat',()=>mood(1,1,3)),button('Malam tenang',()=>mood(4,1,3)));
          for(const [i,light] of fixtures.entries()){
            const [tone,level]=look.lamps?.[light.id]??[0,2];
            body.append(button((i+1)+'. '+furnitureLabel(light)+(level?' · Nyala':' · Mati'),()=>{
              apply({lamps:{...look.lamps,[light.id]:[tone,level?0:2]}});
            },level>0));
          }
        }
        if(isLamp(sku)){
          const [tone,power]=look.lamps?.[id]??[0,2];
          const set=(color:number,level:number)=>apply({lamps:{...look.lamps,[id]:[color,level]}});
          choices(bulbs,tone,i=>set(i,power));
          choices(['Mati','Redup','Normal','Terang'],power,i=>set(tone,i));
          hint.textContent='Pendar · '+furnitureLabel(host.selected())+' · '+(look.automatic?'Aktif pukul 17.00–06.30':'Manual');
        }else hint.textContent='Pilih lampu dekor untuk mengatur warna dan terang. Mode malam mengikuti jam game.';
        body.append(button(look.openCurtains?'Tutup gorden':'Buka gorden',()=>apply({openCurtains:!look.openCurtains})));
        choices(['Jendela asli','Kisi jati','Kisi putih','Jalusi madu'],look.windowFrame??0,windowFrame=>apply({windowFrame}));
        body.append(button(room.lampEnabled?'Matikan lampu':'Nyalakan lampu',()=>{room.toggleLamp();host.update(false);render()}));
        choices(lights, look.lamp, (lamp) => apply({ lamp }), ['#ffe2b0', '#ffb66b', '#fff6e5', '#efac83']);
        if (!room.lampEnabled)
          hint.textContent = 'Saklar sedang mati. Nyalakan lampu rumah untuk melihat cahayanya.';
        break;
      }
      case 'Desain':
        designs();
        break;
      case 'Tantangan': {
        const result=contest(host.day,s);
        const podium=el('div');
        podium.className='hs-contest';
        const prize=prizeStatus(host.wallet,life,result);
        podium.append(el('strong','Lomba minggu '+result.week+' · '+result.theme),
          el('span','Kamu '+result.points+' · Bu Sari '+result.rivals[0]+' · Pak Dedi '+result.rivals[1]),
          el('span','Peringkat '+result.rank+' · '+(result.match?'✓ Bonus tema +20':'Tema cocok +20')+' · sampai hari '+result.week*7),
          prize ? el('b',prize) : button(entered?'✓ Ikut saat simpan':'Ikut lomba',()=>{
            entered=!entered;
            render();
          },entered));
        const corners=el('div');
        corners.append(el('strong','Tata ruang +'+s.corners.length*4),
          el('span',s.corners.join(' · ')||'Dekatkan kursi ke meja atau nakas ke kasur.'),
          el('b','+4 per pasangan berbeda'));
        body.append(podium,corners);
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
        hint.textContent += ' · Ikut lalu simpan untuk meraih Bangku Teratai Emas minggu ini.';
        break;
      }
      case 'Bandingkan': {
        const [before,after]=history?[history.before,history.after]:host.compare();
        if(!before || !after){
          hint.textContent='Foto belum tersedia. Coba buka ulang editor.';
          break;
        }
        const pane=el('div');
        pane.className='hs-compare';
        const image=el('img'), old=el('img'), slider=el('input');
        image.src=after; image.alt='Sesudah';
        old.src=before; old.alt='Sebelum';
        slider.type='range';
        slider.setAttribute('aria-label','Batas sebelum dan sesudah');
        slider.value='50';
        const slide=()=>{old.style.clipPath='inset(0 '+(100-Number(slider.value))+'% 0 0)'};
        slider.oninput=slide;
        slide();
        pane.append(image,old,slider);
        body.append(pane);
        hint.textContent=history?'Renovasi hari '+history.day+' · Geser untuk melihat perubahan':'Sebelum di kiri · Geser untuk membandingkan dengan dekor sekarang';
        break;
      }
      case 'Album':
        body.append(button('Bandingkan sekarang',()=>switchTo('Bandingkan')));
        for (const photo of life.album) {
          const pair = el('div');
          pair.append(button('Bandingkan hari '+photo.day,()=>switchTo('Bandingkan',photo)));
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
    pending,
    get entered(){return entered},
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
