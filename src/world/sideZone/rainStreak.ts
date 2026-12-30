import * as THREE from 'three';

export function rainStreak() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 32;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const tail = ctx.createLinearGradient(0, 0, 0, 32);
  tail.addColorStop(0, 'transparent');
  tail.addColorStop(0.85, 'white');
  tail.addColorStop(1, 'transparent');
  ctx.strokeStyle = tail;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(18, 1);
  ctx.lineTo(14, 31);
  ctx.stroke();
  return new THREE.CanvasTexture(canvas);
}
