import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { HUD_TOUR_STEPS, renderHudTourCard } from '../src/ui/help/hudTour.ts';

test('the tour has five steps, each pointing at a HUD element', () => {
  assert.equal(HUD_TOUR_STEPS.length, 5);
  for (const step of HUD_TOUR_STEPS) {
    assert.match(step.selector, /^#/);
    assert.ok(step.title.length > 0);
    assert.ok(step.desc.length > 0);
  }
  assert.equal(new Set(HUD_TOUR_STEPS.map((s) => s.selector)).size, HUD_TOUR_STEPS.length);
});

test('the card shows the step number and a next button until the last step', () => {
  const first = renderHudTourCard(HUD_TOUR_STEPS[0], 0, HUD_TOUR_STEPS.length);
  assert.match(first, /Panduan Awal \(1\/5\)/);
  assert.match(first, /Lanjut →/);
  assert.match(first, /id="hud-tour-skip"/);

  const last = renderHudTourCard(HUD_TOUR_STEPS[4], 4, HUD_TOUR_STEPS.length);
  assert.match(last, /Panduan Awal \(5\/5\)/);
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
