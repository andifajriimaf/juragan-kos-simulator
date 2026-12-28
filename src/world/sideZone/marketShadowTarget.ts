import {
  DepthTexture, LessEqualCompare, LinearFilter, PCFShadowMap, RedFormat,
  UnsignedIntType, WebGLRenderTarget, type DirectionalLightShadow, type ShadowMapType,
} from 'three';

// Three r187 samples only depthTexture for PCF. Keep the same depth format,
// comparison and filtering. The unused color attachment can be R8 instead of RGBA8.
export function prepareMarketShadowTarget(
  shadow: DirectionalLightShadow, type: ShadowMapType, reversedDepth: boolean,
): void {
  if (shadow.map || type !== PCFShadowMap || reversedDepth) return;
  const { x, y } = shadow.mapSize;
  const depth = new DepthTexture(x, y, UnsignedIntType);
  depth.compareFunction = LessEqualCompare;
  depth.minFilter = depth.magFilter = LinearFilter;
  const target = new WebGLRenderTarget(x, y, { format: RedFormat, depthTexture: depth });
  target.texture.name = 'market-pcf-color';
  depth.name = 'market-pcf-depth';
  shadow.map = target;
  shadow.camera.updateProjectionMatrix();
}
