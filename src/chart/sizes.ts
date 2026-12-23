import { render } from './render'
import { sized } from './themes'
import { isFlat, type Spec } from './types'

/**
 * Where a picture goes, with the size that place asks for. `scale` is how many pixels one unit of the sheet gets.
 * `clear` stays empty above and below, where Instagram puts the account and the reply field over a story.
 * `by` is how much larger text has to be where the picture is shown small, as in a feed.
 */
export const PLACES: { name: string; width: number; height: number; scale: number; clear?: [number, number]; by?: number }[] = [
  { name: 'LinkedIn post', width: 1200, height: 1200, scale: 1 },
  { name: 'LinkedIn link', width: 1200, height: 627, scale: 1, by: 1.5 },
  { name: 'Instagram post', width: 1080, height: 1350, scale: 1 },
  { name: 'Instagram story', width: 1080, height: 1920, scale: 1, clear: [250, 340] },
  { name: 'Article', width: 720, height: 460, scale: 2 },
  { name: 'Presentation', width: 1600, height: 900, scale: 2 },
]

/** The chart for a place, with text as large as `by` asks for, or less when the names of its rows would have no room. */
export function placed(s: Spec, width: number, height: number, by = 1): Spec {
  for (let k = by; ; k *= 0.9) {
    const made = sized(s, width, height, k), names = isFlat(s.type) && k > by * 0.5 ? /data-part="labels"[^>]*>([\s\S]*?)<\/g>/.exec(render(made, { edit: true }))?.[1] ?? '' : ''
    if (![...names.matchAll(/font-size="([\d.]+)"/g)].some(([, n]) => Number(n) < made.style.textSize)) return made
  }
}
