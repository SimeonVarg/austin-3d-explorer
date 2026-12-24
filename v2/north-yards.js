import { planting } from './north-beds.js';
// Extend the near-ground inventory under its surveyed polygons. A late-winter
// aerial supplies the turf mask, and front steps supply the path endpoints.
// Both assets share 500 m cells. Nothing here adds a render pass or a sampler.
const root = new URL('./north/lawns/', import.meta.url).href;
const size=500;
export function frontYards(THREE,scene,refresh) {
  const beds=planting(THREE,scene);
  const cache=new Map(), failed=new Set();
  let index=null;
  const read=async file=>{
    const r=await fetch(root+file);
    if(!r.ok) throw Error('Missing ground cell '+file);
    return r.json();
  };
  read('index.json').then(v=>{index=v; refresh();}).catch(e=>console.warn('[yards]',e));
  function load(k) {
    const map=new Image();
    const shown=fetch(root+k+'.png').then(r=>{if(!r.ok)throw Error('Missing ground cell '+k);return r.blob();}).then(b=>{map.src=URL.createObjectURL(b);return map.decode();}).finally(()=>URL.revokeObjectURL(map.src));
    const c={map,ready:false};
    cache.set(k,c);
    Promise.all([shown,index[k]&1?read(k+'.json'):[],index[k]&2?read(k+'.plants.json'):[]]).then(([,walks,plants])=>{
      c.plants=plants;
      c.walks=walks; c.ready=true; refresh();
    }).catch(e=>{failed.add(k);cache.delete(k);console.warn('[yards]',e);});
  }
  return {
    draw(ctx,x,z,span) {
      if(!index)return;
      const nearby=[], foliage=[];
      for(let i=Math.floor(x/size);i<=Math.floor((x+span)/size);i++){
        for(let j=Math.floor(z/size);j<=Math.floor((z+span)/size);j++){
          const k=i+'_'+j;
          if(!(k in index)||failed.has(k))continue;
          const c=cache.get(k);
          if(!c){load(k);continue;}
          cache.delete(k);cache.set(k,c);
          if(!c.ready)continue;
          ctx.drawImage(c.map,i*size,j*size,size,size);
          nearby.push(...c.walks);foliage.push(...c.plants);
        }
      }
      while(cache.size>18)cache.delete(cache.keys().next().value);
      ctx.save();
      ctx.lineJoin='round';
      for(const [a,b,m,n,u,v,tx,tz,l,r,depth,modern] of nearby) {
        if(a<x-21||a>x+span+21||b<z-21||b>z+span+21)continue;
        // A narrow strip of earth flanks the path where it meets a wide stoop.
        if(depth>2) {
          ctx.strokeStyle='rgb(0,0,255)';ctx.lineWidth=.91;
          const ox=a+tz*.598,oz=b-tx*.598;
          ctx.beginPath();ctx.moveTo(ox-l*tx,oz-l*tz);ctx.lineTo(ox+r*tx,oz+r*tz);ctx.stroke();
        }
        ctx.strokeStyle=modern?'rgb(0,0,0)':'rgb(255,0,0)';
        ctx.lineWidth=modern?1.43:1.22;
        ctx.beginPath();ctx.moveTo(a,b);ctx.lineTo(m,n);ctx.lineTo(u,v);ctx.stroke();
      }
      ctx.restore();
      beds.update(foliage,x,z,span);
    },
    visible: beds.visible,
    stats() {return {shrubs:beds.count(),ready:!!index,cells:cache.size,loading:[...cache.values()].filter(c=>!c.ready).length,failed:failed.size};}
  };
}
