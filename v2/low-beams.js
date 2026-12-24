// Pavement response to dipped headlamps at the surveyed carriageway
// elevation. The opaque car and the raised sidewalks occlude this pass.
export function roadLight(T,capacity){
  const geometry=new T.PlaneGeometry(1,1);
  geometry.rotateX(-Math.PI/2);
  const size=new T.InstancedBufferAttribute(new Float32Array(capacity*3),3);
  size.setUsage(T.DynamicDrawUsage);
  geometry.setAttribute('vehicle',size);
  const dusk={value:0};
  const material=new T.ShaderMaterial({
    uniforms:{dusk},transparent:true,depthWrite:false,depthTest:true,
    blending:T.AdditiveBlending,toneMapped:false,
    vertexShader:`
      attribute vec3 vehicle;
      varying vec2 p; varying vec3 car;
      void main(){
        car=vehicle;
        p=vec2(position.x*22.+5.5,position.z*8.);
        gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec2 p; varying vec3 car;
      uniform float dusk;
      void main(){
        float x=p.x-car.x*.5;
        float y=abs(p.y);
        float side=car.y*.341;
        // Small dark patch between the front bumper and the near field.
        float w=.24+.178*max(0.,x);
        float a=(y-side)/w;float b=(y+side)/w;
        float lobe=(exp(-a*a)+exp(-b*b))*smoothstep(.11,1.61,x);
        lobe*=(1.-smoothstep(7.,13.7,x))/(1.+.034*x*x);
        float back=p.x+car.x*.5;
        float tail=exp(-3.*(y-side)*(y-side)-1.21*back*back)*(1.-smoothstep(-.32,.02,back));
        float fade=1.-smoothstep(2.9,3.96,y);
        vec3 light=vec3(.317,.292,.245)*lobe+vec3(.14,.012,.003)*tail*(.53+1.39*car.z);
        gl_FragColor=vec4(light*fade*dusk,1.);
      }`
  });
  const mesh=new T.InstancedMesh(geometry,material,capacity);
  mesh.renderOrder=1.06;mesh.name='Dipped headlamps';
  const flat=new T.Object3D();
  function add(pose,m,night){
    dusk.value=night;
    if(night<=.005)return;
    const i=mesh.count++;
    flat.position.set(pose.x+5.5*Math.cos(pose.angle),-.117,pose.z+5.5*Math.sin(pose.angle));
    flat.rotation.y=-pose.angle;
    flat.scale.set(22,1,8);
    flat.updateMatrix();mesh.setMatrixAt(i,flat.matrix);
    size.setXYZ(i,m.length,m.width,Number(pose.brake));
  }
  return {mesh,add};
}
