import { create } from 'zustand'
import { nameOf } from '../chart/data'
import { template } from '../chart/reuse'
import { readSpec } from '../chart/themes'
import type { Spec } from '../chart/types'
import { toast } from './toast'

const KEY = 'datahandle.templates.v1'
/** A finished chart kept as a start for new ones. */
export interface Template { id: string; name: string; spec: Spec }

const read = (raw: unknown): Template[] => (Array.isArray(raw) ? raw : []).flatMap((t) => {
  const spec = readSpec(t?.spec)
  return spec && typeof t.name === 'string' && t.name.trim() ? [{ id: typeof t.id === 'string' ? t.id : crypto.randomUUID(), name: t.name, spec }] : []
})
const stored = () => { try { return read(JSON.parse(localStorage.getItem(KEY) ?? '[]')) } catch { return [] } }
export const useTemplates = create<{ list: Template[] }>(() => ({ list: stored() }))

/** Returns false when the browser has no room for it. */
function keep(list: Template[]): boolean {
  try { localStorage.setItem(KEY, JSON.stringify(list)) } catch { return false }
  useTemplates.setState({ list })
  return true
}
/** Newest first. One saved from a chart with the same name takes the place of the old one. */
export const saveTemplate = (s: Spec): boolean => { const name = nameOf(s); return keep([{ id: crypto.randomUUID(), name, spec: template(s) }, ...stored().filter((t) => t.name !== name)]) }
export const keepTemplate = (s: Spec) => toast(saveTemplate(s) ? 'Template saved. Find it when you make a new chart' : 'No room left in the browser for another template')
export const removeTemplate = (id: string) => keep(stored().filter((t) => t.id !== id))
export const returnTemplate = (t: Template, at: number) => keep(stored().toSpliced(at, 0, t))
export function addTemplates(raw: unknown): number {
  const have = stored(), more = read(raw).filter((t) => !have.some((h) => h.name === t.name))
  return more.length && keep([...have, ...more]) ? more.length : 0
}
window.addEventListener('storage', (e) => { if (e.key === KEY) useTemplates.setState({ list: stored() }) })
