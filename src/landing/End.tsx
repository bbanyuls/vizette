import { useMemo, useSyncExternalStore, type ComponentProps } from 'react'
import type { Spec } from '../chart/types'
import { Art, useLines } from '../picture/Art'
import { shades } from '../picture/shades'
import { samples } from '../samples'
import { front } from './changed'
import { useShown } from './dark'
import { Sheet } from './Sheet'

const high = (w: number) => Math.max(260, Math.min(420, w * 0.88))

/** The charts a visitor would find in the editor, with the one from the top of the page in front. */
export function End() {
  const now = useSyncExternalStore(front.hear, front.get)
  return now && <Shelf {...now} />
}
const Kept = ({ spec, ...rest }: ComponentProps<typeof Sheet>) => <Sheet spec={useShown(spec)} {...rest} />
function Shelf({ spec, name, color }: { spec: Spec; name?: string; color: string }) {
  const { lines, onDrawn } = useLines(spec, name, true), others = useMemo(() => samples().filter((s) => s.id !== spec.id && s.title !== spec.title).slice(0, 3), [spec.id, spec.title])
  return (
    <>
      <Art lines={lines} colors={shades(color)} seed={5.2} />
      <ul className="shelf">{[spec, ...others].map((s, i) => <li key={i}><Kept spec={s} height={high} {...(!i && { onDrawn })} /></li>)}</ul>
    </>
  )
}
