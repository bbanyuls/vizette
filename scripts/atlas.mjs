// Builds the map files in src/chart/atlas. Run with `npm run atlas` after changing a source.
import fs from 'node:fs'
import { createRequire } from 'node:module'
import { geoArea, geoCentroid } from 'd3-geo'
import { countries } from 'countries-list'
import { feature, merge, quantize } from 'topojson-client'
import { topology } from 'topojson-server'
import { filter, filterWeight, presimplify, quantile, simplify, sphericalTriangleArea } from 'topojson-simplify'

const require = createRequire(import.meta.url), iso = require('i18n-iso-countries')
const out = (name, value) => { const s = JSON.stringify(value); fs.writeFileSync(new URL(`../src/chart/atlas/${name}.json`, import.meta.url), s); console.log(name, Math.round(s.length / 1024) + ' KB') }

// Countries keep enough coast for a map of one continent, without the islands too small to see.
const ODD = { Kosovo: ['XK', 'XKX', 'EU'], Somaliland: ['', '', 'AF'], 'N. Cyprus': ['', '', 'AS'] }
const world = feature(require('world-atlas/countries-50m.json'), 'countries')
world.features = world.features.filter((f) => f.properties.name !== 'Antarctica').map((f) => {
  const a2 = f.id ? iso.numericToAlpha2(f.id) : ODD[f.properties.name]?.[0], c = countries[a2]
  return { ...f, id: undefined, properties: { name: f.properties.name, code: a2 || '', code3: (f.id ? iso.numericToAlpha3(f.id) : ODD[f.properties.name]?.[1]) || '', part: c?.continent ?? ODD[f.properties.name]?.[2] ?? '' } }
})
const small = (features) => {
  const all = presimplify(topology({ world: { type: 'FeatureCollection', features } }), sphericalTriangleArea), t = simplify(all, quantile(all, 0.62))
  return quantize(filter(t, filterWeight(t, 1e-7, sphericalTriangleArea)), 2e4)
}
// A country that got lost for its size, such as Monaco, stays as a dot.
const left = new Set(feature(small(world.features), 'world').features.filter((f) => f.geometry?.coordinates.length).map((f) => f.properties.name))
out('world', small(world.features.map((f) => (left.has(f.properties.name) || !f.properties.code3 ? f : { ...f, geometry: { type: 'Point', coordinates: geoCentroid(f) } }))))

const usa = require('us-atlas/states-albers-10m.json')
out('states', { ...usa, objects: { states: usa.objects.states } })

// Flags, all 3 wide by 2 high, as the area they are drawn in and what is drawn.
const FLAGS = new URL('../node_modules/country-flag-icons/3x2/', import.meta.url)
out('flags', Object.fromEntries(fs.readdirSync(FLAGS).filter((f) => /^[A-Z]{2}\.svg$/.test(f)).map((f) => {
  const [, box, body] = /^<svg[^>]*viewBox="([^"]+)"[^>]*>(.*)<\/svg>\s*$/s.exec(fs.readFileSync(new URL(f, FLAGS), 'utf8'))
  return [f.slice(0, 2), [box, body]]
})))

const spain = require('es-atlas/es/provinces.json'), own = (g) => ({ ...g, geometries: g.geometries.filter((x) => !x.properties.name.startsWith('Gibraltar')) })
out('spain', { ...spain, objects: { provinces: own(spain.objects.provinces), regions: own(spain.objects.autonomous_regions) } })

fs.mkdirSync(new URL('../src/chart/atlas/regions/', import.meta.url), { recursive: true })
// Spanish municipalities, one file that is loaded when a chart needs it.
const towns = presimplify(require('es-atlas/es/municipalities.json'), sphericalTriangleArea)
const lighter = () => {
  const t = quantize(simplify(towns, 6e-9), 4e4), gone = []
  // Slivers that simplifying flattened have no area, or read as the whole globe.
  const solid = (rings) => { const a = geoArea(feature(t, { type: 'Polygon', arcs: rings })); return a > 0 && a < 1 }
  t.objects.municipalities.geometries = t.objects.municipalities.geometries.flatMap((g) => {
    if (g.type === 'Point') return [g]
    const parts = (g.type === 'MultiPolygon' ? g.arcs : [g.arcs]).filter(solid)
    if (!parts.length && !/^5[34]/.test(g.id)) gone.push(g.id)
    return parts.length ? [{ ...g, type: 'MultiPolygon', arcs: parts }] : []
  })
  return { t, gone }
}
// Towns too small to keep their shape stay as dots.
const tiny = new Set(lighter().gone)
towns.objects.municipalities.geometries = towns.objects.municipalities.geometries.map((g) => (tiny.has(g.id) ? { type: 'Point', id: g.id, properties: g.properties, coordinates: geoCentroid(feature(towns, g)) } : g))
const fewer = lighter().t
out('regions/municipalities', { type: 'Topology', transform: fewer.transform, arcs: fewer.arcs, objects: { places: own(fewer.objects.municipalities) } })

// First-level regions of many countries, from Natural Earth (public domain). Each has its own file, and the names are in one index.
// Countries whose regions are out of date or mixed there, such as Norway and Hungary, are left out.
const SOURCE = 'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.2/geojson/ne_10m_admin_1_states_provinces.geojson'
const all = (await (await fetch(SOURCE)).json()).features
/** `box` is the mainland: what lies outside is drawn apart. `by` joins small regions into larger ones. `lang` is the language of the names. */
const LANDS = {
  'fr-regions': { of: 'FR', label: 'France, regions', box: [-6, 41, 10, 52], by: (p) => p.region }, fr: { of: 'FR', label: 'France, departments', box: [-6, 41, 10, 52] },
  de: { of: 'DE', label: 'Germany' }, gb: { of: 'GB', label: 'United Kingdom', by: (p) => (p.geonunit === 'England' ? { 'Greater London': 'London', East: 'East of England' }[p.region] ?? p.region : p.geonunit) },
  'it-regions': { of: 'IT', label: 'Italy, regions', by: (p) => p.region }, it: { of: 'IT', label: 'Italy, provinces', lang: 'it' },
  pt: { of: 'PT', label: 'Portugal', box: [-10, 36.5, -6, 43] }, ie: { of: 'IE', label: 'Ireland', by: (p) => ({ 'IE-D': 'Dublin', 'IE-TA': 'Tipperary', 'IE-LS': 'Laois' })[p.iso_3166_2] ?? p.name },
  nl: { of: 'NL', label: 'Netherlands', box: [3, 50, 8, 54], drop: /BQ/ }, be: { of: 'BE', label: 'Belgium' }, ch: { of: 'CH', label: 'Switzerland' }, at: { of: 'AT', label: 'Austria' },
  pl: { of: 'PL', label: 'Poland', lang: 'pl' }, cz: { of: 'CZ', label: 'Czechia' }, sk: { of: 'SK', label: 'Slovakia' }, se: { of: 'SE', label: 'Sweden' }, dk: { of: 'DK', label: 'Denmark' }, fi: { of: 'FI', label: 'Finland' },
  ro: { of: 'RO', label: 'Romania' }, bg: { of: 'BG', label: 'Bulgaria' }, gr: { of: 'GR', label: 'Greece', lang: 'en' }, hr: { of: 'HR', label: 'Croatia', lang: 'en' }, tr: { of: 'TR', label: 'Turkey', lang: 'tr' },
  mx: { of: 'MX', label: 'Mexico' }, ca: { of: 'CA', label: 'Canada' }, br: { of: 'BR', label: 'Brazil', box: [-75, -34, -34, 6] }, ar: { of: 'AR', label: 'Argentina', box: [-74, -56, -53, -21] }, co: { of: 'CO', label: 'Colombia', box: [-80, -5, -66, 13] },
  cl: { of: 'CL', label: 'Chile', box: [-76.5, -56.5, -66, -17] }, pe: { of: 'PE', label: 'Peru' }, ec: { of: 'EC', label: 'Ecuador', box: [-82, -6, -75, 2] }, au: { of: 'AU', label: 'Australia', box: [112, -44, 154.5, -9], drop: /~|Lord Howe/ },
  jp: { of: 'JP', label: 'Japan', lang: 'en', box: [123, 24, 146.5, 46] }, za: { of: 'ZA', label: 'South Africa', box: [16, -35.5, 33.5, -22] },
}
/** Names that are wrong or in another language in the source. */
const FIXED = {
  DK: { Sjaælland: 'Sjælland' }, FR: { 'Haute-Rhin': 'Haut-Rhin', "Provence-Alpes-Côte-d'Azur": "Provence-Alpes-Côte d'Azur" }, IT: { Aoste: 'Aosta', Bozen: 'Bolzano', Apulia: 'Puglia', Sicily: 'Sicilia' }, CO: { Bogota: 'Bogotá' }, TR: { Zinguldak: 'Zonguldak' },
  MX: { 'Distrito Federal': 'Ciudad de México' }, BE: { Liege: 'Liège' }, GR: { 'Kentriki Makedonia': 'Central Macedonia' }, SE: { Orebro: 'Örebro' },
}
/** Other names of joined regions, which the source does not have. */
const ALSO = {
  Bretagne: ['Brittany', 'Bretaña'], Normandie: ['Normandy', 'Normandía'], Corse: ['Corsica', 'Córcega'], 'Île-de-France': ['Isla de Francia'], 'Pays de la Loire': ['Países del Loira'], "Provence-Alpes-Côte d'Azur": ['PACA'], 'La Réunion': ['Réunion'],
  Lombardia: ['Lombardy', 'Lombardía'], Piemonte: ['Piedmont', 'Piamonte'], Toscana: ['Tuscany'], Puglia: ['Apulia'], Sicilia: ['Sicily'], Sardegna: ['Sardinia', 'Cerdeña'], Lazio: ['Latium', 'Lacio'], Liguria: [], 'Trentino-Alto Adige': ['Trentino-Alto Adige/Südtirol', 'Trentino-South Tyrol'], "Valle d'Aosta": ['Aosta Valley', "Valle d'Aosta/Vallée d'Aoste"],
  London: ['Greater London'], 'Yorkshire and the Humber': ['Yorkshire'], 'East of England': ['East'], 'North West': ['North West England'], 'North East': ['North East England'], 'South West': ['South West England'], 'South East': ['South East England'],
}
const PLAIN = /^(provincia (di|de|autonoma di) |province of |provincie |provinz |województwo |libero consorzio comunale di |città metropolitana di )|(sche)? ?\b(voivodeship|province|county|region|prefecture|state|department|il|ili|kraj|lääni|län|district|governorate)$/giu
const bare = (n) => n.replace(PLAIN, '').trim(), key = (n) => n.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]/g, '')
const rings = (g) => (g.type === 'MultiPolygon' ? g.coordinates : [g.coordinates]), size = (c) => geoArea({ type: 'Polygon', coordinates: c })
const index = {}
for (const [id, { of, label, box, by, drop, lang }] of Object.entries(LANDS)) {
  const found = all.filter((f) => f.properties.iso_a2 === of && f.properties.name && !drop?.test(f.properties.iso_3166_2 + f.properties.name))
  const inside = (c) => { const [x, y] = geoCentroid({ type: 'Polygon', coordinates: c }); return !box || (x > box[0] && x < box[2] && y > box[1] && y < box[3]) }
  const full = topology({ places: { type: 'FeatureCollection', features: found } }), groups = new Map()
  found.forEach((f, i) => { const p = f.properties, own = FIXED[of] ?? {}, said = by ? by(p) : p.name, name = own[said] ?? (by ? said : lang && p['name_' + lang] ? bare(p['name_' + lang]) : said); groups.set(name, [...(groups.get(name) ?? []), i]) })
  const features = [...groups].map(([name, at]) => {
    const whole = by ? merge(full, at.map((i) => full.objects.places.geometries[i])) : found[at[0]].geometry, parts = rings(whole), near = parts.filter(inside), kept = near.length ? near : parts, most = Math.max(...kept.map(size))
    // Rocks beside an island or a coast are not worth their weight.
    return { type: 'Feature', properties: { name, ...(near.length ? {} : { far: 1 }) }, geometry: { type: 'MultiPolygon', coordinates: kept.filter((c) => size(c) > most * 0.0015) } }
  })
  const land = features.filter((f) => !f.properties.far).reduce((a, f) => a + geoArea(f), 0), start = presimplify(topology({ places: { type: 'FeatureCollection', features } }, 1e5), sphericalTriangleArea)
  let least = land * 1.2e-6, made
  do { made = quantize(simplify(start, least), 1e4); least /= 2 } while (feature(made, 'places').features.some((f) => !(geoArea(f) > 0) || geoArea(f) > 6))
  delete made.bbox
  out('regions/' + id, made)
  index[id] = { label, names: [...groups].map(([name, at]) => {
    const p = found[at[0]].properties, ways = by && id !== 'ie' ? ALSO[name] ?? [] : [p.name, ...(p.name_alt ?? '').split('|'), ...['en', 'es', 'fr', 'de', 'it', 'pt', 'nl', 'pl', 'sv', 'tr'].map((l) => p['name_' + l]), p.iso_3166_2].filter(Boolean)
    // Some provinces are listed under the name of the region around them.
    const have = new Set([key(name), ...(index[id + '-regions']?.names.flat().map(key) ?? [])])
    return [name, ...ways.flatMap((w) => [w.trim(), bare(w)]).filter((w) => { const k = key(w); return k.length > 1 && w !== label && !have.has(k) && have.add(k) })]
  }) }
}
out('regions', index)

// Cities by name, from Natural Earth (public domain), the largest first: names, country, latitude, longitude and thousands of people.
const { features: towned } = await (await fetch('https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.2/geojson/ne_10m_populated_places.geojson')).json()
out('regions/cities', towned.map((f) => f.properties).filter((p) => p.POP_MAX >= 4e4 || p.ADM0CAP).sort((a, b) => b.POP_MAX - a.POP_MAX).map((p) => {
  const have = new Set(), clean = (n) => n?.replace(/[|\u200e]/g, '').trim()
  const names = [p.NAME_EN || p.NAME, p.NAME, ...['ES', 'FR', 'DE', 'IT', 'PT'].map((l) => p['NAME_' + l]), p.NAMEALT].map(clean).filter((n) => n && !have.has(key(n)) && have.add(key(n)))
  return [names.join('|'), p.ISO_A2 === '-99' ? '' : p.ISO_A2, +p.LATITUDE.toFixed(2), +p.LONGITUDE.toFixed(2), Math.round(p.POP_MAX / 1000), ...(p.ISO_A2 === 'US' && p.ADM1NAME ? [p.ADM1NAME] : [])]
}))

// Drawings for map markers, from Lucide (ISC license), all on a sheet of 24 by 24.
const DRAWN = { plane: 'plane', train: 'train-front', ship: 'ship', home: 'house', factory: 'factory', tree: 'tree-pine', fire: 'flame', power: 'zap', flag: 'flag', hospital: 'cross', school: 'graduation-cap', camera: 'camera', tent: 'tent', monument: 'landmark', warning: 'triangle-exclamation-point', food: 'utensils' }
const tag = ([name, { key: _, ...a }]) => `<${name} ${Object.entries(a).map(([k, v]) => `${k}="${v}"`).join(' ')}/>`
out('icons', Object.fromEntries(await Promise.all(Object.entries(DRAWN).map(async ([name, file]) => [name, (await import(`../node_modules/lucide-react/dist/esm/icons/${file}.mjs`)).__iconData.node.map(tag).join('')]))))
