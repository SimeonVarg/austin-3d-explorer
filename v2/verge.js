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
// Central Texas street planting. All placements and heights are carried
// over from the garden meshes, with the prior transit clearances.
let survey;
async function beds(){
 if(!survey)survey=fetch(new URL('./north/prairie.json',import.meta.url)).then(r=>{
  if(!r.ok)throw Error('Missing planting survey');
  return r.json();
 }).catch(e=>{survey=null;throw e});
 return survey;
}
function variety(T,k){
 let seed=(53216+7624*k)>>>0;
 const r=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 const pos=[],nrm=[],colors=[];
 const green=['749356','809654','59753b','628375','7e983e','567a4a','456935'][k];
 const hue=new T.Color('#'+green),tan=new T.Color(0xb89868);
 const at=(a,r,h,w=0)=>new T.Vector3(Math.cos(a)*r-Math.sin(a)*w,h,Math.sin(a)*r+Math.cos(a)*w);
 function tri(a,b,c,ink,g){
   const n=new T.Vector3().subVectors(b,a).cross(new T.Vector3().subVectors(c,a)).normalize();
   for(const v of [a,b,c]){
     pos.push(v.x,v.y,v.z);nrm.push(n.x,n.y,n.z);
     const y=(.26+.74*Math.min(1,v.y+.08))*g;
     colors.push(ink.r*y,ink.g*y,ink.b*y);
   }
 }
 function leaf(a,b,c,d,e,tint,gain){
   tri(a,c,b,tint,gain*.76);tri(b,c,e,tint,gain);
   tri(a,d,c,tint,gain*.93);tri(d,e,c,tint,gain*1.22);
 }
 if(k===1||k===3||k===4||k===6){
  // Narrow, folded grass blades or broader blue-green rosettes.
  const N=k===6?31:k===3?32:k===1?73:56;
  for(let i=0;i<N;i++){
   const t=(i+.5)/N,a=2.399963*i+.18*r(),w=(k===6?.055:k===3?.073:k===1?.021:.036)*(.55+r()*.6);
   const length=(.247+.753*t)*(.814+.186*r()), h=(1-.61*t)*(.83+.2*r());
   const b=at(a,.07+.03*r(),-.017), mid=at(a,length*.49,h*.72);
   const rim=at(a,length*.44,h*.695,w),back=at(a,length*.44,h*.695,-w);
   const tip=at(a+.14*(r()-.5),length,h*(1.-.46*t*(k===3?.38:1.)));
   leaf(b,rim,mid,back,tip,t>.86&&r()<.19?tan:hue,.15+.194*r());
  }
 }else{
  // Woody lower stems with paired sprays and lighter growing tips.
  for(let i=0;i<29;i++){
   const a=2.39996*i+.12*r(), u=(i+.5)/29,R=Math.sqrt(u)*(.61+.28*r()),Y=(1-.43*u)*(.79+.18*r());
   const stem=at(a,.033,-.01),mid=at(a,.414*R,.484*Y),tip=at(a,R,Y),hw=at(a,0,0,.024);
   tri(stem,mid.clone().add(hw),mid.clone().sub(hw),tan,.108);
   tri(mid.clone().add(hw),tip,mid.clone().sub(hw),tan,.19);
   for(let j=0;j<5;j++){
    const start=mid.clone().lerp(tip,.173+j*.191),ang=a+(j%2===0?-1:1)*(.52+r());
    const w=.069+.037*r(),l=.118+r()*.086;
    const end=start.clone().add(at(ang,l,.036+.067*r()));
    const side=at(ang,0,0,w),c=start.clone().lerp(end,.47);c.y+=.024;
    tri(start,c.clone().sub(side),end,hue,.139+.17*r());
    tri(start,end,c.clone().add(side),hue,.165+.184*r());
   }
  }
 }
 const g=new T.BufferGeometry();
 for(const [name,data]of [['position',pos],['normal',nrm],['color',colors]])g.setAttribute(name,new T.Float32BufferAttribute(data,3));
 g.computeBoundingSphere();
 return g;
}
export async function verge(T,obj,def){
 const rows=(await beds())[def.id];
 if(!rows)return;
 const all=new T.Group(),temp=new T.Object3D(),tint=new T.Color();
 all.name='Garden beds';
 const paint=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.821});
 for(let k=0;k<7;k++){
  const items=rows.filter(p=>p[3]===k);if(!items.length)continue;
  const mesh=new T.InstancedMesh(variety(T,k),paint,items.length);
  mesh.name='Street planting '+k;mesh.receiveShadow=mesh.castShadow=true;
  for(let i=0;i<items.length;i++){
   const [x,z,r,,h]=items[i],u=Math.sin(8.74*x-1.28*z)*17624,q=u-Math.floor(u);
   temp.position.set(x,.013,z);temp.rotation.y=q*6.283185;
   temp.scale.set(r,h,r*(.841+.18*q));temp.updateMatrix();
   mesh.setMatrixAt(i,temp.matrix);
   mesh.setColorAt(i,tint.setRGB(.73+.53*q,.84+.36*q,.95-.23*q));
  }
  all.add(mesh);
 }
 for(const c of obj.children)c.visible=false;
 if(def.id==='bed_-1_0')seating(T,all);
 obj.add(all);
}
function seating(T,obj){
 const island=new T.Group();
 island.name='Harry Ransom Center garden';
 island.position.set(-159.21,0,163.44);island.rotation.y=-Math.atan(.08494);
 const [seats,bins]=[[[11.93, 13.4], [13.51, 16.7], [17.57, 20.55], [21.4, 24.65], [24.76, 27.749]], [17.133, 20.986]];
 const mat=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.861});
 const {add,done}=block(T,island,'Edging and seating',mat);
 const cap='a49b82',shadow='736953',trim='ada28c';
 for(const [a,b] of seats){
  add(2.838,3.314,.021,.214,a+.089,b-.089,shadow);
  add(2.775,3.347,.19,.421,a,b,cap);
  add(2.781,3.338,.421,.437,a+.006,b-.006,trim);
  add(2.831,3.311,.015,.068,a+.048,b-.048,'534938');
 }
 const shade=new T.MeshStandardMaterial({color:0x221e1b,roughness:.765});
 const rim=new T.MeshStandardMaterial({color:0x100e0f,roughness:.546,metalness:.233});
 for(const x of bins){
  function cylinder(a,b,h,y,m){
   const c=new T.Mesh(new T.CylinderGeometry(a,b,h,24),m);
   c.position.set(x,y,3.073);c.castShadow=true;c.receiveShadow=true;island.add(c);
  }
  cylinder(.307,.296,.767,.423,shade);
  cylinder(.318,.303,.069,.073,rim);
  cylinder(.329,.312,.084,.794,rim);
  cylinder(.249,.306,.167,.901,rim);
  for(let i=0;i<21;i++){
   const t=2*Math.PI*i/21;
   const a=x+.298*Math.sin(t),b=3.073+.298*Math.cos(t);
   add(b-.022,b+.022,.128,.732,a-.024,a+.024,['7a6651','695644','665b4a'][i%3]);
  }
  add(2.821,2.867,.836,.938,x-.159,x+.159,'1b191a');
  add(2.803,2.884,.937,.963,x-.174,x+.174,'454141');
 }
 done();obj.add(island);
}
