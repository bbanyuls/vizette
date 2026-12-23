import type { Spec } from '../chart/types'

function keep<T>(value: T) {
  const heard = new Set<() => void>()
  return { get: () => value, set: (v: T) => { value = v; heard.forEach((f) => f()) }, hear: (f: () => void) => { heard.add(f); return () => { heard.delete(f) } } }
}
/** The chart that was last changed at the top, for the sections below it. */
export const changed = keep<Spec | null>(null)
/** The chart in the middle at the top, with the line and the color its picture is painted from. The one at the end is the same. */
export const front = keep<{ spec: Spec; name?: string; color: string } | null>(null)
