// Keep the lab payload out of ordinary matches. Load before constructing synchronous rigs.
let loaded: typeof import('./importedMarker') | undefined

export async function prepareVanguard() {
  loaded ??= await import('./importedMarker')
}

export function vanguard() {
  if (!loaded) throw new Error('Vanguard assets have not been loaded')
  return loaded
}
