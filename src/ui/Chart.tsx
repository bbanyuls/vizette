import { memo, useMemo, useSyncExternalStore } from 'react'
import { mapsVersion, onMaps } from '../chart/places'
import { render } from '../chart/render'
import type { ChartType, Spec } from '../chart/types'

/** Changes when a map has arrived, so what shows it is drawn again. */
export const useMaps = () => useSyncExternalStore(onMaps, mapsVersion)

/** The user's data as another chart type, in the chart's own colors. */
export const Thumb = memo(({ spec, type }: { spec: Spec; type: ChartType }) => {
  const maps = useMaps(), html = useMemo(() => {
    const series = Object.fromEntries(Object.entries(spec.series).map(([name, x]) => [name, { color: x.color }]))
    return { __html: render({ ...spec, type, highlight: [], series }, { thumb: true, width: 48, height: 32 }) }
  }, [spec, type, maps])
  return <span className="thumb" aria-hidden style={{ background: spec.style.background }} dangerouslySetInnerHTML={html} />
})

/** A whole chart, small, as it looks now. */
export const Mini = memo(({ spec }: { spec: Spec }) => {
  const maps = useMaps(), html = useMemo(() => ({ __html: render(spec) }), [spec, maps])
  return <span aria-hidden style={{ background: spec.style.background }} dangerouslySetInnerHTML={html} />
})
