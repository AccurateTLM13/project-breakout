import { prepareVanguard } from '../../src/arena/markerAssets'
import * as T from 'three'
import { distantMarker } from '../../src/arena/competitionMarker'
import { marker } from '../../src/arena/Marker'
import { baseGear, COLORS, LOADERS, MARKERS, COBALT } from '../../src/sim/content'

// Run against real browser canvases. A warm image cache must not bypass this.
export async function checkMarkers() {
  await prepareVanguard()
  const shapes = new Set<string>()
  const inks = new Set<T.Texture>()
  const sample = document.createElement('canvas')
  sample.width = sample.height = 128
  const context = sample.getContext('2d', { willReadFrequently: true })!
  let count = 0
  for (const [index, profile] of MARKERS.entries()) {
    const require = (ok: unknown, problem: string) => {
      if (!ok) throw Error(profile.name + ' • ' + problem)
    }
    const palettes = new Set<number>()
    const heights: number[] = []
    for (const color of COLORS.keys()) {
      let fixed: T.BufferGeometry | undefined
      for (const hopper of LOADERS.keys()) {
        const gear = { ...baseGear(), marker: index, hopper, color }
        const kit = marker(gear, false)
        const rig = marker(gear, true)
        const proxy = distantMarker(gear)
        proxy.computeBoundingBox()
        const bounds = new T.Box3().setFromObject(kit, true)
        const low = proxy.boundingBox!
        require(proxy.attributes.position.count <= 500 * 3, 'distant triangle budget')
        require(low.min.distanceTo(bounds.min) < .025 && low.max.distanceTo(bounds.max) < .025,
          'distant and close silhouettes disagree')
        proxy.dispose()
        const layers = kit.children.filter((m): m is T.Mesh<T.BufferGeometry, T.MeshStandardMaterial> =>
          m instanceof T.Mesh && m.material instanceof T.MeshStandardMaterial)
        const metal = layers.find(m => m.material.metalness > .5)
        const rubber = layers.find(m => m.material.roughness > .8)
        const smoke = layers.find(m => m.material.roughness < .3)
        const print = layers.find(m => m.name === 'livery')
        require(metal?.material.normalMap && rubber?.material.normalMap && smoke, 'missing finish')
        require(print?.material.map && print.material.alphaTest > 0, 'missing cutout graphics')
        const map = print!.material.map!
        if (!inks.has(map)) {
          // An empty placeholder canvas passes a texture presence check.
          context.clearRect(0, 0, 128, 128)
          context.drawImage(map.image, 0, 0, 128, 128)
          const pixels = context.getImageData(0, 0, 128, 128).data
          let coverage = 0
          for (let i = 3; i < pixels.length; i += 4)
            if (pixels[i] >= print!.material.alphaTest * 255) coverage++
          require(coverage > 0 && coverage < pixels.length / 4, 'empty or solid print')
          inks.add(map)
        }
        // A scaled collar by itself must not pass as a full-size hopper.
        const reservoir = new T.Box3().setFromObject(smoke!, true)
        const extent = reservoir.getSize(new T.Vector3())
        require(extent.z > .2 && extent.y > .1, 'incomplete hopper')
        require(layers.length === kit.children.length && layers.length <= 4 + Number(!!profile.pump), 'draw budget')
        require(!!kit.getObjectByName('stroke') === !!profile.pump, 'pump mismatch')
        if (profile.pump) {
          const slide = rig.getObjectByName('stroke')!
          require(slide.children.length === 1, 'support glove must travel with the slide')
          slide.position.z = .084
          require(kit.getObjectByName('stroke')!.position.z === 0, 'shared animation state')
        }
        let triangles = 0
        for (const { name, geometry, material } of layers) {
          const copy = rig.getObjectByName(name) as T.Mesh
          require(copy.geometry === geometry && copy.material === material && geometry.userData.shared &&
            material.userData.shared, 'unshared ' + name)
          for (const attr of Object.values(geometry.attributes)) {
            require(attr.array.every(Number.isFinite), 'invalid vertex in ' + name)
          }
          triangles += (geometry.index ?? geometry.attributes.position).count / 3
        }
        require(triangles <= 25000, 'review triangle budget')
        const body = metal!.geometry
        fixed ??= body
        if (index !== COBALT) require(fixed === body, 'rebuilt body when changing size')
        if (!hopper) {
          const tint = body.attributes.color.array
          let colorHash = 0
          for (const v of tint) colorHash = Math.imul(colorHash, 31) + Math.round(v * 255)
          palettes.add(colorHash)
        }
        if (!color) {
          heights.push(reservoir.max.y)
          if (!hopper) {
            // Identical geometry with renamed nodes, colors or labels is still a duplicate.
            const xyz = body.attributes.position.array
            let hash = 2166136261
            for (const v of xyz) hash = Math.imul(hash ^ Math.round(v * 1e5), 16777619)
            const key = xyz.length + '/' + hash
            require(!shapes.has(key), 'duplicate metal geometry')
            shapes.add(key)
          }
        }
        count++
      }
    }
    require(palettes.size === (index === COBALT ? 1 : COLORS.length), 'finish selection mismatch')
    require(heights[1] > heights[0] && heights[0] > heights[2], 'loader sizing')
  }
  return count
}
