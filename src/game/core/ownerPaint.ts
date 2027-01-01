import type { HomeLook, HomeState } from './ownerLife.ts';
import { readOwnerLife } from './ownerLife.ts';

import { motifs } from './ownerPaintCatalog.ts';
export function wholeRoom(look:HomeLook, wall:number):HomeLook {
  const {sides:_, ...rest}=look;
  return {...rest,wall};
}

// The collection belongs to the save, independently of the editor's undo history.
export function buyPaint(wallet:HomeState,id:number) {
  const motif=motifs.find(m=>m.id===id);
  if(!motif) return {ok:false,reason:'Motif tidak tersedia.'} as const;
  const life=readOwnerLife(wallet.ownerLife);
  if(life.ownedPaint?.includes(id)) return {ok:true,amount:0} as const;
  if(!Number.isFinite(wallet.money) || wallet.money<motif.price)
    return {ok:false,reason:'Saldo belum cukup.'} as const;
  wallet.money-=motif.price;
  wallet.ownerLife={...life,ownedPaint:[...life.ownedPaint??[],id]};
  return {ok:true,amount:motif.price} as const;
}
