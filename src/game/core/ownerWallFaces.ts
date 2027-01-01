import type { Item } from './ownerDecor.ts';
import { partitionKind } from './ownerPartitions.ts';
import { ownerRoomSize } from './ownerRoom.ts';

export const builtInArt = {
  homeClock: 'Jam rumah', homePhoto: 'Foto keluarga', smallPhoto: 'Foto kecil',
  calendar: 'Kalender', hooks: 'Gantungan baju',
};
export type ArtId = keyof typeof builtInArt;
type Side = 'left' | 'right' | 'back';
export interface WallFace {
  key: string; x: number; z: number; turn: number;
  min: number; max: number; roomWall?: Side; support?: string;
}

// Horizontal offset along the face and bottom height, in centimetres.
// Relative panel coordinates survive rotation, renovation and undo.
const manual = /^(left|right|back|partition-(?:wall|short)-[1-9]\d?[+-])@(-?\d{1,4}),(\d{1,3})$/;
export function manualAnchor(anchor: string) { return manual.test(anchor); }
export function supportedBy(anchor: string | undefined, id: string) {
  return anchor?.startsWith(id + '+@') || anchor?.startsWith(id + '-@');
}
export function faceFor(key: string, items: readonly Item[], house: number): WallFace | undefined {
  const { right, back } = ownerRoomSize(house);
  if (key === 'back') return {key,roomWall:key,x:0,z:back+.16,turn:0,min:-3.39,max:right-.21};
  if (key === 'left') return {key,roomWall:key,x:-3.44,z:0,turn:1,min:-2.48,max:-back-.21};
  if (key === 'right') return {key,roomWall:key,x:right-.16,z:0,turn:3,min:back+.21,max:2.48};
  const support = key.slice(0,-1);
  const kind = partitionKind(support);
  if (kind !== 'wall' && kind !== 'short') return;
  const panel = items.find(p => p.id === support);
  if (!panel) return;
  const turn = (panel.turn + (key.endsWith('-') ? 2 : 0)) % 4;
  const max = panel.width/2 - .02;
  return {key,support,turn,min:-max,max,x:panel.x+normalX[turn]*.105,z:panel.z+normalZ[turn]*.105};
}
export const normalX = [0,1,0,-1], normalZ = [1,0,-1,0];
export function wallPose(face: WallFace, p: Item, offset: number, bottom: number) {
  const u = Math.round(offset*100), v = Math.round(bottom*100);
  if (u/100 < face.min+p.width/2 || u/100 > face.max-p.width/2 ||
    v < 18 || v/100+(p.height??0) > 2.89) return;
  const {turn,roomWall,key} = face;
  return {anchor:key+'@'+u+','+v,turn,roomWall,y:v/100,
    x:face.x+normalZ[turn]*u/100,z:face.z-normalX[turn]*u/100,
    label: (roomWall ? 'Dinding' : 'Partisi')+' · '+v+' cm · Seret untuk mengatur'};
}
export function manualPose(p: Item, items: readonly Item[], house: number) {
  const match = manual.exec(p.anchor ?? '');
  if (!match) return;
  const face = faceFor(match[1],items,house);
  return face && wallPose(face,p,Number(match[2])/100,Number(match[3])/100);
}
