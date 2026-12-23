import { contrast } from '../chart/color'

const WHITE = '#ffffff', INK = '#10181b', dark = matchMedia('(prefers-color-scheme: dark)')
let last = ''

/** A color as lightness, chroma and hue in OKLCH, and back. Shades made there stay as vivid as the color. */
function lch(hex: string): [number, number, number] {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b), m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b), s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
  const x = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, y = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, Math.hypot(x, y), ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360]
}
function hex(L: number, C: number, H: number) {
  const x = C * Math.cos((H * Math.PI) / 180), y = C * Math.sin((H * Math.PI) / 180), l = (L + 0.3963377774 * x + 0.2158037573 * y) ** 3, m = (L - 0.1055613458 * x - 0.0638541728 * y) ** 3, s = (L - 0.0894841775 * x - 1.291485548 * y) ** 3
  return '#' + [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s]
    .map((v) => Math.round(255 * Math.min(1, Math.max(0, v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055))).toString(16).padStart(2, '0')).join('')
}

/** Puts the page on a color, shaded until the words on it can be read. From there the sky turns to the hues beside it, see landing.css. */
export function ground(color: string) {
  last = color
  let [l, c, h] = lch(color)
  const warm = h > 20 && h < 115, pink = h <= 20 || h >= 320, blue = h > 200 && h < 320
  const ink = dark.matches || contrast(WHITE, color) >= (blue ? 2.6 : 4) ? WHITE : INK
  const asked = [l, c, h].join()
  c = Math.max(c, 0.1)
  // A dark orange or yellow is a brown, so in the dark they glow red first.
  if (dark.matches) { l = Math.min(l, 0.42); c = warm ? 0.15 : Math.min(c, 0.15); if (warm) h = 20 + (h - 20) * 0.2 }
  while (contrast(ink, hex(l, c, h)) < 5) l += ink === WHITE ? -0.01 : 0.01
  const root = document.documentElement.style, made = [l, c, h].join() === asked ? color : hex(l, c, h)
  root.setProperty('--ground', made)
  root.setProperty('--on-ground', ink)
  // Warm ones set by way of red, pink ones go to violet, and the others by way of blue. None goes through the greens.
  root.setProperty('--turn', String(warm ? -80 : pink ? -60 : 80))
  for (const m of document.querySelectorAll('meta[name=theme-color]')) m.setAttribute('content', made)
}
dark.addEventListener('change', () => last && ground(last))
