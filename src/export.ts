import schibsted from '@fontsource-variable/schibsted-grotesk/files/schibsted-grotesk-latin-wght-normal.woff2?url'
import serif from '@fontsource-variable/source-serif-4/files/source-serif-4-latin-wght-normal.woff2?url'
import sofia from '@fontsource-variable/sofia-sans-condensed/files/sofia-sans-condensed-latin-wght-normal.woff2?url'
import figtree from '@fontsource-variable/figtree/files/figtree-latin-wght-normal.woff2?url'
import plex from '@fontsource-variable/ibm-plex-sans/files/ibm-plex-sans-latin-wght-normal.woff2?url'
import newsreader from '@fontsource-variable/newsreader/files/newsreader-latin-wght-normal.woff2?url'
import bricolage from '@fontsource-variable/bricolage-grotesque/files/bricolage-grotesque-latin-wght-normal.woff2?url'
import Papa from 'papaparse'
import { mapReady } from './chart/maps'
import { toPage, webHeight, widest } from './chart/page'
import { render } from './chart/render'
import type { Theme } from './chart/themes'
import { allMaps } from './ui/maps'
import { versionsFor } from './ui/kept'
import type { Template } from './ui/templates'
import type { Spec } from './chart/types'
import type { OnPicture } from './picture/lines'
import { gradientAngle, gradientStops, paint, settled } from './picture/paint'
import { css, shades } from './picture/shades'

const FILES: Record<string, string> = {
  'Schibsted Grotesk Variable': schibsted, 'Source Serif 4 Variable': serif, 'Sofia Sans Condensed Variable': sofia,
  'Figtree Variable': figtree, 'IBM Plex Sans Variable': plex, 'Newsreader Variable': newsreader, 'Bricolage Grotesque Variable': bricolage,
}

/** Letters outside western Europe live in files of their own, which travel along only when a chart needs them. */
const MORE = import.meta.glob<string>('/node_modules/@fontsource-variable/{schibsted-grotesk,source-serif-4,sofia-sans-condensed,figtree,ibm-plex-sans,newsreader,bricolage-grotesque}/files/*-{latin-ext,cyrillic,greek}-wght-normal.woff2', { query: '?url', import: 'default' })
const LETTERS: [name: string, used: RegExp, range: string, sample: string][] = [
  ['latin-ext', /[\u0100-\u0130\u0132-\u0151\u0154-\u02ba\u1e00-\u1e9f\u1ef2-\u1eff\u20a0-\u20ab\u20ad-\u20c0]/, 'U+0100-0130,U+0132-0151,U+0154-02BA,U+1E00-1E9F,U+1EF2-1EFF,U+20A0-20AB,U+20AD-20C0', 'Ł'],
  ['cyrillic', /[\u0400-\u045f\u0490-\u0491]/, 'U+0301,U+0400-045F,U+0490-0491,U+04B0-04B1,U+2116', 'Ж'],
  ['greek', /[\u0370-\u03ff]/, 'U+0370-03FF', 'Ω'],
]
const face = (s: Spec, data: string, range = '') => `@font-face{font-family:"${s.style.font}";src:url(${data}) format("woff2");font-weight:100 900${range && `;unicode-range:${range}`}}`

/** The letters outside western Europe that a chart uses. */
const letters = (s: Spec) => { const said = JSON.stringify([s.table, s.title, s.description, s.source, s.notes, s.values, s.labels, s.lines, s.bands, s.points, s.format, s.overlays, s.fills, s.map.missing]); return LETTERS.filter(([, used]) => used.test(said)) }

/** The style that brings the font of a chart along. */
async function fontCss(s: Spec) {
  const main = FILES[s.style.font], folder = /([a-z0-9-]+?)-latin-wght-normal/.exec(main)?.[1] ?? ''
  const more = await Promise.all(letters(s).flatMap(([name, , range]) => { const get = Object.entries(MORE).find(([p]) => p.endsWith(`/${folder}-${name}-wght-normal.woff2`))?.[1]; return get ? [get().then(fontData).then((d) => face(s, d, range))] : [] }))
  return [face(s, await fontData(main)), ...more].join('')
}

async function fontData(url: string) {
  const blob = await (await fetch(url)).blob()
  return new Promise<string>((ok, no) => {
    const r = new FileReader()
    r.onload = () => ok(r.result as string)
    r.onerror = () => no(r.error)
    r.readAsDataURL(new Blob([blob], { type: 'font/woff2' }))
  })
}

/** The font travels inside the file, so the chart looks the same anywhere it is opened. */
export async function toSvg(s: Spec, bare = false) {
  const [css] = await Promise.all([fontCss(s), mapReady(s)])
  return render(s, { bare }).replace('>', `><style>${css}</style>`)
}

/** How far below the sheet the test letters stand. */
const BELOW = 60, ROOM = 40
/**
 * A browser calls a picture ready before all the fonts inside it are, and leaves out the words of the others.
 * Each font therefore writes one letter below the sheet, and the picture is used once all of them can be seen.
 */
async function drawable(url: string, s: Spec, faces: number): Promise<HTMLImageElement> {
  const c = document.createElement('canvas'), g = c.getContext('2d', { willReadFrequently: true })!
  c.width = faces * ROOM
  c.height = ROOM
  for (let tries = 0; ; tries++) {
    const img = new Image()
    img.src = url
    await img.decode()
    g.clearRect(0, 0, c.width, c.height)
    g.drawImage(img, 0, -(s.height + BELOW - ROOM), s.width, s.height + BELOW)
    const seen = (i: number) => g.getImageData(i * ROOM, 0, ROOM, ROOM).data.some((v, k) => k % 4 === 3 && v > 0)
    if (Array.from({ length: faces }, (_, i) => i).every(seen)) return img
    if (tries === 60) throw new Error('The font did not load')
    await new Promise((ok) => setTimeout(ok, 50))
  }
}

/** Draws the sheet as an image, which goes on for `high` units because of the test letters below it. */
async function onCanvas(s: Spec, bare: boolean, put: (c: HTMLCanvasElement, g: CanvasRenderingContext2D, sheet: HTMLImageElement, high: number) => void) {
  const said = letters(s), faces = said.length + 1, high = s.height + BELOW
  const svg = (await toSvg(s, bare)).replace(/viewBox="0 0 (\S+) \S+" width="(\S+)" height="\S+"/, `viewBox="0 0 $1 ${high}" width="$2" height="${high}"`)
    .replace(/<\/svg>$/, ['H', ...said.map((x) => x[3])].map((t, i) => `<text x="${i * ROOM + 8}" y="${high - 10}" font-size="24">${t}</text>`).join('') + '</svg>')
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }))
  try {
    const img = await drawable(url, s, faces)
    const c = document.createElement('canvas')
    put(c, c.getContext('2d')!, img, high)
    return await new Promise<Blob>((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('PNG failed'))), 'image/png'))
  } finally { URL.revokeObjectURL(url) }
}
/** `clear` is room above and below the sheet, in its own color. */
export const toPng = (s: Spec, scale = 2, bare = false, [above, below]: [number, number] = [0, 0]) => onCanvas(s, bare, (c, g, sheet, high) => {
  c.width = s.width * scale
  c.height = (above + s.height + below) * scale
  g.drawImage(sheet, 0, above * scale, c.width, high * scale)
  g.fillStyle = s.style.background
  g.fillRect(0, 0, c.width, above * scale)
  // This also covers the test letters, which stand below the sheet.
  g.fillRect(0, (above + s.height) * scale, c.width, below * scale)
})
/** The sheet on a picture painted from its own lines, in the shades of `color`. */
export const toPicture = ({ spec: s, x, y, lines, width, height }: OnPicture, color: string, scale: number) => onCanvas(s, false, (c, g, sheet, high) => {
  c.width = width * scale
  c.height = height * scale
  // Match the CSS fallback in the preview, including its angle on tall pictures.
  const colors = shades(color), angle = gradientAngle * Math.PI / 180, dx = Math.sin(angle), dy = -Math.cos(angle)
  const x0 = c.width / 2, y0 = c.height / 2, span = x0 * Math.abs(dx) + y0 * Math.abs(dy)
  const way = g.createLinearGradient(x0 - dx * span, y0 - dy * span, x0 + dx * span, y0 + dy * span)
  for (const [at, i] of gradientStops) way.addColorStop(at, css(colors[i]))
  g.fillStyle = way
  g.fillRect(0, 0, c.width, c.height)
  paint(c, settled(lines, colors), scale)
  g.scale(scale, scale)
  const round = Math.min(width, height) * 0.015
  g.beginPath()
  g.roundRect(x, y, s.width, s.height, round)
  g.shadowColor = 'rgb(0 0 0 / .22)'
  g.shadowBlur = round * 3 * scale
  g.shadowOffsetY = round * scale
  g.fillStyle = s.style.background
  g.fill()
  g.shadowColor = 'transparent'
  g.clip()
  g.drawImage(sheet, x, y, s.width, high)
})

const fileName = (s: Pick<Spec, 'title'>) => (s.title || 'chart').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').replace(/^(.{1,60})(-.*)?$/, '$1').slice(0, 60) || 'chart'

function save(blob: Blob, name: string) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000)
}
export const savePng = async (s: Spec, scale = 2, bare = false) => save(await toPng(s, scale, bare), `${fileName(s)}${bare ? '-no-background' : scale > 2 ? '-print' : ''}.png`)
export const saveSvg = async (s: Spec) => save(new Blob([await toSvg(s)], { type: 'image/svg+xml' }), fileName(s) + '.svg')
export const saveCsv = async (s: Spec) => save(new Blob(['\ufeff' + Papa.unparse(s.table)], { type: 'text/csv' }), fileName(s) + '.csv')
export const toHtml = async (s: Spec) => { await mapReady(s); return toPage(s, await fontCss(s)) }
export const saveHtml = async (s: Spec) => save(new Blob([await toHtml(s)], { type: 'text/html' }), fileName(s) + '.html')
export const embedCode = (s: Spec, html: string) =>
  `<iframe title="${(s.title || 'Chart').replace(/[&"<>]/g, (c) => `&#${c.charCodeAt(0)};`)}" sandbox="allow-scripts" loading="lazy" style="width:100%;max-width:${widest(s)}px;height:${webHeight(s)}px;border:0" srcdoc="${html.replace(/&/g, '&amp;').replace(/"/g, '&quot;')}"></iframe>`
async function zip(files: Record<string, Uint8Array>, name: string) {
  const { zipSync } = await import('fflate')
  // Pictures are compressed already.
  save(new Blob([zipSync(files, { level: 0 }) as BlobPart], { type: 'application/zip' }), name + '.zip')
}
const bytes = async (picture: Promise<Blob>) => new Uint8Array(await (await picture).arrayBuffer())
/** All charts as pictures in one file. */
export async function saveAll(charts: Spec[], name: string, step: (done: number) => void) {
  const files: Record<string, Uint8Array> = {}
  for (const [i, c] of charts.entries()) {
    step(i)
    const base = fileName(c)
    let as = base
    for (let n = 2; files[as + '.png']; n++) as = `${base}-${n}`
    files[as + '.png'] = await bytes(toPng(c))
  }
  await zip(files, fileName({ title: name }))
}
/** One chart at several sizes: a picture on its own, or all of them in one file. */
export async function savePictures(list: { name: string; spec: Spec; scale: number; clear?: [number, number]; on?: OnPicture }[], title: string, step: (done: number) => void, color?: string) {
  const base = fileName({ title }), as = (name: string) => `${base}-${fileName({ title: name })}.png`
  const draw = (p: (typeof list)[number]) => (p.on && color ? toPicture(p.on, color, p.scale) : toPng(p.spec, p.scale, false, p.clear))
  if (list.length === 1) return save(await draw(list[0]), as(list[0].name))
  const files: Record<string, Uint8Array> = {}
  for (const [i, p] of list.entries()) { step(i); files[as(p.name)] = await bytes(draw(p)) }
  await zip(files, base)
}
export const saveBackup = async (charts: Spec[], themes: Theme[], templates: Template[]) => save(new Blob([JSON.stringify({ app: 'datahandle', charts, themes, templates, maps: await allMaps(), versions: await versionsFor(charts) })], { type: 'application/json' }), `datahandle-${new Date().toISOString().slice(0, 10)}.json`)
export const copyPng = (s: Spec) => navigator.clipboard.write([new ClipboardItem({ 'image/png': toPng(s) })])
