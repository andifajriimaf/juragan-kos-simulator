import type { FurnitureMount } from './ownerFurniture.ts';

function item(name:string,category:string,price:number,width:number,depth:number,height:number,
  mount:FurnitureMount='floor',top?:number) {
  return {name,category,price,width,depth,height,mount,top,solid:mount==='floor',flat:false};
}

const festivalMat = (name:string) => ({
  ...item(name,'Koleksi',78000,1.3,.86,.024), solid:false, flat:true,
});
export const roomProducts={
  sheer:item('Tirai tipis embun','Dinding',145000,2.25,.17,1.45,'window'),
  bamboo:item('Krai bambu','Dinding',138000,2.25,.17,1.45,'window'),
  floral:item('Gorden motif melati','Dinding',165000,2.25,.17,1.45,'window'),
  ceilingFan:item('Kipas plafon jati','Elektronik',238000,1.14,1.14,.38,'ceiling'),
  chandelier:item('Lampu gantung mutiara','Elektronik',325000,.73,.73,.61,'ceiling'),
  ivy:item('Sirih gading gantung','Dekorasi',112000,.42,.42,.72,'ceiling'),
  monstera:item('Monstera tropis','Dekorasi',128000,.57,.57,1.04),
  bonsai:item('Bonsai mini','Dekorasi',89000,.32,.22,.31,'surface'),
  cactus:item('Kaktus susu','Dekorasi',34000,.13,.13,.2,'surface'),
  bouquet:item('Bunga meja','Dekorasi',47000,.18,.18,.29,'surface'),
  aquarium:item('Akuarium mini','Elektronik',210000,.47,.23,.33,'surface'),
  fruit:item('Piring buah','Dekorasi',39000,.23,.21,.13,'surface'),
  teakClock:item('Jam jati berdetak','Dinding',84000,.35,.065,.35,'wall'),
  jadePot:item('Teratai giok','Koleksi',78000,.21,.2,.24,'surface'),
  coralLamp:item('Lampu karang senja','Koleksi',88000,.19,.19,.28,'surface'),
  crescentMat:festivalMat('Karpet Ramadan · Bulan sabit'),
  fireworkMat:festivalMat('Karpet Tahun Baru · Kembang api'),
  championSeat:item('Puf juara · Teratai emas','Koleksi',120000,.6,.6,.45),
  overhead:item('Lemari gantung dapur','Dapur',148000,.8,.32,.56,'wall'),
  bathMat:{...item('Keset kerikil','Kamar mandi',36000,.72,.46,.022),solid:false,flat:true},
  vase:item('Vas melati','Dekorasi',43000,.17,.17,.31,'surface'),
  candle:item('Lilin vanila','Dekorasi',29000,.115,.115,.17,'surface'),
  figurine:item('Pajangan kucing','Dekorasi',48000,.16,.12,.21,'surface'),
  palm:item('Palem keranjang','Dekorasi',125000,.68,.68,1.42),
  bedLight:item('Lampu tidur bulan','Dekorasi',72000,.19,.17,.26,'surface'),
  wallLight:item('Lampu dinding kuningan','Dinding',98000,.23,.21,.32,'wall'),
  pendant:item('Lampu gantung rotan','Dekorasi',186000,.47,.47,.74,'ceiling'),
  linen:item('Gorden linen madu','Dinding',154000,2.25,.19,1.45,'window'),
  shower:item('Shower teraso','Kamar mandi',345000,.9,.9,2.1),
  toilet:item('Kloset duduk','Kamar mandi',195000,.46,.7,.81),
  washbasin:item('Wastafel kayu','Kamar mandi',180000,.7,.52,1.03),
  towels:item('Gantungan handuk','Kamar mandi',45000,.56,.11,.58,'wall'),
  counter:item('Lemari bawah dapur','Dapur',165000,.8,.64,.87,'floor',.87),
  refrigerator:item('Kulkas dua pintu','Dapur',450000,.8,.64,1.76),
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
  sheer:'🪟',bamboo:'🎋',floral:'🌼',ceilingFan:'🌀',chandelier:'💡',ivy:'🌿',monstera:'🪴',bonsai:'🌳',
  cactus:'🌵',bouquet:'💐',aquarium:'🐠',fruit:'🍎',teakClock:'🕰️',jadePot:'🪷',coralLamp:'🪸',
  crescentMat:'🌙',fireworkMat:'🎆',championSeat:'🏆',overhead:'🗄️',bathMat:'🧶',vase:'🏺',candle:'🕯️',figurine:'🐈',palm:'🌴',bedLight:'🌙',wallLight:'💡',pendant:'🏮',linen:'🪟',
  shower:'🚿',toilet:'🚽',washbasin:'🫧',towels:'🧺',counter:'🗄️',
  refrigerator:'🧊',loungeSeat:'🛋️',consoleTV:'📺',teaTable:'☕',queenBed:'🛏️',
  dresser:'🪞',miniPot:'🪴',journals:'📚',
};
