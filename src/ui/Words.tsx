import { Bold, Highlighter, Plus, RemoveFormatting, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { bare } from '../chart/data'
import { colorOf, drawn, entities } from '../chart/render'
import { isMap, type Spec, type Word } from '../chart/types'
import { isUsed } from '../chart/words'
import { edit } from '../store'
import { ColorButton } from './controls'

const plain = (w: Word) => !w.color && !w.bold && !w.mark
/** Change how a phrase looks in every text of the chart. A phrase without a look of its own leaves the list. */
const style = (text: string, patch: Partial<Word>) => edit((s) => {
  const old = s.words.find((w) => w.text === text), next = { text, color: '', bold: false, mark: false, ...old, ...patch }
  const rest = s.words.filter((w) => w !== old)
  return { ...s, words: plain(next) ? rest : old ? s.words.map((w) => (w === old ? next : w)) : [...rest, next] }
}, 'word' + text + Object.keys(patch))
/** The color of what the words name: Spain is the color of its line. */
function inkOf(s: Spec, text: string): string | undefined {
  const d = drawn(s), fold = (t: string) => bare(t).toLowerCase().trim(), said = fold(text), names = entities(s, d).names.filter((n) => fold(n).length > 1)
  const name = names.find((n) => fold(n) === said) ?? names.filter((n) => new RegExp(`(?<![\\p{L}\\p{N}])${fold(n).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\p{N}])`, 'u').test(said)).sort((a, b) => b.length - a.length)[0]
  return name === undefined || isMap(s.type) ? undefined : colorOf(s, d, name)
}
const inks = (s: Spec, text: string) => [...new Set([...(inkOf(s, text) ? [inkOf(s, text)!] : []), ...Object.values(s.series).flatMap((x) => x.color ?? []), ...s.style.palette])].slice(0, 8)
const drop = (text: string) => edit((s) => ({ ...s, words: s.words.filter((w) => w.text !== text) }))

function Look({ spec, word }: { spec: Spec; word: Word }) {
  return <>
    <button className="icon" aria-label={`Bold ${word.text}`} title="Bold" aria-pressed={word.bold} onClick={() => style(word.text, { bold: !word.bold })}><Bold /></button>
    <button className="icon" aria-label={`Highlight ${word.text}`} title="Highlight" aria-pressed={word.mark} onClick={() => style(word.text, { mark: !word.mark, color: word.color || inkOf(spec, word.text) || spec.style.palette[0] })}><Highlighter /></button>
  </>
}

/** Appears under a text being written on the sheet, for the words selected in it. */
export function WordBar({ spec, text, left, top, onDone }: { spec: Spec; text: string; left: number; top: number; onDone: () => void }) {
  const word = spec.words.find((w) => w.text === text) ?? { text, color: '', bold: false, mark: false }
  return (
    <div className="popup word-bar" role="toolbar" aria-label={`Style ${text}`} style={{ left, top }} onMouseDown={(e) => e.preventDefault()} onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); onDone() } }}
      onBlur={(e) => { if (!e.relatedTarget?.closest('.word-bar, .inline-edit')) onDone() }}>
      {inks(spec, text).map((c) => <button key={c} className="swatch" style={{ '--c': c } as React.CSSProperties} aria-label={`Color ${text} ${c}`} aria-pressed={word.color === c} onClick={() => style(text, { color: c })} />)}
      <Look spec={spec} word={word} />
      <button className="icon" aria-label={`Clear the style of ${text}`} title="Clear style" disabled={plain(word)} onClick={() => drop(text)}><RemoveFormatting /></button>
    </div>
  )
}

/** Every styled phrase of the chart, in the panels of its texts. */
export function Words({ spec }: { spec: Spec }) {
  const [draft, setDraft] = useState('')
  const all = [spec.title, spec.description, ...spec.notes.map((n) => n.text)].join('\n')
  const add = () => { const t = draft.trim(); if (t && !spec.words.some((w) => w.text === t)) style(t, { color: inkOf(spec, t) ?? spec.style.palette[0] }); setDraft('') }
  return <>
    <h3>Styled words</h3>
    <p className="hint">Give words the color of what they name. They look the same in the title, description and notes</p>
    {spec.words.map((w) => (
      <div className="word" key={w.text}>
        <ColorButton label={`Color of ${w.text}`} value={w.color || spec.style.text} onChange={(color) => style(w.text, { color })} />
        <span title={w.text}>{w.text}{!isUsed(all, w) && <small>Not in the text</small>}</span>
        <Look spec={spec} word={w} />
        <button className="icon" aria-label={`Remove the style of ${w.text}`} onClick={() => drop(w.text)}><Trash2 /></button>
      </div>
    ))}
    <form className="word" onSubmit={(e) => { e.preventDefault(); add() }}>
      <input className="field" aria-label="Words to style" value={draft} placeholder="Words from the text" onChange={(e) => setDraft(e.target.value)} />
      <button className="btn" disabled={!draft.trim()}><Plus />Style</button>
    </form>
  </>
}
