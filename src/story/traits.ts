// Label & penjelasan sifat anak kos (dipakai di HP, dialog, dan arc cerita).
// Dipindah dari `story.ts` supaya teksnya bisa diedit tanpa membuka logika chapter.

import type { TenantTrait } from '../types';

export const TRAIT_LABELS: Record<TenantTrait, { label: string; desc: string; color: string }> = {
  rapi: { label: 'Rapi', desc: 'Kamar jarang kotor, sensitif sama kebisingan & kebersihan.', color: '#0284c7' },
  jorok: { label: 'Jorok', desc: 'Sering ninggalin sampah, tapi santai soal fasilitas.', color: '#b45309' },
  berisik: { label: 'Berisik', desc: 'Sering pulang malam/rame, gampang bikin tetangga komplain.', color: '#dc2626' },
  pelit: { label: 'Pelit', desc: 'Peluang telat bayar paling tinggi, sensitif sama kenaikan sewa.', color: '#7c3aed' },
  ramah: { label: 'Ramah', desc: 'Suka bantu & kasih review bagus, tapi gampang sakit hati kalau dibentak.', color: '#15803d' },
};
