import { geoAlbersUsa, geoArea, geoAzimuthalEqualArea, geoBounds, geoCentroid, geoConicConformal, geoContains, geoDistance, geoEqualEarth, geoIdentity, geoOrthographic, geoPath, type GeoPermissibleObjects, type GeoProjection } from 'd3-geo'
import type { Feature, Geometry } from 'geojson'
import { feature } from 'topojson-client'
import type { GeometryCollection, Topology } from 'topojson-specification'
import regionNames from './atlas/regions.json'

/** Maps to draw on. `auto` finds the one the places belong to. */
export const BASES = [
  ['auto', 'Auto'], ['world', 'World'], ['europe', 'Europe'], ['africa', 'Africa'], ['asia', 'Asia'], ['north-america', 'North America'], ['south-america', 'South America'], ['oceania', 'Oceania'],
  ['states', 'US states'], ['spain-regions', 'Spain, regions'], ['spain', 'Spain, provinces'], ['municipalities', 'Spain, municipalities'],
] as const
type Land = keyof typeof regionNames
const LANDS = regionNames as Record<Land, { label: string; names: string[][] }>
/** Every map, with the ones of a single country by name. */
export const MAPS: { value: Base; label: string }[] = [...BASES.map(([value, label]) => ({ value, label })), ...(Object.keys(LANDS) as Land[]).map((value) => ({ value, label: LANDS[value].label })).sort((a, b) => (a.label < b.label ? -1 : 1))]
export type Base = (typeof BASES)[number][0] | Land | `own:${string}`
export type Known = Exclude<Base, 'auto'>

interface Props { name: string; code?: string; code3?: string; part?: string; far?: number; ways?: string[] }
type Features = Feature<Geometry, Props>[]
type Point = [number, number]
export interface Region { id: number; name: string; code: string; path: string
  /** Beside what the map is about, such as a country next to the chosen continent. */
  aside: boolean
  /** In a box of its own, away from the mainland. */
  apart: boolean; center: Point; size: number
  /** Where a box of this size lies wholly on the land. */
  room: (w: number, h: number) => Point | null }
/** A map laid out 960 units wide, ready to be scaled onto a sheet. */
export interface View { height: number; regions: Region[]; at: (lon: number, lat: number) => Point | null; frame: string
  /** Cut off at the edges of the space, because the land goes on. */
  cut: boolean }

const read = (file: unknown, name: string): Features => {
  const t = file as Topology
  return feature(t, t.objects[name] as GeometryCollection<Props>).features
}
/** The maps that names are looked up in, with the part of their file they are in. */
const FILES = { world: ['world', 'world'], states: ['states', 'states'], spain: ['spain', 'provinces'], 'spain-regions': ['spain', 'regions'] } as const
type Ready = keyof typeof FILES
type File = Ready | 'municipalities' | Land | `own:${string}`
const inApp = (f: File): f is Ready => f in FILES
const caches: Map<unknown, unknown>[] = []
const cache = <K, V>(make: (k: K) => V) => { const kept = new Map<K, V>(); caches.push(kept as Map<unknown, unknown>); return (k: K) => { if (!kept.has(k)) { if (kept.size > 80) kept.clear(); kept.set(k, make(k)) } return kept.get(k)! } }
const fileOf = (b: Known): File => (b in FILES || b === 'municipalities' || b in LANDS || b.startsWith('own:') ? (b as File) : 'world')

// ---- maps that are loaded when a chart needs them

const LAZY = import.meta.glob<unknown>('./atlas/regions/*.json', { import: 'default' })
const held = new Map<File, Features>(), asked = new Map<File, Promise<void>>(), lost = new Set<File>(), heard = new Set<() => void>()
let version = 0
/** Tells a screen to draw again when a map has arrived. */
export const onMaps = (f: () => void) => { heard.add(f); return () => { heard.delete(f) } }
export const mapsVersion = () => version
function changed() { version++; caches.forEach((c) => c.clear()); heard.forEach((f) => f()) }

/** Maps from the user's own files, and how to get them from where they are kept. */
let ownMaps: { id: string; name: string }[] = [], fetchOwn: (id: string) => Promise<unknown> = () => Promise.reject(new Error('No maps here'))
export function useOwnMaps(list: typeof ownMaps, get: typeof fetchOwn) { ownMaps = list; fetchOwn = get; for (const f of lost) if (f.startsWith('own:')) { lost.delete(f); asked.delete(f) } changed() }
export const labelOf = (b: Base): string => MAPS.find((m) => m.value === b)?.label ?? ownMaps.find((m) => 'own:' + m.id === b)?.name ?? 'Your own map'

type Atlas = Record<(typeof FILES)[Ready][0], unknown> & { flags: Record<string, [box: string, body: string]> }
let atlas: Atlas | null = null, opening: Promise<void> | null = null
/** These files are larger than the rest of the app, so a page can show its first charts before them. Until then no name is a place. */
export const loadAtlas = (): Promise<void> => (opening ??= Promise.all([import('./atlas/world.json'), import('./atlas/states.json'), import('./atlas/spain.json'), import('./atlas/flags.json')])
  .then(([world, states, spain, flags]) => { atlas = { world: world.default, states: states.default, spain: spain.default, flags: flags.default as unknown as Atlas['flags'] }; changed() }, () => { opening = null }))
export const flagOf = (code: string) => atlas?.flags[code]

function load(f: File): Promise<void> {
  if (inApp(f)) return loadAtlas()
  if (held.has(f)) return Promise.resolve()
  if (!asked.has(f)) asked.set(f, (f.startsWith('own:') ? fetchOwn(f.slice(4)) : LAZY[`./atlas/regions/${f}.json`]()).then((t) => { held.set(f, read(t, 'places')) }, () => {
    lost.add(f)
    // A lost connection may come back.
    if (!f.startsWith('own:')) setTimeout(() => { lost.delete(f); asked.delete(f); changed() }, 10_000)
  }).then(changed))
  return asked.get(f)!
}
/** Whether a map can be drawn now. One that is not here yet is sent for. */
export function mapState(b: Known): 'here' | 'coming' | 'lost' { const f = fileOf(b); if (inApp(f) ? atlas : held.has(f)) return 'here'; if (lost.has(f)) return 'lost'; void load(f); return 'coming' }
/** Waits for the map of a chart before it is exported. */
export const loadMap = (b: Known) => load(fileOf(b))
const inside = cache((f: Ready) => { const [file, part] = FILES[f]; return atlas ? read(atlas[file], part) : [] })
const features = (f: File): Features => { if (inApp(f)) return inside(f); void load(f); return held.get(f) ?? [] }

// ---- names

const key = (s: string) => s.normalize('NFD').replace(/(\p{Script=Latin}|\p{Script=Greek})\p{M}+/gu, '$1').toLowerCase().replace(/&/g, 'and').replace(/\bst\b\.?/g, 'saint').replace(/[^\p{L}\p{N}\p{M}]/gu, '')
/** Names in tables that no language list has, most of them from the World Bank and Our World in Data. */
const ALSO: Record<string, string[]> = {
  GR: ['EL'], US: ['USA', 'United States of America', 'America', 'EEUU', 'EE.UU.', 'Estados Unidos de América'], GB: ['UK', 'Britain', 'Great Britain'], CZ: ['Czech Republic', 'República Checa'], TR: ['Turkey', 'Turkiye'], NL: ['Holland', 'The Netherlands', 'Holanda'],
  CD: ['Democratic Republic of Congo', 'Democratic Republic of the Congo', 'DR Congo', 'DRC', 'Congo, Dem. Rep.', 'Congo (Kinshasa)', 'República Democrática del Congo'], CG: ['Republic of the Congo', 'Republic of Congo', 'Congo', 'Congo, Rep.', 'Congo (Brazzaville)'],
  CI: ['Ivory Coast', "Cote d'Ivoire", 'Costa de Marfil'], MM: ['Burma', 'Myanmar', 'Birmania'], SZ: ['Swaziland', 'Eswatini'], CV: ['Cape Verde', 'Cabo Verde'], MK: ['Macedonia', 'North Macedonia'], RU: ['Russian Federation'], KR: ['Korea', 'South Korea', 'Korea, Rep.', 'Republic of Korea', 'Korea, South'], KP: ['North Korea', 'Korea, Dem. People’s Rep.', 'Korea, North'],
  VN: ['Viet Nam'], SY: ['Syrian Arab Republic'], IR: ['Iran, Islamic Rep.', 'Islamic Republic of Iran'], LA: ['Lao PDR'], EG: ['Egypt, Arab Rep.'], BN: ['Brunei Darussalam'], SK: ['Slovak Republic'], KG: ['Kyrgyz Republic'], VE: ['Venezuela, RB'], YE: ['Yemen, Rep.'], BS: ['Bahamas, The', 'The Bahamas'], GM: ['Gambia, The', 'The Gambia'],
  BO: ['Bolivia, Plurinational State of'], TZ: ['United Republic of Tanzania'], MD: ['Republic of Moldova'], FM: ['Micronesia', 'Micronesia, Fed. Sts.'], PS: ['Palestine', 'West Bank and Gaza', 'State of Palestine'], TL: ['East Timor', 'Timor-Leste'], VA: ['Vatican', 'Holy See'], HK: ['Hong Kong', 'Hong Kong SAR, China'], MO: ['Macao', 'Macau'], AE: ['UAE'], SA: ['Saudi'], BA: ['Bosnia'], CF: ['Central African Republic'], DO: ['Dominican Rep.'], LC: ['St. Lucia'],
}
const LANGUAGES = ['en', 'es', 'fr', 'de', 'it', 'pt', 'ca']
/** In the order of the states' names. */
const POSTAL = 'AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY'.split(' ')
const SPANISH: Record<string, string[]> = {
  'A Coruña': ['La Coruña', 'Coruña, A'], Ourense: ['Orense'], Girona: ['Gerona'], Lleida: ['Lérida'], Bizkaia: ['Vizcaya'], Gipuzkoa: ['Guipúzcoa'], 'Illes Balears': ['Baleares', 'Islas Baleares', 'Balears', 'Balears, Illes', 'Balearic Islands'], 'La Rioja': ['Rioja, La', 'Rioja'], 'Las Palmas': ['Palmas, Las', 'Las Palmas de Gran Canaria'],
  'Santa Cruz de Tenerife': ['Tenerife'], Sevilla: ['Seville'], Navarra: ['Navarre', 'Nafarroa'], 'Araba/Álava': ['Araba-Álava'], Andalucía: ['Andalusia'], 'Principado de Asturias': ['Asturias', 'Asturias, Principado de'], Canarias: ['Islas Canarias', 'Canary Islands'], 'Castilla-La Mancha': ['Castilla La Mancha', 'Castilla - La Mancha', 'Castile-La Mancha'], 'Castilla y León': ['Castile and León', 'Castilla León'],
  'Cataluña/Catalunya': ['Catalonia'], 'Comunitat Valenciana': ['Comunidad Valenciana', 'Valencia', 'Valencian Community', 'C. Valenciana'], 'Comunidad de Madrid': ['Madrid', 'Madrid, Comunidad de'], 'Región de Murcia': ['Murcia', 'Murcia, Región de'], 'Comunidad Foral de Navarra': ['Navarra', 'Navarre', 'Navarra, Comunidad Foral de'], 'País Vasco/Euskadi': ['Basque Country'], 'Ciudad Autónoma de Ceuta': ['Ceuta'], 'Ciudad Autónoma de Melilla': ['Melilla'],
}
/** The European codes of the Spanish regions, in the order of the Spanish ones. */
const NUTS = '61 24 12 53 70 13 41 42 51 52 43 11 30 62 22 21 23 63 64'.split(' ')
/** "Coruña, A" and "A Coruña" are the same place. */
const turned = (n: string) => n.replace(/^(.+), (\S{1,3})$/, '$2 $1')
/** Every known way to write a place, to its position in the file. */
const names = cache((file: File) => {
  const out = new Map<string, number>()
  const learn = (i: number, ...ways: (string | undefined)[]) => ways.forEach((x) => { const k = x && key(x); if (k && !out.has(k)) out.set(k, i) })
  // The names of regions are known before their map has been loaded.
  if (file in LANDS) { const all = LANDS[file as Land].names; all.forEach((n, i) => learn(i, n[0])); all.forEach((n, i) => learn(i, ...n)); return out }
  const all = features(file)
  all.forEach((f, i) => learn(i, f.properties.name, turned(f.properties.name), ...f.properties.name.split('/')))
  if (file === 'states') all.map((f, i) => ({ i, name: f.properties.name })).filter((x) => x.name !== 'Puerto Rico').sort((a, b) => (a.name < b.name ? -1 : 1)).forEach((x, n) => learn(x.i, POSTAL[n]))
  else if (file === 'world') {
    const said = LANGUAGES.map((l) => new Intl.DisplayNames([l], { type: 'region', fallback: 'none' }))
    all.forEach((f, i) => { const { code, code3 } = f.properties; if (code) learn(i, code, code3, ...(ALSO[code] ?? []), ...said.map((d) => d.of(code))) })
  } else all.forEach((f, i) => learn(i, String(f.id ?? ''), ...(file === 'spain-regions' ? ['ES' + NUTS[+(f.id ?? 0) - 1]] : []), ...(f.properties.ways ?? []), ...(SPANISH[f.properties.name] ?? [])))
  return out
})
/** Where a name from a table is in a file. Spanish tables often write the code of the place first, as in "28079 Madrid". */
function seek(file: File, name: string): number | undefined {
  const known = names(file), named = (n: string) => known.get(key(n)) ?? (n.includes(',') ? known.get(key(turned(n))) : undefined)
  // Alicante/Alacant has two names, and either will do.
  const at = named(name) ?? (name.includes('/') ? name.split('/').filter((n) => /\p{L}/u.test(n)).map(named).find((i) => i !== undefined) : undefined)
  if (at === undefined && file === 'spain-regions') return named(/^\s*\d{2}[\s.-]+(\D+)$/.exec(name)?.[1] ?? '')
  if (at !== undefined || (file !== 'spain' && file !== 'municipalities')) return at
  // The name after the code has to be a place too, or 12 Jan would be Castellón.
  const [, code, rest] = /^\s*(\d{5}|\d{2})\s*[-–.,:]?\s*(\D*)$/.exec(name) ?? []
  return code && (!key(rest) || known.has(key(rest)) || known.has(key(turned(rest))) || rest.split('/').some((n) => known.has(key(n)))) ? known.get(code) : undefined
}

/** The two letters of a country, or nothing when the name is not one. */
export const countryCode = (name: string) => { const i = names('world').get(key(name)); return i === undefined ? '' : features('world')[i].properties.code ?? '' }

// ---- layouts

const box = (w: number, s: number, e: number, n: number) => ({ type: 'MultiPoint' as const, coordinates: [0, 0.25, 0.5, 0.75, 1].flatMap((t) => [[w + (e - w) * t, s], [w + (e - w) * t, n], [w, s + (n - s) * t], [e, s + (n - s) * t]]) })
/** Where each continent map looks from, and the least it has to show. */
const LOOK: Record<string, { part: string; near: string; from: Point; least: ReturnType<typeof box> }> = {
  europe: { part: 'EU', near: 'AF AS', from: [-15, -52], least: box(-9.5, 36, 31, 69.5) }, africa: { part: 'AF', near: 'EU AS', from: [-18, -1], least: box(-16, -34, 49, 36) }, asia: { part: 'AS', near: 'EU AF OC', from: [-90, -28], least: box(42, -8, 138, 50) },
  'north-america': { part: 'NA', near: 'SA', from: [95, -45], least: box(-150, 12, -58, 68) }, 'south-america': { part: 'SA', near: 'NA', from: [60, 20], least: box(-80, -54, -36, 11) }, oceania: { part: 'OC', near: 'AS', from: [-148, 25], least: box(114, -46, 178, -1) },
}
const WIDE = 960

/**
 * Finds room for words in the largest piece of a place, as close to its middle as they fit whole.
 * A center of gravity can lie in the sea, or where the land is far too narrow for them.
 */
function roomIn(f: Features[number], path: ReturnType<typeof geoPath>): Pick<Region, 'center' | 'size' | 'room'> {
  const pieces = f.geometry.type === 'MultiPolygon' ? f.geometry.coordinates.map((coordinates) => ({ type: 'Polygon' as const, coordinates })) : [f.geometry]
  const main = pieces.reduce((a, b) => (path.area(b) > path.area(a) ? b : a)), [[, y0], [, y1]] = path.bounds(main), LEVELS = 28, step = (y1 - y0) / LEVELS, [mx, my] = path.centroid(main)
  let rows: number[][][] | null = null
  /** The stretches of land along lines across the place, found when they are first asked for. */
  const land = () => {
    const rings: Point[][] = []
    path.context({ beginPath() {}, moveTo: (x: number, y: number) => { rings.push([[x, y]]) }, lineTo: (x: number, y: number) => { rings.at(-1)?.push([x, y]) }, arc() {}, closePath() {} } as never)(main)
    path.context(null)
    return Array.from({ length: LEVELS }, (_, i) => {
      const y = y0 + step * (i + 0.5), cuts = rings.flatMap((ring) => ring.flatMap(([ax, ay], j) => { const [bx, by] = ring[(j + 1) % ring.length]; return ay > y !== by > y ? [ax + ((y - ay) / (by - ay)) * (bx - ax)] : [] })).sort((p, q) => p - q)
      return cuts.flatMap((x, j) => (j % 2 ? [[cuts[j - 1], x]] : []))
    })
  }
  const room = (w: number, h: number): Point | null => {
    const all = (rows ??= land()), deep = Math.ceil(h / 2 / step - 0.5)
    let best: Point | null = null, least = Infinity
    for (let i = Math.max(0, deep); i < LEVELS - Math.max(0, deep); i++) {
      let free = all[i]
      for (let j = i - deep; j <= i + deep; j++) free = free.flatMap(([a, b]) => all[j].map(([c, d]) => [Math.max(a, c), Math.min(b, d)])).filter(([a, b]) => b - a >= w)
      const y = y0 + step * (i + 0.5)
      for (const [a, b] of free) {
        // Halfway between the middle of this stretch and the middle of the place looks settled.
        const x = Math.min(b - w / 2, Math.max(a + w / 2, (mx + (a + b) / 2) / 2)), far = Math.hypot(x - mx, (y - my) * 1.3)
        if (far < least) { least = far; best = [x, y] }
      }
    }
    return best
  }
  return { center: [mx, my], size: path.area(main), room }
}

type Look = (typeof LOOK)[string]
/** The main land of a place. France is not zoomed out to show French Guiana. */
function mainland(f: Features[number]): GeoPermissibleObjects {
  if (f.geometry.type !== 'MultiPolygon') return f
  const parts = f.geometry.coordinates.map((coordinates) => { const p = { type: 'Polygon' as const, coordinates }; return { coordinates, area: geoArea(p), at: geoCentroid(p) } }), main = parts.reduce((a, b) => (b.area > a.area ? b : a))
  const far = Math.min(0.52, Math.max(0.05, 2 * Math.sqrt(main.area)))
  return { type: 'MultiPolygon', coordinates: parts.filter((p) => geoDistance(p.at, main.at) <= far).map((p) => p.coordinates) }
}
const landOf = (f: Features[number]): Geometry => { const g = mainland(f); return ('geometry' in g ? g.geometry : g) as Geometry }
/** What a map is zoomed to: places by their position in the file, or points on the globe. */
export interface Focus { places: number[]; points?: Point[]; named?: boolean; /** A continent moves closer to these, and stays a continent. */ part?: true; /** Places outside the zoom that have data. */ also?: number[] }

/** Less than this apart, two points of an outline are one point to the eye. A sheet is about as wide as a view. */
const FINE = 0.6
/**
 * Outlines without the points nobody can see. Neighbours share their borders, so each border is
 * cut where a third place meets it and thinned from the same end for both, or gaps would open between them.
 */
export function thinned(paths: string[]): string[] {
  type At = [number, number]
  const id = ([x, y]: At) => Math.round(x * 10) * 1e6 + Math.round(y * 10)
  const visible = (points: At[]) => [0, 1].some((k) => Math.max(...points.map((p) => p[k])) - Math.min(...points.map((p) => p[k])) >= FINE)
  const shapes = paths.map((d) => /[^MLZ\d.,-]/.test(d) ? null : d.split('M').slice(1).map((run) => {
    const closed = run.endsWith('Z'), all = run.replace('Z', '').split('L').map((p) => p.split(',').map(Number) as At), points = all.filter((p, i) => !i || id(p) !== id(all[i - 1]))
    if (closed && points.length > 1 && id(points[0]) === id(points.at(-1)!)) points.pop()
    return { closed, points }
  // Islands smaller than that go too, when the place has more to show.
  }).filter(({ points }, _, all) => all.length < 2 || all.every((r) => !visible(r.points)) || visible(points)))
  // Where borders part, or an open line ends, the point stays.
  const beside = new Map<number, [number, number] | null>()
  for (const shape of shapes) for (const { closed, points } of shape ?? []) points.forEach((p, i) => {
    const n = points.length, ends = !closed && (!i || i === n - 1), a = id(points[(i + n - 1) % n]), b = id(points[(i + 1) % n]), key = id(p), was = beside.get(key), pair: [number, number] = a < b ? [a, b] : [b, a]
    beside.set(key, ends || was === null || (was && (was[0] !== pair[0] || was[1] !== pair[1])) ? null : pair)
  })
  const thin = (points: At[]): At[] => {
    const back = id(points[0]) > id(points.at(-1)!), way = back ? [...points].reverse() : points, out = [way[0]]
    for (const p of way.slice(1, -1)) { const [x, y] = out.at(-1)!; if (Math.hypot(p[0] - x, p[1] - y) >= FINE) out.push(p) }
    out.push(way.at(-1)!)
    return back ? out.reverse() : out
  }
  return paths.map((d, i) => shapes[i]?.map(({ closed, points }) => {
    // An island has no border with anyone, so it starts anywhere, and stays however small it is.
    const from = Math.max(0, points.findIndex((p) => beside.get(id(p)) === null)), turned = closed ? [...points.slice(from), ...points.slice(0, from), points[from]] : points
    const cuts = turned.flatMap((p, k) => (!k || k === turned.length - 1 || beside.get(id(p)) === null ? [k] : [])), out = cuts.slice(1).flatMap((to, k) => thin(turned.slice(cuts[k], to + 1)).slice(k ? 1 : 0))
    if (closed) out.pop()
    const kept = out.length < 3 ? points : out
    return 'M' + kept.join('L') + (closed ? 'Z' : '')
  }).join('') ?? d)
}
/** The same outline written as steps from point to point, which takes half the room in a file. */
export function short(d: string): string {
  if (/[^MLZ\d.,-]/.test(d)) return d
  return d.replace(/M([^MZ]*)/g, (_, run: string) => {
    let [x, y] = [0, 0]
    return run.split('L').map((p, i) => {
      const [a, b] = p.split(',').map(Number), dx = +(a - x).toFixed(1), dy = +(b - y).toFixed(1)
      ;[x, y] = [a, b]
      return i ? `${i > 1 && dx >= 0 ? ' ' : ''}${dx}${dy >= 0 ? ' ' : ''}${dy}` : `M${a} ${b}l`
    }).join('')
  })
}
/** The middle of where points lie, however many of them stand together. */
const centerOf = (points: Point[]): Point => { const [[w, s], [e, n]] = geoBounds({ type: 'MultiPoint', coordinates: points }); return [e < w ? ((w + e + 360) / 2 + 540) % 360 - 180 : (w + e) / 2, (s + n) / 2] }
/** The outlines of these places, as far as they lie on the map of their continent. Russia does not pull Europe to the Pacific. */
const reachOf = (places: Features, least: ReturnType<typeof box>): Point[] => {
  const xs = least.coordinates.map((c) => c[0]), ys = least.coordinates.map((c) => c[1]), [w, e, s, n] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
  return places.flatMap(({ geometry: g }) => (g.type === 'MultiPolygon' ? g.coordinates : g.type === 'Polygon' ? [g.coordinates] : []) as Point[][][]).flatMap((p) => p[0]).filter(([x, y]) => x >= w && x <= e && y >= s && y <= n)
}
const lay = cache((id: string): View => {
  const [base, shape, zoom] = JSON.parse(id) as [Known, number, Focus | null], file = fileOf(base), all = features(file), whole = { type: 'FeatureCollection' as const, features: all }
  const look: Look | undefined = LOOK[base], spanish = file === 'spain' || file === 'spain-regions' || file === 'municipalities', flat = all.length > 0 && file.startsWith('own:') && all.some((f) => f.properties.far === 2)
  const apart = (f: Features[number]) => f.properties.far === 1 || (file === 'municipalities' ? /^(35|38)/.test(String(f.id)) : spanish && /^(Las Palmas|Santa Cruz de Tenerife|Canarias)$/.test(f.properties.name))
  let chosen = (zoom?.places ?? []).map((i) => all[i]).filter(Boolean)
  // Islands drawn in their own frame cannot share a zoom with the mainland.
  if (chosen.some(apart) && !chosen.every(apart)) chosen = []
  const seen = look && zoom?.part ? zoom.points ?? reachOf(chosen, look.least) : []
  if (zoom?.part) chosen = []
  const aim = !zoom?.part && (chosen.length || zoom?.points?.length), height0 = WIDE / shape, pad = 28
  let project: GeoProjection | null, frame = '', height: number, path: ReturnType<typeof geoPath>
  const own = new Map<Features[number], ReturnType<typeof geoPath>>()
  let inset: GeoProjection | null = null
  const albers = (p: GeoProjection) => { const k = p.scale(), [dx, dy] = p.translate(); return geoAlbersUsa().scale(1300 * k).translate([487.5 * k + dx, 305 * k + dy]) as unknown as GeoProjection }
  if (file === 'states' || flat) {
    // These are drawn on paper already, so they are only made to fit.
    const p = geoIdentity() as unknown as GeoProjection
    if (flat) (p as unknown as ReturnType<typeof geoIdentity>).reflectY(true)
    if (chosen.length) { height = height0; p.fitExtent([[pad, pad], [WIDE - pad, height - pad]], { ...whole, features: chosen }).clipExtent([[0, 0], [WIDE, height]]) }
    else { p.fitWidth(WIDE, whole); height = geoPath(p).bounds(whole)[1][1] }
    path = geoPath(p)
    project = flat ? null : albers(p)
  } else if (look && !aim) {
    // A continent fills the sheet to its edges, so its neighbours show as well.
    height = height0
    const fit = (what: GeoPermissibleObjects) => geoAzimuthalEqualArea().rotate(look.from).fitExtent([[pad, pad], [WIDE - pad, height0 - pad]], what), all = fit(look.least)
    project = seen.length > 1 ? fit({ type: 'MultiPoint', coordinates: seen }) : all
    // A few small countries still need their continent around them to be recognized.
    const most = all.scale() * 1.7
    if (project.scale() > most) { const [x, y] = centerOf(seen), p = all.scale(most), at = p([x, y])!, [dx, dy] = p.translate(); project = p.translate([dx + WIDE / 2 - at[0], dy + height0 / 2 - at[1]]) }
    project.clipExtent([[0, 0], [WIDE, height]])
    path = geoPath(project)
  } else if (aim) {
    height = height0
    const points = zoom?.points ?? [], least: GeoPermissibleObjects = chosen.length ? { type: 'GeometryCollection', geometries: chosen.map(landOf) }
      : { type: 'MultiPoint', coordinates: points.flatMap(([x, y]) => (points.length > 1 ? [[x, y]] : [[x - 1, y - 1], [x + 1, y + 1]])) }
    // Names stand beside points, and routes bend around them, so they get more room.
    const [x, y] = chosen.length ? geoCentroid(least) : centerOf(points), room = chosen.length ? pad : Math.min(WIDE, height) * 0.13
    project = geoAzimuthalEqualArea().rotate([-x, -y]).fitExtent([[room, room], [WIDE - room, height - room]], least).clipExtent([[0, 0], [WIDE, height]])
    path = geoPath(project)
  } else if (file === 'world') {
    project = geoEqualEarth().fitWidth(WIDE, whole)
    path = geoPath(project)
    height = path.bounds(whole)[1][1]
  } else {
    const land = { ...whole, features: all.filter((f) => !apart(f)) }, [x, y] = geoCentroid(land)
    project = (spanish ? geoConicConformal().parallels([36, 43]).rotate([3.7, 0]) : geoAzimuthalEqualArea().rotate([-x, -y])).fitWidth(WIDE, land)
    path = geoPath(project)
    height = path.bounds(land)[1][1] || height0
    const away = all.filter(apart)
    if (spanish && away.length) {
      // The Canaries are far to the southwest. They stand in a frame in the empty sea, at the same scale.
      const p = geoConicConformal().parallels([27, 29]).rotate([15.7, 0]).scale(project.scale()).translate([0, 0]), [[x0, y0], [x1, y1]] = geoPath(p).bounds({ ...whole, features: away })
      const left = WIDE - (x1 - x0) - 14, top = height - (y1 - y0) - 14
      p.translate([left - x0, top - y0])
      inset = p
      away.forEach((f) => own.set(f, geoPath(p)))
      frame = `M${left - 14},${height}V${top - 14}H${WIDE}`
    } else if (away.length) {
      // Other distant regions get a small box each under the mainland, at a size that shows them.
      const side = Math.min(WIDE / away.length, Math.max(WIDE, height) * (away.length < 3 ? 0.24 : 0.17)), top = height + 16
      away.forEach((f, i) => {
        const l = i * side, [cx, cy] = geoCentroid(f)
        own.set(f, geoPath(geoAzimuthalEqualArea().rotate([-cx, -cy]).fitExtent([[l + 12, top + 12], [l + side - 12, top + side - 12]], f)))
        frame += `M${l + 1},${top}h${side - 6}v${side - 2}h${6 - side}z`
      })
      height = top + side
    }
  }
  path.pointRadius(2.5)
  const near = new Set(chosen)
  // Thousands of municipalities around the ones that matter are only noise, so their provinces stand for them.
  const calm = file === 'municipalities' && !!zoom?.named && near.size > 0, kept = new Set(zoom?.also)
  const around = calm ? features('spain').flatMap((f, i) => { const d = apart(f) ? null : (path.digits(1), path(f)); return d ? [{ id: -1 - i, name: f.properties.name, code: '', apart: false, aside: true, path: d, ...roomIn(f, path) }] : [] }) : []
  const regions = around.concat(all.flatMap((f, id) => {
    if (calm && !near.has(f) && !kept.has(id)) return []
    if (look && look.part !== f.properties.part && !look.near.includes(f.properties.part || '-') && !aim) return []
    const p = own.get(f) ?? path, d = (p.digits(1), p(f))
    if (!d) return []
    return [{ id, name: f.properties.name.split('/')[0], code: f.properties.code ?? '', apart: own.has(f) && !spanish, aside: aim ? !!zoom?.named && !near.has(f) : !!look && look.part !== f.properties.part, path: d, ...roomIn(f, p) }]
  }))
  thinned(regions.map((r) => r.path)).forEach((d, i) => { regions[i].path = short(d) })
  const at = (lon: number, lat: number) => (inset && lon < -12 && lat < 31 ? inset : project)?.([lon, lat]) ?? null
  return { height, regions, at, frame, cut: !!look || !!aim }
})
/** `shape` is the width of the space over its height. Only maps cut off at their edges follow it. */
export const viewOf = (base: Known, shape = 1.5, zoom: Focus | null = null) => lay(JSON.stringify([base, LOOK[base] || zoom ? +Math.min(3, Math.max(0.5, shape)).toFixed(1) : 1, zoom]))

// ---- cities
type City = [names: string, country: string, lat: number, lon: number, people: number, state?: string]
let cities: Map<string, City[]> | null = null, asking: Promise<void> | null = null
/** Sends for the list of cities, which is only needed when a table names some. */
export const loadCities = (): Promise<void> => (asking ??= LAZY['./atlas/regions/cities.json']().then((all) => {
  cities = new Map()
  for (const c of all as City[]) for (const n of c[0].split('|')) { const k = key(n), had = cities.get(k); if (!had) cities.set(k, [c]); else if (!had.includes(c)) had.push(c) }
}, () => { setTimeout(() => { asking = null; changed() }, 10_000) }).then(changed))
export const citiesHere = () => cities !== null
/** The cities a name can stand for. "Valencia, Spain" and "Portland (Oregon)" say which one. */
function called(name: string): City[] {
  const whole = cities?.get(key(name))
  if (whole) return whole
  const [, city, where] = /^(.+?)\s*[,(]\s*([^,()]+)\)?$/.exec(name) ?? []
  if (!city) return []
  const all = cities?.get(key(city)) ?? [], code = countryCode(where), state = names('states').get(key(where)), of = state === undefined ? '' : features('states')[state].properties.name
  return all.filter((c) => (code && c[1] === code) || (of && c[5] === of))
}
/** Where cities are. A name that several cities share goes to a large one near the others in the table. */
const citiesOf = cache((list: string): (City | null)[] => {
  const all = (JSON.parse(list) as string[]).map(called), others = all.filter((c) => c.length).slice(0, 40)
  return all.map((c) => {
    if (c.length < 2) return c[0] ?? null
    const far = (a: City) => others.reduce((sum, o) => sum + (o === c ? 0 : Math.min(...o.map((b) => geoDistance([a[3], a[2]], [b[3], b[2]])))), 0) / Math.max(1, others.length - 1)
    const worth = (a: City) => Math.log10(Math.max(1, a[4])) - 2 * far(a), best = c.reduce((a, b) => (worth(b) > worth(a) ? b : a))
    return best
  })
})
const cityPoints = (list: string) => citiesOf(list).map((c): Point | null => c && [c[3], c[2]])
/** Cities that may not be the ones that were meant: another one of about the same size has the name, or all others are in one country far away. `other` is the country of the next one we know, if any. */
export function doubtful(list: string[]): { name: string; where: string; other: string }[] {
  if (!cities || citiesKnown(list) < list.length * 0.7) return []
  const land = (code: string) => features('world').find((f) => f.properties.code === code)?.properties.name ?? code, at = citiesOf(JSON.stringify(list))
  const count = new Map<string, number>()
  for (const c of at) if (c) count.set(c[1], (count.get(c[1]) ?? 0) + 1)
  const [most, n] = [...count].sort((a, b) => b[1] - a[1])[0] ?? ['', 0], home = at.filter((c): c is City => c?.[1] === most)
  return list.flatMap((name, i) => {
    const c = at[i]
    if (!c || /[,(]/.test(name)) return []
    // A place at home needs no question.
    if (c[1] === most && n > 2 && n >= at.length * 0.6) return []
    const twin = called(name).filter((o) => o !== c && o[1] !== c[1]).sort((a, b) => b[4] - a[4])[0]
    const stranger = n > 2 && n >= (at.length - 1) * 0.6 && c[4] < 1e6 && Math.min(...home.map((o) => geoDistance([o[3], o[2]], [c[3], c[2]]))) > 0.25
    return stranger || (twin && twin[4] * 3 > c[4]) ? [{ name, where: land(c[1]), other: twin ? land(twin[1]) : '' }] : []
  })
}
/** The middle of the main land of a place, as a position. */
const middleOf = cache((id: string): Point => { const [file, i] = JSON.parse(id) as [File, number]; return geoCentroid(landOf(features(file)[i])) })
/** Positions of names, as cities or as the places of a map, whichever knows more of them. What only the other knows is taken from there. */
export function whereAre(list: string[], base: Base): (Point | null)[] {
  const towns = cityPoints(JSON.stringify(list)), { base: found, rows } = matchPlaces([...new Set(list)], base), file = fileOf(found), distinct = [...new Set(list)]
  // Maps drawn on paper already have no positions to take a middle from.
  const land = file === 'states' || mapState(found) !== 'here' ? new Map<string, Point>() : new Map([...rows].map(([at, i]) => [distinct[i], middleOf(JSON.stringify([file, at]))]))
  const first = towns.filter(Boolean).length >= list.filter((n) => land.has(n)).length
  return list.map((n, i) => (first ? towns[i] ?? land.get(n) : land.get(n) ?? towns[i]) ?? null)
}
export const citiesKnown = (list: string[]) => list.filter((n) => called(n).length).length

/** A small globe, turned to a point, with the countries that hold what the map shows. */
export const globeAt = cache((id: string) => {
  const { at: [lon, lat], codes, size } = JSON.parse(id) as { at: Point; codes: string[]; size: number }, all = features('world')
  const p = geoPath(geoOrthographic().rotate([-lon, -Math.max(-50, Math.min(50, lat)) * 0.8]).translate([size / 2, size / 2]).scale(size / 2).clipAngle(90)).digits(1)
  // On a globe this small the smallest countries, which are only a point, would be the largest dots.
  const seen = (some: Features) => p({ type: 'FeatureCollection', features: some.length > 5 ? some.filter((f) => f.geometry.type !== 'Point') : some }) ?? ''
  const [[x0, y0], [x1, y1]] = p.bounds({ type: 'FeatureCollection', features: all.filter((f) => codes.includes(f.properties.code ?? '-')).map((f) => ({ type: 'Feature' as const, properties: {}, geometry: landOf(f) })) })
  const [land, main] = thinned([seen(all.filter((f) => !codes.includes(f.properties.code ?? '-'))), seen(all.filter((f) => codes.includes(f.properties.code ?? '-')))]).map(short)
  return { land, main, extent: Number.isFinite(x0) ? [x0, y0, x1, y1] : null }
})
/** The countries a map is about, and the middle of it. */
export function aboutOf(base: Known, focus: Focus | null, points: Point[]): { at: Point; codes: string[] } | null {
  const world = features('world'), file = fileOf(base), one = file in LANDS ? file.slice(0, 2).toUpperCase() : file.startsWith('spain') || file === 'municipalities' ? 'ES' : file === 'states' ? 'US' : ''
  const some = one ? world.filter((f) => f.properties.code === one) : file !== 'world' ? [] : focus?.places.length && !focus.part ? focus.places.map((i) => world[i]) : LOOK[base] ? world.filter((f) => f.properties.part === LOOK[base].part) : []
  if (some.length) return { at: geoCentroid({ type: 'GeometryCollection', geometries: some.map(landOf) }) as Point, codes: some.map((f) => f.properties.code ?? '') }
  return points.length && focus ? { at: geoCentroid({ type: 'MultiPoint', coordinates: points }) as Point, codes: [] } : null
}
/** The map of one country's regions, when all positions lie in that country and it has one. */
export function homeMap(points: Point[]): Known | null {
  const at = homeOf(JSON.stringify(points.slice(0, 40))), code = at === undefined ? '' : features('world')[at].properties.code?.toLowerCase() ?? ''
  return code === 'es' ? 'spain-regions' : code === 'us' ? 'states' : code + '-regions' in LANDS ? (code + '-regions') as Known : code in LANDS ? (code as Known) : null
}

/** Names a map can be zoomed to. Municipalities go by province. */
export const areasOf = (b: Known): string[] => { const f = fileOf(b); return (f in LANDS ? LANDS[f as Land].names.map((n) => n[0]) : (f === 'municipalities' ? features('spain') : features(f)).map((x) => x.properties.name)).toSorted((a, c) => a.localeCompare(c)) }
/** The country that holds the positions. Some near a coast may fall just off the coarse land. */
const homeOf = cache((points: string): number | undefined => {
  const all = features('world'), list = JSON.parse(points) as Point[], homes = list.map((p) => all.findIndex((f) => geoContains(f, p))).filter((i) => i >= 0)
  return homes.length >= list.length / 2 && new Set(homes).size === 1 ? homes[0] : undefined
})
/** Turns the chosen zoom into places. Without a choice, municipalities show the provinces in the table. */
export function focusOf(want: string, base: Known, rows: number[], points: Point[] = []): Focus | null {
  if (want === 'all') return null
  if (want === 'data') return rows.length || points.length ? { places: rows, ...(points.length && { points }) } : null
  if (base === 'municipalities') {
    const all = features(base), in2 = (i: number) => String(all[i]?.id).slice(0, 2), codes = new Set(want ? features('spain').filter((f) => f.properties.name === want).map((f) => String(f.id)) : rows.map(in2))
    return codes.size && codes.size <= 8 ? { places: all.flatMap((_, i) => (codes.has(in2(i)) ? [i] : [])), named: true, also: rows.filter((i) => !codes.has(in2(i))) } : null
  }
  const at = want ? names(fileOf(base)).get(key(want)) : undefined
  // Positions in one country need no continent around them.
  if (!want && points.length > 1 && fileOf(base) === 'world') { const home = homeOf(JSON.stringify(points.slice(0, 40))); if (home !== undefined) return { places: [home], named: true, points } }
  // Places that lie within an ocean and its two shores of each other do not need the whole world.
  if (!want && points.length > 1 && base === 'world') { const mid = centerOf(points); if (Math.abs(mid[1]) < 60 && points.every((p) => geoDistance(p, mid) < 1)) return { places: [], points } }
  if (!want && base in LOOK && (points.length > 1 || rows.length > 2)) return { places: rows, ...(points.length && { points }), part: true }
  return at === undefined ? null : { places: [at], named: true }
}

// ---- finding

/** Which rows belong to which places, and the map that has most of them. */
export function matchPlaces(cats: string[], base: Base = 'auto') {
  const count = (f: File) => cats.filter((c) => seek(f, c) !== undefined).length
  let found: Known
  if (base !== 'auto') found = base
  else {
    const files: (Ready | Land)[] = ['world', 'states', 'spain-regions', 'spain', ...(Object.keys(LANDS) as Land[])], sizes = files.map(count)
    found = files[sizes.indexOf(Math.max(...sizes))]
    const parts = found === 'world' ? cats.flatMap((c) => { const i = seek('world', c); return i === undefined ? [] : [features('world')[i].properties.part] }) : []
    // Turkey and Cyprus are often part of a table about Europe, so a few from next door are fine.
    if (parts.length > 2) found = (Object.keys(LOOK).find((k) => parts.filter((p) => p === LOOK[k].part).length >= parts.length * 0.85 && parts.every((p) => p === LOOK[k].part || LOOK[k].near.includes(p || '-'))) as Known | undefined) ?? found
  }
  const file = fileOf(found), rows = new Map<number, number>(), missing: string[] = []
  cats.forEach((c, i) => {
    const at = seek(file, c)
    if (at === undefined || rows.has(at)) missing.push(cats[i] || '(blank)')
    else rows.set(at, i)
  })
  return { base: found, rows, missing, label: labelOf(found) }
}

/** What the heading of the first column says about the places under it. */
export const baseFrom = (heading = ''): Base => (/^(munic|ayuntamiento)/i.test(heading.trim()) ? 'municipalities' : 'auto')

const LAT = /^(lat|latitude|latitud|breite)$/i, LON = /^(lon|lng|long|longitude|longitud|länge)$/i
export const isPosition = (name: string) => LAT.test(name.trim()) || LON.test(name.trim())
/** Columns with positions on the globe, when the table has both. */
export function positions<T extends { name: string }>(series: T[]): { lat: T; lon: T } | null {
  const lat = series.find((x) => LAT.test(x.name.trim())), lon = series.find((x) => LON.test(x.name.trim()))
  return lat && lon ? { lat, lon } : null
}
/** The closest map that shows every position. */
export function baseFor(points: Point[], base: Base): Known {
  if (base !== 'auto') return base
  const within = ([w, s, e, n]: number[]) => points.every(([x, y]) => x >= w && x <= e && y >= s && y <= n)
  if (points.every(([x, y]) => (x > -9.5 && x < 4.6 && y > 35.1 && y < 43.9) || (x > -18.3 && x < -13.2 && y > 27.4 && y < 29.6))) return 'spain-regions'
  if (within([-125, 24.4, -66.8, 49.4])) return 'states'
  return (Object.entries({ europe: [-11, 35, 33, 70], africa: [-18, -35, 51, 37], 'south-america': [-82, -56, -34, 13], 'north-america': [-168, 7, -52, 72], oceania: [112, -48, 180, 0], asia: [34, -11, 146, 55] }) as [Known, number[]][]).find(([, b]) => within(b))?.[0] ?? 'world'
}

/** A place's name in the language of the chart's numbers. */
export function placeName(locale: string) {
  const d = new Intl.DisplayNames([locale], { type: 'region', fallback: 'none' })
  return (q: { name: string; code: string }) => (q.code && d.of(q.code)) || q.name
}
