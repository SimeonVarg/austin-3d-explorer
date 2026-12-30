import {beds,planted,omit} from './tree-wells.js';
// Parked vehicles follow the exact position and heading of each original curb
// and lot model. Only substitute a group when its complete source tile is live.
// The original meshes remain available when the preview is off or unavailable.
import {streetMirror} from './street-mirror.js';

// The middle copies (opus/cars-mid.js) for the cars here, in flow.js and in opus/cars.js. No fixed import: if that file is missing, broken or late,
// each of them gets null and keeps the old box, and the city opens all the same. Without ?opus=1, or with ?carmidgood=0, it is not asked for.
const asked=new URLSearchParams(location.search),GOOD_M=+asked.get('cargood')||130;
const middle=asked.get('opus')==='1'&&asked.get('carmidgood')!=='0'?import('./opus/cars-mid.js').then(m=>{m.askMiddle();return m;})
  .catch(e=>{console.info('Opus cars: no middle copies',e.message);return null;}):null;
const middleCars=async(wait=1500)=>middle&&Promise.race([middle.then(m=>m&&m.middleCars(wait)),new Promise(r=>setTimeout(r,wait,null))]);

function readFleet(T,raw,meta) {
  if(raw.byteLength!==meta.size||meta.models.length!==10)throw Error('vehicle library length');
  const far=new URLSearchParams(location.search).get('carbox')==='0'?{}:{tint:.28,glass:.28,rim:.10,red:.30};     // the distant model has no glass material, no spokes and no lamp glass: these three stand for them. ?carbox=0: as before
  const [inks,farInks]=[{},far].map(own=>Object.entries(meta.colors).map(([key,value])=>{
    const isPaint=key.startsWith('paint');
    const intensity=({paint:1,paintLo:.54,paintHi:1.048,paintMid:.762})[key];
    const rgb=isPaint?[intensity,intensity,intensity]:new T.Color('#'+value)
      .multiplyScalar(own[key]??(['tint','glass'].includes(key)?.84:['red','amber','redlit','pale','lens'].includes(key)?.61:.35)).toArray();
    return [...rgb,Number(isPaint)];
  }));
  return meta.models.map(({vertices:n,triangles:k,offset:o,detail,glass})=>{
    if(!n||n>=65536||k<glass||!k)throw Error('vehicle layout');
    const q=new Int16Array(raw,o,n*3), norm=new Int8Array(raw,o+6*n,n*3);
    const dye=new Uint8Array(raw,o+9*n,n),ix=new Uint16Array(raw,o+10*n,k*3);
    const colors=new Float32Array(3*n),shell=new Uint8Array(n);
    for(let i=0;i<n;i++){
      const c=(detail?inks:farInks)[dye[i]];
      colors[3*i]=c[0];colors[3*i+1]=c[1];colors[3*i+2]=c[2];shell[i]=c[3];
    }
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.BufferAttribute(Float32Array.from(q,n=>n*.0002),3));
    g.setAttribute('normal',new T.BufferAttribute(norm,3,true));
    g.setAttribute('color',new T.BufferAttribute(colors,3));
    g.setAttribute('bodyPanel',new T.BufferAttribute(shell,1));
    g.setIndex(new T.BufferAttribute(ix,1));
    if(detail) {g.addGroup(0,3*(k-glass),0);g.addGroup(3*(k-glass),3*glass,1);}
    return g;
  });
}
function parking(T,raw,meta,off=new Set()) {
  const options=new URLSearchParams(location.search);
  const apply=options.get('curb')==='1'&&options.get('sidewalk')!=='0'&&options.get('surface')!=='0'&&options.get('paths')!=='0';
  const offsets=apply ? {"cr_-2_2:19":null,"cr_-2_2:41":[-715.066,1148.694],"cr_-2_2:42":[-721.738,1146.622],"cr_-2_2:43":[-735.543,1142.2],"cr_-2_2:61":[-502.958,997.758],"cr_-2_2:62":[-507.346,1011.419],"cr_-2_2:102":[-519.565,1048.723],"cr_-2_2:103":[-524.371,1063.259],"cr_-2_1:4":null,"cr_-2_1:21":[-662.38,428.588],"cr_-2_1:22":null,"cr_-2_1:23":[-668.84,448.771],"cr_-2_1:52":[-481.715,607.607],"cr_-2_1:78":[-687.826,533.665],"cr_-3_2:0":[-903.774,1092.206],"cr_-3_2:1":[-896.064,1094.31],"cr_-3_2:2":[-889.012,1096.223],"cr_-3_2:12":[-861.129,1047.058],"cr_-3_2:17":null,"cr_-3_2:18":null,"cr_-3_2:34":null,"cr_2_-3:61":[1168.89,-803.978],"cr_2_-3:65":[1181.165,-827.412],"cr_2_-3:66":[1184.405,-833.719],"cr_2_-3:67":[1187.548,-839.588],"cr_2_-3:68":[1194.026,-852.195],"cr_2_-3:69":[1197.304,-858.318],"cr_-4_3:66":null,"cr_-4_3:67":[-1362.04,1319.884],"cr_-4_3:68":[-1354.832,1322.841],"cr_-1_-3:0":[-76.383,-1030.734],"cr_-1_-3:1":[-70.73,-1032.78],"cr_-1_-3:36":[-156.098,-1053.875],"cr_-1_-3:38":[-198.584,-1016.23],"cr_-1_-3:39":[-186.134,-1020.344],"cr_-1_-3:40":[-179.933,-1022.5],"cr_-1_-3:41":[-172.844,-1024.041],"cr_-1_-3:42":[-165.869,-1025.261],"cr_-1_-3:43":[-146.48,-1025.076],"cr_-1_-3:44":[-139.396,-1025.295],"cr_-1_-3:45":[-132.592,-1025.276],"cr_-3_-1:21":[-1137.408,-27.833],"cr_-3_-1:36":[-1085.662,-149.399],"cr_1_-4:55":null,"cr_1_-4:81":null,"cr_-1_1:13":[-319.868,684.486],"cr_-1_1:14":[-313.476,686.587],"cr_-1_1:15":[-306.64,688.834],"cr_-1_1:16":[-380.361,782.56],"cr_-1_1:17":[-394.457,778.029],"cr_-1_1:19":[-374.643,412.59],"cr_-1_1:20":[-375.718,404.943],"cr_-1_1:21":[-359.109,548.022],"cr_-1_1:22":null,"cr_-1_1:26":null,"cr_-1_1:29":[-272.236,666.692],"cr_-1_1:30":[-270.137,660.174],"cr_-3_3:7":[-1022.354,1544.818],"cr_-3_3:34":null,"cr_-3_3:35":[-929.341,1265.379],"cr_-3_3:41":[-974.022,1335.642],"cr_-3_3:42":[-1005.969,1323.935],"cr_-3_3:43":[-1061.969,1304.419],"cr_-3_3:46":[-1136.753,1273.83],"cr_-3_3:75":[-1032.927,1304.305],"cr_-3_3:76":[-1040.062,1301.722],"cr_-3_3:77":[-1054.67,1296.475],"cr_-3_3:78":[-1061.432,1293.852],"cr_-3_3:79":[-1068.873,1291.081],"cr_-3_3:80":[-1094.915,1280.611],"cr_-3_3:82":[-895.788,1245.397],"cr_-3_3:84":[-936.801,1288.694],"cr_-2_-3:6":[-535.979,-1144.159],"cr_-2_-3:9":[-453.792,-896.03],"cr_-2_-3:10":[-449.117,-956.954],"cr_-2_-3:11":[-447.746,-974.928],"cr_-2_-3:12":[-446.501,-989.933],"cr_-2_-3:13":[-445.206,-1004.386],"cr_-2_-3:14":[-444.522,-1011.369],"cr_-2_-3:16":[-496.944,-821.684],"cr_-2_-3:17":[-503.208,-822.166],"cr_-2_-3:18":[-516.857,-823.216],"cr_-2_-3:19":[-523.974,-823.883],"cr_-2_-3:20":[-530.677,-824.398],"cr_-2_-3:21":[-537.357,-824.911],"cr_-2_-3:26":null,"cr_-2_-3:27":[-648.455,-1094.46],"cr_-2_-3:28":null,"cr_-2_-3:39":null,"cr_-2_-3:40":[-502.751,-1056.462],"cr_-2_-3:45":[-461.732,-802.196],"cr_-2_-3:64":[-483.087,-1045.751],"cr_-2_-3:65":[-476.568,-1045.304],"cr_-2_-3:66":[-469.921,-1044.848],"cr_0_-3:5":[12.471,-1006.458],"cr_-2_0:0":[-691.573,34.566],"cr_-2_0:1":[-692.187,43.398],"cr_-2_0:2":[-692.911,52.127],"cr_-2_0:14":[-526.808,226.101],"cr_-2_0:15":[-572.71,213.565],"cr_-2_0:16":[-579.791,212.992],"cr_-2_0:17":null,"cr_-2_0:18":null,"cr_-2_0:19":null,"cr_-2_0:24":[-555.822,334.305],"cr_-2_0:25":[-553.835,312.357],"cr_-2_0:26":[-553.185,304.715],"cr_-2_0:27":[-434.747,71.589],"cr_-2_0:39":null,"cr_-2_0:40":[-548.296,245.804],"cr_-2_0:41":[-483.917,221.065],"cr_-2_0:42":[-475.795,221.733],"cr_-2_0:56":[-541.274,165.597],"cr_-2_0:59":null,"cr_-2_0:60":[-443.515,70.374],"cr_-2_0:62":[-441.16,22.698],"cr_-2_0:63":null,"cr_-2_0:64":null,"cr_-2_0:73":[-519.078,217.743],"cr_-2_0:74":[-433.073,50.396],"cr_-2_0:75":[-431.845,35.895],"cr_-2_0:76":[-429.949,13.506],"cr_-2_0:77":[-476.733,230.406],"cr_0_-2:8":[321.156,-712.568],"cr_0_-2:9":[323.352,-706.349],"cr_0_-2:10":[331.901,-688.04],"cr_0_-2:11":[335.059,-682.261],"cr_0_-2:12":[350.521,-659.882],"cr_0_-2:13":[354.859,-654.485],"cr_0_-2:14":[359.436,-648.975],"cr_0_-2:15":[363.605,-644.001],"cr_0_-2:16":null,"cr_0_-2:17":null,"cr_0_-2:25":[32.161,-617.924],"cr_0_-2:26":[30.926,-603.098],"cr_-2_3:37":[-681.788,1226.809],"cr_-2_3:38":[-676.882,1211.222],"cr_-2_3:71":[-404.509,1270.405],"cr_-2_-1:2":[-413.469,-171.059],"cr_-2_-1:3":[-413.066,-178.652],"cr_-2_-1:4":[-603.909,-371.489],"cr_-2_-1:5":[-596.725,-370.976],"cr_-2_-1:6":[-567.786,-369.032],"cr_-2_-1:26":[-673.577,-384.675],"cr_-2_-1:27":[-494.508,-390.37],"cr_-2_-1:30":[-429.966,-90.627],"cr_-2_-1:31":[-428.926,-104.571],"cr_-2_-1:32":[-426.846,-130.067],"cr_-2_-1:33":[-426.391,-137.007],"cr_-2_-1:34":null,"cr_-2_-1:35":null,"cr_-2_-1:36":[-424.782,-156.6],"cr_-2_-1:43":[-437.497,-21.942],"cr_-2_-1:44":[-436.923,-28.72],"cr_-2_-1:45":[-436.347,-35.521],"cr_-2_-1:46":[-435.765,-42.386],"cr_-2_-1:47":[-435.134,-49.83],"cr_-2_-1:48":[-437.28,-266.85],"cr_-2_-1:49":null,"cr_-2_-1:50":null,"cr_-2_-1:53":null,"cr_-2_-1:80":[-629.714,-381.975],"cr_-2_-1:81":[-615.903,-381.106],"cr_-2_-1:82":[-602.922,-380.175],"cr_-2_-1:83":[-595.87,-379.67],"cr_-2_-1:84":[-575.664,-378.342],"cr_-2_-1:85":[-568.982,-377.864],"cr_-2_-1:90":[-767.306,-382.54],"cr_-2_-1:92":[-546.549,-132.452],"cr_-2_-1:93":null,"cr_-2_-1:94":null,"cr_-2_-1:95":[-637.949,-139.976],"cr_-2_-1:96":[-631.214,-139.507],"cr_-2_-1:97":[-617.862,-138.337],"cr_-2_-1:98":[-611.492,-137.779],"cr_-2_-1:99":[-605.165,-137.346],"cr_-2_-1:100":[-585.275,-135.604],"cr_3_1:0":[1339.686,669.186],"cr_3_1:1":[1338.374,662.308],"cr_3_1:2":[1337.18,656.046],"cr_3_1:3":[1335.833,649.427],"cr_-1_0:33":[-345.117,63.189],"cr_-1_0:34":null,"cr_-1_0:36":null,"cr_-2_-2:3":[-423.087,-516.62],"cr_-2_-2:4":[-443.374,-518.302],"cr_-2_-2:5":null,"cr_-2_-2:6":null,"cr_-2_-2:7":[-493.333,-404.404],"cr_-2_-2:18":[-703.976,-418.622],"cr_-2_-2:19":[-704.961,-404.988],"cr_-2_-2:20":[-419.853,-467.859],"cr_-2_-2:21":[-419.292,-474.398],"cr_-2_-2:22":[-418.802,-481.521],"cr_-2_-2:23":[-417.58,-495.767],"cr_-2_-2:24":[-490.112,-444.764],"cr_-2_-2:25":[-489.265,-454.553],"cr_-2_-2:26":[-409.428,-515.569],"cr_-2_-2:27":[-425.623,-402.021],"cr_-2_-2:28":[-424.489,-415.237],"cr_-2_-2:49":[-468.06,-705.273],"cr_-2_-2:50":[-467.489,-713.841],"cr_-2_-2:51":null,"cr_-2_-2:52":null,"cr_-2_-2:61":[-679.12,-536.928],"cr_-2_-2:62":[-743.946,-543.638],"cr_-2_-2:63":[-603.877,-531.406],"cr_-1_-2:42":null,"cr_-1_-2:43":null,"cr_-1_-2:44":null,"cr_-1_-2:45":null,"cr_-1_-2:46":null,"cr_-1_-2:48":null,"cr_-1_-2:49":[-112.085,-653.471],"cr_-1_-2:50":[-269.636,-663.364],"cr_-1_-2:51":[-276.468,-663.801],"cr_-1_-2:52":[-283.981,-664.415],"cr_-1_-2:53":[-291.119,-664.999],"cr_-1_-2:54":[-297.991,-665.561],"cr_-1_-2:55":[-305.224,-666.031],"cr_-1_-2:56":[-381.63,-513.189],"cr_-1_-2:57":[-389.034,-513.759],"cr_-1_-2:58":[-395.893,-514.407],"cr_-1_-2:68":[-130.713,-427.462],"cr_-1_-2:69":[-138.086,-428.312],"cr_-1_-2:70":[-145.087,-429.132],"cr_-1_-2:71":[-152.313,-429.97],"cr_-1_-2:72":[-166.856,-431.535],"cr_-1_-2:73":[-173.498,-432.084],"cr_-1_-2:74":[-3.808,-414.36],"cr_-1_-2:75":[-29.867,-416.333],"cr_-1_-2:76":[-36.566,-416.903],"cr_-1_-1:9":[-218.106,-284.429],"cr_-1_-1:12":[-334.549,-76.28],"cr_-1_-1:13":null,"cr_-1_-1:14":null,"cr_-1_-1:15":[-332.674,-98.959],"cr_-1_-1:18":[-174.053,-310.343],"cr_-1_-1:19":[-180.936,-310.872],"cr_-1_-1:20":[-187.71,-311.39],"cr_1_-2:50":[411.774,-585.72],"cr_1_-2:51":[415.819,-580.527],"cr_1_-2:80":null,"cr_1_-2:85":[791.781,-653.756],"cr_2_-2:18":[1143.188,-756.736],"cr_2_-2:20":[1159.48,-785.895],"cr_2_-2:21":[1162.721,-792.2],"cr_2_-2:22":[1165.742,-797.844],"cr_2_-2:53":[864.442,-613.282],"cr_2_-2:54":[852.643,-619.782],"cr_2_-2:55":[839.848,-626.878],"cr_2_-2:56":[833.215,-630.556],"cr_2_-2:57":[827.048,-633.976],"cr_2_-2:58":[815.052,-640.764],"cr_2_-2:59":[802.641,-647.646],"cr_1_-3:81":[441.873,-1092.44],"cr_1_-3:97":[511.522,-1032.793],"cr_1_-3:98":[518.155,-1029.002],"cr_1_-3:101":null,"cr_-3_-2:2":[-900.4,-449.894],"cr_-3_-2:3":[-916.115,-451.059],"cr_-3_-2:4":[-923.602,-451.493],"cr_-3_-2:12":[-1092.958,-512.832],"cr_-3_-2:13":[-1091.306,-530.964],"cr_-3_-2:20":[-1090.303,-428.365],"cr_-3_-2:21":[-1089.732,-436.044],"cr_-3_-2:22":[-1089.123,-442.61],"cr_-3_-2:23":[-1088.428,-450.337],"cr_-3_-2:24":[-1086.598,-471.727],"cr_-3_-2:25":[-1085.957,-478.74],"cr_-3_-2:28":[-1155.322,-407.194],"cr_-3_-2:29":[-1147.542,-406.49],"cr_-3_-2:30":[-1140.991,-401.559],"cr_-3_-2:31":[-1132.574,-405.014],"cr_-3_-2:32":[-1118.012,-403.816],"cr_-1_2:0":[-283.292,813.285],"cr_-1_2:2":[-381.221,1121.95],"cr_2_-1:0":[1057.374,-189.762],"cr_2_-1:1":[1063.137,-186.66],"cr_2_-1:2":[1069.188,-183.402],"cr_2_-1:3":[1081.261,-176.903],"cr_2_-1:4":[1087.304,-173.65],"cr_2_-1:5":[1093.271,-170.438],"cr_2_-1:6":[1105.317,-163.942],"cr_2_-1:7":[1110.783,-161.005],"cr_2_-1:8":[1116.71,-157.685],"cr_1_-1:0":null,"cr_1_-1:1":[524.234,-346.642],"cr_1_-1:4":[559.264,-343.123],"cr_1_-1:5":[573.443,-341.733],"cr_1_-1:7":[409.435,-383.25],"cr_1_-1:8":[402.441,-383.842],"cr_1_-1:9":[581.284,-340.884],"cr_1_-1:18":[657.367,-367.753],"cr_1_-1:21":[494.613,-378.961],"cr_3_-3:3":null,"cr_3_-3:4":[1306.482,-808.994],"cr_3_-3:5":null,"cr_3_-3:12":null,"cr_3_-3:13":null,"cr_3_-3:14":null,"cr_3_-3:15":null,"cr_3_-3:16":null,"cr_3_0:2":[1467.143,309.378],"cr_3_0:3":[1468.687,317.777],"cr_0_-1:0":[381.928,-384.974],"cr_0_-1:1":[321.936,-388.15],"cr_0_-1:5":[295.102,-390.181],"cr_-5_3:1":null} : {};
  // The rendered road plane is 0.142 metres below the top of the walk.
  // For parking lots leave the previously checked grade and pose intact.
  const r=new DataView(raw);
  if(r.getUint32(0)!==0x43415232)throw Error('parking header');
  const counts=[0,0,0,0,0],cells=[];
  const car=new T.Object3D(),shadow=new T.Object3D();
  let offset=8;
  for(let i=0;i<r.getUint32(4,true);i++){
    const prefix=r.getUint8(offset)?'lots':'cr';
    const id=[prefix,r.getInt16(offset+2,true),r.getInt16(offset+4,true)].join('_');
    const n=r.getUint16(offset+6,true),rows=[];
    offset+=8;
    for(let j=0;j<n;j++,offset+=18) {
      let x=r.getFloat32(offset,true),z=r.getFloat32(offset+4,true);
      const fixed=off.has(id+':'+j)?null:offsets[id+':'+j];     // off: cars that would stand on a walk since the streets follow the 2025 survey (cars/tools/parked-off.py)
      const floor=apply&&prefix==='cr'?-.142:0;
      if(fixed)[x,z]=fixed;
      const a=r.getInt16(offset+8,true)*.0001;
      const c=new T.Color().setRGB(r.getUint8(offset+10)/255,r.getUint8(offset+11)/255,r.getUint8(offset+12)/255,T.SRGBColorSpace);
      c.multiplyScalar(.326);
      const model=r.getUint8(offset+13),item=meta.models[2*model];
      if(!item||!Number.isFinite(x+z+a))throw Error('bad parking pose');
      counts[model]++;
      car.position.set(x,floor+.004,z);car.rotation.y=-a;
      car.scale.set(r.getUint8(offset+14)/255,r.getUint8(offset+16)/255,r.getUint8(offset+15)/255);
      car.updateMatrix();
      shadow.position.set(x,floor+(floor<0?.009:.038),z);shadow.rotation.y=-a;
      shadow.scale.set(car.scale.x*item.length*1.226,1,car.scale.z*item.width*1.54);
      shadow.updateMatrix();
      rows.push({omit:fixed===null,x,z,rotation:a,model,color:c,pose:car.matrix.clone(),shade:shadow.matrix.clone(),near:false});
    }
    if(apply&&beds(options)&&id==='cr_-2_-1'){
      for(const [x,z,a,model,rgb] of [[-674.116,-152.365,-3.045,0,"c53831"],[-666.591,-151.754,-3.043,1,"c6c9c4"],[-640.21,-149.467,-3.0579,1,"3a3c43"],[-620.09,-147.666,-3.0673,1,"e5e3d6"],[-601.918,-146.1,-3.0654,4,"aba48f"]]){
        const item=meta.models[2*model];
        car.position.set(x,-.138,z);car.rotation.y=-a;car.scale.set(1,1,1);car.updateMatrix();
        shadow.position.set(x,-.133,z);shadow.rotation.y=-a;
        shadow.scale.set(item.length*1.226,1,item.width*1.54);shadow.updateMatrix();
        rows.push({omit:false,x,z,rotation:a,model,color:new T.Color('#'+rgb).multiplyScalar(.326),
          pose:car.matrix.clone(),shade:shadow.matrix.clone(),near:false});
        counts[model]++;
      }
    }
    cells.push({id,rows,n,current:null});
  }
  if(offset!==raw.byteLength)throw Error('parking size');
  return {counts,cells};
}
function bodyMaterial(T){
  const m=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.557,metalness:.063});
  m.name='Vehicle finish';
  m.onBeforeCompile=s=>{
    s.vertexShader='varying float vClear; attribute float bodyPanel; attribute vec3 pigment;\n'+s.vertexShader
      .replace('#include <color_vertex>','#include <color_vertex>\n vClear=bodyPanel; vColor.rgb*=mix(vec3(1.),pigment,bodyPanel);');
  };
  const prepare=m.onBeforeCompile;
  m.onBeforeCompile=(s,r)=>{
    prepare(s,r);
    s.fragmentShader='varying float vClear;\n'+s.fragmentShader
      .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\n roughnessFactor=mix(roughnessFactor,.218,vClear);')
      .replace('#include <metalnessmap_fragment>','#include <metalnessmap_fragment>\n metalnessFactor=mix(metalnessFactor,.237,vClear);');
  };
  m.customProgramCacheKey=()=>'vehicle finish 2';
  if(new URLSearchParams(location.search).get('mirrorcity')==='2')streetMirror(m);
  return m;
}
function contacts(T,n){
  const g=new T.PlaneGeometry(1,1);g.rotateX(-Math.PI/2);
  const m=new T.ShaderMaterial({
    transparent:true,depthWrite:false,
    vertexShader:'varying vec2 v;void main(){v=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}',
    fragmentShader:'varying vec2 v;void main(){vec2 d=abs(v);float f=length(max(d-vec2(.569,.34),0.));gl_FragColor=vec4(.027,.019,.015,.48*(1.-smoothstep(.06,.432,f)));}'
  });
  return new T.InstancedMesh(g,m,n);
}
async function packed(name) {
  const r=await fetch(new URL('./north/'+name,import.meta.url));
  if(!r.ok)throw Error('parked '+r.status);
  if(name.endsWith('.json'))return r.json();
  return new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
}
export function installVehicles({THREE:T,scene,camera,show,redraw}){
  const root=new T.Group();
  root.name='Curb and forecourt';root.visible=false;scene.add(root);
  const snapshot=new WeakMap(),batches=[];
  const state={ready:false,enabled:show,failed:false,live:0,near:0,vehicles:0,detailChanges:0};
  let cells=[],contact=null,enabled=show,dirty=true,tiles,good=null;const seen={x:1e9,y:0,z:0};
  function hide(obj,on) {
    if(!obj)return;
    if(on) {
      if(snapshot.has(obj))return;
      const vis=[];
      obj.traverse(child=>{if(child.isMesh){vis.push([child,child.visible]);child.visible=false;}});
      snapshot.set(obj,vis);
    } else if(snapshot.has(obj)){
      for(const [node,visible] of snapshot.get(obj))node.visible=visible;
      snapshot.delete(obj);
    }
  }
  function update(source=tiles){
    if(!source||!state.ready)return;
    tiles=source;
    const {x,z,y}=camera.position;
    let changed=dirty,shades=dirty;
    dirty=false;
    // the good copies are chosen anew after 4 m, not in every picture: each choice fills all lists again
    const step=good!==null&&(dirty||(x-seen.x)**2+(y-seen.y)**2+(z-seen.z)**2>16);if(step){seen.x=x;seen.y=y;seen.z=z;}
    for(const cell of cells){
      const entry=source.tiles.get(cell.id);
      const next=enabled&&entry?.full?.visible&&entry.full.parent&&entry.def.tris[0]===250*cell.n?entry.full:null;
      const fresh=next!==cell.current;      // (its tile has just come)
      if(fresh){
        hide(cell.current,false);hide(next,true);cell.current=next;changed=shades=true;
      }
      if(!next)continue;
      for(const p of cell.rows){
        const d=(p.x-x)**2+(p.z-z)**2+y*y;
        const near=d<(p.near?58:50)**2;
        if(near!==p.near){p.near=near;changed=shades=true;state.detailChanges++;}
        if(step||fresh&&good!==null){const fine=d<(GOOD_M+(p.good?4:-4))**2;if(fine!==p.good){p.good=fine;changed=true;}}
      }
    }
    if(!changed)return;
    root.visible=enabled&&source.group.visible;
    for(const m of batches)m.count=0;
    if(good!==null)for(const m of good)m.count=0;
    contact.count=0;
    state.live=state.vehicles=state.near=0;
    for(const cell of cells)if(cell.current){
      state.live++;
      for(const p of cell.rows){
        if(p.omit)continue;
        const target=good!==null&&p.good&&!p.near?good[p.model]:batches[2*p.model+Number(p.near)];
        target.setMatrixAt(target.count,p.pose);
        const c=p.color;
        target.geometry.attributes.pigment.setXYZ(target.count,c.r,c.g,c.b);
        target.count++;
        state.vehicles++;
        if(p.near)state.near++;
        contact.setMatrixAt(contact.count++,p.shade);
      }
    }
    for(const m of root.children) {
      m.visible=m.count>0;
      if(m.visible)for (const a of [m.instanceMatrix,m.geometry.attributes.pigment])if(a){
        a.clearUpdateRanges();a.addUpdateRange(0,m.count*a.itemSize);a.needsUpdate=true;
      }
    }
    if(shades)redraw();      // (only good copies changed: the view moved, so a picture comes anyway, and the shadows stay)
  }
  const gone=new URLSearchParams(location.search).get('opus')==='1'?fetch(new URL('./opus/parked-off.json',import.meta.url)).then(r=>r.ok?r.json():[]).catch(()=>[]):[];
  Promise.all([...['vehicles.bin.gz','vehicles.json','parked.bin.gz'].map(packed),gone]).then(async([raw,meta,data,off])=>{
    const geo=readFleet(T,raw,meta),more=await middleCars();
    if(more)for(let i=0;i<5;i++)geo[2*i]=more.mid[i];
    const loaded=parking(T,data,meta,new Set(off));
    const paint=bodyMaterial(T);
    const glass=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,metalness:.31,roughness:.167});
    glass.name='Parked glass';
    glass.transparent=true;glass.depthWrite=false;glass.opacity=.688;
    glass.forceSinglePass=true;glass.roughness=.09;glass.metalness=.198;
    if(new URLSearchParams(location.search).get('mirrorcity')==='2')streetMirror(glass);
    for(const [i,g] of geo.entries()){
      const row=meta.models[i],n=loaded.counts[i>>1];
      g.setAttribute('pigment',new T.InstancedBufferAttribute(new Float32Array(n*3),3));
      const m=new T.InstancedMesh(g,row.detail?[paint,glass]:paint,n);
      // Draw after the non-depth-writing aerial, which is above road grade.
      m.renderOrder=1.1;
      m.name=row.name+(row.detail?' street':' distant');
      m.castShadow=m.receiveShadow=true;
      batches.push(m);root.add(m);
    }
    if(more)good=more.good.map((g,i)=>{
      g.setAttribute('pigment',new T.InstancedBufferAttribute(new Float32Array(loaded.counts[i]*3),3));
      const m=new T.InstancedMesh(g,paint,loaded.counts[i]);
      m.renderOrder=1.1;m.name=meta.models[2*i].name+' good';m.castShadow=m.receiveShadow=true;root.add(m);return m;
    });
    contact=contacts(T,loaded.counts.reduce((a,b)=>a+b,0));root.add(contact);
    for(const m of root.children){m.frustumCulled=false;m.count=0;m.raycast=()=>{};}
    cells=loaded.cells;
    state.ready=true;redraw();
  }).catch(e=>{state.failed=true;console.warn('Parked vehicles',e.message);});
  function set(v){
    if(v!=null&&Boolean(v)!==enabled){enabled=state.enabled=Boolean(v);dirty=true;update();redraw();}
    return {...state};
  }
  return {update,set,get cells(){return cells;}};
}

export {readFleet,bodyMaterial,contacts,packed,middleCars,GOOD_M};
