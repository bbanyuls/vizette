import { scaleLinear } from 'd3-scale'
import { mix, onColor } from './color'
import { dataOf, readTable, wordColumns, type Data } from './data'
import { esc, real, rect, type Kit } from './more'
import { baseFor, baseFrom, focusOf, loadMap, mapState, matchPlaces, positions, viewOf } from './places'
import { isMap, type Spec } from './types'

/** Colors for the numbers of a map, and the limits between them when they go in steps. */
export function scaleOf(s: Spec, values: number[]) {
  const st = s.style, main = s.map.color || st.palette[0], cool = st.palette[1] ?? st.muted, pale = mix(st.background, st.muted, 0.1)
  const lo = Math.min(...values), hi = Math.max(...values), two = lo < 0 && hi > 0, far = Math.max(-lo, hi)
  // The top step leans toward the text color, so the largest values stand out on light and dark sheets.
  const ramp = (t: number) => mix(mix(pale, main, 0.16), mix(main, st.text, 0.22), t)
  const smooth = (v: number) => (two ? mix(pale, v < 0 ? cool : main, 0.08 + (0.92 * Math.abs(v)) / far) : ramp(hi > lo ? (v - lo) / (hi - lo) : 0.7))
  const n = s.map.steps
  if (n < 2 || hi === lo) return { lo, hi, limits: [] as number[], color: smooth }
  const sorted = [...values].sort((a, b) => a - b)
  const limits = (s.map.even ? Array.from({ length: n - 1 }, (_, i) => sorted[Math.ceil(((i + 1) * sorted.length) / n)] ?? hi) : scaleLinear().domain([lo, hi]).ticks(n)).filter((v, i, all) => v > lo && v <= hi && all.indexOf(v) === i)
  const ends = [lo, ...limits, hi], step = (v: number) => limits.filter((x) => v >= x).length
  return { lo, hi, limits, color: (v: number) => { const i = step(v); return two ? smooth((ends[i] + ends[i + 1]) / 2) : ramp(limits.length ? i / limits.length : 0.7) } }
}

/** The color of a row on a region map. */
export function regionColor(s: Spec, d: Data, name: string): string {
  const v = d.series[0]?.values[d.cats.indexOf(name)] ?? null
  return v === null ? mix(s.style.background, s.style.muted, 0.18) : s.type === 'symbol-map' ? s.map.color || s.style.palette[0] : scaleOf(s, real(d.series[0].values)).color(v)
}

/** The map a chart is drawn on. */
export function baseOf(s: Spec, d: Data) {
  const found = s.type === 'symbol-map' ? positions(d.series) : null
  if (!found) return matchPlaces(d.cats, s.map.base).base
  return baseFor(d.cats.flatMap((_, i): [number, number][] => { const lat = found.lat.values[i], lon = found.lon.values[i]; return lat === null || lon === null ? [] : [[lon, lat]] }), s.map.base)
}

/** The color of land without a value. */
export const emptyColor = (s: Spec) => mix(s.style.background, s.style.muted, s.type === 'symbol-map' ? 0.18 : 0.15)
/** No numbers, but words about places, such as who won in each state. */
export function wordsOnMap(table: string[][]): boolean {
  if (readTable(table).series.length || !wordColumns({ table, mark: 'auto' }).length) return false
  const base = baseFrom(table[0][0]), { rows, missing } = matchPlaces(readTable(table).cats, base)
  return base === 'municipalities' || (rows.size > 1 && rows.size >= missing.length)
}
/** Exports wait until the map they show has been loaded. */
export const mapReady = async (s: Spec) => { if (isMap(s.type)) await loadMap(baseOf(s, dataOf(s))) }
/** Some place on a region map has no value, so its color needs a word in the key. */
export function hasGaps(s: Spec, d: Data, valued: (name: string) => boolean): boolean {
  if (s.type !== 'region-map' || !s.map.missing || mapState(baseOf(s, d)) !== 'here') return false
  const { base, rows } = matchPlaces(d.cats, s.map.base)
  return rows.size > 0 && viewOf(base, 1.5, focusOf(s.map.focus, base, [...rows.keys()])).regions.some((q) => { const i = rows.get(q.id); return !q.aside && (i === undefined || !valued(d.cats[i])) })
}

let clips = 0
export function geographic(k: Kit) {
  const { s, cats, cols, thumb } = k, st = s.style, fs = st.textSize, [L, , R, B] = k.box, state = mapState(baseOf(s, k.all))
  let T = k.box[1]
  if (state !== 'here') return thumb ? undefined : k.put(k.text((L + R) / 2, (T + B) / 2, state === 'coming' ? 'Loading the map' : s.map.base.startsWith('own:') ? 'This map is not in this browser. Add its file again under Map' : 'The map could not be loaded. Trying again soon', { anchor: 'middle' }))
  const bubbles = s.type === 'symbol-map', found = bubbles ? positions(k.all.series) : null
  const spots = found ? cats.flatMap((cat, i) => { const at = k.all.cats.indexOf(cat), lat = found.lat.values[at], lon = found.lon.values[at]; return lat === null || lon === null || Math.abs(lat) > 90 || Math.abs(lon) > 180 ? [] : [{ i, lon, lat }] }) : []
  const match = matchPlaces(cats, found ? 'world' : s.map.base), rows = found ? new Map<number, number>() : match.rows
  // Without a number of its own, every position gets a circle of the same size.
  const alike = (!!found && [found.lat.name, found.lon.name].includes(cols[0]?.name)) || (bubbles && !cols[0].name)
  const base = found ? baseFor(spots.map((q) => [q.lon, q.lat]), s.map.base) : match.base, zoom = focusOf(s.map.focus, base, [...rows.keys()], spots.map((q) => [q.lon, q.lat]))
  const value = (i: number | undefined) => (i === undefined ? null : alike ? 1 : cols[0].v[i])
  const used = found ? spots.map((q) => value(q.i)) : [...rows.values()].map(value), values = real(used).filter((v) => !bubbles || v > 0)
  const words = k.words, empty = emptyColor(s), next = mix(st.background, st.muted, 0.07), scale = scaleOf(s, values.length ? values : [0, 1])
  const shown = !thumb && s.legend !== 'none' && values.length > 0
  const main = s.map.color || st.palette[0], own = (i: number) => s.series[cats[i]]?.color ?? (words ? k.paint(cats[i]) : null)
  const size = Math.min(R - L, (B - T) * 1.4), big = Math.max(...values, 0) || 1, radius = (v: number) => (thumb ? 0.06 * size : (size * 0.04 * s.marks.dot) / 6) * Math.sqrt(v / big) * (alike && !thumb ? 0.3 : 1)

  // ---- the key
  if (shown && !words && !alike) {
    const name = k.clip(cols[0].name, (R - L) * 0.45, 600), y = T + fs
    let x = L, g = k.text(x, y, name, { fill: st.text, weight: 600 })
    x += k.w(name, fs, 600) + fs
    if (bubbles) {
      const { ticks, say } = k.ticksFor(scaleLinear().domain([0, big]).range([0, 200]), 3, true), round = ticks.filter((v) => v > 0).slice(-3), marks = round.length ? round : [big], tall = Math.max(fs * 1.4, radius(marks.at(-1)!) * 2)
      g = k.text(L, T + tall / 2 + fs * 0.35, name, { fill: st.text, weight: 600 })
      for (const v of marks) { const r = radius(v), t = say(v); g += `<circle cx="${(x + r).toFixed(1)}" cy="${(T + tall / 2).toFixed(1)}" r="${r.toFixed(1)}" fill="none" stroke="${esc(st.muted)}"/>` + k.text(x + r * 2 + 5, T + tall / 2 + fs * 0.35, t); x += r * 2 + k.w(t) + fs * 1.4 }
      T += tall + fs * 0.6
    } else {
      const say = s.map.even ? k.writer(scale.limits) : k.ticksFor(scaleLinear().domain([scale.lo, scale.hi]).range([0, 200]), Math.max(2, s.map.steps), true).say, room = R - x, wide = Math.min(fs * 15, R - x - k.w(k.num(scale.lo)) - k.w(k.num(scale.hi)) - 20), limits = scale.limits, tall = fs * 0.8, top = y - fs * 0.75
      let end = x
      if (limits.length) {
        // Each step is as wide as the others, and its limits stand under the seams.
        const one = Math.min(room / (limits.length + 1), Math.max(fs * 2.4, ...limits.map((v) => k.w(say(v)) + 10))), ends = [scale.lo, ...limits]
        g += ends.map((v, i) => rect(x + one * i, top, one - 1, tall, scale.color(v))).join('')
        const seams = limits.map((v, i): [number, number] => { const ww = k.w(say(v)); return [x + one * (i + 1) - ww / 2, x + one * (i + 1) + ww / 2] }), on = k.thin(seams, true)
        g += limits.map((v, i) => (on[i] ? k.text(x + one * (i + 1), y + fs * 1.15, say(v), { anchor: 'middle' }) : '')).join('')
        T += fs * 1.2
        end = x + one * ends.length
      } else {
        const a = k.num(scale.lo), n = 40
        g += k.text(x, y, a); x += k.w(a) + 8
        end = x + wide + 8 + k.w(k.num(scale.hi))
        g += Array.from({ length: n }, (_, i) => rect(x + (wide * i) / n, top, wide / n + 0.4, tall, scale.color(scale.lo + ((scale.hi - scale.lo) * (i + 0.5)) / n))).join('') + k.text(x + wide + 8, y, k.num(scale.hi))
      }
      if (hasGaps(s, k.all, (c) => value(cats.indexOf(c)) !== null)) {
        const gap = end + fs * 1.4
        if (gap + fs * 1.3 + k.w(s.map.missing) <= R) g += rect(gap, top, fs * 0.85, tall, empty) + k.text(gap + fs * 1.3, y, s.map.missing)
      }
      T += fs * 2
    }
    k.put(k.part('legend', g))
  }

  // ---- the land
  const view = viewOf(base, (R - L) / Math.max(1, B - T), zoom)
  const z = Math.min((R - L) / 960, (B - T) / view.height), x0 = (L + R - 960 * z) / 2, y0 = T + (B - T - view.height * z) / 2, on = ([x, y]: [number, number]) => [x0 + x * z, y0 + y * z] as const
  const none = !values.length && !words, lit = (i: number | undefined) => i !== undefined && s.highlight.includes(cats[i])
  let land = '', over = ''
  const fills = new Map<number, string>()
  view.regions.forEach((q) => {
    if (!q.path) return
    const n = q.id, i = rows.get(n), v = value(i)
    // The type picker shows a map in color even when the data has no places.
    const fill = bubbles ? empty : thumb && none ? scale.color(((n * 7) % 11) / 10) : i !== undefined && (words || v !== null) ? own(i) ?? scale.color(v!) : q.aside ? next : empty
    fills.set(n, fill)
    const say = i === undefined ? k.title(q) : cats[i].length > 3 ? cats[i] : k.title(q)
    const body = `<path d="${q.path}" fill="${esc(fill)}"${q.apart ? ` stroke="${esc(fill)}"` : ''}${k.tip(`${say}\n${i === undefined || (v === null && !words) ? s.map.missing || 'No data' : [words && k.wordOf(cats[i]), v !== null && !alike && `${cols[0].name}: ${k.num(v)}`].filter(Boolean).join('\n')}`, i === undefined ? undefined : cats[i])}/>`
    land += i !== undefined && !bubbles ? k.part('series:' + cats[i], body) : body
    if (lit(i) && !bubbles) over += `<path d="${q.path}" fill="none" stroke="${esc(st.text)}" stroke-width="${(1.8 / z).toFixed(2)}" pointer-events="none"/>`
  })
  const id = `land-${++clips}`, edge = view.cut ? `<clipPath id="${id}"><rect width="960" height="${view.height.toFixed(1)}"/></clipPath>` : ''
  const zoomed = k.web && s.map.zoom, done = () => { if (zoomed) k.put('</g></g>') }
  if (zoomed) k.put(`<clipPath id="${id}-in"><rect x="${L}" y="${T}" width="${R - L}" height="${B - T}"/></clipPath><g clip-path="url(#${id}-in)"><g class="zoom" data-box="${[L, T, R, B].map((n) => n.toFixed(1)).join(' ')}"><rect x="${L}" y="${T}" width="${R - L}" height="${B - T}" fill="transparent"/>`)
  k.put(k.part('marks', `${edge}<g transform="translate(${x0.toFixed(2)} ${y0.toFixed(2)}) scale(${z.toFixed(4)})"${edge && ` clip-path="url(#${id})"`} stroke="${esc(st.background)}" stroke-width="${((thumb ? 0.25 : view.regions.length > 1000 ? 0.25 : 0.7) / z).toFixed(2)}" stroke-linejoin="round">${land}${over}${view.frame && `<path d="${view.frame}" fill="none" stroke="${esc(st.muted)}" stroke-opacity=".5"/>`}</g>`))
  if (none && !thumb) { k.put(k.text((L + R) / 2, B - fs, found ? 'No positions to show' : 'No places on this map match the table', { anchor: 'middle', fill: st.text, halo: true })); return done() }

  // ---- circles
  const circles = bubbles ? (found ? spots.flatMap((q) => { const p = view.at(q.lon, q.lat); return p ? [{ i: q.i, at: on(p) }] : [] }) : view.regions.flatMap((q) => { const i = rows.get(q.id); return i === undefined || !q.path ? [] : [{ i, at: on(q.center) }] }))
    .flatMap((q) => { const v = value(q.i); return v !== null && v > 0 ? [{ ...q, v, r: radius(v) }] : [] }).sort((a, b) => b.v - a.v) : []
  if (thumb && bubbles && !circles.length) k.put([[0.24, 0.36, 2.6], [0.53, 0.3, 1.9], [0.72, 0.42, 3], [0.36, 0.66, 1.7], [0.57, 0.56, 1.5]].map(([x, y, r]) => `<circle cx="${L + (R - L) * x}" cy="${T + (B - T) * y}" r="${r}" fill="${esc(main)}" fill-opacity=".75"/>`).join(''))
  for (const q of circles) k.spot(cats[q.i], ...q.at)
  if (!bubbles) for (const q of view.regions) { const i = rows.get(q.id); if (i !== undefined && q.path) k.spot(cats[i], ...on(q.center)) }
  for (const q of circles) k.put(k.part('series:' + cats[q.i], `<circle cx="${q.at[0].toFixed(1)}" cy="${q.at[1].toFixed(1)}" r="${q.r.toFixed(1)}" fill="${esc(own(q.i) ?? main)}" fill-opacity="${((s.marks.solid / 100) * 0.82).toFixed(2)}" stroke="${esc(lit(q.i) ? st.text : st.background)}" stroke-width="${thumb ? 0.3 : lit(q.i) ? 2 : 1}"${k.tip([cats[q.i], words && k.wordOf(cats[q.i]), !alike && `${cols[0].name}: ${k.num(q.v)}`].filter(Boolean).join('\n'))}/>`))
  if (thumb) return

  // ---- names and numbers
  const wants = s.map.names === 'auto' ? (found ? 'names' : 'off') : s.map.names, lines = (i: number) => { const v = value(i); return [wants === 'numbers' ? '' : cats[i], (wants === 'numbers' || wants === 'both') && v !== null && !alike ? k.num(v) : ''].filter(Boolean) }
  const taken: number[][] = circles.map((q) => [q.at[0] - q.r, q.at[1] - q.r, q.at[0] + q.r, q.at[1] + q.r]), free = (b: number[]) => taken.every((q) => b[2] < q[0] || b[0] > q[2] || b[3] < q[1] || b[1] > q[3])
  const small = fs * 0.92, put = (i: number, x: number, y: number, body: string[], look: { fill: string; halo?: boolean; anchor: string }) => k.put(k.part('series:' + cats[i], `<g pointer-events="none">${body.map((t, j) => k.text(x, y + small * 0.35 + (j - (body.length - 1) / 2) * small * 1.15, t, { ...look, size: small, weight: lit(i) || (body.length > 1 && j === 0) ? 700 : 500 })).join('')}</g>`))
  if (bubbles) {
    for (const q of [...circles].sort((a, b) => +lit(b.i) - +lit(a.i) || b.v - a.v)) {
      const body = lines(q.i)
      if ((wants === 'off' && !lit(q.i)) || !body.length) continue
      const ww = Math.max(...body.map((t) => k.w(t, small, 600))), hh = body.length * small * 1.15, [x, y] = q.at
      if (ww < q.r * 1.75 && hh < q.r * 1.5) { put(q.i, x, y, body, { fill: onColor(mix(st.background, own(q.i) ?? main, 0.8)), anchor: 'middle' }); continue }
      const spots = [[x + q.r + 4, y, 0], [x - q.r - 4 - ww, y, 0], [x - ww / 2, y - q.r - 3 - hh / 2, 1], [x - ww / 2, y + q.r + 3 + hh / 2, 1]].map(([a, m, c]) => ({ a, m, c, box: [a, m - hh / 2, a + ww, m + hh / 2] }))
      const spot = spots.find((z) => z.box[0] >= L && z.box[2] <= R && z.box[1] >= T && z.box[3] <= B && free(z.box)) ?? (lit(q.i) ? spots[0] : null)
      if (!spot) continue
      taken.push(spot.box)
      put(q.i, spot.c ? spot.a + ww / 2 : spot.a, spot.m, body, { fill: st.text, halo: true, anchor: spot.c ? 'middle' : 'start' })
    }
  } else view.regions.map((q) => ({ q, n: q.id, i: rows.get(q.id) })).filter((x) => x.i !== undefined && x.q.path && (wants !== 'off' || lit(x.i))).sort((a, b) => +lit(b.i) - +lit(a.i) || b.q.size - a.q.size).forEach(({ q, n, i }) => {
    const body = wants === 'off' ? [cats[i!]] : lines(i!), wide = (list: string[]) => Math.max(...list.map((t) => k.w(t, small, 600))), tall = (list: string[]) => list.length * small * 1.15
    // Where a place is too small for both, its number is worth more than its name.
    let some = body, at = body.length ? q.room((wide(body) + 5) / z, (tall(body) + 2) / z) : null
    if (!at && body.length > 1) { some = body.slice(-1); at = q.room((wide(some) + 5) / z, (tall(some) + 2) / z) }
    if (!at && lit(i)) some = body
    if (!some.length || (!at && !lit(i))) return
    const [x, y] = on(at ?? q.center), b = [x - wide(some) / 2, y - tall(some) / 2, x + wide(some) / 2, y + tall(some) / 2]
    if (b[0] < L || b[2] > R || b[1] < T || b[3] > B || (!free(b) && !lit(i))) return
    taken.push(b)
    put(i!, x, y, some, at ? { fill: onColor(fills.get(n)!), anchor: 'middle' } : { fill: st.text, halo: true, anchor: 'middle' })
  })
  done()
}
