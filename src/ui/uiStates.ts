// Komponen state UI konsisten: loading, empty, error.
// Markup memakai kelas `.ui-state` (token jarak/radius/teks di style.css) supaya
// semua layar punya tampilan state yang sama: ikon, judul, petunjuk, & role a11y.

import { escapeHtml } from './html.ts';

export type UiStateKind = 'loading' | 'empty' | 'error';

export interface UiStateMeta {
  readonly kind: UiStateKind;
  readonly icon: string;
  readonly role: 'status' | 'alert';
  readonly ariaLive: 'polite' | 'assertive';
}

export const UI_STATE_META: Readonly<Record<UiStateKind, UiStateMeta>> = {
  loading: { kind: 'loading', icon: '⏳', role: 'status', ariaLive: 'polite' },
  empty: { kind: 'empty', icon: '📭', role: 'status', ariaLive: 'polite' },
  error: { kind: 'error', icon: '⚠️', role: 'alert', ariaLive: 'assertive' },
};

export interface UiStateOptions {
  readonly hint?: string;
  readonly actionHtml?: string;
  readonly extraClass?: string;
  readonly icon?: string;
}

/** Render kartu state (loading/empty/error) dengan judul & petunjuk yang sudah di-escape. */
export function renderUiState(kind: UiStateKind, title: string, options: UiStateOptions = {}): string {
  const meta = UI_STATE_META[kind];
  const classes = options.extraClass
    ? `ui-state ui-state-${kind} ${options.extraClass}`
    : `ui-state ui-state-${kind}`;
  const icon = options.icon ?? meta.icon;
  const hintHtml = options.hint ? `<div class="ui-state-hint">${escapeHtml(options.hint)}</div>` : '';
  const actionHtml = options.actionHtml ?? '';
  return `<div class="${classes}" role="${meta.role}" aria-live="${meta.ariaLive}">
    <div class="ui-state-icon" aria-hidden="true">${icon}</div>
    <div class="ui-state-title">${escapeHtml(title)}</div>
    ${hintHtml}${actionHtml}
  </div>`;
}

/** State error layar HP: dipakai JuraganPhoneUI bila tab gagal dirender. */
export function renderPhoneErrorState(): string {
  return renderUiState('error', 'Layar HP gagal dimuat', {
    hint: 'Coba buka menu lain lalu kembali; bila masih kosong, muat ulang game.',
    extraClass: 'phone-empty ui-state-screen',
  });
}
