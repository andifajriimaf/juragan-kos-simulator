import { applyWalkerTintColor, disposeWalkerTint } from '../../world/streetWalkerSwap';
import { escapeHtml } from '../html';
import {
  describeDecisionConsequence,
  dialogueKey,
  estimateTypingMs,
  getAutoSkipReadDialogs,
  isDialogueSeen,
  markDialogueSeen,
} from './dialogueExtras';
import { TEXT_SPEEDS, getTextSpeedId } from '../settings/textSpeed';

import { pushDialogueHistory, splitDialogueChoices, type DialogueHistoryLine } from './dialogueHistory';

import * as THREE from 'three';
import {
  AnimatedFbxCharacter,
  computeSkinnedBox3,
  quaterniusChars,
  QuaterniusCharOptions,
} from '../../world/QuaterniusCharacterLoader';
import { getTextSpeed, visibleChars } from '../settings/textSpeed';

export interface DialogueChoice {
  label: string;
  sublabel?: string;
  tone?: 'default' | 'primary' | 'success' | 'danger';
  disabled?: boolean;
  onSelect: () => void;
}

export interface DialogueOpenConfig {
  speakerName: string;
  speakerRole?: string;
  text: string;
  metaHtml?: string;
  portrait?: QuaterniusCharOptions;
  portraitImage?: string;
  choices: DialogueChoice[];
  onClose?: () => void;
}

export class NpcDialogueUI {
  private rootEl: HTMLElement;
  private portraitCanvas: HTMLCanvasElement;
  private portraitImg: HTMLImageElement;
  private nameplateEl: HTMLElement;
  private roleEl: HTMLElement;
  private textEl: HTMLElement;
  private metaEl: HTMLElement;
  private choicesEl: HTMLElement;
  private history: DialogueHistoryLine[] = [];
  private historyBtn: HTMLButtonElement | null = null;
  private historyPanel: HTMLElement | null = null;
  private nextBtn: HTMLButtonElement | null = null;
  private speedHintEl: HTMLElement | null = null;
  private lastSpeedUpAt = -1e9;
  private nextEnableTimer = 0;

  private renderer: THREE.WebGLRenderer | null = null;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private activeRig: AnimatedFbxCharacter | null = null;
  private loadSeq = 0;
  private tinted = false;
  private rafId = 0;
  private timer = new THREE.Timer();
  private isOpen = false;
  private onCloseCb: (() => void) | null = null;
  private typingTimer = 0;
  /**
   * Kunci klik-ganda: `close()` hanya menambah `.hidden`, tombol pilihan tetap menempel di DOM,
   * jadi dua event klik dari satu ketukan cepat masih bisa memicu `onSelect()` dua kali
   * (mis. terima sewa dua kali). Semua aksi pilihan dikunci sejenak per ketukan.
   */
  private lastChoiceAt = 0;
  private static readonly CHOICE_REENTRY_GUARD_MS = 250;
  private fullText = '';

  constructor() {
    this.rootEl = document.getElementById('rpg-dialogue-overlay')!;
    this.portraitCanvas = document.getElementById('rpg-portrait-canvas') as HTMLCanvasElement;
    this.portraitImg = document.getElementById('rpg-portrait-img') as HTMLImageElement;
    this.nameplateEl = document.getElementById('rpg-speaker-name')!;
    this.roleEl = document.getElementById('rpg-speaker-role')!;
    this.textEl = document.getElementById('rpg-dialogue-text')!;
    this.metaEl = document.getElementById('rpg-dialogue-meta')!;
    this.choicesEl = document.getElementById('rpg-dialogue-choices')!;

    // Riwayat percakapan (maks 6 bubble) & tombol lipat pilihan (UX-98, UX-99).
    this.historyBtn = document.createElement('button');
    this.historyBtn.type = 'button';
    this.historyBtn.className = 'rpg-history-btn';
    this.historyBtn.textContent = '🕘 Riwayat';
    this.historyBtn.addEventListener('click', () => this.toggleHistoryPanel());
    this.rootEl.appendChild(this.historyBtn);
    this.historyPanel = document.createElement('div');
    this.historyPanel.className = 'rpg-history-panel hidden';
    this.rootEl.appendChild(this.historyPanel);

    const isMobile =
      window.matchMedia?.('(pointer: coarse)').matches ||
      /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent);
    const isAndroid = /Android/i.test(navigator.userAgent);
    try {
      this.renderer = new THREE.WebGLRenderer({
        canvas: this.portraitCanvas,
        alpha: true,
        antialias: !isAndroid,
        powerPreference: isMobile ? 'low-power' : 'high-performance',
      });
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isAndroid ? 1.0 : 2));
      this.renderer.setSize(240, 290, false);
      this.renderer.outputColorSpace = THREE.SRGBColorSpace;
      this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
      this.renderer.toneMappingExposure = 1.18;
    } catch {
      this.renderer = null;
    }

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(29, 240 / 290, 0.05, 20);
    // Clean bust framing: full head, hair accessories, & shoulders centered without clipping
    this.camera.position.set(0.08, 1.48, 1.82);
    this.camera.lookAt(0, 1.38, 0);

    // Warm 3-point portrait studio lighting so the NPC looks vivid and lifelike
    const hemi = new THREE.HemisphereLight(0xfff7e6, 0x475569, 1.2);
    this.scene.add(hemi);
    const key = new THREE.DirectionalLight(0xfff1d6, 1.85);
    key.position.set(1.6, 2.6, 2.2);
    this.scene.add(key);
    const rim = new THREE.DirectionalLight(0xfbbf24, 1.0);
    rim.position.set(-1.8, 2.1, -1.6);
    this.scene.add(rim);

    document.getElementById('rpg-dialogue-close')?.addEventListener('click', () => {
      if (document.body.classList.contains('cutscene-locked')) return;
      this.close();
    });
    // Ketuk teks untuk langsung menampilkan seluruh teks (percepat ketikan)
    this.textEl.addEventListener('click', () => this.speedUpTyping());
  }

  private toggleHistoryPanel(): void {
    const panel = this.historyPanel;
    if (!panel) return;
    const wasHidden = panel.classList.contains('hidden');
    panel.classList.toggle('hidden', !wasHidden);
    if (wasHidden) this.refreshHistoryPanel();
  }

  private refreshHistoryPanel(): void {
    const panel = this.historyPanel;
    if (!panel) return;
    panel.innerHTML =
      this.history
        .map((h) => `<div class="rpg-history-line"><b>${escapeHtml(h.speaker)}:</b> ${escapeHtml(h.text)}</div>`)
        .join('') || '<div class="rpg-history-line">Belum ada percakapan sebelumnya.</div>';
  }

  /** Ketuk teks: langsung tampilkan seluruh teks; pilihan keputusan di-hold 250ms supaya tidak salah pilih. */
  private speedUpTyping(): void {
    this.finishTyping();
    this.lastSpeedUpAt = performance.now();
    this.enableNextBtn();
  }

  private enableNextBtn(): void {
    if (this.nextBtn) this.nextBtn.disabled = false;
  }

  public get visible(): boolean {
    return this.isOpen;
  }

  public open(cfg: DialogueOpenConfig) {
    this.isOpen = true;
    this.onCloseCb = cfg.onClose ?? null;
    this.nameplateEl.textContent = cfg.speakerName;
    if (cfg.speakerRole) {
      this.roleEl.textContent = cfg.speakerRole;
      this.roleEl.classList.remove('hidden');
    } else {
      this.roleEl.classList.add('hidden');
    }
    this.textEl.setAttribute('aria-label', cfg.text);
    this.textEl.setAttribute('role', 'group');
    this.textEl.textContent = cfg.text;
    this.textEl.scrollTop = 0;
    this.metaEl.scrollTop = 0;
    this.startTyping(cfg.text);
    pushDialogueHistory(this.history, cfg.speakerName, cfg.text);
    this.refreshHistoryPanel();

    // Penanda dialog sudah pernah dibaca → tombol "Lewati dialog" (UX-105).
    const key = dialogueKey(cfg.speakerName, cfg.text);
    const seenBefore = isDialogueSeen(key);
    markDialogueSeen(key);
    const isDecision = cfg.choices.length > 0;
    if (seenBefore && !isDecision && getAutoSkipReadDialogs()) {
      this.close();
      return;
    }

    if (cfg.metaHtml) {
      this.metaEl.innerHTML = cfg.metaHtml;
      this.metaEl.classList.remove('hidden');
    } else {
      this.metaEl.innerHTML = '';
      this.metaEl.classList.add('hidden');
    }

    this.choicesEl.innerHTML = '';
    this.lastChoiceAt = 0;
    const { primary, extra } = splitDialogueChoices(cfg.choices);
    type ChoiceT = (typeof cfg.choices)[number];
    const makeChoiceBtn = (choice: ChoiceT): HTMLButtonElement => {
      const btn = document.createElement('button');
      btn.className = `rpg-choice-btn tone-${choice.tone ?? 'default'}`;
      if (choice.disabled) btn.disabled = true;
      const cons = describeDecisionConsequence(choice.label);
      btn.innerHTML = `
        <span class="rpg-choice-arrow">▸</span>
        <span class="rpg-choice-body">
          <span class="rpg-choice-label">${choice.label}</span>
          ${choice.sublabel ? `<span class="rpg-choice-sub">${choice.sublabel}</span>` : ''}
          ${cons ? `<span class="rpg-choice-consequence">${escapeHtml(cons.text)}</span>` : ''}
        </span>
      `;
      let consumed = false;
      btn.addEventListener('click', () => {
        if (choice.disabled || consumed) return;
        const now = performance.now();
        if (now - this.lastSpeedUpAt < 250) return;
        if (now - this.lastChoiceAt < NpcDialogueUI.CHOICE_REENTRY_GUARD_MS) return;
        consumed = true;
        this.lastChoiceAt = now;
        choice.onSelect();
      });
      return btn;
    };
    for (const choice of primary) this.choicesEl.appendChild(makeChoiceBtn(choice));
    if (extra.length > 0) {
      // Pilihan ekstra dilipat supaya dialog tidak penuh tombol di HP landscape pendek (UX-99).
      const more = document.createElement('button');
      more.type = 'button';
      more.className = 'rpg-choice-btn rpg-choice-more tone-default';
      more.innerHTML = `
        <span class="rpg-choice-arrow">▸</span>
        <span class="rpg-choice-body">
          <span class="rpg-choice-label">Pilihan lain (${extra.length})</span>
          <span class="rpg-choice-sub">Tampilkan ${extra.length} pilihan lainnya</span>
        </span>
      `;
      more.addEventListener('click', () => {
        more.remove();
        for (const choice of extra) this.choicesEl.appendChild(makeChoiceBtn(choice));
      });
      this.choicesEl.appendChild(more);
    }

    // Dialog narasi (tanpa pilihan): tombol "Lanjut ▸" sendiri, bukan tombol X di pojok (UX-100).
    this.nextBtn = null;
    if (cfg.choices.length === 0) {
      const next = document.createElement('button');
      next.type = 'button';
      next.className = 'rpg-next-btn';
      next.textContent = 'Lanjut ▸';
      next.disabled = true;
      next.addEventListener('click', () => {
        if (next.disabled) return;
        this.close();
      });
      this.choicesEl.appendChild(next);
      this.nextBtn = next;
      const msPerChar = TEXT_SPEEDS[getTextSpeedId(localStorage)].msPerChar;
      const waitMs = estimateTypingMs(cfg.text, msPerChar);
      if (this.nextEnableTimer) window.clearTimeout(this.nextEnableTimer);
      this.nextEnableTimer = window.setTimeout(() => this.enableNextBtn(), waitMs);
      if (seenBefore) {
        const skip = document.createElement('button');
        skip.type = 'button';
        skip.className = 'rpg-skip-read-btn';
        skip.textContent = '⏭ Lewati dialog';
        skip.addEventListener('click', () => this.close());
        this.choicesEl.appendChild(skip);
      }
    }
    if (!this.speedHintEl) {
      const hint = document.createElement('div');
      hint.className = 'rpg-speed-hint';
      hint.textContent = 'Ketuk teks untuk percepat';
      this.rootEl.appendChild(hint);
      this.speedHintEl = hint;
    }

    this.rootEl.classList.remove('hidden');
    this.resetPortrait();
    // Always prefer the live 3D GLB portrait matching the exact in-world character model!
    if (this.renderer && cfg.portrait) {
      this.portraitImg.classList.add('hidden');
      this.portraitCanvas.classList.remove('hidden');
      this.loadPortrait(cfg.portrait);
      this.startLoop();
    } else if (cfg.portraitImage && !cfg.portrait?.customGlbUrl) {
      this.portraitImg.src = cfg.portraitImage;
      this.portraitImg.classList.remove('hidden');
      this.portraitCanvas.classList.add('hidden');
      this.stopLoop();
    } else {
      this.portraitImg.classList.add('hidden');
      this.portraitCanvas.classList.add('hidden');
      this.stopLoop();
    }
  }

  public close(silent = false) {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.stopTyping();
    this.rootEl.classList.add('hidden');
    this.stopLoop();
    this.resetPortrait();
    const cb = this.onCloseCb;
    this.onCloseCb = null;
    if (!silent) cb?.();
  }

  private stopTyping() {
    if (this.typingTimer) {
      clearInterval(this.typingTimer);
      this.typingTimer = 0;
    }
  }

  /** Tampilkan teks sedikit-sedikit sesuai setelan kecepatan; ketuk untuk langsung penuh. */
  private startTyping(text: string) {
    this.stopTyping();
    this.fullText = text;
    const msPerChar = getTextSpeed(typeof localStorage !== 'undefined' ? localStorage : undefined).msPerChar;
    if (msPerChar <= 0 || text.length === 0) {
      this.textEl.textContent = text;
      return;
    }
    const started = performance.now();
    this.textEl.textContent = text.slice(0, visibleChars(0, text.length, msPerChar));
    this.typingTimer = window.setInterval(() => {
      const shown = visibleChars(performance.now() - started, text.length, msPerChar);
      this.textEl.textContent = text.slice(0, shown);
      if (shown >= text.length) this.stopTyping();
    }, Math.max(16, msPerChar));
  }

  /** Ketuk kotak dialog: seluruh teks langsung tampil. */
  private finishTyping() {
    if (!this.typingTimer) return;
    this.stopTyping();
    this.textEl.textContent = this.fullText;
  }

  private resetPortrait() {
    ++this.loadSeq;
    if (!this.activeRig) return;
    this.scene.remove(this.activeRig.group);
    this.activeRig.dispose?.();
    if (this.tinted) disposeWalkerTint(this.activeRig.group);
    this.tinted = false;
    this.activeRig = null;
    this.renderer?.clear();
  }

  private loadPortrait(opts: QuaterniusCharOptions) {
    const seq = this.loadSeq;
    quaterniusChars
      .createAsync(opts)
      .then((rig) => {
        if (seq !== this.loadSeq) {
          rig.dispose?.();
          return;
        }
        if (opts.walkerTint !== undefined) {
          applyWalkerTintColor(rig.group, opts.walkerTint);
          this.tinted = true;
        }
        rig.group.position.set(0, 0, 0);
        // Angle slightly toward the dialogue box (3/4 bust portrait like RPG/VN games!)
        rig.group.rotation.y = 0.28;
        rig.setWalking(false);
        this.scene.add(rig.group);
        this.activeRig = rig;
        // Auto-frame portrait camera to the rig's actual top height so Ibu Kos & all GLBs never clip their face/head!
        rig.group.updateMatrixWorld(true);
        const box = computeSkinnedBox3(rig.group);
        if (Number.isFinite(box.max.y) && box.max.y > 0.8) {
          const headY = Math.max(1.15, box.max.y - 0.22);
          this.camera.position.set(0.08, headY + 0.06, 1.84);
          this.camera.lookAt(0, headY - 0.02, 0);
        }
      })
      .catch(() => {
        if (seq !== this.loadSeq) return;
        this.stopLoop();
        this.resetPortrait();
        this.portraitCanvas.classList.add('hidden');
      });
  }

  private startLoop() {
    if (this.rafId) return;
    this.timer.update();
    let lastDraw = 0;
    const tick = (now = performance.now()) => {
      if (!this.isOpen) {
        this.rafId = 0;
        return;
      }
      this.rafId = requestAnimationFrame(tick);
      if (now - lastDraw < 50) return; // Cap 3D bust portrait ~20 FPS (halus & adem di HP)
      lastDraw = now;
      this.timer.update(now);
      const dt = Math.min(this.timer.getDelta(), 0.08);
      this.activeRig?.update(dt);
      this.renderer?.render(this.scene, this.camera);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  private stopLoop() {
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = 0;
    }
  }

  public dispose() {
    this.stopLoop();
    this.resetPortrait();
    if (this.renderer) {
      this.renderer.dispose();
      this.renderer.forceContextLoss();
      this.renderer = null;
    }
  }
}
