import Papa from 'papaparse'
import type { ChartType } from './types'

export interface Data {
  cats: string[]
  /** `col` is the column in the source table, so the UI can map back. */
  series: { name: string; col: number; values: (number | null)[] }[]
}

export type Mark = '.' | ','

const FACTORS: Record<string, number> = { k: 1e3, K: 1e3, M: 1e6, mn: 1e6, mln: 1e6, bn: 1e9, B: 1e9, tn: 1e12 }
const magnitudes = new Map([
  ['thousand', 1e3], ['million', 1e6], ['millions', 1e6], ['millón', 1e6], ['millones', 1e6],
  ['tsd', 1e3], ['tausend', 1e3], ['mio', 1e6], ['mill', 1e6], ['mrd', 1e9], ['md', 1e9], ['mds', 1e9], ['milliard', 1e9], ['milliards', 1e9], ['mld', 1e9], ['bio', 1e12],
  ['billion', 1e9], ['billions', 1e9], ['trillion', 1e12], ['trillions', 1e12],
])
interface Parts { digits: string; power: number; unit: string; money: string }

/** Two rows may share a name, such as two cities called Valencia. An invisible sign after the later ones tells them apart, so no row is taken for another. */
const AGAIN = '\u2063'
export const bare = (name: string) => name.replaceAll(AGAIN, '')
function apart(names: string[]): string[] {
  const seen = new Map<string, number>()
  return names.map((n) => { const times = seen.get(n) ?? 0; seen.set(n, times + 1); return n && times ? n + AGAIN.repeat(times) : n })
}

/** Whether a column shortens its numbers, such as 800k. Only then is 3.2m a million and not a length. */
export const shortens = (cells: string[]) => cells.some((c) => /\d\s*(k|K|M|mn|mln|bn|B|tn)\s*$/.test(c.trim()))
/** Marks that published tables put on a number, such as 19.9*, 9.3 (e), 12.1 p or 4.5¹. They point to a note and are not part of it. */
const MARKED = /(\d%?)\s*(?:[*†‡§#¹²³⁴-⁹ᵃ-ᵛ]+|[([](?:[a-zA-Z]{1,2}|\d{1,2}|(?:[Ee]st(?:imated?)?|[Pp]rov(?:isional)?|[Pp]rel(?:iminary)?|[Pp]roj(?:ected|ection)?|[Ff]orecast|[Rr]evised|[Aa]pprox)\.?)[)\]]|\s(?:[bepru]|ep|bp|eu|be|(?:est|prov|prel)\.?))\s*$/
/** The signs of money, such as €, US$ and ₹, and the codes that stand for them, such as CHF. */
const MONEY = /(?:(?<!\p{L})\p{Lu}{1,2}(?=\p{Sc}))?\p{Sc}|(?<!\p{L})(?:USD|EUR|GBP|CHF|SEK|NOK|DKK|PLN|CZK|HUF|RON|BGN|ISK|TRY|RUB|UAH|JPY|CNY|RMB|KRW|INR|IDR|THB|VND|PHP|MYR|SGD|HKD|TWD|AUD|NZD|CAD|MXN|BRL|ARS|CLP|COP|PEN|UYU|ZAR|EGP|NGN|KES|MAD|ILS|SAR|AED|QAR|Rs\.?|Fr\.)(?!\p{L})/u
/** A cell taken apart: digits, a power of ten, and the unit around it. Null when it is not a number. */
function parts(raw: string, short = false): Parts | null {
  // Numbers in Arabic and Persian writing.
  if (/[٠-٩۰-۹]/.test(raw)) raw = raw.replace(/[٠-٩]/g, (c) => String(c.charCodeAt(0) - 0x660)).replace(/[۰-۹]/g, (c) => String(c.charCodeAt(0) - 0x6f0)).replaceAll('٬', ',').replaceAll('٫', '.').replaceAll('٪', '%').replace(/[\u200e\u200f\u061c]/g, '')
  // 5'11 is a height in feet and inches, and 34'500 is a Swiss number.
  if (/\d\s*['’′]\s*\d{1,2}(?!\d)/.test(raw)) return null
  const money = MONEY.exec(raw)?.[0] ?? ''
  // After money a letter is a size, as in $1.2 b, and no note.
  let c = (money && /[a-z]\s*$/i.test(raw) ? raw : raw.replace(MARKED, '$1'))
    // A share or a margin of error beside the number is said about it, as in 45 (12%) and 34 ± 2.
    .replace(/(\d)\s*\((?:[\d.,]+\s?%|\d+[.,]\d{1,2})\)\s*$/, '$1').replace(/(\d)\s*±\s*[\d.,]+\s*(%?)\s*$/, '$1$2')
    // In Turkey the percent sign comes first.
    .replace(/^\s*([-−–+]?)\s*%\s*(\d.*)$/, '$1$2%')
    .replace(MONEY, '').replace(/[\s\u00a0\u202f'’]/g, '').replace(/^[−–—](?=\d)|−/, '-')
  // Shortened words end in a stop, as in 12 Mio. and 3 Mrd.
  c = c.replace(/([a-z])\.(?=\)?$)/i, '$1')
  // Accounting tables write negatives in brackets.
  if (/^\([\d.,]+[a-zó%]{0,9}\)%?$/i.test(c)) c = '-' + c.replace(/[()]/g, '')
  // Two share the second place, as in 2= or =2.
  if (/^(=\d+|\d+=)$/.test(c)) c = c.replace('=', '')
  const m = /^([-+]?[\d.,]*\d[\d.,]*?)(?:e([-+]?\d+))?(%|[\p{Script=Latin}µ°²³/]{0,9})$/iu.exec(c)
  if (!m || month(m[3].toLowerCase()) >= 0) return null
  const [, digits, e, word] = m
  const factor = magnitudes.get(word.toLowerCase()) ?? FACTORS[word] ?? ((money || short) && word === 'm' ? 1e6 : money && word === 'T' ? 1e12 : money && word === 'b' ? 1e9 : 0)
  return { digits, power: (e ? +e : 0) + (factor ? Math.log10(factor) : 0), unit: factor ? '' : word, money }
}

/** Work out whether "1.234,5" or "1,234.5" is in use from all cells together. */
export function decimalMark(cells: string[]): Mark {
  let dotted = 0, whole = 0
  // One cell may be written in another way than the rest, so most of them decide.
  const votes: Record<Mark, number> = { '.': 0, ',': 0 }
  for (const raw of cells) {
    const c = parts(raw)?.digits
    if (!c) continue
    const dot = c.lastIndexOf('.'), comma = c.lastIndexOf(',')
    if (dot >= 0 && comma >= 0) { votes[dot > comma ? '.' : ',']++; continue }
    const mark = dot >= 0 ? '.' : comma >= 0 ? ',' : null
    if (!mark) { whole++; continue }
    const groups = c.split(mark)
    if (groups.length > 2) { votes[mark === '.' ? ',' : '.']++; continue }
    if (groups[1].length !== 3 || /^[-+]?0?$/.test(groups[0]) || groups[0].replace(/^[-+]/, '').length > 3) { votes[mark]++; continue }
    if (mark === '.') dotted++
  }
  if (votes['.'] || votes[',']) return votes[','] > votes['.'] ? ',' : '.'
  // 1.234 beside 950 is a thousand. When every number has three digits after the dot, they are decimals.
  return dotted && whole ? ',' : '.'
}

/** A number such as 1.234 that could be read either way, when nothing in the table settles it. */
export function unclear(table: string[][], worked: string[] = []): string | null {
  // Calculated columns are written by us, so they say nothing about the pasted ones.
  const every = table.slice(1).flatMap((r) => r.filter((_, i) => i && !worked.includes(table[0][i]?.trim()))), cells = every.filter((c) => /[.,]/.test(parts(c)?.digits ?? ''))
  // 1,234 and 1.900 in one table cannot both be thousands or both be decimals.
  const pairs = [/^[-+]?[1-9]\d{0,2}(,\d{3})+$/, /^[-+]?[1-9]\d{0,2}\.\d{3}$/].map((r) => cells.find((c) => r.test(parts(c)!.digits)))
  if (pairs[0] && pairs[1]) return (decimalMark(every) === '.' ? pairs[1] : pairs[0]).trim()
  return cells.length > 0 && decimalMark(every) === '.' && cells.every((c) => /^[-+]?[1-9]\d{0,2}\.\d{3}$/.test(parts(c)!.digits)) ? cells[0].trim() : null
}

export function toNumber(raw: string, mark: Mark, short = false): number | null {
  const p = parts(raw, short)
  if (!p) return null
  return numberOf(p, mark)
}

function numberOf(p: Parts, mark: Mark) {
  const other = mark === '.' ? ',' : '.', digits = p.digits, grouped = (sep: string, whole: string) => new RegExp(`^[-+]?\\d{1,3}(\\${sep}\\d{2,3})*\\${sep}\\d{3}$`).test(whole)
  // 18,4 among numbers such as 22.1 has no thousands in it, so its comma is a decimal one. The same goes the other way round.
  const [whole, ...rest] = digits.split(mark), twice = rest.length > 1 && grouped(mark, digits), strange = whole.includes(other) && !grouped(other, whole) || rest.join('').includes(other)
  const own = !strange ? mark : digits.lastIndexOf(other) > digits.lastIndexOf(mark) && digits.split(other).length === 2 ? other : null
  if (!own) return null
  const plain = twice ? digits.replaceAll(mark, '') : digits.replaceAll(own === '.' ? ',' : '.', '').replace(own, '.')
  const n = Number(p.power ? `${plain}e${p.power}` : plain)
  return Number.isFinite(n) ? n : null
}

// Convert only within a known family, and only when the column actually mixes scales.
const families: Record<string, number>[] = [
  { MB: 1, GB: 1000, TB: 1e6 }, { MiB: 1, GiB: 1024 }, { m: 1, km: 1000 },
  { g: 1, kg: 1000 }, { min: 1, h: 60 },
]
/** 5772 K is a temperature. Nobody shortens thousands of thousands that way. */
const isKelvin = (cells: string[], heading: string) => {
  const cold = cells.filter((c) => /^\s*[-−–]?[\d.,\s]+K\s*$/.test(c))
  return cold.length > 0 && cold.length === cells.filter((c) => !isBlank(c)).length && (/\btemp|kelvin/i.test(heading) || cold.some((c) => /\d{4}|\d[., ]\d{3}/.test(c)))
}
/** Nothing is nothing in any unit, so a bare 0 beside 1.5 kg is no other unit. */
const isNothing = (p: Parts) => !p.unit && !p.money && !/[1-9]/.test(p.digits)
function columnParts(cells: string[], heading = '') {
  const short = shortens(cells), kelvin = isKelvin(cells, heading)
  const read = cells.map(c => { const p = parts(c, short); return p && kelvin ? { ...p, power: p.power - 3, unit: 'K' } : p })
  // Where most of a column is in one currency, a number without it is too, such as the loss in $900, (120), $950.
  const paid = read.flatMap((p) => (p?.money ? [p.money] : [])), bare = read.filter((p) => p && !p.money && !p.unit).length
  const parsed = paid.length > bare && new Set(paid).size === 1 ? read.map((p) => (p && !p.money && !p.unit ? { ...p, money: paid[0] } : p)) : read
  const some = parsed.filter((p) => p && !isNothing(p)), units = [...new Set((some.length ? some : parsed).flatMap(p => p ? [p.money + p.unit] : []))]
  const family = units.length > 1 && families.find(f => units.every(u => Object.hasOwn(f, u)))
  const base = family ? Object.keys(family)[0] : null
  return { parsed, family, units, base }
}

export function mixedUnit(table: string[][], col: number) {
  const { family, units } = columnParts(table.slice(1).map(row => row[col] ?? ''), table[0]?.[col])
  return !family && units.length > 1 ? units.map(u => u || 'no unit').join(', ') : null
}

export function readTable(table: string[][], told: Mark | 'auto' = 'auto'): Data {
  const [head = [], ...rows] = table
  const body = rows.filter((r) => r.some((c) => c.trim()))
  const mark = told === 'auto' ? decimalMark(body.flatMap((r) => r.slice(1))) : told
  const seen = new Set<string>()
  const series: Data['series'] = []
  for (let col = 1; col < head.length; col++) {
    const cells = body.map((r) => r[col] ?? '')
    const { parsed, family } = columnParts(cells, head[col])
    const values = parsed.map(p => {
      if (!p) return null
      const n = numberOf(p, mark)
      if (!family || !n) return n
      const scaled = n * family[p.unit]
      return Number.isFinite(scaled) ? scaled : null
    })
    const filled = cells.filter((c) => !isBlank(c)).length
    if (!filled || values.filter((v) => v !== null).length < filled / 2) continue
    let name = head[col].trim() || `Column ${col + 1}`
    while (seen.has(name)) name += ' (2)'
    seen.add(name)
    series.push({ name, col, values })
  }
  return { cats: apart(body.map((r) => (r[0] ?? '').trim())), series }
}
export interface Words { name: string; col: number; values: string[]; of: Map<string, string>; distinct: string[] }
const known = new WeakMap<string[][], Words[]>()
/** Columns that hold words instead of numbers, such as a region or a kind. `of` finds the word by the row's name. */
export function wordColumns(s: { table: string[][]; mark: Mark | 'auto' }): Words[] {
  const had = known.get(s.table)
  if (had) return had
  const [head = [], ...rows] = s.table, body = rows.filter((r) => r.some((c) => c.trim())), data = dataOf(s), nums = new Set(data.series.map((x) => x.col))
  const out = head.flatMap((h, col) => {
    const values = body.map((r) => (r[col] ?? '').trim())
    if (!col || nums.has(col) || !values.some(Boolean)) return []
    return [{ name: h.trim() || `Column ${col + 1}`, col, values, of: new Map(data.cats.map((c, i) => [c, values[i]])), distinct: [...new Set(values.filter(Boolean))] }]
  })
  known.set(s.table, out)
  return out
}
/** The numbers of a chart, read the way its table is written. */
export const dataOf = (s: { table: string[][]; mark: Mark | 'auto' }) => readTable(s.table, s.mark)

/** What to call a chart in a list. Without a title its columns tell it apart. */
export const nameOf = (s: { title: string; table: string[][]; mark: Mark | 'auto' }) => {
  if (s.title) return s.title
  const names = dataOf(s).series.map((x) => x.name)
  return names.length ? `Untitled, ${names.slice(0, 2).join(' and ')}${names.length > 2 ? ` and ${names.length - 2} more` : ''}` : 'Untitled chart'
}

/** Empty, or one of the usual ways to write "no value". */
export const isBlank = (c: string) => /^([-–—.…:]*|n\/?a|null|nan|none|#n\/a|s\/d|n\/d|n\.\s?d\.?|k\.\s?a\.?|\.\.\.)$/i.test(c.trim())

/** Cells that look like they should count but cannot be read, such as "about 12". */
export function unread(s: { table: string[][]; mark: Mark | 'auto' }): string[] {
  const cols = dataOf(s).series.map((x) => x.col), rows = s.table.slice(1)
  const mark = s.mark === 'auto' ? decimalMark(rows.flatMap((r) => r.slice(1))) : s.mark
  return rows.flatMap((r) => cols.map((c) => r[c] ?? '')).filter((c) => !isBlank(c) && toNumber(c, mark) === null)
}

/** A column that is mostly written in numbers, but in a way that cannot be read, such as 10–20. The chart leaves it out. */
export function skipped(s: { table: string[][]; mark: Mark | 'auto' }): { name: string; cell: string } | null {
  for (const { name, col } of wordColumns(s)) {
    const cells = s.table.slice(1).map((r) => (r[col] ?? '').trim()).filter((c) => !isBlank(c)), mark = s.mark === 'auto' ? '.' : s.mark
    // A sign for numbers that were held back stands in most cells.
    const words = new Set(cells.filter((c) => toNumber(c, mark) === null))
    if (words.size === 1 && cells.some((c) => /\d/.test(c)) && [...words][0].length < 4 && cells.length > 2) return { name, cell: [...words][0] }
    if (cells.filter((c) => /^[^\p{L}\d]*\d/u.test(c) || toNumber(c, mark) !== null).length <= cells.length / 2 || isTime([...new Set(cells), cells[0]])) continue
    return { name, cell: cells.find((c) => toNumber(c, mark) === null) ?? cells[0] }
  }
  return null
}

/** A title can throw off delimiter detection when the numbers below use decimal commas.
 * Only override the CSV reader when semicolons give a more consistent column count. */
function bySemicolon(lines: string[]) {
  const full = lines.filter(Boolean).map((l) => l.replace(/"[^"]*"/g, ''))
  const consistent = (separator: string) => {
    const counts = new Map<number, number>()
    let most = 0
    for (const line of full) {
      const n = line.split(separator).length - 1
      if (!n) continue
      const rows = (counts.get(n) ?? 0) + 1
      counts.set(n, rows)
      most = Math.max(most, rows)
    }
    return most
  }
  const same = consistent(';')
  return same > 1 && same * 2 > full.length && same > consistent(',')
}

export function parseText(text: string): string[][] {
  // A table from a Markdown file, with a line of dashes under its headings. What stands around it is not data.
  const lines = text.split(/\r?\n/).map((l) => l.trim()), under = lines.findIndex((l, i) => i > 0 && l.includes('|') && /^\|?(\s*:?-+:?\s*\|?)+$/.test(l) && lines[i - 1].includes('|'))
  if (under > 0) {
    const row = (l: string) => l.replace(/^\||\|$/g, '').split(/(?<!\\)\|/).map((c) => c.trim().replace(/\\\|/g, '|').replace(/^(\*\*|__|`)(.+)\1$/, '$2')), end = lines.findIndex((l, i) => i > under && !l.includes('|'))
    return square([row(lines[under - 1]), ...lines.slice(under + 1, end < 0 ? undefined : end).map(row)])
  }
  const { data } = Papa.parse<string[]>(text.replace(/^\ufeff?[^\S\t]*/, '').trimEnd(), {
    delimiter: text.includes('\t') ? '\t' : text.includes(';') && bySemicolon(lines) ? ';' : '', skipEmptyLines: 'greedy',
  })
  return square(unsplit(data, lines.filter((l) => l.replace(/[,;]/g, '').trim())))
}

/** A title above comma-separated data may hold a comma of its own, "Spending by category, 2023", which is no border between cells. */
function unsplit(data: string[][], lines: string[]): string[][] {
  const at = data.slice(0, 4).findIndex((r, i) => r.length > 1 && !lines[i]?.includes(', ')), above = lines.slice(0, at)
  if (at < 1 || !above.some((l) => l.includes(', ')) || above.some((l) => /["\t;|]/.test(l))) return data
  const [head, ...body] = data.slice(at), number = (c: string) => toNumber(c, '.') !== null
  // The next line has to be the heading of a table: words over numbers, and as wide as what stands under it.
  if (!body.length || body.some((r) => r.length !== head.length) || !body.some((r) => r.slice(1).some(number))) return data
  if (data.slice(0, at).every((r) => r.length === head.length) && head.some(number)) return data
  return [...above.map((l) => [l.replace(/^\ufeff/, '').replace(/,+$/, '')]), head, ...body]
}

/** Rows kept from pasted or imported data. */
/** Dates, days and steps such as ages have an order of their own, which sorting by size would break. */
export const inOrder = (cats: string[]) => isTime(cats) || isWeek(cats) || cats.filter((c) => /\d/.test(c)).length > cats.length / 2

export const MAX_ROWS = 2000

/** What polls call the row or column with the number of people asked. */
const BASE = /^((un)?weighted\s+)?(bases?|n|sample( size)?|respondents|sample base)\s*(\((n|(un)?weighted|=?\s*100%)\))?$|^(un)?(weighted )?base\s*[:,–-]/i
/** (p) provisional, [note 2] Definition changed, ¹ Includes visits, .. not available. */
const FOOT = /^([([](\p{L}|\d{1,2}|notes?\b[^)\]]*)[)\]]|\.{2,3}|\*+|[⁰¹²³⁴-⁹]+|[†‡§]+)\s*\p{L}{3}/iu
/** 1 Includes evening visits. Only without numbers beside it, or it is a name. */
const NUMBERED = /^\d{1,2}[.)]?\s+\p{L}{3,}\s+\p{L}/u
/** Pasted or imported text as a table with a header row, no longer than a chart can use. */
/** A mark that sends the reader to a footnote. */
const SIGN = /^(\*+|[⁰¹²³⁴-⁹]+|[†‡§]+|\((?:\p{L}|\d{1,2})\)|\[(?:\p{L}|\d{1,2})\])\s*\p{L}/u
/** Footnotes stand beside the source, which then is not all a source. */
export const credited = (source: string, foot: string[]) => [source, ...foot].filter(Boolean).reduce((a, b) => (a ? a + (/[.!?]$/.test(a) ? ' ' : '. ') : '') + b, '')
export const isFootnote = (source: string) => SIGN.test(source)

/** A semicolon between cells leaves the comma free for decimals, so 18.142 is eighteen thousand there. */
export const markOf = (text: string): Mark | 'auto' => !text.includes('\t') && /^[^;\n]*;[^;\n]*(;|$)/m.test(text) && unclear(parseText(text))?.includes('.') ? ',' : 'auto'

export function readPaste(text: string): { left: string[]; foot: string[]; table: string[][]; total: number; named: boolean; source: string; full: string[][]; title: string; about: string } {
  const pasted = parseText(text), lines = pasted.filter((r) => r.length === 1 && r[0].trim()).map((r) => r[0].trim())
  // One column of numbers needs no names: each row is one of many.
  const single = lines.length > 3 && lines.length === pasted.length && lines.slice(1).every((c) => isBlank(c) || toNumber(c, '.') !== null), headed = single && toNumber(lines[0], '.') === null
  const rows = single ? [['', headed ? lines[0] : 'Value'], ...lines.slice(headed ? 1 : 0).map((c, i) => [`Row ${i + 1}`, c])] : pasted
  // Published tables often end with where they come from. That is not a row of data.
  let source = ''
  // Eurostat explains its signs below the table.
  const signs = rows.findIndex((r) => /^special values?:?$/i.test(r[0].trim()))
  if (signs > 1) rows.splice(signs)
  // Neither is an explanation of its signs, such as : = not available, nor its footnotes, such as (p) provisional. They come in any order.
  const notes: string[] = []
  const alone = (r: string[]) => r.length > 1 && r.slice(1).every((c) => !c.trim())
  while (rows.length > 2) {
    const last = rows.at(-1)!, first = last[0].trim(), said = /^(?:source|sources|fuente|quelle|fonte|data from database)\s*[:.]\s*(.+)/i.exec(first)
    if (alone(last) && said) source = said[1]
    else if (!(alone(last) && /^(note|notes|nota|notas|last updated)\s*[:.]|^\S{1,3}\s*=\s*\p{L}/iu.test(first)) && !(alone(last) && NUMBERED.test(first)) && !(FOOT.test(first) && last.slice(1).every((c) => toNumber(c, '.') === null))) break
    else notes.unshift(first)
    rows.pop()
  }
  // The number of people asked is no answer to the question above it.
  const told = (r: string[]) => r.slice(1).filter((c) => c.trim())
  for (let i = rows.length - 1; i > 0; i--) if (BASE.test(rows[i][0].trim()) && told(rows[i]).length && told(rows[i]).every((c) => !c.includes('%') && toNumber(c, '.') !== null) && rows.slice(1).filter((r) => told(r).length && told(r).every((c) => c.includes('%'))).length >= 2) notes.push(rows.splice(i, 1)[0].filter((c) => c.trim()).join(' '))
  // Skip titles and empty rows above the table: only their first cell is filled.
  const lone = (row: string[]) => row.slice(1).every((c) => !c.trim())
  const top = rows[0]?.length > 1 ? rows.findIndex((row) => !lone(row)) : 0
  // The first line above the table is its name, and a line that says what the numbers are goes with it.
  const above = rows.slice(0, Math.max(0, top)).map((r) => r[0].trim()).filter(Boolean), said = (t: string) => t.replace(/\s*\[[\w$.-]+\]\s*$/, '').replace(/^(table|figure|chart|tabla|cuadro|gráfico|tabelle|abbildung|tableau|graphique)\s+[A-Z]?\d+(?:[.-]\d+)*[a-z]?\s*[:.–-]?\s+/i, ''), unit = above.map((t) => /^(?:unit(?: of measure)?|units|unidad(?:es)?|einheit|unité)\s*[:.]\s*(.+)/i.exec(t)?.[1] ?? (isUnitLine(t) ? t.replace(/^\((.*)\)$/, '$1').replace(/^./, (c) => c.toUpperCase()) : undefined)).find(Boolean) ?? ''
  const title = above.map(said).find((t) => /\p{L}{3}/u.test(t) && t.length < 200 && !/^[^:]{2,30}:\s/.test(t) && !isUnitLine(t)) ?? ''
  // Another line under the title explains it, when it does not give the unit.
  const below = above.slice(above.findIndex((t) => said(t) === title) + 1).find((t) => title && /\p{L}{3}/u.test(t) && t.length < 200 && !/^[^:]{2,30}:\s/.test(t) && !isUnitLine(t)) ?? ''
  const kept = square(rows.slice(Math.max(0, top))), filled = (kept[0] ?? []).map((_, i) => !i || kept.some((r) => r[i].trim()))
  const all = unnumbered(oneHeading(kept.map((r) => r.filter((_, i) => filled[i]))))
  // Eurostat's names for these two are longer than any chart has room for.
  for (const r of all) for (const i of [0, ...(r === all[0] ? r.keys() : [])]) if (r[i]) r[i] = r[i].replace(/^Germany \(until 1990 former territory of the FRG\)$/, 'Germany').replace(/^European Union - (\d\d) countries \((?:from )?[\d-]+\)$/, 'European Union ($1)')
  // The World Bank heads its years as 2020 [YR2020].
  if (all[0]) all[0] = all[0].map((c) => c.replace(/^(\d{4}) \[YR\1\]$/, '$1'))
  const mark = decimalMark(all.flatMap((r) => r.slice(1)))
  const head = (all[0] ?? []).slice(1)
  const year = (c: string) => /^(1\d|20|21)\d\d$/.test(c.trim().replace(UNSURE, ''))
  // 45 (12%) under Drug, n (%) is read as 45, which is the n and not the %.
  for (const i of (all[0] ?? []).keys()) if (i && all.slice(1).filter((r) => /\d\s*\([\d.,]+\s?%?\)\s*$/.test(r[i])).length > all.slice(1).filter((r) => !isBlank(r[i])).length / 2) all[0][i] = all[0][i].replace(/\s*(?:\(\s*%\s*\)|\[\s*%\s*\]|,\s*%)\s*$/, '')
  // Numbers over numbers are data, not names. Years are the exception: they often head columns.
  const unnamed = head.length > 0 && head.every((c) => toNumber(c, mark) !== null && !/[a-z]/i.test(c)) && !head.every(year)
  const table = unnamed ? [['', ...head.map((_, i) => (head.length === 1 ? 'Value' : `Series ${i + 1}`))], ...all] : all
  // A footnote whose mark is on a name goes with the chart. The rest are about numbers, which show no marks.
  const names = [...(table[0] ?? []), ...table.map((r) => r[0])], called = (n: string) => { const sign = SIGN.exec(n)?.[1]; return !!sign && n.length < 160 && names.some((c) => c.trim().endsWith(sign)) }
  return { left: notes.filter((n) => !called(n)), foot: notes.filter(called), table: table.slice(0, MAX_ROWS + 1), total: Math.max(0, table.length - 1), named: unnamed, source, full: table, title, about: unit || below }
}

/** Rows that are only counted, 1 2 3, have their names in the next column. A sum below them has no number. */
function unnumbered(rows: string[][]): string[][] {
  const [head, ...body] = rows, count = body.map((r) => r[0].trim()).filter(Boolean), names = body.map((r) => (r[1] ?? '').trim())
  const counted = head?.length > 2 && /^(#|no\.?|nr\.?|n[º°])?$/i.test(head[0].trim()) && count.length > 1 && count.length >= body.length - 1 && count.every((c, i) => c.replace(/\.$/, '') === String(i + 1))
  return counted && names.every((n) => /\p{L}/u.test(n) && toNumber(n, '.') === null) && new Set(names).size === names.length ? rows.map((r) => r.slice(1)) : rows
}

/** Some tables have two rows of headings: a unit under each name, or names that span several columns. Charts have room for one. */
function oneHeading(rows: string[][]): string[][] {
  // Eurostat says under its years that the rows are places.
  if (rows.length > 3 && /^(geo|time)\b.*\((labels|codes)\)$/i.test(rows[1][0].trim()) && rows[1].slice(1).every((c) => !c.trim())) rows = [rows[0], ...rows.slice(2)]
  const [first, second, third] = rows, said = (r: string[]) => r.slice(1).filter((c) => c.trim())
  if (!third || said(second).length < Math.max(1, second.length / 2) || (first[0].trim() && second[0].trim())) return rows
  const spans = said(first).length < first.length - 1, year = (c: string) => /^(19|20)\d\d$/.test(c.trim())
  if (!said(second).every((c) => parts(c) === null || (spans && year(c))) || !said(third).some((c) => parts(c) !== null)) return rows
  let last = ''
  return [first.map((c, i) => {
    if (!i) return c.trim() || second[0]
    last = c.trim() || last
    const under = second[i].trim()
    return !under || !last ? last || under : spans ? `${last}, ${under}` : `${last} (${under})`
  }), ...rows.slice(2)]
}

/** The unit every number in the table carries, such as €, % or kg, and whether they come shortened. */
export function readUnit(table: string[][]): { prefix: string; suffix: string; compact: boolean } {
  const cols = readTable(table).series.map((x) => x.col)
  const all = cols.flatMap(col => {
    const cells = table.slice(1).map(r => r[col] ?? '')
    const { parsed, base } = columnParts(cells, table[0]?.[col])
    return parsed.map((part, i) => ({ c: cells[i], p: part && base ? { ...part, unit: base } : part }))
  }), some = all.filter(({ p }) => p && !isNothing(p)), read = (some.length ? some : all).map(({ c, p }) => {
    const after = p?.money ? c.search(MONEY) > c.search(/\d/) : false
    return p && { prefix: after ? '' : /\p{L}\.?$/u.test(p.money) ? p.money + '\u00a0' : p.money, suffix: p.unit === '%' ? '%' : after || p.unit ? '\u00a0' + (after ? p.money : p.unit) : '', short: /\d\s*(k|m|mn|mln|bn|b|tn)\s*(\p{Sc}|\p{Lu}{3})?$/iu.test(c) && !p.unit }
  }).filter((x) => x !== null)
  const same = new Set(read.map((x) => x.prefix + '|' + x.suffix)).size === 1
  return { prefix: same ? read[0].prefix : '', suffix: same ? read[0].suffix : '', compact: read.length > 0 && read.every((x) => x.short) }
}

/** Words that measure. Anything else in brackets, such as (from 2020) or (men), says which one it is and not in what. */
const MEASURE = /^(per|of|in|a|an|and|usd|eur|gbp|chf|jpy|cny|sek|nok|dkk|pln|inr|brl|mxn|cad|aud|percent|percentage|cent|pct|pp|pts?|points?|index|years?|months?|weeks?|days?|hours?|hrs?|h|hr|min|mins|minutes?|s|sec|secs|seconds?|ms|mm|cm|dm|m|km|ft|in|mi|miles?|ha|hectares?|acres?|mg|g|kg|t|kt|mt|gt|tonnes?|tons?|lbs?|oz|ml|cl|l|litres?|liters?|barrels?|w|kw|mw|gw|tw|wh|kwh|mwh|gwh|twh|j|kj|mj|gj|tj|pj|c|f|k|kcal|cal|db|hz|khz|mhz|ghz|kb|mb|gb|tb|people|persons?|inhabitants|capita|households|thousands?|millions?|billions?|trillions?|hundred|mn|bn|tn|mio|mrd|tsd|años|meses|días|horas|minutos|personas|habitantes|miles|millones|jahre?|tage|stunden|personen|einwohner|ans|jours|heures|personnes|habitants|co2|co2e|nm|knots|kn|mph|kph|bar|hpa|ppm|ppb|x|\d[\d,.]*)$/i
const measures = (u: string) => /[^\d\s.,-]/.test(u) && (/[%‰€$£¥°²³µ/]/.test(u) || (!/\b(1[89]|20)\d\d\b/.test(u) && u.trim().split(/[\s.-]+/).filter(Boolean).every((w) => MEASURE.test(w))))
const inBrackets = (name: string) => { const u = /[([]([^()[\]]{1,24})[)\]]\s*$/.exec(name)?.[1]; return u && measures(u) ? u : undefined }
/** A line above a table that says what its numbers are, such as £ million, Thousands of households or (in millions of euros), seasonally adjusted. */
const isUnitLine = (t: string) => { const u = t.replace(/^\((.*)\)$/, '$1').split(',')[0].trim(); return u.length > 0 && u.length < 50 && u.split(/[\s.-]+/).filter(Boolean).every((w) => MEASURE.test(w) || /^(%|\p{Sc}|\p{Sc}(m|bn|tn|k)|euros?|dollars?|pounds?|units|jobs|homes|dwellings|current|constant|prices)$/iu.test(w)) && !/^\d+$/.test(u) }
/** Rent, €/m² has a unit, and Smokers, men has not. */
const afterComma = (name: string) => { const u = /,\s*([^,]{1,16})$/.exec(name)?.[1].trim(); return u && !/^(in|a|an|and|of|per|x|people|persons?|households|\d.*)$/i.test(u) && measures(u) ? u : undefined }
/** The unit a heading gives, as in Rent (€) or Share of GDP, %. */
export const headingUnit = (name: string) => /\b(n|no|number|count|frequency)\.?\s*[([]\s*%\s*[)\]]\s*$/i.test(name) ? '' : (inBrackets(name) ?? afterComma(name) ?? (/%/.test(name) ? '%' : '')).trim()
/** The different units of the columns, each with the first column that has it. Fewer than two when they can share an axis. */
export function unitsOf(s: { table: string[][]; mark: Mark | 'auto' }, names: string[]): { unit: string; name: string }[] {
  const all = names.flatMap((name) => { const u = unitOf(s, name), unit = headingUnit(name) || (u ? u.prefix + u.suffix : '').trim(); return [{ unit: unit || 'plain numbers', name }] })
  return all.filter((x, i) => all.findIndex((y) => y.unit.toLowerCase() === x.unit.toLowerCase()) === i)
}
const LOW = /\b(low|lower|lo|min|minimum|lcl|inferior|untere?|basse?|p5|p10)\b/i, HIGH = /\b(high|upper|hi|max|maximum|ucl|superior|obere?|haute?|p90|p95)\b/i
/** An estimate with the ends of its range beside it: the columns and which is which. */
export function interval(d: Data): { value: string; low: string; high: string } | null {
  const low = d.series.filter((x) => LOW.test(x.name)), high = d.series.filter((x) => HIGH.test(x.name)), rest = d.series.filter((x) => !low.includes(x) && !high.includes(x))
  if (low.length !== 1 || high.length !== 1 || !rest.length) return null
  const fits = rest[0].values.every((v, i) => { const [a, b] = [low[0].values[i], high[0].values[i]]; return v === null || a === null || b === null || (a <= v && v <= b) })
  return fits ? { value: rest[0].name, low: low[0].name, high: high[0].name } : null
}
/** Percentages, prices and averages. Adding them up means nothing, so they are no parts of a whole. */
export function isRate(s: { table: string[][]; mark: Mark | 'auto' }, x: Data['series'][number]): boolean {
  const u = headingUnit(x.name) || (unitOf(s, x.name)?.suffix ?? readUnit(s.table).suffix).trim(), sum = x.values.reduce<number>((a, v) => a + (v ?? 0), 0)
  if (/^%|percent|per cent/.test(u)) return sum < 97 || sum > 103
  return /\b(rate|per|average|avg|mean|median|index|price|rent|density|tasa|tasas|media|precio|alquiler|[íi]ndice|taux|prix|moyenne|quote|preis|miete)\b/i.test(x.name) || /\//.test(u)
}

/** The unit of one column, for tables whose columns are in different units. */
export function unitOf(s: { table: string[][]; mark: Mark | 'auto' }, name: string) {
  const all = readUnit(s.table), col = dataOf(s).series.find((x) => x.name === name)?.col
  // One unit for the whole table is a setting of the chart.
  return all.prefix || all.suffix || col === undefined ? null : readUnit(s.table.map((r) => [r[0], r[col] ?? '']))
}

export function square(rows: string[][]): string[][] {
  const w = Math.max(0, ...rows.map((r) => r.length))
  return rows.map((r) => Array.from({ length: w }, (_, i) => r[i] ?? ''))
}

export const transpose = (t: string[][]) => (t[0] ?? []).map((_, c) => t.map((r) => r[c] ?? ''))

const MONTHS: string[][] = [
  ['january', 'enero'], ['february', 'febrero'], ['march', 'marzo'], ['april', 'abril'], ['may', 'mayo'], ['june', 'junio'],
  ['july', 'julio'], ['august', 'agosto'], ['september', 'septiembre'], ['october', 'octubre'], ['november', 'noviembre'], ['december', 'diciembre'],
]
for (const [i, more] of 'gennaio janvier januar janner janeiro,febbraio fevrier februar fevereiro,mars marz marco,aprile avril,maggio mai maio,giugno juin juni junho,luglio juillet juli julho,aout,settembre septembre setembro,ottobre octobre oktober outubro,novembre novembro,dicembre decembre dezember dezembro'.split(',').entries()) MONTHS[i].push(...more.split(' '))
const month = (w: string) => (w.length < 3 ? -1 : MONTHS.findIndex((names) => names.some((n) => n.startsWith(w))))
const DAY = 864e5
/** Stands in for a year that is not written. */
const NO_YEAR = 2001

/** What statistics offices put after a period that may still change, such as 2024 (est.), 2024 p or 2024*. */
const UNSURE = /\s*\((?:est|estimated?|prov|provisional|prel|preliminary|proj|projected|projection|fcst|forecast|e|p|f|r)\.?\)$|\s*\[(?:[a-z]|note \d+|\d)\]$|\s+(?:est|prov|prel)\.?$|(?<=\b(?:19|20)\d\d)\s?[pefr]$|(?<=\d)\*+$/i
/** A label as a moment, or null when it is not a date. `dayFirst` settles 3/4/2025. */
function moment(label: string, dayFirst: boolean): number | null {
  // Without accents, and without the small words of 1st January or 5 de enero de 2024.
  const whole = bare(label).trim().toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(UNSURE, '').replace(/\b(\d{1,2})(?:st|nd|rd|th|er|\.)(?=\s)/, '$1').replace(/\b(\d{1,2})(?:st|nd|rd|th),/, '$1,').replace(/\s+(?:de|del)\s+/g, ' ')
  const time = /^(.*\d)(?:t|,?\s+)([01]?\d|2[0-3]):([0-5]\d)(?::([0-5]\d)(?:\.\d+)?)?\s*(am|pm)?(?:z|\s*utc|[+-]\d\d:?\d\d)?$/.exec(whole)
  if (time) {
    const day = moment(time[1], dayFirst)
    return day === null ? null : day + ((time[5] ? (+time[2] % 12) + (time[5] === 'pm' ? 12 : 0) : +time[2]) * 3600 + +time[3] * 60 + +(time[4] ?? 0)) * 1000
  }
  // Quarters, months and halves as statistics offices write them: 2023T4, 1T 2023, 2024M03, 2023-S1.
  const c = whole.replace(/^(\d{4})[\s/-]*t([1-4])$/, '$1-q$2').replace(/^t([1-4])[\s/-]*'?(\d{4}|\d{2})$/, 'q$1 $2').replace(/^([1-4])\s*[ºo°.]?\s*(?:t|q|trim\.?|trimestre|quarter)[\s/-]*'?(\d{4}|\d{2})$/, 'q$1 $2')
    .replace(/^(\d{4})[\s/-]*m(\d{1,2})$/, '$1-$2').replace(/^(\d{4})[\s/-]*s([12])$/, '$1-h$2').replace(/^(?:s([12])|([12])\s*[ºo°.]?\s*[sh])[\s/-]*'?(\d{4}|\d{2})$/, 'h$1$2 $3')
  const year = (y?: string) => (!y ? NO_YEAR : y.length === 2 ? 2000 + +y - (+y > 60 ? 100 : 0) : +y)
  const at = (y: number, m: number, d = 1) => {
    const t = new Date(Date.UTC(y, m, d))
    return m >= 0 && t.getUTCMonth() === m && t.getUTCDate() === d ? t.getTime() : null
  }
  let m: RegExpExecArray | null
  if ((m = /^(\d{4})年(?:(\d{1,2})月(?:(\d{1,2})日?)?)?$/.exec(c))) return at(+m[1], +(m[2] ?? 1) - 1, +(m[3] ?? 1))
  // Weeks begin on the Monday of the week that holds 4 January.
  const week = (y: number, w: number) => { const jan = new Date(Date.UTC(y, 0, 4)); return w >= 1 && w <= 53 ? Date.UTC(y, 0, 4 - ((jan.getUTCDay() + 6) % 7) + (w - 1) * 7) : null }
  if ((m = /^(\d{4})[\s-]*(?:w|week|wk|kw)\s*(\d{1,2})$/.exec(c))) return week(+m[1], +m[2])
  if ((m = /^(?:w|week|wk|kw|semana|sem)\.?\s*(\d{1,2})(?:[\s,/-]+(\d{4}))?$/.exec(c))) return week(year(m[2]), +m[1])
  if ((m = /^fy\s*'?(\d{4}|\d{2})$/.exec(c))) return at(year(m[1]), 0)
  if ((m = /^h([12])[\s/-]*'?(\d{4}|\d{2})$/.exec(c))) return at(year(m[2]), +m[1] * 6 - 6)
  if ((m = /^(\d{4})[\s/-]*h([12])$/.exec(c))) return at(+m[1], +m[2] * 6 - 6)
  if ((m = /^((?:19|20)\d{2})(0[1-9]|1[0-2])$/.exec(c))) return at(+m[1], +m[2] - 1)
  if ((m = /^[12]\d{3}$/.exec(c))) return at(+m[0], 0)
  if ((m = /^(\d{4})[-/.](\d{1,2})(?:[-/.](\d{1,2}))?$/.exec(c))) return at(+m[1], +m[2] - 1, m[3] ? +m[3] : 1)
  if ((m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4}|\d{2})$/.exec(c))) return dayFirst ? at(year(m[3]), +m[2] - 1, +m[1]) : at(year(m[3]), +m[1] - 1, +m[2])
  if ((m = /^q([1-4])(?:[\s/-]*'?(\d{4}|\d{2}))?$/.exec(c))) return at(year(m[2]), (+m[1] - 1) * 3)
  if ((m = /^(\d{4})[\s/-]*q([1-4])$/.exec(c))) return at(+m[1], (+m[2] - 1) * 3)
  if ((m = /^([a-z]+)\.?(?:[\s/-]*'?(\d{4}|\d{2}))?$/.exec(c))) return at(year(m[2]), month(m[1]))
  if ((m = /^([a-z]+)\.?\s+(\d{1,2})(?:,?\s+(\d{4}))?$/.exec(c))) return at(year(m[3]), month(m[1]), +m[2])
  if ((m = /^(\d{1,2})[\s-]+([a-z]+)\.?(?:[\s-]+(\d{4}|\d{2}))?$/.exec(c))) return at(year(m[3]), month(m[2]), +m[1])
  return null
}

/** Years that run into the next, such as 2023/24. */
const isSeason = (c: string) => { const m = /^(\d{4})\s*[-/–]\s*(\d{2}|\d{4})$/.exec(bare(c).trim().replace(UNSURE, '')); return !!m && +m[2] % 100 === (+m[1] + 1) % 100 }
/** Periods with a name of their own. A month or a day in its place would say something else. */
const ownPeriods = (cats: string[]) => cats.every(isSeason) || cats.some((c) => /(^|[\s\d-])(w|week|wk|kw|semana|sem|fy|h|s)\.?\s*'?\d/i.test(c) && !/\d:\d/.test(c))
/** Dates that all close a month, as in accounts. */
export const closesMonths = (ts: number[]) => ts.length > 1 && ts.every((t) => new Date(t + DAY).getUTCDate() === 1)
/**
 * Whether 3/4/2025 is 3 April. A number above 12 settles it. Otherwise it is the order in which the
 * dates run on, at even steps. `sure` is false when both do.
 */
export function dayOrder(cats: string[]): { dayFirst: boolean; sure: boolean } {
  const found = cats.map((c) => /^(\d{1,2})([-/.])(\d{1,2})[-/.]\d/.exec(bare(c).trim())).filter((m) => m !== null)
  if (found.some((m) => +m[3] > 12)) return { dayFirst: false, sure: true }
  if (!found.length || found.some((m) => +m[1] > 12 || m[2] === '.')) return { dayFirst: true, sure: true }
  const [day, month] = [true, false].map((dayFirst) => {
    const ts = cats.map((c) => moment(c, dayFirst) ?? 0), gaps = ts.slice(1).map((t, i) => t - ts[i]).filter(Boolean), up = gaps.filter((g) => g > 0).length, sizes = gaps.map(Math.abs)
    return { turns: Math.min(up, gaps.length - up), uneven: gaps.length ? Math.max(...sizes) / Math.min(...sizes) : 1 }
  })
  if (!day.turns !== !month.turns) return { dayFirst: !day.turns, sure: true }
  const ratio = day.uneven / month.uneven
  return { dayFirst: !(ratio > 2), sure: found.every((m) => m[1] === m[3]) || ratio > 2 || ratio < 0.5 }
}
function moments(cats: string[], by = cats): number[] | null {
  const seasons = cats.length > 1 && cats.every(isSeason), { dayFirst } = dayOrder(by)
  const out = cats.map((c) => (seasons ? Date.UTC(+c.trim().slice(0, 4), 0) : moment(c, dayFirst)))
  return out.length > 1 && out.every((t) => t !== null) ? out as number[] : null
}
/** Dates such as 3/4/2025 written so that they can be read in one way only. */
export const plainDates = (cats: string[], dayFirst: boolean) => cats.map((c) => { const t = moment(c, dayFirst); return t === null ? c : new Date(t).toISOString().slice(0, 10) })
/** A date label written another way, or null when it has no date in it. */
export function writeDates(cats: string[], as: 'year' | 'month' | 'day' | 'full', locale: string): string[] | null {
  const ts = moments(cats)
  if (!ts) return null
  const parts: Record<string, Intl.DateTimeFormatOptions> = {
    year: { year: 'numeric' }, month: { month: 'short', year: 'numeric' }, day: { day: 'numeric', month: 'short' }, full: { day: 'numeric', month: 'short', year: 'numeric' },
  }
  // A year that was never written must not appear.
  const { year, ...rest } = parts[as]
  const undated = ts.every((t) => new Date(t).getUTCFullYear() === NO_YEAR) && !cats.some((c) => c.includes(String(NO_YEAR)))
  if (undated && !Object.keys(rest).length) return null
  const f = new Intl.DateTimeFormat(locale === 'en-US' ? 'en-GB' : locale, { ...(undated ? rest : { ...rest, ...(year && { year }) }), timeZone: 'UTC' })
  return ts.map((t) => f.format(t))
}
/** Labels as people read them. Dates written for computers, such as 2024-03-01, are rewritten unless the user chose a style. */
export function sayCats(cats: string[], as: 'typed' | 'year' | 'month' | 'day' | 'full', locale: string): string[] {
  if (as !== 'typed') return writeDates(cats, as, locale) ?? cats
  const own = cats.map(bare)
  // 13/01/2024 has one reading. 03/04/2024 on its own has two, so that stays as it was typed.
  if (cats.length > 1 && own.every((c) => /^\d{1,2}[/.-]\d{1,2}[/.-]\d{4}$/.test(c)) && dayOrder(own).sure) return writeDates(cats, 'full', locale) ?? cats
  if (!cats.length || !own.every((c) => /^\d{4}-\d\d(-\d\d)?$/.test(c)) || own.every(isSeason)) return cats
  const months = own.every((c) => c.length === 7 || c.endsWith('-01'))
  return writeDates(cats, cats.length > 1 && own.every((c) => c.endsWith('-01-01')) ? 'year' : months ? 'month' : 'full', locale) ?? cats
}
/** Steps a time axis can take, from a quarter of an hour to a century: `[days, 0]` or `[0, months]`. */
const STEPS: [number, number][] = [...[1 / 96, 1 / 24, 1 / 8, 1 / 4, 1 / 2].map((d): [number, number] => [d, 0]), [1, 0], [7, 0], [14, 0], [0, 1], [0, 2], [0, 3], [0, 6], ...[1, 2, 5, 10, 20, 50, 100].map((y): [number, number] => [0, y * 12])]

/**
 * Ticks at the start of days, weeks, months or years, finest step first. The year is written
 * apart where it changes, so it is always known without being repeated.
 * `snap` is for columns, which stand for a date each: a tick moves to the next column and
 * takes the date of that column, so no column is ever named after another day.
 */
export function calendar(cats: string[], ts: number[], as: 'typed' | 'year' | 'month' | 'day' | 'full', locale: string, snap = false): { t: number; text: string; year?: string }[][] {
  if (ownPeriods(cats)) return []
  const from = Math.min(...ts), to = Math.max(...ts), undated = !writeDates(cats, 'year', locale), quarters = cats.every((c) => /^(\d{4}[\s/-]*)?[qt][1-4]\b|^[1-4]\s*[ºo°.]?\s*[qt]/i.test(c.trim())), q = cats.some((c) => /q/i.test(c)) ? 'Q' : 'T'
  const write = (t: number, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(locale === 'en-US' ? 'en-GB' : locale, { ...o, timeZone: 'UTC' }).format(t)
  // Rows a month apart have no days to show, and rows a year apart no months.
  const near = Math.min(...[...ts].sort((a, b) => a - b).slice(1).map((t, i, all) => t - (i ? all[i - 1] : from)))
  const yearly = ts.every((t) => new Date(t).getUTCMonth() === 0 && new Date(t).getUTCDate() === 1)
  return STEPS.filter(([d, m]) => ((d ? d * DAY : m * 30.5 * DAY) >= near * 0.99 || (snap && m > 0 && !yearly)) && !(as === 'month' && d) && !(as === 'year' && m < 12) && !(undated && m >= 12)).flatMap((step) => (snap ? [[...step, true], [...step, false]] as const : [[...step, false]] as const)).map(([d, m, early]) => {
    let at: number[] = []
    // 1 January 1970 was a Thursday, so weeks start four days later, on a Monday.
    if (d) { const step = Math.round(d * DAY); for (let t = Math.ceil((from - 4 * DAY) / step) * step + 4 * DAY; t <= to && at.length < 400; t += step) at.push(t) }
    else {
      const a = new Date(from), start = a.getUTCFullYear() * 12 + a.getUTCMonth() + (a.getUTCDate() > 1 && !early ? 1 : 0)
      const month = (k: number) => Date.UTC(Math.floor(k / 12), k % 12)
      for (let k = (early ? Math.floor : Math.ceil)(start / m) * m; month(k) <= to; k += m) at.push(month(k))
    }
    if (snap) at = [...new Set(at.map((t) => ts.find((q) => q >= t)!))]
    let year = -1, day = -1
    return at.map((t) => {
      const y = new Date(t).getUTCFullYear(), fresh = y !== year && !undated, today = Math.floor(t / DAY)
      year = y
      if (d && d < 1) {
        // Hours carry the date where a new day starts.
        const turned = today !== day
        day = today
        return { t, text: turned ? write(t, { day: 'numeric', month: 'short', ...(t % DAY && { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }) }) : write(t, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }) }
      }
      if (as !== 'typed') return { t, text: write(t, { ...(as !== 'year' && { month: 'short' }), ...((as === 'day' || as === 'full') && { day: 'numeric' }), ...(as !== 'day' && !undated && { year: 'numeric' }) }) }
      if (m >= 12) return { t, text: String(y) }
      if (quarters && !d) return { t, text: `${q}${Math.floor(new Date(t).getUTCMonth() / 3) + 1}`, ...(fresh && { year: String(y) }) }
      return { t, text: write(t, { month: 'short', ...(d && { day: 'numeric' }) }), ...(fresh && { year: String(y) }) }
    })
  })
}
/** When something typed happened, read the way the labels are. */
export function momentIn(cats: string[], typed: string): number | null {
  const all = moments([...cats, typed], cats)
  return all && isTime(cats) ? all.at(-1)! : null
}
/** Whether an event can be placed: on a label, or on a date between the first and the last. */
export function canPlace(cats: string[], typed: string): boolean {
  if (cats.includes(typed)) return true
  const at = typed.trim() ? momentIn(cats, typed) : null, all = timesOf(cats)
  return at !== null && !!all && at > Math.min(...all) && at <= Math.max(...all)
}
export const isTime = (cats: string[]) => moments(cats) !== null

/** When each label happened, for placing points by date. Null when the dates cannot be put in order. */
export function timesOf(cats: string[]): number[] | null {
  const ts = moments(cats)
  if (!ts) return null
  // Months without a year run on into the next one.
  if (ts.every((t) => new Date(t).getUTCFullYear() === NO_YEAR)) {
    let turns = 0
    for (let i = 1; i < ts.length; i++) {
      ts[i] = Date.UTC(NO_YEAR + turns, new Date(ts[i]).getUTCMonth(), new Date(ts[i]).getUTCDate())
      if (ts[i] <= ts[i - 1]) { turns++; ts[i] = Date.UTC(NO_YEAR + turns, new Date(ts[i]).getUTCMonth(), new Date(ts[i]).getUTCDate()) }
    }
    if (turns > Math.max(1, ts.length / 4)) return null
  }
  return new Set(ts).size === ts.length ? ts : null
}

/** The day of each label, counted from 1970, for a calendar. Days may repeat, but without a year their weekday is unknown. */
export function daysOf(cats: string[]): number[] | null {
  const ts = moments(cats)
  // Months and years are no days.
  if (ts && ts.length > 2 && [...ts].sort((a, b) => a - b).every((t, i, l) => !i || t - l[i - 1] >= 28 * 864e5)) return null
  return ts && !ts.some((t) => new Date(t).getUTCFullYear() === NO_YEAR) ? ts.map((t) => Math.floor(t / 864e5)) : null
}

/** Two columns so far apart in size that one axis cannot show both, such as income and age. */
export function unlike({ series }: Pick<Data, 'series'>, times = 50): [string, string] | null {
  const mid = (x: Data['series'][number]) => { const v = x.values.filter((n) => n !== null && n !== 0).map((n) => Math.abs(n!)).sort((a, b) => a - b); return v[v.length >> 1] ?? 0 }
  const sized = series.map((x) => ({ name: x.name, mid: mid(x) })).filter((x) => x.mid > 0).sort((a, b) => b.mid - a.mid)
  const small = sized.at(-1)
  return small && sized[0].mid > small.mid * times ? [sized[0].name, small.name] : null
}

/** The one to leave out when two columns cannot share an axis: the one that stands apart from all the others. */
export function outlier(series: Data['series']): string | null {
  const pair = unlike({ series })
  return pair && series.length > 2 ? unlike({ series: series.filter((x) => x.name !== pair[0]) }) ? pair[1] : pair[0] : null
}

const WEEK = ['monday lunes', 'tuesday martes', 'wednesday miércoles miercoles', 'thursday jueves', 'friday viernes', 'saturday sábado sabado', 'sunday domingo'].map((d) => d.split(' '))
/** Labels with an order of their own that is not a date, so they are never sorted by size. */
export const isWeek = (cats: string[]) => cats.length > 2 && cats.every((c) => { const x = bare(c).trim().toLowerCase().replace('.', ''); return x.length > 1 && WEEK.some((d) => d.some((n) => n.startsWith(x))) })

export const WHEN = /^(year|date|time|period|month|quarter|week|day|a[ñn]o|fecha|per[ií]odo|mes|trimestre|jahr|ann[ée]e|anno|ano)(\b|_)/i
/** A column of years, which are written without a comma. */
export const isYears = (name: string, values: number[]) => values.length > 0 && ((WHEN.test(name.trim()) && values.every((v) => Number.isInteger(v) && v >= 1000 && v < 3000)) || (LIFE.test(name.trim()) && values.every((v) => Number.isInteger(v) && v >= 1500 && v <= 2100)))
/** What begins or ends in a year. */
const LIFE = /^(start(ed)?|end(ed)?|began|begin|finish(ed)?|born|birth|died|death|founded|opened|closed|built|since|until|launched|inicio|fin|nacimiento|muerte|fundaci[oó]n|desde|hasta|beginn|ende|geboren|gestorben|naissance|mort|d[ée]but)\b(?!.*[(%$€£])/i

/** Whether most dates follow the one before by a single day. */
const isDaily = (cats: string[]) => { const t = daysOf(cats); return !!t && t.filter((v, i) => i && Math.abs(v - t[i - 1]) === 1).length > cats.length * 0.6 }

const SEX = /^(men|women|males?|females?|hombres?|mujeres?|varones|hommes?|femmes?|m[äa]nner|frauen|uomini|donne|homens|mulheres)\b/i
/** Chart types that suit this data, best first. */
/** Two columns that are the same thing at two times. */
const YEAR = /\b(19|20)\d\d\b/
const periods = ({ series }: Data) => series.length === 2 && series.every((x) => YEAR.test(x.name)) && series[0].name.replace(YEAR, '').trim() === series[1].name.replace(YEAR, '').trim() && series[0].name !== series[1].name
/** Two or more years across the top, with something else than time down the side. */
export const isAcross = (table: string[][]) => { const d = readTable(table), at = d.series.filter((x) => x.name !== changeOf(d)); return !isTime(d.cats) && at.length > 1 && (isTime(at.map((x) => x.name)) || periods({ ...d, series: at })) }
/** The column that says how much two others before it differ. */
export function changeOf(d: Data): string | null {
  const [a, b, c] = d.series
  return d.series.length === 3 && /chang|diff|variaci|variati|evoluci|évolution|veränderung|growth|\+\/[-−]/i.test(c.name) && periods({ ...d, series: [a, b] }) ? c.name : null
}
/** Two temperatures or two prices do not add up to anything. */
const MEASURED = /\b(temp\w*|min|max|high|low|rate|average|avg|mean|median|index|price|open|close|tasa|media|precio|índice)\b/i
/** How many people were asked, beside the shares of what they said. It is no answer. */
export function sampleSize(table: string[][]): string | null {
  const { series } = readTable(table), at = series.filter((x) => BASE.test(x.name.trim()))
  const rest = series.filter((x) => !at.includes(x))
  return at.length === 1 && rest.length > 1 && readUnit(table.map((r) => [r[0], ...rest.map((x) => r[x.col] ?? '')])).suffix.startsWith('%') ? at[0].name : null
}
export function suggestTypes(pasted: string[][]): ChartType[] {
  const base = sampleSize(pasted), at = base === null ? -1 : readTable(pasted).series.find((x) => x.name === base)!.col, table = at < 0 ? pasted : pasted.map((r) => r.filter((_, i) => i !== at))
  const { cats, series } = readTable(table)
  const n = series.length, rows = cats.length
  // Shares of separate groups add up to more than a whole, so stacking them says nothing.
  const crowded = readUnit(table).suffix.trim() === '%' && cats.some((_, k) => series.reduce((a, x) => a + (x.values[k] ?? 0), 0) > 101)
  // The same years side by side are not parts of anything either.
  const years = new Set(series.flatMap((x) => /\b(19|20)\d\d\b/.exec(x.name)?.[0] ?? [])).size > 1
  const whole = n > 2 && rows > 1 && /^%?$/.test(readUnit(table).prefix + readUnit(table).suffix.trim()) && !years && series.every((x) => x.values.every((v) => v === null || v >= 0)) && cats.every((_, k) => { const sum = series.reduce((a, x) => a + (x.values[k] ?? 0), 0); return sum > 97 && sum < 103 })
  const apart = crowded || years
  // Two moments of the same thing, perhaps with the change between them.
  if (rows > 1 && !isTime(cats) && (periods({ cats, series }) || changeOf({ cats, series }))) return ['dots', 'bar', 'column', 'slope']
  const positive = series.every((x) => x.values.every((v) => v === null || v >= 0))
  if (n === 1 && rows > 3 && cats.every((c, i) => c === `Row ${i + 1}`)) return ['histogram', 'strip', 'column', 'line']
  if (isWeek(cats)) return n === 1 ? ['column', 'line', 'bar'] : ['line', 'column', 'heatmap', 'column-stacked']
  if (isTime(cats)) {
    if (unitsOf({ table, mark: 'auto' }, series.map((x) => x.name)).length > 1 || interval({ cats, series }) || (n === 2 && unlike({ series }))) return ['line', 'column']
    if (rows === 2) return n > 1 ? ['slope', 'dots', 'column', 'bar'] : ['column', 'bar']
    return n === 1 ? rows > 27 && isDaily(cats) ? ['line', 'calendar', 'column', 'area'] : ['line', 'column', 'area', 'bar'] : positive ? rows > 3 && n > 3 ? ['line', 'bump', 'area-stacked', 'heatmap'] : series.every((x) => MEASURED.test(x.name)) ? ['line', 'column', 'dots'] : ['line', 'area-stacked', 'column-stacked', 'column'] : ['line', 'column', 'bar']
  }
  if (whole) return ['bar-share', 'heatmap', 'bar', 'dots']
  if (n === 2 && rows > 3 && series.every((x) => SEX.test(x.name)) && cats.filter((c) => /^(\d+\s*([-–]|to|a)\s*\d+|\d+\s*\+|[<>≥]\s*\d+|\d+)\b/.test(c)).length > rows / 2) return ['butterfly', 'bar', 'dots', 'column']
  const s = { table, mark: 'auto' as const }
  if (interval({ cats, series })) return ['bar', 'column', 'dots']
  if (unitsOf(s, series.map((x) => x.name)).length > 1) return rows > 7 ? ['scatter', 'bar', 'column'] : ['bar', 'column', 'scatter']
  if (n > 1 && rows > 2 && unlike({ series })) return ['scatter', 'bar', 'column', 'dots']
  // Parts that are all about the same size say nothing as areas.
  const even = n === 1 && Math.max(...series[0].values.map((v) => v ?? 0)) < 2 * Math.min(...series[0].values.filter((v) => v !== null))
  if (n === 1 && positive && even && rows > 6 && rows <= 40) return ['bar', 'bar-lollipop', 'column', 'strip']
  // Shares of people who could choose several answers are not slices of one whole.
  if (n === 1 && positive && readUnit(table).suffix.trim() === '%' && series[0].values.reduce((a: number, v) => a + (v ?? 0), 0) > 103) return ['bar', 'bar-lollipop', 'column', 'strip']
  if (n === 1 && positive && isRate(s, series[0])) return rows > 40 ? ['histogram', 'strip', 'bar'] : ['bar', 'bar-lollipop', 'column', 'strip']
  if (n === 1) return rows > 40 ? ['histogram', 'strip', 'bar', 'treemap'] : positive ? rows <= 6 ? ['bar', 'column', 'donut', 'waffle'] : ['bar', 'bar-lollipop', 'treemap', 'column'] : ['bar', 'column', 'column-waterfall']
  if (n === 2) return rows >= 8 ? ['scatter', 'dots', 'butterfly', 'bar'] : ['dots', 'bar', 'column', 'scatter']
  if (n > 3 && rows > 3) return positive && !apart ? ['heatmap', 'bar-stacked', 'bar-share', 'dots'] : ['heatmap', 'bar', 'column', 'dots']
  // Bars side by side are true for any numbers. Stacks are not, so they never come first.
  return positive && !apart ? [rows > 8 ? 'dots' : 'bar', 'bar-stacked', 'bar-share', 'column'] : ['bar', 'column', 'dots']
}
