import {scaled,table} from './fastnum.js';
import {streetMirror} from './street-mirror.js';
function block(T,root,name,mat){
 const pos=[],ink=[],idx=[],nrm=[];
 const color=new T.Color(),v=new T.Vector3();
 const source=new T.BoxGeometry(1,1,1);
 const add=(l,r,b,t,back,face,tint,glow=1)=>{
   const i=pos.length/3;
   color.set('#'+tint).multiplyScalar(.331*glow);
   for(let j=0;j<24;j++){
    v.fromBufferAttribute(source.attributes.position,j);
    pos.push(v.x>0?face:back,v.y>0?t:b,v.z>0?r:l);
    nrm.push(...v.fromBufferAttribute(source.attributes.normal,j).toArray());
    ink.push(...color.toArray());
   }
   for(const j of source.index.array)idx.push(j+i);
 };
 const pane=(l,r,b,t,face,tint)=>{
   const i=pos.length/3;
   color.set('#'+tint).multiplyScalar(.38);
   pos.push(face,b,l,face,t,l,face,t,r,face,b,r);
   for(let j=0;j<4;j++){nrm.push(1,0,0);ink.push(...color.toArray())}
   idx.push(i,i+1,i+2,i,i+2,i+3);
 };
 const done=(cast=true)=>{
  source.dispose();
  const g=new T.BufferGeometry();
  for(const [key,data] of [['position',pos],['normal',nrm],['color',ink]])g.setAttribute(key,new T.Float32BufferAttribute(data,3));
  g.setIndex(idx);
  const o=new T.Mesh(g,mat);o.name=name;o.castShadow=cast;o.receiveShadow=true;o.renderOrder=cast?1.08:2.16;
  root.add(o);
 };
 return {add,pane,done};
}
function removeCanvas(T,obj,basis){
 const inv=basis.matrix.clone().invert(),m=new T.Matrix4(),v=new T.Vector3(),changes=[];
 let total=0;
 obj.updateMatrixWorld(true);
 obj.traverse(o=>{
  const g=o.geometry,ix=g?.index;
  if(!o.isMesh||!ix||g.groups.length)return;
  m.multiplyMatrices(inv,o.matrixWorld);
  const p=g.attributes.position;
  const flags=new Uint8Array(p.count);
  for(let i=0;i<p.count;i++){
   v.fromBufferAttribute(p,i).applyMatrix4(m);
   if(v.x>-.03&&v.x<1.25&&v.z>-.05&&v.z<4.9&&v.y>2.26&&v.y<3.61)flags[i]=v.x>.167?2:1;
  }
  const drop=new Set();
  for(let i=0;i<ix.count;i+=3){
   const a=flags[ix.getX(i)],b=flags[ix.getX(i+1)],c=flags[ix.getX(i+2)];
   if(a*b*c && (a===2||b===2||c===2))drop.add(i);
  }
  if(drop.size){changes.push([g,drop]);total+=drop.size}
 });
 if(total!==38){console.error('Guadalupe mounting changed',total);return false}
 for(const [g,drop] of changes){
   const ix=g.index,keep=[];
   for(let i=0;i<ix.count;i+=3)if(!drop.has(i))keep.push(ix.getX(i),ix.getX(i+1),ix.getX(i+2));
   g.setIndex(keep);
 }
 return true;
}
function storefront(T,scene,tile){
 const group=new T.Group();group.name='2416 Guadalupe';
 group.position.set(-226.7639,0,-248.6177);group.rotation.y=-Math.atan2(.090974,.995853);group.updateMatrix();
 if(!removeCanvas(T,scene,group))return null;
 const finish=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.514,metalness:.18});
 finish.onBeforeCompile=s=>{
  s.vertexShader='varying vec3 booth;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n booth=position;');
  s.fragmentShader='varying vec3 booth;\n'+s.fragmentShader.replace('#include <opaque_fragment>',`
   float night=1.-smoothstep(.00023,.124,v2NightRadiance);
   float kitchen=step(.175,booth.x)*(1.-smoothstep(.271,.336,booth.x))*step(1.06,booth.y)*step(booth.y,2.336);
   float rail=step(.274,booth.x)*step(booth.y,2.335)*step(.94,booth.y);
   outgoingLight+=v2NightRadiance*night*diffuseColor.rgb*vec3(1.,.697,.392)*(4.16*kitchen+.72*rail);
   #include <opaque_fragment>
  `);
 };
 finish.customProgramCacheKey=()=> 'noodle-shelves';
 const body=block(T,group,'Walk-up kitchen',finish);
 const led=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide});
 led.onBeforeCompile=s=>{s.fragmentShader=s.fragmentShader.replace('#include <opaque_fragment>','outgoingLight*=v2NightRadiance;\n#include <opaque_fragment>')};
 led.customProgramCacheKey=()=> 'noodle-counter';
 const lit=block(T,group,'Kitchen lights',led);
 const glass=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,metalness:.21,roughness:.12,transparent:true,depthWrite:false,opacity:.51});
 glass.name='Serving window glass';glass.forceSinglePass=true;streetMirror(glass,tile);
 const panes=block(T,group,'Sliding panes',glass);
 const u=x=>4.825-x*.004,h=y=>3.704-y*.004;
 const B=(x,y,w,l,d,t,c,s=body,b=1)=>s.add(u(x+w),u(x),h(y+l),h(y),d,t,c,b);
 const off='3e272a',silver='c0bfb8',frame='807574',edge='b2ac9f';
 B(-3,-40,1206,942,.05,.151,'efe6cc');
 B(-4,-52,1208,23,.031,.221,'464142');
 const tex=new T.TextureLoader().load(new URL('./north/dragon.webp',import.meta.url).href,()=>window.__v2?.redraw());
 tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=8;
 const paint=new T.MeshStandardMaterial({map:tex,color:0x9e9b94,roughness:.76,metalness:.025});
 paint.onBeforeCompile=s=>{
  s.fragmentShader=s.fragmentShader.replace('#include <opaque_fragment>',`
   float night=1.-smoothstep(.0002,.11,v2NightRadiance);
   vec2 light=vMapUv;
   float height=pow(max(0.,light.y),2.);
   float spot=.26+1.54*height+.54*(1.-smoothstep(.0,.49,light.y));
   spot+=1.42*pow(max(0.,1.-length((light-vec2(.34,.93))*vec2(2.8,2.3))),2.);
   float speck=fract(52.982*fract(dot(floor(light*vec2(2400.,1800.)),vec2(.06711,.00584))));
   outgoingLight+=night*diffuseColor.rgb*spot*vec3(1.14,.956,.742)*v2NightRadiance;
   outgoingLight*=.93+.103*speck;
   #include <opaque_fragment>
  `);
 };
 paint.customProgramCacheKey=()=> 'Fire dragon';
 const sign=new T.Mesh(new T.PlaneGeometry(4.8,3.6),paint);
 sign.rotation.y=Math.PI*.5;sign.position.set(.157,1.904,2.425);sign.receiveShadow=true;
 group.add(sign);
 // Recessed red kitchen, four panes, distinct rails, light strips and shelves.
 B(459,341,686,328,.159,.173,'271b1c');
 for(let j=0;j<4;j++){
   const x=465+j*168;
   B(x,354,166,291,.177,.192,j%2?'922927':'771d25',lit,1.88);
   for(const y of [401,532]){
    B(x,y,166,9,.192,.234,off);
    B(x+11,y+10,145,4,.214,.241,'ffb35c',lit,4.85);
   }
   for(let k=0;k<4;k++){
    if(j===2 || j===1&&k!==3 || j===3&&k===0)continue;
    const a=x+14+k*32+(j>0?7:0),b=(k*7+j*11)%26-14;
    B(a,495-b,21,37+b,.218,.26,['ae3025','f4cb68','ad795a','d45035'][(k+j)%4]);
    B(a+1,488-b,19,7,.213,.251,'5e3a2d');
    B(a+2,507-b,17,9,.25,.269,'e4dbbb');
   }
   if(j===2||j===1){
    for(let k=0;k<(j===2?3:2);k++){
     const a=x+14+k*45;
     for(let i=0;i<2+(k+j)%4;i++){
      const y=517-i*12;
      B(a+4,y,28,13,.205,.267,'b9aa96');
      B(a,y-2,36,5,.201,.271,'e6d6bd');
      B(a+3,y+2,29,3,.218,.269,'853734');
     }
    }
   }
   if(j===3)for(let k=0;k<3;k++){
    const a=x+k*24+14;
    B(a,426,14,40,.2,.237,'ba3234');
    B(a+3,416,7,10,.201,.232,'d28555');
   }
   panes.pane(u(x+164),u(x+1),h(645),h(356),.335,j%2?'6b4645':'553838');
   B(x,347,9,305,.274,.358,silver);
   B(x+155,347,11,305,.291,.366,edge);
   B(x+11,346,145,44,.337,.363,'817674');
   B(x+11,391,145,6,.349,.372,'d3c4ab');
   B(x+130,535,6,52,.354,.388,silver);
 }
 B(456,334,690,21,.173,.383,frame);
 B(454,328,695,12,.197,.414,'393338');
 B(456,649,691,18,.173,.393,frame);
 for(const x of [451,792,1134])B(x,336,18,318,.173,.398,silver);
 for(const x of [461,800]){
  B(x,650,331,14,.212,.581,'c6b8a6');
  B(x,664,331,9,.564,.59,'85796f');
  B(x+10,665,309,6,.429,.493,'ffe1b3',lit,4.27);
 }
 for(const x of [99,405,1050]){
  B(x-4,-23,8,7,.162,.694,'494449');
  B(x-28,-21,56,18,.568,.718,'4f4741');
  B(x-23,-3,46,3,.569,.699,'ffe4b9',lit,3.1);
 }
 body.done();lit.done(false);panes.done(false);
 return group;
}

async function data(name){
  const r=await fetch(new URL('./north/'+name+'.bin.gz',import.meta.url));
  if(!r.ok)throw Error(name+' response '+r.status);
  const b=await r.arrayBuffer();
  return new Uint8Array(b,0,1)[0]===31?
    new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer():b;
}
function shape(T,b,k){
 const [id,n,f,key]=new Uint32Array(b,0,4);
 if(id!==0x4445434b||k!==(key&15)||n<3||!f||b.byteLength!==16+12*n+12*f)throw Error('Interior layout');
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
function clearWall(T,obj,basis,tile,slug,width,height,expected){
 const id=tile.buildings.indexOf(slug),inv=basis.matrix.clone().invert(),m=new T.Matrix4(),v=new T.Vector3(),changes=[];
 let total=0;
 obj.updateMatrixWorld(true);
 obj.traverse(o=>{
  const g=o.geometry,ix=g?.index,ids=g?.attributes._building;
  if(!o.isMesh||!ix||!ids||g.groups.length)return;
  m.multiplyMatrices(inv,o.matrixWorld);
  const p=g.attributes.position,keep=new Uint8Array(p.count);
  for(let i=0;i<p.count;i++){
   if(ids.getX(i)!==id)continue;
   v.fromBufferAttribute(p,i).applyMatrix4(m);
   if(v.x> -3.&&v.z>-.05&&v.z<width+.05&&v.y<height)keep[i]=1;
  }
  const drop=new Set();
  for(let i=0;i<ix.count;i+=3){
   if(keep[ix.getX(i)]&&keep[ix.getX(i+1)]&&keep[ix.getX(i+2)])drop.add(i);
  }
  if(drop.size){changes.push([g,drop]);total+=drop.size}
 });
 if(total!==expected){console.error('Store opening changed',slug,total);return false}
 for(const [g,drop] of changes){
  const ix=g.index,keep=[];
  for(let i=0;i<ix.count;i+=3)if(!drop.has(i))keep.push(ix.getX(i),ix.getX(i+1),ix.getX(i+2));
  g.setIndex(keep);
 }
 return true;
}
function inscribe(T,root,word,color,w,h,x,y,z,scale=1,tracking=12,layer=3.01){
 const canvas=document.createElement('canvas');
 canvas.width=2048;canvas.height=256;
 const c=canvas.getContext('2d');
 c.font='bold 170px Arial, sans-serif';c.letterSpacing=tracking+'px';c.textAlign='center';c.textBaseline='middle';
 const measure=c.measureText(word);
 c.translate(1024,128);c.scale(2028/(measure.width||2048),1.21);
 c.fillStyle=color;c.fillText(word,tracking/2,-4);
 const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.anisotropy=8;
 const mat=new T.MeshBasicMaterial({map,transparent:true,depthWrite:false});
 mat.onBeforeCompile=s=>{s.fragmentShader=s.fragmentShader.replace('#include <opaque_fragment>','outgoingLight*=v2NightRadiance*'+scale.toFixed(3)+';\n#include <opaque_fragment>')};
 mat.customProgramCacheKey=()=> 'halo-letters'+scale;
 const o=new T.Mesh(new T.PlaneGeometry(w,h),mat);
 o.position.set(x,y,z);o.rotation.y=Math.PI*.5;o.renderOrder=layer;root.add(o);return o;
}
let room;
async function urban(T,obj,tile){
 const shop=new T.Group();
 shop.name='Urban Outfitters • Guadalupe';shop.position.set(-227.3094,0,-243.7903);
 shop.rotation.y=-Math.atan2(.090662,.995882);shop.updateMatrix();
 room??=data('retail0').catch(e=>{room=null;throw e});
 const b=await room;
 if(!clearWall(T,obj,shop,tile,'atx-3923ae08',15.81,8.611,1116))return null;
 const body=shape(T,b,0);body.position.set(0,0,0);
 body.receiveShadow=body.castShadow=true;body.material.roughness=.712;
 body.material.onBeforeCompile=s=>{
  s.vertexShader='varying vec3 aisle;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n aisle=position;');
  s.fragmentShader='varying vec3 aisle;\n'+s.fragmentShader.replace('#include <opaque_fragment>',`
   float night=1.-smoothstep(.00023,.124,v2NightRadiance);
   float distanceIn=1.-smoothstep(-.52,.01,aisle.x);
   vec2 cell=fract((aisle.xz+vec2(1.37,-1.16))/vec2(2.48,1.892)+.5)-.5;
   float zone=exp(-5.*dot(cell,cell));
   float deck=step(4.14,aisle.y);
   float central=1.-smoothstep(1.8,2.96,abs(aisle.z-7.905));
   float falloff=.155+.92*zone+.19*abs(normal.y);
   vec3 tint=mix(vec3(1.26,.991,.75),vec3(.835,1.125,1.21),max(.54*deck,central));
   float shade=.31+.69*smoothstep(.019,.62,min(aisle.z,15.81-aisle.z));
   float lamp=distanceIn*step(.323,diffuseColor.r)*step(.298,diffuseColor.b);
   vec3 glow=diffuseColor.rgb*tint*shade*mix(.65,6.33,night)*falloff;
   outgoingLight+=v2NightRadiance*(glow*distanceIn+vec3(1.,.946,.852)*lamp*mix(1.42,16.,night));
   #include <opaque_fragment>
  `);
 };
 body.material.customProgramCacheKey=()=>'guadalupe-interior-1';
 shop.add(body);
 const mat=new T.MeshStandardMaterial({side:T.DoubleSide,metalness:.15,roughness:.122,transparent:true,opacity:.371,depthWrite:false,vertexColors:true});
 mat.name='Outfitters glass';mat.forceSinglePass=true;streetMirror(mat,tile);
 const previous=mat.onBeforeCompile;const oldKey=mat.customProgramCacheKey.bind(mat);
 mat.onBeforeCompile=(s,r)=>{
  previous.call(mat,s,r);
  s.fragmentShader=s.fragmentShader.replace('#include <opaque_fragment>','diffuseColor.a=mix(.131,.39,smoothstep(.00023,.124,v2NightRadiance));\n#include <opaque_fragment>');
 };
 mat.customProgramCacheKey=()=>oldKey()+'|retail-open';
 const window=block(T,shop,'Store windows',mat);
 for(const [l,r] of [[0,2.44],[2.44,5.262],[5.262,10.547],[10.547,13.37],[13.37,15.81]]){
  window.pane(l,r,.192,l===5.262?3.75:2.696,.067,'565753');
  window.pane(l,r,4.715,8.09,.073,'566663');
 }
 window.done(false);
 inscribe(T,shop,'urban outfitters','#e6edff',9.74,.765,.447,4.289,7.905,1.48,35);
 return shop;
}

export async function onTheDrag(T,obj,tile){
 if(tile.id==="n_-1_-2")return juice(T,tile);
 const group=new T.Group();
 for(const o of [storefront(T,obj,tile),await urban(T,obj,tile)])if(o)group.add(o);
 return group;
}
// East-facing bay immediately beyond the walk-up shop. Tenant and dimensions
// inferred from the neighboring façades in the Guadalupe Street photograph.
function juice(T,tile){
 const scene=new T.Group();
 scene.position.set(-227.3192,0,-257.1701);scene.rotation.y=-Math.atan2(.094724,.995504);
 scene.name='Smoothie shop';
 const lacquer=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,metalness:.122,roughness:.597});
 const {add,done}=block(T,scene,'Canopy and raised fascia',lacquer);
 const frost='e1e1db',gray='85888a',slate='545761',steel='d2d5cf';
 add(.005,8.437,3.092,5.862,.172,.274,gray);
 add(.003,8.444,5.826,5.942,.102,.401,frost);
 add(.019,4.125,3.164,5.906,.281,.557,'aa2430');
 add(.035,4.071,5.889,5.931,.318,.539,'d14148');
 add(-.01,7.743,3.056,3.281,.143,1.029,'abaeb1');
 add(-.03,7.762,3.062,3.305,.967,1.076,frost);
 add(.001,7.759,3.001,3.073,.176,.961,slate);
 for(const z of [4.31,5.692,7.074]){
  add(z-.56,z+.56,3.325,5.803,.273,.32,'55565a');
  for(const side of [-1,1])add(z-.047+.606*side,z+.047+.606*side,3.292,5.87,.293,.433,'c7cace');
  for(let k=0;k<14;k++)add(z-.544+k*.079,z-.513+k*.079,3.416,5.743,.317,.353,'70777b');
 }
 for(const z of [.122,4.204,8.28]){
  add(z-.179,z+.179,.016,3.112,.076,.253,gray);
  add(z-.159,z+.159,.018,3.081,.24,.275,steel);
 }
 for(const z of [2.163,6.24]){
  add(z-1.812,z+1.812,2.663,3.061,.037,.186,'333642');
  add(z-1.815,z+1.813,.055,.233,-.15,.22,slate);
  for(const edge of [-.607,.607])add(z+edge-.041,z+edge+.042,.109,2.704,-.236,.097,steel);
  add(z-1.815,z+1.813,2.151,2.221,-.13,.067,gray);
 }
 const logo=new T.Shape();
 logo.moveTo(-.443,.118);logo.lineTo(-.216,-.03);logo.lineTo(0,.172);logo.lineTo(.216,-.03);logo.lineTo(.443,.118);logo.lineTo(.357,-.177);
 logo.quadraticCurveTo(0,-.101,-.357,-.177);logo.closePath();
 const material=new T.MeshBasicMaterial({color:0xfff5e6});
 material.onBeforeCompile=s=>{s.fragmentShader=s.fragmentShader.replace('#include <opaque_fragment>','outgoingLight*=v2NightRadiance*1.78;\n#include <opaque_fragment>')};
 material.customProgramCacheKey=()=> 'backlit-white-letters';
 const obj=new T.Mesh(new T.ExtrudeGeometry(logo,{depth:.064,bevelThickness:.011,bevelSize:.009,bevelSegments:2}),material);
 obj.rotation.y=Math.PI*.5;obj.position.set(.558,5.06,2.097);obj.castShadow=true;scene.add(obj);
 for(const [dz,dy] of [[-.435,5.305],[.435,5.305],[0,5.373]]){
  const dot=new T.Mesh(new T.SphereGeometry(.079,10,6),material);
  dot.position.set(.616,dy,2.097+dz);scene.add(dot)
 }
 for(const [word,y,width] of [['SMOOTHIE',4.604,2.87],['KING',4.091,1.526]]){
  // The dark return must sort behind the face from every camera angle.
  // Use closely spaced layers for the painted sides of the raised letters.
  const edge=inscribe(T,scene,word,'#611f29',width,.602,.564,y-.012,2.105,.384,3,2.85);
  for(let k=1;k<6;k++){
   const slice=edge.clone();
   slice.position.x+=.014*k;slice.position.y+=.002*k;
   slice.renderOrder+=.01*k;scene.add(slice);
  }
  inscribe(T,scene,word,'#fff6eb',width,.602,.648,y,2.105,1.81,3);
 }
 const bulbs=block(T,scene,'Display illumination',material);
 for(const z of [.73,2.41,4.81,6.49])bulbs.add(z-.125,z+.125,2.951,3.016,.667,.776,'ffddaa');
 bulbs.done(false);
 // Abstract cup graphics, window posters and door pull rails.
 for(const [z,palette] of [[.936,'c22636'],[7.427,'a73235']]){
  add(z-.414,z+.414,.456,1.979,-.089,-.04,palette);
  add(z-.385,z+.385,.474,.832,-.041,-.026,'e2cfaa');
  for(let i=0;i<3;i++){
   const k=z+(i-1)*.224;
   add(k-.082,k+.082,.982,1.425,-.051,-.018,['e6b156','e5bec2','92b881'][i]);
   add(k-.094,k+.094,1.425,1.484,-.051,-.016,frost);
   add(k-.013,k+.003,1.48,1.58,-.051,-.015,steel);
  }
  for(let k=0;k<4;k++)add(z-.292,z+.292-k*.047,.522+.065*k,.544+.065*k,-.03,-.019,'a9293c');
  inscribe(T,scene,'SMOOTHIES','#fff5df',.693,.207,.012,1.789,z,.911,3);
 }
 for(const z of [1.69,2.624])add(z-.022,z+.022,.824,1.384,.064,.118,steel);
 done();return scene;
}
