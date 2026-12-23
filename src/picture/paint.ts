import { css, type Lab } from './shades'

/** Heights from 0 to 1 at `POINTS` places from left to right: the line in front, and two behind it. */
export type Lines = [number[], number[], number[]]
export type Scene = { lines: Lines; from: Lab[]; to: Lab[]; at: [number, number]; open: number; seed: number }
export const POINTS = 48
/** The height that puts the edge at a place in the picture, where 0 is the bottom and 1 the top. */
export const heightOf = (place: number) => (place - 0.14) / 0.64

const VERTEX = `#version 300 es
in vec2 a; out vec2 uv; void main() { uv = a * .5 + .5; gl_Position = vec4(a, 0, 1); }`

/* A fold has one edge that is nearly sharp and a long soft side, like light on cloth. The first fold is the line itself. */
const FRAGMENT = `#version 300 es
precision highp float;
in vec2 uv; out vec4 o;
uniform vec2 size; uniform float scale, seed, open; uniform vec2 press; uniform vec4 line[${POINTS}]; uniform vec3 before[6], after[6];
vec3 rgb(vec3 c) {
  vec3 q = vec3(c.x + .3963377774 * c.y + .2158037573 * c.z, c.x - .1055613458 * c.y - .0638541728 * c.z, c.x - .0894841775 * c.y - 1.291485548 * c.z); q = q * q * q;
  vec3 l = clamp(vec3(4.0767416621 * q.x - 3.3077115913 * q.y + .2309699292 * q.z, -1.2684380046 * q.x + 2.6097574011 * q.y - .3413193965 * q.z, -.0041960863 * q.x - .7034186147 * q.y + 1.707614701 * q.z), 0., 1.);
  return mix(l * 12.92, 1.055 * pow(l, vec3(1. / 2.4)) - .055, step(.0031308, l));
}
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * f * (f * (f * 6. - 15.) + 10.); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
vec3 at(float x) {
  x = clamp(x, 0., 1.) * ${POINTS - 1}.; int i = int(min(floor(x), ${POINTS - 2}.)); float f = x - float(i);
  vec3 a = line[max(i - 1, 0)].xyz, b = line[i].xyz, c = line[i + 1].xyz, d = line[min(i + 2, ${POINTS - 1})].xyz;
  return b + .5 * f * (c - a + f * (2. * a - 5. * b + 4. * c - d + f * (3. * (b - c) + d - a)));
}
/* How soft the edge is changes along the way. */
float soft(float x, float k, float least, float most) { return mix(least, most, smoothstep(.3, .85, noise(vec2(x * 2.6 + k * 5.3, seed + k)))); }
void main() {
  vec2 p = uv, px = uv * size; float wide = size.x / size.y;
  float drift = (noise(vec2(p.x * wide * .8, p.y * 1.1) + seed) - .5);
  vec2 q = vec2(p.x + (p.y - .5) * .1, p.y);
  vec3 h = vec3(at(p.x).x, at(q.x).yz);
  float far = length((uv - press) * vec2(wide, 1.)) + drift * .5, near = 1. - smoothstep(open - .24, open, far);
  vec3 c[6]; for (int i = 0; i < 6; i++) c[i] = mix(before[i], after[i], near);

  /* Two broad, offset arcs let light reach the margins of the sheet.
     Their middle follows the other series but the leading edge stays exact. */
  float x = p.x, side = sin(seed * 1.7), bend = (x - .45) * (x - .45);
  float sky = p.y - (.59 + .14 * h.z + .68 * bend - .54 * (x - .5) * side + .14 * drift);
  float rim = soft(x, 2., .014, .12);
  vec3 col = mix(c[5], c[0], smoothstep(.08, .68, x + .2 * drift));
  col = mix(col, c[3], .84 * exp(-abs(sky) * 6.));
  col = mix(col, c[4], .91 * smoothstep(-rim, .006, sky) * exp(-max(sky, 0.) * 9.));
  col = mix(col, c[2], .96 * smoothstep(.24, .9, x + .25 * drift + sky * .35));

  float d = p.y - (.14 + h.x * .64), edge = soft(x, 0., .004, .085);
  col = mix(col, c[3], .8 * exp(-max(d, 0.) * 4.));
  col = mix(col, c[4], .78 * exp(-max(d, 0.) * 13.));

  float fold = p.y - (.02 + .16 * h.y + .78 * bend - .37 * (x - .5) * side + .08 * drift);
  vec3 land = mix(c[0], c[1], .9 * exp(-abs(d) * 5.));
  land = mix(land, c[5], .72 * smoothstep(.38, 1.1, x - .5 * d + drift * .2));
  land = mix(land, c[2], .84 * exp(-abs(fold) * 5.) * (1. - smoothstep(.12, .68, x)));
  land = mix(land, c[3], .82 * (1. - smoothstep(-.01, soft(x, 4., .008, .135), fold)) * exp(-abs(fold) * 9.));
  col = mix(land, col, smoothstep(-edge, edge * .45, d));

  vec2 g = floor(px / scale * 1.25); float grain = hash(g) + hash(g + 71.) - 1., paper = noise(px / scale / 2.6) + noise(px / scale / 7.) - 1.;
  o = vec4(rgb(col) + grain * .018 + paper * .006, 1.);
}`

/** One hidden canvas paints every picture, which is then copied. Browsers allow only a few of these at a time. */
let painter: { gl: WebGL2RenderingContext; to: (name: string) => WebGLUniformLocation | null } | null | undefined
function start() {
  const gl = document.createElement('canvas').getContext('webgl2', { antialias: false, preserveDrawingBuffer: true }), program = gl?.createProgram()
  if (!gl || !program) return null
  for (const [type, text] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]] as const) { const s = gl.createShader(type)!; gl.shaderSource(s, text); gl.compileShader(s); gl.attachShader(program, s) }
  gl.bindAttribLocation(program, 0, 'a'); gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) { console.error(gl.getProgramInfoLog(program)); return null }
  gl.useProgram(program); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)
  const known = new Map<string, WebGLUniformLocation | null>()
  gl.canvas.addEventListener('webglcontextlost', () => { painter = undefined })
  return { gl, to: (name: string) => { if (!known.has(name)) known.set(name, gl.getUniformLocation(program, name)); return known.get(name)! } }
}

/** Paints a scene into a canvas, with grain of `scale` pixels. Without WebGL the canvas stays clear, and shows the plain gradient behind it. */
export function paint(canvas: HTMLCanvasElement, s: Scene, scale = canvas.width / canvas.clientWidth) {
  if (painter === undefined) painter = start()
  const { width: w, height: h } = canvas
  if (!painter || !w || !h) return
  const { gl, to } = painter, own = gl.canvas as HTMLCanvasElement
  if (own.width !== w || own.height !== h) { own.width = w; own.height = h; gl.viewport(0, 0, w, h) }
  gl.uniform2f(to('size'), w, h); gl.uniform1f(to('scale'), scale); gl.uniform1f(to('seed'), s.seed); gl.uniform1f(to('open'), s.open); gl.uniform2f(to('press'), ...s.at)
  gl.uniform4fv(to('line'), s.lines[0].flatMap((v, i) => [v, s.lines[1][i], s.lines[2][i], 0])); gl.uniform3fv(to('before'), s.from.flat()); gl.uniform3fv(to('after'), s.to.flat())
  gl.drawArrays(gl.TRIANGLES, 0, 3)
  canvas.getContext('2d')!.drawImage(own, 0, 0)
}
/** What a canvas shows when it does not move to another scene. */
export const settled = (lines: Lines, colors: Lab[], seed = 4.4): Scene => ({ lines, from: colors, to: colors, at: [0.5, 0.5], open: 9, seed })
/** The same color order on small swatches and on browsers without WebGL. */
export const gradientAngle = 145
export const gradientStops = [[0, 5], [0.26, 3], [0.39, 4], [0.54, 2], [0.76, 0], [1, 5]] as const
export const plain = (c: Lab[]) => `linear-gradient(${gradientAngle}deg, ${gradientStops.map(([at, i]) => `${css(c[i])} ${at * 100}%`).join(', ')})`
