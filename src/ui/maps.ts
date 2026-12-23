import { create } from 'zustand'
import type { Feature, FeatureCollection, Geometry } from 'geojson'
import { geoArea } from 'd3-geo'
import { feature, quantize } from 'topojson-client'
import type { GeometryCollection, Topology } from 'topojson-specification'
import { useOwnMaps } from '../chart/places'
import { toast } from './toast'

/** Maps from the user's own files. Their names are at hand; their land is large and stays in the browser's database. */
const KEY = 'datahandle.maps.v1'
export interface OwnMap { id: string; name: string }
const stored = (): OwnMap[] => { try { const v = JSON.parse(localStorage.getItem(KEY) ?? '[]'); return Array.isArray(v) ? v.filter((m) => /^[\w-]+$/.test(m?.id) && typeof m.name === 'string') : [] } catch { return [] } }
export const useOwn = create<{ list: OwnMap[] }>(() => ({ list: stored() }))

const box = () => new Promise<IDBDatabase>((ok, no) => {
  const r = indexedDB.open('datahandle', 1)
  r.onupgradeneeded = () => r.result.createObjectStore('maps')
  r.onsuccess = () => ok(r.result)
  r.onerror = () => no(r.error)
})
async function inBox<T>(mode: IDBTransactionMode, act: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await box()
  try {
    return await new Promise<T>((ok, no) => { const t = db.transaction('maps', mode), r = act(t.objectStore('maps')); t.oncomplete = () => ok(r.result); t.onerror = t.onabort = () => no(t.error) })
  } finally { db.close() }
}
const get = async (id: string) => { const t = await inBox('readonly', (s) => s.get(id)); if (!t) throw new Error('Not here'); return t }
const tell = (list: OwnMap[]) => { useOwn.setState({ list }); useOwnMaps(list, get) }
useOwnMaps(stored(), get)
window.addEventListener('storage', (e) => { if (e.key === KEY) tell(stored()) })

async function keep(m: OwnMap, topology: unknown) {
  await inBox('readwrite', (s) => s.put(topology, m.id))
  const list = [...stored().filter((x) => x.id !== m.id), m]
  localStorage.setItem(KEY, JSON.stringify(list))
  tell(list)
}
export async function removeMap(id: string) {
  await inBox('readwrite', (s) => s.delete(id))
  const list = stored().filter((m) => m.id !== id)
  localStorage.setItem(KEY, JSON.stringify(list))
  tell(list)
}
export const allMaps = () => Promise.all(stored().map(async (m) => ({ ...m, topology: await get(m.id).catch(() => null) })))
/** Maps from a backup that are not here yet. */
export async function addMaps(raw: unknown): Promise<number> {
  const more = (Array.isArray(raw) ? raw : []).filter((m) => /^[\w-]+$/.test(m?.id) && typeof m.name === 'string' && m.topology?.objects?.places && !stored().some((x) => x.id === m.id))
  for (const m of more) await keep({ id: m.id, name: m.name }, m.topology)
  return more.length
}

type Land = Feature<Geometry, Record<string, unknown> | null>
/** Everything a file says about its places that can tell them apart, best name first. */
function naming(all: Land[]): string[] {
  const keys = [...new Set(all.flatMap((f) => Object.keys(f.properties ?? {})))].filter((k) => all.every((f) => ['string', 'number', 'undefined'].includes(typeof (f.properties?.[k] ?? undefined))))
  const kinds = (k: string) => new Set(all.map((f) => f.properties?.[k]).filter((v) => v !== undefined && v !== null && v !== '')).size
  const score = (k: string) => (kinds(k) / all.length) * 2 + (all.some((f) => /\p{L}{3}/u.test(String(f.properties?.[k] ?? ''))) ? 1.5 : 0) + (/^(name|nombre|nom|nome|label|texto)$/i.test(k) ? 1 : /name|nombre|nom/i.test(k) ? 0.7 : 0)
  return keys.filter((k) => kinds(k) >= all.length * 0.6).sort((a, b) => score(b) - score(a))
}
/** Turns each ring the way the globe expects, or a small place would be read as the whole world around it. */
function wind(f: Land): Land {
  const turn = (c: number[][][]) => (geoArea({ type: 'Polygon', coordinates: c }) > 2 * Math.PI ? c.map((r) => r.toReversed()) : c), g = f.geometry
  return { ...f, geometry: g.type === 'Polygon' ? { ...g, coordinates: turn(g.coordinates) } : g.type === 'MultiPolygon' ? { ...g, coordinates: g.coordinates.map(turn) } : g }
}

/** Reads GeoJSON or TopoJSON, makes it light enough to draw many times, and keeps it. */
export async function importMap(file: File): Promise<OwnMap | null> {
  let raw
  try { raw = JSON.parse(await file.text()) } catch { toast('That file is not a map. Use GeoJSON or TopoJSON'); return null }
  try {
    let all: Land[] = raw?.type === 'FeatureCollection' ? (raw as FeatureCollection).features : raw?.type === 'Topology' ? (() => {
      const t = raw as Topology, most = Object.values(t.objects).filter((o) => o.type === 'GeometryCollection').sort((a, b) => (b as GeometryCollection).geometries.length - (a as GeometryCollection).geometries.length)[0]
      return feature(t, most as GeometryCollection<Record<string, unknown>>).features
    })() : []
    // An id may stand beside the properties.
    all = all.filter((f) => f?.geometry?.type === 'Polygon' || f?.geometry?.type === 'MultiPolygon').map((f) => ({ ...f, properties: { ...f.properties, ...(f.id !== undefined && { id: f.id }) } }))
    if (!all.length) { toast('That file has no areas to color. Use GeoJSON or TopoJSON with polygons'); return null }
    if (all.length > 10_000) { toast('That map has more than 10,000 areas, which is too many to draw'); return null }
    const ways = naming(all)
    if (!ways.length) { toast('The areas in that file have no names'); return null }
    let globe = true
    const check = (c: unknown): void => { if (!Array.isArray(c)) return; if (typeof c[0] === 'number') { if (Math.abs(c[0]) > 180.001 || Math.abs(c[1]) > 90.001) globe = false } else c.forEach(check) }
    all.forEach((f) => check((f.geometry as { coordinates: unknown }).coordinates))
    const [{ topology }, { presimplify, quantile, simplify, sphericalTriangleArea }] = await Promise.all([import('topojson-server'), import('topojson-simplify')])
    const places = { type: 'FeatureCollection', features: all.map((f) => { const said = ways.map((k) => String(f.properties?.[k] ?? '')).filter(Boolean); return { ...(globe ? wind(f) : f), id: undefined, properties: { name: said[0] ?? '', ways: said.slice(1), ...(!globe && { far: 2 }) } } }) }
    const start = globe ? presimplify(topology({ places }), sphericalTriangleArea) : presimplify(topology({ places })), points = start.arcs.reduce((n: number, a: unknown[]) => n + a.length, 0)
    const light = quantize(points > 40_000 ? simplify(start, quantile(start, 1 - 40_000 / points)) : simplify(start, 0), 5e4)
    const made = { id: crypto.randomUUID(), name: file.name.replace(/\.(geo|topo)?json$/i, '').slice(0, 60) }
    await keep(made, light)
    return made
  } catch (e) { toast(e instanceof DOMException ? 'No room left in the browser for that map' : 'That map could not be read'); return null }
}
