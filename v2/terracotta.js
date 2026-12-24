import {scaled,table} from './fastnum.js';
let pending;
async function data(name){
  const r=await fetch(new URL('./north/'+name+'.bin.gz',import.meta.url));
  if(!r.ok)throw Error(name+' response '+r.status);
  const b=await r.arrayBuffer();
  return new Uint8Array(b,0,1)[0]===31?
    new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer():b;
}
function shape(T,b,k){
 const [id,n,f,key]=new Uint32Array(b,0,4);
 if(id!==0x4445434b||k!==(key&15)||n<3||!f||b.byteLength!==16+12*n+12*f)throw Error('Rowling layout');
 const p=scaled(new Int16Array(b,16,3*n),.002);
 const tint=table(new Uint8Array(b,16+n*9,n*3),x=>Math.pow(x/255,2.2)*(k>0&&k<8?.45:.334));
 const g=new T.BufferGeometry();
 g.setAttribute('position',new T.BufferAttribute(p,3));
 g.setAttribute('normal',new T.BufferAttribute(new Int8Array(b,16+n*6,n*3),3,true));
 g.setAttribute('color',new T.BufferAttribute(tint,3));
 g.setIndex(new T.BufferAttribute(new Uint32Array(b,16+12*n,f*3),1));
 const mat=new T.MeshStandardMaterial({roughness:.76,metalness:.03,vertexColors:true,side:T.DoubleSide});
 if(k===0||k===8){
  const split=key>>>4;
  let m=mat;
  if(split){
   g.addGroup(0,split*3,0);
   g.addGroup(split*3,3*(f-split),1);
   m=[mat,new T.MeshStandardMaterial({color:0xa5c1c6,roughness:.105,metalness:.4,transparent:true,opacity:.28,depthWrite:false,side:T.DoubleSide})];
  }
  const o=new T.Mesh(g,m);o.position.set(30,0,45);return o;
 }
 return [g,mat];
}
import {streetMirror} from './street-mirror.js';
export async function nueces(T,tile){
 pending??=Promise.all([data('south0'),data('south8'),fetch(new URL('./north/maroon.bin',import.meta.url)).then(r=>r.arrayBuffer())]).catch(e=>{pending=null;throw e});
 const [balconies,garage,wall]=await pending;
 const group=new T.Group();
 group.rotation.y=-.0935472875277954;
 group.name='2400 Nueces • south';
 const metal=shape(T,balconies,0);metal.position.set(-421,25,-177);
 metal.castShadow=metal.receiveShadow=true;
 group.add(metal);
 {const w=globalThis.__rest?.();if(w)await w}
 const north=shape(T,garage,8);north.position.set(-421,25,-278);
 north.castShadow=north.receiveShadow=true;group.add(north);
 {const w=globalThis.__rest?.();if(w)await w}
 const g=new T.BufferGeometry();
 g.setAttribute('position',new T.BufferAttribute(new Float32Array(wall),3));g.computeVertexNormals();
 const mat=new T.MeshStandardMaterial({color:0x673031,side:T.DoubleSide,roughness:.535,metalness:.11});
 mat.onBeforeCompile=s=>{
  s.vertexShader='varying vec2 field;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n field=position.xy;');
  s.fragmentShader='varying vec2 field;\n'+s.fragmentShader.replace('#include <color_fragment>',`
   #include <color_fragment>
   vec2 pos=field/vec2(.347,.188);
   vec2 fw=max(fwidth(pos),vec2(.0001));
   pos.x+=.5*mod(floor(pos.y),2.);
   vec2 seams=1.-smoothstep(vec2(.001),vec2(.015)+fw*.5,.5-abs(fract(pos)-.5));
   float show=1.-smoothstep(.29,.87,max(fw.x,fw.y));
   vec3 randomCell=fract(floor(pos).xyx*vec3(.1031,.103,.0973));
   randomCell+=dot(randomCell,randomCell.yzx+33.33);
   float variation=fract((randomCell.x+randomCell.y)*randomCell.z)-.5;
   diffuseColor.rgb*=1.+show*(vec3(.29,.32,.29)*variation-.29*max(seams.x,seams.y)+.077*(fract(pos.y)-.5));
  `);
 };
 mat.customProgramCacheKey=()=> 'nueces-shingles';
 const burgundy=new T.Mesh(g,mat);burgundy.receiveShadow=true;group.add(burgundy);
 const glass=new T.MeshStandardMaterial({color:0x4e6468,roughness:.125,metalness:.67});
 glass.name='Shop glass';streetMirror(glass,tile);
 const shop=new T.Mesh(new T.PlaneGeometry(31.7,3.314),glass);
 shop.position.set(-425.72,1.937,-178.482);shop.receiveShadow=true;
 group.add(shop);
 return group;
}
