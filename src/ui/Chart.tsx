import { memo, useMemo } from 'react'
import { render } from '../chart/render'
import type { ChartType, Spec } from '../chart/types'
import { useMode } from './mode'

const GREYS = {
  dark: { background: '#1b1b1d', muted: '#5c5c62', palette: ['#dcdcdf', '#8e8e94', '#66666c', '#4c4c52', '#3e3e43'] },
  light: { background: '#f4f4f5', muted: '#a5a5ab', palette: ['#2b2b2e', '#77777d', '#a0a0a6', '#bdbdc2', '#cfcfd4'] },
}
/** The user's data as another chart type, in greys so the sheet keeps the colour. */
export const Thumb = memo(({ spec, type }: { spec: Spec; type: ChartType }) => {
  const mode = useMode((s) => s.mode)
  const html = useMemo(() => ({
    __html: render({ ...spec, type, highlight: [], series: {}, style: { ...spec.style, ...GREYS[mode] } }, { thumb: true, width: 48, height: 32 }),
  }), [spec, type, mode])
  return <span className="thumb" aria-hidden dangerouslySetInnerHTML={html} />
})

/** A whole chart, small, as it looks now. */
export const Mini = memo(({ spec }: { spec: Spec }) => {
  const html = useMemo(() => ({ __html: render(spec) }), [spec])
  return <span aria-hidden style={{ background: spec.style.background }} dangerouslySetInnerHTML={html} />
})
