import { inOrder, isTime, dataOf, wordColumns } from './data'
import { canLog, tinted } from './render'
import { hasFlag } from './flags'
import { canTrend } from './told'
import { FONTS } from './themes'
import { sidesOf } from './maps'
import { isMap, MARKERS, SIZE, type Marker, TYPES, canSort, canSplit, hasAxis, hasTint, isBar, isFlat, isLine, isParts, isShare, isStacked, type ChartType, type Spec } from './types'

export type Control =
  | { kind: 'switch' | 'map' | 'area-of-map' }
  | { kind: 'text' | 'area'; placeholder?: string }
  | { kind: 'slider'; min: number; max: number; step?: number; unit?: string; zero?: string }
  | { kind: 'segment' | 'select'; options: { value: string; label: string }[] }
  | { kind: 'color' }
  | { kind: 'column' | 'words' | 'row'; none: string }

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

/** What the marks are called. */
export const MARKER: Record<Marker, string> = { pin: 'Pin', dot: 'Dot', ring: 'Ring', square: 'Square', diamond: 'Diamond', star: 'Star', number: 'Number', plane: 'Plane', train: 'Train', ship: 'Ship', home: 'Home', factory: 'Factory', tree: 'Tree', fire: 'Fire', power: 'Power', flag: 'Flag', hospital: 'Hospital', school: 'School', camera: 'Camera', tent: 'Tent', monument: 'Monument', warning: 'Warning', food: 'Food' }

export const PARTS = {
  chart: 'Style', logo: 'Logo', title: 'Title', description: 'Description', marks: 'Marks', series: 'Series',
  values: 'Values axis', labels: 'Labels axis', format: 'Number format', legend: 'Legend', refs: 'Lines and ranges', notes: 'Notes', tip: 'Tooltips', source: 'Source', size: 'Size',
} as const
export type Part = keyof typeof PARTS

export function partName(s: Spec, p: Part): string {
  const t = s.type
  if (p === 'marks' && isMap(t)) return 'Map settings'
  if (p === 'chart') return 'Fonts and colors'
  if (p === 'series') return t === 'table' ? 'Column styles' : isLine(t) ? 'Series and colors' : 'Colors and emphasis'
  if (p === 'marks') {
    if (isLine(t)) return t.startsWith('area') ? 'Lines and fills' : 'Lines and points'
    if (t.startsWith('bar')) return 'Bars and labels'
    if (t.startsWith('column')) return 'Columns and labels'
    if (t === 'scatter' || t === 'strip' || t === 'dots') return 'Dots and labels'
    return nameForOptions[t] ?? 'Display options'
  }
  if (p === 'labels' && (!hasAxis(t) || t === 'strip' || t === 'butterfly')) return 'Category labels'
  if (p === 'values' || p === 'labels') {
    const horizontal = isFlat(t) || t === 'strip' || t === 'butterfly'
    return (p === 'values') === horizontal ? 'Horizontal axis' : 'Vertical axis'
  }
  return PARTS[p]
}

const nameForOptions: Partial<Record<ChartType, string>> = {
  donut: 'Slices and labels', histogram: 'Bins and labels', table: 'Rows and trends',
  heatmap: 'Cell shading', bump: 'Ranking', butterfly: 'Bars and labels',
}

const opts = (...list: (string | [string, string])[]) =>
  list.map((o) => (typeof o === 'string' ? { value: o.toLowerCase(), label: o } : { value: o[0], label: o[1] }))
const tri = opts('Auto', 'On', 'Off')
const slider = (min: number, max: number, unit = '', step = 1): Control => ({ kind: 'slider', min, max, unit, step })
const linear = (s: Spec) => isLine(s.type)
const solid = (s: Spec) => isBar(s.type) && s.type !== 'bar-lollipop'
const worded = (s: Spec) => wordColumns(s).length > 0
const dotted = (s: Spec) => s.type === 'scatter' || s.type === 'dots' || ((s.type === 'line' || s.type === 'area') && (s.marks.points || s.marks.ends))
const ranged = (s: Spec) => (isBar(s.type) || linear(s) || s.type === 'dots' || s.type === 'scatter' || s.type === 'strip') && !isShare(s.type)

export const SETTINGS: Setting[] = [
  { part: 'marks', label: 'Base map', path: ['map', 'base'], control: { kind: 'map' }, when: s => isMap(s.type), words: 'countries regions geography continent europe africa asia america spain states provinces municipalities own file geojson topojson' },
  { part: 'marks', label: 'Zoom to', path: ['map', 'focus'], control: { kind: 'area-of-map' }, when: (s) => isMap(s.type), words: 'focus crop area region country province' },
  { part: 'marks', label: 'Show values from', path: ['map', 'value'], control: { kind: 'column', none: 'First numeric column' }, when: s => isMap(s.type) && dataOf(s).series.length > 1 },
  { part: 'marks', label: 'Goes to', path: ['map', 'to'], control: { kind: 'words', none: 'Auto' }, when: (s) => s.type === 'route-map' && wordColumns(s).length > 1, words: 'destination end route column' },
  { part: 'marks', label: 'Marker', path: ['map', 'marker'], control: { kind: 'select', options: MARKERS.map((m) => ({ value: m, label: MARKER[m] })) }, when: (s) => s.type === 'locator-map', words: 'pin icon symbol shape' },
  { part: 'marks', label: 'Curve', path: ['map', 'bend'], control: { kind: 'slider', min: 0, max: 60, unit: '%', zero: 'Straight' }, when: (s) => s.type === 'route-map', words: 'arc bend bow straight' },
  { part: 'marks', label: 'Map color', path: ['map', 'color'], control: { kind: 'color' }, when: (s) => isMap(s.type) && !s.marks.tint },
  { part: 'marks', label: 'Color steps', path: ['map', 'steps'], control: { kind: 'slider', min: 0, max: 8, step: 1, unit: '', zero: 'Blend' }, when: (s) => s.type === 'region-map' && !s.marks.tint, words: 'classes bins buckets choropleth scale legend' },
  { part: 'marks', label: 'Same number of places in each step', path: ['map', 'even'], control: { kind: 'switch' }, when: (s) => s.type === 'region-map' && !s.marks.tint && s.map.steps > 1, words: 'quantiles classes' },
  { part: 'marks', label: 'Labels', path: ['map', 'names'], control: { kind: 'select', options: opts('Auto', ['off', 'None'], 'Names', 'Numbers', ['both', 'Names and numbers']) }, when: (s) => isMap(s.type), words: 'names values places' },
  { part: 'marks', label: 'Places without data', path: ['map', 'missing'], control: { kind: 'text', placeholder: 'Not in the key' }, when: (s) => s.type === 'region-map', words: 'no data missing legend key empty' },
  { part: 'marks', label: 'Name the places around', path: ['map', 'around'], control: { kind: 'switch' }, when: (s) => s.type === 'locator-map' || s.type === 'route-map', words: 'countries regions context labels' },
  { part: 'marks', label: 'Small globe', path: ['map', 'globe'], control: { kind: 'segment', options: opts(['off', 'None'], 'Left', 'Right') }, when: (s) => isMap(s.type), words: 'inset overview locator context world where' },
  { part: 'marks', label: 'Add up the words', path: ['map', 'tally'], control: { kind: 'select', options: opts(['off', 'No'], ['places', 'Number of places'], ['total', 'Total of the numbers']) }, when: (s) => isMap(s.type) && !!tinted(s), words: 'election result seats votes count legend bar majority' },
  { part: 'marks', label: 'Circle size', path: ['marks', 'dot'], control: slider(3, 12), when: s => s.type === 'symbol-map' },
  { part: 'marks', label: 'Marker size', path: ['marks', 'dot'], control: slider(3, 16), when: (s) => s.type === 'locator-map' },
  { part: 'chart', label: 'Font', path: ['style', 'font'], control: { kind: 'select', options: FONTS }, words: 'typeface', group: 'Text' },
  { part: 'chart', label: 'Text size', path: ['style', 'textSize'], control: slider(10, 48, 'px') },
  { part: 'size', label: 'Width', path: ['width'], control: slider(...SIZE.width, 'px', 10), words: 'size sheet pixels custom' },
  { part: 'size', label: 'Height', path: ['height'], control: slider(...SIZE.height, 'px', 10), words: 'size sheet pixels custom' },
  { part: 'chart', label: 'Padding', path: ['style', 'padding'], control: slider(0, 160, 'px'), words: 'margin spacing', group: 'Sheet' },
  { part: 'chart', label: 'Background', path: ['style', 'background'], control: { kind: 'color' }, group: 'Colors', words: 'color' },
  { part: 'chart', label: 'Text color', path: ['style', 'text'], control: { kind: 'color' } },
  { part: 'chart', label: 'Quiet text', path: ['style', 'muted'], control: { kind: 'color' }, words: 'axis color' },
  { part: 'chart', label: 'Color of gridlines', path: ['style', 'grid'], control: { kind: 'color' }, words: 'grid color' },

  { part: 'title', label: 'Title', path: ['title'], control: { kind: 'area', placeholder: 'Say what the chart shows' }, words: 'headline' },
  { part: 'logo', label: 'Height', path: ['style', 'logoSize'], control: slider(12, 200, 'px'), when: (s) => !!s.style.logo, words: 'size brand' },
  { part: 'logo', label: 'Place', path: ['style', 'logoAt'], control: { kind: 'segment', options: opts(['bottom', 'Bottom right'], ['top', 'Top right']) }, when: (s) => !!s.style.logo, words: 'position brand corner' },

  { part: 'title', label: 'Align', path: ['style', 'align'], control: { kind: 'segment', options: opts('Left', 'Center') }, words: 'title description position' },
  { part: 'title', label: 'Title size', path: ['style', 'titleSize'], control: slider(14, 120, 'px') },
  { part: 'title', label: 'Title weight', path: ['style', 'titleWeight'], control: { kind: 'segment', options: opts(['400', 'Regular'], ['600', 'Semibold'], ['700', 'Bold']) } },
  { part: 'description', label: 'Description', path: ['description'], control: { kind: 'area', placeholder: 'Units, dates, who was measured' }, words: 'subtitle' },

  { part: 'marks', label: 'Order', path: ['marks', 'sort'], control: { kind: 'segment', options: opts(['none', 'As typed'], ['desc', 'Largest'], ['asc', 'Smallest']) }, when: (s) => canSort(s.type) || s.type === 'donut', words: 'sort rank descending ascending' },
  { part: 'marks', label: 'Rows shown', path: ['marks', 'limit'], control: { kind: 'slider', min: 0, max: 50, zero: 'All' }, when: (s) => canSort(s.type), words: 'top limit first' },
  { part: 'marks', label: 'Group rows by', path: ['marks', 'group'], control: { kind: 'words', none: 'No groups' }, when: (s) => (s.type === 'strip' || (isFlat(s.type) && !s.panels)) && worded(s), words: 'headings sections category column' },
  { part: 'marks', label: 'Color by', path: ['marks', 'tint'], control: { kind: 'words', none: 'One color' }, when: (s) => hasTint(s.type) && worded(s) && (s.type === 'scatter' || s.type === 'strip' || dataOf(s).series.length - s.overlays.length <= 1), words: 'category column colour region kind' },
  { part: 'marks', label: 'First place goes to', path: ['marks', 'sort'], control: { kind: 'segment', options: opts(['none', 'Largest'], ['asc', 'Smallest']) }, when: (s) => s.type === 'bump', words: 'order rank' },
  { part: 'marks', label: 'Steps', path: ['marks', 'bins'], control: { kind: 'slider', min: 0, max: 60, zero: 'Auto' }, when: (s) => s.type === 'histogram', words: 'bins width groups' },
  { part: 'marks', label: 'Shade each column on its own', path: ['marks', 'each'], control: { kind: 'switch' }, when: (s) => s.type === 'heatmap' || (s.type === 'table' && dataOf(s).series.some((x) => s.series[x.name]?.show === 'shade')), words: 'scale color range' },
  { part: 'marks', label: 'Totals from zero', path: ['marks', 'sums'], control: { kind: 'switch' }, when: (s) => s.type === 'column-waterfall', words: 'subtotal closing balance gross profit sum' },
  { part: 'marks', label: 'Last bar', path: ['marks', 'total'], control: { kind: 'text', placeholder: 'No total' }, when: (s) => s.type === 'column-waterfall', words: 'total sum' },
  { part: 'marks', label: 'One panel per series', path: ['panels'], control: { kind: 'switch' }, when: (s) => canSplit(s.type) && !isMap(s.type) && dataOf(s).series.length > 1, words: 'small multiples split facet grid' },
  { part: 'marks', label: 'Maps side by side', path: ['panels'], control: { kind: 'switch' }, when: (s) => sidesOf(s).names.length > 1, words: 'compare small multiples panels before after' },
  { part: 'marks', label: 'In a row', path: ['across'], control: { kind: 'slider', min: 0, max: 8, zero: 'Auto' }, when: (s) => s.panels && canSplit(s.type) && (!isMap(s.type) || sidesOf(s).names.length > 1), words: 'panels columns small multiples' },
  { part: 'marks', label: 'Own scale for each panel', path: ['free'], control: { kind: 'switch' }, when: (s) => s.panels && canSplit(s.type) && (!isMap(s.type) || (!sidesOf(s).words && sidesOf(s).names.length > 1)), words: 'independent axis small multiples' },
  { part: 'marks', label: 'Size by', path: ['marks', 'size'], control: { kind: 'column', none: 'Same size' }, when: (s) => s.type === 'scatter', words: 'bubble radius' },
  { part: 'marks', label: 'Trend line', path: ['marks', 'trend'], control: { kind: 'switch' }, when: (s) => s.type === 'scatter', words: 'regression fit correlation' },
  { part: 'marks', label: 'Mark the median', path: ['marks', 'middle'], control: { kind: 'switch' }, when: (s) => s.type === 'strip', words: 'middle average' },
  { part: 'marks', label: 'Small line of all columns', path: ['marks', 'spark'], control: { kind: 'switch' }, when: (s) => s.type === 'table' && inOrder(dataOf(s).series.map((x) => x.name)), words: 'sparkline trend tiny chart' },
  { part: 'marks', label: 'Join dots in table order', path: ['marks', 'path'], control: { kind: 'switch' }, when: (s) => s.type === 'scatter', words: 'connected scatter path line time' },
  { part: 'marks', label: 'Arrows', path: ['marks', 'arrow'], control: { kind: 'switch' }, when: (s) => s.type === 'route-map' || (s.type === 'dots' && dataOf(s).series.length > 1), words: 'arrow plot direction change before after' },
  { part: 'marks', label: 'Column with the difference', path: ['marks', 'gap'], control: { kind: 'switch' }, when: (s) => s.type === 'dots' && dataOf(s).series.length > 1, words: 'gap change delta plus minus' },
  { part: 'marks', label: 'Its heading', path: ['marks', 'gapName'], control: { kind: 'text', placeholder: 'None' }, when: (s) => s.type === 'dots' && s.marks.gap && dataOf(s).series.length > 1, words: 'difference title' },
  { part: 'marks', label: 'Value labels', path: ['marks', 'numbers'], control: { kind: 'segment', options: tri }, when: (s) => !isMap(s.type) && !['slope', 'strip', 'table'].includes(s.type), words: 'numbers data labels' },
  { part: 'marks', label: 'At every point', path: ['marks', 'all'], control: { kind: 'switch' }, when: (s) => (s.type === 'line' || s.type === 'area') && s.marks.numbers === 'on' && dataOf(s).series.length > 1, words: 'value labels numbers all' },
  { part: 'marks', label: 'Numbers go', path: ['marks', 'place'], control: { kind: 'segment', options: opts(['outside', 'Beside bars'], ['inside', 'Inside bars']) }, when: (s) => solid(s) && !isStacked(s.type), words: 'value labels position' },
  { part: 'marks', label: 'Color below zero apart', path: ['marks', 'split'], control: { kind: 'switch' }, when: (s) => isBar(s.type) && !isStacked(s.type) && s.type !== 'column-waterfall' && dataOf(s).series.length === 1, words: 'negative loss red positive' },
  { part: 'marks', label: 'Thickness', path: ['marks', 'thickness'], control: slider(10, 100, '%'), when: (s) => solid(s) || s.type === 'butterfly', words: 'bar width gap' },
  { part: 'marks', label: 'Pale bar behind', path: ['marks', 'track'], control: { kind: 'switch' }, when: (s) => (solid(s) && s.type !== 'column-waterfall') || s.type === 'table', words: 'background track grey full length' },
  { part: 'marks', label: 'Lines between rows', path: ['marks', 'rules'], control: { kind: 'switch' }, when: (s) => isFlat(s.type) && !s.panels, words: 'separators dividers' },
  { part: 'marks', label: 'Corner radius', path: ['marks', 'radius'], control: slider(0, 24, 'px'), when: (s) => solid(s) || isParts(s.type) || s.type === 'butterfly' || ['heatmap', 'calendar', 'table'].includes(s.type), words: 'rounded' },
  { part: 'marks', label: 'Line width', path: ['marks', 'line'], control: slider(1, 16, 'px', 0.5), when: (s) => (linear(s) && s.type !== 'area-stacked') || s.type === 'bump' || s.type === 'bar-lollipop' || s.type === 'route-map', words: 'stroke' },
  { part: 'marks', label: 'Line shape', path: ['marks', 'curve'], control: { kind: 'segment', options: opts('Straight', 'Smooth', 'Step') }, when: (s) => linear(s) && s.type !== 'slope', words: 'curve interpolation' },
  { part: 'marks', label: 'Points', path: ['marks', 'points'], control: { kind: 'switch' }, when: (s) => s.type === 'line' || s.type === 'area', words: 'dots markers' },
  { part: 'marks', label: 'Dot at the end', path: ['marks', 'ends'], control: { kind: 'switch' }, when: (s) => s.type === 'line' || s.type === 'area', words: 'last point marker' },
  { part: 'marks', label: 'Mark highest and lowest', path: ['marks', 'peaks'], control: { kind: 'switch' }, when: (s) => (s.type === 'line' || s.type === 'area') && !s.panels && s.marks.numbers !== 'on', words: 'peak maximum minimum record top low label' },
  { part: 'marks', label: 'Forecast from', path: ['marks', 'forecast'], control: { kind: 'row', none: 'No forecast' }, when: (s) => s.type === 'line' || s.type === 'area', words: 'projection estimate prediction future dashed provisional' },
  { part: 'marks', label: 'Run on across gaps', path: ['marks', 'join'], control: { kind: 'switch' }, when: (s) => s.type === 'line' || s.type === 'area', words: 'connect missing values interpolate' },
  { part: 'marks', label: 'Shape', path: ['marks', 'symbol'], control: { kind: 'select', options: opts('Circle', 'Square', 'Diamond', 'Triangle') }, when: dotted, words: 'symbol marker dot point' },
  { part: 'marks', label: 'Hollow', path: ['marks', 'hollow'], control: { kind: 'switch' }, when: (s) => dotted(s) || s.type === 'strip', words: 'outline symbol marker ring' },
  { part: 'marks', label: 'Solidness', path: ['marks', 'solid'], control: slider(10, 100, '%'), when: (s) => (s.type === 'scatter' || s.type === 'strip' || s.type === 'symbol-map' || s.type === 'route-map') && !s.marks.hollow, words: 'opacity transparent overlap' },
  { part: 'marks', label: 'Fill strength', path: ['marks', 'fill'], control: slider(0, 100, '%'), when: (s) => s.type === 'area', words: 'opacity' },
  { part: 'marks', label: 'Fade the fill out', path: ['marks', 'fade'], control: { kind: 'switch' }, when: (s) => s.type === 'area', words: 'gradient' },
  { part: 'marks', label: 'Dot size', path: ['marks', 'dot'], control: slider(3, 40, 'px'), when: (s) => s.type === 'dots' || s.type === 'scatter' || s.type === 'strip' || s.type === 'bar-lollipop' },
  { part: 'marks', label: 'Hole size', path: ['marks', 'hole'], control: slider(0, 85, '%'), when: (s) => s.type === 'donut', words: 'pie' },

  { part: 'values', label: 'Show axis', path: ['values', 'axis'], control: { kind: 'segment', options: tri }, when: (s) => hasAxis(s.type), words: 'x y axis hide' },
  { part: 'values', label: 'Gridlines', path: ['values', 'grid'], control: { kind: 'switch' }, when: (s) => hasAxis(s.type) },
  { part: 'values', label: 'Grid style', path: ['values', 'line'], control: { kind: 'segment', options: opts('Solid', 'Dashed', 'Dotted') }, when: (s) => hasAxis(s.type) && s.values.grid, words: 'gridlines dash' },
  { part: 'values', label: 'Axis title', path: ['values', 'title'], control: { kind: 'text', placeholder: 'None' }, when: (s) => hasAxis(s.type) && s.type !== 'slope' && s.type !== 'butterfly' },
  { part: 'values', label: 'Start at', path: ['values', 'min'], control: { kind: 'text', placeholder: 'Auto' }, when: ranged, words: 'minimum range zero' },
  { part: 'values', label: 'End at', path: ['values', 'max'], control: { kind: 'text', placeholder: 'Auto' }, when: ranged, words: 'maximum range' },
  { part: 'values', label: 'Scale', path: ['values', 'scale'], control: { kind: 'segment', options: opts(['linear', 'Even'], ['log', 'Powers of ten']) }, when: (s) => canLog(s.type), words: 'log logarithmic linear' },
  { part: 'values', label: 'Steps', path: ['values', 'ticks'], control: slider(2, 12), when: (s) => hasAxis(s.type), words: 'ticks' },

  { part: 'values', label: 'Mark these numbers', path: ['values', 'at'], control: { kind: 'text', placeholder: '0, 50, 100' }, when: (s) => hasAxis(s.type) && !s.panels && s.type !== 'butterfly' && s.type !== 'histogram', words: 'custom ticks axis labels' },

  { part: 'labels', label: 'Show labels', path: ['labels', 'show'], control: { kind: 'switch' }, when: (s) => !isMap(s.type) && !isParts(s.type), words: 'categories x y axis hide' },
  { part: 'labels', label: 'Flags', path: ['labels', 'flags'], control: { kind: 'switch' }, when: (s) => (isFlat(s.type) || s.type === 'table') && s.labels.show && dataOf(s).cats.some(hasFlag), words: 'country countries emoji icon' },
  { part: 'labels', label: 'Names go', path: ['labels', 'place'], control: { kind: 'segment', options: opts(['beside', 'Beside bars'], ['above', 'Above bars']) }, when: (s) => s.type.startsWith('bar') && !s.panels, words: 'position over categories' },
  { part: 'labels', label: 'Align names', path: ['labels', 'edge'], control: { kind: 'segment', options: opts('Left', 'Right') }, when: (s) => isFlat(s.type) && s.labels.show && s.labels.place === 'beside', words: 'alignment text' },
  { part: 'labels', label: 'Gridlines', path: ['labels', 'grid'], control: { kind: 'switch' }, when: (s) => (linear(s) && s.type !== 'slope') || s.type.startsWith('column'), words: 'vertical lines' },
  { part: 'labels', label: 'Start at', path: ['labels', 'min'], control: { kind: 'text', placeholder: 'Auto' }, when: (s) => s.type === 'scatter', words: 'minimum range zero x' },
  { part: 'labels', label: 'End at', path: ['labels', 'max'], control: { kind: 'text', placeholder: 'Auto' }, when: (s) => s.type === 'scatter', words: 'maximum range x' },
  { part: 'labels', label: 'Scale', path: ['labels', 'scale'], control: { kind: 'segment', options: opts(['linear', 'Even'], ['log', 'Powers of ten']) }, when: (s) => s.type === 'scatter', words: 'log logarithmic linear x' },
  { part: 'labels', label: 'Baseline', path: ['labels', 'line'], control: { kind: 'switch' }, when: (s) => isBar(s.type) || (linear(s) && s.type !== 'slope'), words: 'zero line' },
  { part: 'labels', label: 'Dates', path: ['labels', 'spacing'], control: { kind: 'segment', options: opts(['auto', 'To scale'], ['even', 'Evenly spaced']) }, when: (s) => linear(s) && s.type !== 'slope' && isTime(dataOf(s).cats), words: 'time scale spacing gaps' },
  { part: 'labels', label: 'Date style', path: ['labels', 'dates'], control: { kind: 'select', options: opts(['typed', 'Auto'], ['year', '2025'], ['month', 'Mar 2025'], ['day', '9 Mar'], ['full', '9 Mar 2025']) }, when: (s) => (isBar(s.type) || linear(s) || ['dots', 'heatmap', 'butterfly', 'bump', 'table'].includes(s.type)) && isTime(dataOf(s).cats), words: 'write date format month year' },
  { part: 'labels', label: 'Axis title', path: ['labels', 'title'], control: { kind: 'text', placeholder: 'None' }, when: (s) => hasAxis(s.type) && s.type !== 'butterfly' },

  { part: 'format', label: 'Style', path: ['format', 'locale'], control: { kind: 'select', options: opts(['en-US', '1,234.5'], ['es-ES', '1.234,5'], ['fr-FR', '1 234,5'], ['de-CH', '1’234.5']) }, words: 'locale thousands separator comma' },
  { part: 'format', label: 'Decimals', path: ['format', 'decimals'], control: { kind: 'segment', options: opts('Auto', '0', '1', '2') }, words: 'decimal places round' },
  { part: 'format', label: 'Before', path: ['format', 'prefix'], control: { kind: 'text', placeholder: '€' }, words: 'prefix currency' },
  { part: 'format', label: 'After', path: ['format', 'suffix'], control: { kind: 'text', placeholder: '%' }, words: 'suffix unit percent' },
  { part: 'format', label: 'Shorten large numbers', path: ['format', 'compact'], control: { kind: 'switch' }, words: 'compact 1.2K million' },

  { part: 'legend', label: 'Placement', path: ['legend'], control: { kind: 'segment', options: opts('Auto', 'Top', 'None') }, when: (s) => !isLine(s.type) && !['butterfly', 'histogram', 'column-waterfall', 'scatter', 'table'].includes(s.type) || (hasTint(s.type) && !!s.marks.tint), words: 'key' },
  { part: 'legend', label: 'Placement', path: ['legend'], control: { kind: 'segment', options: opts('Auto', ['direct', 'On lines'], 'Top', 'None') }, when: linear, words: 'key direct labels' },

  { part: 'tip', label: 'Tooltip', path: ['tip', 'show'], control: { kind: 'segment', options: opts('Auto', ['own', 'Own words'], 'None') }, words: 'hover popup mouse pointer' },
  { part: 'tip', label: 'What it says', path: ['tip', 'text'], control: { kind: 'area', placeholder: '{name}\n{value} in 2025' }, when: (s) => s.tip.show === 'own', words: 'hover text template' },
  { part: 'tip', label: 'Small line of the row', path: ['tip', 'trend'], control: { kind: 'switch' }, when: (s) => s.tip.show !== 'none' && !isLine(s.type) && canTrend(dataOf(s)), words: 'sparkline mini chart hover trend' },
  { part: 'marks', label: 'Readers can zoom', path: ['map', 'zoom'], control: { kind: 'switch' }, when: (s) => isMap(s.type), words: 'pan move interactive web' },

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
