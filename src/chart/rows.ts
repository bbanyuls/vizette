import { scaleLinear } from 'd3-scale'
import { mix, onColor } from './color'
import { flag, hasFlag } from './flags'
import { inOrder, isTime, daysOf, unitOf, wordColumns, isYears } from './data'
import { esc, real, rect, saying, rowsIn, scaleKey, shader, stacked, type Kit } from './more'

const middle = (list: number[]) => { const s = [...list].sort((a, b) => a - b), h = s.length >> 1; return s.length % 2 ? s[h] : (s[h - 1] + s[h]) / 2 }

/** How far each dot moves off the centre so that none covers another. Places must be sorted. */
export function swarm(xs: number[], r: number, room: number): number[] {
  const ys: number[] = [], step = r * 0.6
  xs.forEach((x, i) => {
    const near: number[] = []
    for (let j = i - 1; j >= 0 && x - xs[j] < r * 2; j--) near.push(j)
    const free = (y: number) => near.every((j) => (x - xs[j]) ** 2 + (y - ys[j]) ** 2 >= (r * 1.96) ** 2)
    let y = 0
    // Where a row is full, dots overlap at the centre and do not spill into the next row.
    for (let n = 1; !free(y); n++) { y = (n % 2 ? 1 : -1) * Math.ceil(n / 2) * step; if (Math.abs(y) > room) { y = 0; break } }
    ys.push(y)
  })
  return ys
}

/** Every value as a dot along one axis, in a row for each column or for each kind. */
export function strip(k: Kit) {
  const { s, thumb, cats, cols } = k, { style: st, marks: mk } = s, fs = st.textSize
  let [L, T, R, B] = k.box
  const by = wordColumns(s).find((x) => x.name === mk.group)
  const lanes = by && !thumb
    ? [...by.distinct, ...(by.values.includes('') ? [''] : [])].map((name) => ({ name: name || 'Other', id: null, pts: cats.flatMap((cat, i) => (cols[0].v[i] !== null && (by.of.get(cat) ?? '') === name ? [{ cat, v: cols[0].v[i]! }] : [])) }))
    : cols.map((c) => ({ name: c.name, id: 'series:' + c.name, pts: cats.flatMap((cat, i) => (c.v[i] === null ? [] : [{ cat, v: c.v[i]! }])) }))
  const lab = thumb || !s.labels.show ? 0 : Math.min(Math.max(...lanes.map((q) => k.w(q.name, fs, 600))) + 14, (R - L) * 0.3)
  const axis = !thumb && s.values.axis !== 'off', dot = thumb ? 1.4 : mk.dot
  if (axis) B -= fs * (s.values.title ? 3 : 1.6)
  if (mk.middle && !thumb) T += fs * 1.2
  const x = scaleLinear().domain(k.dom).range([L + lab + dot, R - Math.max(dot, 10)])
  const band = (B - T) / lanes.length
  if (axis) {
    const { ticks, say } = k.ticksFor(x, s.values.ticks, true)
    k.put(k.part('values', ticks.map((t) => (s.values.grid ? k.gridline(x(t), T, x(t), B) : '') + k.text(x(t), B + fs * 1.4, say(t), { anchor: 'middle' })).join('') + (s.values.title ? k.text(R, B + fs * 2.9, s.values.title, { anchor: 'end' }) : '')))
  }
  const names: string[] = []
  // Crowded rows make the dots of every row smaller, so size never seems to mean something.
  let r = dot
  const packed = (q: (typeof lanes)[number]) => { const xs = q.pts.map((p) => x(p.v)).sort((a, b) => a - b), ys = swarm(xs, r, band / 2 - r); return ys.some((y, j) => j > 0 && y === 0 && ys[j - 1] === 0 && xs[j] - xs[j - 1] < r) }
  while (r > (thumb ? 0.8 : 2) && lanes.some(packed)) r *= 0.85
  lanes.forEach((q, i) => {
    const cy = T + band * (i + 0.5), pts = q.pts.sort((a, b) => a.v - b.v), xs = pts.map((p) => x(p.v))
    const ys = swarm(xs, r, band / 2 - r)
    if (i && !thumb) k.put(rect(L, T + band * i, R - L, 1, st.grid))
    if (lab) { const lines = k.fitted(q.name, lab - 12, rowsIn(band, fs)), body = lines.map((t, j) => k.text(L, cy + fs * 0.35 + (j - (lines.length - 1) / 2) * fs * 1.15, t, { fill: st.text, weight: 600 })).join(''); k.put(k.part(q.id ?? 'labels', body)) }
    const lit = (cat: string) => s.highlight.includes(cat)
    pts.map((p, j) => ({ p, j })).sort((a, b) => +lit(a.p.cat) - +lit(b.p.cat)).forEach(({ p, j }) => {
      if (!thumb) k.spot(p.cat, xs[j], cy + ys[j], by ? cols[0].name : q.name)
      const color = k.paint(p.cat), big = lit(p.cat) ? r * 1.35 : r
      k.put(k.part('series:' + p.cat, `<circle cx="${xs[j].toFixed(1)}" cy="${(cy + ys[j]).toFixed(1)}" r="${big.toFixed(1)}" ${mk.hollow && !thumb ? `fill="${esc(st.background)}" stroke="${esc(color)}" stroke-width="1.5"` : `fill="${esc(color)}" fill-opacity="${mk.solid / 100}" stroke="${esc(st.background)}" stroke-width="${thumb ? 0.3 : 0.8}"`}${k.tip(`${p.cat}\n${by ? cols[0].name : q.name}: ${k.num(p.v)}`)}/>`))
      if (lit(p.cat) && !thumb) names.push(k.part('series:' + p.cat, k.text(xs[j], cy + ys[j] - big - 5, p.cat, { anchor: 'middle', fill: st.text, weight: 700, halo: true })))
    })
    if (mk.middle && !thumb && pts.length > 2) {
      const m = middle(pts.map((p) => p.v)), half = Math.min(band / 2 - 1, Math.max(fs, ...ys.map((y) => Math.abs(y) + r + 4)))
      names.push(k.part('marks', rect(x(m) - 1, cy - half, 2, half * 2, st.text, k.tip(`${q.name}\nMedian: ${k.num(m)}`)) + (i === 0 ? k.text(x(m), cy - half - 5, 'Median', { anchor: 'middle', fill: st.text, halo: true }) : '')))
    }
  })
  k.put(...names)
}

const DAY = 864e5
/** One square for every day, in weeks from left to right. */
export function days(k: Kit) {
  const { s, thumb, cats, cols } = k, { style: st, marks: mk } = s, fs = st.textSize
  let [L, T, R, B] = k.box
  const when = thumb ? null : daysOf(cats)
  if (!when && !thumb) return k.put(saying(k, (T + B) / 2, 'A calendar needs a date with its year in every row, such as 2025-03-09'))
  const first = Date.UTC(2025, 0, 6), at = new Map<number, number>()
  cats.forEach((_, i) => { const v = cols[0].v[i]; if (v !== null) at.set(when ? when[i] : first / DAY + i, v) })
  const seed = [...at.values()]
  if (thumb) for (let i = 0; i < 84; i++) if (!at.has(first / DAY + i)) at.set(first / DAY + i, seed[(i * 5 + (i >> 3)) % seed.length] ?? 0)
  const all = [...at.keys()], range = [Math.min(...at.values()), Math.max(...at.values())], shade = shader(st)
  let [from, to] = [Math.min(...all), Math.max(...all)]
  if (thumb) to = Math.min(to, from + 83)
  if (!thumb && s.legend !== 'none') { scaleKey(k, L, T, R, range, shade); T += fs * 1.4 + 14 }
  const year = (d: number) => new Date(d * DAY).getUTCFullYear(), write = (d: number, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(s.format.locale === 'en-US' ? 'en-GB' : s.format.locale, { ...o, timeZone: 'UTC' }).format(d * DAY)
  // Up to a year stays in one piece. Longer stretches get a block for each year.
  const long = to - from >= 371, one = year(from) === year(to)
  const parts = long ? Array.from({ length: year(to) - year(from) + 1 }, (_, i) => [Date.UTC(year(from) + i, 0, 1) / DAY, Date.UTC(year(from) + i, 11, 31) / DAY]) : [[from, to]]
  const monday = (d: number) => d - ((d + 3) % 7), weeks = (q: number[]) => (monday(q[1]) - monday(q[0])) / 7 + 1
  const named = !thumb && (long || (one && to - from > 120)), lab = thumb || !s.labels.show ? 0 : k.w('Wed') + 10 + (named ? k.w('2025', fs, 700) + 12 : 0), head = thumb ? 0 : fs * 1.5
  const fit = (list: number[][]) => Math.min((R - L - lab) / Math.max(...list.map(weeks)), ((B - T) / list.length - head - (named ? fs * 0.6 : 0)) / 7, thumb ? 99 : fs * 4)
  // One long strip leaves a tall sheet empty, so it breaks at a month in the middle when that gives larger days.
  const half = new Date(((from + to) / 2 + 15) * DAY), turn = Date.UTC(half.getUTCFullYear(), half.getUTCMonth(), 1) / DAY, halves = [[from, turn - 1], [turn, to]]
  const blocks = !thumb && !long && to - from > 120 && fit(halves) > fit(parts) ? halves : parts
  const cell = fit(blocks), gap = thumb ? 0.4 : Math.min(2.5, cell * 0.14)
  const deep = cell * 7 + head + (named ? fs * 0.6 : 0)
  const rowOf = new Map(cats.map((c, i) => [when ? when[i] : -1, c]))
  const written = mk.numbers === 'on' && !thumb && Math.max(...range.map((v) => k.w(k.num(v), fs, 500))) < cell - gap - 4
  blocks.forEach((q, i) => {
    const y0 = T + deep * i + head, x0 = L + lab, start = monday(q[0])
    if (lab) k.put(k.part('labels', (named && (!i || long) ? k.text(L, y0 + cell * 3.5 + fs * 0.35, String(year(q[0])), { fill: st.text, weight: 700 }) : '')
      + [0, 2, 4].filter((d) => cell * 2 > fs || d === 0).map((d) => k.text(x0 - 8, y0 + cell * (d + 0.5) + fs * 0.35, write(first / DAY + d, { weekday: 'short' }), { anchor: 'end' })).join('')))
    let body = '', last = -1e9
    for (let d = q[0]; d <= q[1]; d++) {
      const col = Math.floor((d - start) / 7), row = (d + 3) % 7, x = x0 + col * cell, y = y0 + row * cell, v = at.get(d)
      const date = new Date(d * DAY)
      if (!thumb && s.labels.show && (date.getUTCDate() === 1 || d === q[0]) && x - last > k.w('Sept') + 8) {
        const dated = !named && (d === q[0] || !date.getUTCMonth())
        // A month that has only its last days here would crowd the name of the next.
        if (date.getUTCDate() < 22) { k.put(k.part('labels', k.text(x0 + (row && date.getUTCDate() === 1 ? col + 1 : col) * cell, y0 - fs * 0.5, write(d, { month: 'short', ...(dated && { year: 'numeric' }) })))); last = x + (dated ? k.w('2025 ') : 0) }
      }
      if (!thumb && v !== undefined) k.spot(rowOf.get(d)!, x + (cell - gap) / 2, y + (cell - gap) / 2)
      const fill = v === undefined ? mix(st.background, st.muted, 0.09) : shade(v, range)
      body += rect(x, y, cell - gap, cell - gap, fill, ` rx="${thumb ? 0 : Math.min(mk.radius, cell / 3)}"${v === undefined ? '' : k.tip(`${write(d, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}\n${cols[0].name}: ${k.num(v)}`)}`)
      if (written && v !== undefined) body += k.text(x + (cell - gap) / 2, y + (cell - gap) / 2 + fs * 0.35, k.num(v), { anchor: 'middle', weight: 500, fill: onColor(fill) })
    }
    k.put(k.part('marks', body))
  })
}

/** Rows and columns to read, with bars, shades and a small line where they help. */
export function table(k: Kit) {
  const { s, thumb, cats, cols } = k, { style: st, marks: mk } = s, fs = st.textSize, [L, T, R, B] = k.box, wide = R - L
  if (thumb) {
    const h = (B - T) / 5
    for (let i = 0; i < 5; i++) {
      const y = T + h * i, all = real(cols[0].v), v = Math.max(0, cols[0].v[i] ?? 0) / (Math.max(...all, 0) || 1)
      k.put(rect(L, y + h * 0.3, wide * (i ? 0.26 : 0.18), h * 0.36, i ? st.text : st.muted), rect(L + wide * 0.4, y + h * 0.24, i ? wide * 0.6 * Math.max(0.06, v) : wide * 0.2, h * (i ? 0.52 : 0.36), i ? st.palette[0] : st.muted), rect(L, y + h - 0.4, wide, 0.4, st.muted))
    }
    return
  }
  const pad = fs * 1.3, trend = mk.spark && cols.length > 1 && (isTime(cols.map((c) => c.name)) || (inOrder(cols.map((c) => c.name)) && new Set(cols.map((c) => c.name.replace(/\d+/g, ''))).size === 1))
  const fair = (t: string) => Math.max(...t.split(/\s+/).map((q) => k.w(q, fs, 600)))
  /** Room for a flag before each name. */
  const mast = s.labels.flags && cats.some(hasFlag) ? fs * 1.9 : 0
  type Col = { kind: 'name' | 'word' | 'number' | 'bar' | 'shade' | 'trend'; head: string; id: string; cells: string[]; v: (number | null)[]; color: string; need: number; grow: number; at: number; wide: number }
  const make = (kind: Col['kind'], head: string, id: string, cells: string[], v: Col['v'] = [], color = ''): Col => {
    const most = Math.max(0, ...cells.map((c) => k.w(c, fs, kind === 'name' ? 600 : 400)))
    const need = { name: Math.min(most, wide * 0.34), word: Math.min(most, wide * 0.24), number: most, shade: most + fs, bar: most + fs * 5, trend: fs * 8 }[kind]
    if (kind === 'name') return { kind, head, id, cells, v, color, need: Math.max(need + mast, Math.min(fair(head), wide * 0.2)), grow: 0.4, at: 0, wide: 0 }
    return { kind, head, id, cells, v, color, need: Math.max(need, Math.min(fair(head), wide * 0.2)), grow: { name: 0.4, word: 0.3, number: 0.4, shade: 0.8, bar: 3, trend: 2 }[kind], at: 0, wide: 0 }
  }
  const list = [
    make('name', s.table[0][0], 'labels', cats.map(k.say)),
    ...wordColumns(s).map((q) => make('word', q.name, 'labels', cats.map((c) => q.of.get(c) ?? ''))),
    ...cols.map((c) => { const say = isYears(c.name, real(c.v)) ? String : k.writer(real(c.v), unitOf(s, c.name)); return make(s.series[c.name]?.show ?? (cols.length === 1 ? 'bar' : 'number'), c.name, 'series:' + c.name, c.v.map((v) => (v === null ? '–' : say(v))), c.v, c.color) }),
    ...(trend ? [make('trend', `${cols[0].name} to ${cols.at(-1)!.name}`, 'marks', [])] : []),
  ]
  const full = () => list.reduce((a, c) => a + c.need, 0) + pad * (list.length - 1)
  // The small line only repeats the numbers, so it is the first to go when names would be cut.
  if (trend && full() > wide) list.pop()
  // Words shrink first, then names. Numbers never do, so columns that do not fit are left out and counted.
  let gone = 0
  for (;;) {
    let lack = Math.max(0, full() - wide)
    const cuts = ([[['word', 'trend'], 0.35], [['bar'], 0.5], [['name'], 0.6]] as const).flatMap(([kinds, least]) => {
      const some = list.filter((c) => (kinds as readonly string[]).includes(c.kind)), give = (c: Col) => (c.kind === 'name' ? Math.max(0, c.need - Math.max(c.need * least, fs * 8)) : c.need * (1 - least)), room = some.reduce((a, c) => a + give(c), 0), cut = room ? Math.min(1, lack / room) : 0
      lack -= room * cut
      return some.map((c) => ({ c, need: c.need - give(c) * cut }))
    })
    const last = list.findLastIndex((c) => c.id.startsWith('series:') && !s.highlight.includes(c.head))
    if (lack < 1 || last < 0 || list.filter((c) => c.id.startsWith('series:')).length < 2) { for (const q of cuts) q.c.need = q.need; break }
    list.splice(last, 1)
    gone++
  }
  // Names get all the room they need before the rest is shared out.
  const name = list[0], whole0 = Math.max(...name.cells.map((c) => k.w(c, fs, 600))) + mast
  name.need += Math.max(0, Math.min(wide - full(), whole0 - name.need))
  const spare = wide - full(), grow = list.reduce((a, c) => a + c.grow, 0)
  let x = L
  for (const c of list) { c.at = x; c.wide = spare > 0 ? c.need + (spare * c.grow) / grow : c.need; x += c.wide + pad }
  const side = (c: Col) => (c.kind === 'number' ? 1 : c.kind === 'shade' ? 0.5 : 0), anchor = (c: Col) => ['start', 'middle', 'end'][side(c) * 2]
  const heads = list.map((c) => k.fitted(c.head, c.wide, 3)), top = Math.max(...heads.map((h) => h.length)) * fs * 1.2 + fs * 0.5
  if (s.labels.show) {
    heads.forEach((h, i) => { const c = list[i]; k.put(k.part(c.id, h.map((t, j) => k.text(c.at + c.wide * side(c), T + top - fs * 0.8 - (h.length - 1 - j) * fs * 1.2, t, { anchor: anchor(c), fill: st.muted, weight: s.highlight.includes(c.head) ? 700 : 500 })).join(''))) })
    k.put(rect(L, T + top, wide, 1.5, st.text))
  }
  const y0 = T + (s.labels.show ? top + 1.5 : 0), least = fs * 1.6, room = B - y0
  // Rows that do not fit are counted, never cut without a word.
  const shown = (room - (gone ? fs * 1.6 : 0)) / cats.length >= least ? cats.length : Math.max(1, Math.floor((room - fs * 1.6) / least)), h = Math.min(shown < cats.length ? least : (room - (gone ? fs * 1.6 : 0)) / cats.length, fs * 3.2)
  const every = real(list.filter((c) => c.kind === 'shade').flatMap((c) => c.v)), whole = [Math.min(...every), Math.max(...every)]
  const lines = cols.map((c) => c.v)
  for (let i = 0; i < shown; i++) {
    const y = y0 + h * i, mid = y + h / 2 + fs * 0.35
    if (i) k.put(rect(L, y, wide, 1, st.grid))
    for (const c of list) {
      const v = c.v[i] ?? null, own = s.highlight.includes(c.head) ? 700 : 400
      let body = ''
      if (c.kind === 'name') body = (mast && flag(c.cells[i], c.at, y + h / 2 - fs * 0.47, fs * 1.4, st.muted)) + stacked(k.fitted(c.cells[i], c.wide - mast, rowsIn(h, fs)), y + h / 2, fs, (t, at) => k.text(c.at + mast, at, t, { fill: st.text, weight: 600 }))
      else if (c.kind === 'word') body = k.text(c.at, mid, k.clip(c.cells[i], c.wide), { fill: st.text })
      else if (c.kind === 'trend') {
        const row = lines.map((q) => q[i]), some = real(row), sy = scaleLinear().domain(some.length ? [Math.min(...some), Math.max(...some)] : [0, 1]).range([y + h * 0.8, y + h * 0.2]), sx = (j: number) => c.at + 3 + ((c.wide - 8) * j) / (row.length - 1)
        const pts = row.flatMap((q, j) => (q === null ? [] : [[sx(j), sy(q)]]))
        const end = pts.at(-1)
        if (end) body = `<path d="${pts.map((p, j) => `${j ? 'L' : 'M'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join('')}" fill="none" stroke="${esc(st.palette[0])}" stroke-width="${Math.max(1.5, fs * 0.13).toFixed(1)}" stroke-linejoin="round"${k.tip(`${cats[i]}\n${cols.map((q) => `${q.name}: ${q.v[i] === null ? '–' : k.num(q.v[i]!)}`).join('\n')}`)}/><circle cx="${end[0].toFixed(1)}" cy="${end[1].toFixed(1)}" r="${(fs * 0.2).toFixed(1)}" fill="${esc(st.palette[0])}"/>`
      } else if (c.kind === 'shade') {
        const fill = v === null ? st.background : shader({ ...st, palette: [c.color, ...st.palette.slice(1)] })(v, mk.each ? [Math.min(...real(c.v)), Math.max(...real(c.v))] : whole)
        const a = Math.max(L, c.at - pad / 2 + 1), z = Math.min(R, c.at + c.wide + pad / 2 - 1)
        body = (v === null ? '' : rect(a, y + 1, z - a, h - 1, fill)) + k.text((a + z) / 2, mid, c.cells[i], { anchor: 'middle', fill: v === null ? st.muted : onColor(fill), weight: own })
      } else if (c.kind === 'bar' && v !== null) {
        const nums = real(c.v), lo = Math.min(0, ...nums), hi = Math.max(0, ...nums), say = Math.max(...c.cells.map((q) => k.w(q, fs, 600))) + 8
        const sx = scaleLinear().domain([lo, hi || (lo ? 0 : 1)]).range([c.at + (lo < 0 ? say : 0), c.at + c.wide - (hi > 0 ? say : 0)]), a = sx(Math.min(0, v)), z = sx(Math.max(0, v)), th = Math.min(h * 0.56, fs * 1.5)
        body = (mk.track ? rect(sx(lo), y + (h - th) / 2, sx(hi) - sx(lo), th, mix(st.background, st.muted, 0.1), ` rx="${Math.min(mk.radius, th / 2)}"`) : '')
          + rect(a, y + (h - th) / 2, Math.max(1, z - a), th, v < 0 && mk.split ? st.palette[1] ?? c.color : c.color, ` rx="${Math.min(mk.radius, th / 2)}"`) + k.text(v < 0 ? a - 6 : z + 6, mid, c.cells[i], { anchor: v < 0 ? 'end' : 'start', fill: st.text, weight: own })
      } else body = k.text(c.at + c.wide * (c.kind === 'bar' ? 0 : 1), mid, c.cells[i], { anchor: c.kind === 'bar' ? 'start' : 'end', fill: v === null ? st.muted : st.text, weight: own })
      if (c.v.length) k.spot(cats[i], c.kind === 'bar' || c.kind === 'shade' ? c.at + c.wide / 2 : c.at + c.wide - k.w(c.cells[i]) / 2, y + h / 2, c.head)
      k.put(k.part(c.id, body))
    }
  }
  const more = [[cats.length - shown, 'row'], [gone, 'column']].flatMap(([n, what]) => (n ? `${n} more ${what}${n === 1 ? '' : 's'}` : []))
  if (more.length) k.put(k.text(L, y0 + h * shown + fs * 1.4, 'and ' + more.join(' and ')))
  else k.put(rect(L, y0 + h * shown, wide, 1, st.grid))
}
