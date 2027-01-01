import type { Item } from './ownerDecor.ts';
import { ownerRoomSize } from './ownerRoom.ts';

export interface FloorSeed { x: number; z: number; finish: number }
export interface TileRect { left: number; right: number; back: number; front: number; room: number }

// Subdivide only at wall edges. At 32 partitions there are at most 65² cells.
// Door thresholds divide finishes even when the door is open for walking.
export function floorPlan(house: number, panels: readonly Item[]) {
  const size = ownerRoomSize(house);
  const left = -3.5, right = size.right-.1, back = size.back+.2, front = 2.5;
  const edge = (n:number,lo:number,hi:number) =>
    n <= lo+.12 ? lo : n >= hi-.12 ? hi : Math.round(n*1000)/1000;
  const boxes = panels.map(p=>{
    const w = (p.turn%2 ? p.depth : p.width)/2, d = (p.turn%2 ? p.width : p.depth)/2;
    return [edge(p.x-w,left,right),edge(p.x+w,left,right),edge(p.z-d,back,front),edge(p.z+d,back,front)];
  });
  const axis = (lo:number,hi:number,i:number) =>
    [...new Set([lo,hi,...boxes.flatMap(b=>[b[i],b[i+1]])])].sort((a,b)=>a-b);
  const xs=axis(left,right,0), zs=axis(back,front,2);
  const cols=xs.length-1, rows=zs.length-1;
  const cells=new Int16Array(cols*rows), queue=new Int16Array(cells.length);
  for (const [x0,x1,z0,z1] of boxes) {
    const a=xs.indexOf(x0), b=xs.indexOf(x1), last=zs.indexOf(z1);
    for(let j=zs.indexOf(z0); j<last; j++) cells.fill(-1,j*cols+a,j*cols+b);
  }
  let count=0, end=0;
  function visit(i:number) {
    if(cells[i]!==0) return;
    cells[i]=count;
    queue[end++]=i;
  }
  for(let i=0;i<cells.length;i++) if(!cells[i]) {
    count++;
    end=0;
    visit(i);
    for(let k=0;k<end;k++) {
      const j=queue[k];
      if(j%cols) visit(j-1);
      if(j%cols<cols-1) visit(j+1);
      visit(j-cols);
      visit(j+cols);
    }
  }
  function at(x:number,z:number) {
    const i=xs.findIndex(v=>v>x)-1, j=zs.findIndex(v=>v>z)-1;
    return i<0 || j<0 || x<left || z<back ? -1 : cells[j*cols+i];
  }
  const rects:TileRect[]=[];
  const lastAt:TileRect[]=[];
  for(let j=0;j<rows;j++) for(let i=0;i<cols;) {
    const room=cells[j*cols+i];
    let stop=i+1;
    while(stop<cols && cells[j*cols+stop]===room) stop++;
    const prev=lastAt[i];
    if(room>0) {
      if(prev && prev.room===room && prev.front===zs[j] && prev.right===xs[stop]) prev.front=zs[j+1];
      else {
        lastAt[i]={room,left:xs[i],right:xs[stop],back:zs[j],front:zs[j+1]};
        rects.push(lastAt[i]);
      }
    }
    i=stop;
  }
  return {at,rects,count};
}

export function wallStroke(house:number,x0:number,z0:number,x1:number,z1:number) {
  const size=ownerRoomSize(house);
  const vertical=Math.abs(z1-z0)>Math.abs(x1-x0);
  const snap=(n:number,min:number,max:number)=> Math.max(min,Math.min(max,Math.round(n*10)/10));
  const x=snap(x0,-3.5,size.right-.1), z=snap(z0,size.back+.2,2.5);
  const u=vertical ? x : snap(x1,-3.5,size.right-.1);
  const v=vertical ? snap(z1,size.back+.2,2.5) : z;
  const span=Math.round((Math.abs(x-u)+Math.abs(z-v))*10)/10;
  return {span,turn:vertical?1:0,x:vertical?snap(x,-3.4,size.right-.2):(x+u)/2,
    z:vertical?(z+v)/2:snap(z,size.back+.3,2.4)};
}

// Snap the ends to the nearest panel edge, including T-junctions.
export function joinStroke(pose:ReturnType<typeof wallStroke>, panels:readonly Item[]) {
  const vertical=!!pose.turn;
  const across=vertical ? pose.x : pose.z;
  const center=vertical ? pose.z : pose.x;
  const a=center-pose.span/2,b=center+pose.span/2;
  let start=a,end=b,da=.24,db=.24;
  for(const p of panels) {
    const parallel=!!(p.turn%2)===vertical;
    const w=(parallel ? p.width : p.depth)/2;
    const d=(parallel ? p.depth : p.width)/2;
    const u=vertical?p.z:p.x, v=vertical?p.x:p.z;
    if(Math.abs(across-v)>d+.099) continue;
    if(Math.abs(u+w-a)<da && u+w<b) {start=u+w;da=Math.abs(start-a)}
    if(Math.abs(u-w-b)<db && u-w>a) {end=u-w;db=Math.abs(end-b)}
  }
  const span=Math.round((end-start)*10)/10;
  const mid=(start+end)/2;
  return {...pose,span,x:vertical?across:mid,z:vertical?mid:across};
}
