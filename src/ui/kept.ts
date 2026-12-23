import { create } from 'zustand'
import { readSpec } from '../chart/themes'
import type { Spec } from '../chart/types'
import { useStore } from '../store'
import { same, type Version } from '../versions'
import { inBox } from './box'

const PAUSE = 5 * 6e4, LONG = 15 * 6e4, MOST = 30, DAYS = 30 * 864e5
export const useVersions = create<{ list: Version[]; ready: boolean; full: boolean }>(() => ({ list: [], ready: false, full: false }))
const of = (chart: string) => useVersions.getState().list.filter((v) => v.chart === chart)

function read(raw: unknown): Version[] {
  const v = raw as Version, spec = readSpec(v?.spec)
  return spec && typeof v.id === 'string' && typeof v.chart === 'string' && Number.isFinite(v.at) ? [{ id: v.id, chart: v.chart, at: v.at, name: typeof v.name === 'string' ? v.name.slice(0, 80) : '', kept: v.kept === true, spec }] : []
}
const newest = (list: Version[]) => list.toSorted((a, b) => b.at - a.at)
/** Reads what is kept. Another tab may have added to it, so windows read again when they open. */
export async function loadVersions() {
  try {
    const all = newest((await inBox('versions', 'readonly', (s) => s.getAll())).flatMap(read)), here = new Set(useStore.getState().charts.map((c) => c.id))
    // What was kept of charts deleted long ago is let go, unless someone chose to keep it.
    const old = all.filter((v) => !here.has(v.chart) && !v.kept && Date.now() - v.at > DAYS)
    for (const v of old) await inBox('versions', 'readwrite', (s) => s.delete(v.id))
    useVersions.setState({ list: all.filter((v) => !old.includes(v)), ready: true })
  } catch { useVersions.setState({ ready: true, full: true }) }
}
async function put(v: Version) {
  try {
    await inBox('versions', 'readwrite', (s) => s.put(v, v.id))
    useVersions.setState((s) => ({ list: newest([v, ...s.list.filter((x) => x.id !== v.id)]), full: false }))
  } catch { useVersions.setState({ full: true }) }
}
export async function dropVersion(id: string) {
  await inBox('versions', 'readwrite', (s) => s.delete(id))
  useVersions.setState((s) => ({ list: s.list.filter((v) => v.id !== id) }))
}
export const returnVersion = (v: Version) => put(v)
export const nameVersion = (v: Version, name: string) => put({ ...v, name: name.trim().slice(0, 80), kept: true })

/** Keeps a chart as it is. One that is the same as the newest is not kept twice, but takes the name. */
export async function keepVersion(spec: Spec, { name = '', kept = false, at = Date.now() }: { name?: string; kept?: boolean; at?: number } = {}) {
  if (!useVersions.getState().ready) await loadVersions()
  const last = of(spec.id)[0]
  if (last && same(last.spec, spec)) return kept && (!last.kept || name) ? put({ ...last, name: name || last.name, kept }) : undefined
  await put({ id: crypto.randomUUID(), chart: spec.id, at, name, kept, spec })
  for (const v of of(spec.id).filter((v) => !v.kept).slice(MOST)) await dropVersion(v.id)
}
/** Versions from a backup. `now` tells what the charts in it are called here. */
export async function addVersions(raw: unknown, now: Map<string, string>) {
  await loadVersions()
  const here = useStore.getState().charts
  for (const v of (Array.isArray(raw) ? raw : []).flatMap(read)) {
    const chart = now.get(v.chart) ?? v.chart
    if (here.some((c) => c.id === chart) && !of(chart).some((x) => x.at === v.at && same(x.spec, v.spec))) await put({ ...v, id: crypto.randomUUID(), chart })
  }
}
/** The versions someone chose to keep, of charts that are still here. */
export async function versionsFor(charts: Spec[]) { await loadVersions(); const here = new Set(charts.map((c) => c.id)); return useVersions.getState().list.filter((v) => v.kept && here.has(v.chart)) }

// Before each stretch of work the chart is kept as it was, so there is always a way back to it.
const worked = new Map<string, { last: number; kept: number }>()
useStore.subscribe((s, prev) => {
  if (s.charts === prev.charts) return
  const now = Date.now(), here = new Set(s.charts.map((c) => c.id))
  for (const c of prev.charts) if (!here.has(c.id)) void keepVersion(c, { at: now })
  if (s.current !== prev.current) return
  const was = prev.charts.find((c) => c.id === s.current), is = s.charts.find((c) => c.id === s.current)
  if (!was || !is || was === is) return
  const w = worked.get(s.current)
  if (!w || now - w.last > PAUSE || now - w.kept > LONG) { void keepVersion(was, { at: was.edited || now }); worked.set(s.current, { last: now, kept: now }) } else w.last = now
})
