import type { Layout } from './ownerDecor.ts';
import type { HomeLook } from './ownerLife.ts';
import type { OwnedFurniture } from './ownerFurniture.ts';

export const remarks={
  garden:'Ada tanaman baru! Rasanya seperti duduk di teras setelah hujan.',
  coffee:'Wah, ada sudut kopi baru! Besok aku bawa kue buat teman ngopi, ya.',
  game:'Meja mainnya makin lengkap. Boleh coba satu ronde?',
  festival:'Karpetnya bikin suasana hari raya terasa sampai ke sini!',
  photo:'Aku suka bingkai barunya. Jadi ada cerita di dinding ini.',
  soft:'Bantal dan kain barunya bikin aku ingin rebahan sebentar.',
  light:'Cahaya di sini berubah, ya? Jadi ingin duduk lebih lama.',
  wall:'Motif dinding yang baru bikin ruangan ini terasa beda dari pintu masuk.',
  move:'Tata letaknya berubah, ya? Rasanya seperti mampir ke rumah baru.',
  new:'Ada perabot baru! Jadi dapat ide buat menata kamar kosku juga.',
  finish:'Warna dan bahannya makin serasi. Aku suka pilihanmu!',
};
export type Change=keyof typeof remarks;
export function decorChange(before:Layout,after:Layout,old:HomeLook,look:HomeLook,items:readonly OwnedFurniture[]):Change|undefined{
  const added=items.filter(p=>after[p.id]&&!before[p.id]).map(p=>p.sku);
  for(const sku of added){
    if(['brewer','coffeeRack','cups','cookies'].includes(sku))return 'coffee';
    if(['monitor','keys','pad','ergo'].includes(sku))return 'game';
    if(['plant','monstera','ivy','cactus','palm','bonsai','orchid'].includes(sku))return 'garden';
    if(['pineMat','ketupatMat','crescentMat','fireworkMat'].includes(sku))return 'festival';
    if(sku==='snapshot')return 'photo';
  }
  const changed=(key:keyof HomeLook)=>JSON.stringify(old[key])!==JSON.stringify(look[key]);
  if(changed('photos'))return 'photo';
  if(changed('fabric'))return 'soft';
  if(changed('lamps')||changed('lamp')||changed('automatic'))return 'light';
  if(changed('wall')||changed('sides'))return 'wall';
  if(added.length)return 'new';
  if(JSON.stringify(before)!==JSON.stringify(after))return 'move';
  if(JSON.stringify(old)!==JSON.stringify(look))return 'finish';
}
