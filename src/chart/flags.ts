import file from './atlas/flags.json'
import { countryCode } from './places'

const FLAGS = file as unknown as Record<string, [box: string, body: string]>
/** Whether a name is a country with a flag. */
export const hasFlag = (name: string) => !!FLAGS[countryCode(name)]
/** The flag of the country a label names, or nothing. A thin edge keeps white flags visible on white. */
export function flag(name: string, x: number, y: number, wide: number, edge: string): string {
  const found = FLAGS[countryCode(name)]
  if (!found) return ''
  const at = `x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${wide.toFixed(1)}" height="${((wide * 2) / 3).toFixed(1)}"`
  return `<svg ${at} viewBox="${found[0]}" preserveAspectRatio="none">${found[1]}</svg><rect ${at} fill="none" stroke="${edge}" stroke-width="0.5"/>`
}
