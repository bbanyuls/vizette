import { create } from 'zustand'
import { calculated } from './chart/calc'
import { setAt, type Part } from './chart/settings'
import { readSpec, scaled, sheetScale } from './chart/themes'
import type { Spec, Style } from './chart/types'
import { SAMPLE_SOURCE, samples } from './samples'
import { moveChart, moveShelf, place, renameShelf } from './shelves'

// Everything that is stored keeps the first name of the app, or charts saved under it would be lost.
const KEY = 'datahandle.charts.v2'
const OLD_KEY = 'datahandle.charts.v1'

/** What the settings card shows. `all` lists every part, null is closed. */
export type View = Part | Tool | 'checks' | 'all' | null
/** Choices made by looking. They stay open while going from chart to chart. */
export type Tool = 'type' | 'theme' | 'size'
export const isTool = (v: View): v is Tool => v === 'type' || v === 'theme' || v === 'size'

type Snapshot = { charts: Spec[]; current: string }
interface State extends Snapshot {
  past: Snapshot[]
  future: Snapshot[]
  part: View
  /** The exact thing picked on the canvas, such as `series:Harbour`. */
  picked: string | null
  /** The text being written on the sheet itself, by its canvas id. */
  editing: string | null
  /** A setting to flash after jumping to it from search. */
  flash: string | null
  /** With the size of the sheet it came from, so text can be fitted to another. */
  copiedStyle: { style: Style; size: number } | null
  saveFailed: boolean
  /** How the sheet is shown while checking its colours. Never saved or exported. */
  sight: 'normal' | 'blind' | 'grey'
  /** A look that is tried but not chosen, or the chart as it was. Shown instead of the chart, never saved. */
  peek: Spec | null
  /** Takes back a change made outside the charts, such as a deleted theme, when it was the last one. */
  aside: (() => void) | null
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
  if (saved) {
    // Each tab comes back to its own chart.
    const own = sessionStorage.getItem(KEY)
    return saved.charts.some((c) => c.id === own) ? { ...saved, current: own! } : saved
  }
  const charts = samples()
  // Charts made in the first version move over; its samples are replaced.
  charts.unshift(...(stored(OLD_KEY)?.charts ?? []).filter((c) => c.source !== SAMPLE_SOURCE))
  return { charts, current: charts[0].id }
}

export const useStore = create<State>(() => ({
  ...load(), past: [], future: [], part: 'all', picked: null, editing: null, flash: null, copiedStyle: null, saveFailed: false, sight: 'normal', peek: null, aside: null,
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
  set((s) => ({ ...next, past: merge ? s.past : [...s.past.slice(-99), snap()], future: [], aside: null, peek: null }))
}

/** Calculated columns follow what they come from. */
const worked = (was: Spec, s: Spec) => (s.calcs.length && (s.table !== was.table || s.calcs !== was.calcs || s.mark !== was.mark) ? calculated(s) : s)
export function edit(fn: (s: Spec) => Spec, key?: string) {
  const { charts, current } = get()
  commit({ charts: charts.map((c) => (c.id === current ? { ...worked(c, fn(c)), edited: Date.now() } : c)) }, key && current + key)
}
export const put = (path: string[], value: unknown) => edit((s) => setAt(s, path, value), path.join('.'))

function travel(from: 'past' | 'future', to: 'past' | 'future') {
  const s = get()
  const target = s[from].at(-1)
  if (!target) return
  lastKey = ''
  set({ ...target, [from]: s[from].slice(0, -1), [to]: [...s[to], snap()], picked: null, peek: null } as Partial<State>)
}
/** The state before an edit in progress, so Escape can bring it back without leaving an undo step. */
export const mark = (): Marked => { lastKey = ''; const { charts, current, past, future } = get(); return (marked = { charts, current, past, future }) }
type Marked = Pick<State, 'charts' | 'current' | 'past' | 'future'>
/** The latest mark. Changes from other tabs are added to it, so going back does not lose them. */
let marked: Marked | null = null
export const rewind = (to: Marked) => { lastKey = ''; set(to) }

/** End the current undo step, so the next change starts a new one. */
export const settle = () => { lastKey = '' }

export const undo = () => {
  const { aside } = get()
  if (!aside) return travel('past', 'future')
  set({ aside: null })
  aside()
}
export const redo = () => travel('future', 'past')

export const open = (id: string) => set({ current: id, picked: null, peek: null })

/** Each chart as it was when it was opened, to compare with what it is now. */
const opened = new Map<string, Spec>()
const remember = () => { const { charts, current } = get(), now = charts.find((c) => c.id === current); if (now) opened.set(current, now) }
remember()
useStore.subscribe((s, prev) => { if (s.current !== prev.current) remember() })
export const asOpened = (s: Spec) => { const was = opened.get(s.id); return was && was !== s ? was : null }
export const peek = (spec: Spec | null) => { if (get().peek !== spec) set({ peek: spec }) }
export function add(spec: Spec) {
  commit({ charts: place(get().charts, spec), current: spec.id })
  set((s) => ({ picked: null, part: isTool(s.part) ? s.part : s.part && 'all' }))
}
/** Several charts at once, as one step to undo. The first one opens. */
export function addAll(specs: Spec[]) {
  if (!specs.length) return
  commit({ charts: [...specs, ...get().charts], current: specs[0].id })
  set({ picked: null })
}
export const shelve = (id: string, shelf: string, before: string | null = null) => commit({ charts: moveChart(get().charts, id, shelf, before) })
export const shiftShelf = (name: string, by: -1 | 1) => commit({ charts: moveShelf(get().charts, name, by) })
export const nameShelf = (from: string, to: string) => commit({ charts: renameShelf(get().charts, from, to) })

export function styleAll(from: Spec) {
  commit({ charts: get().charts.map((c) => (c.id === from.id ? c : { ...c, style: scaled(from.style, sheetScale(c) / sheetScale(from)) })) })
}

/** Add charts from a backup next to the ones already here. Returns how many were readable and how many were new. */
export function restore(raw: unknown): { read: number; added: number; lost: number; now: Map<string, string> } {
  const found = ((raw as Snapshot | null)?.charts ?? [])
  const plain = (c: Spec) => JSON.stringify({ ...c, id: '', shelf: '', edited: 0 })
  const have = new Map(get().charts.map((c) => [plain(c), c.id])), now = new Map<string, string>()
  const read = (Array.isArray(found) ? found : []).flatMap((c) => readSpec(c) ?? [])
  // Charts that are already here, unchanged, are not added a second time.
  const charts = read.flatMap((c) => { const id = have.get(plain(c)) ?? crypto.randomUUID(); now.set(c.id, id); return have.has(plain(c)) ? [] : [{ ...c, id }] })
  if (charts.length) { commit({ charts: [...charts, ...get().charts], current: charts[0].id }); set((s) => ({ picked: null, part: s.part && 'all' })) }
  return { read: read.length, added: charts.length, lost: Array.isArray(found) ? found.length - read.length : 0, now }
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

/**
 * Select a part of the chart, from the canvas id used by the renderer. The card opens for it and
 * stays open afterwards, so the sheet holds still until the card is closed on purpose.
 */
export function pick(id: string | null) {
  if (!id || id === 'chart') return set((s) => ({ picked: null, part: s.part && 'all' }))
  const kind = id.split(':')[0]
  set({ picked: id, part: ({ note: 'notes', ref: 'refs', band: 'refs', overlay: 'refs', fill: 'refs' }[kind] ?? kind) as Part })
}
/** Open a text on the sheet for writing. */
export const write = (id: string) => { pick(id); set({ editing: id }) }
export const openPart = (part: View) => set({ part, picked: null, peek: null })
export function jump(part: Part, settingId: string) {
  set({ part, picked: null, flash: null })
  requestAnimationFrame(() => set({ flash: settingId }))
}

let timer = 0
useStore.subscribe((s, prev) => {
  if (s.charts === prev.charts && s.current === prev.current) return
  try { sessionStorage.setItem(KEY, s.current) } catch { /* the chart last used opens instead */ }
  clearTimeout(timer)
  timer = window.setTimeout(save, 250)
})
/** What storage held when this tab last read or wrote it: as text, and as the charts it stood for. */
let seen = localStorage.getItem(KEY)
let base = get().charts

/** Take in what other tabs saved. A chart changed here wins, and undo keeps the changes made elsewhere. */
function pull() {
  const raw = localStorage.getItem(KEY)
  if (raw === null || raw === seen) return
  const theirs = stored(KEY)?.charts
  seen = raw
  if (!theirs) return
  const { charts, current, past, future } = get()
  const mine = new Map(charts.map((c) => [c.id, c])), was = new Map(base.map((c) => [c.id, c])), now = new Map(theirs.map((c) => [c.id, c]))
  const swap = new Map<Spec, Spec | null>()
  for (const [id, old] of was) {
    const next = now.get(id)
    if (mine.get(id) === old && (!next || JSON.stringify(next) !== JSON.stringify(old))) swap.set(old, next ?? null)
  }
  const added = theirs.filter((c) => !was.has(c.id) && !mine.has(c.id))
  base = theirs.map((c) => { const old = was.get(c.id); return old && !swap.has(old) && mine.get(c.id) === old ? old : c })
  if (!swap.size && !added.length) return
  // Older versions of a chart changed elsewhere leave the history too, or undo here would erase that change.
  const changed = new Map([...swap].map(([old, next]) => [old.id, next]))
  const apply = (list: Spec[]) => [...added, ...list.flatMap((c) => (changed.has(c.id) ? changed.get(c.id) ?? [] : c))]
  const fix = (s: Snapshot): Snapshot => {
    const next = apply(s.charts)
    return { charts: next, current: next.some((c) => c.id === s.current) ? s.current : next[0]?.id }
  }
  const same = (a?: Snapshot, b?: Snapshot) => !!a && !!b && a.charts.length === b.charts.length && a.charts.every((c, i) => c === b.charts[i])
  const steps = (list: Snapshot[], here: Snapshot) => list.map(fix).filter((s, i, all) => s.charts.length && !same(s, all[i + 1] ?? here))
  const update = (s: Marked): Marked => { const here = fix(s); return { ...here, past: steps(s.past, here), future: steps(s.future, here) } }
  if (marked) Object.assign(marked, update(marked))
  set(update({ charts, current, past, future }))
}
window.addEventListener('storage', (e) => { if (e.key === KEY) pull() })

function save() {
  clearTimeout(timer)
  timer = 0
  try {
    pull()
    const text = JSON.stringify(snap())
    if (text !== seen) localStorage.setItem(KEY, text)
    seen = text
    base = get().charts
    if (get().saveFailed) set({ saveFailed: false })
  } catch { set({ saveFailed: true }) }
}
// A tab with nothing new to say must not write over the others.
window.addEventListener('pagehide', () => { if (timer) save() })
