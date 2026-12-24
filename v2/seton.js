// 2400 Seton. Two-storey lobby and the three brick residential floors.
import * as T from 'three';
const image={value:null},hasImage={value:0};
let started=false;
function prepare(){
 if(started)return;
 started=true;
 new T.TextureLoader().load(new URL('./north/seton-light.webp',import.meta.url).href,t=>{
  t.flipY=false;t.wrapS=T.RepeatWrapping;t.colorSpace=T.NoColorSpace;
  image.value=t;hasImage.value=1;t.needsUpdate=true;window.__v2?.redraw?.();
 },undefined,()=>console.warn('Seton reflections unavailable'));
}
const utils=`
varying float vSeton;
uniform sampler2D setonBand;
uniform float setonLoaded;
vec2 setonUV(vec3 q,float b){
 return vec2(atan(q.x,-q.z)*.159154943,b*.25+.125+clamp(q.y/max(.02,length(q.xz)),-.684,.684)*.17857143);
}
vec3 setonProject(vec3 delta,vec3 bearing,float r) {
 float p=dot(delta,bearing);
 return delta+bearing*max(1.5,sqrt(max(0.,p*p+r*r-dot(delta,delta)))-p);
}
`;
const panes=`
#if defined(ENVMAP_TYPE_CUBE_UV) && NUM_DIR_LIGHTS > 0
if(vSeton>.5 && setonLoaded>.5){
 vec3 e=(vec4(vViewPosition,0.)*viewMatrix).xyz;
 vec3 p=cameraPosition-e;
 vec3 n=normalize((vec4(normal,0.)*viewMatrix).xyz);
 vec3 dir=reflect(-normalize(e),n);
 float angle=max(.0,dot(n,normalize(e)));
 float pix=max(length(dFdx(p)),length(dFdy(p)));
 float sun=length(directionalLights[0].color);

 vec2 east=vec2(.996116,.08804);
 vec2 north=vec2(.08804,-.996116);
 vec2 delta=p.xz-vec2(-450.292,-218.826);
 float u=dot(delta,east), v=dot(delta,north);
 bool south=n.z>.86 && abs(v)<.64 && u> -27.86;
 bool side=n.x>.86 && abs(u)<.64 && v<57.74;
 float zone=0.;
 vec3 c=vec3(-464.16,2.79,-219.06);
 if(side){
  zone=1.;c=vec3(-448.54,2.89,-225.42);
  if(v>17.98){zone=2.;c=vec3(-446.84,3.2,-245.61);}
  if(v>37.82){zone=3.;c=vec3(-444.7,3.3,-266.19);}
 }
 float day=smoothstep(.64,5.3,sun);
 float k=(south||side?1.:0.)*(1.-smoothstep(15.,16.1,p.y))*(1.-smoothstep(.081,.32,pix))*(1.-smoothstep(83.,156.,length(e)));
 if(k>.001){
  vec3 rel=p-c;
  vec3 initial=setonProject(rel,dir,48.);
  vec4 test=textureLod(setonBand,setonUV(initial,zone),1.65);
  float radius=clamp(70./max(.001,test.a)-70.,max(18.,length(rel)+5.),214.);
  vec3 projected=setonProject(rel,dir,radius);
  float lod=clamp(log2(max(.001,344.*pix/length(e))),.22,3.45);
  vec4 tex=textureLod(setonBand,setonUV(projected,zone),lod);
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

  float along=side?v:u+27.56;
  float pitch=side?3.6:3.445;
  float throughAngle=max(.27,angle);
  vec2 slope=-vec2(dot(e.xz,side?north:east),e.y)/max(.22,length(e)*throughAngle);
  float fresnel=pow(1.-clamp(angle,0.,1.),4.);
  float evening=1.-day;
  float lobby=1.-smoothstep(4.98,5.19,p.y);
  float high=step(3.72,p.y);
  float clearance=4.85-p.y;
  float depth=clamp(clearance/max(.015,slope.y),.01,5.13);
  vec2 spot=vec2(along,p.y)+slope*depth;
  float wall=step(5.12,depth);
  vec2 roomXY=vec2(spot.x, mix(depth,spot.y,wall));
  vec2 cell=vec2(mod(roomXY.x+1.46,2.92)-1.46,roomXY.y-4.18);
  if(wall<.5)cell.y=mod(depth+.32,2.12)-1.06;
  float d2=dot(cell,cell);
  float pool=exp(-1.71*d2);
  float spotLamp=exp(-105.*d2);
  float joint=1.-smoothstep(.012,.035+pix,abs(mod(spot.x,.79)-.395));
  float blinds=.81+.19*smoothstep(.004,.032+pix,abs(mod(spot.x,.189)-.0945));
  float shade=1.-.48*joint;
  vec3 trans=outgoingLight;
  if(lobby>.1){
    float skylight=mix(1.,.63,smoothstep(.21,.96,angle));
    vec3 warm=v2NightRadiance*vec3(.85,.529,.238);
    trans*=mix(vec3(.76,.82,.89),vec3(2.64,1.99,1.26),evening);
    vec2 at=vec2(along,p.y)+slope*2.1;
    vec2 q=vec2(mod(at.x+.73,2.41)-1.205,at.y-3.17);
    float bounce=exp(-1.45*dot(q,q));
    trans+=warm*(.028+.205*evening)*bounce;
    vec3 upper=warm*(.12+.69*evening)*(.58+.6*pool)*blinds*shade;
    upper+=v2NightRadiance*vec3(2.,1.4,.72)*spotLamp;
    trans=mix(trans,upper,high);
    trans*=.63+.37*smoothstep(.06,.7,angle);
    trans+=r*vec3(.76,.86,.98)*(.175+.48*fresnel)*skylight;
  }else{
    float bay=floor(along/pitch);
    float storey=floor((p.y-5.46)/3.06);
    float lit=fract(sin(bay*12.9898+storey*36.41+.721)*1346.);
    vec2 at=vec2(along,p.y)+slope*1.34;
    vec2 q=vec2(mod(at.x,pitch)-pitch*.69,mod(at.y-5.31,3.06)-1.6);
    float glow=exp(-2.*dot(q,q));
    trans*=vec3(.146,.24,.31);
    trans+=r*vec3(.263,.426,.539)*(.78+.34*fresnel);
    trans+=sky*vec3(.034,.07,.108)*(1.-alpha);
    trans+=vec3(.32,.157,.068)*step(.878,lit)*v2NightRadiance*evening*(.29+glow)*blinds;
  }
  outgoingLight=mix(outgoingLight,trans,k);
 }
}
#endif
`;
const finish=`
vec3 pt=cameraPosition-(vec4(vViewPosition,0.)*viewMatrix).xyz;
vec2 offsetPt=pt.xz-vec2(-450.292,-218.826);
float su=dot(offsetPt,vec2(.996116,.08804));
float sv=dot(offsetPt,vec2(.08804,-.996116));
float run=abs(su)<abs(sv)?sv:su+27.56;
float px=max(length(dFdx(pt)),length(dFdy(pt)));
if(vSeton>.5 && pt.y<16.2 && pt.y>5.28 && min(abs(su),abs(sv))<.09 && diffuseColor.r<.116){
  float course=(pt.y-5.325)/.09;
  vec2 brick=vec2(run/.271+mod(floor(course),2.)*.5,course);
  float joint=min(abs(fract(brick.x)-.5)*.271,abs(fract(brick.y)-.5)*.09);
  float mortar=1.-smoothstep(.0029,.0046+px*.75,joint);
  float soot=fract(sin(dot(floor(brick+.5),vec2(2.74,73.37)))*4212.);
  float w=1.-smoothstep(.016,.085,px);
  diffuseColor.rgb*=vec3(.81,.78,.77)*(1.+w*(.29*(soot-.5)+.32*mortar));
}
`;
const light=`
#if NUM_DIR_LIGHTS > 0
if(vSeton>.5 && pt.y<3.36 && min(abs(su),abs(sv))<.33 && ((su> -13.21&&abs(sv)<.39)||(sv<6.06&&abs(su)<.39))){
 float night=1.-smoothstep(.65,5.3,length(directionalLights[0].color));
 float spotX=mod(run-(abs(su)<abs(sv)?.582:14.88)+.6865,1.373)-.6865;
 float h=3.36-pt.y;
 float light=exp(-spotX*spotX/(.089+.29*h)-.65*h);
 outgoingLight+=v2NightRadiance*night*vec3(2.94,1.46,.56)*diffuseColor.rgb*light;
}
#endif
`;
export function seton(o,def){
 if(def.id!=='t_-2_-2'||new URLSearchParams(location.search).get('seton')!=='1')return;
 const m=o.material,idx=o.geometry.getAttribute('_building'),id=def.buildings.indexOf('yugo-austin-waterloo');
 if(id<0||!idx||!m?.isMeshStandardMaterial||m.userData.seton)return;
 const b=new Uint8Array(idx.count);
 for(let i=0;i<b.length;i++)b[i]=idx.getX(i)===id?1:0;
 o.geometry.setAttribute('setonPart',new T.BufferAttribute(b,1));
 const glass=m.name==='glass'||['glass','stained'].includes(m.userData.v2_kind);
 if(glass)prepare();
 m.userData.seton=true;
 const before=m.onBeforeCompile,key=m.customProgramCacheKey.bind(m);
 m.onBeforeCompile=(s,r)=>{
  before.call(m,s,r);
  s.vertexShader='attribute float setonPart; varying float vSeton;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n vSeton=setonPart;');
  s.uniforms.setonBand=image;s.uniforms.setonLoaded=hasImage;
  s.fragmentShader=utils+s.fragmentShader;
  if(!glass)s.fragmentShader=s.fragmentShader.replace('#include <roughnessmap_fragment>',finish+'\n#include <roughnessmap_fragment>');
  s.fragmentShader=s.fragmentShader.replace('#include <opaque_fragment>',(glass?panes:light)+'\n#include <opaque_fragment>');
 };
 m.customProgramCacheKey=()=>key()+'|waterloo-podium-'+glass;
}
