import { scaleLinear } from 'd3-scale'
import { arc, area, curveLinear, curveMonotoneX, curveStep, line } from 'd3-shape'
import { mix, onColor } from './color'
import { decimalMark, isTime, readTable, toNumber, type Data } from './data'
import { hasLines, isBar, isFlat, isLine, isShare, isStacked, type Spec } from './types'

interface Options {
  /** Marks only, for the chart type picker. */
  thumb?: boolean
  /** Adds invisible hit areas and part markers for the editor. */
  edit?: boolean
  /** Adds the values readers see when they hover, for published pages. */
  tips?: boolean
  width?: number
  height?: number
}

const esc = (s: unknown) =>
  String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)

let ctx: CanvasRenderingContext2D | null | undefined
function measure(text: string, size: number, weight: number, font: string) {
  if (ctx === undefined) ctx = typeof document === 'undefined' ? null : document.createElement('canvas').getContext('2d')
  if (!ctx) return text.length * size * 0.55
  ctx.font = `${weight} ${size}px "${font}", sans-serif`
  return ctx.measureText(text).width
}

export function formatter(s: Spec, values: number[]) {
  const auto = Math.max(0, ...values.map((v) => (String(+v.toFixed(2)).split('.')[1] ?? '').length))
  const digits = s.format.decimals === 'auto' ? auto : Number(s.format.decimals)
  const f = new Intl.NumberFormat(s.format.locale, s.format.compact
    ? { notation: 'compact', maximumFractionDigits: s.format.decimals === 'auto' ? 1 : digits }
    : { minimumFractionDigits: digits, maximumFractionDigits: digits, useGrouping: 'always' as never })
  return (v: number) => (v < 0 ? '−' : '') + s.format.prefix + f.format(Math.abs(v)) + s.format.suffix
}

/** Rows are the coloured things in single-series bars, scatters and donuts; columns elsewhere. */
export function entities(s: Spec, d: Data): { names: string[]; byRow: boolean } {
  const byRow = s.type === 'donut' || s.type === 'scatter' || (isBar(s.type) && !isStacked(s.type) && d.series.length === 1)
  return { names: byRow ? d.cats : d.series.map((x) => x.name), byRow }
}

export function colorOf(s: Spec, d: Data, name: string): string {
  const { names, byRow } = entities(s, d)
  const base = s.series[name]?.color
    ?? (byRow && s.type !== 'donut' ? s.style.palette[0] : s.style.palette[names.indexOf(name)])
    ?? s.style.muted
  // Emphasis on names this chart type does not colour is kept, but has no effect.
  return s.highlight.some((h) => names.includes(h)) && !s.highlight.includes(name) ? mix(s.style.muted, s.style.background, 0.55) : base
}

export const typedNumber = (raw: string) => toNumber(raw, decimalMark([raw]))

export function domain(s: Spec, data: number[]): [number, number] {
  const values = [...data, ...(hasLines(s.type) ? s.lines : []).flatMap((x) => typedNumber(x.value) ?? [])]
  let lo = Math.min(...values), hi = Math.max(...values)
  if (!Number.isFinite(lo)) return [0, 1]
  if (isBar(s.type) || s.type.startsWith('area') || (lo > 0 && lo < hi * 0.5)) { lo = Math.min(0, lo); hi = Math.max(0, hi) }
  if (lo === hi) { lo = Math.min(0, lo); hi = hi || 1 }
  ;[lo, hi] = scaleLinear().domain([lo, hi]).nice(s.values.ticks).domain()
  const min = parseFloat(s.values.min), max = parseFloat(s.values.max)
  if (Number.isFinite(min)) lo = min
  if (Number.isFinite(max)) hi = max
  return hi > lo ? [lo, hi] : [lo, lo + 1]
}

export function render(input: Spec, o: Options = {}): string {
  const known = new Set(entities(input, readTable(input.table)).names)
  const s: Spec = { ...input, highlight: input.highlight.filter((h) => known.has(h)) }
  const W = o.width ?? s.width, H = o.height ?? s.height
  const thumb = !!o.thumb
  const { style: st, marks: mk } = s
  const fs = st.textSize
  const all = readTable(s.table)
  const d: Data = { cats: all.cats, series: all.series.filter((x) => !s.series[x.name]?.hidden).slice(0, thumb && isBar(s.type) ? 3 : undefined) }
  const { byRow } = entities(s, d)
  const out: string[] = []
  /** Bar values, held back so target lines pass behind them. */
  const late: string[] = []

  // ---- text helpers
  const w = (t: string, size = fs, weight = 400) => measure(t, size, weight, st.font)
  const text = (x: number, y: number, t: string, a: { size?: number; weight?: number; fill?: string; anchor?: string; halo?: boolean } = {}) =>
    `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" font-size="${a.size ?? fs}" font-weight="${a.weight ?? 400}" fill="${esc(a.fill ?? st.muted)}" text-anchor="${a.anchor ?? 'start'}"${a.halo ? ` stroke="${esc(st.background)}" stroke-width="4" stroke-linejoin="round" paint-order="stroke"` : ''}>${esc(t)}</text>`
  const wrap = (t: string, max: number, size = fs, weight = 400) => {
    const lines: string[] = []
    for (const para of t.split('\n')) {
      let cur = ''
      for (const word of para.split(/\s+/)) {
        const next = cur ? cur + ' ' + word : word
        if (cur && w(next, size, weight) > max) { lines.push(cur); cur = word } else cur = next
      }
      lines.push(cur)
    }
    return lines
  }
  const clip = (t: string, max: number) => {
    if (w(t) <= max) return t
    while (t.length > 1 && w(t + '…') > max) t = t.slice(0, -1)
    return t.trimEnd() + '…'
  }
  const part = (id: string, body: string) => (o.edit ? `<g data-part="${esc(id)}">${body}</g>` : body)
  const hit = (x: number, y: number, ww: number, h: number, tip = '') =>
    o.edit ? `<rect x="${x}" y="${y}" width="${Math.max(0, ww)}" height="${Math.max(0, h)}" fill="transparent"${tip ? ` data-tip="${esc(tip)}"` : ''}/>` : ''
  const live = o.edit || o.tips
  const tipAttr = (t: string) => (live ? ` data-tip="${esc(t)}"` : '')
  const rule = (x1: number, y1: number, x2: number, y2: number, c = st.grid, ww = 1) =>
    `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${esc(c)}" stroke-width="${ww}"/>`

  // ---- frame
  const pad = thumb ? 3 : st.padding
  let L = pad, R = W - pad, T = pad, B = H - pad
  if (!thumb) {
    out.push(part('chart', `<rect width="${W}" height="${H}" fill="${esc(st.background)}"/>`))
    const block = (id: string, t: string, size: number, weight: number, fill: string, ghost: string, lh: number) => {
      if (!t && !o.edit) return
      const lines = wrap(t || ghost, R - L, size, weight)
      out.push(part(id, `<g${t ? '' : ' opacity="0.45"'}>` + hit(L, T, R - L, lines.length * size * lh) +
        lines.map((l, i) => text(L, T + size * 0.86 + i * size * lh, l, { size, weight, fill })).join('') + '</g>'))
      T += lines.length * size * lh + size * 0.2
    }
    block('title', s.title, st.titleSize, st.titleWeight, st.text, 'Add a title', 1.16)
    block('description', s.description, fs + 1, 400, st.muted, 'Add a description', 1.4)
    if (s.source || o.edit) {
      const t = s.source ? `Source: ${s.source}` : 'Add a source'
      out.push(part('source', `<g${s.source ? '' : ' opacity="0.45"'}>` + hit(L, B - fs * 1.2, R - L, fs * 1.4) + text(L, B, clip(t, R - L), { size: fs - 1 }) + '</g>'))
      B -= fs * 1.4 + 10
    }
    T += 12
  }

  if (!d.series.length || !d.cats.length) {
    if (!thumb) out.push(text(W / 2, (T + B) / 2, 'Paste a table with at least one column of numbers', { anchor: 'middle' }))
    return close()
  }

  // ---- data in drawing order
  let order = d.cats.map((_, i) => i)
  if (mk.sort !== 'none' && !isLine(s.type) && s.type !== 'scatter') {
    const key = (i: number) => isStacked(s.type) ? d.series.reduce((a, x) => a + (x.values[i] ?? 0), 0) : d.series[0].values[i] ?? -Infinity
    order = order.sort((a, b) => (mk.sort === 'desc' ? key(b) - key(a) : key(a) - key(b)))
  }
  if (s.type === 'slope') order = [...new Set([0, d.cats.length - 1])]
  if (thumb) order = isLine(s.type) ? order : order.slice(0, isBar(s.type) && !isStacked(s.type) && d.series.length > 1 ? 3 : isFlat(s.type) ? 4 : s.type === 'scatter' ? 12 : 6)
  const cats = order.map((i) => d.cats[i])
  const totals = order.map((i) => d.series.reduce((a, x) => a + Math.abs(x.values[i] ?? 0), 0) || 1)
  const cols = d.series.map((x) => ({
    name: x.name, color: colorOf(s, d, x.name),
    raw: order.map((i) => x.values[i]),
    v: order.map((i, k) => (x.values[i] === null ? null : isShare(s.type) ? (x.values[i]! / totals[k]) * 100 : x.values[i]!)),
  }))
  const flatVals = cols.flatMap((c) => c.v.filter((v): v is number => v !== null))
  const num = isShare(s.type)
    ? formatter({ ...s, format: { ...s.format, prefix: '', suffix: '%', compact: false, decimals: '0' } }, [])
    : formatter(s, flatVals)
  const strong = (name: string) => s.highlight.includes(name)

  // ---- legend
  const direct = !thumb && isLine(s.type) && (s.legend === 'direct' || (s.legend === 'auto' && cols.length > 1 && cols.length <= 9))
  if (!thumb && s.legend !== 'none' && !direct && !byRow && (cols.length > 1 || s.legend === 'top')) {
    let x = L, y = T + fs
    const items = cols.map((c) => {
      const ww = w(c.name) + 18
      if (x > L && x + ww > R) { x = L; y += fs * 1.7 }
      const g = part('series:' + c.name, hit(x, y - fs, ww, fs * 1.4) +
        `<rect x="${x}" y="${y - fs * 0.78}" width="11" height="11" rx="3" fill="${esc(c.color)}"/>` + text(x + 16, y, c.name, { fill: st.text }))
      x += ww + 16
      return g
    })
    out.push(part('legend', items.join('')))
    T = y + 16
  }

  if (s.type === 'donut') donut()
  else if (s.type === 'scatter') scatter()
  else if (isFlat(s.type)) flat()
  else upright()
  out.push(...late)

  if (!thumb) for (const n of s.notes) {
    const lines = wrap(n.text || 'New note', W * 0.4, fs, 500)
    out.push(part('note:' + n.id, lines.map((l, i) =>
      text(n.x * W, n.y * H + i * fs * 1.3, l, { fill: st.text, weight: 500, halo: true })).join('')))
  }
  return close()

  function close() {
    const label = s.alt || [s.title, s.description].filter(Boolean).join('. ') || 'Chart'
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" font-family="${esc(st.font)}, sans-serif" role="img" aria-label="${esc(label)}">${out.join('')}</svg>`
  }

  // ---- shared pieces
  function stackDomain(): [number, number] {
    if (isShare(s.type)) return [flatVals.some((v) => v < 0) ? -100 : 0, 100]
    if (!isStacked(s.type)) return domain(s, flatVals)
    const sums = cats.flatMap((_, k) => [1, -1].map((sg) => cols.reduce((a, c) => a + ((c.v[k] ?? 0) * sg > 0 ? c.v[k]! : 0), 0)))
    return domain(s, sums)
  }

  /** Targets and averages, drawn over the marks and named at their start. */
  function refs(v: (n: number) => number, box: [number, number, number, number], across: boolean, base: number[], fmt = num) {
    if (thumb || !hasLines(s.type)) return
    const [l, t, r, b] = box
    for (const x of s.lines) {
      const mean = x.value === 'average'
      const val = mean ? base.reduce((p, q) => p + q, 0) / (base.length || 1) : typedNumber(x.value)
      if (val === null) continue
      const at = v(val)
      if (across ? at < t - 1 || at > b + 1 : at < l - 1 || at > r + 1) continue
      const label = `${x.label || (mean ? 'Average' : 'Target')} ${fmt(mean ? +val.toFixed(Math.abs(val) < 10 ? 1 : 0) : val)}`
      const ww = w(label, fs, 500)
      const line = across ? [l, at, r, at] : [at, t, at, b]
      out.push(part('ref:' + x.id,
        `<line x1="${line[0]}" y1="${line[1]}" x2="${line[2]}" y2="${line[3]}" stroke="${esc(st.text)}" stroke-width="1.5" stroke-dasharray="6 4"/>` +
        (across ? text(l + 6, at - 7 < t + fs * 0.5 ? at + fs + 4 : at - 7, label, { fill: st.text, weight: 500, halo: true })
          : text(Math.min(Math.max(at, L + ww / 2), R - ww / 2), t - 7, label, { fill: st.text, weight: 500, anchor: 'middle' }))))
    }
  }
  /** What an average refers to: totals when stacked, the emphasized series when there is one. */
  function averaged(): number[] {
    if (isStacked(s.type)) return cats.map((_, k) => cols.reduce((a, c) => a + (c.v[k] ?? 0), 0))
    const lead = byRow ? [] : cols.filter((c) => strong(c.name))
    return (lead.length ? lead : cols).flatMap((c) => c.v.filter((x): x is number => x !== null))
  }

  function showNumbers() {
    if (thumb || mk.numbers === 'off') return false
    return mk.numbers === 'on' || (isBar(s.type) && !isStacked(s.type) && cols.length === 1 && cats.length <= 16)
  }
  function showAxis() {
    if (thumb || s.values.axis === 'off') return false
    return s.values.axis === 'on' || !(isBar(s.type) && showNumbers())
  }

  /** Bars in either direction: `pos` walks the labels, `v` the values. */
  function bars(v: (n: number) => number, dom: [number, number], band: number, start: number, horizontal: boolean) {
    const stacked = isStacked(s.type)
    const n = stacked ? 1 : cols.length
    const room = band * (mk.thickness / 100)
    const gap = n > 1 ? Math.min(2, room / n / 4) : 0
    const th = Math.min((room - gap * (n - 1)) / n, thumb ? 99 : 64)
    const used = th * n + gap * (n - 1)
    const zero = v(Math.max(dom[0], Math.min(0, dom[1])))
    cats.forEach((cat, k) => {
      const acc = { up: 0, down: 0 }
      cols.forEach((c, j) => {
        const val = c.v[k]
        if (val === null) return
        const side = val < 0 ? 'down' : 'up'
        const from = stacked ? acc[side] : 0
        acc[side] = from + val
        const p1 = v(from + val)
        const sg = Math.sign(p1 - (stacked ? v(from) : zero)) || 1
        let p0 = stacked ? v(from) : zero
        if (stacked && from !== 0 && Math.abs(p1 - p0) > 3) p0 += sg * (thumb ? 0.75 : 1.5)
        const q = start + band * k + (band - used) / 2 + (stacked ? 0 : j * (th + gap))
        const last = !stacked || !cols.slice(j + 1).some((x) => (x.v[k] ?? 0) * val > 0)
        const r = last ? Math.min(thumb ? 1 : mk.radius, th / 2, Math.abs(p1 - p0)) : 0
        const name = byRow ? cat : c.name
        const color = byRow ? colorOf(s, d, cat) : c.color
        const path = horizontal
          ? `M${p0},${q}H${p1 - sg * r}Q${p1},${q} ${p1},${q + r}V${q + th - r}Q${p1},${q + th} ${p1 - sg * r},${q + th}H${p0}Z`
          : `M${q},${p0}V${p1 - sg * r}Q${q},${p1} ${q + r},${p1}H${q + th - r}Q${q + th},${p1} ${q + th},${p1 - sg * r}V${p0}Z`
        let g = `<path d="${path}" fill="${esc(color)}"${tipAttr(`${cat}\n${c.name}: ${num(val)}`)}/>`
        if (showNumbers()) {
          const label = num(val), lw = w(label, fs, 600), mid = (p0 + p1) / 2, len = Math.abs(p1 - p0)
          if (stacked) {
            if (horizontal ? len > lw + 10 && th > fs : len > fs + 6 && th > lw + 4)
              g += text(horizontal ? mid : q + th / 2, (horizontal ? q + th / 2 : mid) + fs * 0.35, label, { anchor: 'middle', weight: 600, fill: onColor(color) })
          } else if (horizontal) late.push(part('series:' + name, text(p1 + sg * 7, q + th / 2 + fs * 0.35, label, { anchor: sg > 0 ? 'start' : 'end', weight: strong(name) ? 700 : 500, fill: st.text, halo: true })))
          else if (lw <= band * 1.02) late.push(part('series:' + name, text(q + th / 2, sg < 0 ? p1 - 7 : p1 + fs + 4, label, { anchor: 'middle', weight: strong(name) ? 700 : 500, fill: st.text, halo: true })))
        }
        out.push(part('series:' + name, g))
      })
    })
  }

  /** Horizontal layouts: bars and dot ranges. */
  function flat() {
    const longest = Math.max(...cats.map((c) => w(c, fs, 600)))
    const lab = thumb || !s.labels.show ? 0 : Math.min(longest + 12, (R - L) * 0.38)
    if (!thumb && s.labels.title) { out.push(part('labels', text(L, T + fs, s.labels.title))); T += fs * 1.8 }
    let l = L + lab, r = R
    const dom = stackDomain()
    if (!thumb && s.lines.length && hasLines(s.type)) T += fs * 1.4
    if (showNumbers() && !isStacked(s.type)) {
      const m = Math.max(...flatVals.map((v) => w(num(v), fs, 700))) + 10
      r -= m
      if (dom[0] < 0) l += m
    }
    if (s.type === 'dots' && !thumb) { l += mk.dot; r -= Math.max(mk.dot, 10) }
    const v = scaleLinear().domain(dom).range([l, r]).clamp(isBar(s.type))
    const line = scaleLinear().domain(dom).range([l, r])
    let b = B
    if (showAxis()) {
      b -= fs * 1.6
      if (s.values.title) b -= fs * 1.4
      const g = v.ticks(s.values.ticks).map((t) =>
        (s.values.grid ? rule(v(t), T, v(t), b) : '') + text(v(t), b + fs * 1.4, num(t), { anchor: 'middle' })).join('')
      out.push(part('values', hit(l, b, r - l, fs * 1.7) + g + (s.values.title ? text(r, b + fs * 2.9, s.values.title, { anchor: 'end' }) : '')))
    }
    const band = (b - T) / cats.length
    if (s.labels.line && !thumb && isBar(s.type) && dom[0] <= 0) out.push(rule(v(0), T, v(0), b, mix(st.muted, st.background, 0.4)))
    if (lab) out.push(part('labels', hit(L, T, lab, b - T) + cats.map((c, k) =>
      text(L, T + band * (k + 0.5) + fs * 0.35, clip(c, lab - 10), { fill: st.text, weight: strong(c) ? 700 : 400 })).join('')))
    if (isBar(s.type)) { bars(v, dom, band, T, true); return refs(line, [l, T, r, b], false, averaged()) }

    cats.forEach((cat, k) => {
      const y = T + band * (k + 0.5)
      const xs = cols.flatMap((c) => (c.v[k] === null ? [] : [v(c.v[k]!)]))
      if (!xs.length) return
      out.push(rule(Math.min(...xs), y, Math.max(...xs), y, mix(st.muted, st.background, 0.55), thumb ? 1.5 : 3))
      const [lo, hi] = [Math.min(...xs), Math.max(...xs)]
      cols.forEach((c) => {
        if (c.v[k] === null) return
        const x = v(c.v[k]!), label = num(c.v[k]!)
        let g = `<circle cx="${x}" cy="${y}" r="${thumb ? 2 : mk.dot}" fill="${esc(c.color)}" stroke="${esc(st.background)}" stroke-width="${thumb ? 0.5 : 2}"${tipAttr(`${cat}\n${c.name}: ${label}`)}/>`
        if (showNumbers() && (x === lo || x === hi)) g += text(x === hi ? x + mk.dot + 5 : x - mk.dot - 5, y + fs * 0.35, label, { anchor: x === hi ? 'start' : 'end', fill: st.text })
        out.push(part('series:' + c.name, g))
      })
    })
    refs(line, [l, T, r, b], false, averaged())
  }

  /** Vertical layouts: columns, lines, areas and slopes. */
  function upright() {
    const dom = stackDomain()
    const v = scaleLinear().domain(dom)
    const ticks = v.ticks(s.values.ticks)
    const slope = s.type === 'slope'
    const colsType = isBar(s.type)
    let l = L, r = R
    if (!thumb && s.values.title && !slope) { out.push(part('values', text(L, T + fs, s.values.title))); T += fs * 1.8 }
    const axis = showAxis() && !(slope && s.values.axis === 'auto')
    if (axis) l += Math.max(...ticks.map((t) => w(num(t)))) + 10
    const endLabel = (c: (typeof cols)[number]) => c.name + (slope || mk.numbers === 'on' ? ' ' + num(c.v.findLast((x) => x !== null) ?? 0) : '')
    if (direct) r -= Math.min(Math.max(...cols.map((c) => w(endLabel(c), fs, 600))) + 14, (R - L) * 0.35)
    if (slope && !thumb) l += Math.max(...cols.map((c) => w(num(c.v[0] ?? 0)))) + 14
    if (colsType && showNumbers() && !isStacked(s.type)) T += fs + 6
    else if (axis) T += fs * 0.5

    // Label axis: wrap, then thin out, so labels never collide.
    let b = B
    const step = colsType ? (r - l) / cats.length : (r - l) / Math.max(1, cats.length - 1)
    const pos = (k: number) => (colsType ? l + step * (k + 0.5) : cats.length === 1 ? (l + r) / 2 : l + step * k)
    if (!thumb && s.labels.show) {
      const lines = cats.map((c) => (isTime(cats) || !colsType ? [c] : wrap(c, step - 6)).slice(0, 2))
      const deep = Math.max(...lines.map((x) => x.length))
      const widest = Math.max(...lines.flat().map((x) => w(x)))
      const every = slope ? 1 : Math.max(1, Math.ceil((widest + 10) / step))
      b -= deep * fs * 1.25 + 8
      if (s.labels.title) b -= fs * 1.5
      const edge = (k: number) => (colsType || cats.length === 1 ? 'middle'
        : k === 0 && l - w(cats[0]) / 2 < L ? 'start' : k === cats.length - 1 && r + w(cats[k]) / 2 > R ? 'end' : 'middle')
      const g = lines.map((ls, k) => {
        const end = k === cats.length - 1
        const crowded = !colsType && every > 1 && !end && (cats.length - 1 - k) * step < widest * 1.6
        if (!(k % every === 0 && !crowded) && !(end && !colsType)) return ''
        return ls.map((t, i) => text(pos(k), b + fs * 1.45 + i * fs * 1.2, t, { anchor: edge(k), fill: strong(cats[k]) ? st.text : st.muted, weight: strong(cats[k]) ? 700 : 400 })).join('')
      }).join('')
      out.push(part('labels', hit(l, b + 2, r - l, B - b) + g + (s.labels.title ? text(r, B, s.labels.title, { anchor: 'end' }) : '')))
    }
    v.range([b, T])
    if (axis) {
      out.push(part('values', hit(L, T, l - L, b - T) + ticks.map((t) =>
        (s.values.grid ? rule(l, v(t), r, v(t)) : '') + text(l - 10, v(t) + fs * 0.35, num(t), { anchor: 'end' })).join('')))
    }
    const base = v(Math.max(dom[0], Math.min(0, dom[1])))
    if (s.labels.line && !thumb && !slope) out.push(rule(l, base, r, base, mix(st.muted, st.background, 0.4)))
    if (slope && !thumb) out.push(rule(l, T, l, b) + rule(r, T, r, b))
    const line0 = v.copy()
    if (colsType) { bars(v.clamp(true), dom, step, l, false); return refs(line0, [l, T, r, b], true, averaged()) }

    const curve = { straight: curveLinear, smooth: curveMonotoneX, step: curveStep }[mk.curve]
    const acc = cats.map(() => 0)
    const ends: { c: (typeof cols)[number]; y: number }[] = []
    const front: string[] = []
    for (const c of cols) {
      const stacked = s.type === 'area-stacked'
      const pts = c.v.map((val, k) => {
        if (stacked) { const y0 = acc[k]; acc[k] += val ?? 0; return { k, y0, y1: acc[k], val } }
        return { k, y0: dom[0] > 0 ? dom[0] : 0, y1: val, val }
      })
      const ok = (p: (typeof pts)[number]) => p.y1 !== null
      const own = s.series[c.name] ?? {}
      const lw = thumb ? 1.5 : (own.width ?? mk.line) + (strong(c.name) ? 0.75 : 0)
      let g = ''
      if (s.type.startsWith('area')) {
        const a = area<(typeof pts)[number]>().defined(ok).curve(curve).x((p) => pos(p.k)).y0((p) => v(p.y0)).y1((p) => v(p.y1!))
        g += `<path d="${a(pts)}" fill="${esc(c.color)}"${stacked ? ` stroke="${esc(st.background)}" stroke-width="${thumb ? 0.5 : 1.5}"` : ` fill-opacity="${mk.fill / 100}"`}/>`
      }
      if (!stacked) {
        const p = line<(typeof pts)[number]>().defined(ok).curve(curve).x((q) => pos(q.k)).y((q) => v(q.y1!))(pts)
        const dash = own.dash === 'dashed' ? `${lw * 3} ${lw * 2.4}` : own.dash === 'dotted' ? `0.1 ${lw * 2.2}` : ''
        g += `<path d="${p}" fill="none" stroke="${esc(c.color)}" stroke-width="${lw}" stroke-linecap="round" stroke-linejoin="round"${dash ? ` stroke-dasharray="${dash}"` : ''}/>`
        if (o.edit) g += `<path d="${p}" fill="none" stroke="transparent" stroke-width="16"/>`
      }
      for (const q of pts) if (q.y1 !== null && q.val !== null && !thumb) {
        if ((mk.points || slope) && !stacked) g += `<circle cx="${pos(q.k)}" cy="${v(q.y1)}" r="${lw + 2}" fill="${esc(c.color)}" stroke="${esc(st.background)}" stroke-width="1.5"/>`
        if (live) g += `<circle cx="${pos(q.k)}" cy="${v(q.y1)}" r="9" fill="transparent"${tipAttr(`${cats[q.k]}\n${c.name}: ${num(q.val)}`)}/>`
      }
      const lastPt = pts.findLast(ok)
      if (lastPt) ends.push({ c, y: stacked ? (v(lastPt.y0) + v(lastPt.y1!)) / 2 : v(lastPt.y1!) })
      ;(strong(c.name) ? front : out).push(part('series:' + c.name, g))
    }
    out.push(...front)
    refs(line0, [l, T, r, b], true, averaged())

    /** Push labels apart just enough to read, with a leader when one moves. */
    const spread = (items: { y: number }[]) => {
      const gap = fs * 1.2
      const sorted = [...items].sort((p, q) => p.y - q.y).map((it) => ({ it, y: it.y }))
      for (let i = 1; i < sorted.length; i++) sorted[i].y = Math.max(sorted[i].y, sorted[i - 1].y + gap)
      const over = sorted.length ? sorted[sorted.length - 1].y - b : 0
      if (over > 0) {
        sorted[sorted.length - 1].y -= over
        for (let i = sorted.length - 2; i >= 0; i--) sorted[i].y = Math.min(sorted[i].y, sorted[i + 1].y - gap)
      }
      return new Map(sorted.map((x) => [x.it, x.y]))
    }
    if (direct) {
      const at = spread(ends)
      for (const e of ends) {
        const y = at.get(e)!
        const moved = Math.abs(y - e.y) > 3
        out.push(part('series:' + e.c.name, (moved ? rule(r + 2, e.y, r + 9, y, e.c.color) : '') +
          text(r + 12, y + fs * 0.35, clip(endLabel(e.c), R - r - 10), { fill: strong(e.c.name) || !s.highlight.length ? st.text : st.muted, weight: strong(e.c.name) ? 700 : 500 })))
      }
    }
    if (slope && !thumb) {
      const starts = cols.flatMap((c) => (c.v[0] === null ? [] : [{ c, y: v(c.v[0]!) }]))
      const at = spread(starts)
      for (const e of starts) out.push(part('series:' + e.c.name, text(l - 12, at.get(e)! + fs * 0.35, num(e.c.v[0]!), { anchor: 'end', fill: st.text })))
    }
  }

  function scatter() {
    const [cx, cy, cr] = [cols[0], cols[1] ?? cols[0], cols[2]]
    const nums = (c: typeof cx) => c.v.filter((x): x is number => x !== null)
    const loose = { ...s, lines: [], values: { ...s.values, min: '', max: '' } }
    const x = scaleLinear().domain(domain(loose, nums(cx)))
    const y = scaleLinear().domain(domain(s, nums(cy)))
    const fx = formatter(s, nums(cx)), fy = formatter(s, nums(cy))
    let l = L, b = B
    if (!thumb) {
      out.push(part('values', text(L, T + fs, s.values.title || cy.name)))
      T += fs * 2
      if (s.values.axis !== 'off') l += Math.max(...y.ticks(s.values.ticks).map((t) => w(fy(t)))) + 10
      b -= fs * 3.1
    }
    x.range([l, R - (thumb ? 0 : 8)]); y.range([b, T])
    if (!thumb && s.values.axis !== 'off') out.push(part('values', hit(L, T, l - L, b - T) + y.ticks(s.values.ticks).map((t) =>
      (s.values.grid ? rule(l, y(t), R, y(t)) : '') + text(l - 10, y(t) + fs * 0.35, fy(t), { anchor: 'end' })).join('')))
    if (!thumb && s.labels.show) out.push(part('labels', hit(l, b, R - l, B - b) + x.ticks(6).map((t) =>
      (s.values.grid ? rule(x(t), T, x(t), b) : '') + text(x(t), b + fs * 1.5, fx(t), { anchor: 'middle' })).join('') +
      text(R, b + fs * 3, s.labels.title || cx.name, { anchor: 'end' })))
    refs(y, [l, T, R, b], true, nums(cy), fy)
    const big = cr ? Math.max(1, ...nums(cr).map(Math.abs)) : 1
    const taken: [number, number, number, number][] = []
    const free = (box: [number, number, number, number]) => taken.every((q) => box[2] < q[0] || box[0] > q[2] || box[3] < q[1] || box[1] > q[3])
    const pts = cats.flatMap((cat, k) => {
      const vx = cx.v[k], vy = cy.v[k]
      if (vx === null || vy === null) return []
      const rad = (thumb ? (cr ? 0.16 : 0.3) : 1) * (cr ? 3 + Math.sqrt(Math.abs(cr.v[k] ?? 0) / big) * mk.dot * 3 : mk.dot)
      const p = { cat, X: x(vx), Y: y(vy), rad, tip: `${cat}\n${cx.name}: ${fx(vx)}\n${cy.name}: ${fy(vy)}${cr && cr.v[k] !== null ? `\n${cr.name}: ${num(cr.v[k]!)}` : ''}` }
      taken.push([p.X - rad, p.Y - rad, p.X + rad, p.Y + rad])
      return [p]
    }).sort((p, q) => q.rad - p.rad)
    const labels: string[] = []
    for (const p of pts) {
      const c = colorOf(s, d, p.cat)
      let g = `<circle cx="${p.X}" cy="${p.Y}" r="${p.rad}" fill="${esc(c)}" fill-opacity="${cr ? 0.75 : 0.9}" stroke="${esc(st.background)}" stroke-width="${thumb ? 0.4 : 1.5}"/>`
      if (live) g += `<circle cx="${p.X}" cy="${p.Y}" r="${Math.max(12, p.rad)}" fill="transparent"${tipAttr(p.tip)}/>`
      out.push(part('series:' + p.cat, g))
      if (thumb || mk.numbers === 'off') continue
      const ww = w(p.cat, fs, 500), off = p.rad + 5
      const spots = [[p.X + off, p.Y], [p.X - off - ww, p.Y], [p.X - ww / 2, p.Y - off - fs * 0.4], [p.X - ww / 2, p.Y + off + fs * 0.5]]
        .map(([lx, ly]) => ({ lx, ly, box: [lx, ly - fs * 0.6, lx + ww, ly + fs * 0.5] as [number, number, number, number] }))
      const spot = spots.find(({ box }) => box[0] > l && box[2] < R && box[1] > T && box[3] < b && free(box)) ?? (strong(p.cat) ? spots[0] : null)
      if (spot && (strong(p.cat) || !s.highlight.length)) {
        const { lx, ly } = spot
        taken.push(spot.box)
        labels.push(part('series:' + p.cat, text(lx, ly + fs * 0.35, p.cat, { fill: st.text, weight: strong(p.cat) ? 700 : 400, halo: true })))
      }
    }
    out.push(...labels)
  }

  function donut() {
    const vals = cols[0].v.map((v) => Math.max(0, v ?? 0))
    const total = vals.reduce((a, b) => a + b, 0) || 1
    const side = thumb ? 0 : fs * 1.8
    const labelled = !thumb && s.legend !== 'none'
    const rad = Math.max(8, Math.min((B - T) / 2 - side, (R - L) / 2 - (labelled ? (R - L) * 0.2 : 0)))
    const cx = (L + R) / 2, cy = (T + B) / 2
    const make = arc<{ a: number; b: number }>().innerRadius(rad * (mk.hole / 100)).outerRadius(rad)
      .startAngle((q) => q.a).endAngle((q) => q.b).cornerRadius(thumb ? 0 : Math.min(mk.radius, 8))
    const pct = new Intl.NumberFormat(s.format.locale, { style: 'percent', maximumFractionDigits: 0 })
    let a = 0
    const tags: { cat: string; y: number; right: boolean; txt: string; ax: number; ay: number }[] = []
    vals.forEach((val, k) => {
      if (!val) return
      const b = a + (val / total) * Math.PI * 2, mid = (a + b) / 2
      out.push(part('series:' + cats[k], `<path transform="translate(${cx},${cy})" d="${make({ a, b })}" fill="${esc(colorOf(s, d, cats[k]))}" stroke="${esc(st.background)}" stroke-width="${thumb ? 0.6 : 2}"${tipAttr(`${cats[k]}: ${num(val)}\n${pct.format(val / total)} of total`)}/>`))
      const ax = cx + Math.sin(mid) * (rad + 4), ay = cy - Math.cos(mid) * (rad + 4)
      tags.push({ cat: cats[k], right: Math.sin(mid) >= 0, y: cy - Math.cos(mid) * (rad + 16), ax, ay, txt: `${cats[k]} ${mk.numbers === 'off' ? '' : mk.numbers === 'on' ? num(val) : pct.format(val / total)}`.trim() })
      a = b
    })
    if (!labelled) return
    for (const right of [true, false]) {
      const list = tags.filter((t) => t.right === right).sort((p, q) => p.y - q.y)
      for (let i = 1; i < list.length; i++) list[i].y = Math.max(list[i].y, list[i - 1].y + fs * 1.3)
      const over = list.length ? list[list.length - 1].y - (B - 2) : 0
      if (over > 0) for (let i = list.length - 1, lim = B - 2; i >= 0; i--, lim -= fs * 1.3) list[i].y = Math.min(list[i].y, lim)
      for (const t of list) {
        // Follow the circle at the label's height so text hugs the ring.
        const dy = Math.min(Math.abs(t.y - cy), rad + 14)
        const x = cx + (right ? 1 : -1) * Math.max(Math.sqrt((rad + 16) ** 2 - dy ** 2), 6)
        out.push(part('series:' + t.cat, (Math.hypot(t.ax - x, t.ay - t.y) > 18 ? rule(t.ax, t.ay, x, t.y, st.muted) : '') +
          text(x + (right ? 4 : -4), t.y + fs * 0.35, clip(t.txt, right ? R - x - 4 : x - L - 4), { anchor: right ? 'start' : 'end', fill: st.text, weight: strong(t.cat) ? 700 : 500 })))
      }
    }
  }
}
