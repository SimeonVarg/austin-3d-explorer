// Speed is set by the actual step length. Leave room to brake into the four-step turn.
export function pathFor(trail,rows,stride,index) {
  const [key,x,z,X,Z]=trail,[u,v,,style,h,seed,y]=rows[key];
  const len=Math.hypot(X-x,Z-z),pitch=h*stride,cycles=Math.floor((len-1.05*h)/pitch);
  if(style>=8||cycles<4||y!==0)throw Error('unsupported path '+key);
  const run=cycles*pitch,pad=(len-run)*.5,dx=(X-x)/len,dz=(Z-z)/len;
  const shift=Math.max(0,Math.min(cycles,((u-x)*dx+(v-z)*dz-pad)/pitch));
  return {key,index,style,h,seed,y,x:x+dx*pad,z:z+dz*pad,heading:Math.atan2(dz,dx),dx,dz,run,cycles,pitch,
    tempo:.851+.233*((seed*5351%997)/997),shift,close:false};
}
function smooth(a){a=Math.min(1,Math.max(0,a));return a*a*(3-2*a);}
export function sample(s,t,p) {
  const half=s.cycles+2;
  let u=(s.shift+t*s.tempo)%(2*half);
  if(u<0)u+=2*half;
  const back=u>=half;
  if(back)u-=half;
  const turn=u>=s.cycles;
  const v=u-s.cycles;
  const bend=turn?Math.min(v,2-v,.56):0;
  const dist=s.pitch*(turn?s.cycles+bend*(1-bend/1.12):u);
  const d=back?s.run-dist:dist;
  p.x=s.x+d*s.dx;p.z=s.z+d*s.dz;
  p.heading=s.heading+Math.PI*((back?1:0)+(turn?smooth((v-.26)/1.48):0));
  const f=turn?24+24*v:(u%1)*24;
  p.frame=Math.min(Math.floor(f),71);
  p.next=p.frame===71||p.frame===23?0:p.frame+1;
  p.mix=f-p.frame;
  p.turn=turn;
  return p;
}
