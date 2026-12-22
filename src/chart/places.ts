import { geoAlbersUsa, geoAzimuthalEqualArea, geoConicConformal, geoEqualEarth, geoIdentity, geoPath, type GeoProjection } from 'd3-geo'
import type { Feature, Geometry } from 'geojson'
import { feature } from 'topojson-client'
import type { GeometryCollection, Topology } from 'topojson-specification'
import spainFile from './atlas/spain.json'
import statesFile from './atlas/states.json'
import worldFile from './atlas/world.json'

/** Maps to draw on. `auto` finds the one the places belong to. */
export const BASES = [
  ['auto', 'Auto'], ['world', 'World'], ['europe', 'Europe'], ['africa', 'Africa'], ['asia', 'Asia'], ['north-america', 'North America'], ['south-america', 'South America'], ['oceania', 'Oceania'],
  ['states', 'US states'], ['spain', 'Spain, provinces'], ['spain-regions', 'Spain, regions'],
] as const
export type Base = (typeof BASES)[number][0]
type Known = Exclude<Base, 'auto'>

interface Props { name: string; code?: string; code3?: string; part?: string }
type Features = Feature<Geometry, Props>[]
type Point = [number, number]
export interface Region { id: number; name: string; code: string; part: string; path: string; center: Point; size: number
  /** Where a box of this size lies wholly on the land. */
  room: (w: number, h: number) => Point | null }
/** A map laid out 960 units wide, ready to be scaled onto a sheet. */
export interface View { base: Known; part: string; height: number; regions: Region[]; at: (lon: number, lat: number) => Point | null; frame: string }

const read = (file: unknown, name: string): Features => {
  const t = file as Topology
  return feature(t, t.objects[name] as GeometryCollection<Props>).features
}
const FILES = { world: () => read(worldFile, 'world'), states: () => read(statesFile, 'states'), spain: () => read(spainFile, 'provinces'), 'spain-regions': () => read(spainFile, 'regions') }
type File = keyof typeof FILES
const cache = <K, V>(make: (k: K) => V) => { const kept = new Map<K, V>(); return (k: K) => { if (!kept.has(k)) kept.set(k, make(k)); return kept.get(k)! } }
const features = cache((f: File) => FILES[f]())
const fileOf = (b: Known): File => (b === 'states' || b === 'spain' || b === 'spain-regions' ? b : 'world')

// ---- names

const key = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/&/g, 'and').replace(/\bst\b\.?/g, 'saint').replace(/[^a-z0-9]/g, '')
/** Names in tables that no language list has, most of them from the World Bank and Our World in Data. */
const ALSO: Record<string, string[]> = {
  US: ['USA', 'United States of America', 'America', 'EEUU', 'EE.UU.', 'Estados Unidos de América'], GB: ['UK', 'Britain', 'Great Britain'], CZ: ['Czech Republic', 'República Checa'], TR: ['Turkey', 'Turkiye'], NL: ['Holland', 'The Netherlands', 'Holanda'],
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
/** Every known way to write a place, to its position in the file. */
const names = cache((file: File) => {
  const all = features(file), out = new Map<string, number>()
  const learn = (i: number, ...ways: (string | undefined)[]) => ways.forEach((x) => { const k = x && key(x); if (k && !out.has(k)) out.set(k, i) })
  all.forEach((f, i) => learn(i, f.properties.name, ...f.properties.name.split('/')))
  if (file === 'states') all.map((f, i) => ({ i, name: f.properties.name })).filter((x) => x.name !== 'Puerto Rico').sort((a, b) => (a.name < b.name ? -1 : 1)).forEach((x, n) => learn(x.i, POSTAL[n]))
  else if (file === 'world') {
    const said = LANGUAGES.map((l) => new Intl.DisplayNames([l], { type: 'region', fallback: 'none' }))
    all.forEach((f, i) => { const { code, code3 } = f.properties; if (code) learn(i, code, code3, ...(ALSO[code] ?? []), ...said.map((d) => d.of(code))) })
  } else all.forEach((f, i) => learn(i, String(f.id ?? ''), ...(SPANISH[f.properties.name] ?? [])))
  return out
})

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

const lay = cache((id: string): View => {
  const [base, shape] = id.split('|') as [Known, string], file = fileOf(base), all = features(file), whole = { type: 'FeatureCollection' as const, features: all }
  const look = LOOK[base]
  let project: GeoProjection | null, frame = '', height: number, path: ReturnType<typeof geoPath>
  const islands = (f: Features[number]) => /^(Las Palmas|Santa Cruz de Tenerife|Canarias)$/.test(f.properties.name)
  let inset: { path: ReturnType<typeof geoPath>; project: GeoProjection } | null = null
  if (look) {
    // A continent fills the sheet to its edges, so its neighbours show as well.
    height = WIDE / +shape
    project = geoAzimuthalEqualArea().rotate(look.from).fitExtent([[8, 8], [WIDE - 8, height - 8]], look.least).clipExtent([[0, 0], [WIDE, height]])
    path = geoPath(project)
  } else if (file === 'states') {
    const flat = (geoIdentity() as unknown as GeoProjection).fitWidth(WIDE, whole), k = flat.scale(), [dx, dy] = flat.translate()
    path = geoPath(flat)
    height = path.bounds(whole)[1][1]
    project = geoAlbersUsa().scale(1300 * k).translate([487.5 * k + dx, 305 * k + dy]) as unknown as GeoProjection
  } else if (file === 'world') {
    project = geoEqualEarth().fitWidth(WIDE, whole)
    path = geoPath(project)
    height = path.bounds(whole)[1][1]
  } else {
    const land = { ...whole, features: all.filter((f) => !islands(f)) }, conic = () => geoConicConformal().parallels([36, 43]).rotate([3.7, 0])
    project = conic().fitWidth(WIDE, land)
    path = geoPath(project)
    height = path.bounds(land)[1][1]
    // The Canaries are far to the southwest. They stand in a frame in the empty sea, at the same scale.
    const far = { ...whole, features: all.filter(islands) }, own = geoConicConformal().parallels([27, 29]).rotate([15.7, 0]).scale(project.scale()).translate([0, 0]), [[x0, y0], [x1, y1]] = geoPath(own).bounds(far)
    const left = WIDE - (x1 - x0) - 14, top = height - (y1 - y0) - 14
    own.translate([left - x0, top - y0])
    inset = { path: geoPath(own), project: own }
    frame = `M${left - 14},${height}V${top - 14}H${WIDE}`
  }
  path.pointRadius(2.5)
  const regions = all.filter((f) => !look || look.part === f.properties.part || look.near.includes(f.properties.part || '-')).map((f) => { const p = inset && islands(f) ? inset.path : path; return { id: all.indexOf(f), name: f.properties.name.split('/')[0], code: f.properties.code ?? '', part: f.properties.part ?? '', path: (p.digits(1), p(f)) ?? '', ...roomIn(f, p) } })
  const at = (lon: number, lat: number) => (inset && lon < -12 && lat < 31 ? inset.project : project!)([lon, lat])
  return { base, part: look?.part ?? '', height, regions, at, frame }
})
/** `shape` is the width of the space over its height. Only continents, which have no edge of their own, follow it. */
export const viewOf = (base: Known, shape = 1.5) => lay(LOOK[base] ? `${base}|${Math.min(3, Math.max(0.5, shape)).toFixed(1)}` : base + '|')

// ---- finding

/** Which rows belong to which places, and the map that has most of them. */
export function matchPlaces(cats: string[], base: Base = 'auto') {
  const keys = cats.map(key), count = (f: File) => keys.filter((k) => names(f).has(k)).length
  let found: Known
  if (base !== 'auto') found = base
  else {
    const files: File[] = ['world', 'states', 'spain-regions', 'spain'], sizes = files.map(count)
    found = files[sizes.indexOf(Math.max(...sizes))]
    const parts = found === 'world' ? keys.flatMap((k) => { const i = names('world').get(k); return i === undefined ? [] : [features('world')[i].properties.part] }) : []
    // Turkey and Cyprus are often part of a table about Europe, so a few from next door are fine.
    if (parts.length > 2) found = (Object.keys(LOOK).find((k) => parts.filter((p) => p === LOOK[k].part).length >= parts.length * 0.85 && parts.every((p) => p === LOOK[k].part || LOOK[k].near.includes(p || '-'))) as Known | undefined) ?? found
  }
  const known = names(fileOf(found)), rows = new Map<number, number>(), missing: string[] = []
  keys.forEach((k, i) => {
    const at = known.get(k)
    if (at === undefined || rows.has(at)) missing.push(cats[i] || '(blank)')
    else rows.set(at, i)
  })
  return { base: found, rows, missing, label: BASES.find(([id]) => id === found)![1] }
}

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
