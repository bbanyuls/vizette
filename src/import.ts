import Papa from 'papaparse'
import { tally } from './chart/long'
import { mapOfWords } from './chart/maps'
import { markOf, readPaste, readTable, skipped, type Mark } from './chart/data'
import { toast } from './ui/toast'

export const isTable = (t: string[][]) => t.length > 1 && t[0].length > 1

export const canChart = (table: string[][], mark: Mark | 'auto' = 'auto') =>
  isTable(table) && (readTable(table, mark).series.length > 0 || (mapOfWords(table) !== null && !skipped({ table, mark })) || tally(table) !== null)

/** Data on its way to becoming a chart. Excel files say which sheets they hold and always write decimals with a dot. */
export interface Incoming { text: string; mark: 'auto' | '.' | ','; sheets: { name: string; text: string }[] }
export const typed = (text: string): Incoming => ({ text, mark: markOf(text), sheets: [] })

/** Excel keeps 12.3% as 0.123 and the sign in the cell's format, so both are put back together. */
function shown({ value: v, format = '', formatId = 0 }: { value: unknown; format?: string; formatId?: number }) {
  if (typeof v !== 'number') return cell(v)
  if (formatId === 9 || formatId === 10 || /%/.test(format)) return cell(v * 100) + '%'
  const sign = formatId >= 5 && formatId <= 8 ? '$' : /[€$£¥]/.exec(format.replace(/\[\$-[^\]]*\]/g, '').replace('[$', '['))?.[0]
  return (sign ?? '') + cell(v)
}
const cell = (v: unknown) => (v instanceof Date ? v.toISOString().slice(0, 16).replace('T', ' ').replace(' 00:00', '') : typeof v === 'number' ? String(+v.toPrecision(15)) : v === null || v === undefined ? '' : String(v))

/** Older spreadsheets save CSV in the Windows encoding, which is not valid UTF-8. */
function decode(bytes: ArrayBuffer) {
  const [a, b] = new Uint8Array(bytes)
  if ((a === 0xff && b === 0xfe) || (a === 0xfe && b === 0xff)) return new TextDecoder(a === 0xff ? 'utf-16le' : 'utf-16be').decode(bytes)
  try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes) } catch { return new TextDecoder('windows-1252').decode(bytes) }
}

/** The contents of a CSV, TSV or Excel file. Says what is wrong and returns null when it cannot be used. */
export async function readFile(file?: File): Promise<Incoming | null> {
  if (!file) return null
  if (/\.(xls|ods|numbers)$/i.test(file.name)) { toast('Save this file as .xlsx or CSV first'); return null }
  try {
    if (!/\.xlsx$/i.test(file.name)) {
      const text = decode(await file.arrayBuffer())
      // Pictures and programs hold signs that no table has.
      if (text.slice(0, 5000).split('').some((c) => c < '\t')) { toast('That file is not a table. Use CSV or Excel'); return null }
      if (!text.trim()) { toast('That file is empty'); return null }
      return typed(text)
    }
    const { default: readSheets } = await import('read-excel-file/browser')
    const sheets = (await readSheets(file, { detailed: true })).map(({ sheet, cells }) => ({
      name: sheet, text: Papa.unparse(cells.map((r) => r.map((c) => (c ? shown(c) : ''))).filter((r) => r.some(Boolean)), { delimiter: '\t' }),
    })).filter((s) => s.text.trim())
    if (!sheets.length) { toast('That file is empty'); return null }
    const usable = sheets.find((s) => { const { table } = readPaste(s.text); return isTable(table) && readTable(table, '.').series.length > 0 })
    return { text: (usable ?? sheets[0]).text, mark: '.', sheets }
  } catch { toast('That file could not be read'); return null }
}
