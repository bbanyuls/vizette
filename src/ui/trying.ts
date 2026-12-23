import type { Spec } from '../chart/types'
import { peek } from '../store'

let timer = 0
const stop = () => { clearTimeout(timer); peek(null) }
/** Shows a choice on the sheet while the pointer rests on it. Passing over a button is no question, so it waits a moment. */
export const trying = (make: () => Spec) => ({
  onPointerEnter: (e: React.PointerEvent) => { if (e.pointerType === 'touch') return; clearTimeout(timer); timer = window.setTimeout(() => peek(make()), 90) },
  onPointerLeave: stop,
  onPointerDown: () => clearTimeout(timer),
  onFocus: (e: React.FocusEvent) => { if (e.currentTarget.matches(':focus-visible')) { clearTimeout(timer); peek(make()) } },
  onBlur: stop,
})
