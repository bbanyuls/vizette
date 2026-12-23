import { settle } from '../store'

/** Drag a number to change it. A press without moving still opens it for typing. Shift goes ten times as fast. */
export function scrub(value: number, { min, max, step }: { min: number; max: number; step: number }, set: (n: number) => void, along: 'x' | 'y' = 'x') {
  return (e: React.PointerEvent<HTMLInputElement>) => {
    const el = e.currentTarget
    if (e.button !== 0 || document.activeElement === el) return
    e.preventDefault()
    const from = along === 'x' ? e.clientX : e.clientY, pace = Math.min(8, Math.max(1, 240 / ((max - min) / step)))
    let moved = false
    const move = (m: PointerEvent) => {
      const by = (along === 'x' ? m.clientX : m.clientY) - from
      if (!moved && Math.abs(by) < 3) return
      if (!moved) { moved = true; settle(); document.documentElement.style.cursor = along === 'x' ? 'ew-resize' : 'ns-resize' }
      const n = value + Math.round(by / pace) * step * (m.shiftKey ? 10 : 1)
      set(+Math.min(max, Math.max(min, n)).toFixed(4))
    }
    const up = () => {
      window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up)
      document.documentElement.style.cursor = ''
      if (moved) settle(); else el.focus()
    }
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up)
  }
}
