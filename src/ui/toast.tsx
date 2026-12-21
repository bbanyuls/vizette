import { create } from 'zustand'

const useToast = create<{ text: string }>(() => ({ text: '' }))
let timer = 0
export function toast(text: string) {
  clearTimeout(timer)
  useToast.setState({ text })
  timer = window.setTimeout(() => useToast.setState({ text: '' }), 3200)
}
export function Toast() {
  const { text } = useToast()
  return <div className="toast" role="status" data-on={!!text || undefined}>{text}</div>
}
