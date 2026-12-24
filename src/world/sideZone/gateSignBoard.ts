// Latar papan nama kayu berplank & bingkai ganda hangat untuk semua papan gapura kampung
// (KOSKITA / PASAR / gang Pasar / gang samping kos). Teks judul tetap digambar pemanggil
// supaya isi & ukuran huruf tiap papan bebas.

/** Gambar latar papan kayu berplank, bingkai emas ganda, & paku sudut. */
export function drawGateSignBoard(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  // Papan kayu vertikal dengan variasi warna & serat halus.
  ctx.fillStyle = '#3b1b07';
  ctx.fillRect(0, 0, w, h);
  const planks = 5;
  const plankW = w / planks;
  const tones = ['#5c3318', '#4e2912', '#65391b', '#552e14', '#47240e'];
  for (let i = 0; i < planks; i++) {
    const px = i * plankW;
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, tones[i % tones.length]);
    grad.addColorStop(0.5, '#4e2a12');
    grad.addColorStop(1, tones[(i + 2) % tones.length]);
    ctx.fillStyle = grad;
    ctx.fillRect(px + 1, 2, plankW - 2, h - 4);
    // Celah gelap antar papan
    ctx.fillStyle = 'rgba(12, 5, 1, 0.55)';
    ctx.fillRect(px, 0, 1.5, h);
    // Serat kayu tipis
    ctx.strokeStyle = 'rgba(255, 216, 168, 0.08)';
    ctx.lineWidth = 1;
    for (let g = 0; g < 3; g++) {
      const gy = 18 + g * 34 + (i % 2) * 9;
      ctx.beginPath();
      ctx.moveTo(px + 5, gy);
      ctx.quadraticCurveTo(px + plankW * 0.5, gy + 3, px + plankW - 5, gy - 1);
      ctx.stroke();
    }
  }
  // Gradasi tebal papan (atas lebih terang, bawah lebih gelap).
  const shade = ctx.createLinearGradient(0, 0, 0, h);
  shade.addColorStop(0, 'rgba(255, 230, 190, 0.14)');
  shade.addColorStop(0.28, 'rgba(255, 230, 190, 0)');
  shade.addColorStop(0.82, 'rgba(0, 0, 0, 0)');
  shade.addColorStop(1, 'rgba(0, 0, 0, 0.34)');
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, w, h);

  // Bingkai ganda: garis luar gelap, emas hangat, lalu garis dalam tipis.
  ctx.strokeStyle = 'rgba(20, 9, 2, 0.85)';
  ctx.lineWidth = 10;
  ctx.strokeRect(4, 4, w - 8, h - 8);
  ctx.strokeStyle = '#d97706';
  ctx.lineWidth = 4;
  ctx.strokeRect(7.5, 7.5, w - 15, h - 15);
  ctx.strokeStyle = 'rgba(253, 230, 138, 0.55)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(12.5, 12.5, w - 25, h - 25);

  // Paku di keempat sudut papan.
  const bolts: readonly [number, number][] = [
    [19, 19],
    [w - 19, 19],
    [19, h - 19],
    [w - 19, h - 19],
  ];
  for (const [bx, by] of bolts) {
    ctx.fillStyle = '#1c1108';
    ctx.beginPath();
    ctx.arc(bx, by, 3.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(253, 230, 138, 0.6)';
    ctx.beginPath();
    ctx.arc(bx - 0.8, by - 0.8, 1.1, 0, Math.PI * 2);
    ctx.fill();
  }
}
