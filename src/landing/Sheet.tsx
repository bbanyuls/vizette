import { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { render } from '../chart/render'
import { sized } from '../chart/themes'
import type { Spec } from '../chart/types'
import { useMaps } from '../ui/Chart'

// Text is measured while drawing, so a chart waits for its font.
const asked = new Set<string>(), ready = new Set<string>(), hear = new Set<() => void>()
function ask(font: string) {
  if (asked.has(font)) return
  asked.add(font)
  Promise.race([document.fonts.load(`400 16px "${font}"`), new Promise((r) => setTimeout(r, 2500))]).catch(() => {}).then(() => { ready.add(font); hear.forEach((f) => f()) })
}
const useFont = (font: string) => {
  useEffect(() => ask(font), [font])
  return useSyncExternalStore((f) => { hear.add(f); return () => hear.delete(f) }, () => ready.has(font))
}

type Mark = { x: number; y: number; w: number; h: number; dot: boolean }

/** A chart laid out for the width it has. With `onPick` its parts can be clicked. */
export function Sheet({ spec, height, picked, onPick }: { spec: Spec; height: (width: number) => number; picked?: string; onPick?: (part: string) => void }) {
  const box = useRef<HTMLDivElement>(null), [width, setWidth] = useState(0), [marks, setMarks] = useState<Mark[]>([]), [over, setOver] = useState<Mark[]>([])
  const maps = useMaps(), font = useFont(spec.style.font), tall = Math.round(height(width))
  useLayoutEffect(() => {
    const seen = new ResizeObserver(([e]) => setWidth(Math.round(e.contentRect.width)))
    seen.observe(box.current!)
    return () => seen.disconnect()
  }, [])
  const html = useMemo(() => {
    if (!width || !font) return { __html: '' }
    const s = sized(spec, width, tall)
    // Small sheets keep text that can be read.
    return { __html: render({ ...s, style: { ...s.style, textSize: Math.max(12, s.style.textSize), titleSize: Math.max(18, s.style.titleSize), padding: Math.max(16, s.style.padding) } }, { edit: !!onPick }) }
  }, [spec, width, tall, font, maps, !onPick])

  /** A line is marked at its points, anything else with a frame. */
  const find = (part: string): Mark[] => {
    const p = box.current!.getBoundingClientRect(), of = (el: Element, dot: boolean) => { const r = el.getBoundingClientRect(); return dot ? { x: r.x + r.width / 2 - p.x, y: r.y + r.height / 2 - p.y, w: 0, h: 0, dot } : { x: r.x - p.x - 4, y: r.y - p.y - 2, w: r.width + 8, h: r.height + 4, dot } }
    return [...box.current!.querySelectorAll(`[data-part="${CSS.escape(part)}"]`)].flatMap((el) => { const dots = el.querySelectorAll('circle[fill=transparent][data-tip]'); return dots.length > 1 ? [...dots].map((c) => of(c, true)) : [of(el, false)] }).filter((m) => m.dot || m.w > 8)
  }
  useLayoutEffect(() => { setMarks(picked ? find(picked) : []); setOver([]) }, [picked, html])
  const at = (t: EventTarget) => { const id = (t as Element).closest('[data-part]')?.getAttribute('data-part'); return id && id !== 'chart' ? id : null }

  return (
    <div ref={box} className="sheet" data-live={onPick ? '' : undefined} style={{ height: tall || undefined, background: spec.style.background }}
      onClick={onPick && ((e) => { const id = at(e.target); if (id) onPick(id) })}
      onPointerOver={onPick && ((e) => { const id = e.pointerType === 'mouse' ? at(e.target) : null; setOver(id && id !== picked ? find(id) : []) })} onPointerLeave={() => setOver([])}>
      <div role="img" aria-label={`${spec.title}. ${spec.description}`} dangerouslySetInnerHTML={html} />
      {[...over.map((m) => ({ m, on: false })), ...marks.map((m) => ({ m, on: true }))].map(({ m, on }, i) => <i key={i} className={m.dot ? 'vertex' : 'frame'} data-on={on || undefined} style={{ left: m.x, top: m.y, width: m.dot ? undefined : m.w, height: m.dot ? undefined : m.h }} />)}
    </div>
  )
}
