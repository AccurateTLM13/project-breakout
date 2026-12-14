import * as T from 'three'
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
import '@fontsource/barlow-condensed/latin-700.css'
import '@fontsource/barlow-condensed/latin-800-italic.css'
import { film, lightProbe, rigLighting } from '../../src/arena/daylight'
import { disposeScene } from '../../src/arena/model'
import { catalog } from './catalog'

const renderer = new T.WebGLRenderer({ alpha: true, antialias: true })
const camera = new T.OrthographicCamera()
const scene = new T.Scene()
film(renderer)
rigLighting(scene, lightProbe())
renderer.setSize(960, 576)
renderer.setClearColor(0xdde3ed, 1)

function pose(model: T.Object3D, azimuth: number, elevation: number) {
  const bounds = new T.Box3().setFromObject(model, true)
  const center = bounds.getCenter(new T.Vector3())
  const distance = bounds.getSize(new T.Vector3()).length() * 2
  if (!(distance > 0 && Number.isFinite(distance))) throw Error('Empty or invalid bounds')
  camera.position.setFromSphericalCoords(distance, Math.PI / 2 - elevation, azimuth).add(center)
  camera.lookAt(center)
  camera.updateMatrixWorld()
  // Fit projected vertices, not an axis-aligned bounding box. A long, narrow
  // silhouette should occupy the frame even when viewed at a steep angle.
  const view = new T.Box3(), matrix = new T.Matrix4(), p = new T.Vector3()
  model.traverseVisible(mesh => {
    if (!(mesh instanceof T.Mesh)) return
    matrix.multiplyMatrices(camera.matrixWorldInverse, mesh.matrixWorld)
    const attr = mesh.geometry.attributes.position
    for (let i = 0; i < attr.count; i++) view.expandByPoint(p.fromBufferAttribute(attr, i).applyMatrix4(matrix))
  })
  const size = view.getSize(new T.Vector3())
  const half = .55 * Math.max(size.y, size.x * .6)
  const { x, y } = view.getCenter(new T.Vector3())
  Object.assign(camera, { left: x - half / .6, right: x + half / .6, top: y + half, bottom: y - half,
    near: distance * .01, far: distance * 2 })
  camera.updateProjectionMatrix()
  renderer.render(scene, camera)
  const gl = renderer.getContext()
  const error = gl.getError()
  if (error || gl.isContextLost() || !renderer.info.render.triangles) throw Error('WebGL render failed ' + error)
  const canvas = renderer.domElement
  return canvas.toDataURL('image/webp', .92).split(',')[1]
}

async function exportModel(model: T.Object3D) {
  // Index matching vertices offline. Keep normals, colors and UV seams distinct
  // and leave the runtime's shared geometry untouched.
  const copy = model.clone()
  copy.traverse(mesh => {
    if (mesh instanceof T.Mesh && !mesh.geometry.index)
      mesh.geometry = mergeVertices(mesh.geometry, 1e-6)
  })
  const bytes = await new GLTFExporter().parseAsync(copy, { binary: true }) as ArrayBuffer
  const check = (await new GLTFLoader().parseAsync(bytes, '')).scene
  const bounds = new T.Box3().setFromObject(model, true)
  const actual = new T.Box3().setFromObject(check, true)
  const inventory = (obj: T.Object3D) => {
    let triangles = 0, maps = 0
    obj.traverseVisible(mesh => {
      if (!(mesh instanceof T.Mesh)) return
      triangles += (mesh.geometry.index ?? mesh.geometry.attributes.position).count / 3
      for (const m of [mesh.material].flat()) if (m.map) maps++
    })
    return [triangles, maps].join('/')
  }
  if (bounds.min.distanceTo(actual.min) > .0001 || bounds.max.distanceTo(actual.max) > .0001 ||
      inventory(model) !== inventory(check)) throw Error('GLB geometry or base texture count changed on import')
  const reader = new FileReader()
  return new Promise<string>((resolve, reject) => {
    reader.onload = () => resolve(String(reader.result).split(',')[1])
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(new Blob([bytes]))
  })
}

export async function render(id: string, includeGLB: boolean) {
  await Promise.all(['700', 'italic 800'].map(weight => document.fonts.load(weight + ' 48px "Barlow Condensed"')))
  const asset = catalog.find(item => item.id === id)!
  const model = await asset.create()
  model.name ||= asset.name
  scene.add(model)
  try {
    const files: Record<string, string> = {}
    files['hero.webp'] = pose(model, asset.front - .52, .21)
    files['front.webp'] = pose(model, asset.front, 0)
    files['reverse.webp'] = pose(model, asset.front + Math.PI, .055)
    // The first draw may also initialize Three's environment map.
    const { calls, triangles } = renderer.info.render
    if (includeGLB) files[id + '.glb'] = await exportModel(model)
    return { files, calls, triangles }
  } finally {
    scene.remove(model)
    disposeScene(model)
  }
}
