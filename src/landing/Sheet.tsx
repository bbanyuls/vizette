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
/** `ring` is how large the circle is that a point already has, with a number in it. */
type Mark = { x: number; y: number; w: number; h: number; dot: boolean; ring?: number }

type Written = { label: string; value: string; set: (value: string) => void }
type Line = { left: number; top: number; width: number; height: number; lineHeight: string; textIndent: number; fontFamily: string; fontSize: string; fontWeight: string; letterSpacing: string; color?: string }
const ruler = document.createElement('canvas').getContext('2d')!

/** Words of a title in their own colors, while the field over them is typed in. */
const colored = (text: string, spec: Spec): ReactNode[] => {
  const words = spec.words.filter((x) => x.color && text.includes(x.text))
  if (!words.length) return [text]
  const [first] = words.sort((a, b) => text.indexOf(a.text) - text.indexOf(b.text)), at = text.indexOf(first.text)
  return [text.slice(0, at), <span key={at + text} style={{ color: first.color }}>{first.text}</span>, ...colored(text.slice(at + first.text.length), spec)]
}

/** A chart laid out for the width it has, or for the size `at` and then shown smaller, as a picture is. With `onPick` the parts that `can` be changed are clicked, or walked through with the arrow keys. `bar` stands beside the one that is picked, and `written` is typed right on the sheet. */
export function Sheet({ spec, height, at: laid, picked = '', can = () => true, onPick, bar, written, onDrawn }: { spec: Spec; height: (width: number) => number; at?: { w: number; h: number }; picked?: string; can?: (part: string) => boolean; onPick?: (part: string) => void; bar?: ReactNode; written?: Written; onDrawn?: (sheet: HTMLElement) => void }) {
  const box = useRef<HTMLDivElement>(null), near = useRef<HTMLDivElement>(null), [width, setWidth] = useState(0), [marks, setMarks] = useState<Mark[]>([]), [over, setOver] = useState<Mark[]>([]), [line, setLine] = useState<Line | null>(null)
  const maps = useMaps(), font = useFont(spec.style.font), tall = Math.round(height(width))
  useLayoutEffect(() => {
    const seen = new ResizeObserver(([e]) => setWidth(Math.round(e.contentRect.width)))
    seen.observe(box.current!)
    return () => seen.disconnect()
  }, [])
  const html = useMemo(() => {
    if (!width || !font) return { __html: '' }
    if (laid) return { __html: render(sized(spec, laid.w, laid.h), { edit: !!onDrawn }) }
    const s = sized(spec, width, tall)
    // Small sheets keep text that can be read.
    return { __html: render({ ...s, style: { ...s.style, textSize: Math.max(12, s.style.textSize), titleSize: Math.max(18, s.style.titleSize), padding: Math.max(16, s.style.padding) } }, { edit: !!onPick || !!onDrawn }) }
  }, [spec, width, tall, laid?.w, laid?.h, font, maps, !onPick, !onDrawn])

  /** A line is marked at its points, words and axes around their letters, anything else with a frame. */
  const find = (part: string): Mark[] => {
    const p = box.current!.getBoundingClientRect(), of = (el: Element, dot: boolean) => { const r = el.getBoundingClientRect(); return dot ? { x: r.x + r.width / 2 - p.x, y: r.y + r.height / 2 - p.y, w: 0, h: 0, dot } : { x: r.x - p.x - 4, y: r.y - p.y - 2, w: r.width + 8, h: r.height + 4, dot } }
    // The title of an axis is a part of its own beside the numbers.
    if (WORDS.has(part) || AXES.has(part)) return [...box.current!.querySelectorAll(`[data-part=${part}]`)].flatMap((el) => {
      const all = [...el.querySelectorAll('text')].map((t) => of(t, false))
      if (!all.length) return []
      const x = Math.min(...all.map((m) => m.x)), y = Math.min(...all.map((m) => m.y))
      return [{ x, y, w: Math.max(...all.map((m) => m.x + m.w)) - x, h: Math.max(...all.map((m) => m.y + m.h)) - y, dot: false }]
    }).sort((a, b) => b.w * b.h - a.w * a.h)
    return [...box.current!.querySelectorAll(`[data-part="${CSS.escape(part)}"]`)].flatMap((el) => { const dots = el.querySelectorAll('circle[fill=transparent][data-tip]'); const full = spec.type === 'bump' ? el.querySelector('circle:not([fill=transparent])')?.getBoundingClientRect().width : undefined; return dots.length > 1 ? [...dots].map((c) => ({ ...of(c, true), ring: full && full > 14 ? full + 8 : undefined })) : [of(el, false)] }).filter((m) => m.dot || m.w > 8)
  }
  /** Where the words are typed. The chart draws a single line, so the field over it is clear. Several lines are drawn by the field while they are typed, because it may break them elsewhere. */
  const place = (): Line | null => {
    const texts = written ? box.current!.querySelectorAll<SVGTextElement>(`[data-part=${picked}] text`) : [], t = texts[0]
    if (!t) return null
    const { fontFamily, fontSize, fontWeight, letterSpacing, fill } = getComputedStyle(t), p = box.current!.getBoundingClientRect(), room = box.current!.querySelector(`[data-part=${picked}] rect`)!.getBoundingClientRect(), y = (i: number) => Number(texts[i].getAttribute('y'))
    ruler.font = `${fontWeight} ${fontSize} ${fontFamily}`
    const { fontBoundingBoxAscent: up, fontBoundingBoxDescent: down } = ruler.measureText('H'), high = texts.length > 1 ? y(1) - y(0) : up + down
    return { left: t.getBoundingClientRect().x - p.x, top: y(0) - up - (high - up - down) / 2, width: room.width * (spec.words.some((x) => x.bold) ? 0.95 : 1), height: high * texts.length, lineHeight: `${high}px`, textIndent: picked === 'source' && written!.value ? t.getSubStringLength(0, 8) : 0, fontFamily, fontSize, fontWeight, letterSpacing, color: texts.length > 1 ? fill : undefined }
  }
  useLayoutEffect(() => { setMarks(picked ? find(picked) : []); setLine(place()); setOver([]) }, [picked, html])
  useLayoutEffect(() => { if (onPick) for (const el of box.current!.querySelectorAll('[data-part]')) el.toggleAttribute('data-live', can(el.getAttribute('data-part')!)) }, [html, !onPick])
  /** Beside what is picked, where it hides nothing: above, else below, else off the sheet. An axis has it on its free side. */
  useLayoutEffect(() => {
    const el = near.current
    if (!el || !marks.length) return
    const w = el.offsetWidth, h = el.offsetHeight, dots = marks.some((m) => m.dot), from = dots ? marks.find((m) => m.dot)!.x : Math.min(...marks.map((m) => m.x)), to = Math.max(...marks.map((m) => m.x + m.w)), axis = AXES.has(picked), side = axis && marks[0].h > marks[0].w
    const left = Math.min(width - w - 8, Math.max(8, side ? marks[0].x + marks[0].w + 8 : dots || WORDS.has(picked) ? from : (from + to - w) / 2))
    const p = box.current!.getBoundingClientRect(), all = (of: string) => [...box.current!.querySelectorAll(of)].map((x) => { const r = x.getBoundingClientRect(), spot = x.matches('circle[fill=transparent]') ? r.width / 2 - 4 : 0; return { x: r.x - p.x + spot, y: r.y - p.y + spot, w: r.width - 2 * spot, h: r.height - 2 * spot } })
    // Lines go on between their points, so the next point counts as well.
    const data = all('[data-part^="series:"] :is([data-tip], text)'), step = dots && marks.length > 1 ? marks[1].x - marks[0].x : 0, under = [...data, ...marks].filter((m) => m.x + m.w >= left - 1 && m.x < left + w + step)
    // What is seen of a line is its way between the points, and the circles on it.
    const ways = [...box.current!.querySelectorAll<SVGPathElement>('[data-part^="series:"] path[fill=none]')].flatMap((line) => { const long = line.getTotalLength(), m = line.getScreenCTM()!; return Array.from({ length: Math.ceil(long / 12) + 1 }, (_, i) => { const q = line.getPointAtLength(i * 12).matrixTransform(m); return { x: q.x - p.x - 3, y: q.y - p.y - 3, w: 6, h: 6 } }) })
    const full = [...data, ...ways, ...all('[data-part^="series:"] circle:not([fill=transparent])'), ...marks, ...all(['title', 'description', 'labels', 'legend', 'source'].map((x) => `[data-part=${x}] text`).join())], open = (x: number, y: number) => x + w <= width && y >= 0 && y + h <= tall && !full.some((m) => m.x < x + w && m.x + m.w > x && m.y < y + h && m.y + m.h > y), free = (y: number) => open(left, y)
    const above = Math.min(...under.map((m) => m.y)) - h - 12, below = Math.max(...under.map((m) => m.y + m.h)) + 12, close = Math.min(...marks.map((m) => m.y)) - h - 8
    // A key has room beside it, on its own line.
    const beside = { x: marks[0].x + marks[0].w + 10, y: marks[0].y + (marks[0].h - h) / 2 }
    if (picked === 'legend' && open(beside.x, beside.y)) { el.style.left = `${beside.x}px`; el.style.top = `${beside.y}px`; return }
    el.style.left = `${left}px`; el.style.top = `${side ? [marks[0].y, marks[0].y + marks[0].h - h].find(free) ?? -50 : axis ? [marks[0].y + marks[0].h + 10, close].find(free) ?? -50 : WORDS.has(picked) ? Math.max(-50, close) : (dots ? [above, below, close] : [close, above, below]).find(free) ?? -50}px`
  }, [marks, width, bar, line, tall])
  /** Clicked words can be typed at once. */
  const wants = useRef<number | null>(null), type = () => { const el = box.current!.querySelector('textarea'); if (el && wants.current !== null) { el.focus(); el.setSelectionRange(wants.current, wants.current) } wants.current = null }
  /** Between which letters the words were clicked. */
  const letter = (e: React.MouseEvent, part: string) => {
    const texts = [...box.current!.querySelectorAll<SVGTextElement>(`[data-part=${part}] text`)], line = Math.max(0, texts.findIndex((t, i) => i === texts.length - 1 || e.clientY < t.getBoundingClientRect().bottom)), t = texts[line]
    if (!t) return 0
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(t.getScreenCTM()!.inverse()), at = Array.from({ length: t.getNumberOfChars() }, (_, i) => t.getExtentOfChar(i)).filter((q) => p.x > q.x + q.width / 2).length
    return Math.max(0, texts.slice(0, line).reduce((n, x) => n + x.getNumberOfChars() + 1, at) - (part === 'source' ? 8 : 0))
  }
  useLayoutEffect(() => { if (html.__html) onDrawn?.(box.current!) }, [html, !onDrawn])
  useLayoutEffect(type, [line, marks])
  const at = (t: EventTarget) => { const id = (t as Element).closest('[data-part]')?.getAttribute('data-part'); return id && id !== 'chart' && can(id) ? id : '' }
  const keys = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && e.target !== box.current && (e.target as Element).matches('textarea')) e.preventDefault()
    if (e.key === 'Escape') { onPick!(''); box.current!.focus() }
    if (e.target !== box.current) return
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]
    if (step) {
      const all = [...new Set([...box.current!.querySelectorAll('[data-part]')].map((x) => x.getAttribute('data-part')!))].filter((x) => x !== 'chart' && can(x)), now = all.indexOf(picked)
      e.preventDefault(); onPick!(all[now < 0 && step < 0 ? all.length - 1 : (now + step + all.length) % all.length])
    }
    if (e.key === 'Enter') { e.preventDefault(); const el = box.current!.querySelector<HTMLElement>('textarea, .near button'); el?.focus(); if (el instanceof HTMLTextAreaElement) el.select() }
  }

  return (
    <div ref={box} className="sheet" data-live={onPick ? '' : undefined} style={{ height: tall || undefined, background: spec.style.background }}
      {...(onPick && { tabIndex: 0, role: 'group', 'aria-label': 'Chart. The arrow keys go through its parts, Enter changes one', onKeyDown: keys,
        onClick: (e: React.MouseEvent) => { const id = at(e.target); wants.current = WORDS.has(id) ? letter(e, id) : null; onPick(id); if (id === picked) type() },
        onPointerOver: (e: React.PointerEvent) => { const id = e.pointerType === 'mouse' ? at(e.target) : ''; setOver(id && id !== picked ? find(id) : []) }, onPointerLeave: () => setOver([]) })}>
      <div role="img" aria-label={`${spec.title}. ${spec.description}`} dangerouslySetInnerHTML={html} />
      {onPick && <span className="said" role="status">{picked.replace('series:', '')}</span>}
      {[...over.map((m) => ({ m, on: false })), ...marks.map((m) => ({ m, on: true }))].map(({ m, on }, i) => <i key={i} className={m.ring ? 'frame ring' : m.dot ? 'vertex' : 'frame'} data-on={on || undefined} style={m.ring ? { left: m.x - m.ring / 2, top: m.y - m.ring / 2, width: m.ring, height: m.ring } : { left: m.x, top: m.y, width: m.dot ? undefined : m.w, height: m.dot ? undefined : m.h }} />)}
      {/* One field all the time, so that typing goes on when the words need another line. */}
      {written && line?.color && <div className="typed echo" data-lines="" aria-hidden="true" style={{ ...line, background: spec.style.background }}>{colored(written.value, spec)}</div>}
      {written && <textarea key={picked} className="typed" data-lines={line?.color ? '' : undefined} rows={1} aria-label={written.label} spellCheck={false} value={written.value} onChange={(e) => written.set(e.target.value.replace(/\n/g, ' '))} onClick={(e) => e.stopPropagation()} style={{ ...line, color: undefined }} />}
      {bar && marks.length > 0 && <div ref={near} className="near" role="toolbar" aria-label={`Tools for ${picked.replace('series:', '')}`} onClick={(e) => e.stopPropagation()}>{bar}</div>}
    </div>
  )
}
