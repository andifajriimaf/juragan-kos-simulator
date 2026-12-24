import { START_SCENARIOS, normalizeScenarioSeed, parseScenarioChoice } from '../game/core/newRunScenario.ts';

export function renderStartScenarioFields(prefix = "start-scenario"): string {
  return `<div class="start-scenario-fields"><label for="${prefix}-choice">Skenario awal</label>
    <select id="${prefix}-choice" class="start-scenario-input">
      ${START_SCENARIOS.map(s => `<option value="${s.id}">${s.label} — ${s.desc}</option>`).join('')}
      <option value="acak">Acak berdasarkan seed</option>
    </select>
    <label for="${prefix}-seed">Seed (opsional)</label>
    <input id="${prefix}-seed" class="start-scenario-input" type="number" inputmode="numeric" placeholder="Acak jika kosong" />
    <small>Seed mengulang skenario awal, bukan seluruh jalannya permainan.</small></div>`;
}

export function readStartScenarioFields(prefix = "start-scenario") {
  const choice = document.getElementById(`${prefix}-choice`);
  const seed = document.getElementById(`${prefix}-seed`);
  return {
    choice: parseScenarioChoice(choice instanceof HTMLSelectElement ? choice.value : null),
    seed: normalizeScenarioSeed(seed instanceof HTMLInputElement ? seed.value : ''),
  };
}
