import { isRoutes } from './maps'
import { totalRow } from './render'
import { decimalMark, isBlank, isTime, readTable, shortens, timesOf, toNumber, transpose, unitsOf, unlike, WHEN } from './data'

/** What a table holds more of than one chart can show, such as births and deaths. One of them is drawn. */
export interface Choice { label: string; options: string[]; value: string }
export interface Facing {
  table: string[][]
  turned: boolean
  /** The heading of what now has a column each. */
  by?: string
  /** What the numbers are. */
  about?: string
  /** With too many rows for a line each, the one moment that is kept. */
  latest?: string
  /** A row of totals that is not drawn beside its parts. */
  left?: string
  choice?: Choice
}

/** What a chart of this table is about, for the line under its title. */
const topicOf = ({ about, latest }: Pick<Facing, 'about' | 'latest'>) => [about, latest].filter(Boolean).join(', ')

/** That, with what stood above the table about its numbers, such as € million. The title need not be said again. */
export const aboutOf = (f: Pick<Facing, 'about' | 'latest'>, { title, about }: { title: string; about: string }) => {
  const topic = topicOf(f), known = !f.latest && title.toLowerCase().includes(topic.toLowerCase()) ? '' : topic
  return about ? [known, about].filter(Boolean).join(about.length < 50 ? ', ' : '. ') : topic
}

/** Columns about the numbers, which databases add. */
const NOTES = /^(obs[\s_]?(flag|status)|conf(identiality)?[\s_]?status|flags?|flag codes?|footnotes?|status|symbol|last[\s_]update|dataflow|structure([\s_](id|name))?|action|decimals|unit[\s_]?mult(iplier)?)$/i
const PLACE = /^(geo|countr|region|entity|area|ref[\s_]?area|state|place|location|nation|city|municip|pa[ií]s|provinc|comunidad|ccaa|territor|land|pays|regi[oó]n)/i
const PLAIN = /^((obs[\s_]?)?value|valor|total|number|count|amount|v|n)$/i
/** Lines beyond this say nothing, so the latest moment is shown instead. */
const MOST = 30

const kinds = (list: string[]) => new Set(list).size

/** A table read by its columns, without those that say the same in every row, or the same as another one. */
function columns(table: string[][]) {
  const [head = [], ...all] = table, body = all.filter((r) => r.some((c) => c.trim()))
  const cells = head.map((_, i) => body.map((r) => (r[i] ?? '').trim()))
  const used = cells.flatMap((list, i) => (list.every((c) => !c) || NOTES.test(head[i].trim()) ? [] : [i]))
  const mark = decimalMark(used.filter((i) => !isTime(cells[i].slice(0, 50))).flatMap((i) => cells[i]))
  const counts = (i: number) => { const short = shortens(cells[i]), said = cells[i].filter((c) => !isBlank(c)); return said.length > 0 && said.filter((c) => toNumber(c, mark, short) !== null).length >= said.length * 0.9 }
  const nums = used.filter(counts)
  /** Columns that name the rows. Of a code and a name for the same thing, the name is kept. */
  const keys = (cols: number[]) => cols.reduce<number[]>((kept, c) => {
    if (kinds(cells[c]) < 2) return kept
    const twin = kept.findIndex((k) => { const pairs = kinds(body.map((_, r) => cells[k][r] + '\0' + cells[c][r])); return pairs === kinds(cells[k]) && pairs === kinds(cells[c]) })
    if (twin < 0) return [...kept, c]
    const long = (i: number) => cells[i].join('').length
    return long(c) > long(kept[twin]) ? kept.map((k, i) => (i === twin ? c : k)) : kept
  }, [])
  return { head: head.map((h) => h.trim()), body, cells, nums, used, keys }
}

/** What to call the rows and what to choose from: a place is what a chart compares. */
const lead = (keys: number[], head: string[]) => { const key = keys.find((k) => PLACE.test(head[k])) ?? keys[0]; return { key, rest: keys.filter((k) => k !== key) } }

/** The last moment that most rows have a number for. */
const lastFull = (count: number, has: (i: number) => number, all: number) => { for (let i = count - 1; i >= 0; i--) if (has(i) >= all / 2) return i; return count - 1 }

/**
 * Databases write one row for each place and year. Charts want a column for each place, so such a
 * table is spread out. Null when it is not one, or when a pair comes up twice.
 */
export function spread(table: string[][], pick?: string): Omit<Facing, 'turned'> | null {
  if ((table[0]?.length ?? 0) < 3 || table.length < 5) return null
  const { head, body, cells, nums: counted, used, keys: naming } = columns(table), rows = body.length
  const dated = used.filter((c) => { const each = [...new Set(cells[c])]; return each.length < rows && each.length < 5000 && isTime(each.length > 1 ? each : [...each, ...each]) })
    .sort((a, b) => +WHEN.test(head[b]) - +WHEN.test(head[a]))
  let time = dated.find((c) => kinds(cells[c]) > 1)
  // A place that never changes leaves one row for each moment.
  if (time === undefined && kinds(cells[0]) === 1) time = used.find((c) => c && WHEN.test(head[c]) && isTime(cells[c]))
  const once = time === undefined ? dated.find((c) => WHEN.test(head[c])) : undefined
  // A number for each row of another column is a code, such as 724 for Spain.
  const words = used.filter((c) => c !== time && c !== once && !counted.includes(c))
  const code = (c: number) => counted.length > 1 && words.some((w) => kinds(cells[w]) > 1 && kinds(cells[w]) < rows && kinds(cells[w]) === kinds(cells[c]) && kinds(cells[w].map((x, r) => x + '\0' + cells[c][r])) === kinds(cells[w]))
  const nums = counted.filter((c) => c !== time && c !== once && !code(c)), keys = naming(words)
  // Dates across the top are read by `facing`.
  if (!nums.length || (nums.length > 1 && isTime(nums.map((c) => head[c])))) return null
  if (time !== undefined && !keys.length)
    return time && kinds(cells[time]) === rows ? { table: [[head[time], ...nums.map((n) => head[n])], ...body.map((_, r) => [time, ...nums].map((c) => cells[c][r]))] } : null

  const { key, rest } = lead(keys, head)
  // Without dates, a second set of names can stand across the top.
  const across = time ?? (rest.length ? rest.shift() : undefined)
  if (key === undefined) return null
  if (across === undefined) return once !== undefined && kinds(cells[key]) === rows ? { table: [[head[key], ...nums.map((n) => head[n])], ...body.map((_, r) => [key, ...nums].map((c) => cells[c][r]))], latest: cells[once][0] } : null
  if (kinds(cells[key]) === rows || kinds(cells[across]) === rows || cells[key].some((c) => !c)) return null
  if ((rest.length || time === undefined) && rows <= [key, across, ...rest].reduce((n, c) => n * kinds(cells[c]), 1) / 2) return null
  if (time === undefined && kinds(cells[across]) > 12) return null

  const group = (r: number) => rest.map((c) => cells[c][r] || '–').join(', '), groups = rest.length ? [...new Set(body.map((_, r) => group(r)))] : ['']
  const options = groups.flatMap((g) => nums.map((n) => ({ g, n, name: [g, nums.length > 1 || !g ? head[n] : ''].filter(Boolean).join(', ') })))
  const chosen = options.find((o) => o.name === pick) ?? options[0], at = new Map<string, string>()
  const taken = new Set<string>()
  for (let r = 0; r < rows; r++) {
    const id = group(r) + '\0' + cells[across][r] + '\0' + cells[key][r]
    if (taken.has(id)) return null
    taken.add(id)
    if (group(r) === chosen.g && cells[chosen.n][r]) at.set(cells[across][r] + '\0' + cells[key][r], cells[chosen.n][r])
  }
  const said: Partial<Facing> = { ...(!PLAIN.test(chosen.name) && { about: chosen.name }), ...(options.length > 1 && { choice: { label: rest.length === 1 && nums.length === 1 ? head[rest[0]] || 'Numbers' : 'Numbers', options: options.map((o) => o.name), value: chosen.name } }) }
  const has = (col: number) => [...new Set(cells[col])].filter((c) => cells[col === key ? across : key].some((o, r) => cells[col][r] === c && at.has(col === key ? o + '\0' + c : c + '\0' + o)))
  const names = has(key)
  if (time === undefined) { const tops = has(across); return { table: [[head[key], ...tops], ...names.map((n) => [n, ...tops.map((t) => at.get(t + '\0' + n) ?? '')])], by: head[across] || 'name', ...said } }
  const when = has(time), ts = timesOf(when)
  if (ts) { const of = new Map(when.map((w, i) => [w, ts[i]])); when.sort((a, b) => of.get(a)! - of.get(b)!) }
  if (names.length > MOST) {
    const last = when[lastFull(when.length, (i) => names.filter((n) => at.has(when[i] + '\0' + n)).length, names.length)]
    return { table: [[head[key], said.about ?? last], ...names.flatMap((n) => { const v = at.get(last + '\0' + n); return v ? [[n, v]] : [] })], latest: last, ...said }
  }
  return { table: [[head[time], ...names], ...when.map((w) => [w, ...names.map((n) => at.get(w + '\0' + n) ?? '')])], by: head[key] || 'name', ...said }
}

/** One row for each person who answered. A chart shows how many gave each answer. */
export function tally(table: string[][], pick?: string): Facing | null {
  const [head = [], ...all] = table, rows = all.filter((r) => r.some((c) => c.trim()))
  if (rows.length < 6 || !/^(timestamp|marca temporal|horodateur|zeitstempel|submitted( (at|on))?|submission( id)?|respondent( id)?|response( id)?|participant( id)?|start time|id)$/i.test((head[0] ?? '').trim()) || kinds(rows.map((r) => (r[0] ?? '').trim())) < rows.length * 0.9) return null
  const asked = head.flatMap((h, i) => {
    const said = rows.map((r) => (r[i] ?? '').trim()).filter(Boolean), each = kinds(said)
    return i && each > 1 && each <= 12 && each <= said.length / 2 && said.every((c) => toNumber(c, '.') === null) ? [{ h: h.trim() || `Column ${i + 1}`, said }] : []
  })
  if (!asked.length) return null
  const others = readTable(table).series.map((x) => x.name), options = [...asked.map((q) => q.h), ...others], value = options.includes(pick ?? '') ? pick! : options[0], one = asked.find((q) => q.h === value)
  const choice = options.length > 1 ? { choice: { label: 'Question', options, value } } : {}
  if (!one) return { table: table.map((r) => [r[0], r[head.findIndex((h) => h.trim() === value)] ?? '']), turned: false, about: value, ...choice }
  const count = new Map<string, number>()
  for (const c of one.said) count.set(c, (count.get(c) ?? 0) + 1)
  return { table: [[one.h, 'Answers'], ...[...count].sort((a, b) => b[1] - a[1]).map(([c, n]) => [c, String(n)])], turned: true, about: one.h, ...choice }
}

/** Tables often have years across the top. Charts read time down the side, so such a table is turned. */
export function facing(pasted: string[][], pick?: string): Facing {
  // Where people went from and to is told row by row.
  if (isRoutes(pasted)) return { table: pasted, turned: false }
  const told = tally(pasted, pick)
  if (told) return told
  const table = unranked(upright(pasted))
  const long = spread(table, pick)
  if (long) return { ...long, turned: true }
  const { cats, series } = readTable(table), names = series.map((x) => x.name)
  if (series.length < 3 || !isTime(names)) {
    const at = totalRow({ cats, series }), own = series.length === 1 && !PLAIN.test(series[0].name) && !/^(column|series) \d+$/i.test(series[0].name) && series[0].name.length > 1 ? series[0].name : undefined
    // One column has no key, so its heading is said under the title.
    const about = subject(table) ?? own
    let row = -1
    const rest = newest(table), without = at === null ? rest : rest.filter((r, i) => !i || !r.some((c) => c.trim()) || ++row !== at)
    return { table: without, turned: false, ...(at !== null && { left: cats[at] }), ...(about && series.length === 1 && { about }) }
  }
  if (isTime(cats)) return { table, turned: false }
  const { head, body, cells, keys: naming } = columns(table), cols = series.map((x) => x.col), keys = naming(head.flatMap((_, i) => (cols.includes(i) || NOTES.test(head[i]) || cells[i].every((c) => !c) ? [] : [i])))
  const { key = 0, rest } = lead(keys, head), group = (r: number) => rest.map((c) => cells[c][r]).filter(Boolean).join(', ')
  // Names that never repeat need nothing beside them.
  const alone = !rest.length || kinds(cells[key]) === body.length, options = alone ? [] : [...new Set(body.map((_, r) => group(r)))]
  const value = options.includes(pick ?? '') ? pick! : options[0], kept = body.flatMap((_, r) => (alone || group(r) === value ? [r] : []))
  const topic = subject(table), said: Partial<Facing> = options.length < 2 ? topic ? { about: topic } : {} : { about: value, choice: { label: rest.length === 1 ? head[rest[0]] || 'Numbers' : 'Numbers', options, value } }
  if (kept.length > MOST + 10) {
    const last = cols[lastFull(cols.length, (i) => kept.filter((r) => !isBlank(cells[cols[i]][r])).length, kept.length)]
    return { table: [[head[key], said.about ?? head[last]], ...kept.map((r) => [cells[key][r], cells[last][r]])], turned: true, latest: head[last], ...said }
  }
  // Other columns, such as country codes, hold no numbers and would only be in the way.
  const down = transpose([['', ...cols.map((c) => head[c])], ...kept.map((r) => [cells[key][r], ...cols.map((c) => cells[c][r])])])
  // The heading of the old labels says nothing about the years that stand under it now.
  return { table: [down[0], ...newest(down).slice(1)], turned: true, ...said }
}

/** The answers to one question stand beside each other. Below each other they are the bars of a chart. */
function upright(table: string[][]): string[][] {
  const rows = table.filter((r, i) => !i || r.some((c) => c.trim())), { series } = readTable(rows), names = series.map((x) => x.name)
  return rows.length === 2 && series.length > 2 && series.length === rows[0].length - 1 && !isTime(names) && unitsOf({ table: rows, mark: 'auto' }, names).length < 2 && !unlike({ series }) ? [['', rows[1][0].trim() || 'Value'], ...rows[0].slice(1).map((h, i) => [h, rows[1][i + 1]])] : table
}

/** A ranking starts with the place of each row. What stands beside it is the name. */
function unranked(table: string[][]): string[][] {
  const [head, ...rows] = table, places = rows.map((r) => +(r[0] ?? '').trim().replace(/[.ºª]$/, '')), names = rows.map((r) => (r[1] ?? '').trim())
  // Numbers that only stand for the names beside them.
  if (head.length > 2 && rows.length > 1 && /^(id|fips|geoid|code|c[oó]d(igo)?|key|nr|no)\b/i.test(head[0].trim()) && rows.every((r) => /^\d+$/.test((r[0] ?? '').trim())) && names.every((n) => /\p{L}/u.test(n)) && kinds(names) === names.length) return table.map((r) => r.slice(1))
  // Codes with letters in them, such as 2A or E06000001, beside the names they stand for.
  if (head.length > 2 && rows.length > 1 && rows.every((r) => /^(?=.*\d)[\p{L}\d._-]{1,14}$/u.test((r[0] ?? '').trim())) && rows.some((r) => /\p{L}/u.test(r[0] ?? '')) && !isTime(rows.map((r) => r[0] ?? '')) && names.every((n) => /\p{L}{2}/u.test(n) && toNumber(n, '.') === null) && kinds(names) === names.length) return table.map((r) => r.slice(1))
  // Regions beside their provinces: the column that never repeats is what the rows are.
  if (head.length > 2 && rows.length > 2 && !isRoutes(table) && kinds(rows.map((r) => (r[0] ?? '').trim())) < rows.length && names.every((n) => /\p{L}{2}/u.test(n) && toNumber(n, '.') === null) && kinds(names) === names.length && !isTime(names)) return table.map(([a, b, ...more]) => [b, a, ...more])
  const counts = rows.length > 1 && head.length > 2 && /^(rank(ing)?|pos(ition|ici[oó]n)?|no|n[º°]|nr|#|puesto|rang|place|index)?\.?$/i.test(head[0].trim()) && places.every((n, i) => Number.isInteger(n) && (i ? n >= places[i - 1] && n <= i + 1 : n === 0 || n === 1))
  return counts && names.every((n) => /\p{L}/u.test(n)) && kinds(names) === names.length ? table.map((r) => r.slice(1)) : table
}

/** What a column that never changes says the numbers are. */
function subject(table: string[][]): string | undefined {
  const [head, ...rows] = table, at = head.findIndex((h, i) => i > 0 && /^(indicator|series|subject|variable|measure|indicador|indikator)( name)?$/i.test(h.trim()) && kinds(rows.map((r) => (r[i] ?? '').trim())) === 1)
  return at < 0 ? undefined : rows[0][at]?.trim() || undefined
}

/** Statistics offices put the newest row first. Time runs from left to right, so the rows are turned around. */
function newest(table: string[][]): string[][] {
  const [head, ...rows] = table, ts = timesOf(rows.map((r) => r[0] ?? ''))
  return ts && ts.length > 2 && ts.every((t, i) => !i || t < ts[i - 1]) ? [head, ...rows.reverse()] : table
}
