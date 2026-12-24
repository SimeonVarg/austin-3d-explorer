// Two depth panoramas of the local scene. Their alpha channel stores inverse
// distance, and stays zero in the sky, so the live environment and the sun
// remain independent of the city capture. Only the library requests this.
import * as T from 'three';
const incident={value:null},weight={value:0};
let requested=false;
const cfg=new URLSearchParams(location.search);
const enabled=cfg.get('pond')!=='0';
const strength=Math.min(1,Math.max(0,Number(cfg.get('pond')||'1')||0));
function request(){
 if(requested)return;
 requested=true;
 new T.TextureLoader().load(new URL('./north/creek-light.webp',import.meta.url).href,t=>{
   t.flipY=false;t.wrapS=T.RepeatWrapping;t.colorSpace=T.NoColorSpace;
   incident.value=t;weight.value=strength;
   window.__v2?.redraw?.();
 },undefined,()=>console.warn('Local reflection data unavailable'));
}
const support=`
uniform sampler2D v2CreekMap;
uniform float v2CreekK;
vec2 creekAngles(vec3 dir,float band){
 float a=atan(dir.x,-dir.z)*.159154943;
 float y=dir.y/max(.02,length(dir.xz));
 return vec2(a,band*.5+.25+clamp(y,-.684,.684)*.35714286);
}
vec3 creekParallax(vec3 origin,vec3 dir,float radius){
 float proj=dot(origin,dir);
 float disc=proj*proj+radius*radius-dot(origin,origin);
 return origin+dir*max(3.,sqrt(max(0.,disc))-proj);
}
`;
const reflectCreek=`
#if defined(ENVMAP_TYPE_CUBE_UV) && NUM_DIR_LIGHTS > 0
{
 vec3 eye=(vec4(vViewPosition,0.)*viewMatrix).xyz;
 vec3 pt=cameraPosition-eye;
 vec3 wn=normalize((vec4(normal,0.)*viewMatrix).xyz);
 vec3 view=normalize(eye);
 vec3 ray=reflect(-view,wn);
 float through=clamp(dot(wn,view),0.,1.);
 float width=max(length(dFdx(pt)),length(dFdy(pt)));
 float light=length(directionalLights[0].color);
 float gain=v2CreekK*smoothstep(.52,4.4,light);
 gain*=1.-smoothstep(.12,.43,abs(wn.y));
 gain*=1.-smoothstep(.15,.47,width);
 gain*=1.-smoothstep(162.,412.,length(eye));
 if(gain>.001){
   float band=step(2238.5,pt.z);
   vec3 centre=mix(vec3(-1159.9,10.4,2224.7),vec3(-1174.,12.,2250.75),band);
   vec3 delta=pt-centre;
   vec3 survey=creekParallax(delta,ray,115.);
   vec4 farHit=textureLod(v2CreekMap,creekAngles(survey,band),1.35);
   float radius=clamp(70./max(.01,farHit.a)-70.,max(34.,length(delta)+12.),390.);
   radius=mix(160.,radius,smoothstep(.08,.18,farHit.a));
   vec3 projected=creekParallax(delta,ray,radius);
   float lod=clamp(log2(max(.001,720.*width/length(eye))),.14,3.6);
   vec4 hit=textureLod(v2CreekMap,creekAngles(projected,band),lod);
   vec3 r=hit.rgb*hit.rgb;
   vec3 street=r/max(vec3(.035),1.-r);
   float present=smoothstep(.007,.069,hit.a)*(1.-smoothstep(.60,.69,abs(projected.y)/max(.1,length(projected.xz))));
   vec3 backdrop=textureCubeUV(envMap,envMapRotation*ray,.065).rgb;
   // Live irradiance changes both the captured building response and the
   // reflected sky. The stronger the tint, the less amber light returns.
   vec3 tint=mix(vec3(.55,.84,.97),vec3(.83,.97,1.),smoothstep(.018,.052,diffuseColor.r));
   vec3 radiance=mix(backdrop,street*clamp(light/11.,.34,1.27)*v2NightRadiance,present);
   float fresh=.255+.38*pow(1.-through,4.);
   vec3 coat=tint*fresh*radiance;
   outgoingLight=mix(outgoingLight,outgoingLight*.51+coat,gain);
 }
}
#endif
`;
export function creekLight(m){
 if(!enabled||m.name!=='glass'||m.userData.creekLight)return;
 request();m.userData.creekLight=true;
 const before=m.onBeforeCompile,key=m.customProgramCacheKey.bind(m);
 m.onBeforeCompile=(sh,r)=>{
   before.call(m,sh,r);
   sh.uniforms.v2CreekMap=incident;sh.uniforms.v2CreekK=weight;
   sh.fragmentShader=support+sh.fragmentShader.replace('#include <opaque_fragment>',reflectCreek+'\n#include <opaque_fragment>');
 };
 m.customProgramCacheKey=()=>key()+'|creek-light-1';
}
