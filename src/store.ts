import { create } from 'zustand'
import { decimalMark, readUnit, suggestTypes } from './chart/data'
import { setAt, type Part } from './chart/settings'
import { newSpec, readSpec } from './chart/themes'
import type { ChartType, Spec, Style } from './chart/types'
import { SAMPLE_SOURCE, samples } from './samples'

const KEY = 'datahandle.charts.v2'
const OLD_KEY = 'datahandle.charts.v1'

/** What the settings panel shows. Null is the overview. */
export type View = Part | 'checks' | null

type Snapshot = { charts: Spec[]; current: string }
interface State extends Snapshot {
  past: Snapshot[]
  future: Snapshot[]
  part: View
  /** The exact thing picked on the canvas, such as `series:Harbour`. */
  picked: string | null
  /** A setting to flash after jumping to it from search. */
  flash: string | null
  copiedStyle: Style | null
  saveFailed: boolean
  /** How the sheet is shown while checking its colours. Never saved or exported. */
  sight: 'normal' | 'blind' | 'grey'
}

function stored(key: string): Snapshot | null {
  try {
    const raw = JSON.parse(localStorage.getItem(key) ?? 'null')
    const charts = (raw?.charts ?? []).flatMap((c: unknown) => readSpec(c) ?? []) as Spec[]
    return charts.length ? { charts, current: charts.some((c) => c.id === raw.current) ? raw.current : charts[0].id } : null
  } catch { return null }
}

function load(): Snapshot {
  const saved = stored(KEY)
  if (saved) return saved
  const charts = samples()
  // Charts made in the first version move over; its samples are replaced.
  charts.unshift(...(stored(OLD_KEY)?.charts ?? []).filter((c) => c.source !== SAMPLE_SOURCE))
  return { charts, current: charts[0].id }
}

export const useStore = create<State>(() => ({
  ...load(), past: [], future: [], part: null, picked: null, flash: null, copiedStyle: null, saveFailed: false, sight: 'normal',
}))
const { getState: get, setState: set } = useStore

export const useChart = () => useStore((s) => s.charts.find((c) => c.id === s.current)!)
const snap = (): Snapshot => ({ charts: get().charts, current: get().current })

// Quick edits to the same thing (dragging a slider, typing) become one undo step.
let lastKey = '', lastAt = 0
function commit(next: Partial<Snapshot>, key = '') {
  const now = Date.now()
  const merge = key !== '' && key === lastKey && now - lastAt < 800
  lastKey = key
  lastAt = now
  set((s) => ({ ...next, past: merge ? s.past : [...s.past.slice(-99), snap()], future: [] }))
}

export function edit(fn: (s: Spec) => Spec, key?: string) {
  const { charts, current } = get()
  commit({ charts: charts.map((c) => (c.id === current ? fn(c) : c)) }, key && current + key)
}
export const put = (path: string[], value: unknown) => edit((s) => setAt(s, path, value), path.join('.'))

function travel(from: 'past' | 'future', to: 'past' | 'future') {
  const s = get()
  const target = s[from].at(-1)
  if (!target) return
  lastKey = ''
  set({ ...target, [from]: s[from].slice(0, -1), [to]: [...s[to], snap()], picked: null } as Partial<State>)
}
/** The state before an edit in progress, so Escape can bring it back without leaving an undo step. */
export const mark = (): Partial<State> => { lastKey = ''; const { charts, current, past, future } = get(); return { charts, current, past, future } }
export const rewind = (to: Partial<State>) => { lastKey = ''; set(to) }

export const undo = () => travel('past', 'future')
export const redo = () => travel('future', 'past')

export const open = (id: string) => set({ current: id, picked: null })
export function add(spec: Spec) {
  commit({ charts: [spec, ...get().charts], current: spec.id })
  set({ picked: null, part: null })
}
/** A new chart ready to look at, before it is added to the list. */
export function draft(table: string[][], type: ChartType = suggestTypes(table)[0]): Spec {
  const spec = newSpec({ table, type })
  if (type === 'bar') spec.marks.sort = 'desc'
  Object.assign(spec.format, readUnit(table))
  // Show numbers the way the pasted data writes them.
  if (decimalMark(table.slice(1).flatMap((r) => r.slice(1))) === ',') spec.format.locale = 'es-ES'
  return spec
}

export function styleAll(style: Style) {
  commit({ charts: get().charts.map((c) => ({ ...c, style: structuredClone(style) })) })
}

/** Add charts from a backup next to the ones already here. Returns how many were readable. */
export function restore(raw: unknown): number {
  const found = ((raw as Snapshot | null)?.charts ?? [])
  const charts = (Array.isArray(found) ? found : []).flatMap((c) => readSpec(c) ?? []).map((c) => ({ ...c, id: crypto.randomUUID() }))
  if (charts.length) { commit({ charts: [...charts, ...get().charts], current: charts[0].id }); set({ picked: null, part: null }) }
  return charts.length
}
export function duplicate(id: string) {
  const c = get().charts.find((x) => x.id === id)
  if (c) add({ ...structuredClone(c), id: crypto.randomUUID() })
}
export function remove(id: string) {
  const { charts, current } = get()
  if (charts.length === 1) return
  const at = charts.findIndex((c) => c.id === id)
  const rest = charts.filter((c) => c.id !== id)
  commit({ charts: rest, current: current === id ? rest[Math.min(at, rest.length - 1)].id : current })
}

/** Select a part of the chart, from the canvas id used by the renderer. */
export function pick(id: string | null) {
  if (!id || id === 'chart') return set({ picked: null, part: null })
  const kind = id.split(':')[0]
  set({ picked: id, part: ({ note: 'notes', ref: 'refs' }[kind] ?? kind) as Part })
}
export const openPart = (part: View) => set({ part, picked: null })
export function jump(part: Part, settingId: string) {
  set({ part, picked: null, flash: null })
  requestAnimationFrame(() => set({ flash: settingId }))
}

let timer = 0
useStore.subscribe((s, prev) => {
  if (s.charts === prev.charts && s.current === prev.current) return
  clearTimeout(timer)
  timer = window.setTimeout(save, 250)
})
function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(snap()))
    if (get().saveFailed) set({ saveFailed: false })
  } catch { set({ saveFailed: true }) }
}
window.addEventListener('pagehide', save)
