// Oak bark by Charlotte Baglioni, Poly Haven (CC0).
// https://polyhaven.com/a/jolcham_oak_bark_01
// Repeat in metres, in two planes around the axis. The colour and
// small-scale normals fade together before the thin branch LOD.
const q=new URLSearchParams(location.search);
const enabled=q.get('north')==='1'&&q.get('botany')==='1';
const bark={value:null},gain={value:0};
// opus: the bark keeps its colour much farther than its bumps, and ends at its own mean (measured from the picture): no brown trunk that turns slate grey. ?barktone=0: as before
const tone=q.get('opus')==='1'&&q.get('barktone')!=='0';
let started=false;
export function trunks(T,shader){
 if(!enabled)return;
 if(!started){
   started=true;
   new T.TextureLoader().load(new URL('./north/oak-bark.png',import.meta.url).href,t=>{
    t.wrapS=t.wrapT=T.RepeatWrapping;t.colorSpace=T.NoColorSpace;
    t.minFilter=T.LinearMipmapLinearFilter;t.anisotropy=2;t.needsUpdate=true;
    bark.value=t;gain.value=1;window.__v2?.redraw?.();
   },undefined,()=>console.warn('Bark unavailable'));
 }
 shader.uniforms.barkDetail=bark;
 shader.uniforms.barkStrength=gain;
 shader.fragmentShader='uniform sampler2D barkDetail; uniform float barkStrength;\n'+shader.fragmentShader.replace('#include <normal_fragment_maps>',`
 #include <normal_fragment_maps>
 {
   vec3 pt=cameraPosition-(vec4(vViewPosition,0.)*viewMatrix).xyz;
   vec3 wall=normalize((vec4(normal,0.)*viewMatrix).xyz);
   float fade=barkStrength*(1.-smoothstep(20.,52.,length(vViewPosition)));
   vec2 axis=wall.xz*wall.xz;
   axis=axis*axis+vec2(.001);
   axis/=axis.x+axis.y;
   vec3 alongX=texture2D(barkDetail,pt.zy*vec2(1.34,.67)).rgb;
   vec3 alongZ=texture2D(barkDetail,pt.xy*vec2(1.34,.67)).rgb;
   float occlusion=1.-smoothstep(-.02,.41,pt.y);
   float val=mix(alongX.r,alongZ.r,axis.y);
   vec3 tilt=mix(vec3(0.,alongX.b,alongX.g)-vec3(0.,.5,.5),vec3(alongZ.gb,0.)-vec3(.5,.5,0.),axis.y);
   vec3 grad=tilt-wall*dot(wall,tilt);
   normal=normalize(normal+(mat3(viewMatrix)*grad)*fade*1.58);
   vec3 grey=vec3(dot(diffuseColor.rgb,vec3(.21,.68,.11)));
   vec3 wood=mix(grey,diffuseColor.rgb,.59)*vec3(1.46,1.14,.91);
   wood*=mix(.26,2.45,val*val+.28*val);
   wood=mix(wood,grey*vec3(1.61,1.65,1.29),smoothstep(.72,.94,val)*.61);
   ${tone?`diffuseColor.rgb=mix(diffuseColor.rgb,mix(grey,diffuseColor.rgb,.59)*vec3(1.43,1.12,.89)+grey*vec3(.047,.048,.037),barkStrength);
   fade=barkStrength*(1.-smoothstep(110.,190.,length(vViewPosition)));`:''}
   diffuseColor.rgb=mix(diffuseColor.rgb,wood*(1.-.56*occlusion),fade);
 }
 `);
}
export function leaves(shader){
 if(!enabled)return;
 // Each leaf cluster keeps the survey's shape. Add yellow-green light
 // passing through the upper edges and a cooler lower surface.
 shader.vertexShader='varying vec3 bud;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
 #include <begin_vertex>
 vec3 root=instanceMatrix[3].xyz;
 bud=vec3(position.y,fract(dot(root.xz,vec2(.08756,.3247))),length(position.xz));
 `);
 shader.fragmentShader='varying vec3 bud;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
 #if NUM_DIR_LIGHTS>0
 {
    float farBlend=1.-smoothstep(31.,112.,length(vViewPosition));
    vec3 sunRay=directionalLights[0].direction;
    vec3 eye=normalize(vViewPosition);
    float against=pow(max(0.,dot(-eye,sunRay)),4.);
    float rim=smoothstep(.51,1.02,bud.x+.47*bud.z);
    float tip=smoothstep(.4,.86,bud.x);
    float bright=clamp(length(directionalLights[0].color)*.044,0.,1.);
    vec3 latent=reflectedLight.indirectDiffuse+reflectedLight.directDiffuse*.32;
    vec3 transmit=latent*vec3(1.11,.91,.24)*rim*(.28+1.62*against)*bright;
    vec3 tint=mix(vec3(1.04,1.17,1.),vec3(1.34,1.18,.81),bud.y);
    vec3 lit=outgoingLight*tint*(.74+.29*tip+.22*rim)+transmit;
    outgoingLight=mix(outgoingLight,lit,farBlend);
 }
 #endif
 #include <opaque_fragment>`);
}
