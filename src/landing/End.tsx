import { useMemo, useSyncExternalStore } from 'react'
import type { Spec } from '../chart/types'
import { Art, useLines } from '../picture/Art'
import { shades } from '../picture/shades'
import { samples } from '../samples'
import { front } from './changed'
import { Sheet } from './Sheet'

/** Every sheet on the shelf is a small picture of the whole chart. */
const WIDE = 720, HIGH = 460, high = (w: number) => (w * HIGH) / WIDE

/** The charts a visitor would find in the editor, with the one from the top of the page in front. */
export function End() {
  const now = useSyncExternalStore(front.hear, front.get)
  return now && <Shelf {...now} />
}
function Shelf({ spec, name, color }: { spec: Spec; name?: string; color: string }) {
  const { lines, onDrawn } = useLines(spec, name, true), others = useMemo(() => samples().filter((s) => s.id !== spec.id && s.title !== spec.title).slice(0, 5), [spec.id, spec.title])
  return (
    <>
      <Art lines={lines} colors={shades(color)} seed={5.2} />
      <ul className="shelf">{[spec, ...others].map((s, i) => <li key={i}><Sheet spec={s} at={{ w: WIDE, h: HIGH }} height={high} {...(!i && { onDrawn })} /></li>)}</ul>
    </>
  )
}
