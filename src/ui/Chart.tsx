import { ChartArea, ChartBar, ChartBarStacked, ChartColumn, ChartColumnStacked, ChartLine, ChartNoAxesGantt, ChartPie, ChartScatter, TrendingUp } from 'lucide-react'
import { memo, useMemo } from 'react'
import { render } from '../chart/render'
import type { ChartType, Spec } from '../chart/types'
import { useMode } from './mode'

const ICONS = {
  bar: ChartBar, 'bar-stacked': ChartBarStacked, 'bar-share': ChartBarStacked,
  column: ChartColumn, 'column-stacked': ChartColumnStacked, 'column-share': ChartColumnStacked,
  line: ChartLine, area: ChartArea, 'area-stacked': ChartArea, slope: TrendingUp,
  dots: ChartNoAxesGantt, scatter: ChartScatter, donut: ChartPie,
}
export const TypeIcon = ({ type }: { type: ChartType }) => { const I = ICONS[type]; return <I /> }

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
