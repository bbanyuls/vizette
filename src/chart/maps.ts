import { scaleLinear } from 'd3-scale'
import { mix, onColor } from './color'
import { bare, dataOf, readTable, wordColumns, type Data } from './data'
import { esc, real, rect, saying, type Kit } from './more'
import ICONS from './atlas/icons.json'
import { aboutOf, baseFor, baseFrom, citiesHere, citiesKnown, focusOf, globeAt, homeMap, isPosition, loadAtlas, loadCities, loadMap, mapState, matchPlaces, positions, viewOf, whereAre, type Known } from './places'
import { tintOf } from './render'
import { isMap, type Marker, type Spec } from './types'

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
  if (s.type === 'locator-map' || s.type === 'route-map') return s.map.color || s.style.palette[0]
  return v === null ? mix(s.style.background, s.style.muted, 0.18) : s.type !== 'region-map' ? s.map.color || s.style.palette[0] : scaleOf(s, real(d.series[0].values)).color(v)
}

const ARROW = /\s*(?:→|⟶|->|—)\s*|\s+(?:[-–]|to|a|à|vers|nach)\s+/u, TO = /^(to|dest(ination)?|arrivals?|destino|llegada|vers|nach|ziel)$/i
const wordy = (s: Spec) => wordColumns(s).filter((x) => x.name !== s.marks.tint)
/** The column with the places that routes go to. Without one, the first column holds both, as in "Madrid → Paris". */
export const toColumn = (s: Spec) => { const all = wordy(s); return all.find((x) => x.name === s.map.to) ?? all.find((x) => TO.test(x.name)) ?? (ARROW.test(dataOf(s).cats[0] ?? '') ? undefined : all[0]) }
/** Headings that say the names under them are cities, and not the regions called the same. */
const CITY = /^(cit(y|ies)|towns?|ciudad(es)?|villes?|st[aä]dte?|citt[aà]|cidades?|airports?|ports?)$/i
/** Whether most names are cities. The list of cities is only sent for when they could be. */
export function areCities(cats: string[]): boolean {
  if (!cats.length || !cats.every((c) => /^\p{L}/u.test(c))) return false
  if (citiesHere()) return citiesKnown(cats.map(bare)) >= cats.length * 0.7
  void loadCities()
  return false
}
/** Whether a table lists places in pairs. */
export const isRoutes = (table: string[][]) => { const rows = table.slice(1); return wordColumns({ table, mark: 'auto' }).some((x) => TO.test(x.name)) || (rows.length > 0 && rows.every((r) => /\S\s*(→|⟶|->)\s*\S/.test(r[0] ?? ''))) }

interface Link { cat: string; from: string; to: string }
export interface Site {
  base: Known
  /** Places at a position of their own. Null when rows are regions of the map. */
  spots: { name: string; lon: number; lat: number }[] | null
  links: Link[]
  missing: string[]
  /** The list of cities is on its way. */
  coming: boolean
}
/** Where the rows of a map are, and the map that shows them. */
export function siteOf(s: Spec, d: Data, ask = true): Site {
  const base = s.map.base, route = s.type === 'route-map', nothing = { spots: null, links: [], missing: [], coming: false }
  if (s.type === 'region-map') { const m = matchPlaces(d.cats, base); return { ...nothing, base: m.base, missing: m.missing } }
  const column = route ? toColumn(s) : undefined
  const links = route ? d.cats.map((cat, i): Link => { const [a, b = ''] = column ? [bare(cat), column.values[i] ?? ''] : bare(cat).split(ARROW); return { cat, from: a.trim(), to: b.trim() } }) : []
  const found = route ? null : positions(d.series)
  const own = (points: [number, number][]) => (base !== 'auto' ? base : (s.type !== 'symbol-map' && homeMap(points)) || baseFor(points, base))
  if (found) {
    const spots = d.cats.flatMap((name, i) => { const lat = found.lat.values[i], lon = found.lon.values[i]; return lat === null || lon === null || Math.abs(lat) > 90 || Math.abs(lon) > 180 ? [] : [{ name, lon, lat }] }), have = new Set(spots.map((q) => q.name))
    return { base: own(spots.map((q) => [q.lon, q.lat])), spots, links, missing: d.cats.filter((c) => !have.has(c)), coming: false }
  }
  const names = route ? [...new Set(links.flatMap((x) => [x.from, x.to]))].filter(Boolean) : d.cats.map(bare)
  if (s.type === 'symbol-map') {
    const m = matchPlaces(d.cats, base), regions = { ...nothing, base: m.base, missing: m.missing }
    if ((!m.missing.length && !CITY.test(s.table[0][0].trim())) || base === 'municipalities' || base.startsWith('own:') || (citiesHere() && citiesKnown(names) < m.rows.size + (CITY.test(s.table[0][0].trim()) ? 0 : 1))) return regions
  }
  if (!citiesHere()) { if (ask) void loadCities(); return { ...nothing, base: base === 'auto' ? 'world' : base, links, coming: true } }
  // A column with the country says which Valencia is meant.
  const lands = route ? undefined : wordColumns(s).find((x) => /^(country|pa[ií]s|land|pays|paese|nation|state)$/i.test(x.name))
  const full = lands ? names.map((n, i) => { const c = lands.values[i], told = c && !/[,(]/.test(n) ? `${n}, ${c}` : n; return citiesKnown([told]) ? told : n }) : names
  const at = whereAre(full, base), spots = names.flatMap((n, i) => { const p = at[i]; return p ? [{ name: route ? n : d.cats[i], lon: p[0], lat: p[1] }] : [] })
  return { base: own(spots.map((q) => [q.lon, q.lat])), spots, links, missing: names.filter((_, i) => !at[i]), coming: false }
}
/** The map a chart is drawn on. */
export const baseOf = (s: Spec, d: Data) => siteOf(s, d).base
/** Whether a map can be drawn now. */
export const siteState = (s: Spec, d: Data) => { const site = siteOf(s, d); return site.coming ? 'coming' : mapState(site.base) }

/** Columns of a region map that can stand side by side: all with numbers, or all with the same kind of words, such as the winner of two elections. */
export function sidesOf(s: Spec): { words: boolean; names: string[] } {
  if (s.type !== 'region-map') return { words: false, names: [] }
  const tint = wordColumns(s).find((x) => x.name === s.marks.tint) ?? (dataOf(s).series.length ? undefined : wordColumns(s)[0])
  if (!tint) return { words: false, names: dataOf(s).series.filter((x) => !isPosition(x.name) && !s.series[x.name]?.hidden).map((x) => x.name) }
  const same = wordColumns(s).filter((x) => x === tint || x.distinct.filter((w) => tint.distinct.includes(w)).length > x.distinct.length / 2)
  return { words: true, names: same.map((x) => x.name) }
}

/** The color of land without a value. */
export const mutedMarker = (s: Spec) => mix(s.style.background, s.style.muted, s.type === 'route-map' ? 0.45 : 0.7)
export const emptyColor = (s: Spec) => mix(s.style.background, s.style.muted, s.type === 'region-map' ? 0.15 : 0.18)
/** The map for pairs of places, or for a table with words about places instead of numbers, such as who won in each state. */
export function mapOfWords(table: string[][]): 'region-map' | 'locator-map' | 'route-map' | null {
  if (isRoutes(table)) return 'route-map'
  if (readTable(table).series.length || !wordColumns({ table, mark: 'auto' }).length) return null
  const base = baseFrom(table[0][0]), { cats } = readTable(table), { rows, missing } = matchPlaces(cats, base)
  if (base !== 'municipalities' && areCities(cats) && (CITY.test(table[0][0].trim()) || rows.size < cats.length / 2)) return 'locator-map'
  return base === 'municipalities' || (rows.size > 1 && rows.size >= missing.length) ? 'region-map' : null
}
/** Exports wait until the map they show has been loaded. */
export const mapReady = async (s: Spec) => {
  if (!isMap(s.type)) return
  await loadAtlas()
  if (siteOf(s, dataOf(s)).coming) await loadCities()
  await loadMap(baseOf(s, dataOf(s)))
}
/** Some place on a region map has no value, so its color needs a word in the key. */
export function hasGaps(s: Spec, d: Data, valued: (name: string) => boolean): boolean {
  if (s.type !== 'region-map' || !s.map.missing || mapState(baseOf(s, d)) !== 'here') return false
  const { base, rows } = matchPlaces(d.cats, s.map.base)
  return rows.size > 0 && viewOf(base, 1.5, focusOf(s.map.focus, base, [...rows.keys()])).regions.some((q) => { const i = rows.get(q.id); return !q.aside && (i === undefined || !valued(d.cats[i])) })
}

/** A mark for a place, `r` is half its width. Pins stand on the place, everything else lies on it. */
export function marker(kind: Marker, x: number, y: number, r: number, color: string, edge: string, n = 0): string {
  const f = (v: number) => v.toFixed(1), look = `fill="${esc(color)}" stroke="${esc(edge)}" stroke-width="${f(Math.max(0.8, r * 0.16))}"`
  if (kind === 'dot') return `<circle cx="${f(x)}" cy="${f(y)}" r="${f(r * 0.7)}" ${look}/>`
  if (kind === 'ring') return `<circle cx="${f(x)}" cy="${f(y)}" r="${f(r * 0.7)}" fill="${esc(edge)}" stroke="${esc(color)}" stroke-width="${f(r * 0.36)}"/>`
  if (kind === 'square') return `<rect x="${f(x - r * 0.65)}" y="${f(y - r * 0.65)}" width="${f(r * 1.3)}" height="${f(r * 1.3)}" ${look}/>`
  if (kind === 'diamond') return `<path d="M${f(x)},${f(y - r)}L${f(x + r)},${f(y)}L${f(x)},${f(y + r)}L${f(x - r)},${f(y)}Z" ${look}/>`
  if (kind === 'star') return `<path d="M${Array.from({ length: 10 }, (_, i) => { const a = (i * Math.PI) / 5 - Math.PI / 2, q = r * (i % 2 ? 0.45 : 1.1); return f(x + q * Math.cos(a)) + ',' + f(y + q * Math.sin(a)) }).join('L')}Z" ${look} stroke-linejoin="round"/>`
  const ink = onColor(color)
  if (kind === 'number') return `<circle cx="${f(x)}" cy="${f(y)}" r="${f(r)}" ${look}/><text x="${f(x)}" y="${f(y + r * 0.4)}" font-size="${f(r * (n > 9 ? 0.95 : 1.15))}" font-weight="700" text-anchor="middle" fill="${esc(ink)}">${n}</text>`
  const at = y - r * 1.75, drop = `<path d="M${f(x)},${f(y)}C${f(x - r * 0.25)},${f(y - r * 0.6)} ${f(x - r)},${f(at + r * 0.75)} ${f(x - r)},${f(at)}A${f(r)},${f(r)} 0 1 1 ${f(x + r)},${f(at)}C${f(x + r)},${f(at + r * 0.75)} ${f(x + r * 0.25)},${f(y - r * 0.6)} ${f(x)},${f(y)}Z" ${look}/>`
  const icon = kind === 'pin' ? undefined : ICONS[kind], k = (r * 1.25) / 24
  return drop + (icon ? `<g transform="translate(${f(x - r * 0.625)} ${f(at - r * 0.625)}) scale(${k.toFixed(3)})" fill="none" stroke="${esc(ink)}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">${icon}</g>` : `<circle cx="${f(x)}" cy="${f(at)}" r="${f(r * 0.38)}" fill="${esc(ink)}"/>`)
}
const isPin = (m: Marker) => !['dot', 'ring', 'square', 'diamond', 'star', 'number'].includes(m)
/** The mark of a row: its own, the one of its word, or the one of the map. */
export const markerOf = (s: Spec, cat: string, word = '') => s.series[cat]?.marker ?? (word ? s.series[word]?.marker : undefined) ?? s.map.marker

let clips = 0
type Look = { values?: number[]; keyed?: boolean }

/** Several region maps next to each other, that share their colors and their key. */
function sideBySide(k: Kit, sides: { words: boolean; names: string[] }) {
  const { s, thumb } = k, fs = s.style.textSize, [L, T0, R, B] = k.box, n = sides.names.length, { rows, base } = matchPlaces(k.cats, s.map.base), used = [...rows.values()]
  const values = s.free || sides.words ? [] : k.cols.flatMap((c) => real(used.map((i) => c.v[i])))
  const T = sides.words || s.free || thumb || s.legend === 'none' || !values.length ? T0 : regionKey(k, scaleOf(s, values), '', hasGaps(s, k.all, () => true), [L, T0, R, B])
  const view = viewOf(base, 1.5, focusOf(s.map.focus, base, [...rows.keys()])), shape = view.cut ? 1.4 : 960 / view.height, gap = thumb ? 2 : fs * 1.6, tally = sides.words && s.map.tally !== 'off' ? fs * 4 : s.free ? fs * 3.4 : 0, head = thumb ? 0 : fs * 1.7
  const size = (a: number) => { const down = Math.ceil(n / a); return Math.min((R - L - gap * (a - 1)) / a, ((B - T - gap * (down - 1)) / down - head - tally) * shape) }
  const across = s.across && !thumb ? Math.min(s.across, n) : Array.from({ length: n }, (_, i) => i + 1).reduce((a, b) => (size(b) > size(a) ? b : a)), down = Math.ceil(n / across), pw = (R - L - gap * (across - 1)) / across, ph = (B - T - gap * (down - 1)) / down
  sides.names.forEach((name, i) => {
    const x = L + (i % across) * (pw + gap), y = T + Math.floor(i / across) * (ph + gap), column = sides.words ? wordColumns(s).find((c) => c.name === name)! : null
    if (!thumb) k.put(k.part('series:' + name, k.text(x, y + fs, k.clip(name, pw, 600), { fill: s.style.text, weight: 600 })))
    const cols = column ? k.cols : k.cols.filter((c) => c.name === name)
    one({ ...k, cols, box: [x, y + head, x + pw, y + ph], ...(column && { wordOf: (row: string) => column.of.get(row) ?? '', paint: (row: string) => tintOf(s, k.words ?? [], column.of.get(row) ?? '') }) }, { values, keyed: !s.free && !sides.words })
  })
}

/** The words of a map added up, as a bar with a mark at half and a line of names. Returns where the map can start. */
function tally(k: Kit, rows: number[], [L, T, R]: Kit['box']): number {
  const { s, cols, cats } = k, st = s.style, fs = st.textSize, sums = new Map<string, number>()
  for (const i of rows) { const word = k.wordOf(cats[i]), v = s.map.tally === 'places' ? 1 : Math.max(0, cols[0]?.v[i] ?? 0); if (word) sums.set(word, (sums.get(word) ?? 0) + v) }
  const list = [...sums].filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]), all = list.reduce((a, [, v]) => a + v, 0), tall = fs * 0.9
  if (!all) return T
  let x = L, svg = ''
  const say = s.map.tally === 'places' ? (n: number) => n.toLocaleString(s.format.locale) : k.num
  for (const [word, v] of list) { const w = ((R - L) * v) / all; svg += rect(x, T, Math.max(0.5, w - 1), tall, tintOf(s, k.words!, word), k.tip(`${word}\n${say(v)} of ${say(all)}`, '')); x += w }
  svg += `<path d="M${((L + R) / 2).toFixed(1)},${(T - 3).toFixed(1)}v${(tall + 6).toFixed(1)}" stroke="${esc(st.text)}" stroke-width="1.5" pointer-events="none"/>`
  x = L
  let y = T + tall + fs * 1.5
  for (const [word, v] of list) {
    const n = say(v), name = k.clip(word, (R - L) * 0.6), wide = fs * 1.2 + k.w(name) + 6 + k.w(n, fs, 700)
    if (x > L && x + wide > R) { x = L; y += fs * 1.5 }
    svg += rect(x, y - fs * 0.78, fs * 0.8, fs * 0.8, tintOf(s, k.words!, word)) + k.text(x + fs * 1.2, y, name, { fill: st.text, tail: n })
    x += wide + fs * 1.3
  }
  k.put(k.part('legend', svg))
  return y + fs * 0.9
}

/** The scale of a region map with its limits. Returns where the map can start. */
function regionKey(k: Kit, scale: ReturnType<typeof scaleOf>, heading: string, gaps: boolean, [L, T, R]: Kit['box']): number {
  const { s } = k, st = s.style, fs = st.textSize, name = k.clip(heading, (R - L) * 0.45, 600), y = T + fs
  let x = L, g = name && k.text(x, y, name, { fill: st.text, weight: 600 })
  if (name) x += k.w(name, fs, 600) + fs
  const say = s.map.even ? k.writer(scale.limits) : k.ticksFor(scaleLinear().domain([scale.lo, scale.hi]).range([0, 200]), Math.max(2, s.map.steps), true).say, room = R - x, wide = Math.min(fs * 15, R - x - k.w(k.num(scale.lo)) - k.w(k.num(scale.hi)) - 20), limits = scale.limits, tall = fs * 0.8, top = y - fs * 0.75
  let end = x, down = 0
  if (limits.length) {
    // Each step is as wide as the others, and its limits stand under the seams.
    const one = Math.min(room / (limits.length + 1), Math.max(fs * 2.4, ...limits.map((v) => k.w(say(v)) + 10))), ends = [scale.lo, ...limits]
    g += ends.map((v, i) => rect(x + one * i, top, one - 1, tall, scale.color(v))).join('')
    const seams = limits.map((v, i): [number, number] => { const ww = k.w(say(v)); return [x + one * (i + 1) - ww / 2, x + one * (i + 1) + ww / 2] }), on = k.thin(seams, true)
    g += limits.map((v, i) => (on[i] ? k.text(x + one * (i + 1), y + fs * 1.15, say(v), { anchor: 'middle' }) : '')).join('')
    down = fs * 1.2
    end = x + one * ends.length
  } else {
    const a = k.num(scale.lo), n = 40
    g += k.text(x, y, a); x += k.w(a) + 8
    end = x + wide + 8 + k.w(k.num(scale.hi))
    g += Array.from({ length: n }, (_, i) => rect(x + (wide * i) / n, top, wide / n + 0.4, tall, scale.color(scale.lo + ((scale.hi - scale.lo) * (i + 0.5)) / n))).join('') + k.text(x + wide + 8, y, k.num(scale.hi))
  }
  if (gaps) {
    const gap = end + fs * 1.4
    if (gap + fs * 1.3 + k.w(s.map.missing) <= R) g += rect(gap, top, fs * 0.85, tall, emptyColor(s)) + k.text(gap + fs * 1.3, y, s.map.missing)
  }
  k.put(k.part('legend', g))
  return T + down + fs * 2
}

export function geographic(k: Kit) {
  const sides = k.s.panels ? sidesOf(k.s) : null
  if (sides && sides.names.length > 1 && mapState(baseOf(k.s, k.all)) === 'here' && matchPlaces(k.cats, k.s.map.base).rows.size) sideBySide(k, sides)
  else one(k, {})
}

/** How far the land takes to fade out at the edge of a map, less than the margin that places with data have. */
const FADE = 26

function one(k: Kit, look: Look) {
  const { s, cats, cols, thumb } = k, st = s.style, fs = st.textSize, [L, , R, B] = k.box, site = siteOf(s, k.all, !thumb), state = site.coming ? 'coming' : mapState(site.base)
  let T = k.box[1]
  if (state !== 'here' && !(thumb && site.coming)) return thumb ? undefined : k.put(saying(k, (T + B) / 2, state === 'coming' ? 'Loading the map' : s.map.base.startsWith('own:') ? 'This map is not in this browser. Add its file again under Map' : 'The map could not be loaded. Trying again soon'))
  const bubbles = s.type !== 'region-map', pins = s.type === 'locator-map', route = s.type === 'route-map'
  const at = new Map((site.spots ?? []).map((q) => [q.name, q])), spots = site.spots && !route ? cats.flatMap((cat, i) => { const q = at.get(cat); return q ? [{ i, lon: q.lon, lat: q.lat }] : [] }) : null
  const rows = site.spots || bubbles && !(s.type === 'symbol-map') ? new Map<number, number>() : matchPlaces(cats, s.map.base).rows
  const links = site.links.flatMap((q) => { const a = at.get(q.from), b = at.get(q.to), i = cats.indexOf(q.cat); return a && b && a !== b && i >= 0 ? [{ i, a, b, say: `${q.from} to ${q.to}` }] : [] })
  // Without a number of its own, every position gets a circle of the same size.
  const plain = bubbles && (!cols[0].name || isPosition(cols[0].name)), alike = plain || pins
  const base = site.base, points = (site.spots ?? []).map((q): [number, number] => [q.lon, q.lat]), zoom = focusOf(s.map.focus, base, [...rows.keys()], points)
  const value = (i: number | undefined) => (i === undefined ? null : plain ? 1 : cols[0].v[i])
  const used = route ? links.map((q) => value(q.i)) : spots ? spots.map((q) => value(q.i)) : [...rows.values()].map(value), values = look.values?.length ? look.values : real(used).filter((v) => !bubbles || v > 0)
  const words = k.words, empty = emptyColor(s), next = mix(st.background, st.muted, 0.07), scale = scaleOf(s, values.length ? values : [0, 1])
  const shown = !thumb && s.legend !== 'none' && values.length > 0 && !look.keyed
  const main = s.map.color || st.palette[0], own = (i: number) => s.series[cats[i]]?.color ?? (words ? k.paint(cats[i]) : null)
  const size = Math.min(R - L, (B - T) * 1.4), big = Math.max(...values, 0) || 1, radius = (v: number) => (thumb ? 0.06 * size : (size * 0.04 * s.marks.dot) / 6) * Math.sqrt(v / big) * (alike && !thumb ? 0.3 : 1)
  /** Lines are as thick as their numbers, up to the chosen width three times over. */
  const thick = (v: number | null) => (thumb ? 1 : plain || v === null ? s.marks.line * 0.8 : Math.max(0.8, (s.marks.line * 3 * v) / big))

  // ---- the key, which does not say again what stands right above it
  const heading = [s.title, s.description].includes(cols[0].name) ? '' : cols[0].name
  if (!thumb && words && s.legend !== 'none' && s.map.tally !== 'off') T = tally(k, route ? links.map((q) => q.i) : spots ? spots.map((q) => q.i) : [...rows.values()], [L, T, R, B])
  else if (shown && !words && !alike && bubbles) {
    const name = k.clip(heading, (R - L) * 0.45, 600), { ticks, say } = k.ticksFor(scaleLinear().domain([0, big]).range([0, 200]), 3, true), round = ticks.filter((v) => v > 0).slice(-3), marks = round.length ? round : [big], tall = route ? fs * 1.4 : Math.max(fs * 1.4, radius(marks.at(-1)!) * 2), mid = T + tall / 2
    let x = name ? L + k.w(name, fs, 600) + fs : L, g = name && k.text(L, mid + fs * 0.35, name, { fill: st.text, weight: 600 })
    for (const v of marks) {
      const r = route ? fs * 0.9 : radius(v), t = say(v)
      g += (route ? `<path d="M${x.toFixed(1)},${mid.toFixed(1)}h${(r * 2).toFixed(1)}" stroke="${esc(st.muted)}" stroke-width="${thick(v).toFixed(1)}"/>` : `<circle cx="${(x + r).toFixed(1)}" cy="${mid.toFixed(1)}" r="${r.toFixed(1)}" fill="none" stroke="${esc(st.muted)}"/>`) + k.text(x + r * 2 + 5, mid + fs * 0.35, t)
      x += r * 2 + k.w(t) + fs * 1.4
    }
    T += tall + fs * 0.6
    k.put(k.part('legend', g))
  } else if (shown && !words && !bubbles) T = regionKey(k, scale, heading, hasGaps(s, k.all, (c) => value(cats.indexOf(c)) !== null), [L, T, R, B])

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
    const fill = bubbles ? q.aside && (pins || route) ? next : empty : thumb && none ? scale.color(((n * 7) % 11) / 10) : i !== undefined && (words || v !== null) ? own(i) ?? scale.color(v!) : q.aside ? next : empty
    fills.set(n, fill)
    const say = i === undefined ? k.title(q) : cats[i].length > 3 || (/^(uk|usa?|uae)$/i.test(cats[i]) && !s.format.locale.startsWith('en')) ? cats[i] : k.title(q)
    const body = `<path d="${q.path}" fill="${esc(fill)}"${q.apart ? ` stroke="${esc(fill)}"` : ''}${bubbles && i === undefined ? '' : k.tip(`${say}\n${i === undefined || (v === null && !words) ? s.map.missing || 'No data' : [words && k.wordOf(cats[i]), v !== null && !plain && `${cols[0].name}: ${k.num(v)}`].filter(Boolean).join('\n')}`, i === undefined ? undefined : cats[i])}/>`
    land += i !== undefined && !bubbles ? k.part('series:' + cats[i], body) : body
    if (lit(i) && !bubbles) over += `<path d="${q.path}" fill="none" stroke="${esc(st.text)}" stroke-width="${(1.8 / z).toFixed(2)}" pointer-events="none"/>`
  })
  const id = `land-${++clips}`, high = view.height.toFixed(1), soft = view.cut && !thumb
  // Land that goes on beyond the map fades out, so its end is not taken for a border.
  const fade = (way: 'x' | 'y', f: number) => `<linearGradient id="${id}-${way}g"${way === 'y' ? ' x2="0" y2="1"' : ''}>${[[0, 0], [f, 1], [1 - f, 1], [1, 0]].map(([at, on]) => `<stop offset="${at.toFixed(3)}" stop-color="#fff" stop-opacity="${on}"/>`).join('')}</linearGradient><mask id="${id}-${way}" maskUnits="userSpaceOnUse" x="0" y="0" width="960" height="${high}"><rect width="960" height="${high}" fill="url(#${id}-${way}g)"/></mask>`
  const edge = view.cut ? `<clipPath id="${id}"><rect width="960" height="${high}"/></clipPath>${soft ? fade('x', FADE / 960) + fade('y', FADE / view.height) : ''}` : ''
  // ---- a globe that shows where the map is
  const about = !thumb && s.map.globe !== 'off' ? aboutOf(base, zoom, points) : null, wide = Math.min(140, Math.min(R - L, B - T) * 0.3), gx = s.map.globe === 'left' ? L + 2 : R - wide - 2, gy = B - wide - 2
  const globe = () => {
    if (!about) return
    const g = globeAt(JSON.stringify({ ...about, size: Math.round(wide) })), c = wide / 2, e = g.extent, tiny = e ? Math.max(e[2] - e[0], e[3] - e[1]) < wide * 0.14 : true, [cx, cy] = e ? [(e[0] + e[2]) / 2, (e[1] + e[3]) / 2] : [c, c]
    k.put(k.part('marks', `<g pointer-events="none" transform="translate(${gx.toFixed(1)} ${gy.toFixed(1)})"><circle cx="${c}" cy="${c}" r="${c}" fill="${esc(st.background)}"/><circle cx="${c}" cy="${c}" r="${c}" fill="${esc(st.muted)}" fill-opacity=".1"/><path d="${g.land}" fill="${esc(st.muted)}" fill-opacity=".38"/><path d="${g.main}" fill="${esc(main)}"/>${tiny ? `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${(wide * 0.09).toFixed(1)}" fill="none" stroke="${esc(main)}" stroke-width="2"/>` : ''}<circle cx="${c}" cy="${c}" r="${c}" fill="none" stroke="${esc(st.muted)}" stroke-opacity=".6"/></g>`))
  }
  const zoomed = k.web && s.map.zoom, done = () => { if (zoomed) k.put('</g></g>'); globe() }
  if (zoomed) k.put(`<clipPath id="${id}-in"><rect x="${L}" y="${T}" width="${R - L}" height="${B - T}"/></clipPath><g clip-path="url(#${id}-in)"><g class="zoom" data-box="${[L, T, R, B].map((n) => n.toFixed(1)).join(' ')}"${about && s.map.globe === 'right' ? ` data-lift="${(wide + 6).toFixed(0)}"` : ''}><rect x="${L}" y="${T}" width="${R - L}" height="${B - T}" fill="transparent"/>`)
  k.put(k.part('marks', `${edge}<g transform="translate(${x0.toFixed(2)} ${y0.toFixed(2)}) scale(${z.toFixed(4)})"${edge && ` clip-path="url(#${id})"`} stroke="${esc(st.background)}" stroke-width="${((thumb ? 0.25 : view.regions.length > 1000 ? 0.25 : 0.7) / z).toFixed(2)}" stroke-linejoin="round">${soft ? `<g mask="url(#${id}-x)"><g mask="url(#${id}-y)">` : ''}${land}${over}${soft ? '</g></g>' : ''}${view.frame && `<path d="${view.frame}" fill="none" stroke="${esc(st.muted)}" stroke-opacity=".5"/>`}</g>`))
  if (!thumb && (route ? !links.length : none && !(pins && spots?.length))) { k.put(saying(k, B - fs, route ? 'No two known places to join. Use a column for the start and one for the end' : site.spots ? 'No positions to show' : 'No places on this map match the table', { fill: st.text, halo: true })); return done() }

  // ---- routes
  const place = (q: { lon: number; lat: number }) => { const p = view.at(q.lon, q.lat); return p && on(p) }
  const nodes = new Map<string, { x: number; y: number; lit: boolean; v: number }>(), wires: [number, number][] = [], taken: number[][] = about ? [[gx, gy, gx + wide, gy + wide]] : [], middles: { i: number; at: readonly [number, number] }[] = []
  if (route) {
    const some = links.some((q) => lit(q.i)), quiet = mutedMarker(s), drawn = new Set<string>()
    /** The short way over the Pacific leaves the world at one side and comes back at the other. */
    const around = (q: (typeof links)[number]) => {
      if (Math.abs(q.a.lon - q.b.lon) <= 180) return 0
      const lat = (q.a.lat + q.b.lat) / 2, west = place({ lon: -179.9, lat }), east = place({ lon: 179.9, lat })
      return west && east && !zoom && east[0] - west[0] > (R - L) * 0.5 ? (east[0] - west[0]) * Math.sign(q.a.lon - q.b.lon) : 0
    }
    const parts = [...links].sort((a, b) => +lit(a.i) - +lit(b.i) || (value(b.i) ?? 0) - (value(a.i) ?? 0)).flatMap((q) => {
      const p = place(q.a), e = place(q.b), far = around(q)
      if (!p || !e) return []
      return far ? [{ q, p, e: [e[0] + far, e[1]] as const, off: true, p0: p, e0: e }, { q, p: [p[0] - far, p[1]] as const, e, off: true, p0: p, e0: e }] : [{ q, p, e, off: false, p0: p, e0: e }]
    })
    if (parts.some((x) => x.off)) k.put(`<clipPath id="${id}-w"><rect x="${x0.toFixed(1)}" y="${T}" width="${(960 * z).toFixed(1)}" height="${B - T}"/></clipPath>`)
    for (const { q, p, e, off, p0, e0 } of parts) {
      const len = Math.hypot(e[0] - p[0], e[1] - p[1]) || 1, w = thick(value(q.i)), back = drawn.has(`${q.b.name}|${q.a.name}`), up = e[0] === p[0] ? 1 : Math.sign(e[0] - p[0]), bow = ((s.map.bend / 100) * len) * (back ? -1 : 1) * up
      drawn.add(`${q.a.name}|${q.b.name}`)
      // The control point of a curve lies twice as far out as the curve itself.
      const c = [(p[0] + e[0]) / 2 + ((e[1] - p[1]) / len) * bow * 2, (p[1] + e[1]) / 2 - ((e[0] - p[0]) / len) * bow * 2], turn = Math.atan2(e[1] - c[1], e[0] - c[0]), head = s.marks.arrow && !thumb ? Math.max(fs * 0.55, w * 1.8) : 0, stop = [e[0] - Math.cos(turn) * (head + fs * 0.3), e[1] - Math.sin(turn) * (head + fs * 0.3)], end = head ? stop : e
      for (let t = 0; t <= 1; t += 1 / 32) wires.push([(1 - t) ** 2 * p[0] + 2 * t * (1 - t) * c[0] + t * t * e[0], (1 - t) ** 2 * p[1] + 2 * t * (1 - t) * c[1] + t * t * e[1]])
      const color = some && !lit(q.i) ? quiet : own(q.i) ?? main, mid = [(p[0] + 2 * c[0] + e[0]) / 4, (p[1] + 2 * c[1] + e[1]) / 4] as const, d = `M${p[0].toFixed(1)},${p[1].toFixed(1)}Q${c[0].toFixed(1)},${c[1].toFixed(1)} ${end[0].toFixed(1)},${end[1].toFixed(1)}`
      const wing = (a: number) => `${(stop[0] + Math.cos(turn + a) * head * 0.55).toFixed(1)},${(stop[1] + Math.sin(turn + a) * head * 0.55).toFixed(1)}`, solid = ((s.marks.solid / 100) * 0.85).toFixed(2)
      const tip = k.tip([q.say, words && k.wordOf(cats[q.i]), !plain && `${cols[0].name}: ${value(q.i) === null ? s.map.missing || 'No data' : k.num(value(q.i)!)}`].filter(Boolean).join('\n'), cats[q.i])
      k.put(k.part('series:' + cats[q.i], `<g fill="none"${off ? ` clip-path="url(#${id}-w)"` : ''}>${thumb ? '' : `<path d="${d}" stroke="transparent" stroke-width="${Math.max(10, w).toFixed(1)}"${tip}/>`}<path d="${d}" stroke="${esc(color)}" stroke-opacity="${solid}" stroke-width="${w.toFixed(1)}"${head ? '' : ' stroke-linecap="round"'} pointer-events="none"/>${head ? `<path class="mark" data-at="${e[0].toFixed(1)} ${e[1].toFixed(1)}" d="M${(stop[0] + Math.cos(turn) * head).toFixed(1)},${(stop[1] + Math.sin(turn) * head).toFixed(1)}L${wing(Math.PI / 2)}L${wing(-Math.PI / 2)}Z" fill="${esc(color)}" pointer-events="none"/>` : ''}</g>`))
      for (const [name, at] of [[q.a.name, p0], [q.b.name, e0]] as const) { const n = nodes.get(name); nodes.set(name, { x: at[0], y: at[1], lit: !!n?.lit || lit(q.i), v: (n?.v ?? 0) + (value(q.i) ?? 1) }) }
      if (mid[0] < x0 || mid[0] > x0 + 960 * z || middles.some((m) => m.i === q.i)) continue
      k.spot(cats[q.i], ...mid)
      middles.push({ i: q.i, at: mid })
    }
    if (!thumb) k.put(k.part('marks', [...nodes.values()].map((q) => `<circle cx="${q.x.toFixed(1)}" cy="${q.y.toFixed(1)}" r="${(fs * 0.3).toFixed(1)}" fill="${esc(st.background)}" stroke="${esc(st.text)}" stroke-width="1.5" pointer-events="none"/>`).join('')))
  }

  // ---- circles and marks
  const circles = route || !bubbles ? [] : (spots ? spots.flatMap((q) => { const p = place(q); return p ? [{ i: q.i, at: p }] : [] }) : view.regions.flatMap((q) => { const i = rows.get(q.id); return i === undefined || !q.path ? [] : [{ i, at: on(q.center) }] }))
    .flatMap((q) => { const v = value(q.i); return pins ? [{ ...q, v: v ?? 0, r: thumb ? 3 : fs * 0.12 * s.marks.dot }] : v !== null && v > 0 ? [{ ...q, v, r: radius(v) }] : [] }).sort((a, b) => (pins ? a.at[1] - b.at[1] : b.v - a.v))
  if (thumb && bubbles && !circles.length && !links.length) {
    const X = (x: number) => L + (R - L) * x, Y = (y: number) => T + (B - T) * y
    k.put(route ? [[0.24, 0.42, 0.52, 0.34], [0.52, 0.34, 0.8, 0.44], [0.24, 0.42, 0.36, 0.74], [0.52, 0.34, 0.57, 0.72]].map(([a, b, c, d]) => `<path d="M${X(a)},${Y(b)}Q${X((a + c) / 2)},${Y(Math.min(b, d) - 0.22)} ${X(c)},${Y(d)}" fill="none" stroke="${esc(main)}" stroke-width="1.2"/>`).join('') + [[0.24, 0.42], [0.52, 0.34], [0.8, 0.44], [0.36, 0.74], [0.57, 0.72]].map(([x, y]) => `<circle cx="${X(x)}" cy="${Y(y)}" r="1.4" fill="${esc(st.text)}"/>`).join('')
      : pins ? [[0.24, 0.42], [0.52, 0.36], [0.78, 0.5], [0.36, 0.76]].map(([x, y], i) => marker('pin', X(x), Y(y), 3.2, st.palette[i % 2] ?? main, st.background)).join('')
      : [[0.24, 0.36, 2.6], [0.53, 0.3, 1.9], [0.72, 0.42, 3], [0.36, 0.66, 1.7], [0.57, 0.56, 1.5]].map(([x, y, r]) => `<circle cx="${X(x)}" cy="${Y(y)}" r="${r}" fill="${esc(main)}" fill-opacity=".75"/>`).join(''))
  }
  for (const q of circles) k.spot(cats[q.i], ...q.at)
  if (!bubbles) for (const q of view.regions) { const i = rows.get(q.id); if (i !== undefined && q.path) k.spot(cats[i], ...on(q.center)) }
  const kind = (i: number) => markerOf(s, cats[i], words ? k.wordOf(cats[i]) : ''), some = pins && circles.some((q) => lit(q.i)), quiet = mutedMarker(s)
  for (const q of circles) {
    const tip = k.tip([cats[q.i], words && k.wordOf(cats[q.i]), !plain && `${cols[0].name}: ${value(q.i) === null ? s.map.missing || 'No data' : k.num(q.v)}`].filter(Boolean).join('\n'))
    k.put(k.part('series:' + cats[q.i], pins ? `<g class="mark" data-at="${q.at[0].toFixed(1)} ${q.at[1].toFixed(1)}"${tip}>${marker(kind(q.i), ...q.at, q.r, some && !lit(q.i) ? quiet : own(q.i) ?? main, st.background, k.all.cats.indexOf(cats[q.i]) + 1)}</g>`
      : `<circle cx="${q.at[0].toFixed(1)}" cy="${q.at[1].toFixed(1)}" r="${q.r.toFixed(1)}" fill="${esc(own(q.i) ?? main)}" fill-opacity="${((s.marks.solid / 100) * 0.82).toFixed(2)}" stroke="${esc(lit(q.i) ? st.text : st.background)}" stroke-width="${thumb ? 0.3 : lit(q.i) ? 2 : 1}"${tip}/>`))
  }
  if (thumb) return

  // ---- names and numbers
  const wants = s.map.names === 'auto' ? (spots || route ? 'names' : 'off') : s.map.names, lines = (i: number) => { const v = value(i); return [wants === 'numbers' ? '' : cats[i], (wants === 'numbers' || wants === 'both') && v !== null && !plain ? k.num(v) : ''].filter(Boolean) }
  const free = (b: number[]) => taken.every((q) => b[2] < q[0] || b[0] > q[2] || b[3] < q[1] || b[1] > q[3])
  const small = fs * 0.92, wideOf = (list: string[]) => Math.max(...list.map((t) => k.w(t, small, 600))), tallOf = (list: string[]) => list.length * small * 1.15
  const write = (x: number, y: number, body: string[], look: { fill: string; halo?: boolean; anchor: string }, bold: boolean) => `<g pointer-events="none">${body.map((t, j) => k.text(x, y + small * 0.35 + (j - (body.length - 1) / 2) * small * 1.15, t, { ...look, size: small, weight: bold || (body.length > 1 && j === 0) ? 700 : 500 })).join('')}</g>`
  const put = (i: number, x: number, y: number, body: string[], look: { fill: string; halo?: boolean; anchor: string }) => k.put(k.part('series:' + cats[i], write(x, y, body, look, lit(i))))
  const away2 = (b: number[], [x, y]: readonly [number, number]) => Math.max(b[0] - x, 0, x - b[2]) ** 2 + Math.max(b[1] - y, 0, y - b[3]) ** 2
  /** How much of a route runs under these words. Its own end does not count. */
  const crossed = (b: number[], x: number, y: number) => wires.filter((w) => w[0] > b[0] - 2 && w[0] < b[2] + 2 && w[1] > b[1] && w[1] < b[3] && Math.hypot(w[0] - x, w[1] - y) > fs * 0.8).length * 0.5
  /** Puts words beside a mark, on the side with room. What is emphasized is always named. */
  const beside = ([x, y]: readonly [number, number], r: number, body: string[], must: boolean, draw: (x: number, y: number, anchor: string) => void, others: readonly (readonly [number, number])[] = []) => {
    const ww = wideOf(body), hh = tallOf(body), away = r + 4, slant = r * 0.7 + 3
    const all = [[x + away, y, 0], [x - away - ww, y, 0], [x - ww / 2, y - r - 3 - hh / 2, 1], [x - ww / 2, y + r + 3 + hh / 2, 1], [x + slant, y - slant - hh / 3, 0], [x + slant, y + slant + hh / 3, 0], [x - slant - ww, y - slant - hh / 3, 0], [x - slant - ww, y + slant + hh / 3, 0]].map(([a, m, c]) => ({ a, m, c, box: [a, m - hh / 2, a + ww, m + hh / 2] }))
    const open = all.filter((z) => z.box[0] >= L && z.box[2] <= R && z.box[1] >= T && z.box[3] <= B && free(z.box) && others.every((o) => away2(z.box, o) > away2(z.box, [x, y]) + 9))
    // A name goes to the side where nothing else is: off the lines, and turned away from the places near it.
    const cost = (z: (typeof all)[number], i: number) => {
      const cx = (z.box[0] + z.box[2]) / 2 - x, cy = z.m - y, far = Math.hypot(cx, cy) || 1
      return i * 0.12 + crossed(z.box, x, y) + others.reduce((sum, o) => { const dx = o[0] - x, dy = o[1] - y, d = Math.hypot(dx, dy) || 1; return d < fs * 7 ? sum + ((dx * cx + dy * cy) / d / far) * (1 - d / (fs * 7)) * 1.5 : sum }, 0)
    }
    const spot = (wires.length ? open.map((z) => ({ z, cost: cost(z, all.indexOf(z)) })).sort((a, b) => a.cost - b.cost)[0]?.z : open[0]) ?? (must ? all[0] : null)
    if (!spot) return false
    taken.push(spot.box)
    draw(spot.c ? spot.a + ww / 2 : spot.a, spot.m, spot.c ? 'middle' : 'start')
    return true
  }
  /** A name with no room beside its dot stands further off, with a line that leads to it. */
  const led = ([x, y]: readonly [number, number], name: string, bold: boolean) => {
    const ww = wideOf([name]), hh = tallOf([name])
    for (const under of [0, Infinity]) for (const far of [1.8, 2.8, 4, 5.5]) for (const turn of [-60, -120, 60, 120, -90, 90, -20, 20, 160, 200]) {
      const a = (turn * Math.PI) / 180, ex = x + Math.cos(a) * fs * far, ey = y + Math.sin(a) * fs * far, sx = ex + (Math.cos(a) >= 0 ? 3 : -3 - ww), box = [sx, ey - hh / 2, sx + ww, ey + hh / 2]
      if (box[0] < L || box[2] > R || box[1] < T || box[3] > B || !free(box) || crossed(box, x, y) > under) continue
      // The line may not strike through another name or place.
      if ([0.25, 0.4, 0.55, 0.7, 0.85, 1].some((t) => { const [px, py] = [x + (ex - x) * t, y + (ey - y) * t]; return Math.hypot(px - x, py - y) > fs * 0.55 && taken.some((q) => px > q[0] - 1 && px < q[2] + 1 && py > q[1] - 1 && py < q[3] + 1) })) continue
      taken.push(box)
      return k.put(k.part('marks', `<path d="M${(x + Math.cos(a) * fs * 0.35).toFixed(1)},${(y + Math.sin(a) * fs * 0.35).toFixed(1)}L${ex.toFixed(1)},${ey.toFixed(1)}" stroke="${esc(st.text)}" stroke-width="1" pointer-events="none"/>` + write(sx, ey, [name], { fill: st.text, halo: true, anchor: 'start' }, bold)))
    }
  }
  if (route) {
    const names = [...nodes], number = wants === 'numbers' || wants === 'both'
    for (const [, q] of names) taken.push([q.x - fs * 0.35, q.y - fs * 0.35, q.x + fs * 0.35, q.y + fs * 0.35])
    if (wants === 'names' || wants === 'both' || names.some(([, q]) => q.lit)) for (const [name, q] of names.sort((a, b) => +b[1].lit - +a[1].lit || b[1].v - a[1].v)) if (wants === 'names' || wants === 'both' || q.lit) {
      const at = [q.x, q.y] as const
      if (!beside(at, fs * 0.3, [name], false, (x, y, anchor) => k.put(k.part('marks', write(x, y, [name], { fill: st.text, halo: true, anchor }, q.lit))), names.filter((o) => o[1] !== q).map((o) => [o[1].x, o[1].y] as const))) led(at, name, q.lit)
    }
    if (number && !plain) for (const q of middles.reverse()) { const v = value(q.i); if (v !== null) beside(q.at, 0, [k.num(v)], lit(q.i), (x, y, anchor) => put(q.i, x, y, [k.num(v)], { fill: st.text, halo: true, anchor })) }
  } else if (bubbles) {
    // Pins stand above their place, so their names go beside the head.
    const head = (q: (typeof circles)[number]): [number, number] => (pins && isPin(kind(q.i)) ? [q.at[0], q.at[1] - q.r * 1.75] : [q.at[0], q.at[1]])
    for (const q of circles) { const [x, y] = head(q); taken.push([x - q.r, y - q.r, x + q.r, pins && isPin(kind(q.i)) ? q.at[1] : y + q.r]) }
    for (const q of [...circles].sort((a, b) => +lit(b.i) - +lit(a.i) || b.v - a.v)) {
      const body = lines(q.i), [x, y] = head(q)
      if ((wants === 'off' && !lit(q.i)) || !body.length) continue
      if (!pins && wideOf(body) < q.r * 1.75 && tallOf(body) < q.r * 1.5) { put(q.i, x, y, body, { fill: onColor(mix(st.background, own(q.i) ?? main, 0.8)), anchor: 'middle' }); continue }
      beside([x, y], q.r, body, lit(q.i), (x, y, anchor) => put(q.i, x, y, body, { fill: st.text, halo: true, anchor }))
    }
  } else view.regions.map((q) => ({ q, n: q.id, i: rows.get(q.id) })).filter((x) => x.i !== undefined && x.q.path && (wants !== 'off' || lit(x.i))).sort((a, b) => +lit(b.i) - +lit(a.i) || b.q.size - a.q.size).forEach(({ q, n, i }) => {
    const body = wants === 'off' ? [cats[i!]] : lines(i!)
    // Where a place is too small for both, its number is worth more than its name.
    let some = body, at = body.length ? q.room((wideOf(body) + 5) / z, (tallOf(body) + 2) / z) : null
    if (!at && body.length > 1) { some = body.slice(-1); at = q.room((wideOf(some) + 5) / z, (tallOf(some) + 2) / z) }
    if (!at && lit(i)) some = body
    if (!some.length || (!at && !lit(i))) return
    const [x, y] = on(at ?? q.center), b = [x - wideOf(some) / 2, y - tallOf(some) / 2, x + wideOf(some) / 2, y + tallOf(some) / 2]
    if (b[0] < L || b[2] > R || b[1] < T || b[3] > B || (!free(b) && !lit(i))) return
    taken.push(b)
    put(i!, x, y, some, at ? { fill: onColor(fills.get(n)!), anchor: 'middle' } : { fill: st.text, halo: true, anchor: 'middle' })
  })
  // The places around are only there to find one's way, so they take the room that is left.
  if ((pins || route) && s.map.around) for (const q of [...view.regions].sort((a, b) => b.size - a.size)) {
    const name = k.title(q), tiny = small * 0.88, at = q.path && q.room((k.w(name, tiny, 500) + 8) / z, (tiny * 1.4) / z)
    if (!at) continue
    const [x, y] = on(at), ww = k.w(name, tiny, 500) / 2, b = [x - ww, y - tiny * 0.7, x + ww, y + tiny * 0.7]
    if (b[0] < L || b[2] > R || b[1] < T || b[3] > B || !free(b) || crossed(b, Infinity, 0)) continue
    taken.push(b)
    k.put(`<g pointer-events="none" opacity=".75">${k.text(x, y + tiny * 0.35, name, { size: tiny, anchor: 'middle' })}</g>`)
  }
  done()
}
