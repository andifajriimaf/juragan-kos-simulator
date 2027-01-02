import type { FurnitureSku } from './ownerFurniture.ts';
import type { PieceId } from './ownerDecor.ts';

export const activityLabels = {
  play:'Main di komputer', sofa:'Duduk di sofa', cook:'Masak di dapur', read:'Baca buku', tv:'Nonton TV',
  bath:'Mandi', toilet:'Gunakan toilet', wash:'Cuci tangan', dry:'Ambil handuk',
  tidy:'Bereskan meja', dishes:'Cuci piring', drink:'Buka kulkas',
  mirror:'Bercermin', clothes:'Rapikan pakaian', work:'Kerja di laptop',
  sit:'Duduk di kursi', notes:'Susun agenda', sleep:'Tidur di kasur',
};
export type HomeAction=keyof typeof activityLabels;
const catalogActions:Partial<Record<FurnitureSku,HomeAction>>={
  monitor:'play',tub:'bath',ergo:'sit',swing:'sit',porchSeat:'sit',shoeBench:'sit',fullMirror:'mirror',championSeat:'sit',sofa:'sofa',armchair:'sofa',bench:'sit',writingDesk:'notes',vanity:'mirror',coffeeTable:'tidy',
  shower:'bath',toilet:'toilet',washbasin:'wash',towels:'dry',mirror:'mirror',
  counter:'tidy',sink:'dishes',stove:'cook',refrigerator:'drink',loungeSeat:'sofa',
  teaTable:'tidy',consoleTV:'tv',tv:'tv',queenBed:'sleep',bed:'sleep',dresser:'mirror',drawers:'clothes',
  wardrobe:'clothes',desk:'notes',chair:'sit',bookshelf:'read',laptop:'work',journals:'read',
};
export function activityFor(id:PieceId,sku?:FurnitureSku):HomeAction|undefined {
  if(sku) return catalogActions[sku];
  if(id==='sofa') return 'sofa';
  if(id==='kitchen') return 'cook';
  if(id==='bookshelf') return 'read';
  if(id==='wardrobe') return 'clothes';
  if(id==='fridge') return 'drink';
}
export const recovery:Partial<Record<HomeAction,number>>={
  play:4,sofa:8,read:5,cook:14,tv:6,bath:8,drink:3,
};
