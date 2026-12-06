import * as THREE from 'three';
import { HairStyle, OutfitStyle, PlayerAppearance } from '../types';

export interface HumanCharacter {
  group: THREE.Group;
  bodyRoot: THREE.Group;
  headGroup: THREE.Group;
  leftArmPivot: THREE.Group;
  rightArmPivot: THREE.Group;
  leftLegPivot: THREE.Group;
  rightLegPivot: THREE.Group;
  isWalking: boolean;
  walkCycle: number;
  walkBlend: number;
  setWalking: (walking: boolean) => void;
  update: (dt: number) => void;
}

export interface HumanCharacterOptions {
  gender?: 'male' | 'female';
  skinColor: number;
  hairStyle: HairStyle;
  hairColor: number;
  outfitStyle: OutfitStyle;
  shirtColor: number;
  pantsColor: number;
  accentColor?: number;
}

function makeMat(color: number, roughness = 0.62): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness: 0.03 });
}

function makeFaceTexture(skinHex: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  const base = '#' + skinHex.toString(16).padStart(6, '0');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, 256, 256);

  // Soft warm cheeks (friendly anime / Warung Life style)
  ctx.fillStyle = 'rgba(235, 115, 110, 0.25)';
  ctx.beginPath();
  ctx.ellipse(84, 154, 18, 11, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(172, 154, 18, 11, 0, 0, Math.PI * 2);
  ctx.fill();

  // Friendly dark eyes with crisp white highlight
  for (const ex of [98, 158]) {
    ctx.fillStyle = '#1e1b18';
    ctx.beginPath();
    ctx.ellipse(ex, 128, 9.5, 12, 0, 0, Math.PI * 2);
    ctx.fill();

    // Main eye shine
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(ex - 3, 123, 3.6, 0, Math.PI * 2);
    ctx.fill();
    // Secondary sparkle
    ctx.beginPath();
    ctx.arc(ex + 3, 132, 1.8, 0, Math.PI * 2);
    ctx.fill();
  }

  // Neat friendly eyebrows
  ctx.strokeStyle = '#29201b';
  ctx.lineWidth = 4.5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(85, 108);
  ctx.quadraticCurveTo(98, 103, 110, 107);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(146, 107);
  ctx.quadraticCurveTo(158, 103, 171, 108);
  ctx.stroke();

  // Cute subtle nose shadow
  ctx.strokeStyle = 'rgba(120, 72, 48, 0.35)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(128, 134);
  ctx.lineTo(125, 148);
  ctx.lineTo(131, 150);
  ctx.stroke();

  // Warm friendly smile
  ctx.strokeStyle = '#7c3f34';
  ctx.lineWidth = 4.2;
  ctx.beginPath();
  ctx.arc(128, 158, 15, 0.18 * Math.PI, 0.82 * Math.PI);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeBatikTexture(baseHex: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#' + baseHex.toString(16).padStart(6, '0');
  ctx.fillRect(0, 0, 128, 128);
  ctx.strokeStyle = 'rgba(254, 243, 199, 0.48)';
  ctx.lineWidth = 2.5;
  for (let y = 16; y < 128; y += 32) {
    for (let x = 16; x < 128; x += 32) {
      ctx.beginPath();
      ctx.moveTo(x, y - 10);
      ctx.lineTo(x + 10, y);
      ctx.lineTo(x, y + 10);
      ctx.lineTo(x - 10, y);
      ctx.closePath();
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function buildHumanCharacter(opts: HumanCharacterOptions): HumanCharacter {
  const group = new THREE.Group();
  const bodyRoot = new THREE.Group();
  group.add(bodyRoot);

  const isFemale = opts.gender === 'female';
  const skinMat = makeMat(opts.skinColor, 0.52);
  const hairMat = makeMat(opts.hairColor, 0.72);
  const pantsMat = makeMat(opts.pantsColor, 0.72);
  const shoeMat = makeMat(0x292524, 0.55);
  const soleMat = makeMat(0xf8fafc, 0.5);

  const shirtMat =
    opts.outfitStyle === 'batik'
      ? new THREE.MeshStandardMaterial({
          map: makeBatikTexture(opts.shirtColor),
          roughness: 0.65,
        })
      : makeMat(opts.shirtColor, 0.65);

  // Soft contact shadow under feet
  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.36, 24),
    new THREE.MeshBasicMaterial({
      color: 0x000000,
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
    })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.015;
  group.add(shadow);

  // ===== LEGS (Hip pivot at y = 0.78) =====
  const hipSpacing = isFemale ? 0.105 : 0.115;
  const makeLeg = (xSign: number) => {
    const pivot = new THREE.Group();
    pivot.position.set(xSign * hipSpacing, 0.78, 0);

    const upperLeg = new THREE.Mesh(
      new THREE.CylinderGeometry(0.082, 0.068, 0.36, 16),
      pantsMat
    );
    upperLeg.position.y = -0.18;
    upperLeg.castShadow = true;
    pivot.add(upperLeg);

    const lowerLeg = new THREE.Mesh(
      new THREE.CylinderGeometry(0.066, 0.056, 0.34, 16),
      pantsMat
    );
    lowerLeg.position.y = -0.51;
    lowerLeg.castShadow = true;
    pivot.add(lowerLeg);

    // Sneaker with clean white sole
    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.09, 0.24), shoeMat);
    shoe.position.set(0, -0.71, 0.045);
    shoe.castShadow = true;
    pivot.add(shoe);

    const sole = new THREE.Mesh(new THREE.BoxGeometry(0.138, 0.032, 0.25), soleMat);
    sole.position.set(0, -0.76, 0.045);
    pivot.add(sole);

    return pivot;
  };

  const leftLegPivot = makeLeg(-1);
  const rightLegPivot = makeLeg(1);
  bodyRoot.add(leftLegPivot, rightLegPivot);

  // ===== HIPS & TORSO (Clean stylized human silhouette, NOT round robot) =====
  const pelvis = new THREE.Mesh(
    new THREE.CylinderGeometry(isFemale ? 0.175 : 0.185, isFemale ? 0.185 : 0.175, 0.16, 18),
    pantsMat
  );
  pelvis.scale.set(1.12, 1, 0.72);
  pelvis.position.y = 0.82;
  pelvis.castShadow = true;
  bodyRoot.add(pelvis);

  const belt = new THREE.Mesh(
    new THREE.CylinderGeometry(0.186, 0.186, 0.042, 18),
    makeMat(0x3f2e21, 0.5)
  );
  belt.scale.set(1.13, 1, 0.73);
  belt.position.y = 0.89;
  bodyRoot.add(belt);

  const shoulderWidth = isFemale ? 0.21 : 0.235;
  const torso = new THREE.Mesh(
    new THREE.CylinderGeometry(shoulderWidth, isFemale ? 0.165 : 0.18, 0.48, 20),
    shirtMat
  );
  torso.scale.set(1.06, 1, 0.66);
  torso.position.y = 1.13;
  torso.castShadow = true;
  torso.receiveShadow = true;
  bodyRoot.add(torso);

  // Outfit details
  if (opts.outfitStyle === 'polo') {
    const stripe = new THREE.Mesh(
      new THREE.CylinderGeometry(shoulderWidth * 0.94, shoulderWidth * 0.87, 0.095, 20),
      makeMat(opts.accentColor ?? 0xfef3c7, 0.6)
    );
    stripe.scale.set(1.075, 1, 0.68);
    stripe.position.y = 1.18;
    bodyRoot.add(stripe);

    const collar = new THREE.Mesh(
      new THREE.TorusGeometry(0.105, 0.028, 10, 20),
      makeMat(0xf8fafc, 0.6)
    );
    collar.rotation.x = Math.PI / 2;
    collar.position.y = 1.37;
    bodyRoot.add(collar);
  } else if (opts.outfitStyle === 'shirt') {
    // Crisp white undershirt V + buttons
    const placket = new THREE.Mesh(
      new THREE.BoxGeometry(0.055, 0.42, 0.025),
      makeMat(0xf8fafc, 0.5)
    );
    placket.position.set(0, 1.14, 0.145);
    bodyRoot.add(placket);
  } else if (opts.outfitStyle === 'hoodie') {
    const pocket = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.13, 0.04),
      shirtMat
    );
    pocket.position.set(0, 1.0, 0.135);
    bodyRoot.add(pocket);
    const hood = new THREE.Mesh(
      new THREE.TorusGeometry(0.13, 0.048, 10, 18),
      shirtMat
    );
    hood.rotation.x = Math.PI / 2 + 0.25;
    hood.position.set(0, 1.37, -0.04);
    bodyRoot.add(hood);
  }

  // ===== NATURAL ARMS & HANDS (Clean downward hang from shoulder pivot, NEVER twisted!) =====
  const armX = isFemale ? 0.255 : 0.285;
  const makeArm = (xSign: number) => {
    const pivot = new THREE.Group();
    pivot.position.set(xSign * armX, 1.32, 0);
    // Subtle natural 6-degree outward hang so arms never clip torso or stick out awkwardly
    pivot.rotation.z = xSign * 0.1;

    // Shoulder cap
    const shoulder = new THREE.Mesh(new THREE.SphereGeometry(0.068, 14, 12), shirtMat);
    shoulder.castShadow = true;
    pivot.add(shoulder);

    // Sleeve (short for polo/batik, long for hoodie/shirt)
    const longSleeve = opts.outfitStyle === 'hoodie' || opts.outfitStyle === 'shirt';
    const upperArm = new THREE.Mesh(
      new THREE.CylinderGeometry(0.062, 0.054, 0.23, 14),
      shirtMat
    );
    upperArm.position.y = -0.115;
    upperArm.castShadow = true;
    pivot.add(upperArm);

    // Forearm
    const forearm = new THREE.Mesh(
      new THREE.CylinderGeometry(0.051, 0.042, 0.24, 14),
      longSleeve ? shirtMat : skinMat
    );
    forearm.position.y = -0.34;
    forearm.castShadow = true;
    pivot.add(forearm);

    // Clean natural hand (smooth rounded palm + subtle thumb pointing forward)
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.048, 14, 12), skinMat);
    hand.scale.set(0.82, 1.15, 0.72);
    hand.position.set(0, -0.49, 0.01);
    hand.castShadow = true;
    pivot.add(hand);

    return pivot;
  };

  const leftArmPivot = makeArm(-1);
  const rightArmPivot = makeArm(1);
  bodyRoot.add(leftArmPivot, rightArmPivot);

  // ===== NECK & FRIENDLY HEAD =====
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.072, 0.11, 14), skinMat);
  neck.position.y = 1.41;
  bodyRoot.add(neck);

  const headGroup = new THREE.Group();
  headGroup.position.y = 1.61;
  bodyRoot.add(headGroup);

  // Textured friendly head
  const faceTex = makeFaceTexture(opts.skinColor);
  const headMat = new THREE.MeshStandardMaterial({
    map: faceTex,
    roughness: 0.5,
  });
  const headMesh = new THREE.Mesh(new THREE.SphereGeometry(0.195, 28, 24), headMat);
  headMesh.scale.set(0.95, 1.04, 0.96);
  // Rotate sphere so canvas center faces +Z (forward!)
  headMesh.rotation.y = -Math.PI / 2;
  headMesh.castShadow = true;
  headGroup.add(headMesh);

  // Cute ears
  if (opts.hairStyle !== 'hijab') {
    for (const ex of [-0.185, 0.185]) {
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.042, 12, 10), skinMat);
      ear.scale.set(0.55, 1.0, 0.75);
      ear.position.set(ex, -0.01, 0);
      headGroup.add(ear);
    }
  }

  // ===== HAIRSTYLES / HIJAB / CAP =====
  if (opts.hairStyle === 'hijab') {
    const hijabMat = makeMat(opts.hairColor, 0.75);
    const wrap = new THREE.Mesh(new THREE.SphereGeometry(0.215, 24, 20), hijabMat);
    wrap.position.set(0, 0.01, -0.025);
    wrap.castShadow = true;
    headGroup.add(wrap);

    const drape = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.25, 0.26, 20), hijabMat);
    drape.position.set(0, -0.19, -0.01);
    drape.castShadow = true;
    headGroup.add(drape);
  } else {
    // Base hair crown
    const crown = new THREE.Mesh(
      new THREE.SphereGeometry(0.205, 24, 18, 0, Math.PI * 2, 0, Math.PI * 0.5),
      hairMat
    );
    crown.position.set(0, 0.045, -0.015);
    crown.castShadow = true;
    headGroup.add(crown);

    // Back hair coverage
    const backHair = new THREE.Mesh(new THREE.SphereGeometry(0.195, 20, 16), hairMat);
    backHair.scale.set(0.98, 0.98, 0.75);
    backHair.position.set(0, 0.0, -0.075);
    backHair.castShadow = true;
    headGroup.add(backHair);

    if (opts.hairStyle === 'short' || opts.hairStyle === 'parted') {
      // Soft side-swept bangs above eyebrows so eyes stay bright & expressive
      const bangs = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.055, 0.1), hairMat);
      bangs.position.set(opts.hairStyle === 'parted' ? 0.025 : 0, 0.16, 0.125);
      bangs.rotation.z = opts.hairStyle === 'parted' ? -0.14 : 0.05;
      headGroup.add(bangs);
    } else if (opts.hairStyle === 'long') {
      const longBack = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.21, 0.36, 18), hairMat);
      longBack.scale.set(1.05, 1, 0.55);
      longBack.position.set(0, -0.17, -0.1);
      longBack.castShadow = true;
      headGroup.add(longBack);
    } else if (opts.hairStyle === 'ponytail') {
      const bun = new THREE.Mesh(new THREE.SphereGeometry(0.085, 16, 14), hairMat);
      bun.position.set(0, 0.05, -0.22);
      headGroup.add(bun);
      const tail = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.26, 14), hairMat);
      tail.position.set(0, -0.09, -0.24);
      tail.rotation.x = 0.28;
      headGroup.add(tail);
    } else if (opts.hairStyle === 'cap') {
      const capMat = makeMat(0xea580c, 0.6);
      const capDome = new THREE.Mesh(
        new THREE.SphereGeometry(0.212, 22, 14, 0, Math.PI * 2, 0, Math.PI * 0.5),
        capMat
      );
      capDome.position.set(0, 0.04, 0);
      capDome.castShadow = true;
      headGroup.add(capDome);
      const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.025, 20), capMat);
      brim.scale.set(0.95, 1, 0.78);
      brim.position.set(0, 0.07, 0.145);
      brim.rotation.x = 0.12;
      headGroup.add(brim);
    }
  }

  const char: HumanCharacter = {
    group,
    bodyRoot,
    headGroup,
    leftArmPivot,
    rightArmPivot,
    leftLegPivot,
    rightLegPivot,
    isWalking: false,
    walkCycle: Math.random() * 6,
    walkBlend: 0,
    setWalking(walking: boolean) {
      char.isWalking = walking;
    },
    update(dt: number) {
      const target = char.isWalking ? 1 : 0;
      char.walkBlend += (target - char.walkBlend) * Math.min(1, dt * 11);
      char.walkCycle += dt * (char.isWalking ? 9.5 : 2.3);

      const s = Math.sin(char.walkCycle);
      const idleBreathe = Math.sin(char.walkCycle * 0.9);

      // Smooth human leg & arm swing
      char.leftLegPivot.rotation.x = s * 0.62 * char.walkBlend;
      char.rightLegPivot.rotation.x = -s * 0.62 * char.walkBlend;

      char.leftArmPivot.rotation.x = -s * 0.52 * char.walkBlend;
      char.rightArmPivot.rotation.x = s * 0.52 * char.walkBlend;

      // Subtle step bounce & idle breathing
      char.bodyRoot.position.y =
        Math.abs(s) * 0.042 * char.walkBlend + idleBreathe * 0.012 * (1 - char.walkBlend);
      char.headGroup.rotation.y = Math.sin(char.walkCycle * 0.45) * 0.07 * (1 - char.walkBlend);
    },
  };

  return char;
}

export function appearanceFromPlayer(p: PlayerAppearance): HumanCharacterOptions {
  return {
    gender: p.gender,
    skinColor: p.skinColor,
    hairStyle: p.hairStyle,
    hairColor: p.hairColor,
    outfitStyle: p.outfitStyle,
    shirtColor: p.shirtColor,
    pantsColor: p.pantsColor,
  };
}
