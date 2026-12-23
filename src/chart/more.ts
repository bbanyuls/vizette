import { scaleLinear } from 'd3-scale'
import { curveBumpX, line } from 'd3-shape'
import { mix, onColor } from './color'
import { headingUnit, isTime, type Data } from './data'
import type { Spec, Style } from './types'

type Box = [left: number, top: number, right: number, bottom: number]
interface TextLook { size?: number; weight?: number; fill?: string; anchor?: string; halo?: boolean; tail?: string }
interface Column { name: string; color: string; v: (number | null)[] }

/** What a drawing needs from the renderer: the data in drawing order, the space left, and ways to write and draw. */
export interface Kit {
  /** Ends of the value axis, as typed or chosen. */
  dom: [number, number]
  s: Spec; d: Data; thumb: boolean; live: boolean; box: Box; cats: string[]; cols: Column[]
  w: (t: string, size?: number, weight?: number) => number
  text: (x: number, y: number, t: string, a?: TextLook) => string
  /** A label as people read it, such as a date. */
  say: (cat: string) => string
  fitted: (t: string, max: number, lines: number) => string[]
  clip: (t: string, max: number, weight?: number) => string
  part: (id: string, body: string) => string
  put: (...svg: string[]) => void
  /** `row` when the first line does not name the row. */
  tip: (t: string, row?: string) => string
  /** Drawn for a published page. */
  web: boolean
  /** Notes where the value of a row is drawn, for notes tied to it. */
  spot: (row: string, x: number, y: number, col?: string) => void
  /** The whole table, with the columns that are not drawn. */
  all: Data
  /** Words that color the rows, and the one of a row. */
  words: string[] | null
  wordOf: (row: string) => string
  /** A place's name in the language of the numbers. */
  title: (place: { name: string; code: string }) => string
  gridline: (x1: number, y1: number, x2: number, y2: number) => string
  num: (n: number) => string
  /** Numbers with the decimals these values need. */
  numOf: (values: number[]) => (n: number) => string
  /** Writes numbers with the decimals these values need. */
  writer: (values: number[], unit?: { prefix: string; suffix: string } | null) => (n: number) => string
  paint: (name: string) => string
  ticksFor: (scale: ReturnType<typeof scaleLinear<number, number>>, count: number, across: boolean, plain?: boolean) => { ticks: number[]; say: (n: number) => string }
  thin: (spans: [number, number][], even: boolean) => boolean[]
}

export const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)
export const rect = (x: number, y: number, ww: number, h: number, fill: string, more = '') =>
  `<rect x="${x.toFixed(2)}" y="${y.toFixed(2)}" width="${Math.max(0, ww).toFixed(2)}" height="${Math.max(0, h).toFixed(2)}" fill="${esc(fill)}"${more}/>`
/** Something a chart has to say instead of being drawn, on as many lines as it needs. */
export const saying = (k: Kit, y: number, words: string, a: TextLook = {}) => { const [L, , R] = k.box, fs = k.s.style.textSize, lines = k.fitted(words, R - L, 4); return lines.map((t, i) => k.text((L + R) / 2, y + (i - lines.length + 1) * fs * 1.3, t, { anchor: 'middle', ...a })).join('') }
export const real = (list: (number | null)[]) => list.filter((v): v is number => v !== null)
/** Published shares that are rounded add up to 99 or 101. They are said as they were published, and only drawn to fill the whole. */
export const published = (s: Spec, names: string[], sum: number) => Math.abs(sum - 100) <= 3.0001 && names.every((n) => s.format.suffix.trim() === '%' || /^%|percent/i.test(headingUnit(n)))
export const percent = (locale: string, part: number) => {
  // The order of adding up leaves 0.125 a hair above or below itself, and that decides how it rounds.
  const n = +part.toPrecision(10)
  const f = new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 0 })
  return n > 0 && n < 0.005 ? '<' + f.format(0.01) : f.format(n)
}

/** Two colours that meet at zero, or one that deepens from the smallest to the largest. */
export function shader(st: Style) {
  const cool = st.palette[1] ?? st.muted, pale = mix(st.background, st.muted, 0.12)
  return (v: number, [lo, hi]: number[]) => {
    if (lo < 0 && hi > 0) return mix(pale, v < 0 ? cool : st.palette[0], Math.abs(v) / Math.max(-lo, hi))
    return mix(mix(pale, st.palette[0], 0.08), mix(st.palette[0], st.text, 0.2), hi > lo ? (v - lo) / (hi - lo) : 0.5)
  }
}
/** What the shades mean: the smallest and largest value with the colours between them. */
export function scaleKey(k: Kit, L: number, T: number, R: number, whole: number[], shade: ReturnType<typeof shader>) {
  const fs = k.s.style.textSize, wide = Math.min(160, (R - L) / 3), stops = Array.from({ length: 24 }, (_, i) => whole[0] + ((whole[1] - whole[0]) * (i + 0.5)) / 24)
  const a = k.num(whole[0]), at = L + k.w(a) + 8
  k.put(k.part('legend', k.text(L, T + fs, a) + stops.map((v, i) => rect(at + (wide * i) / 24, T + fs * 0.2, wide / 24 + 0.5, fs * 0.9, shade(v, whole))).join('') + k.text(at + wide + 8, T + fs, k.num(whole[1]))))
}

/** How many lines of a name fit in a row. */
export const rowsIn = (high: number, fs: number) => Math.max(1, Math.min(3, Math.floor(high / (fs * 1.15))))
/** Lines of a name, centered on the middle of its row. */
export const stacked = (lines: string[], mid: number, fs: number, draw: (t: string, y: number) => string) => lines.map((t, i) => draw(t, mid + fs * 0.35 + (i - (lines.length - 1) / 2) * fs * 1.1)).join('')

/** A table whose cells are shaded by value. */
export function heatmap(k: Kit) {
  const { s, thumb, cats, cols } = k, { style: st, marks: mk } = s, fs = st.textSize
  let [L, T, R, B] = k.box
  const every = real(cols.flatMap((c) => c.v)), apart = mk.each && !thumb
  const shade = shader(st), range = (list: number[]) => [Math.min(...list), Math.max(...list)]
  const whole = range(every)
  if (!thumb && s.legend !== 'none' && !apart && every.length) {
    scaleKey(k, L, T, R, whole, shade)
    T += fs * 1.4 + 14
  }
  const lab = thumb || !s.labels.show ? 0 : Math.min(Math.max(...cats.map((c) => k.w(k.say(c)))) + 12, (R - L) * 0.32)
  const cw = (R - L - lab) / cols.length, gap = cw > 14 ? 2 : 0
  if (!thumb) {
    const heads = cols.map((c) => k.fitted(c.name, cw - 6, 3)), deep = Math.max(...heads.map((h) => h.length)), skip = Math.ceil((fs * 2.2) / cw)
    cols.forEach((c, i) => { if (i % skip === 0) k.put(k.part('series:' + c.name, heads[i].map((t, j) => k.text(L + lab + cw * (i + 0.5), T + fs + (deep - heads[i].length + j) * fs * 1.15, t, { anchor: 'middle', fill: st.text, weight: s.highlight.includes(c.name) ? 700 : 500 })).join(''))) })
    T += deep * fs * 1.15 + 8
  }
  const ch = (B - T) / cats.length, vgap = ch > 8 ? gap : 0
  if (lab) k.put(k.part('labels', cats.map((c, r) => (r % Math.ceil((fs * 1.15) / ch) ? '' : stacked(k.fitted(k.say(c), lab - 10, rowsIn(ch, fs)), T + ch * (r + 0.5), fs, (t, y) => k.text(L, y, t, { fill: st.text })))).join('')))
  // Columns that are shaded on their own have decimals of their own.
  const nums = cols.map((c) => (apart ? k.numOf(real(c.v)) : k.num)), widest = Math.max(0, ...cols.flatMap((c, i) => real(c.v).map((v) => k.w(nums[i](v), fs, 500))))
  const written = !thumb && mk.numbers !== 'off' && widest < cw - 8 && ch > fs * 1.3
  cols.forEach((c, i) => {
    const own = apart ? range(real(c.v)) : whole
    k.put(k.part('series:' + c.name, c.v.map((v, r) => {
      const x = L + lab + cw * i, y = T + ch * r
      if (v === null) return rect(x + 1, y + 1, cw - gap - 1, ch - vgap - 1, 'none', ` stroke="${esc(st.grid)}" stroke-dasharray="2 3"`)
      if (!thumb) k.spot(cats[r], x + (cw - gap) / 2, y + ch / 2, c.name)
      const fill = shade(v, own)
      return rect(x, y, cw - gap, ch - vgap, fill, `${gap ? ` rx="${Math.min(mk.radius, 6)}"` : ''}${k.tip(`${cats[r]}\n${c.name}: ${nums[i](v)}`)}`)
        + (written ? k.text(x + (cw - gap) / 2, y + (ch - vgap) / 2 + fs * 0.35, nums[i](v), { anchor: 'middle', weight: 500, fill: onColor(fill) }) : '')
    // The shade is the value, so a column that is emphasized gets a frame and the others keep theirs.
    }).join('') + (!thumb && s.highlight.includes(c.name) ? rect(L + lab + cw * i - 1, T - 1, cw - gap + 2, B - T - vgap + 2, 'none', ` rx="${Math.min(mk.radius, 6) + 1}" stroke="${esc(st.text)}" stroke-width="2"`) : '')))
  })
}

/** Rectangles as close to squares as they come, with areas that follow the values. Values must be sorted, largest first. */
export function squarify(values: number[], [L, T, R, B]: Box): Box[] {
  const out: Box[] = []
  let [l, t] = [L, T], left = values.reduce((a, v) => a + v, 0), at = 0
  while (at < values.length && left > 0) {
    const ww = R - l, h = B - t, side = Math.min(ww, h), unit = (ww * h) / left
    const worst = (n: number) => { const row = values.slice(at, at + n), sum = row.reduce((a, v) => a + v, 0) * unit, deep = sum / side; return Math.max(...row.map((v) => { const long = (v * unit) / deep; return Math.max(long / deep, deep / long) })) }
    let n = 1
    while (at + n < values.length && worst(n + 1) <= worst(n)) n++
    const row = values.slice(at, at + n), sum = row.reduce((a, v) => a + v, 0), deep = (sum * unit) / side
    let p = ww < h ? l : t
    for (const v of row) {
      const long = (v / sum) * side
      out.push(ww < h ? [p, t, p + long, t + deep] : [l, p, l + deep, p + long])
      p += long
    }
    if (ww < h) t += deep; else l += deep
    left -= sum
    at += n
  }
  return out
}

/** Parts of a whole as areas. */
export function treemap(k: Kit) {
  const { s, thumb, cats, cols } = k, { style: st, marks: mk } = s, fs = st.textSize
  const rows = cats.map((cat, i) => ({ cat, v: Math.max(0, cols[0].v[i] ?? 0) })).filter((q) => q.v > 0).sort((a, b) => b.v - a.v)
  const total = rows.reduce((a, q) => a + q.v, 0), own = published(s, [cols[0].name], total), gap = thumb ? 0.5 : 1
  squarify(rows.map((q) => q.v), k.box).forEach(([l, t, r, b], i) => {
    const { cat, v } = rows[i], fill = k.paint(cat), ww = r - l - gap * 2, h = b - t - gap * 2
    let g = rect(l + gap, t + gap, ww, h, fill, ` rx="${thumb ? 0 : Math.max(0, Math.min(mk.radius, ww / 4, h / 4))}"${k.tip(`${cat}: ${k.num(v)}${own ? '' : `\n${percent(s.format.locale, v / total)} of total`}`)}`)
    const n = mk.numbers === 'off' ? '' : mk.numbers === 'on' || own ? k.num(v) : percent(s.format.locale, v / total), pad = Math.min(10, ww * 0.1)
    if (!thumb && s.legend !== 'none' && ww > fs * 3 && h > fs * 1.7) {
      const most = Math.floor((h - pad) / (fs * 1.2)), lines = k.fitted(k.say(cat), ww - pad * 2, Math.max(1, Math.min(3, most - (n ? 1 : 0)))), look = { fill: onColor(fill), weight: 600 }
      // The first letters of a date or a short name say nothing.
      if (!lines.at(-1)!.includes('…') || lines.join('').length > 6) {
        g += lines.map((q, j) => k.text(l + gap + pad, t + gap + pad * 0.6 + fs * (1 + j * 1.2), q, look)).join('')
        if (n && most > lines.length && k.w(n) < ww - pad * 2) g += k.text(l + gap + pad, t + gap + pad * 0.6 + fs * (1 + lines.length * 1.2), n, { ...look, weight: 400 })
      }
    }
    if (!thumb) k.spot(cat, (l + r) / 2, (t + b) / 2)
    k.put(k.part('series:' + cat, g))
  })
}

/** A hundred squares shared out by the largest remainder, so they always add up to a hundred. */
export function hundred(values: number[]): number[] {
  const total = values.reduce((a, v) => a + v, 0) || 1, exact = values.map((v) => (v / total) * 100), out = exact.map(Math.floor)
  const order = exact.map((v, i) => [v - out[i], i]).sort((a, b) => b[0] - a[0])
  for (let i = 0, left = 100 - out.reduce((a, v) => a + v, 0); i < left && total > 0 && i < order.length; i++) out[order[i][1]]++
  return out
}

/** Parts of a hundred, each square worth one percent. */
export function waffle(k: Kit) {
  const { s, thumb, cats, cols } = k, { style: st, marks: mk } = s, fs = st.textSize, [L, T, R, B] = k.box
  const rows = cats.map((name, i) => ({ name, v: Math.max(0, cols[0].v[i] ?? 0), color: k.paint(name) })).filter((q) => q.v > 0)
  // More than eight colours cannot be told apart, so the smallest are counted together.
  if (rows.length > 8) {
    const small = new Set([...rows].sort((a, b) => b.v - a.v).slice(7)), rest = [...small].reduce((a, q) => a + q.v, 0)
    const kept = rows.filter((q) => !small.has(q))
    rows.splice(0, rows.length, ...kept, { name: `${small.size} others`, v: rest, color: mix(st.muted, st.background, 0.4) })
  }
  const total = rows.reduce((a, q) => a + q.v, 0), own = published(s, [cols[0].name], total), named = !thumb && s.legend !== 'none'
  const side = Math.min(B - T, named ? (R - L) * 0.6 : R - L), cell = side / 10, x0 = named ? L : (L + R - side) / 2, y0 = T + (B - T - side) / 2
  const share = hundred(rows.map((q) => q.v))
  // A part too small for a square is not called a whole percent.
  const says = (q: (typeof rows)[number], i: number) => (mk.numbers === 'off' ? '' : mk.numbers === 'on' || own ? k.num(q.v) : percent(s.format.locale, share[i] ? q.v / total : 0.001))
  const each = side / Math.max(1, rows.length), room = R - x0 - side - 28, two = each >= fs * 2.7 && rows.some((q, i) => k.w(q.name, fs, 600) > room - fs * 1.8 - k.w(says(q, i), fs, 700)), lh = Math.min(fs * (two ? 2.9 : 2), each)
  let at = 0
  rows.forEach((q, i) => {
    const tip = k.tip(`${q.name}: ${k.num(q.v)}${own ? '' : `\n${percent(s.format.locale, q.v / total)} of total`}`)
    let g = Array.from({ length: share[i] }, () => { const c = at++; return rect(x0 + (c % 10) * cell, y0 + Math.floor(c / 10) * cell, cell * 0.9, cell * 0.9, q.color, ` rx="${thumb ? 0 : Math.min(mk.radius, cell / 2)}"${tip}`) }).join('')
    if (!thumb && share[i]) { const mid = at - Math.ceil(share[i] / 2); k.spot(q.name, x0 + ((mid % 10) + 0.5) * cell, y0 + (Math.floor(mid / 10) + 0.5) * cell) }
    if (named) {
      const y = y0 + lh * (i + 0.5), box = fs * 0.85, n = says(q, i)
      g += rect(x0 + side + 28 - cell * 0.1, y - box / 2, box, box, q.color, ` rx="${box / 4}"`) + (() => { const lines = k.fitted(k.say(q.name), room - fs * 1.8 - k.w(n, fs, 700), two ? 2 : 1); return stacked(lines, y, fs, (t, at) => k.text(x0 + side + 28 + fs * 1.3, at, t, { fill: st.text, weight: s.highlight.includes(q.name) ? 700 : 500, tail: t === lines.at(-1) ? n : '' })) })()
    }
    k.put(k.part('series:' + q.name, g))
  })
}

/** Two series back to back, with the names between them. */
export function butterfly(k: Kit) {
  const { s, thumb, cats, cols } = k, { style: st, marks: mk } = s, fs = st.textSize
  let [L, T, R, B] = k.box
  const lab = thumb ? 3 : !s.labels.show ? 12 : Math.min(Math.max(...cats.map((c) => k.w(k.say(c), fs, 400))) + 24, (R - L) * 0.34)
  const cx = (L + R) / 2, sides = [[cx - lab / 2, L, -1], [cx + lab / 2, R, 1]]
  const all = real(cols.flatMap((c) => c.v)).filter((v) => v > 0)
  if (!thumb) {
    cols.forEach((c, i) => k.put(k.part('series:' + c.name, k.text(sides[i][0], T + fs, k.clip(c.name, (R - L - lab) / 2, 600), { fill: st.text, weight: 600, anchor: i ? 'start' : 'end' }))))
    T += fs * 1.9
  }
  let band = (B - T) / cats.length
  const written = !thumb && mk.numbers !== 'off' && band > fs * 1.05 && (mk.numbers === 'on' || cats.length <= 24)
  const axis = !thumb && (s.values.axis === 'on' || (s.values.axis === 'auto' && !written))
  if (axis) { B -= fs * 1.7; band = (B - T) / cats.length }
  const margin = written ? Math.max(0, ...all.map((v) => k.w(k.num(v), fs, 500))) + 8 : axis ? k.w(k.num(Math.max(0, ...all))) / 2 : 0
  const v = scaleLinear().domain([0, Math.max(...all, 0) || 1]).range([0, (R - L - lab) / 2 - margin])
  if (axis) {
    v.nice(s.values.ticks)
    const { ticks, say } = k.ticksFor(v, s.values.ticks, true)
    k.put(k.part('values', sides.map(([x, , way]) => ticks.map((t) => (s.values.grid ? k.gridline(x + way * v(t), T, x + way * v(t), B) : '') + k.text(x + way * v(t), B + fs * 1.4, say(t), { anchor: 'middle' })).join('')).join('')))
  }
  const th = Math.min(band * (mk.thickness / 100), thumb ? 99 : 64), skip = Math.ceil((fs * 1.15) / band)
  cols.forEach((c, i) => {
    const [x, , way] = sides[i]
    k.put(k.part('series:' + c.name, c.v.map((n, r) => {
      if (n === null || n <= 0) return ''
      const long = v(n)
      if (!thumb) k.spot(cats[r], x + way * (long + (written ? k.w(k.num(n), fs, 500) + 14 : 0)), T + band * (r + 0.5), c.name)
      const y = T + band * (r + 0.5) - th / 2, q = Math.min(thumb ? 0 : mk.radius, th / 2, long), end = x + way * long
      return `<path d="M${x},${y}H${end - way * q}Q${end},${y} ${end},${y + q}V${y + th - q}Q${end},${y + th} ${end - way * q},${y + th}H${x}Z" fill="${esc(c.color)}"${k.tip(`${cats[r]}\n${c.name}: ${k.num(n)}`)}/>`
        + (written ? k.text(end + way * 7, y + th / 2 + fs * 0.35, k.num(n), { anchor: way > 0 ? 'start' : 'end', weight: 500, fill: st.text }) : '')
    }).join('')))
  })
  if (!thumb && s.labels.show) k.put(k.part('labels', cats.map((c, r) => (r % skip ? '' : stacked(k.fitted(k.say(c), lab - 16, rowsIn(band, fs)), T + band * (r + 0.5), fs, (t, y) => k.text(cx, y, t, { anchor: 'middle', fill: st.text })))).join('')))
}

/** Places in each row, 1 for the largest. Equal values share a place but keep a line of their own. */
export function places(cols: { v: (number | null)[] }[], rows: number, smallest = false): { slot: number; place: number }[][] {
  const out = cols.map((): { slot: number; place: number }[] => Array(rows))
  for (let r = 0; r < rows; r++) {
    const list = cols.flatMap((c, i) => (c.v[r] === null ? [] : [{ i, v: c.v[r]! }])).sort((a, b) => (smallest ? a.v - b.v : b.v - a.v))
    list.forEach((q, slot) => { out[q.i][r] = { slot, place: list.findIndex((o) => o.v === q.v) + 1 } })
  }
  return out
}

/** Who is ahead at each moment, and when they changed places. */
export function bump(k: Kit) {
  const { s, thumb, cats, cols } = k, { style: st, marks: mk } = s, fs = st.textSize
  let [L, T, R, B] = k.box
  const names = thumb || s.legend === 'none' ? 0 : Math.min(Math.max(...cols.map((c) => k.w(c.name, fs, 700))) + 14, (R - L) * 0.32)
  // Long names wrap when that keeps all of them. Dates are short, and thinned out instead.
  // The first name moves inwards to stay on the sheet, which leaves less for the rest.
  const room = cats.length > 1 ? (((R - L - names - fs * 1.9) / (cats.length - 1) - 10) * 2) / 3 : R - L - names, wrapped = room > fs * 4 && !isTime(cats) && cats.some((c) => k.w(c) > room), heads = cats.map((c) => (wrapped ? k.fitted(c, room, 3) : [isTime(cats) ? k.say(c) : k.clip(k.say(c), Math.max(fs * 3, Math.min(fs * 10, room * 1.5)))]))
  if (!thumb && s.labels.show) B -= fs * (0.7 + 1.2 * Math.max(...heads.map((h) => h.length)))
  const step = (B - T) / cols.length, rad = thumb ? 1.6 : Math.min(step * 0.42, fs * 0.95)
  const l = L + rad, r = R - names - rad, x = (i: number) => (cats.length === 1 ? (l + r) / 2 : l + ((r - l) * i) / (cats.length - 1)), y = (slot: number) => T + step * (slot + 0.5)
  const wide = cats.length > 1 ? (r - l) / (cats.length - 1) : r - l, dotted = wide > rad * 2.6
  const at = places(cols, cats.length, mk.sort === 'asc')
  const strong = (n: string) => s.highlight.includes(n)
  cols.map((c, i) => ({ c, spots: at[i] })).sort((a, b) => +strong(a.c.name) - +strong(b.c.name)).forEach(({ c, spots }) => {
    const pts = cats.map((_, i) => spots[i] ?? null), last = pts.findLastIndex(Boolean)
    if (last < 0) return
    const path = line<(typeof pts)[number]>().defined(Boolean).curve(curveBumpX).x((_, i) => x(i)).y((p) => y(p!.slot))(pts)
    let g = `<path d="${path}" fill="none" stroke="${esc(c.color)}" stroke-width="${thumb ? 1.5 : (s.series[c.name]?.width ?? mk.line) * (strong(c.name) ? 1.6 : 1.2)}" stroke-linecap="round"/>`
    pts.forEach((p, i) => {
      if (!p) return
      const end = !pts[i - 1] || !pts[i + 1]
      if (!thumb) k.spot(cats[i], x(i), y(p.slot), c.name)
      if (dotted || end) {
        g += `<circle cx="${x(i)}" cy="${y(p.slot)}" r="${rad}" fill="${esc(c.color)}"/>`
        if (!thumb && mk.numbers !== 'off' && rad > fs * 0.65) g += k.text(x(i), y(p.slot) + fs * 0.32, String(p.place), { anchor: 'middle', size: fs * 0.9, weight: 600, fill: onColor(c.color) })
      }
      if (k.live) g += `<circle cx="${x(i)}" cy="${y(p.slot)}" r="${Math.max(9, rad)}" fill="transparent"${k.tip(`${cats[i]}\n${c.name}: ${p.place}. ${k.num(c.v[i]!)}`)}/>`
    })
    if (names) g += stacked(k.fitted(c.name, names - 14, rowsIn(step, fs)), y(pts[last]!.slot), fs, (t, at) => k.text(x(last) + rad + 8, at, t, { fill: strong(c.name) || !s.highlight.length ? st.text : st.muted, weight: strong(c.name) ? 700 : 500, halo: last < cats.length - 1 }))
    k.put(k.part('series:' + c.name, g))
  })
  if (!thumb && s.labels.show) {
    const spans = heads.map((q, i): [number, number] => { const h = Math.max(...q.map((t) => k.w(t))) / 2, m = Math.max(L + h, x(i)); return [m - h, m + h] }), keep = k.thin(spans, true)
    k.put(k.part('labels', heads.map((q, i) => (keep[i] || wrapped ? q.map((t, j) => k.text((spans[i][0] + spans[i][1]) / 2, B + fs * (1.6 + j * 1.2), t, { anchor: 'middle' })).join('') : '')).join('')))
  }
}

/** Equal steps over the range of the values, and how many values fall in each. */
export function bins(values: number[], wanted: number): { from: number; to: number; count: number }[] {
  if (!values.length) return []
  const lo = Math.min(...values), hi = Math.max(...values)
  const n = wanted || Math.min(30, Math.max(5, Math.ceil(Math.log2(values.length)) + 1))
  const scale = scaleLinear().domain(hi > lo ? [lo, hi] : [lo - 0.5, lo + 0.5]).nice(n), ticks = scale.ticks(n)
  // The edges are round numbers, so they are made from the step instead of read from the ends.
  const step = ticks[1] - ticks[0], edges = [...ticks]
  while (edges[0] > lo) edges.unshift(+(edges[0] - step).toPrecision(12))
  while (edges.at(-1)! < hi) edges.push(+(edges.at(-1)! + step).toPrecision(12))
  return edges.slice(1).map((to, i) => ({ from: edges[i], to, count: values.filter((v) => v >= edges[i] && (v < to || (i === edges.length - 2 && v === to))).length }))
}

/** How often values fall in each step of their range. */
export function histogram(k: Kit) {
  const { s, thumb, cols } = k, { style: st, marks: mk } = s, fs = st.textSize
  let [L, T, R, B] = k.box
  const list = bins(real(cols[0].v), mk.bins)
  if (!list.length) return
  const edges = [list[0].from, ...list.map((b) => b.to)], num = k.writer(edges)
  const v = scaleLinear().domain([0, Math.max(...list.map((b) => b.count))]).nice(s.values.ticks)
  if (!thumb) {
    k.put(k.part('values', k.text(L, T + fs, s.values.title || 'Number of rows')))
    T += fs * (mk.numbers === 'on' ? 3.2 : 2)
    if (s.labels.show) B -= fs * 3.1
  }
  v.range([B, T])
  const whole = k.ticksFor(v, s.values.ticks, false, true).ticks.filter(Number.isInteger), say = (n: number) => n.toLocaleString(s.format.locale)
  const axis = !thumb && s.values.axis !== 'off'
  if (axis) L += Math.max(...whole.map((t) => k.w(say(t)))) + 10
  if (axis) k.put(k.part('values', whole.map((t) => (s.values.grid ? k.gridline(L, v(t), R, v(t)) : '') + k.text(L - 10, v(t) + fs * 0.35, say(t), { anchor: 'end' })).join('')))
  const x = scaleLinear().domain([list[0].from, list.at(-1)!.to]).range([L, R]), gap = thumb ? 0.4 : 1
  k.put(k.part('series:' + cols[0].name, list.map((b) => {
    if (!b.count) return ''
    const l = x(b.from) + gap / 2, ww = x(b.to) - x(b.from) - gap
    return rect(l, v(b.count), ww, B - v(b.count), cols[0].color, k.tip(`${num(b.from)} to ${num(b.to)}\n${b.count} ${b.count === 1 ? 'row' : 'rows'}`))
      + (!thumb && mk.numbers === 'on' ? k.text(l + ww / 2, v(b.count) - 6, String(b.count), { anchor: 'middle', weight: 500, fill: st.text, halo: true }) : '')
  }).join('')))
  if (thumb || !s.labels.show) return
  // Bars stand between edges, so the edges carry the numbers.
  const room = Math.max(...edges.map((e) => k.w(num(e)))) + 12, skip = Math.ceil(room / (x(edges[1]) - x(edges[0])))
  k.put(k.part('labels', edges.map((e, i) => (i % skip ? '' : k.text(Math.min(x(e), R + st.padding - 4 - k.w(num(e)) / 2), B + fs * 1.5, num(e), { anchor: 'middle' }))).join('') + k.text(R, B + fs * 3, k.clip(s.labels.title || cols[0].name, R - L), { anchor: 'end' })))
}
