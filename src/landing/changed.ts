import type { Spec } from '../chart/types'
import type { Lines } from '../picture/paint'

function keep<T>(value: T) {
  const heard = new Set<() => void>()
  return { get: () => value, set: (v: T) => { value = v; heard.forEach((f) => f()) }, hear: (f: () => void) => { heard.add(f); return () => { heard.delete(f) } } }
}
/** The chart that was last changed at the top, for the sections below it. */
export const changed = keep<Spec | null>(null)
/** The line and the color that the picture at the top is painted from. The one at the end takes them over. */
export const front = keep<{ lines: Lines; color: string } | null>(null)
