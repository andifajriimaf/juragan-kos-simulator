import type { GameState } from '../../types.ts';
import { createInitialState, createDefaultRiskState } from '../save/saveState.ts';
import type { DifficultyId } from './difficulty.ts';
import { ECONOMY_CONFIG } from '../../data/economyConfig.ts';

export const START_SCENARIOS = [
  { id: 'standar', label: 'Warisan Standar', desc: 'Awal cerita asli.' },
  { id: 'renovasi', label: 'Warisan Renovasi', desc: 'Tambahan modal kecil, satu lampu ekstra rusak.' },
  { id: 'utang', label: 'Warisan Berutang', desc: 'Modal lebih besar, pinjaman Rp 200.000.' },
  { id: 'komunitas', label: 'Dukungan Warga', desc: 'Reputasi lebih baik, modal lebih terbatas.' },
] as const;
export type StartScenarioId = typeof START_SCENARIOS[number]['id'];
export type StartScenarioChoice = StartScenarioId | 'acak';

export function parseScenarioChoice(raw: unknown): StartScenarioChoice {
  if (raw === 'acak') return raw;
  return START_SCENARIOS.find(s => s.id === raw)?.id ?? 'standar';
}

export function normalizeScenarioSeed(raw: string, random: () => number = Math.random): number {
  const parsed = raw.trim() === '' ? Math.floor(random() * 0x100000000) : Number(raw);
  return Number.isFinite(parsed) ? Math.trunc(parsed) >>> 0 : 0;
}

export function createScenarioState(difficulty: DifficultyId, choice: StartScenarioChoice, seed: number): GameState {
  const state = createInitialState(difficulty);
  const safeSeed = seed >>> 0;
  const roll = Math.imul(safeSeed ^ 0x9e3779b9, 2654435761) >>> 0;
  const selected = choice === 'acak' ? START_SCENARIOS[roll % START_SCENARIOS.length].id : choice;
  state.startScenario = { id: selected, seed: safeSeed };
  // Always preserve room 101's bed & room 103's tutorial lamp.
  if (selected === 'renovasi') {
    state.money += 50_000;
    state.rooms[1].lampBroken = true;
  } else if (selected === 'utang') {
    state.money += 150_000;
    state.risk = { ...createDefaultRiskState(), loanBalance: 200_000, loanSource: 'bank', loanInterestRate: ECONOMY_CONFIG.debt.bankMonthlyInterestRate };
  } else if (selected === 'komunitas') {
    state.money = Math.max(150_000, state.money - 25_000);
    state.reputation = 70;
  }
  return state;
}
