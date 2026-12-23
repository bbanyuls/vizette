import { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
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

const WORDS = new Set(['title', 'description', 'source']), AXES = new Set(['values', 'labels'])
type Mark = { x: number; y: number; w: number; h: number; dot: boolean }

type Written = { label: string; value: string; set: (value: string) => void }
type Line = { left: number; top: number; height: number; fontFamily: string; fontSize: string; fontWeight: string; letterSpacing: string }

/** A chart laid out for the width it has. With `onPick` the parts that `can` be changed are clicked, or walked through with the arrow keys. `bar` stands beside the one that is picked, and `written` is typed right on the sheet. */
export function Sheet({ spec, height, picked = '', can = () => true, onPick, bar, written }: { spec: Spec; height: (width: number) => number; picked?: string; can?: (part: string) => boolean; onPick?: (part: string) => void; bar?: ReactNode; written?: Written }) {
  const box = useRef<HTMLDivElement>(null), near = useRef<HTMLDivElement>(null), [width, setWidth] = useState(0), [marks, setMarks] = useState<Mark[]>([]), [over, setOver] = useState<Mark[]>([]), [line, setLine] = useState<Line | null>(null)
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

  /** A line is marked at its points, words and axes around their letters, anything else with a frame. */
  const find = (part: string): Mark[] => {
    const p = box.current!.getBoundingClientRect(), of = (el: Element, dot: boolean) => { const r = el.getBoundingClientRect(); return dot ? { x: r.x + r.width / 2 - p.x, y: r.y + r.height / 2 - p.y, w: 0, h: 0, dot } : { x: r.x - p.x - 4, y: r.y - p.y - 2, w: r.width + 8, h: r.height + 4, dot } }
    if (WORDS.has(part) || AXES.has(part)) {
      const all = [...box.current!.querySelectorAll(`[data-part=${part}] text`)].map((t) => of(t, false))
      if (!all.length) return []
      const x = Math.min(...all.map((m) => m.x)), y = Math.min(...all.map((m) => m.y))
      return [{ x, y, w: Math.max(...all.map((m) => m.x + m.w)) - x, h: Math.max(...all.map((m) => m.y + m.h)) - y, dot: false }]
    }
    return [...box.current!.querySelectorAll(`[data-part="${CSS.escape(part)}"]`)].flatMap((el) => { const dots = el.querySelectorAll('circle[fill=transparent][data-tip]'); return dots.length > 1 ? [...dots].map((c) => of(c, true)) : [of(el, false)] }).filter((m) => m.dot || m.w > 8)
  }
  /** Where the words are typed. The chart draws them, so the field over them is clear. Words on several lines have a field of their own above. */
  const place = (): Line | null => {
    const texts = written ? box.current!.querySelectorAll<SVGTextElement>(`[data-part=${picked}] text`) : [], t = texts[0]
    if (!t || texts.length > 1) return null
    const { fontFamily, fontSize, fontWeight, letterSpacing } = getComputedStyle(t), p = box.current!.getBoundingClientRect(), r = t.getBoundingClientRect()
    if (r.height > parseFloat(fontSize) * 1.9) return null
    return { left: r.x - p.x + (picked === 'source' && written!.value ? t.getSubStringLength(0, 8) : 0), top: r.y - p.y, height: r.height, fontFamily, fontSize, fontWeight, letterSpacing }
  }
  useLayoutEffect(() => { setMarks(picked ? find(picked) : []); setLine(place()); setOver([]) }, [picked, html])
  useLayoutEffect(() => { if (onPick) for (const el of box.current!.querySelectorAll('[data-part]')) el.toggleAttribute('data-live', can(el.getAttribute('data-part')!)) }, [html, !onPick])
  /** Above what is picked, from its left where it hides least. An axis has it on its free side. */
  useLayoutEffect(() => {
    const el = near.current
    if (!el || !marks.length) return
    const w = el.offsetWidth, dots = marks.some((m) => m.dot), from = dots ? marks.find((m) => m.dot)!.x : Math.min(...marks.map((m) => m.x)), to = Math.max(...marks.map((m) => m.x + m.w)), side = AXES.has(picked) && marks[0].h > marks[0].w
    const field = written && !line ? 348 : 0, left = field || Math.min(width - w - 8, Math.max(8, side ? to + 8 : dots || WORDS.has(picked) ? from : (from + to - w) / 2)), lines = dots ? [...box.current!.querySelectorAll('[data-part^="series:"] circle[fill=transparent][data-tip]')].map((c) => { const r = c.getBoundingClientRect(), p = box.current!.getBoundingClientRect(); return { x: r.x + r.width / 2 - p.x, y: r.y + r.height / 2 - p.y, w: 0 } }) : marks
    // Above every line it stands over, so that it hides none.
    const step = dots && marks.length > 1 ? marks[1].x - marks[0].x : 0, under = lines.filter((m) => m.x + m.w >= left - 1 && m.x < left + w + step)
    el.style.left = `${left}px`; el.style.top = `${side ? marks[0].y : AXES.has(picked) ? marks[0].y + marks[0].h + 10 : Math.max(-50, Math.min(...(under.length ? under : marks).map((m) => m.y)) - el.offsetHeight - 12)}px`
  }, [marks, width, bar, line])
  /** Clicked words can be typed at once. */
  const wants = useRef(false), type = () => { if (wants.current) box.current!.querySelector<HTMLElement>('.typed')?.focus(); wants.current = false }
  useLayoutEffect(type, [line, marks])
  const at = (t: EventTarget) => { const id = (t as Element).closest('[data-part]')?.getAttribute('data-part'); return id && id !== 'chart' && can(id) ? id : '' }
  const keys = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') { onPick!(''); box.current!.focus() }
    if (e.target !== box.current) return
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]
    if (step) {
      const all = [...new Set([...box.current!.querySelectorAll('[data-part]')].map((x) => x.getAttribute('data-part')!))].filter((x) => x !== 'chart' && can(x)), now = all.indexOf(picked)
      e.preventDefault(); onPick!(all[now < 0 && step < 0 ? all.length - 1 : (now + step + all.length) % all.length])
    }
    if (e.key === 'Enter') { e.preventDefault(); box.current!.querySelector<HTMLElement>('.typed, .near button')?.focus() }
  }

  return (
    <div ref={box} className="sheet" data-live={onPick ? '' : undefined} style={{ height: tall || undefined, background: spec.style.background }}
      {...(onPick && { tabIndex: 0, role: 'group', 'aria-label': 'Chart. The arrow keys go through its parts, Enter changes one', onKeyDown: keys,
        onClick: (e: React.MouseEvent) => { const id = at(e.target); wants.current = WORDS.has(id); onPick(id); if (id === picked) type() },
        onPointerOver: (e: React.PointerEvent) => { const id = e.pointerType === 'mouse' ? at(e.target) : ''; setOver(id && id !== picked ? find(id) : []) }, onPointerLeave: () => setOver([]) })}>
      <div role="img" aria-label={`${spec.title}. ${spec.description}`} dangerouslySetInnerHTML={html} />
      {onPick && <span className="said" role="status">{picked.replace('series:', '')}</span>}
      {[...over.map((m) => ({ m, on: false })), ...marks.map((m) => ({ m, on: true }))].map(({ m, on }, i) => <i key={i} className={m.dot ? 'vertex' : 'frame'} data-on={on || undefined} style={{ left: m.x, top: m.y, width: m.dot ? undefined : m.w, height: m.dot ? undefined : m.h }} />)}
      {/* One field all the time, so that typing goes on when the words need another line. */}
      {written && <input key={picked} className="typed" data-apart={!line || undefined} aria-label={written.label} spellCheck={false} value={written.value} onChange={(e) => written.set(e.target.value)} onClick={(e) => e.stopPropagation()} style={line ?? undefined} />}
      {bar && marks.length > 0 && <div ref={near} className="near" data-beside={(written && !line) || undefined} role="toolbar" aria-label={`Tools for ${picked.replace('series:', '')}`} onClick={(e) => e.stopPropagation()}>{bar}</div>}
    </div>
  )
}
