// Builds the map files in src/chart/atlas. Run with `npm run atlas` after changing a source.
import fs from 'node:fs'
import { createRequire } from 'node:module'
import { geoCentroid } from 'd3-geo'
import { countries } from 'countries-list'
import { feature, quantize } from 'topojson-client'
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
