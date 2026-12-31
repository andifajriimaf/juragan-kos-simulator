import * as THREE from 'three';

// The room builder marks only furniture and decorative subtrees. Never
// suspend gameplay roots, lights, triggers or a whole floor.
const interiors = new WeakSet<THREE.Group>();
export function markRoomInterior(group: THREE.Group): void {
  interiors.add(group);
}

const base = THREE.Object3D.prototype.updateMatrix;

// Three normally recomposes every local matrix on every scene traversal.
// Recomposing the scene itself also forces every descendant's world matrix.
// Only cache auto-managed local matrices, never the animation state.
// The graph, propagation of force/dirty flags and custom nodes stay with Three.
export class KosTransforms {
  private readonly fixed: THREE.Object3D[] = [];
  private readonly shop: THREE.Object3D[] = [];
  private readonly interiors: THREE.Group[] = [];
  readonly dispose: () => void;

  constructor(scene: THREE.Scene) {
    const update = scene.updateMatrixWorld;
    scene.updateMatrixWorld = (force) => {
      const previous = traversal;
      traversal = force ? undefined : this;
      try {
        update.call(scene, force);
      } finally {
        traversal = previous;
      }
    };
    this.dispose = () => {
      this.resetShop();
      for (const node of this.fixed) node.updateMatrix = base;
      for (const node of this.interiors) node.updateMatrixWorld = THREE.Object3D.prototype.updateMatrixWorld;
      this.interiors.length = 0;
      this.fixed.length = 0;
      scene.updateMatrixWorld = update;
    };
  }

  resetShop(): void {
    for (const node of this.shop) node.updateMatrix = base;
    this.shop.length = 0;
  }

  watch(node: THREE.Object3D, shop: boolean): void {
    if (!node.matrixAutoUpdate || node.updateMatrix !== base ||
        (node.updateMatrixWorld !== THREE.Object3D.prototype.updateMatrixWorld && !(node instanceof THREE.Scene)) ||
        !(node instanceof THREE.Group || node instanceof THREE.Mesh || node instanceof THREE.Scene)) return;
    (shop ? this.shop : this.fixed).push(node);
    if (!shop && node instanceof THREE.Group && interiors.has(node)) {
      this.interiors.push(node);
      let deferred = false;
      const update = node.updateMatrixWorld;
      node.updateMatrixWorld = force => {
        if (traversal === this && !node.visible && !force) {
          deferred = true;
          return;
        }
        // Always replay all child transforms on the first visible frame,
        // including edits or model swaps made behind a closed door.
        update.call(node, force || deferred);
        deferred = false;
      };
    }
    cacheLocal(node);
  }
}

// Scoped to synchronous scene propagation. Forced passes and explicit world
// queries outside the render traversal always use Three's normal updates.
let traversal: KosTransforms | undefined;

function cacheLocal(node: THREE.Object3D): void {
  let parent: THREE.Object3D | null;
  let x = NaN, y = 0, z = 0, qx = 0, qy = 0, qz = 0, qw = 0, sx = 0, sy = 0, sz = 0;
  node.updateMatrix = () => {
    if (node.pivot !== null || !node.matrixAutoUpdate || !node.matrixWorldAutoUpdate) {
      x = NaN;
      return base.call(node);
    }
    const p = node.position, q = node.quaternion, s = node.scale;
    if (node.parent === parent && x === p.x && y === p.y && z === p.z &&
        qx === q.x && qy === q.y && qz === q.z && qw === q.w &&
        sx === s.x && sy === s.y && sz === s.z) {
      // getWorldPosition() visits the scene many times while actors move.
      // An explicit update still runs, but a read of the same pose should
      // not force the entire graph to recompute on the next render.
      if (!traversal) base.call(node);
      return;
    }
    parent = node.parent;
    // An external update may have refreshed only this node, not its
    // children. Replay changed poses on the next full traversal.
    x = traversal ? p.x : NaN;
    y = p.y; z = p.z;
    qx = q.x; qy = q.y; qz = q.z; qw = q.w;
    sx = s.x; sy = s.y; sz = s.z;
    base.call(node);
  };
}

// The mixer still writes every pose. Only skip identical local compositions,
// leaving skinned mesh bind updates and parent propagation entirely to Three.
export function cacheRigTransforms(root: THREE.Group): () => void {
  const nodes: THREE.Object3D[] = [];
  root.traverse(node => {
    if (node.matrixAutoUpdate && node.updateMatrix === base) {
      cacheLocal(node);
      nodes.push(node);
    }
  });
  return () => {
    for (const node of nodes) node.updateMatrix = base;
    nodes.length = 0;
  };
}

// Only for visual subtrees with no active colliders or gameplay anchors while
// invisible. A moving parent can force a child even on an ordinary frame.
export function deferHiddenVisual(group: THREE.Group): void {
  const update = group.updateMatrixWorld;
  if (update !== THREE.Object3D.prototype.updateMatrixWorld) return;
  let deferred = false;
  group.updateMatrixWorld = force => {
    if (traversal && !group.visible) {
      deferred = true;
      return;
    }
    update.call(group, force || deferred);
    deferred = false;
  };
}
