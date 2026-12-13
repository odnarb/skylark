// The Android app uses SQLite. The browser preview needs no WebAssembly runtime.
export default {
  async getItem(key: string) {
    return globalThis.localStorage.getItem(key)
  },
  async setItem(key: string, value: string) {
    globalThis.localStorage.setItem(key, value)
  },
  async removeItem(key: string) {
    globalThis.localStorage.removeItem(key)
  },
}
