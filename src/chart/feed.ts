import Papa from 'papaparse'
import { isBlank, MAX_ROWS, mixedUnit, readTable } from './data'
import { refit } from './reuse'
import type { Spec } from './types'

export function sourceURL(value: string) {
  try {
    const url = new URL(value)
    if (url.protocol === 'https:' && !url.username && !url.password) return url.href
  } catch { /* An incomplete address is normal while typing. */ }
  return ''
}

export async function fetchCSV(url: string, signal: AbortSignal) {
  const response = await fetch(url, { signal, credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store' })
  if (!response.ok) throw new Error(`The source returned HTTP ${response.status}.`)
  if (response.headers.get('content-type')?.includes('text/html')) throw new Error('This link opens a web page. Use a public CSV download link.')
  const reader = response.body?.getReader()
  if (!reader) throw new Error('The source is empty.')
  const decoder = new TextDecoder()
  let text = '', size = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) return text + decoder.decode()
    size += value.length
    if (size > 5_000_000) {
      await reader.cancel()
      throw new Error('The CSV exceeds 5 MB.')
    }
    text += decoder.decode(value, { stream: true })
  }
}

/** A recurring import must preserve the existing column assignments and row identities. */
export function refresh(s: Spec, text: string) {
  const { data, errors } = Papa.parse<string[]>(text, { skipEmptyLines: true })
  const [head, ...rows] = data
  if (errors.length || !rows.length || rows.some(row => row.length !== head.length)) throw new Error('Expected a CSV with a header and complete rows.')
  if (rows.length > MAX_ROWS) throw new Error(`The CSV exceeds ${MAX_ROWS} rows.`)
  if (JSON.stringify(head) !== JSON.stringify(s.table[0])) throw new Error('Column names or order changed. Check the source or replace the data manually.')
  const index = (body: string[][]) => {
    const map = new Map(body.map(row => [row[0].trim(), row]))
    if (map.has('') || map.size !== body.length) throw new Error('Use unique, nonempty first-column labels to match rows.')
    return map
  }
  const before = index(s.table.slice(1)), after = index(rows)
  const next = readTable(data, s.mark)
  for (const x of readTable(s.table, s.mark).series) {
    const column = next.series.find(y => y.col === x.col)
    if (!column || mixedUnit(data, x.col) || column.values.some((v, i) => v === null && !isBlank(rows[i][x.col]))) throw new Error(`Check the numeric values in ${x.name}.`)
  }
  const changes: string[] = []
  let added = 0, removed = 0, changed = 0
  for (const [key, row] of after) {
    const old = before.get(key)
    if (!old) { added++; continue }
    row.slice(1).forEach((value, i) => {
      if (value === old[i + 1]) return
      changed++
      if (changes.length < 3) changes.push(`${key} · ${head[i + 1]}  ${old[i + 1] || '—'} → ${value || '—'}`)
    })
  }
  for (const key of before.keys()) if (!after.has(key)) removed++
  const retained = [...before.keys()].filter(k => after.has(k))
  const reordered = [...after.keys()].filter(k => before.has(k)).some((k, i) => k !== retained[i])
  const made = refit(s, data, s.mark, s.description, true)
  return { ...made, added, removed, changed, changes, reordered }
}
