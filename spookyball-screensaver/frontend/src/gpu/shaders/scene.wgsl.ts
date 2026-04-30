export const sceneShader = /* wgsl */ `
struct Uniforms {
  time: f32,
  aspect: f32,
  quality: f32,
  preset: f32,
};

@group(0) @binding(0)
var<uniform> uniforms: Uniforms;

fn seedMix(time: f32) -> vec3<f32> {
  let cycle = fract(time * 0.14) * 3.0;
  let mixValue = fract(cycle);
  if (cycle < 1.0) {
    return vec3<f32>(1.0 - mixValue, mixValue, 0.0);
  }
  if (cycle < 2.0) {
    return vec3<f32>(0.0, 1.0 - mixValue, mixValue);
  }
  return vec3<f32>(mixValue, 0.0, 1.0 - mixValue);
}

fn palette(t: f32, time: f32) -> vec3<f32> {
  let pulse = 0.5 + 0.5 * cos(6.28318 * t);
  let shimmer = 0.35 + 0.65 * (0.5 + 0.5 * sin(6.28318 * (t * 0.5 + time * 0.02)));
  let seed = seedMix(time);
  return seed * (0.3 + 0.7 * pulse) + vec3<f32>(0.08 * shimmer, 0.08 * (1.0 - shimmer * 0.5), 0.08 * (0.6 + shimmer * 0.4));
}

fn tunnel(uv: vec2<f32>, t: f32) -> vec3<f32> {
  let p = vec2<f32>(uv.x * uniforms.aspect, uv.y);
  let r = length(p);
  let a = atan2(p.y, p.x);
  let swirl = sin(14.0 * a + t * 2.35 + 8.0 / max(r, 0.08));
  let ring = 0.035 / max(abs(r - 0.42 + 0.08 * sin(t + a * 4.0)), 0.012);
  let streak = 0.5 + 0.5 * sin(22.0 * r - t * 3.4 + a * 3.0);
  let depth = clamp(1.0 - r * 0.85, 0.0, 1.0);
  let base = palette(swirl * 0.18 + r * 0.5 + t * 0.04, t);
  return vec3<f32>(
    base.r * (0.4 + depth * 0.8) + ring + streak * 0.08,
    base.g * (0.32 + depth * 0.75) + ring * 0.92 + streak * 0.05,
    base.b * (0.3 + depth * 0.7) + ring * 1.08 + streak * 0.04
  );
}

@vertex
fn vsMain(@builtin(vertex_index) vertexIndex : u32) -> @builtin(position) vec4<f32> {
  var pos = array<vec2<f32>, 6>(
    vec2<f32>(-1.0, -1.0),
    vec2<f32>( 1.0, -1.0),
    vec2<f32>(-1.0,  1.0),
    vec2<f32>(-1.0,  1.0),
    vec2<f32>( 1.0, -1.0),
    vec2<f32>( 1.0,  1.0)
  );
  return vec4<f32>(pos[vertexIndex], 0.0, 1.0);
}

@fragment
fn fsMain(@builtin(position) fragCoord: vec4<f32>) -> @location(0) vec4<f32> {
  let res = vec2<f32>(1280.0 * uniforms.aspect, 1280.0);
  let uv = (fragCoord.xy / res) * 2.0 - vec2<f32>(1.0, 1.0);
  let t = uniforms.time * (0.5 + uniforms.quality * 0.4);
  var color = tunnel(uv, t);
  color = pow(color, vec3<f32>(0.85));
  return vec4<f32>(color, 1.0);
}
`;
