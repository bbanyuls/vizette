import { createRoot } from 'react-dom/client'
import '@fontsource-variable/geist'
import '@fontsource-variable/schibsted-grotesk'
import '@fontsource-variable/source-serif-4'
import '@fontsource-variable/sofia-sans-condensed'
import '@fontsource-variable/figtree'
import '@fontsource-variable/ibm-plex-sans'
import '@fontsource-variable/newsreader'
import '@fontsource-variable/bricolage-grotesque'
import { FONTS } from './chart/themes'
import { App } from './ui/App'
import './styles.css'
import './ui/mode'

// Text is measured while drawing, so the chart fonts must be ready first.
const fonts = Promise.all(FONTS.map((f) => document.fonts.load(`400 16px "${f.value}"`)))
Promise.race([fonts, new Promise((r) => setTimeout(r, 2500))])
  .catch(() => {})
  .then(() => createRoot(document.getElementById('root')!).render(<App />))
