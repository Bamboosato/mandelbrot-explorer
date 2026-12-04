export const VERTEX_SHADER_SOURCE = `
attribute vec2 a_position;

void main() {
  gl_Position = vec4(a_position, 0.0, 1.0);
}
`;

export const FRAGMENT_SHADER_SOURCE = `
precision highp float;

const int MAX_ITER_LIMIT = 2500;
const float TWO_PI = 6.28318530718;
const float LN2 = 0.69314718056;

uniform vec2 u_resolution;
uniform vec2 u_centerRe;
uniform vec2 u_centerIm;
uniform vec2 u_pixelSize;
uniform vec2 u_juliaRe;
uniform vec2 u_juliaIm;
uniform int u_mode;
uniform int u_maxIter;
uniform float u_one;

uniform vec3 u_palA;
uniform vec3 u_palB;
uniform vec3 u_palC;
uniform vec3 u_palD;

// Knuth TwoSum + quick renormalization with u_one barrier against compiler reassociation
vec2 ds_add(vec2 a, vec2 b) {
  float s = a.x + b.x;
  float v = s * u_one - a.x;
  float e = (a.x - (s - v) * u_one) + (b.x - v);
  e += a.y + b.y;
  float z = s + e;
  float err = e - (z * u_one - s);
  return vec2(z, err);
}

vec2 ds_sub(vec2 a, vec2 b) {
  return ds_add(a, vec2(-b.x, -b.y));
}

// Veltkamp/Dekker split (2^12 + 1 = 4097.0)
vec2 ds_split(float a) {
  float c = 4097.0 * a;
  float abig = c * u_one - a;
  float a_hi = c - abig * u_one;
  float a_lo = a - a_hi * u_one;
  return vec2(a_hi, a_lo);
}

vec2 ds_mul(vec2 a, vec2 b) {
  float p = a.x * b.x;
  vec2 sa = ds_split(a.x);
  vec2 sb = ds_split(b.x);
  float err = ((sa.x * sb.x - p * u_one) + sa.x * sb.y + sa.y * sb.x) + sa.y * sb.y;
  err += a.x * b.y + a.y * b.x;
  float z = p + err;
  float lo = err - (z * u_one - p);
  return vec2(z, lo);
}

vec2 ds_sqr(vec2 a) {
  float p = a.x * a.x;
  vec2 sa = ds_split(a.x);
  float err = ((sa.x * sa.x - p * u_one) + 2.0 * sa.x * sa.y) + sa.y * sa.y;
  err += 2.0 * a.x * a.y;
  float z = p + err;
  float lo = err - (z * u_one - p);
  return vec2(z, lo);
}

vec3 samplePalette(float t) {
  return clamp(u_palA + u_palB * cos(TWO_PI * (u_palC * t + u_palD)), 0.0, 1.0);
}

void main() {
  vec2 offset = gl_FragCoord.xy - 0.5 * u_resolution;
  vec2 posRe = ds_add(u_centerRe, ds_mul(vec2(offset.x, 0.0), u_pixelSize));
  vec2 posIm = ds_add(u_centerIm, ds_mul(vec2(offset.y, 0.0), u_pixelSize));

  vec3 interiorColor = vec3(0.025, 0.025, 0.035);

  vec2 zx;
  vec2 zy;
  vec2 cx;
  vec2 cy;

  if (u_mode == 0) {
    // Mandelbrot main cardioid & period-2 bulb early-out with conservative margin
    float x = posRe.x;
    float y = posIm.x;
    float y2 = y * y;
    float xm = x - 0.25;
    float q = xm * xm + y2;
    if (q * (q + xm) < 0.25 * y2 - 1e-5 || (x + 1.0) * (x + 1.0) + y2 < 0.0625 - 1e-5) {
      gl_FragColor = vec4(interiorColor, 1.0);
      return;
    }

    zx = vec2(0.0);
    zy = vec2(0.0);
    cx = posRe;
    cy = posIm;
  } else {
    zx = posRe;
    zy = posIm;
    cx = u_juliaRe;
    cy = u_juliaIm;
  }

  bool escaped = false;
  int escapeIter = 0;
  float escapeMag2 = 0.0;

  for (int i = 0; i < MAX_ITER_LIMIT; i++) {
    if (i >= u_maxIter) {
      break;
    }

    vec2 zx2 = ds_sqr(zx);
    vec2 zy2 = ds_sqr(zy);
    float mag2 = zx2.x + zy2.x;

    if (mag2 > 256.0) {
      escaped = true;
      escapeIter = i;
      escapeMag2 = mag2;
      break;
    }

    vec2 zxzy = ds_mul(zx, zy);
    vec2 twoZxZy = vec2(zxzy.x * 2.0, zxzy.y * 2.0);
    vec2 nextZx = ds_add(ds_sub(zx2, zy2), cx);
    vec2 nextZy = ds_add(twoZxZy, cy);
    zx = nextZx;
    zy = nextZy;
  }

  if (!escaped) {
    gl_FragColor = vec4(interiorColor, 1.0);
    return;
  }

  float logZn = log(escapeMag2) * 0.5;
  float nu = log(max(logZn / LN2, 1e-6)) / LN2;
  float smoothIter = max(0.0, float(escapeIter) + 1.0 - nu);

  // Smooth cyclic palette mapping with subtle logarithmic compression for deep zooms
  float t = smoothIter * 0.028 + log(1.0 + smoothIter) * 0.085;
  vec3 color = samplePalette(t);

  gl_FragColor = vec4(color, 1.0);
}
`;
