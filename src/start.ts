import { readSpec } from './chart/themes'
import type { Spec } from './chart/types'

const KEY = 'datahandle.start'

/** Opens the editor with a chart that was begun on the landing page. */
export function openWith(spec: Spec) {
  try { sessionStorage.setItem(KEY, JSON.stringify(spec)) } catch { /* the editor opens without it */ }
  location.assign('/app/')
}

/** That chart, once. */
export function bring(): Spec | null {
  try {
    const raw = sessionStorage.getItem(KEY)
    sessionStorage.removeItem(KEY)
    const spec = raw && readSpec(JSON.parse(raw))
    return spec ? { ...spec, id: crypto.randomUUID() } : null
  } catch { return null }
}
