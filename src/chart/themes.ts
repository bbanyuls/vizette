import { readTable } from './data'
import { SIZE, TYPES, type Spec, type Style } from './types'

export const FONTS = [
  { value: 'Schibsted Grotesk Variable', label: 'Schibsted Grotesk' },
  { value: 'Source Serif 4 Variable', label: 'Source Serif' },
  { value: 'Sofia Sans Condensed Variable', label: 'Sofia Condensed' },
]

const base = { titleSize: 24, titleWeight: 600, textSize: 13, padding: 28 }

/** Categorical palettes are checked for colour-blind separation between neighbours. */
export const THEMES: { id: string; name: string; style: Style }[] = [
  { id: 'paper', name: 'Paper', style: { ...base, font: FONTS[0].value, background: '#ffffff', text: '#171717', muted: '#666669', grid: '#e8e8ea', palette: ['#0b84a5', '#f0703a', '#6a4ce2', '#e0a100', '#e4619b', '#1f8a4c', '#2f5fd0', '#c43d3d'] } },
  { id: 'journal', name: 'Journal', style: { ...base, titleSize: 28, titleWeight: 500, textSize: 14, font: FONTS[1].value, background: '#f3f6f4', text: '#1b2420', muted: '#5b6962', grid: '#d9e0dc', palette: ['#1a5f96', '#d1572f', '#2b9a82', '#d9a02b', '#8a4fa3', '#5f8f2e', '#d9709a', '#a33a3a'] } },
  { id: 'graphite', name: 'Graphite', style: { ...base, font: FONTS[0].value, background: '#191919', text: '#efefef', muted: '#a1a1a6', grid: '#303032', palette: ['#338ced', '#e76624', '#00a888', '#d28e05', '#e24d8b', '#0aac23', '#9887ef', '#eb6263'] } },
  { id: 'condensed', name: 'Condensed', style: { ...base, titleSize: 32, textSize: 15, font: FONTS[2].value, background: '#ffffff', text: '#171717', muted: '#666669', grid: '#e8e8ea', palette: ['#c2321f', '#1c5fb8', '#0b7a4b', '#8a2f8f', '#a35a00', '#4a55d6', '#b81d62'] } },
]

/** How much larger text should be on a sheet than on an article-sized one. */
export const sheetScale = ({ width, height }: { width: number; height: number }) => Math.min(width, height * 1.25) / 575
export const fitSize = (n: number, lo: number, hi: number, step = 1) => Math.min(hi, Math.max(lo, Math.round(n / step) * step))

/** A style from a chart of another size, with its text grown or shrunk to suit. */
export const scaled = (style: Style, k: number): Style => ({
  ...structuredClone(style), titleSize: fitSize(style.titleSize * k, 14, 120), textSize: fitSize(style.textSize * k, 10, 48), padding: fitSize(style.padding * k, 0, 160),
})

const look = ({ titleSize: _t, textSize: _s, padding: _p, ...rest }: Style) => JSON.stringify(rest)
/** The theme a style came from. Sizes belong to the sheet, so they do not count. */
export const themeOf = (style: Style) => THEMES.find((t) => look(t.style) === look(style))

/** Change the theme but keep how large the text is compared to the one before. */
export function wear(s: Spec, theme: Style): Style {
  const from = THEMES.find((t) => t.style.font === s.style.font)?.style ?? theme
  return {
    ...structuredClone(theme), padding: s.style.padding,
    titleSize: fitSize((theme.titleSize * s.style.titleSize) / from.titleSize, 14, 120), textSize: fitSize((theme.textSize * s.style.textSize) / from.textSize, 10, 48),
  }
}

export function newSpec(patch: Partial<Spec> = {}): Spec {
  return {
    id: crypto.randomUUID(), type: 'bar', title: '', description: '', source: '', alt: '',
    table: [['', 'Value'], ['', '']], mark: 'auto', width: 720, height: 460,
    style: structuredClone(THEMES[0].style), series: {}, highlight: [],
    values: { axis: 'auto', grid: true, title: '', min: '', max: '', ticks: 5, scale: 'linear' },
    labels: { min: '', max: '', scale: 'linear', show: true, title: '', line: true, spacing: 'auto', dates: 'typed' },
    format: { locale: 'en-US', decimals: 'auto', prefix: '', suffix: '', compact: false },
    marks: { thickness: 68, radius: 3, sort: 'none', numbers: 'auto', line: 2.5, curve: 'straight', points: false, fill: 14, hole: 58, dot: 6, limit: 0, size: '', trend: false },
    legend: 'auto', panels: false, notes: [], lines: [], ...patch,
  }
}

const HEX = /^#[0-9a-f]{6}$/i
const CHOICES: Record<string, unknown[]> = {
  type: TYPES.map((t) => t.id), font: FONTS.map((f) => f.value), locale: ['en-US', 'es-ES', 'fr-FR', 'de-CH'],
  curve: ['straight', 'smooth', 'step'], sort: ['none', 'desc', 'asc'], numbers: ['auto', 'on', 'off'], axis: ['auto', 'on', 'off'],
  legend: ['auto', 'direct', 'top', 'none'], spacing: ['auto', 'even'], scale: ['linear', 'log'], mark: ['auto', '.', ','], dates: ['typed', 'year', 'month', 'day', 'full'], decimals: ['auto', '0', '1', '2'],
}
const isObj = (v: unknown): v is Record<string, any> => typeof v === 'object' && v !== null && !Array.isArray(v)

/** Keep only values that match the shape of the defaults. */
function fit<T>(base: T, raw: unknown): T {
  if (!isObj(base) || !isObj(raw)) return base
  return Object.fromEntries(Object.entries(base).map(([k, d]) => {
    const v = raw[k]
    if (isObj(d)) return [k, fit(d, v)]
    const ok = !Array.isArray(d) && typeof v === typeof d && (typeof v !== 'number' || Number.isFinite(v))
      && (!CHOICES[k] || CHOICES[k].includes(v)) && !(typeof d === 'string' && HEX.test(d) && !HEX.test(v))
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
  const palette = Array.isArray(raw.style?.palette) ? raw.style.palette.filter((c: unknown) => typeof c === 'string' && HEX.test(c)) : []
  return {
    ...spec,
    width: Math.min(SIZE.width[1], Math.max(SIZE.width[0], spec.width)), height: Math.min(SIZE.height[1], Math.max(SIZE.height[0], spec.height)),
    table: raw.table.map((r: unknown[]) => Array.from({ length: wide }, (_, i) => String(r[i] ?? ''))),
    style: { ...spec.style, palette: palette.length ? palette : spec.style.palette },
    series: isObj(raw.series) ? Object.fromEntries(Object.entries(raw.series).filter(([, v]) => isObj(v)).map(([k, v]) => [k, {
      ...(HEX.test(v.color) && { color: v.color }), ...(typeof v.width === 'number' && { width: num(v.width, 2.5) }),
      ...(['solid', 'dashed', 'dotted'].includes(v.dash) && { dash: v.dash }), ...(v.hidden === true && { hidden: true }),
    }])) : {},
    highlight: Array.isArray(raw.highlight) ? raw.highlight.filter((h: unknown) => typeof h === 'string') : [],
    notes: list(raw.notes, (n) => ({ id: str(n.id) || crypto.randomUUID(), text: str(n.text), x: num(n.x, 0.4), y: num(n.y, 0.45) })),
    lines: list(raw.lines, (n) => ({ id: str(n.id) || crypto.randomUUID(), value: str(n.value), label: str(n.label) })),
  }
}
