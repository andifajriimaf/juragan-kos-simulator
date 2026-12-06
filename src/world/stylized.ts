import * as THREE from 'three';

let maxTexAnisotropy = 4;

export function setTextureMaxAnisotropy(maxSupported: number) {
  maxTexAnisotropy = Math.max(1, Math.min(4, Math.floor(maxSupported || 1)));
}

function createCanvasTex(
  w: number,
  h: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  repeatX = 1,
  repeatY = 1
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  draw(ctx, w, h);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = maxTexAnisotropy;
  return tex;
}

export function makeBumpTexture(repeatX = 4, repeatY = 4, grain = 28): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(128, 128);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const v = 128 + Math.round((Math.random() - 0.5) * grain * 2);
    d[i] = v;
    d[i + 1] = v;
    d[i + 2] = v;
    d[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = maxTexAnisotropy;
  return tex;
}

export function makeGrassTexture(): THREE.CanvasTexture {
  return createCanvasTex(
    512,
    512,
    (ctx, w, h) => {
      ctx.fillStyle = '#5a9e44';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 180; i++) {
        const x = Math.random() * w;
        const y = Math.random() * h;
        const r = 8 + Math.random() * 20;
        ctx.fillStyle = i % 2 === 0 ? 'rgba(132, 198, 92, 0.24)' : 'rgba(58, 120, 46, 0.24)';
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
      // Fine tropical grass blade strokes for Warung Life Simulator organic richness
      ctx.lineWidth = 1.3;
      for (let i = 0; i < 240; i++) {
        const x = Math.random() * w;
        const y = Math.random() * h;
        ctx.strokeStyle = i % 3 === 0 ? 'rgba(155, 214, 102, 0.34)' : 'rgba(46, 102, 38, 0.26)';
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + (Math.random() - 0.5) * 4, y - 5 - Math.random() * 6);
        ctx.stroke();
      }
    },
    18,
    18
  );
}

export function makeAsphaltTexture(repX = 22, repY = 1, withEdgeLines = true): THREE.CanvasTexture {
  const tex = createCanvasTex(
    1024,
    512,
    (ctx, w, h) => {
      // Deep weathered Indonesian hot-mix asphalt base
      ctx.fillStyle = '#363b42';
      ctx.fillRect(0, 0, w, h);

      // Subtle irregular wear patches (sun-faded gray vs dark bitumen)
      for (let i = 0; i < 120; i++) {
        const x = Math.random() * w;
        const y = Math.random() * h;
        const rx = 20 + Math.random() * 64;
        const ry = 14 + Math.random() * 40;
        ctx.fillStyle = i % 2 === 0 ? 'rgba(92, 98, 106, 0.2)' : 'rgba(18, 20, 25, 0.26)';
        ctx.beginPath();
        ctx.ellipse(x, y, rx, ry, Math.random() * Math.PI, 0, Math.PI * 2);
        ctx.fill();
      }

      if (withEdgeLines) {
        // Dusty curb-edge grit along top & bottom edges
        const topEdge = ctx.createLinearGradient(0, 0, 0, 62);
        topEdge.addColorStop(0, 'rgba(148, 138, 124, 0.45)');
        topEdge.addColorStop(1, 'rgba(148, 138, 124, 0)');
        ctx.fillStyle = topEdge;
        ctx.fillRect(0, 0, w, 62);

        const botEdge = ctx.createLinearGradient(0, h - 62, 0, h);
        botEdge.addColorStop(0, 'rgba(148, 138, 124, 0)');
        botEdge.addColorStop(1, 'rgba(148, 138, 124, 0.45)');
        ctx.fillStyle = botEdge;
        ctx.fillRect(0, h - 62, w, 62);

        // Realistic dark worn tire tracks in both lanes
        const drawTrack = (cy: number, width: number, alpha: number) => {
          const g = ctx.createLinearGradient(0, cy - width, 0, cy + width);
          g.addColorStop(0, 'rgba(15, 18, 23, 0)');
          g.addColorStop(0.5, `rgba(15, 18, 23, ${alpha})`);
          g.addColorStop(1, 'rgba(15, 18, 23, 0)');
          ctx.fillStyle = g;
          ctx.fillRect(0, cy - width, w, width * 2);
        };
        drawTrack(h * 0.24, 30, 0.34);
        drawTrack(h * 0.37, 26, 0.26);
        drawTrack(h * 0.63, 26, 0.26);
        drawTrack(h * 0.76, 30, 0.34);
      }

      // Layer 1: Dense fine sand & micro-aggregate grit
      for (let i = 0; i < 38000; i++) {
        const x = Math.random() * w;
        const y = Math.random() * h;
        const s = 1.1 + Math.random() * 1.9;
        const r = i % 7;
        ctx.fillStyle =
          r === 0
            ? 'rgba(186, 192, 198, 0.48)'
            : r === 1
              ? 'rgba(12, 14, 18, 0.62)'
              : r === 2
                ? 'rgba(132, 136, 142, 0.44)'
                : r === 3
                  ? 'rgba(214, 212, 204, 0.36)'
                  : r === 4
                    ? 'rgba(24, 28, 34, 0.56)'
                    : r === 5
                      ? 'rgba(116, 108, 96, 0.34)'
                      : 'rgba(78, 82, 88, 0.42)';
        ctx.fillRect(x, y, s, s);
      }

      // Layer 2: Distinct small angular crushed-stone pebbles with dark micro-shadow underneath
      for (let i = 0; i < 4200; i++) {
        const x = Math.random() * w;
        const y = Math.random() * h;
        const rx = 1.6 + Math.random() * 2.4;
        const ry = 1.2 + Math.random() * 1.9;
        const rot = Math.random() * Math.PI;
        // Micro shadow pit beneath each pebble
        ctx.fillStyle = 'rgba(8, 10, 14, 0.62)';
        ctx.beginPath();
        ctx.ellipse(x + 0.9, y + 0.9, rx * 1.05, ry * 1.05, rot, 0, Math.PI * 2);
        ctx.fill();
        // Crushed granite / basalt / mineral stone top
        const t = i % 5;
        ctx.fillStyle =
          t === 0
            ? 'rgba(176, 180, 186, 0.72)'
            : t === 1
              ? 'rgba(138, 142, 148, 0.68)'
              : t === 2
                ? 'rgba(98, 102, 108, 0.72)'
                : t === 3
                  ? 'rgba(164, 154, 140, 0.58)'
                  : 'rgba(205, 208, 212, 0.52)';
        ctx.beginPath();
        ctx.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2);
        ctx.fill();
      }

      if (withEdgeLines) {
        // Slightly worn white roadside edge lines (garis tepi jalan)
        ctx.fillStyle = 'rgba(232, 228, 218, 0.76)';
        ctx.fillRect(0, 22, w, 12);
        ctx.fillRect(0, h - 34, w, 12);
        ctx.fillStyle = 'rgba(56, 62, 70, 0.55)';
        for (let i = 0; i < 220; i++) {
          ctx.fillRect(Math.random() * w, 22 + Math.random() * 12, 3, 3);
          ctx.fillRect(Math.random() * w, h - 34 + Math.random() * 12, 3, 3);
        }
      }

      // Fine weathered tar-sealed hairline cracks
      ctx.strokeStyle = 'rgba(10, 12, 15, 0.72)';
      ctx.lineWidth = 1.8;
      for (let c = 0; c < 8; c++) {
        let cx = Math.random() * w;
        let cy = 36 + Math.random() * (h - 72);
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        for (let seg = 0; seg < 7; seg++) {
          cx += (Math.random() - 0.5) * 48;
          cy += (Math.random() - 0.5) * 28;
          ctx.lineTo(cx, cy);
        }
        ctx.stroke();
      }
    },
    repX,
    repY
  );
  tex.anisotropy = 8;
  return tex;
}

export function makeAsphaltBumpTexture(repX = 22, repY = 1): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#787878';
  ctx.fillRect(0, 0, 512, 512);
  // Dense crisp pebble relief + dark aggregate pore pits
  for (let i = 0; i < 28000; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const s = i % 5 === 0 ? 2.2 + Math.random() * 2.0 : 1.0 + Math.random() * 1.4;
    const bright = i % 2 === 0;
    ctx.fillStyle = bright ? 'rgba(250,250,250,0.75)' : 'rgba(14,14,14,0.82)';
    ctx.fillRect(x, y, s, s);
  }
  // Raised pebble bumps for tactile stone grain under sunlight/streetlights
  for (let i = 0; i < 3200; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const r = 1.2 + Math.random() * 2.0;
    ctx.fillStyle = i % 3 === 0 ? 'rgba(255,255,255,0.82)' : 'rgba(215,215,215,0.68)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  // Fine crack grooves in the bump map
  ctx.strokeStyle = '#080808';
  ctx.lineWidth = 2.0;
  for (let c = 0; c < 6; c++) {
    let cx = Math.random() * 512;
    let cy = 24 + Math.random() * 464;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    for (let seg = 0; seg < 7; seg++) {
      cx += (Math.random() - 0.5) * 44;
      cy += (Math.random() - 0.5) * 28;
      ctx.lineTo(cx, cy);
    }
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repX, repY);
  tex.anisotropy = 8;
  return tex;
}

export function makePuddleTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 512, 512);

  // Build organic irregular multi-lobed puddle silhouette using harmonic polar radius
  const cx = 256;
  const cy = 256;
  const traceOrganic = (scale: number) => {
    ctx.beginPath();
    const steps = 96;
    for (let i = 0; i <= steps; i++) {
      const a = (i / steps) * Math.PI * 2;
      const wobble =
        1 +
        0.16 * Math.sin(a * 2 + 0.6) +
        0.11 * Math.cos(a * 3 - 0.4) +
        0.07 * Math.sin(a * 5 + 1.2) +
        0.04 * Math.cos(a * 7);
      const r = 165 * scale * wobble;
      const x = cx + Math.cos(a) * r;
      const y = cy + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
  };

  // 1. Soft damp dark outer water-seepage halo
  ctx.save();
  ctx.filter = 'blur(14px)';
  traceOrganic(1.1);
  ctx.fillStyle = 'rgba(18, 26, 36, 0.52)';
  ctx.fill();
  ctx.restore();

  // 2. Main mirror-like puddle water body with depth & sky-reflection radial gradient
  ctx.save();
  traceOrganic(0.96);
  const grad = ctx.createRadialGradient(cx - 24, cy - 22, 12, cx, cy, 195);
  grad.addColorStop(0, 'rgba(116, 152, 188, 0.92)');
  grad.addColorStop(0.45, 'rgba(64, 92, 122, 0.86)');
  grad.addColorStop(0.82, 'rgba(34, 48, 66, 0.78)');
  grad.addColorStop(1, 'rgba(22, 30, 42, 0.18)');
  ctx.fillStyle = grad;
  ctx.fill();

  // 3. Subtle crisp specular meniscus rim along puddle shoreline
  ctx.strokeStyle = 'rgba(195, 222, 248, 0.34)';
  ctx.lineWidth = 3;
  ctx.stroke();

  // 4. Subtle inner water micro-ripples baked for high-detail texture
  ctx.clip();
  ctx.strokeStyle = 'rgba(210, 232, 255, 0.2)';
  ctx.lineWidth = 1.6;
  for (const [rx, ry, rr] of [
    [210, 225, 26],
    [295, 278, 34],
    [250, 315, 19],
    [310, 200, 22],
  ]) {
    ctx.beginPath();
    ctx.arc(rx, ry, rr, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(rx, ry, rr * 0.55, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

export function makeWarmFloorTexture(
  base = '#f2d3b8',
  alt = '#ecc9aa',
  grout = '#d9b393',
  repeatX = 6,
  repeatY = 3
): THREE.CanvasTexture {
  return createCanvasTex(
    512,
    512,
    (ctx, w, h) => {
      ctx.fillStyle = grout;
      ctx.fillRect(0, 0, w, h);
      const cells = 4;
      const step = w / cells;
      const pad = 4;
      for (let gx = 0; gx < cells; gx++) {
        for (let gy = 0; gy < cells; gy++) {
          const x = gx * step + pad;
          const y = gy * step + pad;
          const sz = step - pad * 2;
          // Subtle diagonal porcelain/ceramic sheen gradient on each tile
          const grad = ctx.createLinearGradient(x, y, x + sz, y + sz);
          grad.addColorStop(0, (gx + gy) % 2 === 0 ? base : alt);
          grad.addColorStop(1, (gx + gy) % 2 === 0 ? alt : grout);
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.roundRect(x, y, sz, sz, 5);
          ctx.fill();

          // Crisp sunlit top-left bevel highlight
          ctx.strokeStyle = 'rgba(255, 252, 245, 0.32)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(x + 4, y + sz - 4);
          ctx.lineTo(x + 4, y + 4);
          ctx.lineTo(x + sz - 4, y + 4);
          ctx.stroke();
        }
      }
      // Natural stone/ceramic micro-grain
      for (let i = 0; i < 650; i++) {
        ctx.fillStyle = i % 2 === 0 ? 'rgba(255,248,238,0.12)' : 'rgba(130,96,68,0.08)';
        ctx.fillRect(Math.random() * w, Math.random() * h, 2, 2);
      }
    },
    repeatX,
    repeatY
  );
}

export function makeRoofTexture(): THREE.CanvasTexture {
  return createCanvasTex(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#8c2d14';
      ctx.fillRect(0, 0, w, h);
      const rows = 8;
      const cols = 7;
      const rh = h / rows;
      const cw = w / cols;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const x = c * cw;
          const y = r * rh;
          // Scalloped curved Indonesian genteng shading
          const grad = ctx.createLinearGradient(x, y, x + cw, y + rh);
          grad.addColorStop(0, '#ee7848');
          grad.addColorStop(0.55, '#c94c24');
          grad.addColorStop(1, '#7d260e');
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.roundRect(x + 2, y + 1.5, cw - 4, rh - 2, [4, 4, 14, 14]);
          ctx.fill();

          // Warm specular highlight ridge on each clay tile
          ctx.fillStyle = 'rgba(255, 222, 185, 0.25)';
          ctx.beginPath();
          ctx.roundRect(x + 6, y + 4, cw * 0.35, rh * 0.55, 6);
          ctx.fill();
        }
      }
    },
    8,
    3
  );
}

export function makeWallTexture(): THREE.CanvasTexture {
  return createCanvasTex(
    512,
    512,
    (ctx, w, h) => {
      ctx.fillStyle = '#f8e6d2';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 160; i++) {
        const x = Math.random() * w;
        const y = Math.random() * h;
        const r = 12 + Math.random() * 44;
        ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 252, 245, 0.22)' : 'rgba(214, 178, 142, 0.15)';
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
      // Fine sunlit stucco plaster grain
      for (let i = 0; i < 1400; i++) {
        ctx.fillStyle = i % 2 === 0 ? 'rgba(128, 98, 72, 0.08)' : 'rgba(255, 255, 255, 0.11)';
        ctx.fillRect(Math.random() * w, Math.random() * h, 2, 2);
      }
    },
    4,
    2
  );
}

export function makeWoodTexture(base = '#874f26', grain = '#633516'): THREE.CanvasTexture {
  return createCanvasTex(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = base;
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = grain;
      ctx.lineWidth = 3;
      for (let y = 6; y < h; y += 14) {
        ctx.globalAlpha = 0.32;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.bezierCurveTo(w * 0.33, y + 4, w * 0.66, y - 4, w, y);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    },
    2,
    2
  );
}

export interface AnimatedCharacter {
  group: THREE.Group;
  body: THREE.Group;
  head: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
}

export interface CharacterOptions {
  shirtColor: number;
  stripeColor?: number;
  pantsColor: number;
  skinColor: number;
  hairColor: number;
  hasHijab?: boolean;
  hasCap?: boolean;
  capColor?: number;
  isPlayer?: boolean;
}

/**
 * Natural-proportioned stylized character inspired by Warung Life Simulator
 */
export function buildStylizedCharacter(opts: CharacterOptions): AnimatedCharacter {
  const smoothMat = (color: number, roughness = 0.72) =>
    new THREE.MeshStandardMaterial({
      color,
      roughness,
      metalness: 0.04,
      flatShading: false,
    });

  const group = new THREE.Group();
  const body = new THREE.Group();
  group.add(body);

  const skinMat = smoothMat(opts.skinColor, 0.65);
  const shirtMat = smoothMat(opts.shirtColor, 0.78);
  const pantsMat = smoothMat(opts.pantsColor, 0.82);
  const shoeMat = smoothMat(0x26211e, 0.65);

  // Soft warm ambient shadow under character
  const shadowDisc = new THREE.Mesh(
    new THREE.CircleGeometry(0.36, 20),
    new THREE.MeshBasicMaterial({
      color: 0x2b1810,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
    })
  );
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = 0.02;
  group.add(shadowDisc);

  // Slim natural legs pivoted at hip (y = 0.76)
  const makeLeg = (xOffset: number) => {
    const pivot = new THREE.Group();
    pivot.position.set(xOffset, 0.76, 0);
    const legMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.082, 0.5, 8, 14), pantsMat);
    legMesh.position.y = -0.34;
    legMesh.castShadow = true;
    pivot.add(legMesh);

    const shoe = new THREE.Mesh(new THREE.CapsuleGeometry(0.072, 0.12, 6, 12), shoeMat);
    shoe.rotation.x = Math.PI / 2;
    shoe.position.set(0, -0.68, 0.06);
    shoe.castShadow = true;
    pivot.add(shoe);

    body.add(pivot);
    return pivot;
  };
  const leftLeg = makeLeg(-0.105);
  const rightLeg = makeLeg(0.105);

  // Natural slim torso (y = 1.08)
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.19, 0.36, 10, 18), shirtMat);
  torso.position.y = 1.09;
  torso.scale.set(1.08, 1.0, 0.72);
  torso.castShadow = true;
  body.add(torso);

  // Stylish polo chest stripe (like Warung Life's main character!)
  if (opts.isPlayer || opts.stripeColor) {
    const stripeMat = smoothMat(opts.stripeColor ?? 0xfef3c7, 0.72);
    const stripe = new THREE.Mesh(new THREE.CylinderGeometry(0.208, 0.205, 0.085, 18), stripeMat);
    stripe.scale.set(1.06, 1, 0.73);
    stripe.position.y = 1.18;
    body.add(stripe);

    if (opts.isPlayer) {
      // Upper red polo yoke like Warung Life
      const yoke = new THREE.Mesh(new THREE.CylinderGeometry(0.185, 0.206, 0.11, 18), smoothMat(0xb91c1c, 0.75));
      yoke.scale.set(1.06, 1, 0.73);
      yoke.position.y = 1.27;
      body.add(yoke);
    }
  }

  // Collar
  const collar = new THREE.Mesh(
    new THREE.TorusGeometry(0.115, 0.028, 8, 16),
    smoothMat(opts.isPlayer ? 0x991b1b : 0xfafaf9, 0.72)
  );
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 1.35;
  body.add(collar);

  // Player Juragan leather sling bag
  if (opts.isPlayer) {
    const bag = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.095, 0.1, 8, 14),
      smoothMat(0x7c431e, 0.72)
    );
    bag.position.set(0.06, 0.96, -0.18);
    bag.scale.set(1.25, 1.0, 0.6);
    bag.castShadow = true;
    body.add(bag);
  }

  // Natural slim arms with short sleeves + skin forearms (y = 1.27)
  const makeArm = (xOffset: number) => {
    const pivot = new THREE.Group();
    pivot.position.set(xOffset, 1.27, 0);

    const sleeve = new THREE.Mesh(new THREE.CapsuleGeometry(0.068, 0.14, 8, 12), shirtMat);
    sleeve.position.y = -0.1;
    sleeve.castShadow = true;
    pivot.add(sleeve);

    const forearm = new THREE.Mesh(new THREE.CapsuleGeometry(0.056, 0.24, 8, 12), skinMat);
    forearm.position.y = -0.29;
    forearm.castShadow = true;
    pivot.add(forearm);

    body.add(pivot);
    return pivot;
  };
  const leftArm = makeArm(-0.26);
  const rightArm = makeArm(0.26);

  // Neck + natural-ratio Head (y = 1.56)
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.068, 0.1, 12), skinMat);
  neck.position.y = 1.38;
  body.add(neck);

  const head = new THREE.Group();
  head.position.set(0, 1.56, 0);
  body.add(head);

  const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.175, 20, 16), skinMat);
  cranium.scale.set(0.96, 1.06, 0.98);
  cranium.castShadow = true;
  head.add(cranium);

  // Subtle stylized eyes (facing +Z)
  const pupilMat = smoothMat(0x1c1917, 0.25);
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.022, 10, 10), pupilMat);
    eye.position.set(side * 0.062, 0.015, 0.155);
    head.add(eye);
  }

  // Hair / Hijab / Cap
  if (opts.hasHijab) {
    const hijabMat = smoothMat(opts.shirtColor, 0.78);
    const hijabDome = new THREE.Mesh(new THREE.SphereGeometry(0.195, 20, 16), hijabMat);
    hijabDome.position.set(0, 0.015, -0.02);
    hijabDome.castShadow = true;
    head.add(hijabDome);

    const hijabDrape = new THREE.Mesh(new THREE.ConeGeometry(0.19, 0.3, 16), hijabMat);
    hijabDrape.position.set(0, -0.15, -0.015);
    head.add(hijabDrape);
  } else {
    const hairMat = smoothMat(opts.hairColor, 0.75);
    const hairCap = new THREE.Mesh(
      new THREE.SphereGeometry(0.186, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.56),
      hairMat
    );
    hairCap.position.set(0, 0.025, -0.012);
    hairCap.castShadow = true;
    head.add(hairCap);

    const hairBack = new THREE.Mesh(new THREE.SphereGeometry(0.175, 16, 12), hairMat);
    hairBack.position.set(0, 0.01, -0.04);
    head.add(hairBack);

    if (opts.hasCap) {
      const capMat = smoothMat(opts.capColor ?? 0xd97706, 0.7);
      const capDome = new THREE.Mesh(
        new THREE.SphereGeometry(0.192, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.46),
        capMat
      );
      capDome.position.set(0, 0.055, 0);
      capDome.castShadow = true;
      head.add(capDome);

      const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 0.03, 16), capMat);
      brim.position.set(0, 0.09, 0.12);
      brim.scale.set(1.0, 1.0, 0.7);
      head.add(brim);
    }
  }

  return { group, body, head, leftArm, rightArm, leftLeg, rightLeg };
}

export function animateCharacterIdle(char: AnimatedCharacter, elapsed: number, phase = 0) {
  const t = elapsed * 2.3 + phase;
  char.body.position.y = Math.sin(t) * 0.016;
  char.head.rotation.y = Math.sin(t * 0.5) * 0.1;
  char.leftArm.rotation.x = Math.sin(t) * 0.04;
  char.rightArm.rotation.x = -Math.sin(t) * 0.04;
  char.leftLeg.rotation.x = 0;
  char.rightLeg.rotation.x = 0;
}

export function animateCharacterWalk(char: AnimatedCharacter, walkPhase: number, speedRatio: number) {
  const amp = Math.min(1, speedRatio);
  const swing = Math.sin(walkPhase) * 0.68 * amp;
  char.leftLeg.rotation.x = swing;
  char.rightLeg.rotation.x = -swing;
  char.leftArm.rotation.x = -swing * 0.72;
  char.rightArm.rotation.x = swing * 0.72;
  char.body.position.y = Math.abs(Math.sin(walkPhase)) * 0.045 * amp;
  char.head.rotation.y = 0;
}
