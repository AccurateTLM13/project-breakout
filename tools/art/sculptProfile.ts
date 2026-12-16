import * as T from 'three'
import { wngSpeed5Bare } from '../../src/arena/WngSpeed5'

// Flat white silhouette of the bare marker (no loader, no air system) shot with
// a true orthographic side camera. This is the sculpting block: the shape pass
// is judged on this outline before any surface detail is allowed to count.
const renderer = new T.WebGLRenderer({ antialias: true })
renderer.setSize(1200, 620)
renderer.setClearColor(0x000000, 1)
const scene = new T.Scene()
const camera = new T.OrthographicCamera()

export function silhouette() {
  const model = wngSpeed5Bare('#c9f227')
  model.traverse(mesh => {
    if (mesh instanceof T.Mesh) mesh.material = new T.MeshBasicMaterial({ color: 0xffffff })
  })
  scene.add(model)
  const bounds = new T.Box3().setFromObject(model, true)
  const center = bounds.getCenter(new T.Vector3())
  const size = bounds.getSize(new T.Vector3())
  const distance = size.length() * 2
  // Rig space points the muzzle down -Z, so a +X camera is the profile view.
  camera.position.set(center.x + distance, center.y, center.z)
  camera.lookAt(center)
  camera.updateMatrixWorld()
  // Fit the projected extent of every vertex, not the axis-aligned box.
  const view = new T.Box3(), m = new T.Matrix4(), p = new T.Vector3()
  model.traverseVisible(mesh => {
    if (!(mesh instanceof T.Mesh)) return
    m.multiplyMatrices(camera.matrixWorldInverse, mesh.matrixWorld)
    const attr = mesh.geometry.attributes.position
    for (let i = 0; i < attr.count; i++) view.expandByPoint(p.fromBufferAttribute(attr, i).applyMatrix4(m))
  })
  const span = view.getSize(new T.Vector3()), mid = view.getCenter(new T.Vector3())
  const aspect = renderer.domElement.width / renderer.domElement.height
  const halfW = Math.max(span.x, span.y * aspect) * .54
  const halfH = halfW / aspect
  Object.assign(camera, {
    left: mid.x - halfW, right: mid.x + halfW, top: mid.y + halfH, bottom: mid.y - halfH,
    near: distance * .01, far: distance * 2,
  })
  camera.updateProjectionMatrix()
  renderer.render(scene, camera)
  const gl = renderer.getContext()
  if (gl.getError() || gl.isContextLost() || !renderer.info.render.triangles) throw Error('profile render failed')
  const url = renderer.domElement.toDataURL('image/png')
  scene.remove(model)
  // Geometry bounds in model space, so a score can be traced back to units.
  return {
    png: url.split(',')[1],
    box: { min: bounds.min.toArray(), max: bounds.max.toArray() },
    frustum: { left: camera.left, right: camera.right, top: camera.top, bottom: camera.bottom,
      width: renderer.domElement.width, height: renderer.domElement.height },
  }
}
