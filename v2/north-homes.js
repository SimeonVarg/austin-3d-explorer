// Residential finishes in metres. Use the existing pane islands so that
// muntins, frames and fabrics follow the real opening even on angled walls.
const weight = {value:1};
export function homeFinishStrength(v) {
  if (Number.isFinite(v)) weight.value=Math.max(0,Math.min(1,v));
  return true;
}
const envelope = `
  if(vResidence>.5 && vResidence<1.5 && vSurveyPos.y>.31 && atxFootprint<.114) {
    float nearFinish=1.-smoothstep(.029,.109,atxFootprint);
    vec2 level=atxN.xz/max(length(atxN.xz),.0001);
    float houseAlong=dot(vSurveyPos.xz,vec2(-level.y,level.x));
    float faceKey=atxHash(vec2(floor(dot(vSurveyPos.xz,level)*1.8+.13),17.41));
    float wallTone=dot(diffuseColor.rgb,vec3(.26,.61,.13));
    if(atxWall && atxRed<.3 && wallTone>.043 && faceKey<.77) {
      // Weatherboard. The small contact shadow and bright drip edge
      // average back to the colour of the siding as they recede.
      float spacing=faceKey<.34?.193:.143;
      float w=clamp(atxFootprint*.66/spacing,.015,.423);
      float lap=atxEdge(vSurveyPos.y/spacing,.061,w);
      float bevel=atxEdge((vSurveyPos.y-.022)/spacing,.054,w);
      float grain=atxNoise(vec2(houseAlong*1.7,vSurveyPos.y*32.));
      float gain=1.+.135*bevel-.43*lap+.029+.113*grain*atxClose;
      diffuseColor.rgb*=mix(1.,gain,homeFinish*nearFinish);
    }
    if(abs(atxN.y)>.655 && abs(atxN.y)<.9995 && vSurveyPos.y>1.82) {
      float course=dot(vSurveyPos.xz,level)/abs(atxN.y)/.154;
      float cell=houseAlong/.344+.5*mod(floor(course),2.);
      float shingle=atxHash(vec2(floor(cell),floor(course)));
      float cut=atxEdge(course,.039,clamp(atxFootprint*4.63,.015,.445));
      float end=atxEdge(cell,.011,clamp(atxFootprint*2.4,.009,.433));
      float gain=1.+.29*(shingle-.5)+.022-.28*cut-.185*end;
      diffuseColor.rgb*=mix(1.,gain,nearFinish*homeFinish);
    }
  }
`;
const sash = `
  float paneStep=max(length(dFdx(vViewPosition)),length(dFdy(vViewPosition)));
  if(vResidence>.5 && vPaneSeed.x>=0. && paneStep<.136 &&
     vPaneSeed.z>.414 && vPaneSeed.z<1.59 && vPaneSeed.y>.245 && vPaneSeed.y<1.462){
    vec3 eyeUp=mat3(viewMatrix)*vec3(0.,1.,0.);
    vec3 hAxis=cross(eyeUp,geometryNormal);
    if(dot(hAxis,hAxis)>.96) {
      hAxis=normalize(hAxis);
      vec3 vAxis=cross(geometryNormal,hAxis);
      vec2 loc=vec2(dot(vPaneOff,hAxis),dot(vPaneOff,vAxis));
      vec2 halfSize=vPaneSeed.yz;
      vec2 rim=halfSize-abs(loc);
      float edge=min(rim.x,rim.y);
      float width=max(.002,paneStep*.73);
      float nearPane=homeFinish*(1.-smoothstep(.034,.133,paneStep));
      float home=1.-step(1.5,vResidence);
      float horizontal=abs(loc.y+halfSize.y*.048);
      vec4 rnd=v2paneRand(vPaneSeed.x);
      float frame=1.-smoothstep(.037-width,.037+width,edge);
      if(home>.5 && vPaneSeed.z<1.12) {
        frame=max(frame,1.-smoothstep(.029-width,.029+width,horizontal));
      }
      if(halfSize.x>.78)frame=max(frame,1.-smoothstep(.019-width,.019+width,abs(loc.x)));
      // A shallow shadow along the inside of the head and jambs.
      float away=min(halfSize.y-loc.y,min(rim.x+.017,halfSize.y+loc.y+.054));
      float shade=1.-smoothstep(.039-width,.121+width,away);
      vec3 viewRay=normalize(vViewPosition);
      float frontal=clamp(dot(viewRay,geometryNormal),.17,1.);
      float fabricU=loc.x-.136*dot(viewRay,hAxis)/frontal;
      float fabricV=loc.y-.136*dot(viewRay,vAxis)/frontal;
      float gather=abs(fabricU)-halfSize.x*(.18+.696*rnd.y);
      float curtain=smoothstep(-width,width,gather)*step(.49,rnd.w);
      curtain*=1.-smoothstep(halfSize.y-.123-width,halfSize.y-.057+width,abs(fabricV));
      float pleat=.836+.145*cos(fabricU*50.)*(1.-smoothstep(.02,.065,width));
      float tint=dot(outgoingLight,vec3(.245,.674,.081));
      vec3 linen=vec3(1.,.933,.824)*(.026*v2NightRadiance+tint*.464)*pleat;
      vec3 roomGlass=mix(outgoingLight,linen,.59*curtain*frontal);
      vec3 trimColour=mix(vec3(.023,.028,.029),vec3(.38,.36,.322),home);
      trimColour*=.22*v2NightRadiance+min(.87*v2NightRadiance,tint*2.6);
      vec3 detail=mix(roomGlass*(1.-.39*shade),trimColour,frame);
      outgoingLight=mix(outgoingLight,detail,nearPane);
    }
  }
`;
export function housingDetails(THREE,obj,def){
  if(!def.neighborhood && !def.homes)return;
  obj.traverse(o=>{
    if(!o.isMesh)return;
    const mat=o.material;
    if(!mat?.userData.atxFinish || mat.userData.housingFinish)return;
    const glass=mat.userData.v2GlassReal;
    if(/glass/i.test(mat.name)&&!glass)return;
    const g=o.geometry,ids=g.getAttribute('_building');
    if(!ids || (glass && !g.getAttribute('v2pane')))return;
    const data=new Uint8Array(ids.count);
    if(def.neighborhood)data.fill(1);
    else for(let i=0;i<ids.count;i++)data[i]=def.homes[ids.getX(i)]||0;
    g.setAttribute('residence',new THREE.BufferAttribute(data,1));
    const prior=mat.onBeforeCompile, key=mat.customProgramCacheKey.bind(mat);
    mat.userData.housingFinish=true;
    mat.onBeforeCompile=(sh,r)=>{
      prior.call(mat,sh,r);
      sh.uniforms.homeFinish=weight;
      sh.vertexShader='attribute float residence; varying float vResidence;\n'+sh.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvResidence=residence;');
      const chunk=glass?'#include <opaque_fragment>':'#include <alphamap_fragment>';
      sh.fragmentShader='varying float vResidence; uniform float homeFinish;\n'+sh.fragmentShader.replace(chunk,(glass?sash:envelope)+'\n'+chunk);
    };
    mat.customProgramCacheKey=()=>key()+'|housing-2';
  });
}
