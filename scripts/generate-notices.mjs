// Run with Node after changing direct production dependencies.
import { existsSync, readFileSync, writeFileSync } from 'node:fs'

const root = new URL('../', import.meta.url)
const read = (path) => readFileSync(new URL(path, root), 'utf8')
const texts = []

function notice(path) {
  const text = read(path).replaceAll('\r\n', '\n').trim()
  const existing = texts.indexOf(text)
  return existing < 0 ? texts.push(text) - 1 : existing
}

const packages = Object.keys(JSON.parse(read('package.json')).dependencies)
  .sort()
  .map((name) => {
    const folder = 'node_modules/' + name + '/'
    const { version, license } = JSON.parse(read(folder + 'package.json'))
    let path = folder + 'LICENSE'
    // Expo SDK 55 omits the file in some packages. @expo/config bundles
    // the monorepo notice from https://github.com/expo/expo/blob/sdk-55/LICENSE.
    if (!existsSync(new URL(path, root)) && /^expo(-|$)/.test(name) && license === 'MIT') {
      path = 'node_modules/@expo/config/LICENSE'
    }
    const notices = [notice(path)]
    if (name.startsWith('@expo-google-fonts/')) notices.push(notice(folder + 'LICENSE_FONT'))
    return { name, version, notices }
  })

writeFileSync(
  new URL('src/notices.json', root),
  JSON.stringify({ packages, texts }, null, 2) + '\n',
)
