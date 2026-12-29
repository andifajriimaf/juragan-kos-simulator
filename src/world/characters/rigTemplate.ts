import type * as THREE from 'three';
import type { RiggedGlbBundle } from './types.ts';
import { computeSkinnedBox3 } from './modelUtils.ts';
import { createJogClip } from './jogClip.ts';
import { polishWalkClipVerticalBob } from './walkBobPolish.ts';

// Hanya data sebelum penskalaan dan pose. Mixer, action dan tulang tetap per aktor.
const templates = new WeakMap<RiggedGlbBundle, ReturnType<typeof prepareTemplate>>();

function prepareTemplate(bundle: RiggedGlbBundle, clone: THREE.Group) {
  const box = computeSkinnedBox3(clone);
  const names = new Set<string>();
  clone.traverse(node => names.add(node.name));

  function prepareClip(source?: THREE.AnimationClip) {
    if (!source) return null;
    const clip = source.clone();
    clip.tracks = clip.tracks.filter(track => {
      const dot = track.name.lastIndexOf('.');
      return names.has(dot > 0 ? track.name.slice(0, dot) : track.name);
    });
    return clip;
  }

  const explicitIdle = prepareClip(bundle.clips.find(c => /^idle/i.test(c.name)));
  const clipWalk = prepareClip(bundle.clips.find(c => /walk/i.test(c.name)));
  if (clipWalk) polishWalkClipVerticalBob(clipWalk);
  const hasSpecialClip = bundle.clips.some(c => /wave|lookphone|lookaround|talk|greet/i.test(c.name));
  const clipRun = prepareClip(bundle.clips.find(c => /^(run|jog)/i.test(c.name))) ?? (clipWalk ? createJogClip(clone, clipWalk) : null);
  return { box, explicitIdle, clipWalk, clipRun, hasSpecialClip };
}

export function getRigTemplate(bundle: RiggedGlbBundle, clone: THREE.Group) {
  const cached = templates.get(bundle);
  if (cached) return cached;
  const template = prepareTemplate(bundle, clone);
  templates.set(bundle, template);
  return template;
}
