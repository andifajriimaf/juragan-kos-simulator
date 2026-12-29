import {
  DepthTexture, LessEqualCompare, LinearFilter, PCFShadowMap, RedFormat,
  UnsignedIntType, WebGLRenderTarget, type DirectionalLight, type Scene, type DirectionalLightShadow, type ShadowMapType,
} from 'three';

// Three r187 samples only depthTexture for PCF. Keep the same depth format,
// comparison and filtering. The unused color attachment can be R8 instead of RGBA8.
export function prepareSunShadowTarget(
  shadow: DirectionalLightShadow, type: ShadowMapType, reversedDepth: boolean,
): void {
  if (shadow.map || type !== PCFShadowMap || reversedDepth) return;
  const { x, y } = shadow.mapSize;
  const depth = new DepthTexture(x, y, UnsignedIntType);
  depth.compareFunction = LessEqualCompare;
  depth.minFilter = depth.magFilter = LinearFilter;
  const target = new WebGLRenderTarget(x, y, { format: RedFormat, depthTexture: depth });
  target.texture.name = 'sun-pcf-color';
  depth.name = 'sun-pcf-depth';
  shadow.map = target;
  shadow.camera.updateProjectionMatrix();
}

// Kos and the garden/lake share the same PCF path as Pasar. Chain the
// existing tree batch hook and allocate only for an actual depth pass.
export function installSunShadowTarget(scene: Scene, sun: DirectionalLight): void {
  const previous = scene.onBeforeRender;
  scene.onBeforeRender = function (renderer, world, camera, geometry, material, group) {
    previous.call(this, renderer, world, camera, geometry, material, group);
    const shadow = renderer.shadowMap;
    if (!sun.castShadow) {
      if (sun.shadow.map) {
        sun.shadow.map.dispose();
        sun.shadow.map = null;
      }
      return;
    }
    if (shadow.enabled && (shadow.autoUpdate || shadow.needsUpdate)) {
      prepareSunShadowTarget(sun.shadow, shadow.type, renderer.capabilities.reversedDepthBuffer);
    }
  };
}
