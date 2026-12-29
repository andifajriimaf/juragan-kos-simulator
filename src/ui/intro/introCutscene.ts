import type { BankTransaction, GameState, StarterTraitId } from '../../types.ts';
import { sfx } from '../../audio/index.ts';
import { renderIntroLetterModalHtml } from '../modals/introLetterModal.ts';
import { isIntroMotivation, isStarterTrait, selectIntroStart, type IntroMotivation } from '../../story/introNarrative.ts';
import { isReducedMotionActive } from '../settings/motionPref.ts';

export interface IntroCutsceneHost {
  readonly state: GameState;
  setPakRtIntroLocked(locked: boolean): void;
  setControlsEnabled(enabled: boolean): void;
  setPlayerStartTransform(x: number, y: number, z: number, yaw: number): void;
  setPlayerZ(z: number): void;
  setPlayerWalking(walking: boolean): void;
  setIntroWalkActive(active: boolean): void;
  setIntroCinState(active: boolean, elapsed?: number, doneCb?: (() => void) | null): void;
  clampRating(delta: number, source?: 'story' | 'routine' | 'upgrade' | 'cleanliness' | 'satisfaction'): void;
  logBankTx(desc: string, amount: number, category: BankTransaction['category']): void;
  save(): void;
  openModal(title: string, html: string): void;
  closeModal(): void;
  toast(msg: string, kind?: 'ok' | 'warn' | 'danger'): void;
  startPakRtIntro(onArrive: () => void): void;
  showStoryPrologue(): void;
}

/** Efek tirai fajar pagi saat cutscene pembuka Hari 1 mulai berjalan. */
export function playIntroMorningFade(): void {
  document.getElementById('intro-morning-fade')?.remove();
  const curtain = document.createElement('div');
  curtain.id = 'intro-morning-fade';
  curtain.style.cssText =
    'position:fixed;inset:0;z-index:410;pointer-events:none;' +
    'background:radial-gradient(circle at 50% 35%,rgba(254,243,199,0.35),rgba(28,25,23,0.92));' +
    'opacity:1;transition:opacity 0.9s ease-out;';
  document.body.appendChild(curtain);
  sfx.playBell();
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      curtain.style.opacity = '0';
    });
  });
  window.setTimeout(() => curtain.remove(), 950);
}

/**
 * Menjalankan rangkaian cutscene intro Hari 1: surat wasiat + pilih bakat awal,
 * jalan kaki masuk gerbang kos, tombol Lewati, hingga dialog prolog Pak RT.
 */
export function runIntroCutscene(host: IntroCutsceneHost): void {
  host.setPakRtIntroLocked(true);
  document.body.classList.add('cutscene-locked');
  host.setControlsEnabled(false);
  host.setPlayerStartTransform(0.0, 0.02, 7.05, Math.PI);
  const traitLocked = isStarterTrait(host.state.starterTrait);
  let selectedTrait: StarterTraitId = traitLocked && host.state.starterTrait ? host.state.starterTrait : 'ramah';
  let motivation: IntroMotivation = host.state.introNarrative?.motivation ?? 'warisan';
  let walkStarted = false;

  const beginWalk = () => {
    if (walkStarted) return;
    walkStarted = true;
    document.getElementById('modal-close')?.removeEventListener('click', beginWalk);
    sfx.playClick();
    const applyBonus = selectIntroStart(host.state, selectedTrait, motivation);
    if (applyBonus && selectedTrait === 'ramah') {
      host.clampRating(0.15, 'story');
    } else if (applyBonus && selectedTrait === 'hemat') {
      host.state.money += 50_000;
      host.logBankTx('Tabungan Awal (Bakat Hemat)', 50_000, 'lainnya');
    }
    host.save();
    host.closeModal();
    host.setControlsEnabled(false);
    const reducedMotion = isReducedMotionActive();
    const traitLabel =
      selectedTrait === 'ramah'
        ? 'Bakat Ramah (+0,15 Rating)'
        : selectedTrait === 'cekatan'
          ? 'Bakat Cekatan (Hemat 20% Energi)'
          : 'Bakat Hemat (+Rp 50rb Modal)';
    host.toast(`Hari 1 dimulai · ${traitLabel}`);

    let pakRtArrived = false;
    let cinDone = false;
    let prologueOpened = false;
    let fallbackTimer: number | undefined;
    const removeSkipBtn = () => document.getElementById('btn-skip-intro-cin')?.remove();
    const openPrologueOnce = () => {
      if (prologueOpened) return;
      prologueOpened = true;
      window.clearTimeout(fallbackTimer);
      host.setIntroCinState(false, undefined, null);
      removeSkipBtn();
      host.showStoryPrologue();
    };

    if (reducedMotion) {
      // Kurangi Animasi: tanpa tirai fajar, jalan otomatis, & sapuan kamera 3D.
      host.setIntroWalkActive(false);
      host.setPlayerWalking(false);
      host.setPlayerZ(3.72);
      cinDone = true;
    } else {
      playIntroMorningFade();
      host.setPlayerWalking(true);
      host.setIntroWalkActive(true);
      host.setIntroCinState(true, 0, () => {
        cinDone = true;
        host.setIntroCinState(false, undefined, null);
        removeSkipBtn();
        if (pakRtArrived) openPrologueOnce();
      });
    }

    removeSkipBtn();
    const skipBtn = document.createElement('button');
    skipBtn.id = 'btn-skip-intro-cin';
    skipBtn.type = 'button';
    skipBtn.textContent = 'Lewati ⏭';
    skipBtn.style.cssText =
      'position:fixed;right:16px;bottom:16px;z-index:430;padding:8px 14px;border-radius:999px;' +
      'border:1px solid rgba(255,255,255,0.35);background:rgba(28,25,23,0.72);color:#fefce8;' +
      'font-size:12.5px;font-weight:800;cursor:pointer;backdrop-filter:blur(4px);';
    skipBtn.addEventListener(
      'click',
      () => {
        sfx.playClick();
        host.setIntroWalkActive(false);
        host.setPlayerWalking(false);
        host.setPlayerZ(3.72);
        pakRtArrived = true;
        cinDone = true;
        openPrologueOnce();
      },
      { once: true }
    );
    document.body.appendChild(skipBtn);

    // Fallback untuk asset Pak RT yang lambat/gagal, tanpa menunggu tanpa batas.
    fallbackTimer = window.setTimeout(() => {
      if (prologueOpened) return;
      host.setIntroWalkActive(false);
      host.setPlayerWalking(false);
      host.setPlayerZ(3.72);
      openPrologueOnce();
    }, 12000);
    host.startPakRtIntro(() => {
      if (prologueOpened) return;
      host.setIntroWalkActive(false);
      host.setPlayerWalking(false);
      pakRtArrived = true;
      if (cinDone) openPrologueOnce();
    });
  };

  const renderLetter = (keepScroll = false) => {
    const body = document.getElementById('modal-body');
    const scrollTop = keepScroll ? body?.scrollTop ?? 0 : 0;
    const noteScroll = keepScroll ? body?.querySelector('.welcome-note')?.scrollTop ?? 0 : 0;
    const choicesScroll = keepScroll ? body?.querySelector('.welcome-choices')?.scrollTop ?? 0 : 0;
    host.openModal(
      'Surat dari Ayah dan Ibu',
      renderIntroLetterModalHtml(host.state.player.name, selectedTrait, motivation, traitLocked)
    );
    document.querySelectorAll<HTMLButtonElement>('#intro-trait-list .intro-trait-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const picked = btn.dataset.trait;
        if (traitLocked || !isStarterTrait(picked) || picked === selectedTrait) return;
        sfx.playClick();
        selectedTrait = picked;
        renderLetter(true);
      });
    });
    document.querySelectorAll<HTMLButtonElement>('.intro-motivation-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const picked = btn.dataset.motivation;
        if (!isIntroMotivation(picked) || picked === motivation) return;
        sfx.playClick();
        motivation = picked;
        renderLetter(true);
      });
    });
    document.getElementById('btn-start-intro-walk')?.addEventListener('click', beginWalk, { once: true });
    if (body && keepScroll) {
      body.scrollTop = scrollTop;
      const note = body.querySelector('.welcome-note');
      const choices = body.querySelector('.welcome-choices');
      if (note) note.scrollTop = noteScroll;
      if (choices) choices.scrollTop = choicesScroll;
    }
  };

  renderLetter();
  document.getElementById('modal-close')?.addEventListener('click', beginWalk, { once: true });
}
