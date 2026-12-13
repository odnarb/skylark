const { getDefaultConfig } = require('expo/metro-config')
const config = getDefaultConfig(__dirname)
// Skip local build tools, virtual device images, and screenshots.
config.resolver.blockList = [
  /[\\/]\.tools[\\/](emulator|jdk[^\\/]*|npm)[\\/]/,
  /[\\/]\.impeccable[\\/]review[\\/]/,
]
module.exports = config
