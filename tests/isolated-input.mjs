// Install before navigation, including when testing archived builds. A headless
// Windows browser can otherwise clip the user's cursor to its viewport.
export function isolatePointer(target) {
  return target.addInitScript(() => {
    Object.defineProperty(Element.prototype, 'requestPointerLock', { value: undefined })
  })
}
