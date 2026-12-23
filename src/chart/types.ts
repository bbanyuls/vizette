export type ChartType =
  | 'bar' | 'bar-stacked' | 'bar-share'
  | 'column' | 'column-stacked' | 'column-share'
  | 'line' | 'area' | 'area-stacked' | 'slope'
  | 'dots' | 'scatter' | 'donut'
  | 'bar-lollipop' | 'column-waterfall' | 'butterfly' | 'heatmap' | 'treemap' | 'waffle' | 'histogram' | 'bump'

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
  align: 'left' | 'center'
  /** A small image as a data URL, kept inside the chart so exports need nothing else. */
  logo: string
  /** Width divided by height. */
  logoRatio: number
  logoSize: number
  logoAt: 'bottom' | 'top'
}

export interface SeriesStyle {
  color?: string
  width?: number
  dash?: 'solid' | 'dashed' | 'dotted'
  hidden?: boolean
}

/** A reference line. `value` is a number as typed, or `average`. */
export interface RefLine { id: string; value: string; label: string }

/** A stretch of the label axis with a shade behind it, from one label to another. */
export interface Band { id: string; from: string; to: string; label: string }

/** Words on the sheet. Places are shares of its width and height. */
export interface Note {
  id: string; text: string; x: number; y: number
  /** Widest a line may be, as a share of the sheet. */
  wide: number
  align: 'left' | 'center' | 'right'
  /** Empty follows the text color of the theme. */
  color: string
  bold: boolean
  /** What an arrow from the note points at. */
  to: { x: number; y: number; bend: boolean } | null
}

/** A chart is a plain JSON document. Everything drawn comes from here. */
export interface Spec {
  id: string
  type: ChartType
  /** Name of the shelf it stands on in the library. Empty means none. */
  shelf: string
  /** When it was last changed, in milliseconds. Zero when it never was. */
  edited: number
  title: string
  description: string
  source: string
  alt: string
  /** First row is the header, first column holds the labels. */
  table: string[][]
  /** Which sign separates decimals in the table. */
  mark: 'auto' | '.' | ','
  /** Rows of the pasted table that did not fit. Zero once the user has said that is fine. */
  cut: number
  width: number
  height: number
  style: Style
  series: Record<string, SeriesStyle>
  /** Names kept in colour while the rest go grey. Empty means no emphasis. */
  highlight: string[]
  values: { axis: Tri; grid: boolean; title: string; min: string; max: string; ticks: number; scale: Scale; line: 'solid' | 'dashed' | 'dotted' }
  /** `spacing` places dates by when they happened, or evenly. A scatter has numbers here, so it can set the ends and the scale. */
  labels: { place: 'beside' | 'above'; min: string; max: string; scale: Scale; show: boolean; title: string; line: boolean; spacing: 'auto' | 'even'; dates: 'typed' | 'year' | 'month' | 'day' | 'full' }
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
    /** Where bar values stand. */
    place: 'outside' | 'inside'
    /** Bars below zero get the second colour. */
    split: boolean
    /** A dot where each line ends. */
    ends: boolean
    /** Write the value at every point of a line, not only the last. */
    all: boolean
    /** Name of the last bar of a waterfall. Empty leaves it out. */
    total: string
    /** Steps of a histogram. Zero chooses. */
    bins: number
    /** Shade each column of a heatmap on its own. */
    each: boolean
  }
  legend: 'auto' | 'direct' | 'top' | 'none'
  /** One small chart per series, all on the same scale. */
  panels: boolean
  /** Panels in a row. Zero chooses. */
  across: number
  /** Whether panels share one scale. */
  free: boolean
  notes: Note[]
  lines: RefLine[]
  bands: Band[]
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
  { id: 'bar-lollipop', name: 'Lollipop', words: 'horizontal dot ranking stick' },
  { id: 'butterfly', name: 'Back to back', words: 'butterfly population pyramid tornado mirrored two' },
  { id: 'column-waterfall', name: 'Waterfall', words: 'bridge running total profit change' },
  { id: 'bump', name: 'Ranking', words: 'bump rank position places time' },
  { id: 'heatmap', name: 'Heatmap', words: 'table matrix grid shaded color' },
  { id: 'histogram', name: 'Histogram', words: 'distribution frequency bins spread' },
  { id: 'treemap', name: 'Treemap', words: 'parts whole area rectangles' },
  { id: 'waffle', name: 'Waffle', words: 'parts whole squares hundred percent' },
]

/** Types with a value axis that a target or average can be drawn on. */
export const hasLines = (t: ChartType) => (isBar(t) && !isShare(t) && t !== 'column-waterfall') || (isLine(t) && t !== 'slope') || t === 'dots' || t === 'scatter'
/** Types with labels along the bottom that a shaded range can be drawn behind. */
export const hasBands = (t: ChartType) => (isLine(t) && t !== 'slope') || (t.startsWith('column') && t !== 'column-waterfall')
/** Types that divide one column of numbers into parts of a whole. */
export const isParts = (t: ChartType) => t === 'donut' || t === 'treemap' || t === 'waffle'
export const hasAxis = (t: ChartType) => !isParts(t) && t !== 'heatmap' && t !== 'bump'
/** Types that draw only the first column of numbers. */
export const isSingle = (t: ChartType) => isParts(t) || t === 'column-waterfall' || t === 'histogram'
/** Types whose rows can be put in order of size, and cut off after some. */
export const canSort = (t: ChartType) => (isBar(t) && t !== 'column-waterfall') || t === 'dots' || t === 'butterfly' || t === 'heatmap'
export const canSplit = (t: ChartType) => t === 'bar' || t === 'bar-lollipop' || t === 'column' || t === 'line' || t === 'area'
export const isBar = (t: ChartType) => t.startsWith('bar') || t.startsWith('column')
export const isFlat = (t: ChartType) => t.startsWith('bar') || t === 'dots'
export const isStacked = (t: ChartType) => t.endsWith('stacked') || t.endsWith('share')
export const isShare = (t: ChartType) => t.endsWith('share')
export const isLine = (t: ChartType) => t === 'line' || t.startsWith('area') || t === 'slope'
