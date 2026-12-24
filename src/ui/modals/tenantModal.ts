// Modal "Penghuni Kos": obrolan RPG dengan anak kos di kamarnya — bayar sewa,
// tagih nunggak, keluhan, drama, cerita pribadi, titipan Warung Bu Dewi,
// servis furnitur, sampai usir penghuni. Dipindah dari `main.ts` supaya modal
// punya modul sendiri; teks, pilihan, & urutannya tidak diubah.

import { computeRoomRent } from '../../data/data.ts';
import type { DialogueChoice } from '../dialogue/NpcDialogueUI.ts';
import type { TenantChoiceCtx, TenantModalHost } from './tenant/context.ts';
import { tenantGreeting } from './tenant/greeting.ts';
import { rememberTenantLine } from '../../game/tenant/tenantDialogueRotation.ts';
import { addServiceChoices } from './tenant/serviceChoices.ts';
import { addSocialChoices } from './tenant/socialChoices.ts';
import { addInteractionChoices } from './tenant/interactionChoices.ts';
import { addRentChoices } from './tenant/rentChoices.ts';
import { addEvictionChoices } from './tenant/evictionChoices.ts';
import { renderRoomPaymentHistoryHtml } from './tenant/paymentHistory.ts';

export type { BankTxCategory, Tenant, TenantModalHost } from './tenant/context.ts';

/** Modal obrolan penghuni kamar (dialog RPG) beserta semua aksinya. */
export function openTenantModal(host: TenantModalHost, roomIndex: number): void {
  const st = host.currentState();
  const room = st.rooms[roomIndex];
  const t = room.tenant;
  if (!t) return;
  const rent = t.agreedRent || computeRoomRent(room.furniture, room.wallPaint, st.upgrades.fasad_mewah, st.kosTheme);

  const { text, metaHtml, lineKey, line } = tenantGreeting(st, room, t, rent);
  // 6.5.7: ingat kalimat sapaan yang baru dipakai supaya tidak berulang saat dibuka lagi.
  rememberTenantLine(st, lineKey, line);
  const choices: DialogueChoice[] = [];
  const ctx: TenantChoiceCtx = { host, st, room, t, roomIndex, rent, choices, metaHtml };

  addServiceChoices(ctx);
  addSocialChoices(ctx);
  addInteractionChoices(ctx);
  addRentChoices(ctx);
  addEvictionChoices(ctx);

  host.openRpgDialogue({
    speakerName: t.name,
    speakerRole: `Kamar ${room.id} · ${t.archetypeLabel}`,
    text,
    metaHtml: `${ctx.metaHtml}${renderRoomPaymentHistoryHtml(st, room.id)}`,
    portrait: host.portraitForTenant(t, roomIndex),
    portraitImage: host.portraitImageForTenant(t),
    choices,
  });
}
