import * as THREE from 'three';
import type { Furniture } from './ownerLayout';

// One panel while watching. No video decoder or extra animation loop.
export function watchProgram(piece:Furniture,program:number,reduced:boolean) {
  const compact=piece.sku==='consoleTV';
  const plane=new THREE.PlaneGeometry(compact?1.115:1.046,compact?.61:.57);
  const material=new THREE.ShaderMaterial({
    uniforms:{clock:{value:0},food:{value:program===1}},
    vertexShader:`varying vec2 v; void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 v;
    uniform float clock;
    uniform bool food;
    void main(){
      vec2 p=(v-.5)*vec2(1.8,1.);
      vec3 c=mix(vec3(1.,.82,.56),vec3(.35,.72,.87),v.y);
      if(food){
        c=mix(vec3(.46,.23,.18),vec3(.95,.72,.4),v.y);
        if(length(p*vec2(1.,1.7)+vec2(0.,.38))<.43)c=vec3(.97,.92,.78);
        if(length(p*vec2(1.,1.9)+vec2(0.,.34))<.32)c=vec3(.94,.52,.18);
        if(p.y>-.05 && p.y<.33 && abs(sin(24.*p.x+sin(clock*2.+p.y*17.)))<.28 && abs(p.x)<.18)c=mix(c,vec3(1.),.55);
      }else{
        if(length(p-vec2(.46,.26))<.11)c=vec3(1.,.94,.58);
        if(p.y<.11*sin(p.x*5.+.28*clock)+.05)c=vec3(.29,.57,.44);
        if(p.y<-.07)c=vec3(.16,.49,.61)+.08*sin(p.y*70.+sin(p.x*7.+clock));
        p.x-=sin(clock*.55)*.55;
        if(abs(p.x)<.145 && abs(p.y+.23)<.028)c=vec3(.51,.27,.16);
        if(p.y>-.2 && p.y<.06 && p.x>0. && p.x<(.06-p.y)*.52)c=vec3(1.,.85,.65);
      }
      gl_FragColor=vec4(c,1.);
    }`
  });
  const panel=new THREE.Mesh(plane,material);
  panel.position.set(0,compact?.85:.872,compact?.042:.006);
  const start=performance.now();
  if(!reduced)panel.onBeforeRender=()=>{material.uniforms.clock.value=(performance.now()-start)/1000};
  piece.root.add(panel);
  return ()=>{ panel.removeFromParent();plane.dispose();material.dispose() };
}
