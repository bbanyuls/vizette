import { ImageSquare, Plus, Trash, X } from '@phosphor-icons/react'
import { useRef, useState } from 'react'
import { PALETTES, scaled, sheetScale, themeOf, THEMES, wear, type Theme } from '../chart/themes'
import { colorOf, drawn, entities } from '../chart/render'
import type { Spec, Style } from '../chart/types'
import { edit, put, useStore } from '../store'
import { ColorButton } from './controls'
import { removeTheme, returnTheme, saveTheme, useMine } from './mine'
import { toast } from './toast'
import { trying } from './trying'

const worn = (s: Spec, t: Theme, own: boolean) => dressed(s, own ? scaled(t.style, sheetScale(s)) : wear(s, t.style))
export const applyTheme = (t: Theme, own = false) => edit((s) => worn(s, t, own))
/** A chart in another style. Words and marks in a color of the old one take the same place in the new one. */
export function dressed(s: Spec, style: Style): Spec {
  const drawnNow = drawn(s), next: Spec = { ...s, style, series: Object.fromEntries(Object.entries(s.series).map(([k, v]) => [k, { ...v, color: undefined }])) }
  const to = new Map<string, string>([[s.style.text, style.text], [s.style.muted, style.muted], ...s.style.palette.map((c, i): [string, string] => [c, style.palette[i % style.palette.length]])])
  for (const name of entities(s, drawnNow).names) to.set(colorOf(s, drawnNow, name), colorOf(next, drawnNow, name))
  const swap = <T extends { color: string }>(list: T[]) => list.map((x) => (to.has(x.color) ? { ...x, color: to.get(x.color)! } : x))
  return { ...next, words: swap(s.words), notes: swap(s.notes), overlays: swap(s.overlays), fills: swap(s.fills) }
}

export function Themes({ spec }: { spec: Spec }) {
  const mine = useMine((s) => s.themes)
  const [name, setName] = useState('')
  const now = themeOf(spec.style, mine)
  function discard(t: Theme) {
    const at = mine.indexOf(t)
    if (!removeTheme(t.id)) return
    useStore.setState({ aside: () => { returnTheme(t, at); toast(`Theme ${t.name} is back`) } })
    toast(`Theme ${t.name} deleted, ⌘Z to undo`)
  }
  const tile = (t: Theme, own = false) => (
    <div key={t.id} className="theme">
      <button onClick={() => applyTheme(t, own)} {...trying(() => worn(spec, t, own))} aria-pressed={now === t}>
        <span aria-hidden style={{ background: t.style.background, color: t.style.text, fontFamily: `'${t.style.font}'` }}>Aa<i>{t.style.palette.slice(0, 5).map((c, i) => <b key={i} style={{ background: c }} />)}</i></span>{t.name}
      </button>
      {own && <button className="more" aria-label={`Delete theme ${t.name}`} onClick={() => discard(t)}><Trash /></button>}
    </div>
  )
  function save(e: React.FormEvent) {
    e.preventDefault()
    if (!name.trim()) return
    toast(saveTheme(name.trim(), spec) ? `Theme ${name.trim()} saved` : 'Not saved, browser storage is full')
    setName('')
  }
  return (
    <div className="looks">
      <div className="themes" role="group" aria-label="Theme">{THEMES.map((t) => tile(t))}</div>
      <h3>Yours</h3>
      {mine.length > 0 && <div className="themes" role="group" aria-label="Your themes">{mine.map((t) => tile(t, true))}</div>}
      <form onSubmit={save}>
        <input className="field" aria-label="Name for your theme" placeholder="Name this look" value={name} onChange={(e) => setName(e.target.value)} />
        <button className="btn" disabled={!name.trim()}>Save theme</button>
      </form>
    </div>
  )
}

const MOST = 12
/** The colours series take in turn, to edit one by one or replace as a set. */
export function Colors({ spec }: { spec: Spec }) {
  const { palette } = spec.style, set = (list: string[]) => put(['style', 'palette'], list)
  return <>
    <h3>Palette</h3>
    <div className="palette">
      {palette.map((c, i) => <ColorButton key={i} label={`Palette color ${i + 1}`} value={c} onChange={(v) => set(palette.map((x, j) => (j === i ? v : x)))} />)}
      {palette.length < MOST && <button className="swatch add" aria-label="Add a color" onClick={() => set([...palette, palette[0]])}><Plus /></button>}
      {palette.length > 1 && <button className="swatch add" aria-label="Remove the last color" onClick={() => set(palette.slice(0, -1))}><X /></button>}
    </div>
    <div className="sets" role="group" aria-label="Color sets">
      {PALETTES.map((p) => <button key={p.name} title={p.name} aria-label={`${p.name} colors`} aria-pressed={p.colors.join() === palette.join()} onClick={() => set([...p.colors])} {...trying(() => ({ ...spec, style: { ...spec.style, palette: [...p.colors] } }))}>{p.colors.slice(0, 6).map((c) => <i key={c} style={{ background: c }} />)}</button>)}
    </div>
  </>
}

/** An image small enough to travel inside every chart that uses it. */
async function shrink(file: File): Promise<{ logo: string; logoRatio: number }> {
  const url = URL.createObjectURL(file)
  try {
    const img = new Image()
    img.src = url
    await img.decode()
    const [w, h] = [img.naturalWidth || 300, img.naturalHeight || 150], k = Math.min(1, 480 / Math.max(w, h)), c = document.createElement('canvas')
    c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k))
    c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height)
    return { logo: c.toDataURL('image/png'), logoRatio: c.width / c.height }
  } finally { URL.revokeObjectURL(url) }
}

export function Logo({ spec }: { spec: Spec }) {
  const file = useRef<HTMLInputElement>(null)
  async function read(f?: File) {
    if (!f) return
    try { const image = await shrink(f); edit((s) => ({ ...s, style: { ...s.style, ...image } })) } catch { toast('That image could not be read') }
  }
  return <>
    {spec.style.logo ? <div className="logo"><img src={spec.style.logo} alt="Your logo" /></div> : <p className="hint">Sign your charts. Save a theme with your logo in it to use it on every new one</p>}
    <input ref={file} type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" hidden aria-label="Logo file" onChange={(e) => { void read(e.target.files?.[0]); e.target.value = '' }} />
    <div className="pair">
      <button className="btn" onClick={() => file.current?.click()}><ImageSquare />{spec.style.logo ? 'Replace' : 'Choose an image'}</button>
      {spec.style.logo && <button className="btn" onClick={() => put(['style', 'logo'], '')}><Trash />Remove</button>}
    </div>
  </>
}
