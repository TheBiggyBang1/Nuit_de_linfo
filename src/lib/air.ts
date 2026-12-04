/**
 * One atmosphere for everything. Sky, fog, water and particles all read the same uniforms and
 * the same `airSky` function, so the horizon has no seam and haze is lit by the sun behind it.
 *
 * The values are Float32Arrays on purpose: three clones the uniforms of its built-in materials,
 * but typed arrays are copied by reference, so one write reaches every shader.
 */
import { ShaderChunk, ShaderLib } from 'three'

const vec = (n: number) => ({ value: new Float32Array(n) })

export const AIR = {
  airZenith: vec(3),
  airMid: vec(3),
  airHorizon: vec(3),
  /** Unit vector towards the sun. */
  airSun: vec(3),
  airSunColor: vec(3),
  /** wide glow, tight glow, disc radius (radians), disc gain */
  airGlow: vec(4),
  /** density, height falloff, ground level, maximum opacity */
  airFog: vec(4),
}

export const AIR_GLSL = /* glsl */ `
uniform vec3 airZenith, airMid, airHorizon, airSun, airSunColor; uniform vec4 airGlow, airFog;
vec3 airSky(vec3 d){
  float h = max(d.y, 0.);
  vec3 c = mix(airHorizon, airMid, 1. - exp(-h * 7.));
  c = mix(c, airZenith, smoothstep(.03, .7, h));
  float s = max(dot(d, airSun), 0.);
  c += airSunColor * (airGlow.x * pow(s, 7.) * (.3 + .7 * exp(-h * 3.)) + airGlow.y * pow(s, 70.));
  return c;
}
float airAmount(vec3 w){
  float L = length(w);
  float a = airFog.x * exp(-clamp((cameraPosition.y - airFog.z) * airFog.y, -3., 12.));
  float x = clamp(airFog.y * w.y, -14., 14.);
  float run = abs(x) < .001 ? L : L * (1. - exp(-x)) / x;
  return min(1. - exp(-a * run), airFog.w);
}
vec3 airWorld(vec3 viewPos){ return viewPos * mat3(viewMatrix); }
vec3 airApply(vec3 col, vec3 viewPos){
  vec3 w = airWorld(viewPos);
  vec3 d = w / max(length(w), 1e-4);
  return mix(col, airSky(normalize(vec3(d.x, max(d.y, 0.) + .004, d.z))), airAmount(w));
}
float airFade(vec3 viewPos){ return 1. - airAmount(airWorld(viewPos)); }
`

// replace three's flat fog in every built-in material
ShaderChunk.fog_pars_vertex = '#ifdef USE_FOG\nvarying vec3 vAirView;\n#endif'
ShaderChunk.fog_vertex = '#ifdef USE_FOG\nvAirView = mvPosition.xyz;\n#endif'
ShaderChunk.fog_pars_fragment = '#ifdef USE_FOG\nvarying vec3 vAirView;\nuniform vec3 fogColor;\n' + AIR_GLSL + '\n#endif'
ShaderChunk.fog_fragment = '#ifdef USE_FOG\ngl_FragColor.rgb = airApply(gl_FragColor.rgb, vAirView);\n#endif'
for (const shader of Object.values(ShaderLib)) if ('fogColor' in shader.uniforms) Object.assign(shader.uniforms, AIR)
