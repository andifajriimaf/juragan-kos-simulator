import * as THREE from 'three';

// Local projection keeps the grain attached when the piece rotates. No UV atlas or extra pass.
const patterns=[
  '',
  'sin(78.*p.y + 5.*sin(9.*p.x + sin(7.*p.y)))',
  'sin(p.x*145.)*sin(p.y*145.)',
  'sin(p.x*380.)*cos(p.y*346.)*.38 + .55*(1.-abs(dot(normalize(vViewPosition),normal)))',
  '1.-2.*smoothstep(.01,.18,abs(sin(10.*p.x+6.*p.y+1.7*sin(7.*p.y+sin(14.*p.x)))))',
  '(.5*sin(285.*p.x)+.5*cos(281.*p.y))',
];
const originals=new WeakMap<THREE.MeshStandardMaterial,number>();
export function surface(mat:THREE.MeshStandardMaterial,id:number){
  if((mat.userData.decorFinish??0)===id)return;
  if(!originals.has(mat))originals.set(mat,mat.roughness);
  mat.userData.decorFinish=id;
  mat.roughness=id?[0,.64,.83,.96,.31,.9][id]:originals.get(mat)!;
  mat.customProgramCacheKey=()=> 'decor-surface-'+id;
  mat.onBeforeCompile=shader=>{
    if(!id)return;
    shader.vertexShader='varying vec3 decorLocal;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\ndecorLocal = position;');
    shader.fragmentShader='varying vec3 decorLocal;\n'+shader.fragmentShader.replace('#include <normal_fragment_maps>',
      `#include <normal_fragment_maps>
      {
        vec2 p=decorLocal.xy+decorLocal.z*vec2(.45,.87);
        float fade=1.-smoothstep(.003,.035,length(fwidth(p)));
        float detail=${patterns[id]};
        diffuseColor.rgb *= 1.+fade*.19*detail;
      }`);
  };
  mat.needsUpdate=true;
}
