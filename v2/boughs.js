// Estimate the outside of a branch cluster from the leaves in the existing
// generator. Work once per variant, in unit-height model space. Both mesh
// resolutions share the same field, including the mid cards that grow in size.
export function crownField(positions, radius) {
  const N=27, plane=N*N, cells=plane*N, field=new Float32Array(cells);
  const scale=9.8/Math.max(.22,radius);
  let x0=0,y0=0,z0=0;
  const p=positions;
  for (let i=0;i<p.count;i++) { x0+=p.getX(i);y0+=p.getY(i);z0+=p.getZ(i); }
  x0/=p.count;y0/=p.count;z0/=p.count;
  // Deposit at card centres, not corners which extend into empty space.
  for(let i=0;i<p.count;i+=4) {
    let x=0,y=0,z=0;
    for(let j=i;j<i+4;j++){ x+=p.getX(j); y+=p.getY(j); z+=p.getZ(j); }
    x=13+(x*.25-x0)*scale; y=13+(y*.25-y0)*scale; z=13+(z*.25-z0)*scale;
    const a=Math.round(x),b=Math.round(y),c=Math.round(z);
    if(a<2||a>=N-2||b<2||b>=N-2||c<2||c>=N-2)continue;
    for(let l=c-2;l<=c+2;l++)for(let k=b-2;k<=b+2;k++)for(let j=a-2;j<=a+2;j++) {
      const q=Math.max(0,1-.135*((j-x)**2+(k-y)**2+(l-z)**2));
      field[j+N*k+plane*l]+=q*q;
    }
  }
  let mass=0,count=0;
  for(const f of field)if(f>0.1){mass+=f;count++;}
  const k=count/Math.max(mass,.0001);
  function sample(x,y,z) {
    if(Math.min(x,y,z)<0||Math.max(x,y,z)>=N-1)return 0;
    const a=x|0,b=y|0,c=z|0,i=a+b*N+c*plane;
    const fx=x-a,fy=y-b,fz=z-c;
    const line=j=>field[j]*(1-fx)+field[j+1]*fx;
    return k*((1-fz)*(line(i)*(1-fy)+line(i+N)*fy)+fz*(line(i+plane)*(1-fy)+line(i+plane+N)*fy));
  }
  return function bake(THREE,geo) {
    const {position:pos,normal,color}=geo.attributes;
    const n=normal.clone(),c=color.clone();

    for(let i=0;i<pos.count;i++) {
      const x=13+(pos.getX(i)-x0)*scale,y=13+(pos.getY(i)-y0)*scale,z=13+(pos.getZ(i)-z0)*scale;
      const xp=sample(x+1,y,z),xm=sample(x-1,y,z),yp=sample(x,y+1,z),ym=sample(x,y-1,z),zp=sample(x,y,z+1),zm=sample(x,y,z-1);
      const u=xm-xp,v=ym-yp,w=zm-zp;
      const s=.51/Math.sqrt(.48+u*u+v*v+w*w);
      const a=normal.getX(i)+s*u,b=normal.getY(i)+s*v,d=normal.getZ(i)+s*w;
      const norm=1/Math.sqrt(a*a+b*b+d*d);
      n.setXYZ(i,a*norm,b*norm,d*norm);
      const sky=yp*.56+sample(x,y+2.8,z)*.24+(xp+xm+zp+zm)*.08;
      const exposure=1/(1+sky*.71);
      c.setXYZ(i,Math.min(1,color.getX(i)*(.55+.65*exposure)),Math.min(1,color.getY(i)*(.61+.56*exposure)),Math.min(1,color.getZ(i)*(.70+.37*exposure)));
    }
    return enabled=>{
      geo.setAttribute('normal',enabled?n:normal);
      geo.setAttribute('color',enabled?c:color);
    };
  };
}
