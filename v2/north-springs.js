// The survey pool lies between the upper and lower dams. The surrounding
// walk and stairs use the same breakpoints, in the v2 local coordinate frame.
export const shoreline = [[-3172.701, 2487.181], [-3132.354, 2486.332], [-3120.462, 2488.031], [-3091.582, 2484.208], [-3076.293, 2482.509], [-3062.702, 2479.961], [-3028.301, 2468.069], [-2991.352, 2457.027], [-2942.086, 2443.436], [-2917.028, 2435.367], [-2892.82, 2427.722], [-2885.175, 2472.741], [-2922.125, 2476.988], [-2965.445, 2482.509], [-2993.475, 2485.907], [-3016.834, 2488.88], [-3028.301, 2491.428], [-3040.618, 2500.347], [-3046.564, 2506.293], [-3066.525, 2511.814], [-3082.664, 2515.212], [-3094.131, 2516.486], [-3115.366, 2518.609], [-3126.833, 2513.938], [-3139.999, 2513.938], [-3156.138, 2508.416], [-3164.632, 2505.868], [-3172.701, 2505.019], [-3172.701, 2487.181]];
export function springWater(material) {
  // Reuse the lake's reflection and normal maps. Change only the light
  // returning through the spring and the strength of the ripples.
  const clear=material.clone();
  clear.uniforms=material.uniforms;
  clear.fragmentShader=material.fragmentShader
    .replace('s *= slope;', 's *= slope * .57;')
    .replace('vec3 col = mix(body, refl * reflGain, F);', `
      vec2 bank = vWorld.xz - vec2(-3030.,2460.);
      float depth = smoothstep(-66.,96.,bank.x);
      float marbling = .64+.21*sin(.29*bank.y+.86*sin(bank.x*.53)) + .18*cos(.37*bank.x+.9*sin(bank.y*.66));
      float stones = texture2D(tNormal,vWorld.xz*.018).y;
      vec3 bed=mix(vec3(.019,.169,.128),vec3(.010,.201,.229),depth);
      bed *= (.69+.33*stones+.37*marbling);
      vec3 col=mix(bed*clamp(body.g/.092,.022,1.6),refl*reflGain,F);
    `);
  return clear;
}
