// Deterministic playback of deterministic road traffic. The modelled
// light cycle is illustrative. Coordinates in metres, angle from east to south.
export function parseStream(raw,west=false){
  const d=new Int32Array(raw),[code,period,hz,count]=d;
  if(code!==(west?0x57455354:0x464c4f57)||period!==432||hz!==4||count!==(west?187:74))throw Error('traffic header');
  const rows=[],seen=new Int32Array(11);
  const counts=[37,37,25,23,22,13,12,30,32,14,16];
  let index=4;
  for(let i=0;i<count;i++){
    const direction=d[index++],id=d[index++],start=d[index++],n=d[index++];
    if(direction<(west?2:0)||direction>(west?10:1)||id!==seen[direction]++||id>=counts[direction]||start<0||start>=period*hz||n>=period*hz||n<20)throw Error('traffic row');
    rows.push({direction,id,start,n,b:index,near:false});
    const distance=rows[rows.length-1].distance=new Float32Array(n);
    for(let j=1;j<n;j++){
      const k=index+j*4;
      distance[j]=distance[j-1]+Math.hypot(d[k]-d[k-4],d[k+1]-d[k-3])*.001;
    }
    index+=n*4;
  }
  if(index!==d.length||rows.length!==count)throw Error('traffic length');
  function sample(row,t,out){
    let a=(t*hz-row.start)%(period*hz);
    if(a<0)a+=period*hz;
    if(a>=row.n-1)return false;
    const i=Math.floor(a),u=a-i,k=row.b+i*4;
    const f=j=>d[k+j]+(d[k+j+4]-d[k+j])*u;
    out.x=f(0)*.001-200;out.z=f(1)*.001-500;
    out.angle=f(2)*.0001;out.speed=f(3)*.001;
    out.brake=d[k+7]<d[k+3]-120||out.speed<.25;
    out.distance=row.distance[i]+(row.distance[i+1]-row.distance[i])*u;
    out.ends=Math.min(a,row.n-1-a);
    return true;
  }
  return {sample,rows,period};
}
