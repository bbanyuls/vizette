import { create } from 'zustand'

type Mode = 'dark' | 'light'
const KEY = 'datahandle.mode'
const system = (): Mode => (matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark')
const read = (): Mode => { try { const own = localStorage.getItem(KEY); return own === 'light' || own === 'dark' ? own : system() } catch { return system() } }
const apply = (mode: Mode) => { document.documentElement.dataset.mode = mode }

export const useMode = create<{ mode: Mode }>(() => ({ mode: read() }))
apply(useMode.getState().mode)
export function toggleMode() {
  const mode = useMode.getState().mode === 'dark' ? 'light' : 'dark'
  useMode.setState({ mode })
  apply(mode)
  try { localStorage.setItem(KEY, mode) } catch { /* the choice lasts for this visit */ }
}
