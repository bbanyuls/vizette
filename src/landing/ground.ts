import { contrast, mix } from '../chart/color'

const WHITE = '#ffffff', INK = '#10181b', dark = matchMedia('(prefers-color-scheme: dark)')
let last = ''

/** The hue of a color in OKLCH, in degrees. */
function hue(hex: string) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
  const l = Math.cbrt(0.4122 * r + 0.5363 * g + 0.0815 * b), m = Math.cbrt(0.2119 * r + 0.6807 * g + 0.1074 * b), s = Math.cbrt(0.0883 * r + 0.2817 * g + 0.63 * b)
  return ((Math.atan2(0.0259 * l + 0.7828 * m - 0.8087 * s, 1.978 * l - 2.4286 * m + 0.4506 * s) * 180) / Math.PI + 360) % 360
}

/** Puts the page on a color, shaded until the words on it can be read. From there the sky turns to the hues beside it, see landing.css. */
export function ground(color: string) {
  last = color
  const h = hue(color), yellow = h > 60 && h < 115
  // A dark yellow is a brown, so in the dark it leans to orange first.
  let c = dark.matches ? mix(yellow ? mix(color, '#d9480f', 0.65) : color, '#0f0f10', 0.45) : color
  const ink = dark.matches || (!yellow && contrast(WHITE, c) >= 3.2) ? WHITE : INK
  while (contrast(ink, c) < 5) c = mix(c, ink === WHITE ? '#000000' : WHITE, 0.05)
  const root = document.documentElement.style
  root.setProperty('--ground', c)
  root.setProperty('--on-ground', ink)
  // Always by way of red or blue to pink, never through the greens.
  root.setProperty('--turn', String(h > 20 && h < 115 ? -80 : 80))
  for (const m of document.querySelectorAll('meta[name=theme-color]')) m.setAttribute('content', c)
}
dark.addEventListener('change', () => last && ground(last))
