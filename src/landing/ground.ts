import { contrast } from '../chart/color'

const WHITE = '#ffffff', INK = '#10181b', dark = matchMedia('(prefers-color-scheme: dark)')
let last = { color: '', dark: false }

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

/** Where the page was pressed last, for a new sky to open from there. */
let press = { x: 0, y: 0, at: -1e9 }
addEventListener('pointerdown', (e) => { press = { x: e.clientX, y: e.clientY, at: performance.now() } }, true)

const LASTS = 700
/** Lays a new sky over the old one and opens it as a circle, so that two colors never mix. The words change when its edge gets to them. */
function open(vars: Record<string, string>, ink: string) {
  const sky = document.querySelector('.sky')!, root = document.documentElement.style, next = document.createElement('i'), first = !sky.childElementCount
  for (const [k, v] of Object.entries(vars)) { next.style.setProperty(k, v); root.setProperty(k, v) }
  sky.append(next)
  const box = sky.getBoundingClientRect(), told = performance.now() - press.at < 500
  if (first || box.bottom < 0 || matchMedia('(prefers-reduced-motion: reduce)').matches) { root.setProperty('--on-ground', ink); sky.replaceChildren(next); return }
  const x = told ? press.x - box.x : box.width / 2, y = told ? press.y - box.y : box.height * 0.6, far = Math.hypot(Math.max(x, box.width - x), Math.max(y, box.height - y))
  const title = document.querySelector('.hero h1')!.getBoundingClientRect(), away = Math.hypot(title.x + title.width / 2 - box.x - x, title.y + title.height / 2 - box.y - y)
  next.animate({ clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${far}px at ${x}px ${y}px)`] }, { duration: LASTS, easing: 'cubic-bezier(.33, 0, .67, 1)' }).finished.then(() => { while (sky.firstElementChild !== next && sky.contains(next)) sky.firstElementChild!.remove() }).catch(() => {})
  clearTimeout(inked)
  // Half of the way takes half of the time with this easing, and the ends are close enough.
  inked = window.setTimeout(() => root.setProperty('--on-ground', ink), LASTS * (0.2 + 0.6 * (away / far)))
}
let inked = 0

/** Puts the page on a color, shaded until the words on it can be read. Its lights have the hues beside it, see landing.css. */
export function ground(color: string) {
  if (color === last.color && dark.matches === last.dark) return
  last = { color, dark: dark.matches }
  let [l, c, h] = lch(color)
  const warm = h > 20 && h < 115, pink = h <= 20 || h >= 320, blue = h > 200 && h < 320
  const ink = dark.matches || contrast(WHITE, color) >= (blue ? 2.6 : 4) ? WHITE : INK
  const asked = [l, c, h].join()
  c = Math.max(c, 0.1)
  // A dark orange or yellow is a brown unless it stays bright, and leans to red a little.
  if (dark.matches) { l = Math.min(l, warm ? 0.54 : 0.42); c = warm ? 0.16 : Math.min(c, 0.15); if (warm) h -= (h - 20) * 0.25 }
  while (contrast(ink, hex(l, c, h)) < 5) l += ink === WHITE ? -0.01 : 0.01
  const made = [l, c, h].join() === asked ? color : hex(l, c, h)
  // Warm ones set by way of red, pink ones go to violet, and the others by way of blue. The sun is on the other side.
  open({ '--ground': made, '--turn': String(warm ? -80 : pink ? -60 : 80), '--sun': String(Math.round(warm ? 82 : pink ? 45 : h - 38)) }, ink)
  for (const m of document.querySelectorAll('meta[name=theme-color]')) m.setAttribute('content', made)
}
dark.addEventListener('change', () => last.color && ground(last.color))
