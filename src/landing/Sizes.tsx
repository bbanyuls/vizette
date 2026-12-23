import { ArrowsOutSimple, DownloadSimple, Heart, PaperPlaneTilt } from '@phosphor-icons/react'
import { useDeferredValue, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { onColor } from '../chart/color'
import { PLACES } from '../chart/sizes'
import type { Spec } from '../chart/types'
import { nameOf } from '../chart/data'
import { sized } from '../chart/themes'
import { samples } from '../samples'
import { changed } from './changed'
import { Sheet } from './Sheet'

const SHOWN = ['Presentation', 'LinkedIn post', 'Instagram post', 'Instagram story'].map((name) => PLACES.find((p) => p.name === name)!)
/** The last place is the exported page itself, which has a width but no set height. */
const WEB = SHOWN.length, PAGE = 960, LEAST = 300
/** `clear` is how much of the space that a story leaves free is there, from 0 to 1. `k` is how large it is shown, next to the picture that is saved. */
type Size = { w: number; h: number; clear: number; k: number }
const [ABOVE, BELOW] = SHOWN[3].clear!.map((n) => n / SHOWN[3].height)

/** One chart whose corner can be pulled. It is laid out again for every size on the way. */
export function Sizes() {
  // The chart that was changed at the top of the page comes along.
  const [first] = useState(() => samples().find((s) => s.type === 'column-stacked')!), spec = useDeferredValue(useSyncExternalStore(changed.hear, changed.get)) ?? first
  const stage = useRef<HTMLDivElement>(null), [place, setPlace] = useState(innerWidth < 1080 ? 1 : 0), [size, setSize] = useState<Size>({ w: 0, h: 0, clear: 0, k: 1 }), now = useRef(size), moving = useRef(0), pulled = useRef<{ x: number; y: number; from: Size } | null>(null), placed = useRef({ w: 1, k: 1 })
  const web = place === WEB, [page, setPage] = useState<{ spec: Spec; html: string } | null>(null), [tall, setTall] = useState(0), [busy, setBusy] = useState(false), [seen, setSeen] = useState(false)
  const site = useMemo(() => tall ? sized(spec, PAGE, tall - 36) : null, [spec, tall])
  // The code for exports is loaded when one is asked for.
  useEffect(() => { if (!web || !site) return; let gone = false; void import('../export').then((x) => x.toHtml(site)).then((html) => { if (!gone) setPage({ spec: site, html }) }); return () => { gone = true } }, [web, site])
  const put = (s: Size) => { now.current = s; setSize(s) }
  const most = () => { const { paddingInlineStart: x, paddingBlockStart: y, paddingBlockEnd: z } = getComputedStyle(stage.current!); return { w: Math.min(1040, stage.current!.clientWidth - 2 * parseFloat(x)), h: stage.current!.clientHeight - parseFloat(y) - parseFloat(z) } }
  const go = (i: number, at_once = matchMedia('(prefers-reduced-motion: reduce)').matches) => {
    const m = most(), p = SHOWN[i] ?? { width: PAGE, height: m.h, clear: undefined }, w = Math.min(m.w, i === WEB ? PAGE : (m.h * p.width) / p.height), to: Size = { w, h: i === WEB ? m.h : (w * p.height) / p.width, clear: p.clear ? 1 : 0, k: i === WEB ? 1 : w / p.width }, from = now.current, start = performance.now()
    cancelAnimationFrame(moving.current); setPlace(i); setTall(Math.floor(m.h)); placed.current = to
    if (at_once) return put(to)
    const step = (t: number) => { const k = Math.min(1, Math.max(0, t - start) / 420), e = 1 - (1 - k) ** 4, mid = (a: number, b: number) => a + (b - a) * e; put({ w: mid(from.w, to.w), h: mid(from.h, to.h), clear: mid(from.clear, to.clear), k: mid(from.k, to.k) }); if (k < 1) moving.current = requestAnimationFrame(step) }
    moving.current = requestAnimationFrame(step)
  }
  useLayoutEffect(() => {
    const observer = new ResizeObserver(() => go(last.current, true))
    observer.observe(stage.current!)
    return () => observer.disconnect()
  }, [])
  const last = useRef(place); if (place >= 0) last.current = place
  useEffect(() => () => cancelAnimationFrame(moving.current), [])
  /** A place is shown smaller than it is. The smallest sheet has its real size, so that its words can be read. */
  const scale = (w: number) => { const { w: full, k } = placed.current; return k >= 1 || w >= full ? k : 1 - ((1 - k) * (w - LEAST)) / Math.max(1, full - LEAST) }
  /** Any size that fits here. It is no longer the one of a place. */
  const free = (to: number, h: number) => { const m = most(), w = Math.min(web ? Math.min(PAGE, m.w) : m.w, Math.max(LEAST, to)); cancelAnimationFrame(moving.current); if (!web) setPlace(-1); put({ w, h: web ? m.h : Math.min(m.h, Math.max(240, h)), clear: 0, k: scale(w) }) }
  // The sheet is laid out at the size it is saved in and then shown smaller, so the file looks the same.
  const p = SHOWN[place], dots = SHOWN[last.current]?.scale ?? 2, laid = (n: number) => Math.round(n / size.k)
  const above = size.h * ABOVE * size.clear, below = size.h * BELOW * size.clear, said = web ? 'One file, for any width' : p ? `${p.width * p.scale} × ${p.height * p.scale}` : `${laid(size.w) * dots} × ${laid(size.h) * dots}`
  const save = async () => {
    setBusy(true)
    try {
      const { saveHtml, savePictures } = await import('../export')
      if (web) await saveHtml(site!)
      else if (p) await savePictures([{ ...p, spec: sized(spec, p.width, p.height - (p.clear ? p.clear[0] + p.clear[1] : 0)) }], nameOf(spec), () => {})
      else await savePictures([{ name: said, spec: sized(spec, laid(size.w), laid(size.h)), scale: dots }], nameOf(spec), () => {})
    } finally { setBusy(false) }
  }
  useEffect(() => { const look = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setSeen(true); look.disconnect() } }, { threshold: 0.9 }); look.observe(stage.current!.querySelector('.corner')!); return () => look.disconnect() }, [])
  return (
      <div className="stage" ref={stage}>
        <div className="pulled" style={{ width: size.w, height: size.h, background: spec.style.background, color: onColor(spec.style.background) }}>
          {/* What the app itself puts over a story. */}
          {size.clear > 0 && <div className="story" aria-hidden="true" style={{ opacity: size.clear }}><i /><b /><span /><Heart /><PaperPlaneTilt /></div>}
          {size.w > 0 && <div style={{ paddingTop: above }}><Sheet spec={web && site ? site : spec} height={() => size.h - above - below} at={{ w: laid(size.w), h: laid(size.h - above - below) }} /></div>}
          {web && page?.spec === site && <iframe title="The exported page. Point at the chart to read its values" sandbox="allow-scripts" srcDoc={page!.html} />}
          <button className="corner" data-seen={seen || undefined} aria-label={`Size ${said}. The arrow keys change it`}
            onKeyDown={(e) => { const [x, y] = { ArrowRight: [24, 0], ArrowLeft: [-24, 0], ArrowDown: [0, 24], ArrowUp: [0, -24] }[e.key] ?? []; if (x === undefined) return; e.preventDefault(); free(size.w + x, size.h + y) }}
            onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); pulled.current = { x: e.clientX, y: e.clientY, from: now.current } }}
            // The sheet stays in the middle, so its corner moves half as far as its size.
            onPointerMove={(e) => { const o = pulled.current; if (o) free(o.from.w + 2 * (e.clientX - o.x), o.from.h + 2 * (e.clientY - o.y)) }}
            onPointerUp={() => { pulled.current = null }} onPointerCancel={() => { pulled.current = null }}><ArrowsOutSimple weight="bold" /></button>
        </div>
        <div className="dock">
          <div className="picks" role="group" aria-label="Place">{SHOWN.map((x, i) => <button key={x.name} aria-pressed={i === place} onClick={() => go(i)}>{x.name}</button>)}<button aria-pressed={web} onClick={() => go(WEB)}>Web page</button></div>
          <select aria-label="Export format" value={place} onChange={(e) => go(Number(e.target.value))}>
            {place < 0 && <option value={-1} disabled>Custom size</option>}
            {SHOWN.map((x, i) => <option key={x.name} value={i}>{x.name}</option>)}
            <option value={WEB}>Web page</option>
          </select>
          <div className="take"><output data-words={web || undefined}>{said}</output><button className="press small" disabled={busy} onClick={() => void save()}><DownloadSimple />{web ? 'Save page' : 'Save PNG'}</button></div>
        </div>
      </div>
  )
}
