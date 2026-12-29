import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  HUD_TOUR_STEPS,
  renderHudTourCard,
  setHudTourHighlight,
} from '../src/ui/help/hudTour.ts';

test('the tour has seven steps, each pointing at a HUD element', () => {
  assert.equal(HUD_TOUR_STEPS.length, 7);
  for (const step of HUD_TOUR_STEPS) {
    assert.match(step.selector, /^#/);
    assert.ok(step.title.length > 0);
    assert.ok(step.desc.length > 0);
  }
  assert.equal(new Set(HUD_TOUR_STEPS.map((s) => s.selector)).size, HUD_TOUR_STEPS.length);
});

test('the card shows the step number and a next button until the last step', () => {
  const first = renderHudTourCard(HUD_TOUR_STEPS[0], 0, HUD_TOUR_STEPS.length);
  assert.match(first, /Panduan Awal \(1\/7\)/);
  assert.match(first, /Lanjut →/);
  assert.match(first, /id="hud-tour-skip"/);

  const last = renderHudTourCard(HUD_TOUR_STEPS[6], 6, HUD_TOUR_STEPS.length);
  assert.match(last, /Panduan Awal \(7\/7\)/);
  assert.match(last, /Siap Main!/);
  assert.doesNotMatch(last, /Lanjut →/);
});

test('highlighted HUD stays visible but cannot be clicked until the tour finishes', () => {
  const css = readFileSync(resolve('src/style.css'), 'utf8');
  assert.match(
    css,
    /body\.hud-tour-active :is\([^)]*#hud-dock[^)]*\)[\s\S]*?pointer-events:\s*none\s*!important/
  );

  const mainSrc = readFileSync(resolve('src/main.ts'), 'utf8');
  assert.ok(mainSrc.includes("document.body.classList.add('hud-tour-active')"));
  assert.ok(mainSrc.includes("document.body.classList.remove('hud-tour-active')"));

  const inputSrc = readFileSync(resolve('src/ui/worldInputBindings.ts'), 'utf8');
  assert.ok(inputSrc.includes('if (host.hudTourActive) return;'));
});

test('setHudTourHighlight: menandai target & wadah stacking context-nya lalu melepas keduanya', () => {
  const targetClasses = new Set<string>();
  const hostClasses = new Set<string>();
  const toggleIn = (set: Set<string>) => (name: string, on: boolean) => {
    if (on) set.add(name);
    else set.delete(name);
  };
  const host = { classList: { toggle: toggleIn(hostClasses) } };
  const target = {
    classList: { toggle: toggleIn(targetClasses) },
    closest: (selector: string) => (selector.includes('#hud-left-stack') ? host : null),
  };
  const el = target as unknown as HTMLElement;

  setHudTourHighlight(el, true);
  assert.equal(targetClasses.has('hud-tour-highlight'), true);
  assert.equal(hostClasses.has('hud-tour-highlight-host'), true);

  setHudTourHighlight(el, false);
  assert.equal(targetClasses.has('hud-tour-highlight'), false);
  assert.equal(hostClasses.has('hud-tour-highlight-host'), false);

  // Target null (elemen HUD belum ada) tidak boleh melempar error.
  setHudTourHighlight(null, true);
});

test('kotak misi disorot kuning transparan di atas backdrop tur & tidak ikut pudar UX-28', () => {
  const css = readFileSync(resolve('src/style.css'), 'utf8');
  assert.match(css, /\.hud-tour-highlight\s*\{[\s\S]*?background-image:\s*linear-gradient\(rgba\(250,\s*204,\s*21,\s*0\.28\)/);
  assert.match(css, /\.hud-tour-highlight\s*\{[\s\S]*?inset 0 0 0 3px #facc15/);
  assert.match(
    css,
    /#hud-left-stack:has\(\.hud-tour-highlight\)[\s\S]*?overflow:\s*visible\s*!important/
  );
  assert.match(css, /body\.hud-tour-active #hud-left-stack[\s\S]*?opacity:\s*1;/);

  const mainSrc = readFileSync(resolve('src/main.ts'), 'utf8');
  assert.ok(mainSrc.includes('setHudTourHighlight(target, true)'));
  assert.ok(mainSrc.includes('setHudTourHighlight(this.elHudObjective, true)'));
  assert.ok(mainSrc.includes('this.hudTourOpen ||'));
  assert.ok(mainSrc.includes('this.onboardingGuideCardStage !== null'));
});

test('the Lari step spotlights the sprint button above the tour backdrop with the card out of the way', () => {
  const runStep = HUD_TOUR_STEPS[0];
  assert.equal(runStep.selector, '#touch-sprint-btn');
  assert.equal(runStep.cardPlacement, 'top');
  assert.match(runStep.desc, /🏃 Lari/);

  const css = readFileSync(resolve('src/style.css'), 'utf8');
  assert.match(css, /#touch-controls:has\(\.hud-tour-highlight\)[\s\S]*?z-index:\s*125/);
  assert.match(css, /#hud-tour-backdrop\.hud-tour-card-top\s*\{[\s\S]*?align-items:\s*flex-start/);
  assert.match(css, /body\.hud-tour-active #touch-controls[\s\S]*?opacity:\s*0\.35/);

  const mainSrc = readFileSync(resolve('src/main.ts'), 'utf8');
  assert.ok(mainSrc.includes("backdrop.classList.toggle('hud-tour-card-top', s.cardPlacement === 'top')"));
});

test('profil, jam dan keuangan ikut terangkat, progres mengikuti langkah', () => {
  const html = readFileSync(resolve('index.html'), 'utf8');
  for (const [i, step] of HUD_TOUR_STEPS.entries()) {
    assert.ok(html.includes(`id="${step.selector.split(' ')[0].slice(1)}"`));
    const card = renderHudTourCard(step, i, HUD_TOUR_STEPS.length);
    assert.equal(card.match(/class="filled"/g)?.length, i + 1);
  }
  const host = { classList: { toggle: (_name: string, on: boolean) => { raised = on; } } };
  let raised = false;
  const target = {
    classList: { toggle: () => {} },
    closest: (selector: string) => selector.includes('#hud-topbar') ? host : null,
  } as unknown as HTMLElement;
  setHudTourHighlight(target, true);
  assert.equal(raised, true);
  setHudTourHighlight(target, false);
  assert.equal(raised, false);
});
