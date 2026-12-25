// Tekstur kanvas khusus interior Rumah Juragan: foto keluarga, jam dinding, kalender
// meja, halaman buku kas, karpet tenun, & keset pintu. Dibuat sekali per dunia dan
// ditandai shared agar tidak dibuang ganda saat teardown.

import * as THREE from 'three';
import { makeCanvasTexture } from './kosUtils';

/** Foto keluarga kecil di dinding: langit hangat, rumah, & tiga sosok sederhana. */
export function makeFamilyPhotoTexture(): THREE.CanvasTexture {
  return makeCanvasTexture(128, 96, (ctx, w, h) => {
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#bae6fd');
    sky.addColorStop(0.62, '#fde68a');
    sky.addColorStop(1, '#fdba74');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#fbbf24';
    ctx.beginPath();
    ctx.arc(w - 24, 22, 10, 0, Math.PI * 2);
    ctx.fill();
    // Rumah kos kecil di latar.
    ctx.fillStyle = '#b45309';
    ctx.beginPath();
    ctx.moveTo(14, 58);
    ctx.lineTo(38, 32);
    ctx.lineTo(62, 58);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#fef3c7';
    ctx.fillRect(18, 56, 40, 24);
    ctx.fillStyle = '#92400e';
    ctx.fillRect(32, 64, 12, 16);
    // Tiga sosok keluarga di depan rumah.
    const people: ReadonlyArray<readonly [number, string]> = [
      [78, '#1d4ed8'],
      [96, '#b91c1c'],
      [112, '#166534'],
    ];
    for (const [px, color] of people) {
      ctx.fillStyle = '#f6d5b8';
      ctx.beginPath();
      ctx.arc(px, 56, 6.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(px - 9, 88);
      ctx.lineTo(px - 6, 64);
      ctx.lineTo(px + 6, 64);
      ctx.lineTo(px + 9, 88);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = '#4d7c0f';
    ctx.beginPath();
    ctx.arc(8, 82, 12, 0, Math.PI * 2);
    ctx.fill();
  });
}

/** Jam dinding bundar: angka 1–12, jarum jam & menit, plus jarum detik merah. */
export function makeClockFaceTexture(): THREE.CanvasTexture {
  return makeCanvasTexture(256, 256, (ctx, w, h) => {
    const c = w / 2;
    ctx.fillStyle = '#fdf8ec';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#f5ecd8';
    ctx.beginPath();
    ctx.arc(c, h / 2, w * 0.45, 0, Math.PI * 2);
    ctx.fill();

    // Tanda menit & jam.
    for (let i = 0; i < 60; i++) {
      const a = (i / 60) * Math.PI * 2 - Math.PI / 2;
      const major = i % 5 === 0;
      const outer = w * 0.43;
      const inner = major ? w * 0.37 : w * 0.405;
      ctx.strokeStyle = major ? '#3f2a17' : 'rgba(63,42,23,0.45)';
      ctx.lineWidth = major ? 4 : 1.6;
      ctx.beginPath();
      ctx.moveTo(c + Math.cos(a) * inner, h / 2 + Math.sin(a) * inner);
      ctx.lineTo(c + Math.cos(a) * outer, h / 2 + Math.sin(a) * outer);
      ctx.stroke();
    }
    // Angka jam.
    ctx.fillStyle = '#3f2a17';
    ctx.font = 'bold 26px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let n = 1; n <= 12; n++) {
      const a = (n / 12) * Math.PI * 2 - Math.PI / 2;
      ctx.fillText(String(n), c + Math.cos(a) * w * 0.3, h / 2 + Math.sin(a) * w * 0.3);
    }
    // Jarum jam menunjukkan pukul 20.10 (malam yang tenang).
    const minuteA = (10 / 60) * Math.PI * 2 - Math.PI / 2;
    const hourA = ((8 + 10 / 60) / 12) * Math.PI * 2 - Math.PI / 2;
    ctx.strokeStyle = '#1f2937';
    ctx.lineCap = 'round';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.moveTo(c, h / 2);
    ctx.lineTo(c + Math.cos(hourA) * w * 0.19, h / 2 + Math.sin(hourA) * w * 0.19);
    ctx.stroke();
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(c, h / 2);
    ctx.lineTo(c + Math.cos(minuteA) * w * 0.29, h / 2 + Math.sin(minuteA) * w * 0.29);
    ctx.stroke();
    ctx.strokeStyle = '#b91c1c';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(c, h / 2 + w * 0.05);
    ctx.lineTo(c + Math.cos(minuteA + 1.4) * w * 0.33, h / 2 + Math.sin(minuteA + 1.4) * w * 0.33);
    ctx.stroke();
    ctx.fillStyle = '#1f2937';
    ctx.beginPath();
    ctx.arc(c, h / 2, 8, 0, Math.PI * 2);
    ctx.fill();
  });
}

/** Kalender dinding/meja: kepala merah marun, kolom hari, & tanggal yang dilingkari. */
export function makeCalendarTexture(): THREE.CanvasTexture {
  return makeCanvasTexture(192, 256, (ctx, w, h) => {
    ctx.fillStyle = '#fffdf7';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#8c3b2e';
    ctx.fillRect(0, 0, w, 54);
    ctx.fillStyle = '#fff7ea';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 26px sans-serif';
    ctx.fillText('AGENDA', w / 2, 23);
    ctx.font = '600 12px sans-serif';
    ctx.fillText('JADWAL KOS', w / 2, 43);

    // Nama hari (Minggu–Sabtu).
    const days = ['M', 'S', 'S', 'R', 'K', 'J', 'S'];
    ctx.font = 'bold 12px sans-serif';
    ctx.fillStyle = '#7c2d12';
    const colW = (w - 24) / 7;
    for (let d = 0; d < 7; d++) {
      ctx.fillText(days[d], 12 + colW * (d + 0.5), 70);
    }
    // Kisi tanggal.
    const gridTop = 82;
    const rowH = (h - gridTop - 12) / 5;
    ctx.strokeStyle = 'rgba(124,45,18,0.25)';
    ctx.lineWidth = 1;
    for (let r = 0; r <= 5; r++) {
      ctx.beginPath();
      ctx.moveTo(12, gridTop + rowH * r);
      ctx.lineTo(w - 12, gridTop + rowH * r);
      ctx.stroke();
    }
    for (let cIdx = 0; cIdx <= 7; cIdx++) {
      ctx.beginPath();
      ctx.moveTo(12 + colW * cIdx, gridTop);
      ctx.lineTo(12 + colW * cIdx, h - 12);
      ctx.stroke();
    }
    ctx.font = '11px sans-serif';
    ctx.fillStyle = '#44403c';
    for (let d = 1; d <= 31; d++) {
      const idx = d + 2;
      const row = Math.floor(idx / 7);
      const col = idx % 7;
      if (row > 4) continue;
      const x = 12 + colW * (col + 0.5);
      const y = gridTop + rowH * (row + 0.5);
      ctx.fillText(String(d), x, y);
      if (d === 17) {
        ctx.strokeStyle = '#dc2626';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(x, y, 9, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    // Catatan kecil di bawah.
    ctx.fillStyle = '#57534e';
    ctx.font = 'italic 10px sans-serif';
    ctx.fillText('cek kamar & tagihan', w / 2, h - 6);
  });
}

/** Halaman buku kas terbuka: garis akuntansi, judul, & coretan catatan tangan. */
export function makeLedgerPageTexture(): THREE.CanvasTexture {
  return makeCanvasTexture(512, 256, (ctx, w, h) => {
    ctx.fillStyle = '#fbf5e4';
    ctx.fillRect(0, 0, w, h);
    // Bayangan punggung buku di tengah.
    const gutter = ctx.createLinearGradient(w / 2 - 22, 0, w / 2 + 22, 0);
    gutter.addColorStop(0, 'rgba(120, 90, 50, 0)');
    gutter.addColorStop(0.5, 'rgba(90, 64, 34, 0.32)');
    gutter.addColorStop(1, 'rgba(120, 90, 50, 0)');
    ctx.fillStyle = gutter;
    ctx.fillRect(w / 2 - 22, 0, 44, h);

    // Garis tulis kedua halaman + margin merah.
    ctx.lineWidth = 1;
    for (const x0 of [18, w / 2 + 16]) {
      const x1 = x0 === 18 ? w / 2 - 18 : w - 18;
      ctx.strokeStyle = 'rgba(86, 116, 148, 0.38)';
      for (let y = 54; y < h - 14; y += 20) {
        ctx.beginPath();
        ctx.moveTo(x0, y);
        ctx.lineTo(x1, y);
        ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(185, 28, 28, 0.35)';
      ctx.beginPath();
      ctx.moveTo(x0 + 26, 14);
      ctx.lineTo(x0 + 26, h - 10);
      ctx.stroke();
    }

    // Tulisan tangan: judul & baris catatan.
    ctx.fillStyle = '#3f2a17';
    ctx.font = 'italic bold 20px Georgia, serif';
    ctx.textBaseline = 'middle';
    ctx.fillText('Buku Kas', 34, 32);
    ctx.font = 'italic 17px Georgia, serif';
    ctx.fillStyle = '#334155';
    const leftNotes = ['Sewa kamar', 'Listrik & air', 'Perbaikan atap', 'Belanja warung'];
    for (let i = 0; i < leftNotes.length; i++) {
      ctx.fillText(leftNotes[i], 46, 64 + i * 40);
    }
    const rightNotes = ['Rp 500.000', 'Rp 120.000', 'Rp 85.000', 'Rp 60.000'];
    for (let i = 0; i < rightNotes.length; i++) {
      ctx.fillText(rightNotes[i], w / 2 + 46, 64 + i * 40);
    }
    // Coretan catatan tambahan & centang.
    ctx.strokeStyle = 'rgba(51,65,85,0.7)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 6; i++) {
      const y = 180 + i * 12;
      ctx.beginPath();
      ctx.moveTo(46, y);
      ctx.lineTo(120 + (i % 3) * 26, y + 2);
      ctx.stroke();
    }
    ctx.strokeStyle = '#15803d';
    ctx.lineWidth = 3;
    for (const [cx, cy] of [
      [w / 2 + 195, 64],
      [w / 2 + 195, 104],
    ] as const) {
      ctx.beginPath();
      ctx.moveTo(cx - 8, cy);
      ctx.lineTo(cx - 2, cy + 7);
      ctx.lineTo(cx + 10, cy - 8);
      ctx.stroke();
    }
  });
}

/** Karpet tenun: bidang krem dengan bingkai terakota & motif belah ketupat. */
export function makeRugTexture(): THREE.CanvasTexture {
  return makeCanvasTexture(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#e7c9a5';
    ctx.fillRect(0, 0, w, h);
    // Bingkai luar & dalam.
    ctx.fillStyle = '#9a4f3d';
    ctx.fillRect(0, 0, w, 18);
    ctx.fillRect(0, h - 18, w, 18);
    ctx.fillRect(0, 0, 18, h);
    ctx.fillRect(w - 18, 0, 18, h);
    ctx.strokeStyle = '#f3e3c8';
    ctx.lineWidth = 4;
    ctx.strokeRect(28, 28, w - 56, h - 56);
    ctx.strokeStyle = '#3b6b7a';
    ctx.lineWidth = 2;
    ctx.strokeRect(36, 36, w - 72, h - 72);
    // Motif belah ketupat di tengah.
    const cx = w / 2;
    const cy = h / 2;
    ctx.fillStyle = '#b4653f';
    ctx.beginPath();
    ctx.moveTo(cx, cy - 66);
    ctx.lineTo(cx + 66, cy);
    ctx.lineTo(cx, cy + 66);
    ctx.lineTo(cx - 66, cy);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#e7c9a5';
    ctx.beginPath();
    ctx.moveTo(cx, cy - 40);
    ctx.lineTo(cx + 40, cy);
    ctx.lineTo(cx, cy + 40);
    ctx.lineTo(cx - 40, cy);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#3b6b7a';
    ctx.beginPath();
    ctx.moveTo(cx, cy - 20);
    ctx.lineTo(cx + 20, cy);
    ctx.lineTo(cx, cy + 20);
    ctx.lineTo(cx - 20, cy);
    ctx.closePath();
    ctx.fill();
    // Sudut kecil motif.
    ctx.fillStyle = '#9a4f3d';
    for (const [sx, sy] of [
      [62, 62],
      [w - 62, 62],
      [62, h - 62],
      [w - 62, h - 62],
    ] as const) {
      ctx.beginPath();
      ctx.arc(sx, sy, 10, 0, Math.PI * 2);
      ctx.fill();
    }
    // Tekstur anyaman kain.
    for (let y = 0; y < h; y += 4) {
      ctx.fillStyle = 'rgba(255,255,255,0.06)';
      ctx.fillRect(0, y, w, 1);
      ctx.fillStyle = 'rgba(80,50,30,0.06)';
      ctx.fillRect(0, y + 2, w, 1);
    }
  });
}

/** Keset pintu anyaman dengan sapaan "SELAMAT DATANG". */
export function makeDoorMatTexture(): THREE.CanvasTexture {
  return makeCanvasTexture(256, 128, (ctx, w, h) => {
    ctx.fillStyle = '#8b6b45';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#5f4429';
    ctx.lineWidth = 10;
    ctx.strokeRect(8, 8, w - 16, h - 16);
    // Serat anyaman horizontal.
    for (let y = 0; y < h; y += 5) {
      ctx.fillStyle = 'rgba(60,40,20,0.18)';
      ctx.fillRect(0, y, w, 2);
    }
    ctx.fillStyle = '#f5e6c8';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 26px sans-serif';
    ctx.fillText('SELAMAT', w / 2, 48);
    ctx.fillText('DATANG', w / 2, 80);
  });
}
