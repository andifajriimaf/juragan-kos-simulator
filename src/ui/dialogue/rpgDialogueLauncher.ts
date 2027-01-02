import { sfx } from '../../audio/index.ts';
import type { GameState, NpcModelLook } from '../../types.ts';
import { pickDynamicTenantGlb } from '../../world/tenantModels.ts';
import { makeSpeakerIconDataUrl, resolveNonHumanSpeakerIcon, signatureSpeakerModel } from '../../world/streetWalkers.ts';
import type { NpcDialogueUI } from './NpcDialogueUI.ts';
import type { QuaterniusCharOptions } from '../../world/QuaterniusCharacterLoader.ts';

export interface RpgDialogueLauncherHost {
  readonly state: GameState;
  readonly started: boolean;
  readonly elModalBackdrop: HTMLElement;
  readonly dialogue: NpcDialogueUI;
  modalOpen: boolean;
  setControlsEnabled(enabled: boolean): void;
  releasePointerLock(): void;
  setTalkingStreetNpc(id: string | null): void;
  setTalkingTenantRoom(roomIdx: number | null): void;
}

/**
 * Pure portrait resolver for RPG dialogues: guarantees signature NPCs, player,
 * and dynamic speakers always get the exact matching 3D GLB model & gender.
 */
export function resolveDialoguePortrait(
  speakerName: string,
  speakerRole: string,
  portrait: QuaterniusCharOptions,
  player: Pick<GameState['player'], 'name' | 'gender' | 'useIbuKosModel'>
): QuaterniusCharOptions {
  // Room, visitor and interaction models are authoritative even when names overlap.
  if (portrait.customGlbUrl || portrait.isPakRw || portrait.isOjol || portrait.isIbuKos || portrait.isBapakKos) {
    return portrait;
  }
  const name = speakerName.trim().toLowerCase();
  const known = signatureSpeakerModel(name);
  if (known) {
    if (known.glb.endsWith('/pak-rt-hendra.glb')) return { ...portrait, gender: 'male', isPakRw: true };
    return { ...portrait, gender: known.gender, customGlbUrl: known.glb, customGlbHeight: known.glbHeight };
  }
  if (name === player.name?.trim().toLowerCase() || /^(saklar|pintu|kamar|ibu kos|bapak kos|juragan)\b/.test(name)) {
    const ibu = Boolean(player.useIbuKosModel) || player.gender === 'female';
    return { ...portrait, gender: ibu ? 'female' : 'male', isIbuKos: ibu, isBapakKos: !ibu };
  }
  if (/\b(ojol|kurir|ojek)\b/i.test(name + ' ' + speakerRole)) {
    return { ...portrait, isOjol: true, gender: 'male' };
  }
  const glb = pickDynamicTenantGlb(speakerName || 'Warga', portrait.gender === 'female');
  return { ...portrait, customGlbUrl: glb.url, customGlbHeight: glb.height };
}

/**
 * Potret dialog memakai model 3D NPC yang diajak bicara (mis. penjual Pasar RT 04),
 * supaya orang di kotak dialog sama persis dengan NPC yang berdiri di dunia.
 */
export function applyNpcModelToPortrait(
  portrait: QuaterniusCharOptions | undefined,
  model: NpcModelLook | undefined
): QuaterniusCharOptions | undefined {
  if (!portrait || !model) return portrait;
  return {
    ...portrait,
    gender: model.gender,
    outfitStyle: model.gender === 'female' ? 'polo' : 'shirt',
    customGlbUrl: model.glb,
    customGlbHeight: model.height,
    walkerTint: model.tint,
  };
}

export function launchRpgDialogue(
  host: RpgDialogueLauncherHost,
  cfg: Parameters<NpcDialogueUI['open']>[0]
): void {
  host.elModalBackdrop.classList.add('hidden');
  host.modalOpen = true;
  host.setControlsEnabled(false);
  host.releasePointerLock();

  const wrapOnClose = () => {
    host.modalOpen = false;
    host.setTalkingStreetNpc(null);
    host.setTalkingTenantRoom(null);
    if (host.started) host.setControlsEnabled(true);
    cfg.onClose?.();
  };

  const nonHumanIcon = cfg.portrait?.isIbuKos || cfg.portrait?.isBapakKos
    ? null : resolveNonHumanSpeakerIcon(cfg.speakerName || '');
  if (nonHumanIcon) {
    host.dialogue.open({
      ...cfg,
      portrait: undefined,
      portraitImage: cfg.portraitImage ?? makeSpeakerIconDataUrl(nonHumanIcon.emoji, nonHumanIcon.bg),
      onClose: wrapOnClose,
    });
    return;
  }

  if (!cfg.portrait) {
    host.dialogue.open({
      ...cfg,
      onClose: wrapOnClose,
    });
    return;
  }

  const p = resolveDialoguePortrait(
    cfg.speakerName || '',
    cfg.speakerRole || '',
    cfg.portrait,
    host.state.player
  );
  const nextCfg = { ...cfg, portrait: p };
  const voiceGender = nextCfg.portrait?.gender === 'female' ? 'female' : 'male';
  const voiceMood = nextCfg.speakerRole?.toLowerCase().includes('keluhan')
    ? 'angry'
    : nextCfg.speakerRole?.toLowerCase().includes('saklar')
      ? 'neutral'
      : 'happy';
  if (!nextCfg.speakerName.startsWith('Saklar')) {
    sfx.playNpcVoice(voiceGender, voiceMood);
  }
  host.dialogue.open({
    ...nextCfg,
    onClose: wrapOnClose,
  });
}
