import type { ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/schibsted-grotesk'
import '@fontsource-variable/geist'
import '@fontsource-variable/source-serif-4'
import '@fontsource-variable/sofia-sans-condensed'
import '@fontsource-variable/figtree'
import '@fontsource-variable/ibm-plex-sans'
import '@fontsource-variable/newsreader'
import '@fontsource-variable/bricolage-grotesque'
import { loadAtlas } from '../chart/places'
import { Checks } from './Checks'
import { End } from './End'
import { Hero } from './Hero'
import { Looks } from './Looks'
import { Paste } from './Paste'
import { Sizes } from './Sizes'

// An iPhone zooms in on small text that is typed in, unless the page says how far. Pinching still works there.
if (/iP(hone|ad|od)/.test(navigator.userAgent)) (document.querySelector('meta[name=viewport]') as HTMLMetaElement).content += ', maximum-scale=1'

const at = (id: string) => document.getElementById(id)!
createRoot(at('hero')).render(<Hero />)

/** Charts further down are drawn when they come close, or one by one while nothing else happens. Some of them are maps. */
const later = new Map<Element, () => void>()
const now = (el: Element) => { near.unobserve(el); later.get(el)?.(); later.delete(el) }
const near = new IntersectionObserver((all) => { for (const e of all) if (e.isIntersecting) now(e.target) }, { rootMargin: '800px' })
const when = (el: HTMLElement, into: HTMLElement, node: ReactNode) => { later.set(el, () => void loadAtlas().then(() => createRoot(into).render(node))); near.observe(el) }
/** These sections have words of their own, and what is drawn goes below them. */
const below = (id: string) => at(id).appendChild(document.createElement('div'))
when(at('paste'), below('paste'), <Paste />)
when(at('looks'), below('looks'), <Looks band={at('looks')} />)
// This box has no size of its own, so its section is watched.
when(at('checks').parentElement!, at('checks'), <Checks />)
when(at('sizes'), at('sizes'), <Sizes />)
when(at('end').parentElement!, at('end'), <End />)

const idle = window.requestIdleCallback ?? ((f: () => void) => setTimeout(f, 200))
const rest = () => { const [next] = later.keys(); if (next) { now(next); idle(rest) } }
setTimeout(() => idle(rest), 1500)

for (const b of document.querySelectorAll('[data-share]')) b.addEventListener('click', async () => {
  const url = location.origin + '/', asked = 'Send the link to your computer', say = (t: string) => { document.querySelector('[data-shared]')!.textContent = t; b.textContent = t; setTimeout(() => { b.textContent = asked }, 4000) }
  try { if (navigator.share) await navigator.share({ title: 'DataHandle', url }); else { await navigator.clipboard.writeText(url); say('Link copied') } } catch (e) { if ((e as Error).name !== 'AbortError') say(`Open ${location.host} on your computer`) }
})
