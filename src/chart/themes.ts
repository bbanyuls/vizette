import { CALCS } from './calc'
import { readTable } from './data'
import { MAPS, type Base } from './places'
import { MARKERS, WINDOWS, SIZE, TYPES, type Note, type Spec, type Style } from './types'

export const FONTS = [
  { value: 'Schibsted Grotesk Variable', label: 'Schibsted Grotesk' },
  { value: 'Source Serif 4 Variable', label: 'Source Serif' },
  { value: 'Sofia Sans Condensed Variable', label: 'Sofia Condensed' },
  { value: 'Figtree Variable', label: 'Figtree' },
  { value: 'IBM Plex Sans Variable', label: 'IBM Plex Sans' },
  { value: 'Newsreader Variable', label: 'Newsreader' },
  { value: 'Bricolage Grotesque Variable', label: 'Bricolage Grotesque' },
]

const base = { titleSize: 24, titleWeight: 600, textSize: 13, padding: 28, align: 'left' as const, logo: '', logoRatio: 1, logoSize: 24, logoAt: 'bottom' as const }

/** Categorical palettes are checked for colour-blind separation between neighbours. */
export interface Theme { id: string; name: string; style: Style }
export const THEMES: Theme[] = [
  { id: 'paper', name: 'Paper', style: { ...base, font: FONTS[0].value, background: '#ffffff', text: '#171717', muted: '#666669', grid: '#e8e8ea', palette: ['#0b84a5', '#f0703a', '#6a4ce2', '#e0a100', '#e4619b', '#1f8a4c', '#2f5fd0', '#c43d3d'] } },
  { id: 'journal', name: 'Journal', style: { ...base, titleSize: 28, titleWeight: 500, textSize: 14, font: FONTS[1].value, background: '#f3f6f4', text: '#1b2420', muted: '#5b6962', grid: '#d9e0dc', palette: ['#1a5f96', '#d1572f', '#2b9a82', '#d9a02b', '#8a4fa3', '#5f8f2e', '#d9709a', '#a33a3a'] } },
  { id: 'graphite', name: 'Graphite', style: { ...base, font: FONTS[0].value, background: '#191919', text: '#efefef', muted: '#a1a1a6', grid: '#303032', palette: ['#338ced', '#e76624', '#00a888', '#d28e05', '#e24d8b', '#0aac23', '#9887ef', '#eb6263'] } },
  { id: 'condensed', name: 'Condensed', style: { ...base, titleSize: 32, textSize: 15, font: FONTS[2].value, background: '#ffffff', text: '#171717', muted: '#666669', grid: '#e8e8ea', palette: ['#c2321f', '#1c5fb8', '#0b7a4b', '#8a2f8f', '#a35a00', '#4a55d6', '#b81d62'] } },
  { id: 'harbour', name: 'Harbour', style: { ...base, font: FONTS[3].value, background: '#eaf1f8', text: '#10233a', muted: '#4d6076', grid: '#cfdce9', palette: ['#1f5fbf', '#e0592a', '#00907a', '#b07a00', '#8b4fc4', '#d1477f', '#4f7f1f'] } },
  { id: 'lab', name: 'Lab', style: { ...base, titleSize: 22, font: FONTS[4].value, background: '#ffffff', text: '#161616', muted: '#5c5c5c', grid: '#e0e0e0', palette: ['#6929c4', '#1192e8', '#00806a', '#b28600', '#9f1853', '#198038', '#ee538b'] } },
  { id: 'gazette', name: 'Gazette', style: { ...base, titleSize: 30, titleWeight: 500, textSize: 15, font: FONTS[5].value, background: '#ffffff', text: '#111111', muted: '#5e5e5e', grid: '#dcdcdc', palette: ['#1a73ad', '#b3122a', '#bf8010', '#7d4a96', '#d8603f'] } },
  { id: 'signal', name: 'Signal', style: { ...base, titleSize: 28, titleWeight: 700, textSize: 14, font: FONTS[6].value, background: '#16234f', text: '#ffffff', muted: '#b4bfe0', grid: '#2f3d70', palette: ['#ffc53d', '#ff7a90', '#43c6e8', '#9ad14b', '#c79bff', '#ff9a4d'] } },
]

/** Sets of colours to start from, whatever the theme. */
export const PALETTES: { name: string; colors: string[] }[] = [
  ...THEMES.filter((t) => t.id !== 'graphite' && t.id !== 'signal').map((t) => ({ name: t.name, colors: t.style.palette })),
  { name: 'Bright', colors: THEMES.find((t) => t.id === 'graphite')!.style.palette },
  { name: 'Blues', colors: ['#0b3c6f', '#2f73b5', '#7fb0dd', '#5a6b7d', '#a9b7c6'] },
  { name: 'Ink', colors: ['#1f1f1f', '#6b6b6b', '#a3a3a3', '#c8102e', '#474747'] },
]

/** How much larger text should be on a sheet than on an article-sized one. Tall sheets are read on phones, so theirs is larger still. */
export const sheetScale = ({ width, height }: { width: number; height: number }) => (Math.min(width, height * 1.25) / 575) * (height > width * 1.1 ? 1.25 : 1)
export const fitSize = (n: number, lo: number, hi: number, step = 1) => Math.min(hi, Math.max(lo, Math.round(n / step) * step))

/** A style from a chart of another size, with its text grown or shrunk to suit. */
export const scaled = (style: Style, k: number): Style => ({
  ...structuredClone(style), logoSize: fitSize(style.logoSize * k, 12, 200), titleSize: fitSize(style.titleSize * k, 14, 120), textSize: fitSize(style.textSize * k, 10, 48), padding: fitSize(style.padding * k, 0, 160),
})

/** The same chart on a sheet of another size, with text and marks grown or shrunk to suit, and `by` as much more. */
export function sized(s: Spec, width: number, height: number, by = 1): Spec {
  const k = (by * sheetScale({ width, height })) / sheetScale(s), scale = (n: number, lo: number, hi: number, step = 1) => fitSize(n * k, lo, hi, step)
  return {
    ...s, width, height, style: scaled(s.style, k),
    marks: { ...s.marks, line: scale(s.marks.line, 1, 16, 0.5), dot: scale(s.marks.dot, 3, 40), radius: scale(s.marks.radius, 0, 24) },
  }
}

const look = ({ titleSize: _t, textSize: _s, padding: _p, align: _a, logo: _l, logoRatio: _r, logoSize: _z, logoAt: _b, ...rest }: Style) => JSON.stringify(rest)
/** The theme a style came from. Sizes belong to the sheet, so they do not count. */
export const themeOf = (style: Style, own: Theme[] = []) => [...THEMES, ...own].find((t) => look(t.style) === look(style))

/** Change the theme but keep how large the text is compared to the one before. */
export function wear(s: Spec, theme: Style): Style {
  const from = THEMES.find((t) => t.style.font === s.style.font)?.style ?? theme
  return {
    ...structuredClone(theme), padding: s.style.padding, align: s.style.align,
    ...(!theme.logo && { logo: s.style.logo, logoRatio: s.style.logoRatio, logoSize: s.style.logoSize, logoAt: s.style.logoAt }),
    titleSize: fitSize((theme.titleSize * s.style.titleSize) / from.titleSize, 14, 120), textSize: fitSize((theme.textSize * s.style.textSize) / from.textSize, 10, 48),
  }
}

export const newNote = (patch: Partial<Note> = {}): Note => ({ id: crypto.randomUUID(), text: '', x: 0.4, y: 0.45, wide: 0.4, align: 'left', color: '', bold: false, to: null, on: null, ...patch })

export function newSpec(patch: Partial<Spec> = {}): Spec {
  return {
    id: crypto.randomUUID(), type: 'bar', shelf: '', edited: 0, title: '', description: '', source: '', alt: '',
    table: [['', 'Value'], ['', '']], calcs: [], mark: 'auto', cut: 0, width: 720, height: 460,
    style: structuredClone(THEMES[0].style), series: {}, highlight: [],
    values: { axis: 'auto', grid: true, title: '', min: '', max: '', ticks: 5, scale: 'linear', line: 'solid', at: '' },
    labels: { place: 'beside', min: '', max: '', scale: 'linear', show: true, title: '', line: true, spacing: 'auto', dates: 'typed', grid: false, edge: 'left', flags: false },
    format: { locale: 'en-US', decimals: 'auto', prefix: '', suffix: '', compact: false },
    marks: { thickness: 68, radius: 3, sort: 'none', numbers: 'auto', line: 2.5, curve: 'straight', points: false, fill: 14, fade: false, hole: 58, dot: 6, limit: 0, size: '', trend: false, place: 'outside', split: false, ends: false, peaks: false, all: false, total: 'Total', sums: true, bins: 0, each: false, group: '', tint: '', rules: false, track: false, arrow: false, gap: false, gapName: 'Difference', forecast: '', join: false, middle: true, spark: true, path: false, symbol: 'circle', hollow: false, solid: 90 },
    map: { base: 'auto', value: '', color: '', steps: 0, even: false, names: 'auto', focus: '', missing: 'No data', sure: '', zoom: true, marker: 'pin', to: '', bend: 20, around: true, globe: 'off', tally: 'off' }, legend: 'auto', tip: { show: 'auto', text: '', with: [], trend: false }, dark: false, panels: false, across: 0, free: false, notes: [], words: [], points: [], lines: [], bands: [], overlays: [], fills: [], ...patch,
  }
}

const HEX = /^#[0-9a-f]{6}$/i
const CHOICES: Record<string, unknown[]> = {
  base: MAPS.map((m) => m.value), names: ['auto', 'off', 'names', 'numbers', 'both'], type: TYPES.map((t) => t.id), font: FONTS.map((f) => f.value), locale: ['en-US', 'es-ES', 'fr-FR', 'de-CH'],
  align: ['left', 'center'], logoAt: ['bottom', 'top'], line: ['solid', 'dashed', 'dotted'], place: ['outside', 'inside', 'beside', 'above'],
  curve: ['straight', 'smooth', 'step'], sort: ['none', 'desc', 'asc'], numbers: ['auto', 'on', 'off'], axis: ['auto', 'on', 'off'],
  marker: [...MARKERS], globe: ['off', 'left', 'right'], tally: ['off', 'places', 'total'], legend: ['auto', 'direct', 'top', 'none'], show: ['auto', 'own', 'none'], spacing: ['auto', 'even'], scale: ['linear', 'log'], mark: ['auto', '.', ','], dates: ['typed', 'year', 'month', 'day', 'full'], decimals: ['auto', '0', '1', '2'], symbol: ['circle', 'square', 'diamond', 'triangle'], edge: ['left', 'right'],
}
const isObj = (v: unknown): v is Record<string, any> => typeof v === 'object' && v !== null && !Array.isArray(v)

/** Keep only values that match the shape of the defaults. */
function fit<T>(base: T, raw: unknown): T {
  if (!isObj(base) || !isObj(raw)) return base
  return Object.fromEntries(Object.entries(base).map(([k, d]) => {
    const v = raw[k]
    if (isObj(d)) return [k, fit(d, v)]
    const ok = !Array.isArray(d) && typeof v === typeof d && (typeof v !== 'number' || Number.isFinite(v))
      // Several settings share a name, such as the look of an axis line and the width of a line in a chart.
      && (typeof v !== 'string' || !CHOICES[k] || CHOICES[k].includes(v)) && !(typeof d === 'string' && HEX.test(d) && !HEX.test(v))
    return [k, ok ? v : d]
  })) as T
}
const list = <T,>(v: unknown, read: (x: Record<string, any>) => T): T[] => (Array.isArray(v) ? v.filter(isObj).map(read) : [])
const str = (v: unknown) => (typeof v === 'string' ? v : '')
const num = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? v : d)

/** Read a chart saved by an older version or restored from a file. Null when it is not a chart. */
export function readSpec(raw: unknown): Spec | null {
  if (!isObj(raw) || !Array.isArray(raw.table) || !raw.table.length || !raw.table.every(Array.isArray)) return null
  const wide = Math.max(...raw.table.map((r: unknown[]) => r.length))
  if (!wide) return null
  const spec = fit(newSpec(), raw)
  // Scatters used to take the third column as size without saying so.
  if (spec.type === 'scatter' && raw.marks?.size === undefined) spec.marks.size = readTable(raw.table.map((r: unknown[]) => r.map(String))).series[2]?.name ?? ''
  if (spec.map.color && !HEX.test(spec.map.color)) spec.map.color = ''
  if (/^own:[\w-]+$/.test(str(raw.map?.base))) spec.map.base = raw.map.base as Base
  const palette = Array.isArray(raw.style?.palette) ? raw.style.palette.filter((c: unknown) => typeof c === 'string' && HEX.test(c)) : []
  return {
    ...spec,
    ...(isObj(raw.feed) && typeof raw.feed.url === 'string' && Number.isFinite(raw.feed.updated) && { feed: { url: raw.feed.url, updated: raw.feed.updated } }),
    ...(isObj(raw.claim) && typeof raw.claim.text === 'string' && TYPES.some((t) => t.id === raw.claim.type) && { claim: { text: raw.claim.text, type: raw.claim.type } }), ...(raw.unsure === true && { unsure: true as const }),
    width: Math.min(SIZE.width[1], Math.max(SIZE.width[0], spec.width)), height: Math.min(SIZE.height[1], Math.max(SIZE.height[0], spec.height)),
    table: raw.table.map((r: unknown[]) => Array.from({ length: wide }, (_, i) => String(r[i] ?? ''))),
    // Only images carried inside the chart. An address would call home from every reader's page.
    style: { ...spec.style, logo: /^data:image\/(png|jpeg|webp);base64,[a-z0-9+/=]+$/i.test(spec.style.logo) ? spec.style.logo : '', logoRatio: Math.min(20, Math.max(0.1, spec.style.logoRatio)), palette: palette.length ? palette : spec.style.palette },
    series: isObj(raw.series) ? Object.fromEntries(Object.entries(raw.series).filter(([, v]) => isObj(v)).map(([k, v]) => [k, {
      ...(HEX.test(v.color) && { color: v.color }), ...(typeof v.width === 'number' && { width: num(v.width, 2.5) }),
      ...(WINDOWS.includes(v.moving) && { moving: v.moving }),
      ...(v.columns === true && { columns: true }), ...(['solid', 'dashed', 'dotted'].includes(v.dash) && { dash: v.dash }), ...(v.hidden === true && { hidden: true }), ...(['number', 'bar', 'shade'].includes(v.show) && { show: v.show }), ...(MARKERS.includes(v.marker) && { marker: v.marker }),
    }])) : {},
    highlight: Array.isArray(raw.highlight) ? raw.highlight.filter((h: unknown) => typeof h === 'string') : [],
    notes: list(raw.notes, (n) => newNote({
      ...(str(n.id) && { id: n.id }), text: str(n.text), x: num(n.x, 0.4), y: num(n.y, 0.45), wide: Math.min(1, Math.max(0.1, num(n.wide, 0.4))),
      align: n.align === 'center' || n.align === 'right' ? n.align : 'left', color: HEX.test(str(n.color)) ? n.color : '', bold: n.bold === true,
      to: isObj(n.to) ? { x: num(n.to.x, 0.5), y: num(n.to.y, 0.5), bend: n.to.bend !== false } : null,
      on: isObj(n.on) && isObj(n.to) ? { row: str(n.on.row), col: str(n.on.col) } : null,
    })),
    tip: { ...spec.tip, with: Array.isArray(raw.tip?.with) ? raw.tip.with.filter((x: unknown) => typeof x === 'string') : [] },
    calcs: list(raw.calcs, (n) => ({ name: str(n.name), kind: CALCS.find((c) => c.kind === n.kind)?.kind ?? 'change', of: str(n.of), by: str(n.by), per: num(n.per, 1) || 1 })).filter((c) => c.name && c.of),
    points: list(raw.points, (n) => ({ row: str(n.row), col: str(n.col), text: str(n.text) })),
    words: list(raw.words, (n) => ({ text: str(n.text), color: HEX.test(str(n.color)) ? n.color : '', bold: n.bold === true, mark: n.mark === true })).filter((n, i, all) => n.text.trim() && all.findIndex((x) => x.text === n.text) === i),
    lines: list(raw.lines, (n) => ({ id: str(n.id) || crypto.randomUUID(), value: str(n.value), label: str(n.label), ...(str(n.of) && { of: str(n.of) }) })),
    overlays: list(raw.overlays, (n) => ({ id: str(n.id) || crypto.randomUUID(), column: str(n.column), to: str(n.to), look: n.look === 'error' ? 'error' : 'shade', label: str(n.label), color: HEX.test(str(n.color)) ? n.color : '' })),
    fills: list(raw.fills, (n) => ({ id: str(n.id) || crypto.randomUUID(), from: str(n.from), to: str(n.to), label: str(n.label), color: HEX.test(str(n.color)) ? n.color : '', below: HEX.test(str(n.below)) ? n.below : '', strength: Math.min(100, Math.max(0, num(n.strength, 20))) })),
    bands: list(raw.bands, (n) => ({ id: str(n.id) || crypto.randomUUID(), from: str(n.from), to: str(n.to), label: str(n.label) })),
  }
}
