// C-23: pilihan interaksi bermakna antarpenghuni di modal Kamar Kos.
// Menghadirkan ajakan ngobrol & bantu tetangga kamar (1× per penghuni per hari)
// dengan efek kepuasan kedua penghuni + rating. Murni memakai helper audit.

import { sfx } from '../../../audio/index.ts';
import { findTenantInteractionPartner } from '../../../game/tenant/tenantSocialAudit.ts';
import type { TenantChoiceCtx } from './context.ts';

/** Tambahkan pilihan ngobrol & bantu tetangga kamar bila ada penghuni lain. */
export function addInteractionChoices(ctx: TenantChoiceCtx): void {
  const { host, st, t, roomIndex, choices } = ctx;
  if (t.lastInteractionDay === st.day) return;
  const info = findTenantInteractionPartner(st, roomIndex);
  if (!info) return;
  const partnerRoom = st.rooms[info.partnerRoomIndex];
  const partner = partnerRoom?.tenant;
  if (!partner) return;
  choices.push({
    label: `🤝 ${info.label} bareng ${partner.name} (K.${info.partnerRoomId})`,
    sublabel: `Kepuasan kalian +${info.satisfactionGain}% · Rating +${info.ratingDelta.toFixed(2)}★ · 1×/hari`,
    tone: 'success',
    onSelect: () => {
      if (t.lastInteractionDay === st.day) return;
      t.lastInteractionDay = st.day;
      partner.lastInteractionDay = st.day;
      host.adjustTenantSatisfaction(t, info.satisfactionGain);
      host.adjustTenantSatisfaction(partner, info.satisfactionGain);
      host.clampRating(info.ratingDelta, 'satisfaction');
      sfx.playBell();
      host.playPlayerGesture('celebrate', 0.9);
      host.playTenantGesture(roomIndex, 'wave', 1.1);
      host.spawnRoomFeedback(roomIndex, 'heart');
      host.toast(
        `${t.name} & ${partner.name} ${info.label.toLowerCase()}! Kepuasan kalian +${info.satisfactionGain}% & Rating +${info.ratingDelta.toFixed(2)}★.`
      );
      host.syncAndSave();
      host.closeModal();
    },
  });
}
