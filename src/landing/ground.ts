import { contrast, mix } from '../chart/color'

const WHITE = '#ffffff', INK = '#10181b', dark = matchMedia('(prefers-color-scheme: dark)')
let last = ''

/** Puts the page on a color. It is shaded until the words on it can be read. */
export function ground(color: string) {
  last = color
  let c = dark.matches ? mix(color, '#0f0f10', 0.45) : color
  const ink = contrast(WHITE, c) >= 3.2 ? WHITE : INK
  while (contrast(ink, c) < 5) c = mix(c, ink === WHITE ? '#000000' : WHITE, 0.05)
  const root = document.documentElement.style
  root.setProperty('--ground', c)
  root.setProperty('--on-ground', ink)
  for (const m of document.querySelectorAll('meta[name=theme-color]')) m.setAttribute('content', c)
}
dark.addEventListener('change', () => last && ground(last))
