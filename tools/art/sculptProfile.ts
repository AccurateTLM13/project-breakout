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

function fit(model: T.Object3D, camera: T.OrthographicCamera, distance: number) {
  const bounds = new T.Box3().setFromObject(model, true)
  const center = bounds.getCenter(new T.Vector3())
  const size = bounds.getSize(new T.Vector3())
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
  return { bounds, distance }
}

function render(model: T.Object3D, px: number, py: number, pz: number) {
  model.traverse(mesh => {
    if (mesh instanceof T.Mesh) mesh.material = new T.MeshBasicMaterial({ color: 0xffffff })
  })
  scene.add(model)
  const center = new T.Box3().setFromObject(model, true).getCenter(new T.Vector3())
  const size = new T.Box3().setFromObject(model, true).getSize(new T.Vector3())
  const distance = size.length() * 2
  camera.position.set(center.x + px * distance, center.y + py * distance, center.z + pz * distance)
  camera.lookAt(center)
  camera.updateMatrixWorld()
  const info = fit(model, camera, distance)
  renderer.render(scene, camera)
  const gl = renderer.getContext()
  if (gl.getError() || gl.isContextLost() || !renderer.info.render.triangles) throw Error('profile render failed')
  const url = renderer.domElement.toDataURL('image/png')
  scene.remove(model)
  return {
    png: url.split(',')[1],
    box: { min: info.bounds.min.toArray(), max: info.bounds.max.toArray() },
    frustum: { left: camera.left, right: camera.right, top: camera.top, bottom: camera.bottom,
      width: renderer.domElement.width, height: renderer.domElement.height },
  }
}

export function silhouette() {
  const model = wngSpeed5Bare('#c9f227')
  // Rig space points the muzzle down -Z, so a +X camera is the profile view.
  return render(model, 1, 0, 0)
}

/** Evidence view for the angled LCD reference: from the left flank, slightly
 *  toward the muzzle, looking down — the photo's camera, orthographic. */
export function threeQuarter() {
  const model = wngSpeed5Bare('#c9f227')
  const yaw = 18 * Math.PI / 180, pitch = 20 * Math.PI / 180
  return render(model, Math.cos(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.sin(yaw) * Math.cos(pitch))
}
