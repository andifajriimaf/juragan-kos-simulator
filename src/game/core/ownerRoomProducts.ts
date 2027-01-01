import type { FurnitureMount } from './ownerFurniture.ts';

function item(name:string,category:string,price:number,width:number,depth:number,height:number,
  mount:FurnitureMount='floor',top?:number) {
  return {name,category,price,width,depth,height,mount,top,solid:mount==='floor',flat:false};
}

export const roomProducts={
  shower:item('Shower teraso','Kamar mandi',345000,.9,.9,2.1),
  toilet:item('Kloset duduk','Kamar mandi',195000,.46,.7,.81),
  washbasin:item('Wastafel kayu','Kamar mandi',180000,.7,.52,1.03),
  towels:item('Gantungan handuk','Kamar mandi',45000,.56,.11,.58,'wall'),
  counter:item('Kabinet dapur','Dapur',165000,.8,.64,.87,'floor',.87),
  stove:item('Kompor dua tungku','Dapur',280000,.8,.64,.93),
  sink:item('Bak cuci piring','Dapur',185000,.8,.64,1.17),
  refrigerator:item('Kulkas mint','Dapur',450000,.8,.64,1.76),
  loungeSeat:item('Sofa sambung','Ruang keluarga',225000,.9,.84,.91),
  consoleTV:item('TV layar datar','Ruang keluarga',560000,1.2,.42,1.19),
  teaTable:item('Meja kopi rotan','Ruang keluarga',135000,1,.54,.46,'floor',.46),
  queenBed:item('Kasur queen','Kamar tidur',490000,1.68,2.1,1),
  dresser:item('Meja rias oval','Kamar tidur',230000,.96,.48,1.58),
  miniPot:item('Sukulen mini','Dekorasi',22000,.16,.16,.23,'surface'),
  journals:item('Buku pastel','Dekorasi',18000,.21,.16,.12,'surface'),
};
export type RoomSku=keyof typeof roomProducts;
export function roomSku(s:string):s is RoomSku {return Object.hasOwn(roomProducts,s)}
export const roomIcons:Record<RoomSku,string>={
  shower:'🚿',toilet:'🚽',washbasin:'🫧',towels:'🧺',counter:'🗄️',stove:'🍳',sink:'🚰',
  refrigerator:'🧊',loungeSeat:'🛋️',consoleTV:'📺',teaTable:'☕',queenBed:'🛏️',dresser:'🪞',
  miniPot:'🪴',journals:'📚',
};
export const roomTabs=['Kamar mandi','Dapur','Ruang keluarga','Kamar tidur'] as const;
export const collections:Record<string,readonly string[]>={
  'Kamar mandi':['mirror'], 'Kamar tidur':['bed','wardrobe','nightstand','desk_lamp'],
  'Ruang kerja':['desk','chair','laptop','bookshelf','desk_lamp','wall_shelf'],
  'Ruang keluarga':['rug','tv','beanbag'],
};
