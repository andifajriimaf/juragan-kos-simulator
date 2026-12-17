import { sfx } from '../../audio';
import type { GameState } from '../../types';
import { pickDynamicTenantGlb } from '../../world/tenantModels';
import { makeSpeakerIconDataUrl, resolveNonHumanSpeakerIcon } from '../../world/streetWalkers';
import type { NpcDialogueUI } from './NpcDialogueUI';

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

export function launchRpgDialogue(
  host: RpgDialogueLauncherHost,
  cfg: Parameters<NpcDialogueUI['open']>[0]
): void {
  host.elModalBackdrop.classList.add('hidden');
  host.modalOpen = true;
  host.setControlsEnabled(false);
  host.releasePointerLock();

  const spName = (cfg.speakerName || '').toLowerCase();
  const spRole = (cfg.speakerRole || '').toLowerCase();
  const isPlayerOrObjectDialog =
    spName.startsWith('saklar') ||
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
    spName.includes('juragan') ||
    spRole.includes('saklar') ||
    spRole.includes('insiden') ||
    spRole.includes('juragan') ||
    spName === (host.state.player.name || '').toLowerCase();

  const nonHumanIcon = resolveNonHumanSpeakerIcon(cfg.speakerName || '');
  if (nonHumanIcon) {
    host.dialogue.open({
      ...cfg,
      portrait: undefined,
      portraitImage: cfg.portraitImage ?? makeSpeakerIconDataUrl(nonHumanIcon.emoji, nonHumanIcon.bg),
    });
    return;
  }

  if (!cfg.portrait) {
    host.dialogue.open(cfg);
    return;
  }

  const p = { ...cfg.portrait };
  // Guarantee signature NPCs always render their official 3D GLB portrait across every dialog.
  if (spName.includes('bu dewi')) {
    p.customGlbUrl = './models/smooth/bu-dewi.glb';
    p.customGlbHeight = 1.62;
  } else if (spName.includes('somad') || spRole.includes('kos melati')) {
    p.customGlbUrl = './models/smooth/juragan-somad.glb';
    p.customGlbHeight = 1.74;
  } else if (spName.includes('pak rt') || spName.includes('pak rw') || (spName.includes('hendra') && spRole.includes('rt'))) {
    p.isPakRw = true;
    p.customGlbUrl = undefined;
  } else if (spName.includes('mbak rini') || (spRole.includes('laundry') && !isPlayerOrObjectDialog)) {
    p.customGlbUrl = './models/smooth/laundry-staff.glb';
    p.customGlbHeight = 1.62;
  } else if (spName.includes('kang ujang') || spRole.includes('montir')) {
    p.customGlbUrl = './models/smooth/montir-staff.glb';
    p.customGlbHeight = 1.7;
  } else if (
    spName.includes('tamu jam malam') ||
    spName.includes('tamu berbayar malam') ||
    spName.includes('tamu asing') ||
    spRole.includes('tamu jam malam') ||
    spRole.includes('jam malam')
  ) {
    p.customGlbUrl = './models/smooth/tamu-malam.glb';
    p.customGlbHeight = 1.68;
  }
  if (!p.customGlbUrl && !p.isPakRw && !p.isOjol && !p.isIbuKos && !p.isBapakKos) {
    if (isPlayerOrObjectDialog) {
      if (host.state.player.useIbuKosModel || host.state.player.gender === 'female') {
        p.isIbuKos = true;
        p.gender = 'female';
      } else {
        p.isBapakKos = true;
        p.gender = 'male';
      }
    } else if (spName.includes('pak rt') || spName.includes('pak rw') || (spName.includes('hendra') && spRole.includes('rt'))) {
      p.isPakRw = true;
    } else if (spName.includes('ojol') || spRole.includes('kurir') || spRole.includes('ojol') || spRole.includes('ojek')) {
      p.isOjol = true;
    } else if (spName.includes('bu dewi') || spRole.includes('warung')) {
      p.customGlbUrl = './models/smooth/bu-dewi.glb';
      p.customGlbHeight = 1.62;
    } else if (spName.includes('kang ujang') || spRole.includes('penjaga kos')) {
      p.customGlbUrl = './models/smooth/montir-staff.glb';
      p.customGlbHeight = 1.7;
    } else if (spName.includes('mbak rini') || spRole.includes('laundry')) {
      p.customGlbUrl = './models/smooth/laundry-staff.glb';
      p.customGlbHeight = 1.62;
    } else {
      const glb = pickDynamicTenantGlb(cfg.speakerName || 'Warga', p.gender === 'female');
      p.customGlbUrl = glb.url;
      p.customGlbHeight = glb.height;
    }
  }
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
    onClose: () => {
      host.modalOpen = false;
      host.setTalkingStreetNpc(null);
      host.setTalkingTenantRoom(null);
      if (host.started) host.setControlsEnabled(true);
      nextCfg.onClose?.();
    },
  });
}
