import * as THREE from 'three';
import { Kit } from './gardenKit.ts';

const honey = 0xd89554, jade = 0x397a68, gold = 0xf5bd61, walnut = 0x764028;

// Both gates use local horizontal X and face +Z. Keep all trim on posts or above the path.
export function dressMarketGate(parent: THREE.Group, posts: readonly number[], bulb?: THREE.MeshStandardMaterial) {
  const trim = new THREE.Group();
  const wide = !!bulb;
  if (wide) trim.rotation.y = Math.PI / 2;
  parent.add(trim);
  const kit = new Kit(trim, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.87 }));
  const lights = bulb && new Kit(trim, bulb);
  for (const post of posts) {
    const x = wide ? -post : post;
    const side = wide ? Math.sign((posts[0] + posts[posts.length-1]) / 2 - post) : Math.sign(x);
    if (lights) {
      kit.box(0x82695a, x, 0.3, 0, 0.35, 0.58, 0.35);
      kit.box(honey, x, 0.59, 0, 0.39, 0.09, 0.39);
      for (const direction of [-1, 1]) {
        if ((post === posts[0] && direction === 1) || (post === posts[posts.length-1] && direction === -1)) continue;
        kit.box(honey, x+direction*0.35, 3.61, 0, 0.13, 0.97, 0.14, 0, 0, -direction*Math.PI/4);
      }
      kit.box(walnut, x, 3.48, 0.23, 0.12, 0.12, 0.69);
      kit.cyl(gold, x, 3.34, 0.48, 0.025, 0.025, 0.26);
      kit.cyl(jade, x, 3.18, 0.48, 0.07, 0.32, 0.16, 8);
      kit.cyl(gold, x, 3.095, 0.48, 0.32, 0.32, 0.03);
      lights.add(new THREE.SphereGeometry(0.205, 10, 7).scale(1, 1.19, 1), 0xffffff, x, 2.89, 0.48);
      kit.cyl(walnut, x, 2.67, 0.48, 0.145, 0.105, 0.085);
      kit.ball(gold, x, 2.59, 0.48, 0.055, 0.08, 0.055);
    }
    for (const y of [0.76, 2.59]) {
      kit.box(jade, x, y, 0, 0.266, 0.19, 0.266);
      for (const offset of [-0.1, 0.1]) kit.box(gold, x, y+offset, 0, 0.276, 0.036, 0.276);
      kit.box(gold, x, y, 0.14, 0.085, 0.085, 0.025, 0, 0, Math.PI/4);
    }
    // Staggered foliage around the eaves, clear of both signs.
    const outer = wide && (post === posts[0] || post === posts[posts.length-1]);
    const count = wide ? 10 : 8;
    const start = wide ? x - (outer ? 0.54*side : 0) : x*0.78;
    const front = wide ? 0.81 : 0.86;
    for (let i = 0; i < count; i++) {
      const t = i/(count-1);
      const dx = (t-0.5)*(wide ? 1.26 : 0.94);
      const y = 4.3 - 0.08*Math.sin(Math.PI*t) + 0.06*Math.sin(i*2.2);
      kit.add(new THREE.SphereGeometry(1, 8, 5).scale(0.19, 0.15, 0.19),
        [0x59874a, 0x82b354, 0x679e56][i%3], start+dx, y, front-0.12);
      if (i%3 === 1) {
        for (let p = 0; p < 5; p++) {
          const a = p*Math.PI*2/5;
          kit.ball(i%2 ? 0xff9a6b : 0xffeeb0, start+dx+0.063*Math.cos(a),
            y+0.063*Math.sin(a), front+0.055, 0.052, 0.052, 0.04);
        }
        kit.ball(gold, start+dx, y, front+0.095, 0.04, 0.04, 0.032);
      }
    }
    for (let i = 0; i < 5; i++) {
      kit.ball(i%2 ? 0x9cc960 : 0x70a74d, start+side*(0.24+0.066*Math.sin(i*1.6)),
        4.16-i*0.1, front, 0.105-i*0.009, 0.13-i*0.01, 0.08);
    }
  }
  kit.finish();
  lights?.finish();
}
