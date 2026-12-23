import { create } from 'zustand'
import { useStore } from '../store'

const useToast = create<{ text: string; on: boolean }>(() => ({ text: '', on: false }))
let timer = 0
/** The words stay until the box has faded, and then go, so the same words can be announced again. */
export function hide() {
  clearTimeout(timer)
  useToast.setState({ on: false })
  timer = window.setTimeout(() => useToast.setState({ text: '' }), 200)
}
export function toast(text: string) {
  clearTimeout(timer)
  useToast.setState({ text, on: true })
  timer = window.setTimeout(hide, 3200)
}
// What a message said is no longer true once it is undone.
useStore.subscribe((s, was) => { if (s.future.length > was.future.length) hide() })
export function Toast() {
  const { text, on } = useToast()
  return <div className="toast" role="status" data-on={on || undefined}>{text}</div>
}
