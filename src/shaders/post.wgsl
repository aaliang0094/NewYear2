// NOVA//2027 — post processing: HDR bloom (quarter-res), ACES tonemap, chromatic aberration.

struct Post {
  res: vec2f,         // full output resolution
  bloomRes: vec2f,    // quarter resolution
  exposure: f32,
  bloomStrength: f32,
  fade: f32,
  blackout: f32,
  frame: f32,
  time: f32,
  ca: f32,
  vignette: f32,
  threshold: f32,
  pad0: f32,
  pad1: f32,
  pad2: f32,
};

@group(0) @binding(0) var<uniform> p: Post;
@group(0) @binding(1) var texA: texture_2d<f32>;
@group(0) @binding(2) var samp: sampler;
@group(0) @binding(3) var texB: texture_2d<f32>;

struct VSOut {
  @builtin(position) pos: vec4f,
};

@vertex fn vs(@builtin(vertex_index) vi: u32) -> VSOut {
  var out: VSOut;
  let q = array<vec2f, 3>(vec2f(-1.0, -1.0), vec2f(3.0, -1.0), vec2f(-1.0, 3.0));
  out.pos = vec4f(q[vi], 0.0, 1.0);
  return out;
}

@fragment fn prefilter(@builtin(position) frag: vec4f) -> @location(0) vec4f {
  let uv = frag.xy / p.bloomRes;
  let tr = 1.0 / p.res;
  let c0 = textureSampleLevel(texA, samp, uv + vec2f(-0.5, -0.5) * tr, 0.0).rgb;
  let c1 = textureSampleLevel(texA, samp, uv + vec2f(0.5, -0.5) * tr, 0.0).rgb;
  let c2 = textureSampleLevel(texA, samp, uv + vec2f(-0.5, 0.5) * tr, 0.0).rgb;
  let c3 = textureSampleLevel(texA, samp, uv + vec2f(0.5, 0.5) * tr, 0.0).rgb;
  let c = (c0 + c1 + c2 + c3) * 0.25;
  let lum = max(c.r, max(c.g, c.b));
  let w = smoothstep(p.threshold, p.threshold + 0.8, lum);
  return vec4f(min(c * w, vec3f(24.0, 24.0, 24.0)), 1.0);
}

fn blurDir(uv: vec2f, dir: vec2f) -> vec4f {
  let o = dir / p.bloomRes;
  var acc = textureSampleLevel(texA, samp, uv, 0.0).rgb * 0.227027;
  acc = acc + (textureSampleLevel(texA, samp, uv + o * 1.3846, 0.0).rgb + textureSampleLevel(texA, samp, uv - o * 1.3846, 0.0).rgb) * 0.316216;
  acc = acc + (textureSampleLevel(texA, samp, uv + o * 3.2308, 0.0).rgb + textureSampleLevel(texA, samp, uv - o * 3.2308, 0.0).rgb) * 0.070270;
  return vec4f(acc, 1.0);
}

@fragment fn blurH(@builtin(position) frag: vec4f) -> @location(0) vec4f {
  return blurDir(frag.xy / p.bloomRes, vec2f(1.0, 0.0));
}

@fragment fn blurV(@builtin(position) frag: vec4f) -> @location(0) vec4f {
  return blurDir(frag.xy / p.bloomRes, vec2f(0.0, 1.0));
}

@fragment fn composite(@builtin(position) frag: vec4f) -> @location(0) vec4f {
  if (p.blackout > 0.5) {
    return vec4f(0.0, 0.0, 0.0, 1.0);
  }
  let uv = frag.xy / p.res;
  let aspect = p.res.x / p.res.y;
  let q = (uv - 0.5) * vec2f(aspect, 1.0);
  let r2 = dot(q, q);

  // Chromatic aberration grows toward the edges (R/B sampled at radial offsets).
  let off = (uv - 0.5) * r2 * p.ca;
  let scR = textureSampleLevel(texA, samp, uv + off, 0.0).r;
  let scG = textureSampleLevel(texA, samp, uv, 0.0).g;
  let scB = textureSampleLevel(texA, samp, uv - off, 0.0).b;
  let bloom = textureSampleLevel(texB, samp, uv, 0.0).rgb;

  var col = vec3f(scR, scG, scB) + bloom * p.bloomStrength;
  col = col * p.exposure;

  // ACES filmic approximation
  let a = 2.51;
  let b = 0.03;
  let c = 2.43;
  let d = 0.59;
  let e = 0.14;
  col = clamp((col * (a * col + b)) / (col * (c * col + d) + e), vec3f(0.0, 0.0, 0.0), vec3f(1.0, 1.0, 1.0));

  // Gamma (swapchain is rgba8unorm, not sRGB)
  col = pow(col, vec3f(1.0 / 2.2));

  // Vignette
  let vig = 1.0 - p.vignette * smoothstep(0.32, 1.08, sqrt(r2));
  col = col * vig;

  // Gentle cool shadow lift
  col = col + vec3f(0.003, 0.006, 0.010) * (1.0 - col);

  // Deterministic 1-LSB dither to avoid banding in dark gradients
  let n = fract(sin(dot(frag.xy + vec2f(p.frame * 17.0, p.frame * 31.0), vec2f(12.9898, 78.233))) * 43758.5453);
  col = col + (n - 0.5) / 255.0;

  col = clamp(col, vec3f(0.0, 0.0, 0.0), vec3f(1.0, 1.0, 1.0)) * p.fade;
  return vec4f(col, 1.0);
}
