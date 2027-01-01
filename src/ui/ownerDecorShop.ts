import { matches } from '../game/core/studioDesign.ts';
import { inspectModel } from './modelThumbnail';
import { roomSku } from '../game/core/ownerRoomProducts.ts';
import { isRoomSku,isWeekly } from '../game/core/ownerFurniture.ts';
import { PARTITIONS, PARTITION_KINDS, type PartitionKind } from '../game/core/ownerPartitions.ts';
import { openBox,boxPrice,mystery,showcases } from '../game/core/ownerCollections.ts';
import { kits, matchesProduct } from '../game/core/decorFestival.ts';
import { ROOM_MENUS, weeklyItem, seasonalItems, isSpecial } from '../game/core/ownerFurniture.ts';
import type { HomeState } from '../game/core/ownerLife.ts';
import { formatRp } from '../data/data.ts';
import {
  OWNER_FURNITURE_CATALOG as products, OWNER_FURNITURE_LIMIT, buyOwnerFurniture,
  resalePrice, sellOwnerFurniture, type FurnitureSku, type OwnedFurniture,
} from '../game/core/ownerFurniture.ts';
import type { OwnerLayout } from '../world/ownerLayout';
import { bindDecorSwipe, decorThumbnail } from './ownerDecorCatalog';
import './ownerDecorShop.css';

export interface DecorShopHost {
  wallet: HomeState;
  tenantName?:string;
  portraits?:import('../game/core/studioDesign.ts').Portrait[];
  collectionPrize?(name:string):void;
  prize?():void;
  reward?(amount:number):void;
  paintBought?(name:string,amount:number):void;
  traded(label: string, amount: number, installing?: boolean): void;
  hasTenant?:boolean;
  startInShop: boolean;
}

const featured: FurnitureSku[] = ['nightstand', 'beanbag', 'plant', 'desk_lamp', 'bookshelf'];
const skus = featured.concat((Object.keys(products) as FurnitureSku[]).filter(id => !featured.includes(id) && !isSpecial(id)));
const mounts = { ceiling:'Plafon', floor: 'Lantai', surface: 'Meja, nakas atau rak', window: 'Jendela', wall: 'Dinding' };
const bundles:Partial<Record<string,FurnitureSku[]>>={
  Japandi:['bench','coffeeTable','miniPot','linen'],
  Scandinavian:['sofa','writingDesk','vase','bedLight'],
  Beranda:['porchSeat','gardenLight','palm'],
  Tropical:['armchair','teaTable','palm','pendant'],
  'Modern Luxury':['queenBed','tv','vanity','wallLight'],
  Vintage:['dresser','nightstand','radio','rug'],
};
const categories = ['Semua', 'Furnitur', 'Dekorasi', 'Elektronik', 'Dinding'];
const price = (n: number) => formatRp(n).replace('Rp ', 'Rp');

function element<K extends keyof HTMLElementTagNameMap>(tag: K, style: string, text = '') {
  const node = document.createElement(tag);
  node.className = style;
  node.textContent = text;
  return node;
}
function button(style: string, label: string, click: () => void) {
  const node = element('button', style, label);
  node.type = 'button';
  node.onclick = click;
  return node;
}

// The tray and featured product both sample the existing offline atlas.
export function createDecorShop(ui: HTMLElement, layout: OwnerLayout, host: DecorShopHost,
  studioMenu:(body:HTMLElement,done:()=>void)=>void,
  assets:import('../world/ownerRoomAssets').OwnerRoomAssets|undefined,
  signal: AbortSignal, favorites: FurnitureSku[], prepare: (list: FurnitureSku[], current: () => boolean) => Promise<string>,
  install: (item: OwnedFurniture) => void, changed: () => void, addPanel: (kind: PartitionKind) => void) {
  const { wallet } = host;
  const overlay=element('div','ds-view');
  overlay.hidden=true;
  let dispose:(()=>void)|undefined;
  function dismiss(){
    dispose?.();dispose=undefined;
    overlay.hidden=true;overlay.replaceChildren();
  }
  signal.addEventListener('abort',dismiss,{once:true});
  async function inspect(id:FurnitureSku){
    const token=++version;
    if(!isRoomSku(id)&&!roomSku(id)&&!isWeekly(id)){
      if(!assets)return;
      await assets.ensure(id);
      if(!assets.has(id)){message.textContent='Model belum tersedia.';return}
    }
    if(token!==version||signal.aborted)return;
    dismiss();
    const model=element('div','ds-viewer');
    overlay.append(element('strong','',products[id].name),model,button('','Tutup 3D',dismiss));
    overlay.hidden=false;
    dispose=inspectModel(model,id,assets);
  }
  const panel = element('section', 'decor-shop');
  panel.setAttribute('aria-label', 'Toko Furnitur');
  const balance = element('strong', 'ds-balance');
  const detail = element('div', 'ds-detail');
  const message = element('div', 'ds-message');
  message.setAttribute('role', 'status');
  const tabs = element('div', 'ds-tabs');
  const strip = element('div', 'ds-strip');
  const sliding = bindDecorSwipe(strip);
  const slidingTabs = bindDecorSwipe(tabs);
  const back = button('ds-back', '‹  Toko Furnitur', close);
  back.setAttribute('aria-label', 'Kembali ke dekor');
  const cart:FurnitureSku[]=[];
  const favorite=button('','♡ Favorit',()=>{
    const index=favorites.indexOf(sku);
    if(index<0) favorites.push(sku); else favorites.splice(index,1);
    render();
    message.textContent='Ketuk Simpan di editor untuk menyimpan favorit.';
  });
  const add=button('','＋ Keranjang',()=>{
    if(category==='Keranjang') cart.splice(cart.indexOf(sku),1);
    else if(cart.length<OWNER_FURNITURE_LIMIT) cart.push(sku);
    render();
    message.textContent='Keranjang · '+cart.length+' barang · '+price(total());
  });
  const total=()=>cart.reduce((sum,id)=>sum+products[id].price,0);
  const tryAll=button('ds-primary','Coba semua',()=>void tryProduct([...cart]));
  const header = element('div', 'ds-header');
  const search=element('input','');
  search.type='search';
  search.placeholder='Cari perabot';
  search.setAttribute('aria-label','Cari perabot');
  const limit=element('select','');
  limit.setAttribute('aria-label','Batas harga');
  for(const [label,value] of [['Semua harga',''],['≤ Rp100rb','100000'],['≤ Rp250rb','250000'],['≤ Rp500rb','500000'],['Sesuai saldo','wallet']])
    limit.add(new Option(label,value));
  search.oninput=limit.onchange=()=>render(true);
  const filters=element('div','ds-header ds-filters');
  const toggle=button('', 'Cari',()=>{
    filters.hidden=!filters.hidden;
    header.hidden=!filters.hidden;
    if(!filters.hidden)search.focus();
  });
  filters.append(search,limit,button('','Reset',()=>{
    search.value=limit.value='';render(true);
  }),button('ds-primary','Selesai',()=>toggle.click()));
  const kit=button('ds-primary','Coba paket',()=>void tryProduct([...(kits[category]??(category==='Beranda'?bundles.Beranda:undefined)??[])]));
  header.append(back,toggle,kit,favorite,add,tryAll,balance);
  const tray = element('div', 'ds-tray');
  tray.append(tabs, strip);
  panel.append(header, filters, detail, message, tray,overlay);
  filters.hidden=true;
  panel.hidden = true;
  ui.append(panel);
  let category = 'Semua', sku: FurnitureSku = 'beanbag';
  let stock: OwnedFurniture | undefined;
  let version = 0;
  function close() {
    dismiss();
    filters.hidden=true;header.hidden=false;
    version++;
    panel.hidden = true;
    ui.classList.remove('decor-shopping');
  }
  function trade(item: OwnedFurniture | undefined) {
    const result = item ? sellOwnerFurniture(wallet, item.id) : buyOwnerFurniture(wallet, sku);
    if (!result.ok) { message.textContent = result.reason; return; }
    changed();
    host.traded(result.name, item ? result.amount : -result.amount);
    render();
    message.textContent = (item ? 'Terjual · ' : 'Masuk gudang · ') + result.name;
  }
  function confirmTrade(item?: OwnedFurniture) {
    version++;
    message.textContent = '';
    const p = products[sku];
    detail.replaceChildren(decorThumbnail('sku/' + sku),
      element('strong', '', (item ? 'Jual ' : 'Beli ') + p.name + '?'),
      element('span', '', item ? 'Harga jual 50% · ' + price(resalePrice(sku)) : 'Masuk gudang · ' + price(p.price)),
      button('ds-primary', item ? 'Ya, jual' : 'Ya, beli', () => trade(item)),
      button('', 'Batal', showProduct));
  }
  async function tryProduct(list: FurnitureSku[]=[sku]) {
    const request = ++version;
    message.textContent = 'Menyiapkan ' + (list.length>1 ? list.length+' perabot' : products[sku].name) + '…';
    const error = await prepare(list, () => request === version && !signal.aborted);
    if (request !== version || signal.aborted) return;
    if (error) message.textContent = error;
    else close();
  }
  function showProduct() {
    version++;
    message.textContent = '';
    const p = products[sku], item = stock;
    favorite.textContent=favorites.includes(sku)?'♥ Favorit':'♡ Favorit';
    favorite.hidden=!!item||isSpecial(sku);
    add.hidden=!!item||isSpecial(sku);
    add.textContent=category==='Keranjang'?'− Hapus':'＋ Keranjang';
    tryAll.textContent='Coba semua ('+cart.length+')';
    const count = layout.inventory.items.filter(i => i.sku === sku).length;
    const size = Math.round(p.width * 100) + ' × ' + Math.round(p.depth * 100) + ' cm';
    const action = button('ds-primary', item ? 'Pasang' : 'Coba di kamar', () => {
      if (item) { close(); install(item); }
      else void tryProduct();
    });
    const secondary = button('', item ? 'Jual' : 'Beli ke gudang', () => confirmTrade(item));
    const full = layout.inventory.items.length >= OWNER_FURNITURE_LIMIT;
    secondary.hidden=category==='Sandbox';
    secondary.disabled = item ? !!wallet.ownerDecor?.[item.id] : full || p.price > wallet.money;
    if (item && secondary.disabled) message.textContent = 'Simpan dekor dulu sebelum menjual barang ini.';
    else if (!item && secondary.disabled) message.textContent = full ? 'Kapasitas furnitur penuh.' : 'Saldo belum cukup.';
    const thumb=button('ds-spin','',()=>void inspect(sku));
    thumb.setAttribute('aria-label','Lihat model 3D');
    thumb.append(decorThumbnail('sku/'+sku),element('b','','↻ 3D'));
    detail.replaceChildren(thumb, element('strong', '', p.name),
      element('span', '', size + ' · ' + mounts[p.mount]),
      element('b', '', price(p.price) + '  ·  Punya ' + count), action, secondary);
    const pair=matches(sku);
    if(!item && pair.length){
      const suggest=button('ds-pair','Pasangan',()=>{
        dismiss();overlay.hidden=false;
        overlay.append(element('strong','','Cocok dengan '+p.name));
        for(const id of pair)overlay.append(button('',products[id].name+' · '+price(products[id].price),()=>{
          dismiss();category='Semua';sku=id;search.value=limit.value='';render(true);
          strip.querySelector('[aria-pressed=true]')?.scrollIntoView({block:'nearest',inline:'center'});
        }));
        overlay.append(button('','Tutup',dismiss));
      });
      detail.querySelector('b:not(.ds-spin b)')?.append(suggest);
    }
    for (const card of strip.children) card.setAttribute('aria-pressed',
      String(card.getAttribute('data-product') === (item?.id ?? sku)));
  }
  function specials(){
    favorite.hidden=add.hidden=kit.hidden=toggle.hidden=true;
    detail.replaceChildren();
    if(category==='Showroom'){
      const preview=(name:string,items:FurnitureSku[])=>{
        detail.replaceChildren(element('strong','',name),
          element('span','',items.map(id=>products[id].name).join(' · ')),
          element('b','',price(items.reduce((n,id)=>n+products[id].price,0))),
          button('ds-primary','Coba ruangan',()=>void tryProduct([...items])));
      };
      for(const [name,items] of Object.entries(showcases)){
        const tile=button('ds-card','',()=>preview(name,items));
        tile.append(decorThumbnail('sku/'+items[1]),element('strong','',name));
        strip.append(tile);
      }
      const [name,items]=Object.entries(showcases)[0];
      preview(name,items);
    }else{
      for(const id of mystery){
        const card=element('div','ds-card');
        card.append(decorThumbnail('sku/'+id),element('span','',products[id].name));
        strip.append(card);
      }
      const purchase=button('ds-primary','Beli kotak',()=>{
        detail.replaceChildren(element('strong','','Buka satu kotak?'),element('span','',price(boxPrice)),
          button('ds-primary','Konfirmasi',()=>{
            const result=openBox(wallet);
            if(result.ok){changed();host.traded('Kotak misteri',-result.amount)}
            render();message.textContent=result.ok?result.name+' masuk gudang':result.reason;
          }),button('','Batal',()=>render()));
      });
      detail.append(element('strong','','Kotak misteri'),element('span','','1 dari 6 barang · peluang sama · bisa duplikat'),
        element('b','',price(boxPrice)+' uang game'),purchase);
    }
  }
  function render(reset = false) {
    version++;
    const offset = reset ? 0 : strip.scrollLeft;
    const stored = category === 'Gudang';
    const weekly = category==='Minggu ini';
    const list=category==='Favorit'?favorites:category==='Keranjang'?[...new Set(cart)]:bundles[category];
    tryAll.hidden=!cart.length;
    const active=!!(search.value.trim()||limit.value);
    toggle.textContent=active?'Cari ✓':'Cari';
    const ceiling=limit.value==='wallet'?wallet.money:Number(limit.value||Infinity);
    const pack=kits[category]??(category==='Beranda'?bundles.Beranda:undefined);
    kit.hidden=!pack||active;
    if(pack)kit.textContent='Coba paket · '+price(pack.reduce((n,key)=>n+products[key].price,0));
    const all: readonly (FurnitureSku|OwnedFurniture)[] = category==='Sandbox'?(Object.keys(products) as FurnitureSku[]):category==='Musiman'?seasonalItems(wallet.day):list ?? (stored ? layout.warehouse : weekly ? [weeklyItem(wallet.day)] : ROOM_MENUS[category] ?? skus.filter(id => category === 'Semua' || products[id].category === category || (category==='Elektronik' && (id==='refrigerator'||id==='consoleTV')) || (category==='Furnitur' && ['Dapur','Ruang keluarga','Kamar tidur','Kamar mandi'].includes(products[id].category) && id!=='refrigerator' && id!=='consoleTV')));
    const options=all.filter(entry=>matchesProduct(typeof entry==='string'?entry:entry.sku,search.value,ceiling));
    balance.textContent = price(wallet.money);
    balance.title = 'Furnitur ' + layout.inventory.items.length + '/' + OWNER_FURNITURE_LIMIT;
    message.textContent = '';
    more.value=categories.includes(category)?'':category;
    for (const tab of tabs.querySelectorAll('button')) tab.setAttribute('aria-pressed', String(tab.textContent === category));
    strip.replaceChildren();
    toggle.hidden=false;
    if(category==='Studio'){
      filters.hidden=true;header.hidden=false;favorite.hidden=add.hidden=kit.hidden=toggle.hidden=true;
      detail.replaceChildren(element('strong','','Preset grup & pencapaian'));
      studioMenu(strip,close);
      return;
    }
    if(category==='Showroom'||category==='Misteri'){
      filters.hidden=true;header.hidden=false;
      return specials();
    }
    if (category === 'Dinding' && !active) {
      for (const kind of PARTITION_KINDS) {
        const tile = button('ds-card','',() => {
          if (sliding()) return;
          close();
          addPanel(kind);
        });
        tile.append(decorThumbnail('room/partition-'+kind+'-1'),
          element('span','',PARTITIONS[kind].label),element('b','','Pasang gratis'));
        strip.append(tile);
      }
    }
    if(category==='Musiman') strip.append(element('span','ds-week','Berganti hari ke-'+(Math.floor(((wallet.day||1)-1)/14)*14+15)+' · Koleksi yang dibeli tetap milikmu.'));
    if(weekly) {
      const note=element('span','ds-week','Edisi terbatas · Berganti hari ke-'+(Math.floor(((wallet.day||1)-1)/7)*7+8));
      strip.append(note);
    }
    if (!options.length) {
      favorite.hidden=add.hidden=true;
      detail.replaceChildren(element('strong', '', active?'Tidak ada hasil di '+category:category+' masih kosong'));
      return;
    }
    const first = options[0];
    if (typeof first !== 'string') {
      stock = layout.warehouse.find(i => i.id === stock?.id && options.includes(i)) ?? first;
      sku = stock.sku;
    } else {
      stock = undefined;
      if (!options.some(option=>option===sku)) sku = first;
    }
    for (const option of options) {
      const item = typeof option === 'string' ? undefined : option;
      const id = typeof option === 'string' ? option : option.sku;
      const p = products[id];
      const card = button('ds-card', '', () => {
        if (sliding()) return;
        sku = id;
        stock = item;
        showProduct();
      });
      card.dataset.product = item?.id ?? id;
      card.append(decorThumbnail('sku/' + id), element('span', '', p.name+(category==='Keranjang'?' ×'+cart.filter(k=>k===id).length:'')),
        element('b', '', item ? '#' + item.id.slice(6) : price(p.price)));
      strip.append(card);
    }
    strip.scrollLeft = offset;
    showProduct();
    if(category==='Sandbox')message.textContent='Coba gratis · Tambahkan barang melalui ＋ Sandbox · Bayar setelah konfirmasi';
    if(category==='Keranjang') message.textContent='Total '+price(total())+' · Coba semua sebelum bayar';
  }
  for (const label of categories) tabs.append(button('', label, () => {
    if (slidingTabs()) return;
    category = label;
    render(true);
  }));
  const more = element('select','ds-more');
  more.setAttribute('aria-label','Kategori lainnya');
  more.append(new Option('Lainnya',''));
  for (const [title, labels] of [
    ['Barang saya',['Sandbox','Favorit','Keranjang','Gudang','Studio']],
    ['Ruangan',Object.keys(ROOM_MENUS)],
    ['Gaya',Object.keys(bundles)],
    ['Koleksi',['Showroom','Misteri','Musiman','Minggu ini']],
  ] as const) {
    const group = document.createElement('optgroup');
    group.label = title;
    for (const label of labels) group.append(new Option(label,label));
    more.append(group);
  }
  more.onchange=()=>{category=more.value || 'Semua'; render(true)};
  tabs.append(more);
  return {
    open() {
      ui.classList.add('decor-shopping');
      panel.hidden = false;
      render();
    },
    duplicate(id:FurnitureSku) {
      search.value=limit.value=''; category='Semua'; sku=id;
      ui.classList.add('decor-shopping');panel.hidden=false;render(true);void tryProduct();
    },
    close, panel,back(){if(!overlay.hidden)dismiss();else close()},
  };
}
