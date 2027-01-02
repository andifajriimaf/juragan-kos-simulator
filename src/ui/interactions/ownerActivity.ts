import {runBath} from '../../world/homeBath';
import './homeFridge.css';
import {playComputer} from './homeComputer';
import type { GameState } from '../../types.ts';
import { openHomeKitchen } from './homeKitchen.ts';
import { watchProgram } from '../../world/ownerTelevision';
import { isReducedMotionActive } from '../settings/motionPref.ts';
import type { PlayerControls } from '../../controls/PlayerControls';
import { recovery } from '../../game/core/ownerActivities.ts';
import { segmentIntersectsBox2D } from '../../world/kosUtils';
import { accessError, worldPoint, type Placement } from '../../game/core/ownerDecor.ts';
import {
  activityFor,
  activityLabels,
  restAtHome,
  type HomeAction,
} from '../../game/core/ownerLife.ts';
import type { OwnerLayout } from '../../world/ownerLayout';

const programs: Record<Exclude<HomeAction, 'cook'>, string[]> = {
  read: ['Baca buku berkebun', 'Baca majalah interior'],
  play:['Kebun Kembar'],
  tv: ['Nonton kabar RT 04', 'Nonton acara kuliner', 'Nonton langit malam'],
  sofa: ['Duduk santai','Istirahat sambil membaca'],
  bath:['Mandi air hangat','Mandi air sejuk'], toilet:['Gunakan dan siram toilet'],
  wash:['Cuci tangan pakai sabun'],dry:['Keringkan tangan'],tidy:['Lap meja sampai bersih'],
  dishes:['Cuci dan tiriskan piring'],drink:['Ambil air dingin','Ambil potongan semangka'],mirror:['Rapikan rambut','Coba senyum di cermin'],
  clothes:['Lipat baju'],work:['Catat pemasukan kos','Susun jadwal perawatan'],
  sit:['Duduk di kursi'],notes:['Tulis rencana besok','Hitung anggaran dekor'],sleep:[],
};
const lines: Record<Exclude<HomeAction, 'cook'>, string[]> = {
  read: [
    '“Mulailah dari kebun kecil. Siram tanamanmu dan lihat apa yang tumbuh besok.”',
    '“Coba letakkan rak buku dekat lampu. Sisakan ruang di depannya untuk duduk.”',
  ],
  play:['Tiga pasangan lengkap. Kebun kecilmu kembali rimbun!'],
  tv: [
    '“Dari tepi danau, warga menikmati sore sambil memancing di dermaga.”',
    '“Rahasia nasi goreng yang harum? Tumis dulu bawang putih sampai keemasan.”',
    'Bulan muncul di atas danau. Cahaya bintang berkilau di permukaan air.',
  ],
  bath:['Uap hangat membuat bahu terasa ringan.','Segar sekali setelah seharian mengurus kos.'],
  toilet:['Toilet sudah disiram. Jangan lupa cuci tangan.'],wash:['Busa sabun sudah terbilas bersih.'],
  dry:['Tangan kering, handuk kembali ke tempatnya.'],tidy:['Permukaan meja kembali bersih.'],
  dishes:['Piring bersih sudah ditiriskan.'],drink:['Pintu kulkas ditutup kembali. Airnya segar!','Semangka dingin siap dinikmati. Pintu kulkas sudah tertutup.'],
  mirror:['Rambut rapi, siap menyapa penghuni.','Senyummu menular. Yuk, sapa tetangga!'],clothes:['Baju sudah terlipat rapi di lemari.'],
  work:['Catatan pemasukan hari ini sudah rapi.','Jadwal perawatan kos sudah tersusun.'],
  sit:['Duduk sebentar sambil menyusun rencana.'],notes:['Rencana besok sudah tercatat.',''],sleep:[],
  sofa: ['Sebentar saja, biarkan urusan kos menunggu. Empuk juga sofa ini.','Satu bab selesai. Rasanya betah membaca di sini.'],
};
interface Host {
  controls: PlayerControls;
  state: GameState;
  layout: OwnerLayout;
  sit(active: boolean): void;
  sleep(bed:Placement):void;
  warn(message:string):void;
  sendMealThanks(index: number, text: string): void;
  save(): void;
  open(title: string, html: string): void;
  close(): void;
}

export function useHomeItem(host: Host, id: string) {
  const { controls, state, layout } = host;
  const piece = layout.items.find((p) => 'home-' + p.id === id);
  if (!piece || controls.isSitting) return;
  const action = activityFor(piece.id, piece.sku);
  if (!action) return;
  const spot = worldPoint(piece, 0, 0.08);
  const { x, y, z } = controls.playerPos;
  if (Math.hypot(spot.x - x, spot.z - z) > 3) return;
  for(const panel of layout.partitions) {
    for(const box of [panel.collider,panel.jamb]) {
      if(box && segmentIntersectsBox2D(x,z,spot.x,spot.z,box.minX,box.maxX,box.minZ,box.maxZ)) {
        host.warn('Dekati perabot dari sisi ruangan yang sama.');
        return;
      }
    }
  }
  if(action==='sleep') {
    // Older saves accepted extra beds without a safe wake position.
    const problem=accessError(layout.items,layout.house);
    if(problem) host.warn(problem);
    else host.sleep(piece);
    return;
  }
  if (action === 'cook') return openHomeKitchen(host);
  const seated=action==='sofa' || action==='sit';
  const yaw = controls.charFacingYaw;
  const tub=piece.sku==='tub';
  const title = tub?'Berendam':activityLabels[action];
  const menu=tub?['Berendam air hangat','Berendam dengan aroma melati']:programs[action];
  let stopEffect:(()=>void)|undefined;
  const perform = (i: number) => {
    if (seated) {
      controls.sitDownAt(spot.x, 0, spot.z, spot.facingYaw);
      host.sit(true);
    }
    if(action==="tv"){stopEffect?.();stopEffect=watchProgram(piece,i,isReducedMotionActive())}
    if(tub){stopEffect?.();stopEffect=runBath(piece,i===1)}
    const gain = restAtHome(state, action, layout.snapshot());
    if (gain) host.save();
    const result = gain
      ? 'Energi +' + gain + ' · ' + state.energy + '/100'
      : (state.energy ?? 100) >= 100
        ? 'Energi sudah penuh.'
        : 'Besok kamu bisa memulihkan energi di sini lagi.';
    host.open(
      menu[i],
      '<p>' +
        (tub ? (i?'Wangi melati masih terasa setelah berendam.':'Air hangat membuat tubuh terasa rileks.') : action==='notes' && i===1
          ? 'Kalau menyisihkan 10% saldo untuk dekor hari ini, anggaranmu Rp'+Math.floor(state.money/10).toLocaleString('id-ID')+'. Saldo tetap utuh.'
          : lines[action][i]) +
        '</p>' + (recovery[action] ? '<p><strong>'+result+'</strong></p>' : '') +
        '<button class="btn btn-primary" id="home-done">' +
        (seated ? 'Berdiri' : 'Selesai') +
        '</button>',
    );
    document.getElementById('home-done')!.onclick = host.close;
  };
  if(action==='play'){
    playComputer((name,html)=>host.open(name,html),()=>perform(0));
    return;
  }
  if (action==='sit') {
    perform(0);
    return () => {
      controls.standUpAt(x, y, z, yaw);
      host.sit(false);
    };
  }
  const choices=menu.map((label,i)=>
    '<button class="btn btn-primary" id="home-program-'+i+'">'+label+'</button>').join(' ');
  host.open(
    title,
    (recovery[action] ? '<p>Bonus energi sekali sehari untuk kegiatan ini.</p>' : '') +
      (action==='drink'
        ? '<div class="home-fridge'+(isReducedMotionActive()?'':' opening')+'">'+choices+'</div>'
        : choices),
  );
  menu.forEach((_, i) => {
    document.getElementById('home-program-' + i)!.onclick = () => perform(i);
  });
  return ()=>{
    stopEffect?.();
    if(seated&&controls.isSitting){
      controls.standUpAt(x,y,z,yaw);
      host.sit(false);
    }
  };
}
