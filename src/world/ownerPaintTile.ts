import { motifs } from '../game/core/ownerPaintCatalog.ts';

// Both the shop swatches and the room use the same seamless, one-metre repeat.
export function paintTile(id:number,size=512) {
  const tile=document.createElement('canvas');
  tile.width=tile.height=size;
  const c=tile.getContext('2d');
  const m=motifs.find(m=>m.id===id);
  if(!c || !m) return tile;
  c.scale(size/256,size/256);
  c.fillStyle=m.base;
  c.fillRect(0,0,256,256);
  c.fillStyle=c.strokeStyle=m.ink;
  c.lineCap='round';
  c.lineWidth=1.5;
  function line(x:number,y:number,u:number,v:number){
    c!.beginPath();c!.moveTo(x,y);c!.lineTo(u,v);c!.stroke();
  }
  // Fine cross threads keep the spaces between motifs softly textured.
  c.globalAlpha=.075;
  for(let i=0;i<256;i+=4) {
    c.fillRect(i,0,1,256);
    c.fillRect(0,i,256,1);
  }
  function leaf(x:number,y:number,w:number,h:number,a:number,outline=false) {
    c!.beginPath();c!.ellipse(x,y,w,h,a,0,Math.PI*2);
    if(outline)c!.stroke();else c!.fill();
  }
  for(let row=-1;row<=3;row++) for(let col=-1;col<=2;col++) {
    c.save();
    c.translate(col*128+64+(row%2)*64,row*128+64);
    c.globalAlpha=.56;
    switch(id) {
      case 7:
        for(const x of [-47,-42,42,47]) line(x,-64,x,64);
        c.rotate(Math.PI/4);
        c.strokeRect(-9,-9,18,18);
        c.fillRect(-3,-3,6,6);
        break;
      case 8:
        c.rotate(-.35);
        line(0,-35,0,48);
        for(let i=0;i<3;i++) for(const side of [-1,1]) {
          c.globalAlpha=.42+i*.09;
          leaf(side*12,-19+i*22,6,16,side*.82);
        }
        leaf(0,-37,5,13,0);
        break;
      case 9:
        for(const y of [-64,0]){
          c.save();c.translate(y?64:0,y+32);
          for(let r=12;r<=60;r+=8) {
            c.beginPath();c.arc(0,0,r,Math.PI,2*Math.PI);c.stroke();
          }
          leaf(0,-4,3,3,0);c.restore();
        }
        break;
      case 10:
        for(let j=0;j<8;j++){
          c.rotate(Math.PI/4);
          leaf(0,20,8,15,0,true);leaf(0,41,2,2,0);
        }
        leaf(0,0,4,4,0);
        break;
      case 11:
        for(let j=0;j<4;j++){
          c.rotate(Math.PI/2);
          leaf(30,30,16,39,-Math.PI/4,true);
          leaf(24,24,4,6,-Math.PI/4);leaf(36,36,4,6,-Math.PI/4);
        }
        leaf(0,0,4,4,0);
        break;
      case 12:
        c.globalAlpha=.83;
        for(let j=-5;j<=5;j++){
          c.save();c.translate(0,39);c.rotate(j*.137);
          const length=89-Math.abs(j)*4;
          line(0,0,0,-length);
          leaf(0,-length*.76,2.5,length*.23,0);
          c.restore();
        }
        leaf(0,40,4,4,0);
    }
    c.restore();
  }
  // A pearl at the centre doubles as a neutral UV for unpainted wood trim.
  c.globalAlpha=1;c.fillStyle='#fff';leaf(128,128,2.5,2.5,0);
  return tile;
}
