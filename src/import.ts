import Papa from 'papaparse'
import { toast } from './ui/toast'

export const isTable = (t: string[][]) => t.length > 1 && t[0].length > 1

const cell = (v: unknown) => (v instanceof Date ? v.toISOString().slice(0, 10) : v === null || v === undefined ? '' : String(v))

/** Text of a CSV, TSV or Excel file. Says what is wrong and returns null when it cannot be used. */
export async function readFile(file?: File): Promise<string | null> {
  if (!file) return null
  if (/\.(xls|ods|numbers)$/i.test(file.name)) { toast('Save this file as .xlsx or CSV first'); return null }
  try {
    if (!/\.xlsx$/i.test(file.name)) return await file.text()
    const { readSheet } = await import('read-excel-file/browser')
    const rows = (await readSheet(file)).map((r) => r.map(cell)).filter((r) => r.some(Boolean))
    // Drop leading rows such as a sheet title that sit above the table.
    const width = Math.max(...rows.map((r) => r.filter(Boolean).length))
    const start = rows.findIndex((r) => r.filter(Boolean).length >= Math.max(2, width - 1))
    return Papa.unparse(rows.slice(Math.max(0, start)), { delimiter: '\t' })
  } catch { toast('That file could not be read'); return null }
}
