import { createRoot } from 'react-dom/client'
import '@fontsource-variable/geist'
import '@fontsource-variable/schibsted-grotesk'
import '@fontsource-variable/source-serif-4'
import '@fontsource-variable/sofia-sans-condensed'
import '@fontsource-variable/figtree'
import '@fontsource-variable/ibm-plex-sans'
import '@fontsource-variable/newsreader'
import '@fontsource-variable/bricolage-grotesque'
import { IconContext } from '@phosphor-icons/react'
import { loadAtlas } from './chart/places'
import { FONTS } from './chart/themes'
import { bring } from './start'
import { add } from './store'
import { App } from './ui/App'
import './styles.css'
import './ui/mode'

// A chart begun on the landing page goes on here.
const begun = bring()
if (begun) add(begun)

// Text is measured while drawing, so the chart fonts must be ready first. Places in a table are looked up in the maps.
const fonts = Promise.all(FONTS.map((f) => document.fonts.load(`400 16px "${f.value}"`)))
Promise.all([Promise.race([fonts, new Promise((r) => setTimeout(r, 2500))]), loadAtlas()])
  .catch(() => {})
  .then(() => createRoot(document.getElementById('root')!).render(<IconContext.Provider value={{ className: 'ph', size: 16 }}><App /></IconContext.Provider>))
