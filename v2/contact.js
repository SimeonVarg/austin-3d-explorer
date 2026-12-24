// Short-range sky occlusion for the high-quality still. The rendered depth
// already exists for these samples. Work in view-space metres, resetting
// the noise sequence with the still so panning never drags history.
export function contact(T,r,camera){
 const query=new URLSearchParams(location.search);
 const intensity=Math.min(2.4,Math.max(0,Number(query.get('contact')||0)||0));
 if(!intensity)return null;
 const uniforms={csDepth:{value:null},csLens:{value:new T.Vector4()},csRange:{value:new T.Vector2()},
   csPhase:{value:0},csStrength:{value:intensity},csGround:{value:new T.Vector4()}};
 const reversed=!!r.capabilities.reversedDepthBuffer;
 const fragment=`
 uniform sampler2D csDepth;
 uniform vec4 csLens,csGround;
 uniform vec2 csRange;
 uniform float csPhase,csStrength;
 vec3 csPoint(ivec2 p){
   p=clamp(p,ivec2(0),ivec2(csLens.xy)-1);
   float t=texelFetch(csDepth,p,0).r;
   ${reversed?'t=1.-t;':''}
   float distanceZ=csRange.x/(1.-t*(1.-csRange.x/csRange.y));
   vec2 slope=(vec2(p)+.5-.5*csLens.xy)*csLens.zw;
   vec3 v=vec3(slope,-1.);
   if(distanceZ>csRange.y*.95 && csGround.w>0.){
     float y=dot(v,csGround.xyz);
     if(y<-.001)distanceZ=min(distanceZ,-csGround.w/y);
   }
   return v*distanceZ;
 }
 vec3 csTangent(vec3 p,ivec2 pixel,ivec2 offset){
   vec3 a=csPoint(pixel+offset)-p,b=p-csPoint(pixel-offset);
   return abs(a.z)<abs(b.z)?a:b;
 }
 float csShade(ivec2 pixel){
   vec3 p=csPoint(pixel);
   if(-p.z>590.)return 1.;
   vec3 N=cross(csTangent(p,pixel,ivec2(1,0)),csTangent(p,pixel,ivec2(0,1)));
   if(dot(N,N)<1e-16)return 1.;
   N=normalize(N);
   float stepM=max(.0001,-p.z*csLens.w);
   float extent=clamp(2.2+stepM*16.,2.2,8.5);
   float pixels=clamp(extent/stepM,5.,94.);
   float jitter=fract(52.982*fract(dot(vec2(pixel),vec2(.06711056,.00583715))));
   float theta=6.2831853*(jitter+csPhase);
   vec2 dir=vec2(cos(theta),sin(theta));
   float occ=0.;
   for(int k=0;k<6;k++){
     float highest=0.;
     for(int i=0;i<3;i++){
       float f=(float(i)+.39+.54*fract(jitter+csPhase*5.+float(k)*.382))/3.;
       ivec2 ofs=ivec2(round(dir*(1.+pixels*f*f)));
       vec3 delta=csPoint(pixel+ofs)-p;
       float dist2=max(1.e-8,dot(delta,delta));
       float elevation=(dot(N,delta)-stepM*.23)*inversesqrt(dist2);
       float block=max(0.,elevation-.082)*max(0.,1.-dist2/(extent*extent));
       highest=max(highest,block);
     }
     occ+=highest;
     dir=mat2(.5,.8660254,-.8660254,.5)*dir;
   }
   float fade=1.-smoothstep(240.,590.,-p.z);
   return max(.23,exp2(-csStrength*fade*.49*occ));
 }
 `;
 return {
  uniforms,fragment,
  depth:(w,h)=>new T.DepthTexture(w,h,T.UnsignedIntType),
  set(rt,n){
   uniforms.csDepth.value=rt.depthTexture;
   const e=camera.projectionMatrix.elements,m=camera.matrixWorld.elements;
   uniforms.csLens.value.set(rt.width,rt.height,2/(rt.width*e[0]),2/(rt.height*e[5]));
   uniforms.csRange.value.set(camera.near,camera.far);
   uniforms.csGround.value.set(m[1],m[5],m[9],m[13]);
   uniforms.csPhase.value=(n*.61803398875)%1;
  }
 };
}
