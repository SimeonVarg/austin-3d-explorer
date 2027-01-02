// One-frame occlusion and highlight spread for street shots. Reconstruct
// metres from view depth. No temporal history to drag behind passing wheels.
import {contact} from './contact.js';
import {OPUS,GRADE_UNIFORMS,GRADE_GLSL} from './opus/grade.js';
// own (Claude Opus 5.6, opus/flow.js): {size:()=>[w,h]} = a lens of its own size; its picture ends in a texture and is made in steps.
export function streetLens(T,r,camera,scene,query,sunlit=false,own=null){
  const params=new URLSearchParams(query);
  const shade=contact(T,r,camera);
  if(!shade)return null;
  const size=new T.Vector2();
  const tri=new T.BufferGeometry();
  tri.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,3,-1,0,-1,3,0],3));
  const view=new T.OrthographicCamera(-1,1,1,-1,0,1),layer=new T.Scene();
  const quad=new T.Mesh(tri);quad.frustumCulled=false;layer.add(quad);
  const pass=(uniforms,fragmentShader)=>new T.ShaderMaterial({
    depthWrite:false,depthTest:false,toneMapped:false,uniforms,
    vertexShader:'void main(){gl_Position=vec4(position,1.);}',fragmentShader});
  const sample={value:null},field={value:null},span={value:size};
  const strength={value:T.MathUtils.clamp(Number(params.get('veil')??.17),0,.8)};
  const collect=pass({...shade.uniforms,image:sample},`
    precision highp float;
    uniform sampler2D image;
    ${shade.fragment}
    void main(){
      ivec2 p=ivec2(gl_FragCoord.xy)*2;
      vec3 c=vec3(0.);
      for(int i=0;i<4;i++){
        vec3 v=texelFetch(image,min(p+ivec2(i%2,i/2),ivec2(csLens.xy)-1),0).rgb;
        float peak=max(v.r,max(v.g,v.b));
        c+=v*v*smoothstep(.69,.999,peak);
      }
      gl_FragColor=vec4(c*.25,csShade(p));
    }`);
  // Meter the finished camera frame, excluding shadow and reflection probes.
  // A smooth, centre-weighted exposure estimate with no readback or frame history.
  // 192x96 samples -> 48x24 -> 8x4 -> 1. Pack a 16-bit mean in two bytes so
  // small changes in framing don't jump between distinct exposure steps.
  const mine=OPUS&&sunlit;
  const grade=sunlit&&!mine?T.MathUtils.clamp(Number(params.get('print')??0)||0,0,1.8):0;
  const reduce=(w,h)=>new T.WebGLRenderTarget(w,h,{depthBuffer:false,minFilter:T.NearestFilter,magFilter:T.NearestFilter});
  const screen=grade?[reduce(48,24),reduce(8,4),reduce(1,1)]:null;
  const passes=grade?[4,6,8].map((width,i)=>{
    const rows=i===2?4:width;
    return pass({image:i?{value:screen[i-1].texture}:sample},`
      precision highp float;
      uniform sampler2D image;
      vec2 packPair(float e){
        float n=floor(clamp(e,0.,1.)*65535.+.5);
        return vec2(floor(n/256.),mod(n,256.))/255.;
      }
      vec2 readPair(vec4 s){return (s.xz*256.+s.yw)/257.;}
      void main(){
        vec2 sum=vec2(0.);
        ivec2 origin=ivec2(gl_FragCoord.xy)*ivec2(${width},${rows});
        for(int y=0;y<${rows};y++) for(int x=0;x<${width};x++){
          ivec2 ij=origin+ivec2(x,y);
          ${i===0?`
           vec2 uv=(vec2(ij)+.5)/vec2(192.,96.);
           vec2 p=uv-.5;
           float w=1.-1.28*dot(p,p);
           vec3 c=texture(image,uv).rgb;
           float luma=dot(c,vec3(.2126,.7152,.0722));
           sum+=vec2(w*min(.87,luma),w);`:`
           sum+=readPair(texelFetch(image,ij,0));`}
        }
        sum/=float(${width*rows});
        gl_FragColor=vec4(packPair(sum.x),packPair(sum.y));
      }`);
  }):[];
  const wet=!sunlit && params.get('rain')==='1';
  const finish=pass({...shade.uniforms,...(mine?GRADE_UNIFORMS:{}),csFrame:{value:camera.matrixWorld},image:sample,lit:field,veil:strength,span,meter:{value:screen?.[2].texture||null}}, `
    precision highp float;
    uniform sampler2D image,lit;
    uniform sampler2D meter;
    const float printK=${grade.toFixed(4)};
    vec3 printColor(vec3 rgb){
      vec4 m=texelFetch(meter,ivec2(0),0);
      vec2 pair=(m.xz*256.+m.yw)/257.;
      float ev=1.-smoothstep(.225,.536,pair.x/max(.01,pair.y));
      float y=dot(rgb,vec3(.2126,.7152,.0722));
      vec3 chroma=rgb-y;
      // Open up dark courtyards. Preserve black and white endpoints.
      float lift=ev*.16*min(1.,printK)*mix(.22,1.,smoothstep(.033,.385,y));
      float light=y+lift*(1.-y)*y/(.118+y)*1.89;
      float mid=smoothstep(.12,.7,light);
      float shadow=1.-smoothstep(.2,.54,light);
      float blue=smoothstep(.024,.19,rgb.b-rgb.r)*smoothstep(.30,.56,y);
      float green=smoothstep(.012,.071,rgb.g-rgb.b)*shadow;
      light+=printK*((light-.414)*.72*light*(1.-light)+green*.045);
      vec3 tint=shadow*vec3(-.006,.004,.016)+mid*(1.-blue)*vec3(.012,.006,-.013)+blue*vec3(-.056,.046,.067);
      chroma=chroma*(1.+.21*printK+.2*ev*min(1.,printK))+tint*printK;
      float hi=max(.0001,max(chroma.r,max(chroma.g,chroma.b)));
      float lo=max(.0001,-min(chroma.r,min(chroma.g,chroma.b)));
      return light+chroma*min(1.,min(light/lo,(1.-light)/hi));
    }
    uniform float veil;
    uniform vec2 span;
    ${mine?GRADE_GLSL:''}
    ${shade.fragment}
    ${wet?`    uniform mat4 csFrame;
    float asphaltHash(vec2 a){
      vec3 p=fract(a.xyx*vec3(.1031,.11369,.13787));
      p+=dot(p,p.yzx+19.19);
      return fract((p.x+p.y)*p.z);
    }
    float ripple(vec2 x){
      vec2 i=floor(x),f=fract(x);
      f=f*f*(3.-2.*f);
      return mix(mix(asphaltHash(i),asphaltHash(i+vec2(1.,0.)),f.x),
                 mix(asphaltHash(i+vec2(0.,1.)),asphaltHash(i+1.),f.x),f.y);
    }
    vec2 streetPixel(vec3 a){
      return .5*csLens.xy-a.xy/(a.z*csLens.zw);
    }
    vec3 traceStreet(vec3 eye,vec3 ray,float jitter){
      float start=.095,travel=start;
      vec2 edge=vec2(0.);
      float stepSize=.165;
      for(int k=0;k<19;k++){
        travel=start+stepSize*(.86+.28*jitter);
        vec3 pt=eye+travel*ray;
        if(pt.z>-.13)break;
        vec2 pix=streetPixel(pt);
        edge=min(pix,csLens.xy-pix);
        if(min(edge.x,edge.y)<1.)break;
        float behind=csPoint(ivec2(pix)).z-pt.z;
        if(behind>0.){
          float end=travel;
          for(int j=0;j<5;j++){
            float m=(start+end)*.5;
            vec3 mid=eye+m*ray;
            if(csPoint(ivec2(streetPixel(mid))).z-mid.z>0.)end=m;else start=m;
          }
          vec3 hit=eye+end*ray;
          vec2 point=streetPixel(hit);
          vec3 found=csPoint(ivec2(point));
          float err=abs(hit.z-found.z);
          float conf=(1.-smoothstep(.17,.69,err))*smoothstep(.085,.345,dot(found-eye,csGround.xyz));
          conf*=smoothstep(1.,31.,min(edge.x,edge.y))*(1.-smoothstep(18.,34.,end));
          if(conf<.01)return vec3(0.);
          vec3 color=texelFetch(image,ivec2(point),0).rgb;
          // Keep only energy from a brighter surface. Blur in the direction
          // of the reflected lights for a broad, broken highlight on asphalt.
          vec3 tip=texture(lit,point/csLens.xy).rgb;
          return conf*(color*color+.85*tip);
        }
        start=travel;
        stepSize*=1.205;
      }
      return vec3(0.);
    }
    vec3 onWetStreet(ivec2 pixel,vec3 base,float ao){
      vec3 p=csPoint(pixel);
      vec3 norm=csGround.xyz;
      float height=dot(p,norm)+csGround.w;
      if(csGround.w<.4||csGround.w>40.||height>.155||height<-.259||-p.z>77.)return base;
      vec3 a=csTangent(p,pixel,ivec2(1,0)),b=csTangent(p,pixel,ivec2(0,1));
      vec3 ng=cross(a,b);
      if(dot(ng,ng)<1.e-13||dot(normalize(ng),norm)<.939)return base;
      vec3 v=normalize(p);
      float ratio=clamp(-dot(v,norm),.0,1.);
      vec2 x=(csFrame*vec4(p,1.)).xz;
      float seed=ripple(2.31*x)+.54*ripple(x*5.82)+.275*ripple(13.4*x);
      float pool=smoothstep(.586,1.249,seed);
      float detail=ripple(37.*x);
      float rough=mix(.049,.011,pool)*(.73+.48*detail);
      float wiggle=(detail-.5)*rough;
      vec3 up=normalize(norm-v*dot(norm,v));
      vec3 right=cross(up,v);
      vec3 ray=reflect(v,norm);
      vec3 sum=vec3(0.);
      float rand=asphaltHash(vec2(pixel));
      for(int j=0;j<3;j++){
        float d=(float(j)-1.)*.82+wiggle/rough;
        vec3 r=normalize(ray+up*(d*rough)+right*((fract(rand+float(j)*.382)-.5)*.229*rough));
        sum+=traceStreet(p+norm*.029,r,rand);
      }
      float schlick=.21+.74*pow(1.-ratio,4.);
      float visible=ao*ao*(1.-smoothstep(32.,73.,-p.z))*(1.-smoothstep(12.,38.,csGround.w));
      float wetness=mix(.276,1.,pool)*(.59+.59*detail);
      float f=visible*wetness;
      return base*(1.-.21*f)+max(sum/3.-base,vec3(0.))*schlick*f*.69;
    }
`:''}
    void main(){
      ivec2 p=ivec2(gl_FragCoord.xy);
      vec2 uv=gl_FragCoord.xy/span;
      vec3 c=texelFetch(image,p,0).rgb;
      vec3 glow=texture(lit,uv).rgb*.06;
      vec2 stepUV=1./span;
      float d=csPoint(p).z;
      float visibility=0.,mass=0.;
      for(int k=0;k<9;k++){
        ivec2 offset=ivec2(k%3-1,k/3-1);
        ivec2 cell=clamp(p/2+offset,ivec2(0),textureSize(lit,0)-1);
        vec4 q=texelFetch(lit,cell,0);
        float dd=abs(csPoint(cell*2).z-d);
        float w=exp2(-dd/max(.034,-.014*d)-.23*dot(vec2(cell*2-p),vec2(cell*2-p)));
        visibility+=q.a*w;mass+=w;
      }
      float ao=(visibility+.001)/(mass+.001);
      vec2 v=vec2(.92388,.38268);
      for(int i=0;i<12;i++){
        vec2 ray=v*stepUV;
        glow+=.048*texture(lit,uv+ray*4.).rgb;
        glow+=.025*texture(lit,uv+ray*9.).rgb;
        glow+=.007*texture(lit,uv+ray*16.).rgb;
        v=mat2(.8660254,.5,-.5,.8660254)*v;
      }
      vec3 light=c*c*mix(vec3(.025,.037,.065),vec3(1.),ao);
      ${wet?'light=onWetStreet(p,light,ao);':''}
      light+=veil*glow*(1.-light);
      // Gentle shoulder, with a slight reduction of peripheral illumination.
      vec2 off=(uv-.5)*1.38;
      light*=1.-${mine?'.05':'.15'}*dot(off,off);
      vec3 color=sqrt(max(light,vec3(0.)));
      if(printK>0.)color=printColor(min(vec3(1.),color));
      ${mine?'color=opusGrade(color,1.-smoothstep(.3,.9,-d/csRange.y));':''}
      gl_FragColor=vec4(color,1.);
    }`);
  let full=null,half=null,frames=0,done=null;
  function resize(){
    if(own)size.set(...own.size());else r.getDrawingBufferSize(size);
    if(full?.width===size.x&&full?.height===size.y)return;
    full?.dispose();half?.dispose();
    full=new T.WebGLRenderTarget(size.x,size.y,{
      minFilter:T.NearestFilter,magFilter:T.NearestFilter,depthBuffer:true,
      depthTexture:shade.depth(size.x,size.y),samples:4});
    r.setRenderTarget(full);r.setRenderTarget(null);
    full.isXRRenderTarget=true;full.texture.colorSpace=r.outputColorSpace;
    half=new T.WebGLRenderTarget(Math.ceil(size.x*.5),Math.ceil(size.y*.5),{depthBuffer:false});
    sample.value=full.texture;field.value=half.texture;
    if(own){
      done?.dispose();done=new T.WebGLRenderTarget(size.x,size.y,{depthBuffer:false,minFilter:T.LinearFilter,magFilter:T.LinearFilter});
      done.isXRRenderTarget=true;done.texture.colorSpace=r.outputColorSpace;
    }
  }
  // the last picture once more, into a picture of its own (opus/flow.js: a flight begins with it)
  const shot={eye:new T.Matrix4(),proj:new T.Matrix4(),at:-1e9};let kept=null,paint=false;
  // ok(eye, proj): does it show the place that is wanted? (without it: only when it is young)
  function keep(ok=null){
    if(!full||shot.at<0||(ok===null?performance.now()-shot.at>1500:!ok(shot.eye,shot.proj)))return null;
    if(kept===null||kept.width!==full.width||kept.height!==full.height){
      kept?.dispose();kept=new T.WebGLRenderTarget(full.width,full.height,{depthBuffer:false,minFilter:T.LinearFilter,magFilter:T.LinearFilter});
      kept.isXRRenderTarget=true;kept.texture.colorSpace=r.outputColorSpace;
    }
    post(kept);return{texture:kept.texture,depth:full.depthTexture,W:full.width,H:full.height,eye:shot.eye,proj:shot.proj};
  }
  function render(show=true){
    // (only the hour has changed, and the camera has not: the light comes anew over the same picture)
    if(!own&&r.night2?.on&&r.night2.same){r.night2.same=false;r.getDrawingBufferSize(size);if(full&&full.width===size.x&&full.height===size.y&&shot.at>0&&shot.night&&shot.eye.equals(camera.matrixWorld)&&shot.proj.equals(camera.projectionMatrix)){if(show)post();return}}
    resize();
    // The main camera is still the screen view. Near street and ground
    // controllers ignore targets used for environment and water probes.
    const before=scene.onBeforeRender;
    scene.onBeforeRender=function(renderer,world,cam,target){
      return before.call(this,renderer,world,cam,target===full&&cam===camera?null:target);
    };
    if(!own){shot.eye.copy(camera.matrixWorld);shot.proj.copy(camera.projectionMatrix);shot.at=performance.now();shot.night=!!r.night2?.on}
    const n=r.night2?.on?r.night2:null;paint=n!==null;n?.before(camera);   // the night (opus/night2.js): this picture is then only the paint of things, all light comes in post()
    try{r.setRenderTarget(full);r.clear();r.render(scene,camera)}
    finally{scene.onBeforeRender=before;n?.after()}
    if(!own&&show)post();
  }
  function post(to=own?done:null){
    shade.set(full,0);
    quad.material=collect;r.setRenderTarget(half);r.render(layer,view);
    for(let i=0;i<passes.length;i++){
      quad.material=passes[i];r.setRenderTarget(screen[i]);r.render(layer,view);
    }
    if(paint&&r.night2){r.night2.draw(full,camera,to,half.texture);frames++;return}   // (a picture is finished in the light it was begun in)
    quad.material=finish;r.setRenderTarget(to);r.render(layer,view);if(to)r.setRenderTarget(null);
    frames++;
  }
  // its pictures are given back to the card (opus/flow.js: a lens of another size took its place); they come again with the next render()
  function free(){full?.depthTexture?.dispose();full?.dispose();half?.dispose();done?.dispose();full=half=done=null}
  return {render,post:()=>post(),keep,free,lastAt:()=>shot.at,get full(){return full},get done(){return done},stats:()=>({frames,grade,wet,width:size.x,height:size.y,veil:strength.value})};
}
