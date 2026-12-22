import { create } from 'zustand'
import { useStore } from '../store'

const useToast = create<{ text: string }>(() => ({ text: '' }))
let timer = 0
export function toast(text: string) {
  clearTimeout(timer)
  useToast.setState({ text })
  timer = window.setTimeout(() => useToast.setState({ text: '' }), 3200)
}
// What a message said is no longer true once it is undone.
useStore.subscribe((s, was) => { if (s.future.length > was.future.length) useToast.setState({ text: '' }) })
export function Toast() {
  const { text } = useToast()
  return <div className="toast" role="status" data-on={!!text || undefined}>{text}</div>
}
