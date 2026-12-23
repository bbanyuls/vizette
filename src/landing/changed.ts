import type { Spec } from '../chart/types'

/** The chart that was last changed at the top, for the sections below it. */
let spec: Spec | null = null
const heard = new Set<() => void>()
export const changed = {
  get: () => spec,
  set: (s: Spec) => { spec = s; heard.forEach((f) => f()) },
  hear: (f: () => void) => { heard.add(f); return () => { heard.delete(f) } },
}
