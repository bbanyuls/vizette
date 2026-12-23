import { isTime, dataOf } from './data'
import { canLog } from './render'
import { FONTS } from './themes'
import { SIZE, TYPES, canSort, canSplit, hasAxis, isBar, isLine, isParts, isShare, isStacked, type ChartType, type Spec } from './types'

export type Control =
  | { kind: 'switch' }
  | { kind: 'text' | 'area'; placeholder?: string }
  | { kind: 'slider'; min: number; max: number; step?: number; unit?: string; zero?: string }
  | { kind: 'segment' | 'select'; options: { value: string; label: string }[] }
  | { kind: 'color' }
  | { kind: 'column' }

/** One entry per setting. The inspector and the search palette are both built from this list. */
export interface Setting {
  part: Part
  label: string
  path: string[]
  control: Control
  words?: string
  when?: (s: Spec) => boolean
  /** Heading this setting starts, inside a long panel. */
  group?: string
}

export const PARTS = {
  chart: 'Style', logo: 'Logo', title: 'Title', description: 'Description', marks: 'Marks', series: 'Series',
  values: 'Values axis', labels: 'Labels axis', format: 'Number format', legend: 'Legend', refs: 'Lines and ranges', notes: 'Notes', source: 'Source',
} as const
export type Part = keyof typeof PARTS

/** Scatters and histograms have numbers on both axes, so their names say which is which. */
export const partName = (s: Spec, p: Part): string => (s.type !== 'scatter' && s.type !== 'histogram' ? PARTS[p] : p === 'values' ? 'Vertical axis' : p === 'labels' ? 'Horizontal axis' : PARTS[p])

const opts = (...list: (string | [string, string])[]) =>
  list.map((o) => (typeof o === 'string' ? { value: o.toLowerCase(), label: o } : { value: o[0], label: o[1] }))
const tri = opts('Auto', 'On', 'Off')
const slider = (min: number, max: number, unit = '', step = 1): Control => ({ kind: 'slider', min, max, unit, step })
const linear = (s: Spec) => isLine(s.type)
const solid = (s: Spec) => isBar(s.type) && s.type !== 'bar-lollipop'
const ranged = (s: Spec) => (isBar(s.type) || linear(s) || s.type === 'dots' || s.type === 'scatter') && !isShare(s.type)

export const SETTINGS: Setting[] = [
  { part: 'chart', label: 'Font', path: ['style', 'font'], control: { kind: 'select', options: FONTS }, words: 'typeface', group: 'Text' },
  { part: 'chart', label: 'Text size', path: ['style', 'textSize'], control: slider(10, 48, 'px') },
  { part: 'chart', label: 'Width', path: ['width'], control: slider(...SIZE.width, 'px', 10), words: 'size', group: 'Sheet' },
  { part: 'chart', label: 'Height', path: ['height'], control: slider(...SIZE.height, 'px', 10), words: 'size' },
  { part: 'chart', label: 'Padding', path: ['style', 'padding'], control: slider(0, 160, 'px'), words: 'margin spacing' },
  { part: 'chart', label: 'Background', path: ['style', 'background'], control: { kind: 'color' }, group: 'Colors', words: 'color' },
  { part: 'chart', label: 'Text color', path: ['style', 'text'], control: { kind: 'color' } },
  { part: 'chart', label: 'Quiet text', path: ['style', 'muted'], control: { kind: 'color' }, words: 'axis color' },
  { part: 'chart', label: 'Gridlines', path: ['style', 'grid'], control: { kind: 'color' }, words: 'grid color' },

  { part: 'title', label: 'Title', path: ['title'], control: { kind: 'area', placeholder: 'Say what the chart shows' }, words: 'headline' },
  { part: 'logo', label: 'Height', path: ['style', 'logoSize'], control: slider(12, 200, 'px'), when: (s) => !!s.style.logo, words: 'size brand' },
  { part: 'logo', label: 'Place', path: ['style', 'logoAt'], control: { kind: 'segment', options: opts(['bottom', 'Bottom right'], ['top', 'Top right']) }, when: (s) => !!s.style.logo, words: 'position brand corner' },

  { part: 'title', label: 'Align', path: ['style', 'align'], control: { kind: 'segment', options: opts('Left', 'Center') }, words: 'title description position' },
  { part: 'title', label: 'Title size', path: ['style', 'titleSize'], control: slider(14, 120, 'px') },
  { part: 'title', label: 'Title weight', path: ['style', 'titleWeight'], control: { kind: 'segment', options: opts(['400', 'Regular'], ['600', 'Semibold'], ['700', 'Bold']) } },
  { part: 'description', label: 'Description', path: ['description'], control: { kind: 'area', placeholder: 'Units, dates, who was measured' }, words: 'subtitle' },

  { part: 'marks', label: 'Order', path: ['marks', 'sort'], control: { kind: 'segment', options: opts(['none', 'As typed'], ['desc', 'Largest'], ['asc', 'Smallest']) }, when: (s) => canSort(s.type) || s.type === 'donut', words: 'sort rank descending ascending' },
  { part: 'marks', label: 'Rows shown', path: ['marks', 'limit'], control: { kind: 'slider', min: 0, max: 50, zero: 'All' }, when: (s) => canSort(s.type), words: 'top limit first' },
  { part: 'marks', label: 'First place goes to', path: ['marks', 'sort'], control: { kind: 'segment', options: opts(['none', 'Largest'], ['asc', 'Smallest']) }, when: (s) => s.type === 'bump', words: 'order rank' },
  { part: 'marks', label: 'Steps', path: ['marks', 'bins'], control: { kind: 'slider', min: 0, max: 60, zero: 'Auto' }, when: (s) => s.type === 'histogram', words: 'bins width groups' },
  { part: 'marks', label: 'Shade each column on its own', path: ['marks', 'each'], control: { kind: 'switch' }, when: (s) => s.type === 'heatmap', words: 'scale color range' },
  { part: 'marks', label: 'Last bar', path: ['marks', 'total'], control: { kind: 'text', placeholder: 'No total' }, when: (s) => s.type === 'column-waterfall', words: 'total sum' },
  { part: 'marks', label: 'One panel per series', path: ['panels'], control: { kind: 'switch' }, when: (s) => canSplit(s.type) && dataOf(s).series.length > 1, words: 'small multiples split facet grid' },
  { part: 'marks', label: 'In a row', path: ['across'], control: { kind: 'slider', min: 0, max: 8, zero: 'Auto' }, when: (s) => s.panels && canSplit(s.type), words: 'panels columns small multiples' },
  { part: 'marks', label: 'Own scale for each panel', path: ['free'], control: { kind: 'switch' }, when: (s) => s.panels && canSplit(s.type), words: 'independent axis small multiples' },
  { part: 'marks', label: 'Size by', path: ['marks', 'size'], control: { kind: 'column' }, when: (s) => s.type === 'scatter', words: 'bubble radius' },
  { part: 'marks', label: 'Trend line', path: ['marks', 'trend'], control: { kind: 'switch' }, when: (s) => s.type === 'scatter', words: 'regression fit correlation' },
  { part: 'marks', label: 'Value labels', path: ['marks', 'numbers'], control: { kind: 'segment', options: tri }, when: (s) => s.type !== 'slope', words: 'numbers data labels' },
  { part: 'marks', label: 'At every point', path: ['marks', 'all'], control: { kind: 'switch' }, when: (s) => (s.type === 'line' || s.type === 'area') && s.marks.numbers === 'on' && dataOf(s).series.length > 1, words: 'value labels numbers all' },
  { part: 'marks', label: 'Numbers go', path: ['marks', 'place'], control: { kind: 'segment', options: opts(['outside', 'Beside bars'], ['inside', 'Inside bars']) }, when: (s) => solid(s) && !isStacked(s.type), words: 'value labels position' },
  { part: 'marks', label: 'Color below zero apart', path: ['marks', 'split'], control: { kind: 'switch' }, when: (s) => isBar(s.type) && !isStacked(s.type) && s.type !== 'column-waterfall' && dataOf(s).series.length === 1, words: 'negative loss red positive' },
  { part: 'marks', label: 'Thickness', path: ['marks', 'thickness'], control: slider(10, 100, '%'), when: (s) => solid(s) || s.type === 'butterfly', words: 'bar width gap' },
  { part: 'marks', label: 'Corner radius', path: ['marks', 'radius'], control: slider(0, 24, 'px'), when: (s) => solid(s) || isParts(s.type) || s.type === 'butterfly' || s.type === 'heatmap', words: 'rounded' },
  { part: 'marks', label: 'Line width', path: ['marks', 'line'], control: slider(1, 16, 'px', 0.5), when: (s) => (linear(s) && s.type !== 'area-stacked') || s.type === 'bump' || s.type === 'bar-lollipop', words: 'stroke' },
  { part: 'marks', label: 'Line shape', path: ['marks', 'curve'], control: { kind: 'segment', options: opts('Straight', 'Smooth', 'Step') }, when: (s) => linear(s) && s.type !== 'slope', words: 'curve interpolation' },
  { part: 'marks', label: 'Points', path: ['marks', 'points'], control: { kind: 'switch' }, when: (s) => s.type === 'line' || s.type === 'area', words: 'dots markers' },
  { part: 'marks', label: 'Dot at the end', path: ['marks', 'ends'], control: { kind: 'switch' }, when: (s) => s.type === 'line' || s.type === 'area', words: 'last point marker' },
  { part: 'marks', label: 'Fill strength', path: ['marks', 'fill'], control: slider(0, 100, '%'), when: (s) => s.type === 'area', words: 'opacity' },
  { part: 'marks', label: 'Dot size', path: ['marks', 'dot'], control: slider(3, 40, 'px'), when: (s) => s.type === 'dots' || s.type === 'scatter' || s.type === 'bar-lollipop' },
  { part: 'marks', label: 'Hole size', path: ['marks', 'hole'], control: slider(0, 85, '%'), when: (s) => s.type === 'donut', words: 'pie' },

  { part: 'values', label: 'Show axis', path: ['values', 'axis'], control: { kind: 'segment', options: tri }, when: (s) => hasAxis(s.type), words: 'x y axis hide' },
  { part: 'values', label: 'Gridlines', path: ['values', 'grid'], control: { kind: 'switch' }, when: (s) => hasAxis(s.type) },
  { part: 'values', label: 'Grid style', path: ['values', 'line'], control: { kind: 'segment', options: opts('Solid', 'Dashed', 'Dotted') }, when: (s) => hasAxis(s.type) && s.values.grid, words: 'gridlines dash' },
  { part: 'values', label: 'Axis title', path: ['values', 'title'], control: { kind: 'text', placeholder: 'None' }, when: (s) => hasAxis(s.type) && s.type !== 'slope' && s.type !== 'butterfly' },
  { part: 'values', label: 'Start at', path: ['values', 'min'], control: { kind: 'text', placeholder: 'Auto' }, when: ranged, words: 'minimum range zero' },
  { part: 'values', label: 'End at', path: ['values', 'max'], control: { kind: 'text', placeholder: 'Auto' }, when: ranged, words: 'maximum range' },
  { part: 'values', label: 'Scale', path: ['values', 'scale'], control: { kind: 'segment', options: opts(['linear', 'Even'], ['log', 'Powers of ten']) }, when: (s) => canLog(s.type), words: 'log logarithmic linear' },
  { part: 'values', label: 'Steps', path: ['values', 'ticks'], control: slider(2, 12), when: (s) => hasAxis(s.type), words: 'ticks' },

  { part: 'labels', label: 'Show labels', path: ['labels', 'show'], control: { kind: 'switch' }, when: (s) => !isParts(s.type), words: 'categories x y axis hide' },
  { part: 'labels', label: 'Names go', path: ['labels', 'place'], control: { kind: 'segment', options: opts(['beside', 'Beside bars'], ['above', 'Above bars']) }, when: (s) => s.type.startsWith('bar') && !s.panels, words: 'position over categories' },
  { part: 'labels', label: 'Start at', path: ['labels', 'min'], control: { kind: 'text', placeholder: 'Auto' }, when: (s) => s.type === 'scatter', words: 'minimum range zero x' },
  { part: 'labels', label: 'End at', path: ['labels', 'max'], control: { kind: 'text', placeholder: 'Auto' }, when: (s) => s.type === 'scatter', words: 'maximum range x' },
  { part: 'labels', label: 'Scale', path: ['labels', 'scale'], control: { kind: 'segment', options: opts(['linear', 'Even'], ['log', 'Powers of ten']) }, when: (s) => s.type === 'scatter', words: 'log logarithmic linear x' },
  { part: 'labels', label: 'Baseline', path: ['labels', 'line'], control: { kind: 'switch' }, when: (s) => isBar(s.type) || (linear(s) && s.type !== 'slope'), words: 'zero line' },
  { part: 'labels', label: 'Dates', path: ['labels', 'spacing'], control: { kind: 'segment', options: opts(['auto', 'To scale'], ['even', 'Evenly spaced']) }, when: (s) => linear(s) && s.type !== 'slope' && isTime(dataOf(s).cats), words: 'time scale spacing gaps' },
  { part: 'labels', label: 'Date style', path: ['labels', 'dates'], control: { kind: 'select', options: opts(['typed', 'Auto'], ['year', '2025'], ['month', 'Mar 2025'], ['day', '9 Mar'], ['full', '9 Mar 2025']) }, when: (s) => (isBar(s.type) || linear(s)) && isTime(dataOf(s).cats), words: 'write date format month year' },
  { part: 'labels', label: 'Axis title', path: ['labels', 'title'], control: { kind: 'text', placeholder: 'None' }, when: (s) => hasAxis(s.type) && s.type !== 'butterfly' },

  { part: 'format', label: 'Style', path: ['format', 'locale'], control: { kind: 'select', options: opts(['en-US', '1,234.5'], ['es-ES', '1.234,5'], ['fr-FR', '1 234,5'], ['de-CH', '1’234.5']) }, words: 'locale thousands separator comma' },
  { part: 'format', label: 'Decimals', path: ['format', 'decimals'], control: { kind: 'segment', options: opts('Auto', '0', '1', '2') }, words: 'decimal places round' },
  { part: 'format', label: 'Before', path: ['format', 'prefix'], control: { kind: 'text', placeholder: '€' }, words: 'prefix currency' },
  { part: 'format', label: 'After', path: ['format', 'suffix'], control: { kind: 'text', placeholder: '%' }, words: 'suffix unit percent' },
  { part: 'format', label: 'Shorten large numbers', path: ['format', 'compact'], control: { kind: 'switch' }, words: 'compact 1.2K million' },

  { part: 'legend', label: 'Placement', path: ['legend'], control: { kind: 'segment', options: opts('Auto', 'Top', 'None') }, when: (s) => !isLine(s.type) && !['butterfly', 'histogram', 'column-waterfall', 'scatter'].includes(s.type), words: 'key' },
  { part: 'legend', label: 'Placement', path: ['legend'], control: { kind: 'segment', options: opts('Auto', ['direct', 'On lines'], 'Top', 'None') }, when: linear, words: 'key direct labels' },

  { part: 'source', label: 'Source', path: ['source'], control: { kind: 'text', placeholder: 'Where the data comes from' }, words: 'credit' },
  { part: 'source', label: 'Alt text', path: ['alt'], control: { kind: 'area', placeholder: 'Describe the takeaway for people who cannot see the chart' }, words: 'accessibility screen reader' },
]

export const settingId = (x: Setting) => x.part + '.' + x.path.join('.')
/** What search knows a setting by: related words and the names of its choices. */
export const wordsOf = (x: Setting) => [...(x.words?.split(' ') ?? []), ...('options' in x.control ? x.control.options.map((o) => o.label) : [])]
export const activeSettings = (s: Spec) => SETTINGS.filter((x) => !x.when || x.when(s))

export const getAt = (o: unknown, path: string[]): unknown =>
  path.reduce<any>((v, k) => v?.[k], o)

export function setAt<T>(o: T, [k, ...rest]: string[], value: unknown): T {
  const src = (o ?? {}) as any
  return { ...src, [k]: rest.length ? setAt(src[k], rest, value) : value }
}

/** The chart types a setting is for, so search can say so when the current one does not have it. */
export function worksWith(x: Setting, s: Spec): string[] {
  return TYPES.filter((t) => !x.when || x.when({ ...s, type: t.id as ChartType, panels: true })).map((t) => t.name)
}
