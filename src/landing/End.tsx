import { useSyncExternalStore } from 'react'
import { Art } from '../picture/Art'
import { front } from './changed'
import type { Lines } from '../picture/paint'
import { shades } from '../picture/shades'

/** The picture at the end has the line of the first one, lower, with room for words above it. */
export function End() {
  const now = useSyncExternalStore(front.hear, front.get)
  return now && <Art lines={now.lines.map((l) => l.map((v) => v * 0.62)) as Lines} colors={shades(now.color)} seed={5.2} />
}
