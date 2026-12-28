/**
 * The shaders. The glass is one pass: the page behind a sheet, bent along its
 * edge, softened, toned, held to the tone the sheet promised, and lit. All but
 * that promise follows Apple's (QuartzCore's `glassBackground` and the
 * highlight over it), as documented by ktiays in IPR (MIT,
 * github.com/ktiays/IPR). Distances are CSS pixels, negative inside.
 */

/** One rectangle, given in the target's pixels. */
export const rectangle = `#version 300 es
uniform vec4 uRect;
uniform vec2 uTarget;
out vec2 vUnit;
void main() {
  vUnit = vec2(gl_VertexID & 1, gl_VertexID >> 1);
  vec2 position = (uRect.xy + vUnit * uRect.zw) / uTarget * 2.0 - 1.0;
  gl_Position = vec4(position, 0.0, 1.0);
}
`;

/**
 * One level of the blur chain: a 13 tap diamond over the level above, whose
 * repeated use is a Gaussian. The weights are QuartzCore's.
 */
export const blur = `#version 300 es
precision highp float;
uniform sampler2D uImage;
uniform vec2 uTexel;
uniform float uLevel;
in vec2 vUnit;
out vec4 color;
vec4 tap(float x, float y) { return textureLod(uImage, vUnit + vec2(x, y) * uTexel, uLevel); }
void main() {
  color = tap(0.0, 0.0) * 0.105004
    + (tap(-1.0, 0.0) + tap(1.0, 0.0) + tap(0.0, -1.0) + tap(0.0, 1.0)) * 0.089989
    + (tap(-1.0, -1.0) + tap(1.0, -1.0) + tap(-1.0, 1.0) + tap(1.0, 1.0)) * 0.077120
    + (tap(-2.0, 0.0) + tap(2.0, 0.0) + tap(0.0, -2.0) + tap(0.0, 2.0)) * 0.056640;
}
`;

/** How much of a pixel is inside a rounded clip: its centre and half size, in target pixels, and its radius. */
const clip = `
uniform vec4 uClip;
uniform float uClipRadius;
uniform float uOpacity;
float inside() {
  vec2 q = abs(gl_FragCoord.xy - uClip.xy) - uClip.zw + uClipRadius;
  float distance = min(max(q.x, q.y), 0.0) + length(max(q, 0.0)) - uClipRadius;
  return clamp(0.5 - distance, 0.0, 1.0) * uOpacity;
}
`;

/** Which level of a blur chain a radius in texels takes. */
const level = `
float levelOf(float radius) {
  float texels = radius * 1.6;
  return max(0.0, log2(texels < 2.0 ? texels * 0.5 + 1.0 : texels));
}
`;

/** One piece of the page, put into what's behind a sheet. */
export const tile = `#version 300 es
precision highp float;
uniform sampler2D uImage;
uniform vec4 uSource;
in vec2 vUnit;
out vec4 color;
${clip}
void main() { color = texture(uImage, uSource.xy + vUnit * uSource.zw) * inside(); }
`;

/** What an element with a `backdrop-filter` does to what's behind it: a blur, then three rows of red, green, blue and bias. */
export const frost = `#version 300 es
precision highp float;
uniform sampler2D uImage;
uniform float uBlur;
uniform vec4 uColor[3];
in vec2 vUnit;
out vec4 color;
${clip}
${level}
void main() {
  vec4 soft = textureLod(uImage, vUnit, levelOf(uBlur));
  vec4 c = vec4(soft.rgb / max(soft.a, 1e-4), 1.0);
  c.rgb = clamp(vec3(dot(uColor[0], c), dot(uColor[1], c), dot(uColor[2], c)), 0.0, 1.0);
  color = mix(textureLod(uImage, vUnit, 0.0), vec4(c.rgb * soft.a, soft.a), inside());
}
`;

/** A sheet. Its uniforms are the fields of a `Look` (optics.ts), and where it is. */
export const glass = `#version 300 es
precision highp float;

uniform sampler2D uPage;
// Pixels to CSS pixels in the sheet's own space, and from there to the page's texture: scale xy, offset zw.
uniform vec4 uFragment;
uniform vec4 uMap;
// Texels of the page per CSS pixel, and CSS pixels per pixel of the display.
uniform float uDensity;
uniform float uPixel;

uniform vec4 uShape;
uniform vec4 uRadii;
uniform float uLean;
uniform vec2 uInner;
uniform vec4 uOuter;
uniform vec4 uBlur;
uniform vec4 uFrost;
uniform vec4 uFace;
uniform vec2 uRange;
uniform vec4 uBleed;
uniform vec4 uFill;
uniform vec3 uPromise;
uniform vec2 uRim;
uniform vec3 uLit;
uniform vec3 uGlint;
uniform float uShown;

out vec4 color;

const vec3 LUMA = vec3(0.2126, 0.7152, 0.0722);
float unit(float value) { return clamp(value, 0.0, 1.0); }
${level}

// ---- The shape ----

// The distance to the edge, and the direction away from the middle: the edge's normal, turning around its corners.
vec3 field(vec2 p) {
  vec2 local = p - uShape.xy;
  vec2 side = vec2(local.x < 0.0 ? -1.0 : 1.0, local.y < 0.0 ? -1.0 : 1.0);
  float radius = side.y < 0.0 ? (side.x < 0.0 ? uRadii.x : uRadii.y) : (side.x < 0.0 ? uRadii.w : uRadii.z);
  vec2 q = abs(local) - uShape.zw + radius;
  float distance = min(max(q.x, q.y), 0.0) + length(max(q, 0.0)) - radius;
  // As far in as the bevel goes, so it turns with the corner however sharp that is.
  vec2 turn = q + max(radius, uInner.y) - radius;
  vec2 normal = max(turn.x, turn.y) > 0.0 ? normalize(max(turn, 0.0)) : (turn.x > turn.y ? vec2(1.0, 0.0) : vec2(0.0, 1.0));
  normal *= side;
  vec2 ellipse = vec2(local.x, uShape.z * local.y / uShape.w);
  if (uLean > 0.0 && dot(ellipse, ellipse) > 0.0) normal = normalize(mix(normal, normalize(ellipse), uLean));
  return vec3(distance, normal);
}

// ---- What shows through ----

vec3 page(vec2 p, float radius) {
  vec4 c = textureLod(uPage, p * uMap.xy + uMap.zw, levelOf(radius * uDensity));
  return c.rgb / max(c.a, 1e-4);
}

// A quarter circle's worth of bend, strongest at the edge and gone at a depth.
float bend(float depth, vec2 ray) {
  float s = unit(depth / ray.y);
  return ray.x * (1.0 - sqrt((2.0 - s) * s));
}

// How soft it is at a distance from the edge: less towards it, more past it.
float softness(float distance) {
  float share = mix(uBlur.z, uBlur.w, unit((distance + uBlur.y) / max(uBlur.y - 1.0, 1e-3)));
  share += (0.5 - uBlur.w) * unit(distance + 1.0);
  if (distance >= 0.0) share += 0.5;
  return uBlur.x * share;
}

// Black and white become the ones given, with everything between them, as vivid as told.
vec3 toned(vec3 c, float white, float black, float vivid) {
  return dot(c, LUMA) * (white - black - vivid) + vivid * c + black;
}
vec3 tone(vec3 c) {
  float luma = dot(c, LUMA);
  float scale = unit(1.0 - luma * (1.0 - uRange.x));
  c = mix(vec3(scale * luma), scale * c, 1.0 + 0.3 * (1.0 - scale));
  return mix(toned(c, uFace.x, uFace.y, uFace.z), vec3(1.0), uFace.w);
}

// How much of a soft edge is behind a point this many blurs away from it.
float falloff(float z) {
  z = clamp(z, -2.0, 2.0);
  float s = z * z;
  return unit(0.5 + z * ((((-0.0005269 * s + 0.0076296) * s - 0.0482727) * s + 0.1836938) * s - 0.565899));
}

vec3 through(vec2 p, vec3 shape) {
  float inner = bend(-shape.x, uInner);
  vec3 c = page(p + inner * shape.yz, softness(shape.x + inner));
  if (uFrost.w > 0.0) {
    // Not bent and softer, over the bent one: it evens out what's darker than it on a dark sheet, lighter on a light one.
    vec3 soft = page(p, uFrost.x);
    c = uFrost.z * max(c, soft) + uFrost.y * min(c, soft) + (1.0 - uFrost.y - uFrost.z) * c;
    c = mix(c, soft, uFrost.w);
  }
  float edge = uOuter.z * unit(shape.x + 1.0);
  if (edge > 0.0) {
    float outer = bend(-shape.x, uOuter.xy);
    c = mix(c, page(p + outer * shape.yz, softness(shape.x + outer)), edge);
  }
  c = tone(c);
  if (uBleed.z > 0.0) {
    // What's beyond the edge shows in a large sheet, all along it.
    vec3 beyond = page(p + bend(-shape.x, uBleed.xx) * shape.yz, uBleed.y);
    beyond = toned(beyond, mix(0.5, 1.0, uBleed.w), mix(0.125, 0.9, uBleed.w), mix(1.0, 1.2, uBleed.w));
    float luma = unit(dot(c, LUMA));
    float amount = mix(1.0 - luma, luma, uBleed.w);
    amount *= amount;
    c = mix(c, beyond, amount * amount * uBleed.z);
  }
  if (uOuter.w > 0.0) {
    // A soft shade inside the edge, thicker at the top.
    float d = field(p - vec2(0.0, 8.0)).x / 5.0;
    c *= 1.0 - uOuter.w * unit(falloff(d * 0.70710678) - falloff((d + 0.8) * 0.70710678));
  }
  return clamp(c + uRange.y, 0.0, 1.0);
}

// ---- The tone it promised ----

vec3 decoded(vec3 c) { return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(0.04045, c)); }
vec3 encoded(vec3 c) { return mix(c * 12.92, 1.055 * pow(max(c, vec3(1e-6)), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }

// A color, linear, at another luminance: as vivid as it was, and past what sRGB has of it, with white.
vec3 at(vec3 light, float y, float target) {
  light = max(light, vec3(1e-5));
  vec3 c = light * min(target / max(y, 1e-5), 1.0 / max(light.r, max(light.g, light.b)));
  float now = dot(c, LUMA);
  return mix(c, vec3(1.0), unit((target - now) / max(1.0 - now, 1e-4)));
}

/**
 * Holds each point to the tone every ink on the sheet was found for: black
 * behind a light sheet, and white behind a dark one, land on it exactly, and
 * what's within most of the way there passes as it is. One opacity for the
 * whole sheet has to be the one for its worst point; here each has its own.
 */
const float FREE = 0.92;
vec3 kept(vec3 c) {
  vec3 light = decoded(c);
  float y = dot(light, LUMA);
  bool up = uPromise.y > 0.5;
  // How far a point is from the good end, and how far it may be.
  float from = up ? 1.0 - encoded(vec3(y)).x : encoded(vec3(y)).x;
  float limit = up ? 1.0 - uPromise.x : uPromise.x;
  float free = FREE * limit;
  float past = max(0.0, from - free);
  float to = from - past + past / (1.0 + past * max(0.0, 1.0 / max(limit - free, 1e-4) - 1.0 / max(uPromise.z - free, 1e-4)));
  to = min(to, limit);
  if (to >= from) return c;
  float target = decoded(vec3(up ? 1.0 - to : to)).x;
  return encoded(at(light, y, target));
}

// What light adds inside the sheet stops at the same tone.
vec3 held(vec3 c) {
  vec3 light = decoded(c);
  float y = dot(light, LUMA);
  float limit = decoded(vec3(uPromise.x)).x;
  if (uPromise.y > 0.5) return y < limit ? encoded(at(light, y, limit)) : c;
  return y > limit ? encoded(at(light, y, limit)) : c;
}

// ---- The light on its edge ----

// A light's strength from its coverage: the amount, where that's half.
float shine(float value, float amount) { return value / ((1.0 - value) * (1.0 / amount - 2.0) + 1.0); }

// A lit band along the top (up 1) or the bottom (-1), as wide as its height.
float lobe(float depth, float height, float cosine, float facing) {
  return unit(depth / uPixel + 0.5) * unit((height - depth) / uPixel + 0.5) * unit((facing - cosine) / (1.0 - cosine));
}

// The dark hairline just outside it, strongest on its left and right: a pixel of the display, and more of one on a finer display.
float rim(float distance, vec2 normal) {
  float wide = uPixel < 0.5 ? 1.6 : 1.0;
  vec2 lobes = clamp((vec2(normal.x, -normal.x) - uRim.x) / (1.0 - uRim.x), 0.0, 1.0);
  lobes *= unit(0.5 + distance / uPixel) * unit(wide + 0.5 - distance / uPixel);
  return uRim.y * (shine(lobes.x, 0.4) + shine(lobes.y, 0.4));
}
vec3 deepen(vec3 c, float hairline) { return c * (1.0 - (uPixel < 0.5 ? 0.3 : 0.25) * hairline * (3.0 - 2.0 * c)); }

void main() {
  vec2 p = gl_FragCoord.xy * uFragment.xy + uFragment.zw;
  vec3 shape = field(p);
  float distance = shape.x;
  float covered = unit(0.5 - distance / uPixel);
  vec4 result = vec4(0.0);
  if (covered > 0.0) result = vec4(kept(mix(through(p, shape), uFill.rgb, uFill.a)), 1.0) * covered;

  float hairline = rim(distance, shape.yz);
  if (hairline > 1e-5) {
    // Partly outside the sheet, where it deepens the page itself.
    vec3 behind = vec3(0.0);
    vec3 c = deepen(result.rgb, hairline);
    if (result.a < 1.0) {
      behind = page(p, 0.0);
      c += deepen(mix(behind, min(tone(behind), behind), hairline), hairline) * (1.0 - result.a);
    }
    float a = result.a + (1.0 - result.a) * unit(hairline);
    result = vec4(c - (1.0 - a) * behind, a);
  }

  if (uLit.z > 0.0 && distance < uPixel) {
    float wide = 0.0;
    float line = 0.0;
    for (float up = -1.0; up < 2.0; up += 2.0) {
      float facing = shape.z * up;
      float inwards = unit(-distance);
      line += lobe(-distance, 1.0, uLit.x, facing) * (inwards < 1.0 ? 1.0 - 0.75 * inwards : 0.0);
      wide += shine(lobe(-distance, 8.0, uLit.y, facing) * (1.0 - unit(-distance / 8.0)), 0.075);
    }
    // It brightens what's there and deepens its color, rather than laying white over it.
    float luma = dot(result.rgb, LUMA);
    vec3 bright = clamp(uGlint.x * (result.rgb - luma) + uGlint.y * luma + uGlint.z * result.a, 0.0, result.a);
    vec3 lit = mix(result.rgb, bright, unit(wide * uLit.z));
    // Only the line on the very edge, where nothing is read, may be past the tone it promised.
    if (distance < -uPixel) lit = held(lit);
    result.rgb = mix(lit, bright, unit(line * uLit.z));
  }

  color = clamp(result, 0.0, 1.0) * uShown;
}
`;
