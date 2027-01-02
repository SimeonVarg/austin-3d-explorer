import {poolsOf} from './pool-water.js'
import {hour} from './hours.js'
// Extra looks a photo-made shape may ask for (tools/build.mjs writes them; a shape without them is drawn as before):
//   mesh "glow"  things that are lit themselves: light strips, neon, sign faces, lamps. Attribute _light = colour at night (rgb) and its share by day (a)
//   mesh "pane"  glass you look THROUGH into a modelled room (the mesh "glass" stays the city's mirror glass)
//   _skin        what a wall is made of, drawn in metres and faded out by pixel size: bricks, planks, stone blocks, asphalt
//   lamps        small lights that shine on the shape itself at dusk and night (canopies, walls beside a globe lamp)
const LAMPS = 32
const noise = `
float sdH(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(.1031,.103,.0973));q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float sdN(vec2 v){vec2 p=floor(v),s=fract(v);s=s*s*(3.-2.*s);return mix(mix(sdH(p),sdH(p+vec2(1.,0.)),s.x),mix(sdH(p+vec2(0.,1.)),sdH(p+1.),s.x),s.y)-.5;}
float sdE(float x,float h,float w){return 1.-smoothstep(h-w,h+w,abs(fract(x+.5)-.5));}
float sdC(vec2 t,vec2 s,float px){vec2 u=t/s; u.x+=mod(floor(u.y),2.)*.5; return (sdH(floor(u)+s*91.)-.5)*(1.-smoothstep(s.y*.22,s.y*.6,px));}
float sdG(vec2 t,float px){return .34*sdC(t,vec2(.33,.1354),px)+mix(.04,.17,smoothstep(.035,.09,px))*sdC(t,vec2(.71,.2708),px)+mix(.01,.07,smoothstep(.08,.2,px))*sdC(t,vec2(1.3,.54),px);}   // brick seen from far: groups of bricks keep their own tone after the single brick is smaller than a pixel, so a wall never turns into plaster
vec3 sdRoof=vec3(1.);
float sdL(float x,float p,float w,float px){float d=abs(fract(x/p+.5)-.5)*p;px=max(px,.0005);return mix(clamp((d+w)/px+.5,0.,1.)-clamp((d-w)/px+.5,0.,1.),2.*w/p,smoothstep(.35,.85,px/p));}   // the share of a pixel under a line of half width w, every p metres
float sdV(float px,float size){return 1.-smoothstep(.28,.95,px/size);}
`
// t = metres along the wall and up (or x, z on the ground); px = metres in one pixel. Each pattern fades to its own average.
const skins = `
{
  vec3 sdP=cameraPosition-(vec4(vViewPosition,0.)*viewMatrix).xyz, sdW=normalize((vec4(vNormal,0.)*viewMatrix).xyz);
  bool sdUp=abs(sdW.y)>.6; vec2 sdT=sdUp?sdP.xz:vec2(dot(sdP.xz,normalize(vec2(-sdW.z,sdW.x)+1e-5)),sdP.y);
  float sdF=max(length(dFdx(sdP)),length(dFdy(sdP))), sdS=floor(vSkin+.5); vec3 c=vColor.rgb;
  float foot=sdUp?1.:1.-.14*(1.-smoothstep(.05,1.2,sdP.y)); vec2 sdX=dFdx(sdP.xz), sdY=dFdy(sdP.xz);
  if(vSkin>35.9){                                       // 36, 37 flat roof of welded sheets (roofSheets below; the angle of the seams travels in the number): the pattern of the older roofs (roofs.js), put on after the paint curve
    float q=floor(vSkin), th=(q-36.+(vSkin-q)/.9)*1.5708, s=floor(sdH(floor(c.rg*255.+.5)*.37+q)*200.), L=smoothstep(.20,.34,dot(c,vec3(.2126,.7152,.0722))), wear=.25+.75*sdH(vec2(s,4.7)); vec2 A=vec2(cos(th),sin(th)), C=vec2(-A.y,A.x);
    float a=dot(sdP.xz,A), b=dot(sdP.xz,C), pa=abs(dot(sdX,A))+abs(dot(sdY,A)), pb=abs(dot(sdX,C))+abs(dot(sdY,C)), sw=sdH(vec2(s,1.3))<.5?1.95:3.05, row=floor(b/sw);
    float zone=sdH(floor(vec2(a/23.+sdH(vec2(s,8.)),b/(sw*6.)))+s*.37), n=sdN(sdP.xz*.1+s*1.7)*.62+sdN(sdP.xz*.213+7.7+s)*.30+sdN(sdP.xz*.43+3.1)*.16; vec3 k=vec3(1.+(zone<.34?-.09:zone>.8?.05:0.)*sdV(max(pa,pb),14.));
    k*=1.+.15*(sdH(vec2(row,s))-.5)*sdV(pb,sw*1.4);
    k*=1.-.46*(sdL(b,sw,.032,pb)-.064/sw)-(.08+.04*L)*(sdL(b,sw,.20,pb)-.40/sw)-.38*sdL(a+14.*sdH(vec2(row,s+2.)),14.,.032,pa)*sdV(pb,sw);
    float pond=smoothstep(.055,.23,n)*(.35+.65*wear); k*=mix(vec3(1.),mix(vec3(1.32),vec3(.84,.815,.77),L),pond)*(1.-.16*L*wear*(1.-smoothstep(0.,.034,abs(n-.055)))*sdV(sdF,.9));
    vec2 g=vec2(a,b)/7.3, i=floor(g), f=(fract(g)-.5)*7.3; float h=sdH(i+s);
    if(h<.36){ vec2 r=vec2(.35+1.2*sdH(i+7.),.3+.8*sdH(i+11.))-abs(f-vec2(sdH(i+3.)-.5,sdH(i+5.)-.5)*3.6); k*=1.+clamp(min(r.x/max(pa,.01),r.y/max(pb,.01))+.5,0.,1.)*(h<.15?.15:-.22); }
    sdRoof=k*(1.+.20*sdN(sdP.xz*.85+s)*sdV(sdF,1.1)+.10*sdN(sdP.xz*4.1)*sdV(sdF,.24));
  } else if(sdS<2.5&&sdS>.5){                                  // 1 brick, 2 mixed brick (tan, cream, brown)
    vec2 u=sdT/vec2(.213,.0677); if(sdUp)u=sdT/vec2(.213,.0677); u.x+=mod(floor(u.y),2.)*.5; vec2 id=floor(u);
    float near=1.-smoothstep(.012,.045,sdF), h=sdH(id), k=sdH(id+37.); vec2 w=clamp(sdF*.6/vec2(.213,.0677),vec2(.002),vec2(.4));
    float m=max(sdE(u.x,.024,w.x),sdE(u.y,.075,w.y));
    vec3 b=sdS<1.5?c*(.86+.28*h):(k<.3?c*vec3(.62,.54,.47):k<.55?c*vec3(1.3,1.33,1.38):c*(.84+.3*h));
    vec3 mortar=sdS<1.5?mix(c,vec3(.36,.33,.29),.55):vec3(.40,.37,.32);
    float sdg=sdG(sdT,sdF); vec3 far=mix(c,mortar,.16)*(1.+sdg*(sdS<1.5?vec3(1.2,1.35,1.5):vec3(1.9,2.2,2.5))+.07*sdN(sdT*vec2(.9,.6))+.10*sdN(sdT*vec2(3.3,5.1))*(1.-smoothstep(.05,.2,sdF)));
    diffuseColor.rgb=mix(far,mix(b,mortar,m*.85),near)*foot;
  } else if(sdS<4.5&&sdS>2.5){                          // 3 level planks, 4 upright planks
    vec2 u=sdS<3.5?sdT:sdT.yx; u/=vec2(2.4,.145); float row=floor(u.y); u.x+=sdH(vec2(row,4.)); float h=sdH(vec2(row,floor(u.x)));
    float near=1.-smoothstep(.02,.09,sdF), g=sdN(vec2(u.x*5.,u.y*7.))+.6*sdN(vec2(u.x*17.,u.y*19.));
    float m=max(sdE(u.y,.03,clamp(sdF*3.,.004,.4)),sdE(u.x,.0016,clamp(sdF*.3,.0004,.2)));
    diffuseColor.rgb=mix(c,c*(.80+.42*h+.24*g)*(1.-.62*m),near);
  } else if(sdS<5.5&&sdS>4.5){                          // 5 stone blocks in courses, uneven lengths
    float row=floor(sdT.y/.19), len=.34+.3*sdH(vec2(row,1.)); vec2 u=vec2(sdT.x/len+sdH(vec2(row,7.)),sdT.y/.19), id=floor(u); float h=sdH(id), near=1.-smoothstep(.03,.11,sdF);
    float m=max(sdE(u.x,.018,clamp(sdF*1.6,.003,.4)),sdE(u.y,.045,clamp(sdF*3.4,.003,.4)));
    diffuseColor.rgb=mix(c,c*(.78+.44*h+.3*sdN(sdT*9.))*(1.-.5*m),near)*foot;
  } else if(sdS<6.5&&sdS>5.5){                          // 6 asphalt: worn lanes, patches, fine grit; on a roof nearly even (air photo 2025), no clouds
    float n=(sdN(sdT*.23)*.5+sdN(sdT*.9)*.28*(1.-smoothstep(.2,.8,sdF)))*(sdP.y>3.2?.26:1.)+sdN(sdT*4.7)*.2*(1.-smoothstep(.04,.18,sdF)), g=(sdH(floor(sdT*70.))-.5)*(1.-smoothstep(.003,.012,sdF));
    diffuseColor.rgb=c*(1.+n+.34*g);
  } else if(sdS<7.5&&sdS>6.5){                          // 7 concrete slabs with sawn joints
    vec2 u=sdT/1.5; float h=sdH(floor(u)), m=max(sdE(u.x,.005,clamp(sdF*.45,.001,.4)),sdE(u.y,.005,clamp(sdF*.45,.001,.4)))*(1.-smoothstep(.04,.2,sdF));
    diffuseColor.rgb=c*(.95+.1*h+.16*sdN(sdT*.7)+.12*sdN(sdT*5.)*(1.-smoothstep(.04,.2,sdF)))*(1.-.45*m);
  } else if(sdS<8.5&&sdS>7.5){                          // 8 stucco: soft clouds, fine grain
    diffuseColor.rgb=c*(1.+.05*sdN(sdT*.5)+.05*sdN(sdT*3.1)*(1.-smoothstep(.05,.25,sdF))+.09*sdN(sdT*46.)*(1.-smoothstep(.004,.018,sdF)))*foot;
  } else if(sdS<9.5&&sdS>8.5){                          // 9 mulch or gravel; the kit's soil was near black, the 2025 air photo shows it about three times lighter
    float h=sdH(floor(sdT*vec2(21.,24.))+floor(sdT*7.)), k=1.-smoothstep(.015,.07,sdF); if(c.r>c.g*1.15)c=mix(vec3(.104,.076,.058),c,smoothstep(.028,.06,c.r)); diffuseColor.rgb=c*(1.+.3*sdN(sdT*1.1)+k*(1.1*h-.5));
  } else if(sdS<11.5&&sdS>10.5){                        // 11 river stones lying close together
    float k=1.-smoothstep(.02,.075,sdF); vec3 far=c*(1.+.22*sdN(sdT*1.3)+.16*sdN(sdT*5.)*(1.-smoothstep(.05,.3,sdF)));
    if(k>0.){ vec2 u=sdT*10.5,i=floor(u),f=fract(u),g=vec2(0.); float a=9.,b=9.; for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec2 o=vec2(float(x),float(y)),q=i+o,r=o+vec2(sdH(q),sdH(q+19.))-f; float d=dot(r,r)*(.75+.7*sdH(q+5.)); if(d<a){b=a;a=d;g=q;}else b=min(b,d); }
      float e=sqrt(b)-sqrt(a), h=sdH(g+3.), t=sdH(g+11.); vec3 s=c*(.66+.72*h)*mix(vec3(1.05,1.,.93),vec3(.93,1.,1.08),t); far=mix(far,s*(.30+.85*smoothstep(.0,.26,e)),k); }
    diffuseColor.rgb=far;
  } else if(sdS<12.5&&sdS>11.5){                        // 12 loose river rock: rounded stones of 8 to 20 cm in many tones, dark gaps between them
    float k=1.-smoothstep(.035,.12,sdF); vec3 far=c*.84*(1.+.2*sdN(sdT*1.3)+.3*sdN(sdT*4.)*(1.-smoothstep(.06,.3,sdF)));
    if(k>0.){ vec2 u=sdT*6.4+.4*vec2(sdN(sdT*3.1),sdN(sdT*3.1+9.)),i=floor(u),f=fract(u),g=vec2(0.); float a=9.,b=9.; for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec2 o=vec2(float(x),float(y)),q=i+o,r=o+vec2(sdH(q),sdH(q+19.))-f; float d=dot(r,r)*(.6+.95*sdH(q+5.)); if(d<a){b=a;a=d;g=q;}else b=min(b,d); }
      float e=sqrt(b)-sqrt(a), h=sdH(g+3.), t=sdH(g+11.); vec3 tone=t<.20?vec3(1.14,.93,.82):t<.42?vec3(.84,.89,.95):t<.60?vec3(1.24,1.19,1.08):t<.72?vec3(.60,.48,.41):vec3(1.); far=mix(far,c*tone*(.74+.46*h)*(.17+.93*smoothstep(.0,.40,e)),k); }
    diffuseColor.rgb=far;
  } else if(sdS<14.5&&sdS>13.5){                        // 14 roof shingles: courses that follow the slope, tabs of uneven tone
    float up=sqrt(max(1.-sdW.y*sdW.y,.02)); vec2 a=length(sdW.xz)>.05?normalize(vec2(-sdW.z,sdW.x)):vec2(1.,0.), u=vec2(dot(sdP.xz,a)/.30,length(sdW.xz)>.05?sdP.y/up/.145:dot(sdP.xz,vec2(0.,1.))/.145); float row=floor(u.y); u.x+=sdH(vec2(row,3.))*7.; vec2 id=floor(u);
    float near=1.-smoothstep(.03,.13,sdF), h=sdH(id), k=sdH(floor(vec2(u.x*.5,row)+11.)), m=max(sdE(u.y,.07,clamp(sdF*4.,.01,.4)),.6*sdE(u.x,.03,clamp(sdF*2.,.01,.4)));
    vec3 far=c*(1.+.14*sdN(sdT*.6)+.12*sdN(sdT*2.3)*(1.-smoothstep(.1,.5,sdF)));
    diffuseColor.rgb=mix(far,c*(.72+.36*h+.24*k)*(1.-.38*m),near);
  } else if(sdS<15.5&&sdS>14.5){                        // 15 painted lap boards: one even colour, a thin shadow under every board
    float v=sdT.y/.15, row=floor(v), h=sdH(vec2(row,floor(sdT.x/3.7+sdH(vec2(row,9.))))), near=1.-smoothstep(.03,.12,sdF), m=sdE(v,.045,clamp(sdF*3.4,.01,.4));
    diffuseColor.rgb=c*mix(.96,(.97+.06*h+.05*sdN(sdT*vec2(.8,2.1)))*(1.03-.05*fract(v))*(1.-.42*m),near)*foot;
  } else if(sdS<18.5&&sdS>15.5){                        // 16 corrugated metal, ribs upright; 17 ribs level; 18 fine upright ribs: a lit crest and a dark groove, fading to the plain colour
    float w=sdS>17.5?.055:.115, v=(sdS>16.5&&sdS<17.5?sdT.y:sdT.x)/w, near=1.-smoothstep(w*.14,w*.42,sdF), q=.5+.5*cos(6.2832*v);
    diffuseColor.rgb=c*mix(1.,.42+1.16*smoothstep(.12,.86,q),near)*(1.+.05*sdN(sdT*vec2(.33,.28)));
  } else if(sdS<19.5&&sdS>18.5){                        // 19 folded sheet metal cladding: upright panels of uneven width, each a little tilted, a raised seam with its shadow between them
    vec2 w=length(sdW.xz)>.05?normalize(vec2(-sdW.z,sdW.x)):sdP.z>650.?vec2(.951,.309):vec2(.996,.087); float u=(sdUp?dot(sdP.xz,w):sdT.x)/.43, i=floor(u), a=i+.5*(sdH(vec2(i,3.))-.5); if(u<a){i-=1.;a=i+.5*(sdH(vec2(i,3.))-.5);} float b=i+1.+.5*(sdH(vec2(i+1.,3.))-.5), t=(u-a)/max(b-a,.2), h=sdH(vec2(i,8.));
    float near=1.-smoothstep(.10,.42,sdF), l=clamp(sdF*2.2,.012,.3), m=1.-smoothstep(.09-l*.3,.09+l,t), e=smoothstep(.93-l,.93,t);
    diffuseColor.rgb=c*mix(1.,(.87+.18*h+.10*t)*(1.-.40*m+.10*e),near)*(1.+.05*sdN(sdT*vec2(.21,.05)));
  } else if(sdS<20.5&&sdS>19.5){                        // 20 paving in two tones like a chess board, tiles of 0.67 m: the colour of the spec and a pale one
    vec2 u=sdT/.67; float near=1.-smoothstep(.12,.5,sdF), k=mod(floor(u.x)+floor(u.y),2.); vec3 d=mix(c,vec3(.62,.59,.54),.88);
    diffuseColor.rgb=mix((c+d)*.5,(k<.5?c:d)*(.94+.12*sdH(floor(u)))*(1.-.25*max(sdE(u.x,.008,clamp(sdF*.9,.002,.3)),sdE(u.y,.008,clamp(sdF*.9,.002,.3)))),near);
  } else if(sdS<21.5&&sdS>20.5){                        // 21 pale stone or concrete panels with fine uneven upright tooling and rain marks; no joints of its own (the PCL: the spec draws the panel joints)
    float a=1.-smoothstep(.02,.10,sdF), b=1.-smoothstep(.006,.028,sdF);
    diffuseColor.rgb=c*(1.+.08*sdN(sdT*vec2(.42,.2))+a*(.13*sdN(vec2(sdT.x*6.3,sdT.y*.21))+.06*sdN(sdT*vec2(1.9,2.7)))+b*(.17*sdN(vec2(sdT.x*29.,sdT.y*.8+7.))+.07*sdN(sdT*vec2(41.,13.))))*foot;
  } else if(sdS<22.5&&sdS>21.5){                        // 22 clay barrel tiles on a slope: round rows running down, each tile with its lip and its own burnt tone
    float up=sqrt(max(1.-sdW.y*sdW.y,.02)); vec2 a=length(sdW.xz)>.05?normalize(vec2(-sdW.z,sdW.x)):vec2(1.,0.), u=vec2(dot(sdP.xz,a)/.27,sdP.y/up/.40); float q=fract(u.x)-.5, r=1.-4.*q*q; u.y+=.16*r; vec2 id=floor(u);
    float near=1.-smoothstep(.04,.17,sdF), h=sdH(id), k=sdH(id+53.), v=fract(u.y), e=(.42+.78*r)*(1.-.55*smoothstep(.78,1.,v))*(1.+.16*(1.-smoothstep(0.,.12,v)));
    vec3 far=c*.94*(1.+.16*sdN(sdP.xz*.6)+.14*sdN(sdP.xz*2.3)*(1.-smoothstep(.1,.5,sdF)));
    diffuseColor.rgb=mix(far,c*(h<.18?vec3(.70,.58,.50):h<.44?vec3(1.24,1.22,1.10):vec3(1.))*(.86+.28*k)*e,near);
  } else if(sdS<23.5&&sdS>22.5){                        // 23 buff brick with single iron-dark bricks in loose groups (many UT halls of 1950-1985); the flecks stay visible longer than the joints
    vec2 u=sdT/vec2(.213,.0677); u.x+=mod(floor(u.y),2.)*.5; vec2 id=floor(u), w=clamp(sdF*.6/vec2(.213,.0677),vec2(.002),vec2(.4)); float near=1.-smoothstep(.012,.045,sdF), h=sdH(id);
    float fl=step(sdH(id+37.),.02+.2*smoothstep(.5,.9,sdN(id*vec2(.23,.41))+.5))*(1.-smoothstep(.012,.05,sdF)), m=max(sdE(u.x,.024,w.x),sdE(u.y,.075,w.y));
    vec3 q=mix(c,vec3(.36,.33,.29),.4), k=mix(vec3(1.),vec3(.76,.65,.58),fl), far=mix(c,q,.14)*(1.+sdG(sdT,sdF)*vec3(1.2,1.35,1.5)+.06*sdN(sdT*vec2(.9,.6)));
    diffuseColor.rgb=mix(far*mix(vec3(1.),k,.75),mix(c*(.89+.22*h)*k,q,m*.8),near)*foot;
  } else if(sdS<24.5&&sdS>23.5){                        // 24 flat metal shingles 1.2 x 0.3 m in running bond: every sheet leans a little, so its tone differs, a thin shadow under each course
    vec2 u=sdT/vec2(1.2,.30); u.x+=mod(floor(u.y),2.)*.5+.13*sdH(vec2(floor(u.y),5.)); vec2 id=floor(u); float near=1.-smoothstep(.06,.24,sdF), h=sdH(id), k=sdH(id+71.);
    float m=max(sdE(u.y,.055,clamp(sdF*1.7,.006,.4)),.5*sdE(u.x,.012,clamp(sdF*.45,.003,.3))); vec3 far=c*(1.+.07*sdN(sdT*vec2(.22,.31)));
    diffuseColor.rgb=mix(far,c*(.94+.11*h+.07*(fract(u.y)-.5)*(k-.2))*(1.-.27*m),near);
  } else if(sdS<25.5&&sdS>24.5){                        // 25 pale limestone in low long courses, nearly one tone, thin joints
    float ry=sdT.y/.155, row=floor(ry), near=1.-smoothstep(.02,.085,sdF); vec2 u=vec2(sdT.x/(.55+.5*sdH(vec2(row,3.)))+7.*sdH(vec2(row,9.)),ry);
    float h=sdH(floor(u)), m=max(sdE(u.x,.008,clamp(sdF*.8,.002,.3)),sdE(u.y,.045,clamp(sdF*3.5,.01,.4)));
    diffuseColor.rgb=c*(1.+.09*sdN(sdT*vec2(.35,.5))+near*(.12*h-.06+.09*sdN(sdT*vec2(7.,19.))))*(1.-.24*m*near)*foot;
  } else if(sdS<26.5&&sdS>25.5){                        // 26 stadium benches on a slope: level rows, one bench, its shadow and a dark foot space each. The row height in m travels in the fraction ("row" in the spec, .1 to .9)
    float rh=clamp(vSkin-25.5,.1,.95), v=sdP.y/rh, f=fract(v), up=sqrt(max(1.-sdW.y*sdW.y,.02)), w=clamp(sdF*up/rh,.0,1.), near=1.-smoothstep(.34,.95,w), l=clamp(w*.6,.02,.24), h=sdH(vec2(floor(v),floor(sdT.x*.9)));
    float b=smoothstep(.42-l,.42+l,f)-smoothstep(.93-l,.93+l*.2,f), s=smoothstep(.93-l,.93,f)+1.-smoothstep(.0,.10+l,f);
    diffuseColor.rgb=c*mix(1.+.05*sdN(sdP.xz*.12),.80+.36*b-.30*clamp(s,0.,1.)+.05*(h-.5),near);
    if(c.g>.36){ vec2 a=length(sdW.xz)>.02?normalize(vec2(-sdW.z,sdW.x)):vec2(1.,0.); float u=dot(sdP.xz,a)/.95, d=.46*smoothstep(-.12,.42,sdN(sdP.xz*.042)+.45*sdN(sdP.xz*.13)), nr=1.-smoothstep(.22,.8,sdF);   // bare aluminium: clip-on rust red seat backs here and there (2025 aerial)
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.30,.105,.07)*mix(1.,.72+.4*b,near),mix(d*.62,step(sdH(vec2(floor(v),floor(u))),d)*b,nr)); }
  } else if(sdS<27.5&&sdS>26.5){                        // 27 steps up a stand: pale treads, burnt orange fronts. From the air the treads show, from the field the fronts
    float nh=length(sdW.xz), ny=max(abs(sdW.y),.05); vec3 v=normalize(cameraPosition-sdP); float a=nh*max(dot(v.xz,sdW.xz/max(nh,.001)),0.), fr=clamp(a/(a+ny*max(v.y,0.)+.0001),0.,1.), w=clamp(sdF*nh/.19,.01,.5), near=1.-smoothstep(.3,.9,sdF*nh/.19);
    diffuseColor.rgb=mix(c,vec3(.42,.088,.032),.92*mix(fr,1.-smoothstep(fr-w,fr+w,fract(sdP.y/.19)),near));
  } else if(sdS<31.5&&sdS>30.5){                        // 31 UT roofs: clay barrel tiles (as 22) with one pale tile in about every six, spread evenly (West Mall, Battle Hall: 2025 aerial)
    float up=sqrt(max(1.-sdW.y*sdW.y,.02)); vec2 a=length(sdW.xz)>.05?normalize(vec2(-sdW.z,sdW.x)):vec2(1.,0.), u=vec2(dot(sdP.xz,a)/.27,sdP.y/up/.40); float q=fract(u.x)-.5, r=1.-4.*q*q; u.y+=.16*r; vec2 id=floor(u);
    float near=1.-smoothstep(.04,.17,sdF), mid=1.-smoothstep(.16,.42,sdF), h=sdH(id), k=sdH(id+53.), v=fract(u.y), e=(.42+.78*r)*(1.-.55*smoothstep(.78,1.,v))*(1.+.16*(1.-smoothstep(0.,.12,v)));
    vec2 g=floor((id+.5)/vec2(2.5,1.7)), t=floor((g+.12+.76*vec2(sdH(g+5.),sdH(g+91.)))*vec2(2.5,1.7)); float pale=step(max(abs(t.x-id.x),abs(t.y-id.y)),.5); vec3 pc=vec3(.37,.235,.135), tt=h<.18?vec3(.70,.58,.50):h<.44?vec3(1.18,1.16,1.06):vec3(1.);
    vec3 far=mix(c*.94*mix(vec3(1.),tt*(.86+.28*k),.8*mid)*(1.+.16*sdN(sdP.xz*.6)+.14*sdN(sdP.xz*2.3)*(1.-smoothstep(.1,.5,sdF))),pc,mix(.14,.66*pale,mid));
    diffuseColor.rgb=mix(far,mix(c*tt,pc,pale)*(.86+.28*k)*e,near);
  } else if(sdS<29.5&&sdS>28.5){                        // 29 polished granite: mineral specks close up, else even. It mirrors the sky a little (see |shape-skin below: low roughness, shine cut like the paint)
    float a=1.-smoothstep(.002,.011,sdF), b=1.-smoothstep(.012,.06,sdF); diffuseColor.rgb=c*(1.+a*.62*(sdH(floor(sdT*170.))-.5)+b*.20*sdN(sdT*31.)+.05*sdN(sdT*.55));
  } else if(sdS<32.5&&sdS>31.5){                        // 32 large smooth limestone blocks, 1.2 x 0.6 m in running bond, almost one tone, thin shadow joints (360 Condominiums, foot)
    vec2 u=sdT/vec2(1.2,.6); u.x+=mod(floor(u.y),2.)*.5; float near=1.-smoothstep(.05,.22,sdF), h=sdH(floor(u)), m=max(sdE(u.x,.008,clamp(sdF*.5,.002,.3)),sdE(u.y,.016,clamp(sdF,.003,.3)));
    diffuseColor.rgb=c*(1.+.06*sdN(sdT*vec2(.3,.45))+near*(.08*h-.04+.05*sdN(sdT*vec2(3.,5.))))*(1.-.36*m*near)*foot;
  } else if(sdS<35.5&&sdS>34.5){                        // 35 light or painted brick: calmer than skin 1, which reads as spotted stone on a pale paint. The paler the paint, the quieter the bricks; from far the courses stay as a fine level grain, so the wall never turns into plaster
    vec2 u=sdT/vec2(.213,.0677); u.x+=mod(floor(u.y),2.)*.5; vec2 w=clamp(sdF*.6/vec2(.213,.0677),vec2(.002),vec2(.4)); float near=1.-smoothstep(.013,.05,sdF), l=smoothstep(.14,.46,dot(c,vec3(.3,.6,.1))), a=mix(.80,.34,l);
    float m=max(sdE(u.y,.075,w.y),.7*sdE(u.x,.024,w.x)); vec3 mo=mix(mix(c,vec3(.36,.33,.29),.42),c*.74,l), b=c*(1.-.13*a+.26*a*sdH(floor(u)));
    vec3 far=mix(c,mo,.15)*(1.+a*(sdG(sdT,sdF)*vec3(1.1,1.2,1.3)+.20*sdN(sdT*vec2(1.7,8.3))*(1.-smoothstep(.05,.17,sdF)))+.05*sdN(sdT*vec2(.9,.6)));
    diffuseColor.rgb=mix(far,mix(b,mo,m*.85),near)*foot;
  } else if(sdS<34.5&&sdS>33.5){                        // 34 mown lawn: wide soft patches from far, clumps from near, blades at your feet, a little dry here and there (always read from above, so slopes do not stretch it)
    vec2 g=sdP.xz; float k0=1.-smoothstep(.10,.50,sdF), k1=1.-smoothstep(.022,.10,sdF), k2=1.-smoothstep(.004,.018,sdF);
    float a=sdN(g*.19)+.55*sdN(g*.71+3.), b=k0*sdN(g*2.7), t=k1*sdN(g*vec2(9.,11.)+2.2*sdN(g*3.1)), e=k2*(sdH(floor(g*vec2(96.,71.)+3.*sdN(g*14.)))-.5);
    vec3 q=c*(1.+.24*a+.24*b+.42*t+.6*e); diffuseColor.rgb=mix(q,q*vec3(1.34,1.12,.78),.55*smoothstep(.02,.42,a+.6*b+.3*t));
  } else if(sdS<28.5&&sdS>27.5){                        // 28 rubble: flat pieces of limestone of every shape laid like crazy paving on the wall, joints a little darker (Orange Tree, 1977)
    float k=1.-smoothstep(.06,.24,sdF); vec3 far=c*.90*(1.+.10*sdN(sdT*.9)+.14*sdN(sdT*2.7)*(1.-smoothstep(.10,.45,sdF)));
    if(k>0.){ vec2 u=sdT/vec2(.41,.27)+.45*vec2(sdN(sdT*2.1),sdN(sdT*2.1+9.)), i=floor(u), f=fract(u), g=vec2(0.), n=vec2(0.); float a=9., b=9.;
      for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec2 o=vec2(float(x),float(y)), r=o+.06+.88*vec2(sdH(i+o),sdH(i+o+19.))-f; float d=dot(r,r); if(d<a){a=d;g=o;n=r;} }
      for(int y=-2;y<=2;y++)for(int x=-2;x<=2;x++){ vec2 o=g+vec2(float(x),float(y)), r=o+.06+.88*vec2(sdH(i+o),sdH(i+o+19.))-f, w=r-n; if(dot(w,w)>1e-4)b=min(b,dot(.5*(n+r),normalize(w))); }
      float h=sdH(i+g+3.), t=sdH(i+g+11.), l=clamp(sdF*2.6,.012,.3), m=1.-smoothstep(.016,.016+l,b), e=smoothstep(.02,.16,b);
      vec3 q=c*(.88+.22*h)*mix(vec3(1.05,1.,.92),vec3(.94,.98,1.03),t)*(.90+.12*e+.16*sdN(sdT*6.)+.12*sdN(sdT*21.)*(1.-smoothstep(.01,.05,sdF)));
      far=mix(far,mix(q,c*vec3(.75,.69,.61),m*(1.-.5*smoothstep(.05,.2,sdF))),k); }
    diffuseColor.rgb=far*foot;
  } else if(sdS>9.5) { diffuseColor.rgb=c; }            // 10 painted or stained: the plain colour, no bricks
}
`
const ONE = new URLSearchParams(globalThis.location?.search ?? '').get('oneform') !== '0' && new URLSearchParams(globalThis.location?.search ?? '').get('opus') === '1'   // one program for all glass, one for all walls: values, not words (?oneform=0 = before)
const lit = '(1.-smoothstep(.03,.62,v2NightRadiance))'
const red = new URLSearchParams(globalThis.location?.search ?? '').get('signred') !== '0'
function chain(m, key, fn) { const prev = m.onBeforeCompile, k = m.customProgramCacheKey.bind(m); m.onBeforeCompile = (s, r) => { prev && prev.call(m, s, r); fn(s) }; m.customProgramCacheKey = () => k() + key; m.needsUpdate = true }
const never = (o) => Object.defineProperty(o, 'castShadow', {get: () => false, set() {}, configurable: true})   // a pane or a light throws no shadow

// STRIPS (Dec 25): stone fins, posts and frames that are thinner than a dot far away made moving bands (the Bush building). A face that opus-proof/strips/mark.mjs marked
// (_finish + 100) keeps at least DOTS dots of the screen, and gets darker in the same measure, on the finished colour (as the card's own edge smoothing does): as bright as before, but steady. The tens of the mark tell how much of the wall the strips cover and how deep they are. Near the camera nothing changes. ?strips=0 = before
const SQ = new URLSearchParams(globalThis.location?.search ?? ''), STRIPS = SQ.get('strips') !== '0', sn = (k, d) => { const v = parseFloat(SQ.get(k)); return Number.isFinite(v) ? v : d }
const DOTS = {value: 1}, BACK = {value: sn('stripback', .30)}, dots = () => { DOTS.value = innerHeight * Math.min(devicePixelRatio || 1, 2) / 2 }; let heard = false
let lid = null
// closed: whatever code later wants to add to "every material" (wall finish, sky shade, roofs ...) finds nothing to change here
function lidOf(THREE) { const m = new THREE.MeshBasicMaterial({colorWrite: false, side: THREE.FrontSide}), none = () => {}, key = () => 'cap'; m.name = 'cap'; return Object.defineProperties(m, {onBeforeCompile: {get: () => none, set() {}}, customProgramCacheKey: {get: () => key, set() {}}}) }
// The flat roofs of a model get the roof sheet (skin 36, 37) while it is read: pieces of 25 square metres or more, 3.6 m wide and over 3.2 m up, grey or white, that have no other pattern.
// The seams run the long way of the piece, along the walls of its outline `foot`; whole degrees travel as hundredths of the skin number (light.js keeps those). ?roofsheet=0 = plain as before
const list_ = (a) => { const il = a.isInterleavedBufferAttribute, v = il ? a.data.array : a.array; return [v, il ? a.data.stride : a.itemSize, il ? a.offset : 0, a.normalized ? 1 / ({1: v instanceof Int8Array ? 127 : 255, 2: v instanceof Int16Array ? 32767 : 65535}[v.BYTES_PER_ELEMENT] || 1) : 1] }
export function* roofSheets(obj, foot, THREE, id = '') {
  if (obj.userData.sheeted || !ONE || SQ.get('roofsheet') === '0' || !foot?.length || /garage|parking|stadium|bridge/.test(id)) return      // (their flat pieces are decks)
  const turn = new Float32Array(90); foot.forEach((p, i) => { const q = foot[(i + 1) % foot.length], x = q[0] - p[0], z = q[1] - p[1]; turn[Math.round(Math.atan2(z, x) * 180 / Math.PI + 360) % 90] += Math.hypot(x, z) })
  let deg = 0, most = 0; for (let i = 0; i < 90; i++) { const s = turn[(i + 89) % 90] * .6 + turn[i] + turn[(i + 1) % 90] * .6; if (s > most) { most = s; deg = i } }
  const cs = Math.cos(deg * Math.PI / 180), sn = Math.sin(deg * Math.PI / 180); obj.updateMatrixWorld(true)
  const list = []; obj.traverse((o) => { if (o.isMesh && o.material.name === 'opaque' && o.geometry.index) list.push(o) })
  for (const o of list) {
    const g = o.geometry, ix = g.index.array, { position, normal, color, _skin } = g.attributes, n = position.count, e = o.matrixWorld.elements; if (!normal || !color) continue
    const [N, nw, n0, nk] = list_(normal), [P, pw, p0, pk] = list_(position), [C, cw, c0] = list_(color), [S, sw, s0] = _skin ? list_(_skin) : [], up = .97 / nk; let root = null, X, Z
    for (let i = 0, a = n0 + 1; i < n; i++, a += nw) { if (N[a] < up) continue; const s = S ? S[s0 + i * sw] : 0; if (s && s !== 8 && s !== 10) continue
      const q = p0 + i * pw, x = P[q] * pk, y = P[q + 1] * pk, z = P[q + 2] * pk; if (e[1] * x + e[5] * y + e[9] * z + e[13] < 3.2) continue
      const c = c0 + i * cw, r = C[c], v = C[c + 1], b = C[c + 2], hi = Math.max(r, v, b); if (hi - Math.min(r, v, b) > .25 * hi) continue
      if (!root) { root = new Int32Array(n).fill(-1); X = new Float32Array(n); Z = new Float32Array(n) }
      root[i] = i; X[i] = e[0] * x + e[4] * y + e[8] * z + e[12]; Z[i] = e[2] * x + e[6] * y + e[10] * z + e[14] }
    yield; if (!root) continue
    const find = (i) => { while (root[i] !== i) i = root[i] = root[root[i]]; return i }, bad = [], flat = []
    for (let i = 0; i < ix.length; i += 3) { const a = ix[i], b = ix[i + 1], c = ix[i + 2], k = (root[a] >= 0) + (root[b] >= 0) + (root[c] >= 0); if (!k) continue
      if (k < 3) { for (const v of [a, b, c]) if (root[v] >= 0) bad.push(v); continue } flat.push(a, b, c); const r = find(a); root[find(b)] = r; root[find(c)] = r }      // (a piece that also touches a wall or a slope is no flat roof)
    yield; const piece = new Map(); for (let i = 0; i < flat.length; i += 3) { const a = flat[i], b = flat[i + 1], c = flat[i + 2], r = find(a); let p = piece.get(r); if (!p) piece.set(r, p = [0, Infinity, -Infinity, Infinity, -Infinity])
      p[0] += Math.abs((X[b] - X[a]) * (Z[c] - Z[a]) - (X[c] - X[a]) * (Z[b] - Z[a])) / 2; for (let k = 0; k < 3; k++) { const v = flat[i + k], u = X[v] * cs + Z[v] * sn, w = Z[v] * cs - X[v] * sn; if (u < p[1]) p[1] = u; if (u > p[2]) p[2] = u; if (w < p[3]) p[3] = w; if (w > p[4]) p[4] = w } }
    for (const v of bad) piece.delete(find(v)); let A = null
    for (const v of flat) { const p = piece.get(find(v)); if (!p || p[0] < 25 || Math.min(p[2] - p[1], p[4] - p[3]) < 3.6) continue; if (!A) { A = new Float32Array(n); if (S) for (let j = 0; j < n; j++) A[j] = S[s0 + j * sw] } A[v] = (p[2] - p[1] >= p[4] - p[3] ? 36 : 37) + deg / 100 }
    if (A) g.setAttribute('_skin', new THREE.BufferAttribute(A, 1)); yield } }
export function dressShape(obj, THREE, id) {
  let pit = false; obj.traverse((o) => { if (o.isMesh && o.material.name === 'cap') pit = true })
  if (pit && SQ.get('pits') === '0') { const L = []; obj.traverse((o) => { if (o.isMesh) L.push(o) }); for (const o of L) o.visible = false; return }
  poolsOf(obj, THREE, id)                                                          // swimming pools get their water (?poolwater=0: flat blue paint)
  const rooms = globalThis.__hours?.shopRooms?.(obj, THREE, id) ?? null            // after sunset: shop glass and lamps for modelled rooms (hours.js); by day null, nothing changes
  const late = !!globalThis.__hours?.windows?.(), kindOf = (s, x, y, z) => { s.uniforms.v2Kind = {value: new THREE.Vector3(x, y, z)} }   // (after sunset every pane and every painted part has the same text, shop or not, and gets its own numbers: hours.js v2Kind)
  obj.traverse((o) => {
    if (!o.isMesh) return
    const m = o.material, g = o.geometry
    // an opening in the flat ground (Waller Creek; ?pits=0 = the flat ground again): the model's own parts are drawn first, then this lid without colour, then the ground.
    // Where the lid lies the ground is "behind" it, so it is not painted there and the bed below stays in the picture. No ground shader knows of it, and no model = no hole.
    if (pit) { if (m.name === 'cap') { never(o); o.receiveShadow = false; o.renderOrder = -2; o.name = 'cap'; o.material = lid ||= lidOf(THREE); m.dispose(); return } o.renderOrder = -3 }
    if (m.name === 'glow') {
      never(o)
      chain(m, '|shape-glow' + red, (s) => {
        s.vertexShader = 'attribute vec4 _light;\nvarying vec4 vLit;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvLit=_light;')
        s.fragmentShader = 'varying vec4 vLit;\n' + s.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n totalEmissiveRadiance+=vLit.rgb*mix(vLit.a,1.,${lit})*v2NightRadiance*${red ? 'mix(glCut,1.,'+lit+')' : '1.'};`)
        // Lit signs by day: they had no shine cut and no paint curve (walls have both), so red letters came out pink. White faces (base .2) stay as they are. ?signred=0 = before Dec 22, 09:45.
        if (red) s.fragmentShader = s.fragmentShader.replace('#include <roughnessmap_fragment>', 'float glCut=pow(clamp(dot(diffuseColor.rgb,vec3(.2126,.7152,.0722))/.2,.03,1.),.3); diffuseColor.rgb*=glCut;\n#include <roughnessmap_fragment>')
          .replace('#include <aomap_fragment>', 'reflectedLight.directSpecular*=.3; reflectedLight.indirectSpecular*=.3;\n#include <aomap_fragment>')
      })
    } else if (/^glass/.test(m.name)) {
      // "calm" in the spec (0..1): a true mirror wall. The city's glass gives every pane its own room brightness (+-40 %); on a mirror
      // that is the tint of the reflection itself and the wall turns into patchwork. The tilt and bow of the panes stay.
      if (ONE) { const calm = {value: +m.userData.calm || 0}, coated = {value: m.name === 'glass_mirror' ? 1 : 0}
        chain(m, '|shape-calm', (s) => { s.uniforms.shCalm = calm; s.uniforms.shCoat = coated; s.fragmentShader = '#define SH_MIRROR\nuniform float shCalm, shCoat;\n' + s.fragmentShader.replace('#include <normal_fragment_maps>', 'vec3 shTint=diffuseColor.rgb;\n#include <normal_fragment_maps>')
          .replace('#include <lights_physical_fragment>', 'diffuseColor.rgb=mix(diffuseColor.rgb,shTint,shCalm);\n#include <lights_physical_fragment>') })
      } else if (m.userData.calm) chain(m, '|shape-calm' + m.userData.calm, (s) => { s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_maps>', 'vec3 shTint=diffuseColor.rgb;\n#include <normal_fragment_maps>')
        .replace('#include <lights_physical_fragment>', `diffuseColor.rgb=mix(diffuseColor.rgb,shTint,${(+m.userData.calm).toFixed(3)});\n#include <lights_physical_fragment>`) })
      // Glass seen from far (the city's own street reflections stop at about 300 m): it is not paint. Above the eye it mirrors
      // blue sky, below the eye the darker city. Close up nothing changes. ?farglass=0 = off
      // ?glassd= the share of paint light (diffuse) that far glass keeps. ?glassm=0 = the look before Dec 22, 09:00. The far mirror is less blue and shows the lit city below the eye (the sky map is almost black there, so without it the pane shows only its paint light: pale candy blue)
      const gq = new URLSearchParams(location.search), gdq = parseFloat(gq.get('glassd')), gm = gq.get('glassm') !== '0', gd = gdq >= 0 && gdq <= 1 ? gdq : gm ? .15 : .38
      // After sunset the sky that is mirrored here (scene.environment) is 10 to 50 times darker than the sky one sees, and the towers stood there like black concrete. In evening photographs
      // their glass is a little darker than the sky behind it, and bluer at the top than near the street. ?nglass= its strength, 0 = off; by day nothing changes
      const nk = (parseFloat(gq.get('nglass') ?? .18) || 0) * hour.night, nd = Math.min(1, Math.max(0, (hour.el + 14) / 8))   // nd: 1 = just after sunset (a softer sky), 0 = full night
      const [nc, nz] = [[.035, .19, .80, .07, .26, .76], [.012, .15, .80, .04, .21, .76]].map((c) => [0, 1, 2].map((i) => (c[i] + (c[i + 3] - c[i]) * nd).toFixed(3)).join())   // the sky low over the land, the sky high up
      if (gq.get('farglass') !== '0') chain(m, '|shape-farglass' + (ONE ? '1' : m.name === 'glass_mirror' ? 'm' : '') + (gm ? 'c' : '') + gd + (nk > .01 ? 'n' + nk.toFixed(3) + nc : ''), (s) => {
        const coat = ONE ? 'mix(vec3(.20,.225,.25)+diffuseColor.rgb*.9,diffuseColor.rgb*1.5,shCoat)' : m.name === 'glass_mirror' ? 'diffuseColor.rgb*1.5' : 'vec3(.20,.225,.25)+diffuseColor.rgb*.9'
        s.fragmentShader = s.fragmentShader.replace('#include <aomap_fragment>', `${gm ? '#include <aomap_fragment>' : ''}
#if defined(USE_ENVMAP) && defined(ENVMAP_TYPE_CUBE_UV)
  { vec3 fgV=(vec4(vViewPosition,0.)*viewMatrix).xyz; float fgFar=smoothstep(${nk > .01 ? '4.,40.' : gm ? '35.,150.' : '70.,260.'},length(fgV)); fgV=normalize(fgV);
    vec3 fgN=normalize((vec4(normal,0.)*viewMatrix).xyz), fgR=reflect(-fgV,fgN); float fgUp=smoothstep(-.20,.16,fgR.y), fgF=pow(1.-saturate(dot(fgV,fgN)),4.);
    fgFar*=1.-smoothstep(.5,.9,abs(fgN.y)); vec3 fgK=${coat};
${gm ? `    fgK=mix(fgK,vec3(dot(fgK,vec3(.2126,.7152,.0722))),.35)*(1.+fgF*.8);
    vec3 fgS=mix(irradiance*RECIPROCAL_PI*vec3(.068,.067,.063),radiance*vec3(.50,.55,.61),fgUp)*fgK;` : `    vec3 fgS=radiance*fgK*mix(vec3(.20,.235,.27),vec3(.60,.75,.94),fgUp)*(1.+fgF*.8);`}
${nk > .01 ? `    { float nY=cameraPosition.y-fgV.y*length(vViewPosition); fgS+=mix(vec3(${nc}),vec3(${nz}),saturate(fgR.y*2.2))*(${nk.toFixed(3)}*mix(.28,1.,smoothstep(-.55,.15,fgR.y))*mix(.30,1.,smoothstep(8.,95.,nY))*(1.+fgF*.8))*v2NightRadiance; } ` : ''}    reflectedLight.indirectSpecular=mix(reflectedLight.indirectSpecular,fgS,fgFar);
    reflectedLight.directDiffuse*=1.-${(1 - gd).toFixed(3)}*fgFar; reflectedLight.indirectDiffuse*=1.-${(1 - gd).toFixed(3)}*fgFar; }
#endif
${gm ? '' : '#include <aomap_fragment>'}`)
      })
    } else if (m.name === 'pane') {
      never(o)
      m.transparent = true; m.depthWrite = false; m.premultipliedAlpha = true; m.roughness = .06; m.metalness = 0; m.side = THREE.DoubleSide
      chain(m, '|shape-pane', (s) => { s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `
  { float f=pow(1.-saturate(dot(geometryNormal,geometryViewDir)),4.); diffuseColor.a=mix(.20,.80,f); vec3 shine=totalSpecular*2.2; outgoingLight=vec3(.018,.026,.028)*v2NightRadiance+shine/diffuseColor.a; }
  #include <opaque_fragment>`) })
      // night, and no lamps in the modelled room: the pane shows the lit shop of hours.js (v2shop), as the city's own shop glass does
      if (late) chain(m, '|shape-shop', (s) => { kindOf(s, rooms?.pane ? rooms.kind : 0, 0, 0); s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `
  { vec3 q=cameraPosition-(vec4(vViewPosition,0.)*viewMatrix).xyz, n=normalize((vec4(normal,0.)*viewMatrix).xyz); float px=max(length(dFdx(q)),length(dFdy(q)));
    if(v2Kind.x>.5&&q.y<4.6&&abs(n.y)<.5){ outgoingLight=v2shop(q,n,normalize(q-cameraPosition),px,v2Kind.x>1.5?2.:0.)*v2NightRadiance+totalSpecular; diffuseColor.a=1.; } }
  #include <opaque_fragment>`) })
    } else if (m.name === 'opaque') {
      // The builders give true paint colours (white wall .6). This city's sun and camera are set for Astra's paint, which is 2 to 4 times darker (his cream trim .22, ours .58), so true colours burned out.
      // One place turns true paint into this city's paint: ?paint= is the share of the colour that stays, ?shapesun= the share of the sun.
      // The shine must be cut by the same share. Without that the glare on a dull wall was 3 times too strong for its paint: red walls came out pink, gold brick brown, black grey. ?shapeshine=1 = before. Smooth metal keeps its shine.
      const q = new URLSearchParams(location.search), num = (k, d) => { const v = parseFloat(q.get(k)); return (v > 0 && v <= 1 ? v : d).toFixed(3) }, paint = num('paint', .30), sun = num('shapesun', 1), shine = num('shapeshine', +paint), curve = num('paintcurve', .3), knee = num('whiteknee', .35), least = q.get('paintfloor') === '0' ? '0.' : '.0075'
      // ?paintcurve=.001 = before. It keeps brick, clay and dark roofs apart from white in full sun: the camera pushes every middle colour up to near white (opus-proof/sim.py). White (.6) stays as it is.
      // (Dec 28) By day white loses a third (above .10 only a part of the paint counts), or walls and roofs in the sun burn to one flat white; and nothing is blacker than dark metal (.0075), or roof machines are black holes. ?whiteknee=1, ?paintfloor=0 = before
      chain(m, `|shape-paint${paint}-${sun}-${shine}-${curve}-${knee}-${least}`, (s) => { s.fragmentShader = s.fragmentShader.replace('#include <roughnessmap_fragment>', `diffuseColor.rgb*=${paint}*pow(clamp(dot(diffuseColor.rgb,vec3(.2126,.7152,.0722))/.6,.03,1.2),${curve});
{ float day=1.-${lit}, wl=dot(diffuseColor.rgb,vec3(.2126,.7152,.0722)); if(wl>.10)diffuseColor.rgb*=mix(1.,(.10+(wl-.10)*${knee})/wl,day); diffuseColor.rgb+=max(0.,${least}*day-max(diffuseColor.r,max(diffuseColor.g,diffuseColor.b))); }
#include <roughnessmap_fragment>`).replace('#include <aomap_fragment>', `reflectedLight.directDiffuse*=${sun};
  { float dull=mix(1.,${shine},smoothstep(.25,.6,roughnessFactor)); reflectedLight.directSpecular*=dull; reflectedLight.indirectSpecular*=dull; }
#include <aomap_fragment>`) })
      // skin 33 = globes and lanterns of lamps (tools/lampskin.py marks them): by day milky paint, after sunset they are lit, warm white (a blue one stays blue). ?lampglow=0 = dark as before
      const lamps = new URLSearchParams(location.search).get('lampglow') !== '0'
      if (ONE || g.attributes._skin) chain(m, '|shape-skin' + (lamps ? 'L' : ''), (s) => {
        s.vertexShader = 'attribute float _skin;\nflat varying float vSkin;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvSkin=_skin;')
        s.fragmentShader = noise + 'flat varying float vSkin;\n' + s.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n' + skins)
          .replace('#include <roughnessmap_fragment>', 'diffuseColor.rgb*=sdRoof;\n#include <roughnessmap_fragment>')
          .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nif(vSkin>28.5&&vSkin<29.5)roughnessFactor=.13;')
          .replace('#include <aomap_fragment>', 'if(vSkin>28.5&&vSkin<29.5){reflectedLight.directSpecular*=.4;reflectedLight.indirectSpecular*=.4;}\n#include <aomap_fragment>')
        if (lamps) s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
if(vSkin>32.5&&vSkin<33.5){ vec3 lk=vColor.rgb/max(vColor.r,max(vColor.g,vColor.b)); totalEmissiveRadiance+=(lk.b>lk.r*1.6?lk:lk*vec3(1.,.80,.50))*${lit}*v2NightRadiance; }`)
      })
      if (STRIPS && ONE && !heard) { heard = true; dots(); addEventListener('resize', dots) }
      if (STRIPS && ONE) chain(m, '|shape-strips', (s) => { s.uniforms.shDots = DOTS; s.uniforms.shBack = BACK
        s.vertexShader = 'uniform float shDots, shBack;\nflat varying vec3 vStrip;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
vStrip=vec3(1.);
#ifdef position
if(_finish>99.5){ float kind=floor((_finish-99.5)*.1), full=floor(kind/3.); vec3 p0=qAt(0).xyz, u=qAt(1).xyz-p0, v=qAt(2).xyz-p0; bool first=dot(u,u)<dot(v,v); vec3 w=first?u:v; int k=int(qK); float side=(first?(k&1)==1:k>1)?.5:-.5;
  vec4 m=modelViewMatrix*vec4(transformed,1.), q=modelViewMatrix*vec4(w,0.), n=modelViewMatrix*vec4(cross(u,v),0.); float z=max(-m.z,.1), high=shDots; vec2 e=abs(q.xy+m.xy*(q.z/z))*projectionMatrix[1][1]/z*high; float wide=max(max(e.x,e.y),.001), grow=clamp(mix(${sn('stripdots', 2).toFixed(2)},1.25,smoothstep(.6,1.25,wide))/wide,1.,24.); transformed+=w*side*(grow-1.);
  float slant=abs(dot(m.xyz,q.xyz))*length(n.xyz)/max(abs(dot(m.xyz,n.xyz))*length(q.xyz),1e-9), flank=clamp((kind-3.*full)*.3*slant,0.,1.);
  float own=max(1./grow,full>3.5?.5:full*.1+.05), all=own+(1.-own)*flank; if(grow>1.001){ vStrip=vec3(mix(mix(shBack,.6,flank),1.,own),all,(own+(1.-own)*flank*.6)/all); if(kind-3.*full>1.5)vStrip=vec3(vStrip.x,1.,vStrip.x); } }
#endif`)
        s.fragmentShader = 'flat varying vec3 vStrip;\n' + s.fragmentShader.replace('#include <colorspace_fragment>', '#include <colorspace_fragment>\ngl_FragColor.rgb*=vStrip.x;'); m.userData.strips = true })
      // night, shop buildings: painted boards, letters and awnings (skin 10) between 2.4 and 6 m have sign lamps: vivid colours and white letters shine in their own colour, plain trim does not
      if (late && (ONE || g.attributes._skin)) chain(m, '|shape-signs', (s) => { kindOf(s, 0, ...(rooms?.kind !== 1 ? [0, 0] : rooms.pane ? [2.2, 2.7] : [2.9, 3.2])); s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
  if(v2Kind.y>0.&&vSkin>9.5&&vSkin<10.5){ float y=cameraPosition.y-(vec4(vViewPosition,0.)*viewMatrix).y, a=max(vColor.r,max(vColor.g,vColor.b)), b=min(vColor.r,min(vColor.g,vColor.b)), w=max(smoothstep(.45,.75,(a-b)/max(a,.02))*smoothstep(.05,.16,a),smoothstep(.56,.66,b));
    totalEmissiveRadiance+=vColor.rgb*(w*.75*smoothstep(v2Kind.y,v2Kind.z,y)*(1.-smoothstep(5.3,6.4,y))*${lit}*v2NightRadiance); }`) })
      const L = rooms?.lamps.length ? [...(m.userData.lamps || []), ...rooms.lamps].slice(0, LAMPS) : m.userData.lamps
      if (ONE || L && L.length) {
        const at = Array.from({length: LAMPS}, (_, i) => new THREE.Vector4(...(L && L[i] ? [L[i][0], L[i][1], L[i][2], L[i][3]] : [0, -999, 0, 1]))), rgb = Array.from({length: LAMPS}, (_, i) => new THREE.Vector3(...(L && L[i] ? L[i].slice(4, 7) : [0, 0, 0]))), n = {value: Math.min(LAMPS, L ? L.length : 0)}
        chain(m, '|shape-lamps', (s) => {
          s.uniforms.sdAt = {value: at}; s.uniforms.sdRgb = {value: rgb}; s.uniforms.sdCount = n
          s.fragmentShader = `uniform vec4 sdAt[${LAMPS}];\nuniform vec3 sdRgb[${LAMPS}];\nuniform int sdCount;\n` + s.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
  { float on=${lit}; if(on>.002){ vec3 p=cameraPosition-(vec4(vViewPosition,0.)*viewMatrix).xyz, n=normalize((vec4(normal,0.)*viewMatrix).xyz), e=vec3(0.);
    for(int i=0;i<${LAMPS};i++){ if(i>=sdCount)break; vec3 v=sdAt[i].xyz-p; float r=sdAt[i].w, d2=dot(v,v); if(d2>r*r*9.)continue; float d=sqrt(d2), w=max(0.,dot(n,v/max(d,.001))*.8+.2); float q=d/(3.*r); e+=sdRgb[i]*w/(1.+3.*d2/(r*r))*(1.-q*q)*(1.-q*q); }
    totalEmissiveRadiance+=e*(diffuseColor.rgb*.85+.10)*on*v2NightRadiance; } }`)
        })
      }
    }
  })
}
