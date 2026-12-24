// Window displays on the Drag. Only public-facing glass in the selected
// buildings receives a room. Opaque geometry and balcony rails stay intact.
const selected=new Set(["atx-9f1e1dcd", "atx-d8630595", "atx-14973f85", "atx-25272be7", "atx-3092f8d4", "atx-be85876f", "atx-1a919dc3", "atx-c0368fde", "atx-3cc9f7e2", "atx-3b9b52a7", "atx-12ad1d95", "atx-092630c8", "atx-5eca50d9", "atx-4f400622", "atx-faaeba6f", "atx-fdcca604", "atx-81f43505", "atx-267d6b29", "atx-694d91ee", "atx-7bbb119b", "atx-b7dece1c", "atx-189786bb", "atx-6f391d05", "atx-046bb3f1", "atx-637567b0", "atx-3923ae08", "atx-82811e0a", "atx-80c881e3", "atx-208bab24", "atx-4e494278", "atx-32f197b2", "atx-e1abe8b6", "atx-c35e2742", "atx-35b808d7", "atx-4d9c0911", "atx-ae797eee", "atx-8c74e3e7", "atx-e1722b3a", "atx-04869312", "atx-24e04326", "new-87fdc349", "new-4e5896bb", "new-b11e408d", "new-f7deb19f", "atx-6e3e769a", "atx-85f2991c", "atx-ccd0fb64", "atx-811f4a08", "far-e515121", "new-e600819", "new-e614252", "new-e629889", "new-e681865", "far-e621671", "atx-43ee5f3d", "new-e626889", "far-e641635", "atx-61784e72", "atx-8d52ab43"]);
const amount={value:.88};
export function displayStrength(v) {
  if(Number.isFinite(v))amount.value=Math.max(0,Math.min(1,v));
  return true;
}
const support=`
varying float vShop;
uniform float displayAmount;
float shopHash(vec2 p) {
  vec3 q=fract(p.xyx*vec3(.1315,.1328,.1167));
  q+=dot(q,q.yzx+35.6);
  return fract((q.x+q.y)*q.z);
}
float stripe(float d,float w,float aa) {return 1.-smoothstep(w-aa,w+aa,abs(d));}
float lane(float t,float s,float w,float aa) {return stripe((fract(t/s+.5)-.5)*s,w,aa);}
`;
const volume=`
{
 vec3 eye=(vec4(vViewPosition,0.)*viewMatrix).xyz;
 vec3 wallN=normalize((vec4(geometryNormal,0.)*viewMatrix).xyz);
 vec3 pg=cameraPosition-eye;
 float pixels=max(length(dFdx(pg)),length(dFdy(pg)));
 float fac=vShop>0.?displayAmount*(1.-smoothstep(.036,.126,pixels))*(1.-smoothstep(3.35,4.4,pg.y)):0.;
 if(fac>.001 && abs(wallN.y)<.04){
   vec2 along=normalize(vec2(-wallN.z,wallN.x));
   float across=dot(pg.xz,along);
   // Intersections with the rear wall, floor or ceiling. Keep the same
   // coordinate system across adjacent panes along the facade.
   float angle=max(.18,dot(wallN,normalize(eye)));
   float width=min(.225,.012+pixels/angle);
   vec2 slope=-vec2(dot(eye.xz,along),eye.y)/max(.62,dot(eye,wallN));
   float size=4.15+vShop*2.63;
   float ceilH=3.19+.36*vShop;
   float farD=min(size,max(0.,slope.y>0.?(ceilH-pg.y)/max(.0001,slope.y):(.09-pg.y)/min(-.0001,slope.y)));
   float foot=across+slope.x*farD+vShop*36.;
   float ht=pg.y+slope.y*farD;
   vec3 paper=vec3(1.,.828,.637);
   vec3 inside=vec3(.017,.018,.017);
   float lamp=0.;
   float dep=1.65+vShop*.76;
   float x=across+slope.x*dep+vShop*36.;
   float y=pg.y+slope.y*dep;
   if(vShop<1.){
   if(farD>=size-.01){
     float bay=fract(foot/2.85);
     float backdrop=mix(.42,1.,shopHash(vec2(floor(foot/2.85),vShop)));
     inside=vec3(.071,.063,.049)*backdrop;
     float core=1.-smoothstep(.375-width,.385+width,abs(bay-.5));
     core*=stripe(ht-1.39,1.098,width);
     float shelves=lane(ht,.434,.035,width);
     vec2 cell=floor(vec2(foot/.19,ht/.434));
     float book=shopHash(cell+vShop);
     vec3 detail=mix(vec3(.026,.026,.024),paper*book*.065,stripe(fract(ht/.434)-.33,.282,.01+width));
     detail=mix(detail,vec3(.009,.009,.008),shelves);
     inside=mix(inside,detail,core);
     if(vShop>.68)inside=mix(inside,vec3(.092,.115,.13),core*.78);
     if(vShop<.52) {
       // A counter and illuminated menu boards in food venues.
       float menu=core*stripe(ht-2.064,.386,width);
       float chalkLine=lane(ht,.121,.013,width)*stripe(bay-.5,.316,width);
       inside=mix(vec3(.04,.035,.027)*backdrop,vec3(.009,.011,.01)+paper*chalkLine*.094,menu);
       inside=mix(inside,vec3(.07,.046,.024),1.-smoothstep(.986,1.06,ht));
       inside+=stripe(ht-1.04,.034,width)*vec3(.12,.107,.082);
     }
     inside*=.54+.46*smoothstep(.3,1.89,ht);
   } else if(ht>=ceilH-.02){
     float joist=lane(farD,1.4,.071,width);
     inside=mix(vec3(.033,.029,.026),vec3(.008),joist);
     float lum=lane(foot,2.32,.124,width)*lane(farD-.44,1.48,.12,width);
     lamp=lum*.328;
   } else {
     float seams=max(lane(farD,.84,.011,width),lane(foot,.84,.014,width));
     inside=vec3(.043,.042,.037)*(.65+.69*exp(-farD*.74))*(1.-.25*seams);
   }
   // Counter, front tables and pendant lights.

   if(farD>dep && vShop<.81){
     float leg=lane(x,2.16,.061,width)*stripe(y-.51,.43,width);
     float table=lane(x,2.16,.785,width)*stripe(y-.943,.073,width);
     inside=mix(inside,vec3(.013,.012,.011),leg);
     inside=mix(inside,vec3(.102,.067,.036),table);
     float bulbs=lane(x-.16,2.28,.143,width);
     float wire=lane(x-.16,2.28,.014,width)*stripe(y-2.91,.557,width);
     inside*=1.-.66*wire;
     float bulb=bulbs*stripe(y-2.386,.084,width);
     inside=mix(inside,vec3(.014,.012,.011),bulbs*stripe(y-2.51,.108,width));
     lamp+=.344*bulb;
   }
   }
   if(vShop>=1.) {
     // Light travertine or vertical white oak at the back of the lobby.
     // Elevator reveals, ceiling coves and a foreground seating group
     // use the same intersection depths as a retail display.
     float unit=foot+7.53*vShop;
     vec3 wood=mix(vec3(.141,.072,.039),vec3(.161,.136,.108),smoothstep(1.13,1.45,vShop));
     vec3 steel=vec3(.058,.061,.059);
     vec3 black=vec3(.011,.012,.013);
     if(farD>=size-.01){
       float slot=lane(unit,9.63,.894,width);
       float oak=lane(unit,.196,.017,width)*(1.-smoothstep(.045,.11,width));
       float joints=max(lane(unit,1.05,.012,width),lane(ht,.66,.014,width));
       float relief=vShop<1.39?oak:joints;
       float wallGlow=.43+.67*smoothstep(.04,3.5,ht);
       inside=wood*(1.-.45*relief)*wallGlow;
       float reveal=slot*stripe(ht-1.27,1.36,width);
       float car=lane(unit,9.63,.713,width)*stripe(ht-1.15,1.287,width);
       inside=mix(inside,black,reveal);
       inside=mix(inside,steel*(.68+lane(unit+.27,9.63,.14,width)*.45),car);
       inside*=1.-.57*lane(unit,9.63,.015,width)*car;
       lamp=.17*lane(unit-1.12,9.63,.068,width)*stripe(ht-1.26,.112,width);
       float canvas=lane(unit+4.11,9.63,1.21,width)*stripe(ht-1.64,.82,width);
       vec3 paint=mix(vec3(.061,.089,.085),vec3(.252,.148,.069),smoothstep(1.1,1.14,ht+.48*sin(unit*2.71)));
       inside=mix(inside,paint,canvas);
     } else if(ht>=ceilH-.02) {
       inside=wood*.3;
       lamp=.49*max(lane(farD-.73,2.65,.054,width),lane(unit,3.89,.067,width)*lane(farD,2.65,.079,width));
     } else {
       inside=vec3(.086,.079,.07)*(.48+.51*exp(-farD*.44));
       inside*=1.-.22*max(lane(farD,1.22,.016,width),lane(foot,1.22,.016,width));
     }
     // Desk and a screen. Set these farther back than the armchairs.
     float depth=3.986;
     if(farD>depth){
       float t=across+slope.x*depth+vShop*43.53;
       float h=pg.y+slope.y*depth;
       float desk=lane(t,13.,2.27,width)*stripe(h-.582,.492,width);
       float top=lane(t,13.,2.37,width)*stripe(h-1.08,.06,width);
       float monitor=lane(t-.78,13.,.281,width)*stripe(h-1.39,.167,width);
       float ob=max(desk,max(monitor,top));
       inside=mix(inside,wood*.44,desk);
       inside=mix(inside,black,monitor);
       inside=mix(inside,vec3(.171,.152,.131),top);
       lamp=lamp*(1.-ob)+.181*desk*stripe(h-.924,.024,width);
     }
     if(farD>dep){
       float u=x+5.17;
       float sofa=lane(u,8.46,1.24,width)*stripe(y-.603,.317,width);
       float seat=lane(u,8.46,1.198,width)*stripe(y-.441,.099,width);
       float footings=lane(abs(mod(u+4.23,8.46)-4.23)-1.05,8.46,.033,width)*stripe(y-.22,.182,width);
       inside=mix(inside,black,footings);
       inside=mix(inside,mix(vec3(.022,.047,.053),wood*.78,step(1.62,vShop)),sofa);
       inside*=1.+.39*seat;
       float pot=lane(u-1.82,8.46,.232+min(.082,y*.125),width)*stripe(y-.404,.35,width);
       float bush=lane(u-1.82,8.46,.347+.078*sin(y*14.76),width)*stripe(y-1.18,.559,width);
       inside=mix(inside,vec3(.143,.128,.107),pot);
       inside=mix(inside,vec3(.018,.039,.022),bush);
       lamp*=1.-max(max(sofa,footings),max(pot,bush));
     }
   }
   inside+=paper*lamp;
   float see=smoothstep(.08,.72,angle);
   // Diffuse interior behind the same outdoor specular reflection.
   float daylight=.27;
   #if NUM_DIR_LIGHTS>0
    daylight+=.73*smoothstep(.01,1.2,length(directionalLights[0].color));
   #endif
   reflectedLight.directDiffuse*=1.-.66*see*fac;
   reflectedLight.indirectDiffuse*=1.-.49*see*fac;
   reflectedLight.indirectSpecular*=1.+1.54*fac;
   totalEmissiveRadiance+=fac*see*inside*v2NightRadiance*(.68+.5*daylight);
 }
}
`;
export function retailGlass(THREE,obj,def) {
  const m=obj.material;
  if(!m || !/glass/i.test(m.name) || m.userData.windowDisplay)return;
  const ids=obj.geometry.getAttribute('_building');
  if(!ids)return;
  const roles=def.buildings.map((k,i)=>(selected.has(k)||def.id.startsWith('face_')) ? (/3b50ba0a|varsity|24e04326/.test(k) ? .91 : /3b9b52a7|e1abe8b6|4e494278|6e3e769a|8c74e3e7|e1722b3a/.test(k) ? .315 : .099+.89*((i*17+47)%97)/97):(def.uses?.[i]||0)*.01);
  if(!roles.some(Boolean))return;
  const data=new Float32Array(ids.count);
  for(let i=0;i<data.length;i++)data[i]=roles[ids.getX(i)]||0;
  obj.geometry.setAttribute('windowUse',new THREE.BufferAttribute(data,1));
  m.userData.windowDisplay=true;
  displayOn(m);
}
// (the hook alone: without the numbers of shops it draws none, opus/onetile.js)
export function displayOn(m) {
  if(m.userData.displayHook)return;
  m.userData.displayHook=true;
  const old=m.onBeforeCompile, key=m.customProgramCacheKey.bind(m);
  m.onBeforeCompile=(s,r)=>{
    old.call(m,s,r);
    s.uniforms.displayAmount=amount;
    s.vertexShader='attribute float windowUse; varying float vShop;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvShop=windowUse;');
    s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\n'+support)
      .replace('#include <aomap_fragment>',volume+'\n#include <aomap_fragment>');
  };
  m.customProgramCacheKey=()=>key()+'|display-2';
}
