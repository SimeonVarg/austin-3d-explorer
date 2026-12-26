// The Drag and campus precincts. Static, illustrative street activity from a
// library of anonymous Blender poses. No coordinates of real people are used.
import { bring } from './opus/again.js';   // (a part that did not arrive is asked for again: without it nobody walked for the whole visit)
function poses(buffer,portrait=false) {
  const dv=new DataView(buffer), catalog=[];
  if(dv.getUint32(0)!==(portrait?0x55545032:0x55545031) || dv.getUint32(4,true)!==32)throw Error('model header');
  let seek=8;
  for(let i=0;i<32;i++) {
    const n=dv.getUint16(seek,true), k=dv.getUint16(seek+2,true);
    seek+=4;
    if(!n || !k || n>(portrait?9500:3000) || k>(portrait?55000:12000) || k%3)throw Error('model layout');
    const v=new Int16Array(buffer,seek,5*n),b=new Int8Array(buffer,seek,10*n);
    seek+=n*10;
    const indices=new Uint16Array(buffer,seek,k);
    seek+=2*k;
    const ao=portrait?new Uint8Array(buffer,seek,n):null;
    if(portrait)seek+=n+(n%2);
    catalog.push({n,k,v,b,indices,ao});
  }
  if(seek!==buffer.byteLength)throw Error('model length');
  return catalog;
}
const fabrics=[
  'a56242 784631 583423 b87954 e6ad80 c5835a 945538 97573d d2906a f1ba96',
  '281a16 170f0e 503326 94623b 311e14 150f0d 362722 191212 5f3d27 2b211c',
  'b24d17 c76128 c75b18 eee9dc 35394a a43639 232329 315976 3f6870 616e46 212f43 873747 85402c e2e6ec 253344 bbd5df f5f0de 424644 754662',
  '22354b 365169 20222c 343342 a2967c 42494b 222326 596680 53544b 476c8f',
  'e7e6dc d9dbdc b4b2a6 464449',
  '1e2b35 23374c 593331 785336 2e3037 31545c 272a28 343646 444843',
  'ecdecb ebe9d8 d69755 f1eaea 446575',
  '20242d e0dacb 2a282c f6efe5 c5623a 696969 393e48 a2a4a1',
  'c8cbd3 e2dede eee8e1 33302d',
  '1e2020 232125',
  '526572 393638 757a68 527579 94412a',
  '2f3033 463e33 383433 1d2023 3d4151',
].map(row=>row.split(' ').map(hex=>[0,2,4].map(i=>{
  const x=parseInt(hex.slice(i,i+2),16)/255;
  return Math.round(144*(x<.04045?x/12.92:((x+.055)/1.055)**2.4));
})));
function colours(seed) {
  const pal=fabrics.map(list=>{
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    return list[Math.floor(list.length*seed/4294967296)];
  });
  const mix=(a,b,t)=>a.map((v,i)=>Math.max(0,Math.min(165,v+(b[i]-v)*t)));
  const [skin,hair,shirt]=pal;
  pal.push(
    skin.map((x,i)=>x*[.79,.43,.46][i]),mix(skin,hair,.81),[91,86,77],[6,4,3],
    mix(skin,hair,.36),mix(skin,hair,.63),mix(hair,[11,8,5],.29),[101,73,38],mix(shirt,[1,1,2],.32));
  return pal;
}
function build(T,library,batch,material,portraits) {
  let n=0,k=0;
  for(const row of batch.rows){const q=(row.close?portraits:library)[row[3]];n+=q.n;k+=q.k;}
  const idx=n>65535?new Uint32Array(k):new Uint16Array(k);
  const xyz=new Float32Array(n*3),norm=new Int8Array(n*3),rgb=new Uint8Array(n*3);
  n=k=0;
  for(const row of batch.rows) {
    const [x,z,angle,id,h,seed,y]=row;
    const {v,b,indices,ao,n:total}=(row.close?portraits:library)[id],colors=colours(seed);
    // Local Blender +Y is world -Z. Headings count from +X toward south.
    const cs=Math.cos(angle),sn=Math.sin(angle),R=h*.0001;
    for(let i=0;i<total;i++){
      const j=(n+i)*3,u=5*i,w=10*i;
      xyz[j]=x-batch.x+R*(-sn*v[u]-cs*v[u+2]);
      xyz[j+1]=y+R*v[u+1];
      xyz[j+2]=z-batch.z+R*(cs*v[u]-sn*v[u+2]);
      norm[j]=Math.round(-sn*b[w+6]-cs*b[w+8]);norm[j+1]=b[w+7];norm[j+2]=Math.round(cs*b[w+6]-sn*b[w+8]);
      const c=colors[b[w+9]];
      const l=ao?ao[i]/255:1;
      rgb[j]=Math.round(c[0]*l);rgb[j+1]=Math.round(c[1]*l);rgb[j+2]=Math.round(c[2]*l);
    }
    for(let i=0;i<indices.length;i++)idx[k++]=n+indices[i];
    n+=total;
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.BufferAttribute(xyz,3));
  g.setAttribute('normal',new T.BufferAttribute(norm,3,true));
  g.setAttribute('color',new T.BufferAttribute(rgb,3,true));
  g.setIndex(new T.BufferAttribute(idx,1));g.computeBoundingSphere();
  const mesh=new T.Mesh(g,material);
  mesh.name='Campus street activity';
  mesh.position.set(batch.x,0,batch.z);mesh.castShadow=mesh.receiveShadow=true;
  mesh.matrixAutoUpdate=false;mesh.updateMatrix();
  return mesh;
}
// Local contact under a pair of shoes. Cast shadows still come from the city sun.
function contacts(T,cell,material,library) {
  const pos=[],uv=[],idx=[];
  for(const [x,z,angle,id,h,seed,y] of cell.rows) {
    const cs=Math.cos(angle),sn=Math.sin(angle),v=library[id].v;
    const feet=[[],[]];
    for(let j=0;j<v.length;j+=5){
      if(v[j+1]<=480)feet[v[j]<0?0:1].push([v[j]*.0001,-v[j+2]*.0001]);
    }
    for(const foot of feet) {
      if(foot.length<3)continue;
      const m=foot.reduce((a,b)=>[a[0]+b[0],a[1]+b[1]],[0,0]),base=pos.length/3;
      for(const [u,w] of [[-1,-1],[-1,1],[1,1],[1,-1]]){
        const left=h*(m[0]/foot.length+u*.22),ahead=h*(m[1]/foot.length+w*.325);
        pos.push(x-cell.x-sn*left+cs*ahead,y+.004,z-cell.z+cs*left+sn*ahead);uv.push(u,w);
      }
      idx.push(base,base+1,base+2,base,base+2,base+3);
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(idx);g.computeBoundingSphere();
  const mesh=new T.Mesh(g,material);mesh.name='Contact';mesh.renderOrder=1.017;
  return mesh;
}
export function installCampus({THREE:T,scene,camera,show,redraw}){
  const group=new T.Group();group.name='Public life';scene.add(group);
  const cells=new Map(),mat=new T.MeshStandardMaterial({vertexColors:true,roughness:.84});
  const contact=new T.ShaderMaterial({
    transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true,
    vertexShader:'varying vec2 offset; void main(){ offset=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader:'varying vec2 offset; void main(){ float q=max(0.,1.-dot(offset,offset)); gl_FragColor=vec4(.042,.029,.021,.48*q*q*q); }'
  });
  const walking=new URLSearchParams(location.search).get('walkers')==='1';
  let walkers=null,walkError=null,all=null,initializing=false;
  async function launch(){
    if(!walking||!portraits||!all||initializing)return;
    initializing=true;
    try{
      const {buildWalkers}=await bring(() => import('./sidewalk-activity.js'), './sidewalk-activity.js');
      const run=await buildWalkers(T,camera,all,portraits,colours);
      for(const cell of cells.values()){
        if(cell.mesh){
          cell.mesh.children[0]?.geometry.dispose();
          cell.mesh.geometry.dispose();
          group.remove(cell.mesh);
          cell.mesh=null;
        }
        cell.rows=cell.rows.filter(row=>!run.remove.has(row.key));
        // A lone walking pose without a safe route becomes a waiting pose.
        for(const row of cell.rows)if(row[3]<8)row[3]+=8;
      }
      for(const [k,c]of cells)if(!c.rows.length)cells.delete(k);
      walkers=run;group.add(walkers.root);previous=null;
      walkers.update(performance.now(),enabled);update();redraw();
    }catch(e){walkError=e.message;console.warn('Walking figures unavailable',e.message);}
  }
  let portraits=null,requested=false,missing=false,close=0;
  const feature=new URLSearchParams(location.search).get('crowd')==='1';
  async function requestPortraits(){
    if(requested || !feature)return;
    requested=true;
    try {
      const file=await fetchAsset(new URL('./north/street-portraits.bin.gz',import.meta.url));
      const bytes=new Response(file.body.pipeThrough(new DecompressionStream('gzip')));
      portraits=poses(await bytes.arrayBuffer(),true);
      previous=null;update();redraw();launch();
    }catch(e){missing=true;console.warn('[people]',e.message);}
  }
  let nearLib=null,library=null,enabled=show,failed=false,active=0,count=0,previous=null;
  function update() {
    if(!library)return;
    group.visible=enabled;
    if(!enabled){active=close=0;previous=null;return;}
    const p=camera.position;
    if(previous&&previous.distanceToSquared(p)<(portraits?4:16))return;
    previous=p.clone();
    let changed=false;active=close=0;
    for(const cell of cells.values()) {
      const d2=(p.x-cell.x)**2+(p.z-cell.z)**2+p.y**2;
      // A 62 m cell can extend 44 m past its centre. Give the near level a
      // generous overlap and keep cells stable when the camera pauses at a boundary.
      const near=d2 < (cell.near ? 129 : 109)**2;
      const alive=d2 < (cell.mesh ? 252 : 220)**2;
      let refresh=false;
      if(near && feature) {
        for(const row of cell.rows) {
          const d=(p.x-row[0])**2+(p.z-row[1])**2+(p.y-row[6]-1)**2;
          if(d<65**2&&!requested)requestPortraits();
          const show=!!portraits && d<(row.close?32:27)**2;
          if(show)close++;
          if(show!==!!row.close){row.close=show;refresh=true;}
        }
      }else if(cell.near) {
        for(const row of cell.rows)row.close=false;
        cell.near=false;
        refresh=true;
      }
      if(cell.mesh && (!alive || near!==cell.near || refresh)){
        group.remove(cell.mesh);
        if(cell.mesh.children.length)cell.mesh.children[0].geometry.dispose();
        cell.mesh.geometry.dispose();
        cell.mesh=null;changed=true;
      }
      if(!alive)continue;
      if(!cell.mesh) {
        cell.near=near;
        cell.mesh=build(T,near?nearLib:library,cell,mat,portraits);
        if(near)cell.mesh.add(contacts(T,cell,contact,nearLib));
        group.add(cell.mesh);changed=true;
      }
      active+=cell.rows.length;
    }
    if(changed)redraw();
  }
  async function fetchAsset(url){
    const r=await fetch(url);if(!r.ok)throw Error('asset '+r.status);return r;
  }
  Promise.all([
    fetchAsset(new URL('./north/students.bin',import.meta.url)).then(r=>r.arrayBuffer()).then(poses),
    fetchAsset(new URL('./north/students-far.bin',import.meta.url)).then(r=>r.arrayBuffer()).then(poses),
    fetchAsset(new URL('./north/campus.json',import.meta.url)).then(r=>r.json())
  ]).then(([lib,far,rows])=>{
    const size=62;
    let serial=0;
    for(const row of rows) {
      row.key=serial++;
      if(row.length!==7 || !row.every(Number.isFinite) || !lib[row[3]])throw Error('placement');
      const x=(Math.floor(row[0]/size)+.5)*size,z=(Math.floor(row[1]/size)+.5)*size;
      const key=x+','+z;
      if(!cells.has(key))cells.set(key,{x,z,rows:[],mesh:null});
      cells.get(key).rows.push(row);
    }
    all=rows;library=far;nearLib=lib;count=rows.length;update();redraw();
    if(walking)requestPortraits();
  }).catch(e=>{failed=true;console.warn('[campus]',e.message);});
  function set(value) {
    if(value!==undefined && enabled!==!!value){enabled=!!value;update();redraw();}
    return {ready:!!library,enabled,failed,count,active,close,requested,missing,portraits:!!portraits,batches:group.children.length};
  }
  return {update,set,step:now=>walkers?.update(now,enabled),walkers:()=>enabled?walkers:null,
    walk:t=>walkers?.state(t)??{ready:false,error:walkError||missing,requested,walking}};
}
