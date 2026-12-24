// 2552 Guadalupe. Four local depth panoramas for the principal elevations.
// Cylindrical projection, perpendicular to the live horizon. Transparent sky
// samples use the current environment map so the time of day can change.
import * as T from 'three';
const image={value:null},hasImage={value:0};
let started=false;
function prepare(){
 if(started)return;
 started=true;
 new T.TextureLoader().load(new URL('./north/drag-light.webp',import.meta.url).href,t=>{
  t.flipY=false;t.wrapS=T.RepeatWrapping;t.colorSpace=T.NoColorSpace;
  image.value=t;hasImage.value=1;t.needsUpdate=true;window.__v2?.redraw?.();
 },undefined,()=>console.warn('Hotel reflections unavailable'));
}
const utils=`
varying float vHotel;
uniform sampler2D hotelBand;
uniform float hotelLoaded;
vec2 hotelUV(vec3 q,float b){
 return vec2(atan(q.x,-q.z)*.159154943,b*.25+.125+clamp(q.y/max(.02,length(q.xz)),-.684,.684)*.17857143);
}
vec3 hotelProject(vec3 delta,vec3 bearing,float r) {
 float p=dot(delta,bearing);
 return delta+bearing*max(1.5,sqrt(max(0.,p*p+r*r-dot(delta,delta)))-p);
}
`;
const panes=`
#if defined(ENVMAP_TYPE_CUBE_UV) && NUM_DIR_LIGHTS > 0
if(vHotel>.5 && hotelLoaded>.5){
 vec3 e=(vec4(vViewPosition,0.)*viewMatrix).xyz;
 vec3 p=cameraPosition-e;
 vec3 n=normalize((vec4(normal,0.)*viewMatrix).xyz);
 vec3 dir=reflect(-normalize(e),n);
 float angle=max(.0,dot(n,normalize(e)));
 float pix=max(length(dFdx(p)),length(dFdy(p)));
 float sun=length(directionalLights[0].color);
 float zone=step(-471.23,p.z);
 vec3 c=mix(vec3(-209.88,5.28,-478.6),vec3(-211.04,9.17,-464.28),zone);
 float along=dot(p.xz-vec2(-210.569,-485.21),vec2(.996196,.087146));
 if(n.z>.82){zone=2.;c=vec3(-222.66,8.3,-455.85);}
 if(n.z<-.82){zone=3.;c=vec3(-228.21,8.3,-488.02);}
 float day=smoothstep(.42,4.16,sun);
 // The sky remains luminous after the facade loses direct sun.
 // Use the live environment at grazing angles even in the blue hour.
 float k=1.-smoothstep(.09,.36,pix);
 k*=1.-smoothstep(104.,178.,length(e));
 k*=max(step(-.4,along),step(.84,abs(n.z)));
 k*=1.-smoothstep(.15,.41,abs(n.y));
 if(k>.001){
  vec3 rel=p-c;
  vec3 initial=hotelProject(rel,dir,48.);
  vec4 test=textureLod(hotelBand,hotelUV(initial,zone),1.65);
  float radius=clamp(70./max(.001,test.a)-70.,max(18.,length(rel)+5.),214.);
  vec3 projected=hotelProject(rel,dir,radius);
  float lod=clamp(log2(max(.001,526.*pix/length(e))),.22,3.45);
  vec4 tex=textureLod(hotelBand,hotelUV(projected,zone),lod);
  vec3 l=tex.rgb*tex.rgb;
  vec3 street=l/max(vec3(.035),1.-l);
  float alpha=smoothstep(.007,.069,tex.a)*(1.-smoothstep(.61,.695,abs(projected.y)/max(.1,length(projected.xz))));
  // Discard near self hits. They are behind the reflecting surface.
  alpha*=1.-smoothstep(.91,.991,tex.a);
  vec3 sky=textureCubeUV(envMap,envMapRotation*dir,.042).rgb;
  float ambient=clamp(dot(sky,vec3(.23,.69,.08)),0.,1.);
  vec3 dusk=sky*mix(2.15,1.53,day);
  float duskSky=smoothstep(.005,.08,ambient);
  vec3 r=mix(dusk,street*v2NightRadiance*clamp(sun/14.+.046*(1.-day),.038,1.12),alpha);
  r+=vec3(.023,.045,.082)*(1.-alpha)*(1.-day)*duskSky*v2NightRadiance;
  float room=1.-smoothstep(4.1,4.6,p.y);
  float fresnel=pow(1.-angle,4.);
  vec3 metallic=mix(vec3(.66,.79,.89),vec3(.91,.925,.94),smoothstep(.03,.084,diffuseColor.b));
  vec3 spec=r*metallic*(mix(.45,.22,room)+.36*fresnel);
  vec3 through=outgoingLight*mix(.24,.61,room);
  float evening=1.-day;
  through*=mix(vec3(1.),vec3(2.26,1.67,1.05),room*evening);
  float bay=dot(p.xz-vec2(-210.569,-485.21),vec2(-.087146,.996196));
  // Diffuse warm downlight washes behind the display glass.
  float pocket=mod(bay+.64,3.238)-1.619;
  float lightCone=exp(-1.19*pocket*pocket-1.23*pow(abs(2.95-p.y),1.63));
  through+=vec3(.28,.119,.036)*lightCone*evening*room*v2NightRadiance;
  // Partial occupancy, constant per room across all camera angles.
  float storey=floor((p.y-4.36)/3.008);
  float cell=floor((bay-8.766)/3.196);
  float lit=fract(sin(cell*13.189+storey*91.7)*443.9);
  float edge=abs(fract((bay-8.766)/3.196)-.5);
  float facade=step(-.41,along)*step(8.73,bay)*step(4.35,p.y);
  float stripe=fract((bay-8.766)/3.196);
  float height=fract((p.y-4.39)/3.008);
  float side=step(.5,fract(lit*15.9));
  vec2 offset=vec2(stripe-mix(.215,.785,side),height-(.53+.15*fract(lit*57.2)));
  float lamp=.54*exp(-dot(offset,offset)*15.)+.97*exp(-dot(offset,offset)*193.);
  lamp+=.24*exp(-pow(abs(height-.86)*5.,2.));
  through+=vec3(.52,.251,.102)*evening*facade*v2NightRadiance*step(.78,lit)*(.115+.88*lamp)*(.66+.34*smoothstep(.04,.10,edge));
  #ifdef UT_BLUE
   float blueHour=UT_BLUE*evening*(1.-room);
   vec3 bright=sky*vec3(3.28,4.06,4.52);
   vec3 pale=mix(bright,street*v2NightRadiance*.174,alpha);
   spec=mix(spec,pale*metallic*(.882+.34*fresnel),blueHour);
   through*=1.-.79*blueHour;
  #endif
  outgoingLight=mix(outgoingLight,through+spec,k);
 }
}
#endif
`;
const finish=`
vec3 facePt=cameraPosition-(vec4(vViewPosition,0.)*viewMatrix).xyz;
float span=max(length(dFdx(facePt)),length(dFdy(facePt)));
float groove=facePt.y*12.2;
float visibleFold=1.-smoothstep(.135,.595,fwidth(groove));
float uk=dot(facePt.xz-vec2(-210.569,-485.210),vec2(-.087146,.996196));
vec3 baseRGB=diffuseColor.rgb;
float enamel=0.;
if(vHotel>.5){
 float red=baseRGB.r;
 float blue=baseRGB.b;
 enamel=step(.168,red)*step(baseRGB.g,.028)*step(.021,blue);
 // The face is a horizontally fluted rainscreen with narrow bright lips.
 float panel=step(.031,red)*step(red,.065)*step(baseRGB.g,.026)*step(blue,.025)*step(4.13,facePt.y);
 if(panel>.5){
   float wave=cos(6.2831853*groove);
   float lip=pow(max(0.,wave),3.);
   float lightness=1.+visibleFold*(.39*wave+.66*lip-.112);
   float joint=1.-smoothstep(.004,.004+max(.001,span*.63),abs(fract(uk/2.087)-.5));
   float mottled=1.+.038*sin(uk*3.26+facePt.y*.24)+.023*cos(facePt.y*4.+sin(uk));
   diffuseColor.rgb*=vec3(.57,.54,.62)*lightness*mottled*(1.-.29*joint*(1.-smoothstep(.04,.21,span)));
 }
 if(enamel>.5)diffuseColor.rgb=vec3(.242,.004,.062);
}
`;
const light=`
if(vHotel>.5){
 float localNight=1.;
 #if NUM_DIR_LIGHTS>0
   localNight=1.-smoothstep(.42,4.16,length(directionalLights[0].color));
 #endif
 outgoingLight+=v2NightRadiance*enamel*vec3(.292,.006,.061)*(1.+1.84*localNight);
 #ifdef UT_BLUE
  float tile=step(.031,baseRGB.r)*step(baseRGB.r,.065)*step(baseRGB.g,.026)*step(baseRGB.b,.025);
  float sky=UT_BLUE*localNight*v2NightRadiance;
  outgoingLight+=sky*tile*diffuseColor.rgb*vec3(1.81,2.28,2.98)*smoothstep(3.,7.,facePt.y);
 #endif
 float apron=dot(facePt.xz-vec2(-210.569,-485.21),vec2(.996196,.087146));
 if(apron>.17&&facePt.y<4.26&&uk>7.){
  float cone=exp(-1.03*pow(abs(mod(uk+.67,3.23)-1.615),1.8)-.37*pow(abs(3.17-facePt.y),1.7));
  float falloff=1.-smoothstep(.6,3.12,apron);
  outgoingLight+=v2NightRadiance*localNight*cone*falloff*baseRGB*vec3(3.2,1.64,.55);
 }
 if(baseRGB.r>.246 && baseRGB.g>.118 && baseRGB.b<.083 && facePt.y>3.38 && facePt.y<3.43)
  outgoingLight+=v2NightRadiance*vec3(1.9,.93,.4);
}
`;
export function hotel(o,def){
 if(def.id!=='face_t_-1_-2'||new URLSearchParams(location.search).get('hotel')!=='1')return;
 const m=o.material,idx=o.geometry.getAttribute('_building'),id=def.buildings.indexOf('campus-8c860b27');
 if(id<0||!idx||!m?.isMeshStandardMaterial||m.userData.hotel)return;
 const b=new Uint8Array(idx.count);
 for(let i=0;i<b.length;i++)b[i]=idx.getX(i)===id?1:0;
 o.geometry.setAttribute('hotelPart',new T.BufferAttribute(b,1));
 const glass=m.name==='glass'||m.userData.v2_kind==='glass';
 if(glass)prepare();
 m.userData.hotel=true;
 const before=m.onBeforeCompile,key=m.customProgramCacheKey.bind(m);
 m.onBeforeCompile=(s,r)=>{
  before.call(m,s,r);
  s.vertexShader='attribute float hotelPart; varying float vHotel;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n vHotel=hotelPart;');
  s.uniforms.hotelBand=image;s.uniforms.hotelLoaded=hasImage;
  s.fragmentShader=utils+s.fragmentShader;
  if(!glass)s.fragmentShader=s.fragmentShader.replace('#include <roughnessmap_fragment>',finish+'\n#include <roughnessmap_fragment>');
  s.fragmentShader=s.fragmentShader.replace('#include <opaque_fragment>',(glass?panes:light)+'\n#include <opaque_fragment>');
 };
 m.customProgramCacheKey=()=>key()+'|guadalupe-hotel-'+glass;
}
