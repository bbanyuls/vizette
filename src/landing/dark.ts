import { useMemo, useSyncExternalStore } from 'react'
import { inDark } from '../chart/dark'
import type { Spec } from '../chart/types'

const dark = matchMedia('(prefers-color-scheme: dark)')
/** The chart as a reader in dark mode sees it on an exported page. Only what is shown here changes, not the chart itself. */
export const useShown = (spec: Spec): Spec => {
  const on = useSyncExternalStore((f) => { dark.addEventListener('change', f); return () => dark.removeEventListener('change', f) }, () => dark.matches)
  return useMemo(() => (on ? inDark(spec) : spec), [spec, on])
}
