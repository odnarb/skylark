import backend from './backend'
import { createStorage } from './store.ts'

export const { loadSettings, saveSettings, getCache, putCache } = createStorage(backend)
export { addPlace, removePlace, defaultPlace, initialSettings } from './settings.ts'
export { searchPlaces } from './search.ts'
export { locate } from './locate.ts'
