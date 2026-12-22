import type { Base } from './places'

export type ChartType =
  | 'region-map' | 'symbol-map' | 'locator-map' | 'route-map'
  | 'bar' | 'bar-stacked' | 'bar-share'
  | 'column' | 'column-stacked' | 'column-share'
  | 'line' | 'area' | 'area-stacked' | 'slope'
  | 'dots' | 'scatter' | 'donut'
  | 'bar-lollipop' | 'column-waterfall' | 'butterfly' | 'heatmap' | 'treemap' | 'waffle' | 'histogram' | 'bump'
  | 'strip' | 'calendar' | 'table'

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

export const WINDOWS = [3, 7, 14, 30]

export interface SeriesStyle {
  moving?: number
  color?: string
  width?: number
  columns?: boolean
  dash?: 'solid' | 'dashed' | 'dotted'
  hidden?: boolean
  /** How a table shows this column. */
  show?: 'number' | 'bar' | 'shade'
  /** How a map marks this place, or the places with this word. */
  marker?: Marker
}

/** A column worked out from others. It is written into the table under `name` and kept up when the table changes. */
export interface Calc { name: string; kind: 'change' | 'growth' | 'index' | 'running' | 'share' | 'part' | 'rank' | 'minus' | 'versus' | 'of' | 'per'; of: string; by: string; per: number }

/** A reference line. `value` is a number as typed, or `average`. */
/** `of` is the column an average is about, empty for all of them. */
export interface RefLine { id: string; value: string; label: string; of?: string }

/** A mark on every bar, read from another column: a line at one value, or the stretch between two. */
export interface Overlay { id: string; column: string; to: string; look: 'shade' | 'error'; label: string; color: string }

/** The space between two lines. An empty `to` is zero. `below` colors the parts where the first is lower, empty for no difference. */
export interface Fill { id: string; from: string; to: string; label: string; color: string; below: string; strength: number }

/** A look for a phrase, wherever it stands in the title, the description and the notes. `mark` puts the color behind it. */
export interface Word { text: string; color: string; bold: boolean; mark: boolean }

/** A point of a line that says its value, or something else. */
export interface Point { row: string; col: string; text: string }

/** Marks for a place on a map. Drawings stand in a pin. */
export const MARKERS = ['pin', 'dot', 'ring', 'square', 'diamond', 'star', 'number', 'plane', 'train', 'ship', 'home', 'factory', 'tree', 'fire', 'power', 'flag', 'hospital', 'school', 'camera', 'tent', 'monument', 'warning', 'food'] as const
export type Marker = (typeof MARKERS)[number]

export type Shape = 'circle' | 'square' | 'diamond' | 'triangle'

/** A stretch of the label axis with a shade behind it, from one label to another. Without an end it is a moment, drawn as a line. */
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
  /** The value it is tied to. `to` keeps where that value was, so the note moves along when the value does. */
  on: { row: string; col: string } | null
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
  feed?: { url: string; updated: number }
  source: string
  alt: string
  /** First row is the header, first column holds the labels. */
  table: string[][]
  calcs: Calc[]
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
  values: { axis: Tri; grid: boolean; title: string; min: string; max: string; ticks: number; scale: Scale; line: 'solid' | 'dashed' | 'dotted'; /** Numbers to mark, as typed. Empty chooses. */ at: string }
  /** `spacing` places dates by when they happened, or evenly. A scatter has numbers here, so it can set the ends and the scale. */
  labels: { place: 'beside' | 'above'; min: string; max: string; scale: Scale; show: boolean; title: string; line: boolean; spacing: 'auto' | 'even'; dates: 'typed' | 'year' | 'month' | 'day' | 'full'; grid: boolean; edge: 'left' | 'right'; /** Flags before the names of countries. */ flags: boolean }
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
    /** The fill of an area fades out towards zero. */
    fade: boolean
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
    /** Write the highest and lowest value of each line. */
    peaks: boolean
    /** Write the value at every point of a line, not only the last. */
    all: boolean
    /** Name of the last bar of a waterfall. Empty leaves it out. */
    total: string
    /** Rows of a waterfall that sum the ones above them stand on zero. */
    sums: boolean
    /** Steps of a histogram. Zero chooses. */
    bins: number
    /** Shade each column of a heatmap on its own. */
    each: boolean
    /** Column of words that puts rows under headings. */
    group: string
    /** Column of words that colors rows. */
    tint: string
    /** A line between rows. */
    rules: boolean
    /** A pale bar behind each bar, as long as the axis. */
    track: boolean
    /** Dot ranges point from the first column to the last. */
    arrow: boolean
    /** Dot ranges end in a column with the difference between the first and last value. */
    gap: boolean
    gapName: string
    /** Row where the numbers stop being measured. Lines are dashed from there. */
    forecast: string
    /** Lines run on across missing values. */
    join: boolean
    /** A dot spread marks the middle value of each row. */
    middle: boolean
    /** A table ends in a small line across its columns. */
    spark: boolean
    /** Scatter dots are joined in the order of the table. */
    path: boolean
    symbol: Shape
    hollow: boolean
    /** How solid scatter dots are, in percent. */
    solid: number
  }
  legend: 'auto' | 'direct' | 'top' | 'none'
  /** What a mark says when the pointer rests on it. In `text`, a column name between braces stands for its value. */
  tip: { show: 'auto' | 'own' | 'none'; text: string; /** More columns to list. */ with: string[]; /** A small line of the row's numbers. */ trend: boolean }
  /** Published pages follow the reader's dark mode. */
  dark: boolean
  map: {
    base: Base
    /** Column to show. Empty takes the first. */
    value: string
    /** Empty takes the first color of the theme. */
    color: string
    /** Colors in this many steps. Zero blends them. */
    steps: number
    /** Every step holds the same number of places. */
    even: boolean
    names: 'auto' | 'off' | 'names' | 'numbers' | 'both'
    /** What to zoom to: empty chooses, `all`, `data`, or the name of a place. */
    focus: string
    /** What the key calls places without a value. Empty leaves them out. */
    missing: string
    /** Cities somebody has said stand in the right country, separated by bars. */
    sure: string
    /** Readers of a published page can zoom in and move the map. */
    zoom: boolean
    marker: Marker
    /** Column with the place each route goes to. Empty chooses. */
    to: string
    /** How far routes bow, in percent of their length. */
    bend: number
    /** Faint names of the places around. */
    around: boolean
    /** A small globe in a corner that shows where the map is. */
    globe: 'off' | 'left' | 'right'
    /** A bar over the map that adds up the words: how many places each has, or their share of the numbers. */
    tally: 'off' | 'places' | 'total'
  }
  /** The title as it was taken from the data, and the type it was said about. While the title still says this, the app can tell when it stops being true. */
  claim?: { text: string; type: ChartType }
  /** Nobody has said yet whether 12.450 is a decimal, although a calculation needed an answer. */
  unsure?: true
  /** One small chart per series, all on the same scale. */
  panels: boolean
  /** Panels in a row. Zero chooses. */
  across: number
  /** Whether panels share one scale. */
  free: boolean
  notes: Note[]
  words: Word[]
  points: Point[]
  lines: RefLine[]
  bands: Band[]
  overlays: Overlay[]
  fills: Fill[]
}

/** The types by what they are for, as the picker shows them. */
export const KINDS: [string, ChartType[]][] = [
  ['Compare', ['bar', 'column', 'bar-lollipop', 'dots', 'butterfly', 'table']],
  ['Over time', ['line', 'area', 'slope', 'bump', 'column-waterfall', 'calendar']],
  ['Parts of a whole', ['bar-stacked', 'column-stacked', 'area-stacked', 'bar-share', 'column-share', 'donut', 'treemap', 'waffle']],
  ['Maps', ['region-map', 'symbol-map', 'locator-map', 'route-map']],
  ['Spread and patterns', ['scatter', 'strip', 'histogram', 'heatmap']],
]

export const TYPES: { id: ChartType; name: string; words: string }[] = [
  { id: 'region-map', name: 'Region map', words: 'choropleth geography countries states' },
  { id: 'symbol-map', name: 'Symbol map', words: 'bubble circle geography countries states' },
  { id: 'locator-map', name: 'Locator map', words: 'marker pin city place where geography' },
  { id: 'route-map', name: 'Route map', words: 'connection flow arc line flight origin destination geography' },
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
  { id: 'strip', name: 'Dot spread', words: 'strip beeswarm distribution every value median jitter' },
  { id: 'calendar', name: 'Calendar', words: 'days heatmap daily weeks year date' },
  { id: 'table', name: 'Table', words: 'rows columns numbers bars sparkline trend list' },
  { id: 'treemap', name: 'Treemap', words: 'parts whole area rectangles' },
  { id: 'waffle', name: 'Waffle', words: 'parts whole squares hundred percent' },
]

/** Types with a value axis that a target or average can be drawn on. */
export const hasLines = (t: ChartType) => (isBar(t) && !isShare(t) && t !== 'column-waterfall') || (isLine(t) && t !== 'slope') || t === 'dots' || t === 'scatter'
/** Types with labels along the bottom that a shaded range can be drawn behind. */
export const hasBands = (t: ChartType) => (isLine(t) && t !== 'slope') || (t.startsWith('column') && t !== 'column-waterfall')
/** Types that divide one column of numbers into parts of a whole. */
export const isParts = (t: ChartType) => t === 'donut' || t === 'treemap' || t === 'waffle'
export const isMap = (t: ChartType) => t.endsWith('-map')
export const hasAxis = (t: ChartType) => !isMap(t) && !isParts(t) && t !== 'heatmap' && t !== 'bump' && t !== 'calendar' && t !== 'table'
/** Types that draw only the first column of numbers. */
export const isSingle = (t: ChartType) => isMap(t) || isParts(t) || t === 'column-waterfall' || t === 'histogram' || t === 'calendar'
/** Types whose rows can be put in order of size, and cut off after some. */
export const canSort = (t: ChartType) => (isBar(t) && t !== 'column-waterfall') || t === 'dots' || t === 'butterfly' || t === 'heatmap' || t === 'table'
export const canSplit = (t: ChartType) => t === 'bar' || t === 'bar-lollipop' || t === 'column' || t === 'line' || t === 'area' || t === 'region-map'
export const isBar = (t: ChartType) => t.startsWith('bar') || t.startsWith('column')
export const isFlat = (t: ChartType) => t.startsWith('bar') || t === 'dots'
export const isStacked = (t: ChartType) => t.endsWith('stacked') || t.endsWith('share')
export const isShare = (t: ChartType) => t.endsWith('share')
export const isLine = (t: ChartType) => t === 'line' || t.startsWith('area') || t === 'slope'
/** Types whose bars can carry marks from another column. */
export const hasOverlays = (t: ChartType) => isBar(t) && !isShare(t) && t !== 'column-waterfall'
/** Types with points that can be labelled one by one. */
export const hasPoints = (t: ChartType) => t === 'line' || t === 'area'
/** Types with lines that can be filled between. */
export const hasFills = (t: ChartType) => t === 'line' || t === 'area'
/** Types that give every row a color, so a column of words can choose it. */
export const hasTint = (t: ChartType) => t === 'scatter' || t === 'strip' || isMap(t) || (isBar(t) && !isStacked(t) && t !== 'column-waterfall')
