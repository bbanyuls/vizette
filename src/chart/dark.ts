import { contrast, mix } from './color'
import type { Spec } from './types'

const SHEET = '#17181b', INK = '#ededed'
export const isDark = (background: string) => contrast(background, '#ffffff') > contrast(background, '#000000')
/** A color light enough to be seen on the dark sheet, as close to its own as that allows. */
function lift(color: string, least: number): string {
  let next = color
  for (let t = 0.08; contrast(next, SHEET) < least && t < 1; t += 0.08) next = mix(color, '#ffffff', t)
  return next
}

/** The same chart for readers in dark mode. One that is dark already stays as it is. */
export function inDark(s: Spec): Spec {
  if (isDark(s.style.background)) return s
  const mark = (c: string) => (c ? lift(c, 3.2) : c), word = (c: string) => (c ? lift(c, 4.6) : c)
  return {
    ...s,
    style: { ...s.style, background: SHEET, text: INK, muted: '#a3a4aa', grid: '#303136', palette: s.style.palette.map(mark) },
    series: Object.fromEntries(Object.entries(s.series).map(([k, v]) => [k, v.color ? { ...v, color: mark(v.color) } : v])),
    map: { ...s.map, color: mark(s.map.color) },
    words: s.words.map((w) => ({ ...w, color: w.mark ? mark(w.color) : word(w.color) })), notes: s.notes.map((n) => ({ ...n, color: word(n.color) })),
    overlays: s.overlays.map((x) => ({ ...x, color: mark(x.color) })), fills: s.fills.map((x) => ({ ...x, color: mark(x.color), below: mark(x.below) })),
  }
}

const COLOR = /#[0-9a-f]{6}\b/gi
/**
 * Two drawings of one page that differ in color alone, as one page. Colors that differ become variables,
 * and the reader's own setting chooses their values. The light page alone when the two do not line up.
 */
export function bothWays(light: string, dark: string): string {
  const other = dark.match(COLOR) ?? [], own = light.match(COLOR) ?? []
  if (own.length !== other.length) return light
  const names = new Map<string, string>()
  let i = 0
  const page = light.replace(COLOR, (c) => {
    const d = other[i++], pair = c + d
    if (c.toLowerCase() === d.toLowerCase()) return c
    if (!names.has(pair)) names.set(pair, `--c${names.size}`)
    return `var(${names.get(pair)})`
  })
  if (!names.size) return light
  const sheet = (from: number) => `:root{${[...names].map(([pair, name]) => `${name}:${pair.slice(from, from + 7)}`).join(';')}}`
  return page.replace('<style>', () => `<style>${sheet(0)}@media (prefers-color-scheme:dark){${sheet(7)}}`)
}
