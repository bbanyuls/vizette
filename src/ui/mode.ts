import { create } from 'zustand'

type Mode = 'dark' | 'light'
const KEY = 'datahandle.mode'
const read = (): Mode => { try { return localStorage.getItem(KEY) === 'light' ? 'light' : 'dark' } catch { return 'dark' } }
const apply = (mode: Mode) => { document.documentElement.dataset.mode = mode }

export const useMode = create<{ mode: Mode }>(() => ({ mode: read() }))
apply(useMode.getState().mode)
export function toggleMode() {
  const mode = useMode.getState().mode === 'dark' ? 'light' : 'dark'
  useMode.setState({ mode })
  apply(mode)
  try { localStorage.setItem(KEY, mode) } catch { /* the choice lasts for this visit */ }
}
