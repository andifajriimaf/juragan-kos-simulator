import type { PlayerControls } from '../../controls/PlayerControls';
import { worldPoint } from '../../game/core/ownerDecor.ts';
import {
  activityFor,
  activityLabels,
  restAtHome,
  type HomeAction,
  type HomeState,
} from '../../game/core/ownerLife.ts';
import type { OwnerLayout } from '../../world/ownerLayout';

const programs: Record<HomeAction, string[]> = {
  cook: ['Masak nasi goreng kampung', 'Bikin sayur asem', 'Masak mi rebus telur'],
  read: ['Baca buku berkebun', 'Baca majalah interior'],
  tv: ['Nonton kabar RT 04', 'Nonton acara kuliner'],
  sofa: ['Duduk santai'],
};
const lines: Record<HomeAction, string[]> = {
  cook: [
    'Aroma bawang dan kecap memenuhi dapur. Nasi goreng hangatnya siap disantap!',
    'Kuahnya segar, jagungnya manis. Pas buat makan di rumah.',
    'Telurnya setengah matang. Mi hangat selalu bikin kangen rumah.',
  ],
  read: [
    '“Mulailah dari kebun kecil. Siram tanamanmu dan lihat apa yang tumbuh besok.”',
    '“Coba letakkan rak buku dekat lampu. Sisakan ruang di depannya untuk duduk.”',
  ],
  tv: [
    '“Dari tepi danau, warga menikmati sore sambil memancing di dermaga.”',
    '“Rahasia nasi goreng yang harum? Tumis dulu bawang putih sampai keemasan.”',
  ],
  sofa: ['Sebentar saja, biarkan urusan kos menunggu. Empuk juga sofa ini.'],
};
interface Host {
  controls: PlayerControls;
  state: HomeState;
  layout: OwnerLayout;
  sit(active: boolean): void;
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
  const yaw = controls.charFacingYaw;
  const title = activityLabels[action];
  const perform = (i: number) => {
    if (action === 'sofa') {
      controls.sitDownAt(spot.x, 0, spot.z, spot.facingYaw);
      host.sit(true);
    }
    const gain = restAtHome(state, action, layout.snapshot());
    if (gain) host.save();
    const result = gain
      ? 'Energi +' + gain + ' · ' + state.energy + '/100'
      : (state.energy ?? 100) >= 100
        ? 'Energi sudah penuh.'
        : 'Besok kamu bisa memulihkan energi di sini lagi.';
    host.open(
      programs[action][i],
      '<p>' +
        lines[action][i] +
        '</p><p><strong>' +
        result +
        '</strong></p><button class="btn btn-primary" id="home-done">' +
        (action === 'sofa' ? 'Berdiri' : 'Selesai') +
        '</button>',
    );
    document.getElementById('home-done')!.onclick = host.close;
  };
  if (action === 'sofa') {
    perform(0);
    return () => {
      controls.standUpAt(x, y, z, yaw);
      host.sit(false);
    };
  }
  host.open(
    title,
    '<p>Pilih kegiatan di rumah. Bonus energi tersedia sekali sehari untuk tiap jenis kegiatan.</p>' +
      programs[action]
        .map((label, i) => '<button class="btn btn-primary" id="home-program-' + i + '">' + label + '</button>')
        .join(' '),
  );
  programs[action].forEach((_, i) => {
    document.getElementById('home-program-' + i)!.onclick = () => perform(i);
  });
}
