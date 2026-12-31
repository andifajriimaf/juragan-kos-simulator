import type { Object3D } from 'three';

// Only scheduled market actors and folded props. A visible object outside
// the camera can still cast shadows. Keep explicit world queries intact.
export function deferAbsentVisual(group: Object3D) {
  const update = group.updateMatrixWorld;
  let deferred = false;
  group.updateMatrixWorld = force => {
    if (!group.visible) {
      deferred = true;
      return;
    }
    update.call(group, force || deferred);
    deferred = false;
  };
}
