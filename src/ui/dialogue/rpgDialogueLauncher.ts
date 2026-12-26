import { sfx } from '../../audio/index.ts';
import type { GameState, NpcModelLook } from '../../types.ts';
import { isFemaleTenantName, pickDynamicTenantGlb } from '../../world/tenantModels.ts';
import { makeSpeakerIconDataUrl, resolveNonHumanSpeakerIcon } from '../../world/streetWalkers.ts';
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
  const spName = (speakerName || '').toLowerCase();
  const spRole = (speakerRole || '').toLowerCase();
  const isSomad = spName.includes('somad') || spRole.includes('kos melati');
  const isPlayerOrObjectDialog =
    !isSomad &&
    (spName.startsWith('saklar') ||
      spName.startsWith('pintu') ||
      spName.startsWith('kamar ') ||
      spName.startsWith('kejadian') ||
      spName.startsWith('info') ||
      spName.startsWith('notifikasi') ||
      spName.startsWith('mesin') ||
      spName.startsWith('sapu') ||
      spName.includes('ibu kos') ||
      spName.includes('bapak kos') ||
      spName.includes('pemilik wanita') ||
      spName.includes('pemilik pria') ||
      spName === 'wanita' ||
      spName === 'pria' ||
      spName.includes('juragan') ||
      spRole.includes('saklar') ||
      spRole.includes('insiden') ||
      spRole.includes('juragan') ||
      spName === (player.name || '').toLowerCase());

  const p: QuaterniusCharOptions = { ...portrait };
  const isPakRt =
    !spName.includes('kolega') &&
    (spName.includes('pak rt') || spName.includes('pak rw') || (spName.includes('hendra') && spRole.includes('rt')));
  const isMbakRini =
    spName.includes('mbak rini') || (spRole.includes('staf laundry') && !isPlayerOrObjectDialog);
  const isKangUjang = spName.includes('kang ujang') || spRole.includes('montir');
  const isNightGuest =
    spName.includes('tamu jam malam') ||
    spName.includes('tamu tengah malam') ||
    spName.includes('tamu berbayar malam') ||
    spName.includes('tamu asing') ||
    spRole.includes('tamu jam malam') ||
    spRole.includes('jam malam');

  // Guarantee signature NPCs always render their official 3D GLB portrait & matching gender across every dialog.
  if (spName.includes('bu dewi')) {
    p.customGlbUrl = './models/smooth/bu-dewi.glb';
    p.customGlbHeight = 1.62;
    p.gender = 'female';
  } else if (isSomad) {
    p.customGlbUrl = './models/smooth/juragan-somad.glb';
    p.customGlbHeight = 1.74;
    p.gender = 'male';
  } else if (isPakRt) {
    p.isPakRw = true;
    p.customGlbUrl = undefined;
    p.gender = 'male';
  } else if (isMbakRini) {
    p.customGlbUrl = './models/smooth/laundry-staff.glb';
    p.customGlbHeight = 1.62;
    p.gender = 'female';
  } else if (isKangUjang) {
    p.customGlbUrl = './models/smooth/montir-staff.glb';
    p.customGlbHeight = 1.7;
    p.gender = 'male';
  } else if (isNightGuest) {
    p.customGlbUrl = './models/smooth/tamu-malam.glb';
    p.customGlbHeight = 1.68;
    p.gender = 'male';
  }

  if (!p.customGlbUrl && !p.isPakRw && !p.isOjol && !p.isIbuKos && !p.isBapakKos) {
    if (isPlayerOrObjectDialog) {
      if (player.useIbuKosModel || player.gender === 'female') {
        p.isIbuKos = true;
        p.gender = 'female';
      } else {
        p.isBapakKos = true;
        p.gender = 'male';
      }
    } else if (isPakRt) {
      p.isPakRw = true;
      p.gender = 'male';
    } else if (spName.includes('ojol') || spRole.includes('kurir') || spRole.includes('ojol') || spRole.includes('ojek')) {
      p.isOjol = true;
      p.gender = 'male';
    } else if (spName.includes('bu dewi') || spRole.includes('warung')) {
      p.customGlbUrl = './models/smooth/bu-dewi.glb';
      p.customGlbHeight = 1.62;
      p.gender = 'female';
    } else if (spName.includes('kang ujang') || spRole.includes('penjaga kos')) {
      p.customGlbUrl = './models/smooth/montir-staff.glb';
      p.customGlbHeight = 1.7;
      p.gender = 'male';
    } else if (isMbakRini) {
      p.customGlbUrl = './models/smooth/laundry-staff.glb';
      p.customGlbHeight = 1.62;
      p.gender = 'female';
    } else {
      const female = p.gender === 'female' || (!p.gender && isFemaleTenantName(speakerName || ''));
      p.gender = female ? 'female' : 'male';
      const glb = pickDynamicTenantGlb(speakerName || 'Warga', female);
      p.customGlbUrl = glb.url;
      p.customGlbHeight = glb.height;
    }
  }
  return p;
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

  const nonHumanIcon = resolveNonHumanSpeakerIcon(cfg.speakerName || '');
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
