import { Dialog } from '@base-ui/react/dialog'
import { X } from '@phosphor-icons/react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { TYPES } from '../chart/types'
import { SUBJECTS, type Example } from '../examples'
import { add } from '../store'
import { Mini } from './Chart'
import { toast } from './toast'

/** Drawn when it comes near the screen. Many of these at once would hold up the window. */
function Near({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLSpanElement>(null), [seen, setSeen] = useState(false)
  useEffect(() => {
    const watch = new IntersectionObserver((all) => { if (all.some((x) => x.isIntersecting)) { setSeen(true); watch.disconnect() } }, { rootMargin: '400px' })
    watch.observe(ref.current!)
    return () => watch.disconnect()
  }, [])
  return seen ? children : <span ref={ref} aria-hidden />
}

/** Finished charts by subject. Opening one makes a copy to work on. */
export default function Gallery({ list, shelf, onClose, onMade }: { list: Example[]; shelf: string; onClose: () => void; onMade: () => void }) {
  const [query, setQuery] = useState('')
  const words = query.toLowerCase().split(/\s+/).filter(Boolean), typeOf = (e: Example) => TYPES.find((t) => t.id === e.spec.type)!
  const found = list.filter((e) => { const text = `${e.id} ${e.subject} ${e.shows} ${typeOf(e).name} ${typeOf(e).words}`.toLowerCase(); return words.every((w) => text.includes(w)) })
  const use = (e: Example) => { add({ ...structuredClone(e.spec), id: crypto.randomUUID(), shelf }); onMade(); toast('A copy to work on. Its numbers are samples, so put yours in under Data') }
  return (
    <Dialog.Root open onOpenChange={(v) => v || onClose()}>
      <Dialog.Portal>
        <Dialog.Popup className="library" style={{ ['--tall' as string]: '216px' }} finalFocus={() => document.querySelector<HTMLElement>('.paper-svg')}>
          <header>
            <Dialog.Title>Examples</Dialog.Title>
            <input className="field" aria-label="Filter examples" placeholder="Filter by subject, type or technique" value={query} onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && query && found[0]) use(found[0])
                if (e.key === 'Escape' && query) { e.stopPropagation(); setQuery('') }
              }} />
            <Dialog.Close className="icon" aria-label="Close"><X /></Dialog.Close>
          </header>
          <div className="shelves">
            {SUBJECTS.map((name) => ({ name, some: found.filter((e) => e.subject === name) })).filter((s) => s.some.length).map(({ name, some }) => (
              <section key={name} className="shelf" aria-label={name}>
                <div><h3>{name}</h3><p>{some.length} {some.length === 1 ? 'example' : 'examples'}</p></div>
                <ul className="cards" data-wrap>
                  {some.map((e) => (
                    <li key={e.id} className="card">
                      <button aria-label={`${e.shows}. ${typeOf(e).name}: ${e.id}`} title={e.id} style={{ width: `calc(var(--tall) * ${Math.min(2.4, e.spec.width / e.spec.height)})` }} onClick={() => use(e)}>
                        <Near><Mini spec={e.spec} /></Near><em>{e.shows}</em>
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
            {!found.length && <p className="nothing" role="status">No example matches “{query}”</p>}
          </div>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
