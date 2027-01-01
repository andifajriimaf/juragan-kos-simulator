import { leaveNote } from '../../../game/tenant/courtyard.ts';
import { canSayGoodbye } from '../../../game/tenant/kosLife.ts';
import { recordTenantDeparture } from '../../../game/tenant/tenantDeparture.ts';
import { formatRp as formatRupiah } from '../../../data/data.ts';
import { cleanupBuDewiOrderForVacatedRoom } from '../../../game/economy/buDewiErrand.ts';
import { ECONOMY_CONFIG } from '../../../data/economyConfig.ts';
import { ensureStoryProgress } from '../../../story/story.ts';
import { sfx } from '../../../audio/index.ts';
import type { TenantChoiceCtx } from './context.ts';

/** Keluarkan/usir penghuni (deposit & pengembalian) plus "Tutup obrolan". */
export function addEvictionChoices(ctx: TenantChoiceCtx): void {
  const { host, st, room, t, rent, roomIndex, choices } = ctx;
  const evictionDeposit = t.depositPaid ?? 0;
  const evictionRefund =
    t.rentStatus === 'paid'
      ? evictionDeposit > 0
        ? evictionDeposit
        : Math.round((rent * 0.5) / 5_000) * 5_000
      : 0;
  if (canSayGoodbye(st, roomIndex)) {
    choices.push({
      label: 'Pamit baik-baik di akhir sewa',
      sublabel: 'Jadi alumni · Kamar kosong hari ini · Kembalikan deposit ' + formatRupiah(evictionDeposit),
      onSelect: () => host.openRpgDialogue({
        speakerName: t.name,
        speakerRole: 'Akhir masa sewa · Kamar ' + room.id,
        portrait: host.portraitForTenant(t, roomIndex),
        portraitImage: host.portraitImageForTenant(t),
        text: 'Besok waktunya perpanjang sewa. Aku bisa tetap di sini atau mulai langkah baru. Kalau pindah, aku tetap ingin main ke kos!',
        choices: [
          { label: 'Tetap tinggal', onSelect: () => host.closeRpgDialogue() },
          {
            label: 'Setujui pindah dan kembalikan ' + formatRupiah(evictionDeposit),
            sublabel: 'Kamar langsung kosong. Undang lagi lewat Prestasi → Cerita setelah 3 hari.',
            onSelect: () => {
              if (host.currentState() !== st || st.rooms[roomIndex] !== room || room.tenant !== t ||
                  !canSayGoodbye(st, roomIndex) || (t.depositPaid ?? 0) !== evictionDeposit) return;
              if (st.money < evictionDeposit) return host.toast('Saldo belum cukup untuk mengembalikan deposit.', 'warn');
              if (evictionDeposit > 0) {
                st.money -= evictionDeposit;
                host.logBankTx('Pengembalian deposit ' + t.name, -evictionDeposit, 'lainnya');
              }
              // Keep the final roster snapshot so syncAlumni registers this departure once.
              const sp = ensureStoryProgress(st);
              (sp.tenantRoster ??= {})[String(room.id)] = t.name + '|' + t.archetype;
              (sp.tenantRosterDetails ??= {})[String(room.id)] = {
                id: t.id, relationship: t.loyalty ?? 50, satisfaction: t.satisfaction ?? 80,
              };
              leaveNote(st, t, room.id);
              room.tenant = null;
              host.syncAndSave();
              host.closeRpgDialogue();
              host.toast('Ada surat perpisahan di HP → Prestasi → Cerita.');
            },
          },
        ],
      }),
    });
  }
  const executeEviction = () => {
    const name = t.name;
    const deposit = t.depositPaid ?? 0;
    if (t.rentStatus === 'late' && deposit > 0) {
      st.money += deposit;
      st.totalEarned += deposit;
      host.logBankTx(`Potong Deposit Pengusiran Kamar ${room.id} (${name})`, deposit, 'sewa');
      host.ensureRisk().evictDisciplineUntilDay = st.day + ECONOMY_CONFIG.collection.evictDisciplineDays;
      host.clampRating(ECONOMY_CONFIG.collection.evictRatingPenalty, 'routine');
      host.toast(
        `${name} diusir! Deposit +${formatRupiah(deposit)} menutup utang. Rating −0,3★, tapi penghuni lain jadi tertib 2 minggu.`,
        'warn'
      );
    } else {
      if (evictionRefund > 0) {
        if (st.money < evictionRefund) {
          host.toast(
            `Saldo kurang! Butuh ${formatRupiah(evictionRefund)} untuk mengembalikan deposit/sisa sewa ${name}.`,
            'warn'
          );
          return;
        }
        st.money -= evictionRefund;
        host.logBankTx(`Pengembalian Deposit/Sewa Kamar ${room.id} (${name})`, -evictionRefund, 'lainnya');
      }
      host.clampRating(-0.25, 'routine');
      host.toast(
        evictionRefund > 0
          ? `${name} dikeluarkan dari Kamar ${room.id}. Pengembalian −${formatRupiah(evictionRefund)} & rating turun (−0,25★).`
          : `${name} dikeluarkan dari Kamar ${room.id}. Rating turun (−0,25★).`,
        'danger'
      );
    }
    // Evicted/kicked-out tenants must NEVER be counted as happy alumni recommending the kos!
    const spEvict = ensureStoryProgress(st);
    recordTenantDeparture(st, room, 'diusir');
    if (spEvict.tenantRoster) delete spEvict.tenantRoster[String(room.id)];
    room.tenant = null;
    const cleanedBd = cleanupBuDewiOrderForVacatedRoom(st, roomIndex);
    if (cleanedBd.cleared && cleanedBd.refunded > 0) {
      host.logBankTx(`Kembalikan Titipan Bu Dewi (${name} keluar)`, -cleanedBd.refunded, 'usaha');
    }
    sfx.playAlert();
    host.syncAndSave();
    host.closeModal();
  };

  choices.push({
    label:
      t.rentStatus === 'late'
        ? '4. Usir dari Kos (Deposit tutup utang)'
        : evictionRefund > 0
          ? `Keluarkan dari Kamar (Kembalikan −${formatRupiah(evictionRefund)})`
          : 'Keluarkan dari Kamar',
    sublabel:
      t.rentStatus === 'late'
        ? `Rating ${ECONOMY_CONFIG.collection.evictRatingPenalty}★ · Deposit dipakai bayar utang · Penghuni lain disiplin 2 minggu`
        : evictionRefund > 0
          ? `Pengembalian deposit/sisa sewa −${formatRupiah(evictionRefund)} · Rating turun (−0,25★)`
          : 'Masa sewa sudah jatuh tempo · Kosongkan kamar · Rating turun (−0,25★)',
    tone: 'danger',
    onSelect: () => {
      sfx.playClick();
      const impactText =
        t.rentStatus === 'late' && evictionDeposit > 0
          ? `Deposit +${formatRupiah(evictionDeposit)} akan menutup utang sewa, rating kos turun ${ECONOMY_CONFIG.collection.evictRatingPenalty}★, dan penghuni lain lebih disiplin 2 minggu.`
          : evictionRefund > 0
            ? `Kamu harus mengembalikan deposit/sisa sewa −${formatRupiah(evictionRefund)} dan rating kos turun −0,25★.`
            : `Kamar ${room.id} akan langsung dikosongkan dan rating kos turun −0,25★.`;
      host.openRpgDialogue({
        speakerName: `Konfirmasi · ${t.name}`,
        speakerRole: `Kamar ${room.id} · Tindakan tidak bisa dibatalkan`,
        portrait: host.portraitForTenant(t, ctx.roomIndex),
        portraitImage: host.portraitImageForTenant(t),
        text: `Yakin mau mengeluarkan ${t.name} dari Kamar ${room.id}? ${impactText}`,
        choices: [
          {
            label: t.rentStatus === 'late' ? 'Ya, Usir dari Kos' : 'Ya, Keluarkan dari Kamar',
            sublabel: 'Kamar langsung dikosongkan',
            tone: 'danger',
            onSelect: executeEviction,
          },
          {
            label: 'Batal, Jangan Keluarkan',
            sublabel: 'Kembali tanpa mengusir penghuni',
            onSelect: () => {
              sfx.playClick();
              host.closeModal();
            },
          },
        ],
      });
    },
  });
  choices.push({
    label: 'Tutup obrolan',
    onSelect: () => {
      sfx.playClick();
      host.closeModal();
    },
  });
}
