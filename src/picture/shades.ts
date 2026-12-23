/** A color as lightness, chroma and hue in OKLCH, and back. Shades made there stay as vivid as the color. */
export function lch(hex: string): [number, number, number] {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b), m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b), s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
  const x = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, y = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, Math.hypot(x, y), ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360]
}
const HUES: [number, string][] = [[15, 'pink'], [38, 'red'], [75, 'orange'], [112, 'yellow'], [160, 'green'], [232, 'teal'], [280, 'blue'], [320, 'purple'], [360, 'pink']]
/** What people call a color, to tell buttons apart without seeing them. */
export function said(hex: string) {
  const [l, c, h] = lch(hex)
  return c < 0.03 ? (l > 0.9 ? 'white' : l < 0.25 ? 'black' : 'grey') : (l < 0.42 ? 'dark ' : l > 0.8 ? 'light ' : '') + HUES.find(([to]) => h <= to)![1]
}
export type Lab = [number, number, number]
const lab = (L: number, C: number, H: number): Lab => [L, C * Math.cos((H * Math.PI) / 180), C * Math.sin((H * Math.PI) / 180)]
function rgb([L, a, b]: Lab): Lab {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3, m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3, s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3
  return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s]
}
export const css = (c: Lab) => `rgb(${rgb(c).map((v) => Math.round(255 * Math.min(1, Math.max(0, v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055)))).join(' ')})`
/** The most vivid shade a screen can show at this lightness, up to what is asked. */
function shade(l: number, c: number, h: number) {
  while (c > 0 && rgb(lab(l, c, h)).some((v) => v < -0.002 || v > 1.002)) c -= 0.004
  return lab(l, c, h)
}

/** How far the light leans to a neighbor of each hue: orange to pink, yellow to orange, green to lime, blue to cyan, violet to pink. */
const LEANS: [hue: number, lean: number][] = [[0, 28], [40, -44], [75, -38], [100, -40], [145, -28], [175, -40], [215, -42], [262, -50], [292, 34], [330, -34], [360, 28]]
function lean(h: number) { const i = LEANS.findIndex(([at]) => at > h), [a, x] = LEANS[i - 1], [b, y] = LEANS[i]; return x + ((y - x) * (h - a)) / (b - a) }

/** What a picture is painted with: the color, its depth, the hue beside it, its light, the glow at the edge and the far side of the fold. */
export function shades(color: string): Lab[] {
  const [l0, c0, h] = lch(color), l = Math.min(0.72, Math.max(0.56, l0)), c = Math.max(0.15, c0 * 1.12), t = lean(h)
  // A dark orange or yellow is a brown, so those stay lighter and go to red.
  const warm = h > 25 && h < 115, cool = h >= 115 && h < 232
  return [
    shade(l, c, h),
    warm ? shade(l - 0.07, c, h - (h - 25) * 0.4) : shade(l - 0.13, c, h - t * 0.28),
    shade(l + 0.1, c, h + t * (cool ? 0.88 : -0.78)),
    shade(Math.min(0.86, l + 0.16), c * 0.88, h + t * 0.72),
    shade(0.95, 0.08, h - t * 0.25),
    shade(l - 0.055, c * 1.26, h + t * (cool ? -1.08 : 1.04)),
  ]
}
/** A light ground in the hue of a color. */
export const pale = (color: string): Lab => shade(0.9, 0.055, lch(color)[2])
