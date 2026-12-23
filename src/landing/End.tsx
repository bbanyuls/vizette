import { useSyncExternalStore } from 'react'
import type { Spec } from '../chart/types'
import { Art, useLines } from '../picture/Art'
import { shades } from '../picture/shades'
import { front } from './changed'
import { Sheet } from './Sheet'

/** The chart from the top of the page, with everything that was changed about it. */
export function End() {
  const now = useSyncExternalStore(front.hear, front.get)
  return now && <Mine {...now} />
}
function Mine({ spec, name, color }: { spec: Spec; name?: string; color: string }) {
  const { lines, onDrawn } = useLines(spec, name)
  return <><Art lines={lines} colors={shades(color)} seed={5.2} /><Sheet spec={spec} onDrawn={onDrawn} height={(w) => Math.max(330, Math.min(520, w * 0.66))} /></>
}
