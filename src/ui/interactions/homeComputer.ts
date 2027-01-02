// One short puzzle per visit. Only user input changes the board.
export function playComputer(open:(title:string,html:string)=>void,finish:()=>void){
  const symbols=['🌱','🌻','🍓','🌻','🍓','🌱'];
  for(let i=symbols.length-1;i>0;i--){
    const j=Math.floor(Math.random()*(i+1));
    [symbols[i],symbols[j]]=[symbols[j],symbols[i]];
  }
  open('Kebun Kembar','<p id="garden-hint" aria-live="polite">Buka dua kartu dan cari tiga pasangan.</p>'+
    '<div id="garden-pairs" style="display:grid;grid-template-columns:repeat(3,1fr);gap:6px">'+
    symbols.map((_,i)=>'<button class="btn btn-primary" aria-label="Kartu '+(i+1)+'" style="min-height:44px">?</button>').join('')+'</div>');
  const buttons=Array.from(document.querySelectorAll<HTMLButtonElement>('#garden-pairs button'));
  const hint=document.getElementById('garden-hint')!;
  let opened:number[]=[],pairs=0;
  buttons.forEach((button,index)=>{
    button.onclick=()=>{
      if(opened.length===2){
        for(const i of opened){
          buttons[i].textContent='?';
          buttons[i].ariaLabel='Kartu '+(i+1);
        }
        opened=[];
      }
      if(opened.includes(index))return;
      button.textContent=symbols[index];
      button.ariaLabel=symbols[index];
      opened.push(index);
      if(opened.length===2&&symbols[opened[0]]===symbols[index]){
        for(const i of opened)buttons[i].disabled=true;
        opened=[];
        if(++pairs===3){finish();return}
      }
      hint.textContent=pairs+'/3 pasangan · '+(opened.length===2?'Belum cocok. Pilih kartu lagi.':'Cari pasangan yang sama.');
    };
  });
}
