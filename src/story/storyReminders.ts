// Pengingat ekspansi (Pak RT Hendra) dan momen cerita (milestone) di layar.
// Dipindah dari `main.ts`; teks, syarat, urutan dialog, dan hadiah tidak diubah.

import type { GameState } from '../types.ts';
import type { DialogueChoice, DialogueOpenConfig } from '../ui/dialogue/NpcDialogueUI.ts';
import { formatRp as formatRupiah } from '../data/data.ts';
import { ensureStoryProgress } from './story.ts';
import { getNextExpansionReminder } from '../game/progressionRules.ts';
import { STORY_MILESTONES } from './milestones.ts';
import { sfx } from '../audio/index.ts';
import type { QuaterniusCharOptions } from '../world/QuaterniusCharacterLoader.ts';

export interface StoryReminderHost {
  readonly started: boolean;
  readonly modalOpen: boolean;
  readonly dialogueVisible: boolean;
  readonly phoneVisible: boolean;
  readonly pakRtIntroLocked: boolean;
  readonly state: GameState;
  /** KosName untuk dialog (fallback 'KosKita'). */
  kosNameOr(fallback: string): string;
  /** Nama pemain untuk dialog (fallback 'Juragan'). */
  playerNameOr(fallback: string): string;
  save(): void;
  updateHUD(): void;
  toast(msg: string, tone?: 'ok' | 'warn' | 'danger'): void;
  openModal(title: string, html: string): void;
  closeModal(): void;
  openRpgDialogue(cfg: DialogueOpenConfig): void;
  closeDialogueAndResume(): void;
  openPhone(tab: 'renovasi'): void;
  setRenovasiFilter(filter: 'ekspansi'): void;
  openSideBusinessModal(): void;
  teleportTo(x: number, y: number, z: number, yaw: number): void;
  logBankTx(title: string, amount: number, category: 'lainnya'): void;
  checkDay1IntroBeats(sp: NonNullable<GameState['story']>): boolean;
}

/** Pengingat ekspansi dari Pak RT Hendra (maks. sekali per pengingat). */
export function checkExpansionReminders(host: StoryReminderHost): void {
  if (
    !host.started ||
    host.modalOpen ||
    host.dialogueVisible ||
    host.phoneVisible ||
    host.pakRtIntroLocked
  ) {
    return;
  }
  const sp = ensureStoryProgress(host.state);
  if (!sp.prologueSeen) return;
  if (host.checkDay1IntroBeats(sp)) return;
  const reminder = getNextExpansionReminder(host.state);
  if (!reminder) return;

  if (!host.state.seenExpansionReminders) host.state.seenExpansionReminders = [];
  host.state.seenExpansionReminders.push(reminder.id);
  host.save();
  sfx.playCash();

  const kosName = host.kosNameOr('Kos Berkah');
  const playerName = host.playerNameOr('Juragan');
  const choices: DialogueChoice[] = [
    {
      label: reminder.actionLabel,
      sublabel: reminder.actionSublabel,
      tone: 'success',
      onSelect: () => {
        host.closeDialogueAndResume();
        if (reminder.actionTarget === 'renovasi') {
          host.setRenovasiFilter('ekspansi');
          host.openPhone('renovasi');
        } else if (reminder.actionTarget === 'adjacent_lot') {
          host.teleportTo(15.2, 0, 6.7, Math.PI);
          host.toast('Kamu sudah di depan Papan Tanah Dijual Blok B — klik papan untuk beli!', 'ok');
        } else if (reminder.actionTarget === 'side_business') {
          host.openSideBusinessModal();
        }
      },
    },
    {
      label: reminder.dismissLabel,
      tone: 'default',
      onSelect: () => {
        host.closeDialogueAndResume();
        queueMicrotask(() => checkExpansionReminders(host));
      },
    },
  ];

  const pakRtPortrait: QuaterniusCharOptions = {
    gender: 'male',
    outfitStyle: 'batik',
    skinColor: 0xd9a074,
    hairColor: 0x334155,
    shirtColor: 0x7c2d12,
    pantsColor: 0x1e293b,
    accessory: 'peci',
  };
  host.openRpgDialogue({
    speakerName: 'Pak RT Hendra',
    speakerRole: reminder.role,
    portrait: pakRtPortrait,
    text: reminder.text(kosName, playerName),
    choices,
    onClose: () => {
      queueMicrotask(() => checkExpansionReminders(host));
    },
  });
}

/** Momen cerita (milestone) yang terpicu setelah prolog dilihat, sekali per milestone. */
export function checkStoryMilestones(host: StoryReminderHost): void {
  if (host.modalOpen || host.dialogueVisible || host.phoneVisible) return;
  const sp = ensureStoryProgress(host.state);
  if (!sp.prologueSeen) return;
  if (!sp.seenMilestones) sp.seenMilestones = [];
  const next = STORY_MILESTONES.find(
    (m) => !sp.seenMilestones!.includes(m.id) && m.isTriggered(host.state)
  );
  if (!next) return;

  sp.seenMilestones.push(next.id);
  if (next.rewardMoney) {
    host.state.money += next.rewardMoney;
    host.state.totalEarned += next.rewardMoney;
    host.logBankTx(`Cerita: ${next.title}`, next.rewardMoney, 'lainnya');
  }
  if (next.rewardRating) {
    host.state.rating = Math.min(5.0, +(host.state.rating + next.rewardRating).toFixed(2));
  }
  host.save();
  host.updateHUD();
  sfx.playCash();

  const rewardBits: string[] = [];
  if (next.rewardMoney) rewardBits.push(`+${formatRupiah(next.rewardMoney)}`);
  if (next.rewardRating) rewardBits.push(`+${next.rewardRating.toFixed(2)}★`);

  host.openModal(
    next.title,
    `
      <div class="dialog-bubble" style="background:#fffbeb;border-color:#fde68a;">
        <div style="display:flex;align-items:center;gap:10px;margin-bottom:8px;">
          <span style="font-size:28px;line-height:1;">${next.avatarEmoji}</span>
          <div>
            <div style="font-weight:800;font-size:15px;color:#1e293b;">${next.speaker}</div>
            <div style="font-size:12px;color:#64748b;">${next.speakerRole}</div>
          </div>
        </div>
        <p style="margin:0;line-height:1.55;font-size:14px;color:#334155;">${next.body(host.kosNameOr('Kos Sejahtera'))}</p>
      </div>
      ${rewardBits.length > 0 ? `<div class="ds-bill-note" style="background:#dcfce7;border-color:#86efac;color:#166534;">🎁 Hadiah Momen Cerita: <b>${rewardBits.join(' · ')}</b></div>` : ''}
      <button class="btn-primary" id="btn-milestone-ok">Lanjutkan Perjalanan!</button>
    `
  );
  document.getElementById('btn-milestone-ok')?.addEventListener('click', () => {
    sfx.playClick();
    host.closeModal();
  });
}
