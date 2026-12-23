export type ChartType =
  | 'bar' | 'bar-stacked' | 'bar-share'
  | 'column' | 'column-stacked' | 'column-share'
  | 'line' | 'area' | 'area-stacked' | 'slope'
  | 'dots' | 'scatter' | 'donut'

/** Smallest and largest sheet, in pixels. */
export const SIZE = { width: [320, 2400], height: [240, 2400] } as const

export type Tri = 'auto' | 'on' | 'off'
export type Scale = 'linear' | 'log'

export interface Style {
  font: string
  background: string
  text: string
  muted: string
  grid: string
  palette: string[]
  titleSize: number
  titleWeight: number
  textSize: number
  padding: number
}

export interface SeriesStyle {
  color?: string
  width?: number
  dash?: 'solid' | 'dashed' | 'dotted'
  hidden?: boolean
}

/** A reference line. `value` is a number as typed, or `average`. */
export interface RefLine { id: string; value: string; label: string }

export interface Note { id: string; text: string; x: number; y: number }

/** A chart is a plain JSON document. Everything drawn comes from here. */
export interface Spec {
  id: string
  type: ChartType
  title: string
  description: string
  source: string
  alt: string
  /** First row is the header, first column holds the labels. */
  table: string[][]
  /** Which sign separates decimals in the table. */
  mark: 'auto' | '.' | ','
  width: number
  height: number
  style: Style
  series: Record<string, SeriesStyle>
  /** Names kept in colour while the rest go grey. Empty means no emphasis. */
  highlight: string[]
  values: { axis: Tri; grid: boolean; title: string; min: string; max: string; ticks: number; scale: Scale }
  /** `spacing` places dates by when they happened, or evenly. A scatter has numbers here, so it can set the ends and the scale. */
  labels: { min: string; max: string; scale: Scale; show: boolean; title: string; line: boolean; spacing: 'auto' | 'even'; dates: 'typed' | 'year' | 'month' | 'day' | 'full' }
  format: { locale: string; decimals: string; prefix: string; suffix: string; compact: boolean }
  marks: {
    thickness: number
    radius: number
    sort: 'none' | 'desc' | 'asc'
    numbers: Tri
    line: number
    curve: 'straight' | 'smooth' | 'step'
    points: boolean
    fill: number
    hole: number
    dot: number
    /** How many rows to draw after ordering. Zero draws all. */
    limit: number
    /** Column that sets the size of scatter dots. Empty keeps them equal. */
    size: string
    trend: boolean
  }
  legend: 'auto' | 'direct' | 'top' | 'none'
  /** One small chart per series, all on the same scale. */
  panels: boolean
  notes: Note[]
  lines: RefLine[]
}

export const TYPES: { id: ChartType; name: string; words: string }[] = [
  { id: 'bar', name: 'Bars', words: 'horizontal grouped ranking' },
  { id: 'bar-stacked', name: 'Stacked bars', words: 'horizontal total' },
  { id: 'bar-share', name: 'Share bars', words: 'horizontal 100% percent stacked' },
  { id: 'column', name: 'Columns', words: 'vertical grouped' },
  { id: 'column-stacked', name: 'Stacked columns', words: 'vertical total' },
  { id: 'column-share', name: 'Share columns', words: 'vertical 100% percent stacked' },
  { id: 'line', name: 'Lines', words: 'time trend' },
  { id: 'area', name: 'Area', words: 'time trend filled' },
  { id: 'area-stacked', name: 'Stacked area', words: 'time total' },
  { id: 'slope', name: 'Slope', words: 'before after change' },
  { id: 'dots', name: 'Dot range', words: 'dumbbell gap before after' },
  { id: 'scatter', name: 'Scatter', words: 'correlation points bubble' },
  { id: 'donut', name: 'Donut', words: 'pie parts whole' },
]

/** Types with a value axis that a target or average can be drawn on. */
export const hasLines = (t: ChartType) => t !== 'donut' && t !== 'slope' && !isShare(t)
export const canSplit = (t: ChartType) => t === 'bar' || t === 'column' || t === 'line' || t === 'area'
export const isBar = (t: ChartType) => t.startsWith('bar') || t.startsWith('column')
export const isFlat = (t: ChartType) => t.startsWith('bar') || t === 'dots'
export const isStacked = (t: ChartType) => t.endsWith('stacked') || t.endsWith('share')
export const isShare = (t: ChartType) => t.endsWith('share')
export const isLine = (t: ChartType) => t === 'line' || t.startsWith('area') || t === 'slope'
