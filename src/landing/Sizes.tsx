import { Heart, PaperPlaneTilt } from '@phosphor-icons/react'
import { useDeferredValue, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { onColor } from '../chart/color'
import { PLACES } from '../chart/sizes'
import { samples } from '../samples'
import { changed } from './changed'
import { Art } from '../picture/Art'
import { colorIn, linesOf } from '../picture/lines'
import { shades } from '../picture/shades'
import { Sheet } from './Sheet'

const SHOWN = ['Presentation', 'LinkedIn post', 'Instagram post', 'Instagram story'].map((name) => PLACES.find((p) => p.name === name)!)
/** `clear` is how much of the space that a story leaves free is there, from 0 to 1. */
type Size = { w: number; h: number; clear: number }
const [ABOVE, BELOW] = SHOWN[3].clear!.map((n) => n / SHOWN[3].height)

/** One chart whose corner can be pulled. It is laid out again for every size on the way. */
export function Sizes() {
  // The chart that was changed at the top of the page comes along.
  const [first] = useState(() => samples().find((s) => s.type === 'column-stacked')!), spec = useDeferredValue(useSyncExternalStore(changed.hear, changed.get)) ?? first
  const stage = useRef<HTMLDivElement>(null), [place, setPlace] = useState(innerWidth < 1080 ? 1 : 0), [size, setSize] = useState<Size>({ w: 0, h: 0, clear: 0 }), now = useRef(size), moving = useRef(0), pulled = useRef<{ x: number; y: number; from: Size } | null>(null)
  const lines = useMemo(() => linesOf(spec), [spec]), colors = useMemo(() => shades(colorIn(spec)), [spec])
  const put = (s: Size) => { now.current = s; setSize(s) }
  const most = () => { const { paddingInlineStart: x, paddingBlockStart: y, paddingBlockEnd: z } = getComputedStyle(stage.current!); return { w: Math.min(1040, stage.current!.clientWidth - 2 * parseFloat(x)), h: stage.current!.clientHeight - parseFloat(y) - parseFloat(z) } }
  const go = (i: number, at_once = matchMedia('(prefers-reduced-motion: reduce)').matches) => {
    const p = SHOWN[i], m = most(), w = Math.min(m.w, (m.h * p.width) / p.height), to: Size = { w, h: (w * p.height) / p.width, clear: p.clear ? 1 : 0 }, from = now.current, start = performance.now()
    cancelAnimationFrame(moving.current); setPlace(i)
    if (at_once) return put(to)
    const step = (t: number) => { const k = Math.min(1, Math.max(0, t - start) / 420), e = 1 - (1 - k) ** 4, mid = (a: number, b: number) => a + (b - a) * e; put({ w: mid(from.w, to.w), h: mid(from.h, to.h), clear: mid(from.clear, to.clear) }); if (k < 1) moving.current = requestAnimationFrame(step) }
    moving.current = requestAnimationFrame(step)
  }
  const wide = useRef(0), per = useRef(1)
  useLayoutEffect(() => { const seen = new ResizeObserver(() => { if (stage.current!.clientWidth !== wide.current) { wide.current = stage.current!.clientWidth; go(last.current, true) } }); seen.observe(stage.current!); return () => seen.disconnect() }, [])
  const last = useRef(place); if (place >= 0) last.current = place
  useEffect(() => () => cancelAnimationFrame(moving.current), [])
  /** Any size that fits here. It is no longer the one of a place. */
  const free = (w: number, h: number) => { const m = most(); cancelAnimationFrame(moving.current); setPlace(-1); put({ w: Math.min(m.w, Math.max(240, w)), h: Math.min(m.h, Math.max(240, h)), clear: 0 }) }
  // A pulled sheet goes on in the pixels of the place it was pulled from.
  const p = SHOWN[place]; if (p && size.w) per.current = (SHOWN[place].width * SHOWN[place].scale) / Math.max(1, size.w)
  const above = size.h * ABOVE * size.clear, below = size.h * BELOW * size.clear, said = p ? `${p.width * p.scale} × ${p.height * p.scale}` : `${Math.round(size.w * per.current)} × ${Math.round(size.h * per.current)}`
  return (
    <>
      <div className="bar">
        <div className="picks" role="group" aria-label="Place">{SHOWN.map((x, i) => <button key={x.name} aria-pressed={i === place} onClick={() => go(i)}>{x.name}</button>)}</div>
        <output>{said}</output>
      </div>
      <div className="stage tile" ref={stage}>
        <Art lines={lines} colors={colors} seed={11.6} />
        <div className="pulled" style={{ width: size.w, height: size.h, background: spec.style.background, color: onColor(spec.style.background) }}>
          {/* What the app itself puts over a story. */}
          {size.clear > 0 && <div className="story" aria-hidden="true" style={{ opacity: size.clear }}><i /><b /><span /><Heart /><PaperPlaneTilt /></div>}
          {size.w > 0 && <div style={{ paddingTop: above }}><Sheet spec={spec} height={() => size.h - above - below} /></div>}
          <button className="corner" aria-label={`Size ${said}. The arrow keys change it`}
            onKeyDown={(e) => { const [x, y] = { ArrowRight: [24, 0], ArrowLeft: [-24, 0], ArrowDown: [0, 24], ArrowUp: [0, -24] }[e.key] ?? []; if (x === undefined) return; e.preventDefault(); free(size.w + x, size.h + y) }}
            onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); pulled.current = { x: e.clientX, y: e.clientY, from: now.current } }}
            // The sheet stays in the middle, so its corner moves half as far as its size.
            onPointerMove={(e) => { const o = pulled.current; if (o) free(o.from.w + 2 * (e.clientX - o.x), o.from.h + 2 * (e.clientY - o.y)) }}
            onPointerUp={() => { pulled.current = null }} onPointerCancel={() => { pulled.current = null }} />
        </div>
      </div>
    </>
  )
}
