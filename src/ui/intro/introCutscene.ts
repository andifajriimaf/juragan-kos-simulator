import type { Scene, Group, WebGLRenderer } from 'three';
import type { BankTransaction, GameState, StarterTraitId } from '../../types.ts';
import { sfx } from '../../audio/index.ts';
import { renderIntroLetterModalHtml } from '../modals/introLetterModal.ts';
import {
  HENDRA_MESSAGE, INTRO_MEMORY,
  isIntroMotivation,
  isStarterTrait,
  selectIntroStart,
  type IntroMotivation,
} from '../../story/introNarrative.ts';
import { isReducedMotionActive } from '../settings/motionPref.ts';
import { clamp, CUES, ease, HomecomingTimeline, type Step } from './homecoming/timeline';
import type { HomecomingDirector } from './homecoming/director';
import './homecoming/homecoming.css';

interface IntroHost {
  state: GameState;
  world: Scene;
  room: Group;
  renderer: WebGLRenderer;
  clampRating(delta: number): void;
  logBankTx(desc: string, amount: number, category: BankTransaction['category']): void;
  save(): void;
  meet(): void;
}

export class Homecoming {
  private readonly panel = document.createElement('section');
  private readonly clock: HomecomingTimeline;
  private readonly skip = document.createElement('button');
  private readonly action = document.createElement('button');
  private readonly target = document.createElement('button');
  private readonly caption = document.createElement('div');
  private readonly curtain = document.createElement('div');
  private readonly objective = document.createElement('div');
  private readonly book = document.createElement('div');
  private director?: HomecomingDirector;
  private pending = true;
  private timeout = 0;
  private disposed = false;
  private stopScore?: () => void;
  private renderedStep?: Step;
  private renderedAspect = 0;
  private line = '';
  private trait: StarterTraitId;
  private motivation: IntroMotivation;

  constructor(private readonly host: IntroHost) {
    const { state } = host;
    const selected = isStarterTrait(state.starterTrait);
    this.trait = state.starterTrait ?? 'ramah';
    this.motivation = state.introNarrative?.motivation ?? 'warisan';
    const reducedMotion = isReducedMotionActive();
    this.clock = new HomecomingTimeline(selected, reducedMotion);
    this.panel.className = 'homecoming';
    if (reducedMotion) {
      this.panel.classList.add('hc-reduced');
    }
    this.panel.setAttribute('aria-label', 'Pulang ke RT 04');
    this.caption.className = 'hc-caption';
    this.caption.setAttribute('aria-live', 'polite');
    this.curtain.className = 'hc-curtain';
    this.objective.className = 'hc-objective';
    this.skip.id = 'btn-skip-intro-cin';
    this.skip.textContent = 'Lewati ›';
    this.action.id = 'hc-action';
    this.target.id = 'hc-target';
    this.target.textContent = '◆';
    this.book.className = 'hc-book';
    this.panel.append(this.caption, this.objective, this.action, this.target, this.book, this.curtain, this.skip);
    document.body.append(this.panel);
    document.body.classList.add('hc-active');
    this.panel.dataset.step = 'loading';
    this.skip.hidden = this.clock.step !== 'arrival';
    this.skip.onclick = () => {
      if (this.pending) {
        this.clock.advance('arrival');
        this.skip.hidden = true;
        return;
      }
      this.advance(this.clock.step);
    };
    this.action.onclick = this.target.onclick = () => this.advance(this.clock.step);
    this.book.onclick = (event) => this.choose(event);
    this.timeout = window.setTimeout(() => this.fallback(), 9000);
    if (!selected) this.showMessage();
    void this.load();
  }

  private showMessage() {
    const message = document.createElement('section');
    message.className = 'hc-message';
    message.innerHTML = `<article><small>DI PERANTAUAN · SORE ITU</small>
      <p>${INTRO_MEMORY}</p>
      <blockquote><strong>Pak RT Hendra · WhatsApp</strong>${HENDRA_MESSAGE}</blockquote>
      <footer><button type="button">Lewati</button><button type="button" id="hc-reply">Pak, saya pulang malam ini.</button></footer></article>`;
    this.panel.dataset.step = 'message';
    this.skip.hidden = this.target.hidden = this.action.hidden = true;
    message.onclick = event => {
      const button = event.target;
      if (!(button instanceof HTMLButtonElement)) return;
      if (!button.id) this.clock.advance('arrival');
      message.remove();
      this.panel.dataset.step = 'loading';
      this.skip.hidden = this.clock.step !== 'arrival';
    };
    this.panel.append(message);
  }

  private async load() {
    const female = this.host.state.player.gender === 'female' || !!this.host.state.player.useIbuKosModel;
    try {
      const { loadCast, HomecomingDirector } = await import('./homecoming/director');
      if (!this.pending || this.disposed) return;
      const cast = await loadCast(female);
      if (!this.pending || this.disposed) return;
      this.director = new HomecomingDirector(this.host.world, this.host.room, female, cast);
      window.clearTimeout(this.timeout);
      this.pending = false;
    } catch (error) {
      this.fallback(error);
    }
  }

  private fallback(error?: unknown) {
    if (this.disposed) return;
    console.warn('Kepulangan memakai mode ringan', error ?? 'waktu muat habis');
    window.clearTimeout(this.timeout);
    this.pending = false;
    this.director?.dispose();
    this.director = undefined;
    this.panel.classList.add('hc-simple');
    if (this.clock.step === 'arrival') this.advance('arrival');
    this.renderedStep = undefined;
  }

  private choose(event: MouseEvent) {
    const button = event.target instanceof Element ? event.target.closest('button') : null;
    if (!button) return;
    if (button.id === 'hc-keep') {
      this.advance('letter');
      return;
    }
    if (this.clock.step !== 'choices') return;
    const { trait, motivation } = button.dataset;
    if (isStarterTrait(trait)) this.trait = trait;
    else if (isIntroMotivation(motivation)) this.motivation = motivation;
    else if (button.id === 'btn-start-intro-walk') {
      const { state } = this.host;
      if (selectIntroStart(state, this.trait, this.motivation)) {
        if (this.trait === 'ramah') this.host.clampRating(0.15);
        if (this.trait === 'hemat') {
          state.money += 50_000;
          this.host.logBankTx('Tabungan Awal (Bakat Hemat)', 50_000, 'lainnya');
        }
      }
      this.advance('choices');
      this.host.save();
      return;
    } else return;
    for (const item of button.parentElement!.querySelectorAll('button'))
      item.setAttribute('aria-pressed', String(item === button));
    sfx.playClick();
  }

  private advance(step: Step) {
    if (this.disposed || (this.renderedStep !== step && !this.pending && step !== 'arrival')) return;
    this.clock.advance(step);
    sfx.playClick();
  }

  private showStep(step: Step) {
    this.panel.dataset.step = step;
    this.renderedStep = step;
    if (step !== 'arrival') {
      this.stopScore?.();
      this.stopScore = undefined;
    }
    const desk = step === 'desk',
      door = step === 'door',
      quest = desk || door;
    this.skip.hidden = step !== 'arrival' && step !== 'approach' && step !== 'departure';
    this.target.hidden = this.action.hidden = this.objective.hidden = !quest;
    if (quest) {
      this.objective.textContent = desk ? 'Surat titipan Pak RT di meja' : 'Temui Pak RT di luar';
      this.action.textContent = desk ? 'Baca surat' : 'Keluar';
      this.target.setAttribute('aria-label', this.objective.textContent);
    }
    if (step === 'letter')
      this.book.innerHTML = renderIntroLetterModalHtml(this.host.state.player.name, this.trait, this.motivation);
    if (step === 'greeting') this.host.meet();
  }

  private captions(t: number) {
    let title = '',
      line = '',
      opacity = 1;
    if (t < 1.84) {
      title = 'RT 04   •   21.30 WIB';
      line = 'Pulang';
      opacity = ease(t / 0.47) * ease((1.84 - t) / 0.28);
    } else if (t > 3.8 && t < 5.86) {
      title = 'Pengemudi ojol';
      line = 'Sudah sampai, Kak.';
    } else if (t >= 5.92 && t < 7.6) {
      title = 'Juragan';
      line = 'Terima kasih, Pak.';
    } else if (t >= 8.16 && t < 10.68) {
      title = 'Juragan';
      line = 'Akhirnya… aku pulang.';
    } else if (t >= 15.36 && t < 18) {
      title = 'Hari 1   •   07.30 WIB';
      line = 'Keesokan pagi';
      opacity = ease((t - 15.36) / 0.6) * ease((18 - t) / 0.4);
    } else if (t >= 37.08 && t < CUES.greeting) {
      title = 'Pak RT Hendra';
      line = 'Pagi, Nak. Tidurmu nyenyak?';
    }
    if (this.line !== line) {
      this.line = line;
      this.caption.classList.toggle('hc-title', t < 1.84 || (t >= 15 && t < 18));
      this.caption.innerHTML = line ? `<small>${title}</small>${line}` : '';
    }
    this.caption.style.opacity = String(opacity);
    this.curtain.style.opacity = String(
      clamp(
        Math.max(
          1 - t / 0.53,
          1 - Math.abs(t - 11) / 0.37,
          1 - Math.abs(t - 15) / 0.59,
          1 - Math.abs(t - 18) / 0.29,
          1 - Math.abs(t - 35) / 0.35,
        ),
      ),
    );
  }

  update(seconds: number, aspect: number) {
    if (this.disposed || this.pending || this.panel.dataset.step === 'message') return;
    const clock = this.clock;
    if (!this.director && (clock.step === 'departure' || clock.step === 'approach')) clock.advance(clock.step);
    clock.tick(seconds);
    const { step, time } = clock;
    // No GPU work while waiting for a tap or reading the book.
    if (
      this.renderedStep === step &&
      aspect === this.renderedAspect &&
      step !== 'arrival' &&
      step !== 'departure' &&
      step !== 'approach'
    )
      return;
    this.renderedAspect = aspect;
    try {
      this.director?.draw(this.host.renderer, aspect, time, this.target);
    } catch (error) {
      this.fallback(error);
      return;
    }
    this.captions(time);
    if (this.renderedStep !== step) {
      this.showStep(step);
      if (step === 'arrival') {
        try {
          this.stopScore = sfx.playHomecoming(() => this.clock.time);
        } catch {
          /* Audio is optional. */
        }
      }
    }
  }

  dispose() {
    this.disposed = true;
    window.clearTimeout(this.timeout);
    this.stopScore?.();
    this.director?.dispose();
    this.panel.remove();
    document.body.classList.remove('hc-active');
  }
}
