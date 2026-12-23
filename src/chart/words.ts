import type { Word } from './types'

export interface Run { text: string; word?: Word }

/** Cuts wrapped lines where styled words begin and end. A phrase is found whole, also when it runs on to the next line. */
export function runs(lines: string[], words: Word[]): Run[][] {
  const all = lines.join('\n'), at: (Word | undefined)[] = Array(all.length)
  // The longest first, so "New York" keeps its own look next to "York".
  for (const word of [...words].sort((a, b) => b.text.length - a.text.length)) {
    const find = word.text.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+')
    if (!find) continue
    const inner = /[\p{L}\p{N}]/u, edge = (ch: string | undefined, look: string) => (ch && inner.test(ch) ? look : '')
    const found = new RegExp(edge(word.text.trim()[0], '(?<![\\p{L}\\p{N}])') + find + edge(word.text.trim().at(-1), '(?![\\p{L}\\p{N}])'), 'gu')
    for (const m of all.matchAll(found)) if (!at.slice(m.index, m.index + m[0].length).some(Boolean)) at.fill(word, m.index, m.index + m[0].length)
  }
  let from = 0
  return lines.map((line) => {
    const out: Run[] = []
    for (let i = 0; i < line.length; i++) {
      const word = at[from + i], last = out.at(-1)
      if (last && last.word === word) last.text += line[i]
      else out.push({ text: line[i], word })
    }
    from += line.length + 1
    return out
  })
}
export const isUsed = (text: string, word: Word) => runs([text], [word])[0].some((r) => r.word)
