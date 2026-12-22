import { create } from 'zustand'
import { newSpec, readSpec, scaled, sheetScale, type Theme } from '../chart/themes'
import type { Spec } from '../chart/types'

const KEY = 'datahandle.themes.v1'

/** Themes from storage or a backup, with anything unreadable left out. */
export function readThemes(raw: unknown): Theme[] {
  return (Array.isArray(raw) ? raw : []).flatMap((t) => {
    const style = readSpec({ ...newSpec(), style: t?.style })?.style
    return style && typeof t?.name === 'string' && t.name.trim() ? [{ id: typeof t.id === 'string' ? t.id : crypto.randomUUID(), name: t.name, style }] : []
  })
}
const stored = () => { try { return readThemes(JSON.parse(localStorage.getItem(KEY) ?? '[]')) } catch { return [] } }

/** Themes the user saved, for every chart they make. */
export const useMine = create<{ themes: Theme[] }>(() => ({ themes: stored() }))

/** Returns false when the browser has no room for it. */
function keep(themes: Theme[]): boolean {
  try { localStorage.setItem(KEY, JSON.stringify(themes)) } catch { return false }
  useMine.setState({ themes })
  return true
}
/** Saved at article size, so it fits a sheet of any size later. A theme with the same name is replaced. */
export function saveTheme(name: string, s: Spec): boolean {
  const theme = { id: crypto.randomUUID(), name, style: scaled(s.style, 1 / sheetScale(s)) }
  // Adding to what is stored now keeps a theme that another tab has saved.
  return keep([...stored().filter((t) => t.name !== name), theme])
}
export const removeTheme = (id: string) => keep(stored().filter((t) => t.id !== id))
/** Puts a deleted theme back where it was. */
export const returnTheme = (theme: Theme, at: number) => keep(stored().some((t) => t.id === theme.id) ? stored() : stored().toSpliced(at, 0, theme))
export function addThemes(raw: unknown): number {
  const have = stored(), more = readThemes(raw).filter((t) => !have.some((h) => h.name === t.name))
  return more.length && keep([...have, ...more]) ? more.length : 0
}
window.addEventListener('storage', (e) => { if (e.key === KEY) useMine.setState({ themes: stored() }) })
