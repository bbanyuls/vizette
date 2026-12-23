import { loadAtlas } from './chart/places'

// The editor waits for the maps before it starts, so the tests do too.
await loadAtlas()
