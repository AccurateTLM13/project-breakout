import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { horizon, turf, stand } from 'virtual:media'

// Parts that move as one piece share one vertex-colored draw call.
export class Builder {
  parts: T.BufferGeometry[] = []
  add(
    shape: T.BufferGeometry,
    color: string | number,
    x: number,
    y: number,
    z: number,
    rx = 0,
    ry = 0,
    rz = 0,
  ) {
    const g = shape.index ? shape.toNonIndexed() : shape
    g.rotateX(rx)
    g.rotateY(ry)
    g.rotateZ(rz)
    g.translate(x, y, z)
    const tint = new T.Color(color)
    const values = new Float32Array(g.attributes.position.count * 3)
    for (let i = 0; i < values.length; i += 3) {
      values[i] = tint.r
      values[i + 1] = tint.g
      values[i + 2] = tint.b
    }
    g.setAttribute('color', new T.BufferAttribute(values, 3))
    this.parts.push(g)
    return this
  }
  box(
    c: string,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    round = 0,
    rx = 0,
    ry = 0,
    rz = 0,
  ) {
    return this.add(
      round ? new RoundedBoxGeometry(w, h, d, 1, round) : new T.BoxGeometry(w, h, d),
      c,
      x,
      y,
      z,
      rx,
      ry,
      rz,
    )
  }
  oval(
    c: string,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    detail = 10,
    rx = 0,
    ry = 0,
    rz = 0,
  ) {
    return this.add(
      new T.SphereGeometry(1, detail, Math.max(5, (detail * 0.6) | 0)).scale(w, h, d),
      c,
      x,
      y,
      z,
      rx,
      ry,
      rz,
    )
  }
  tube(
    c: string,
    x: number,
    y: number,
    z: number,
    r: number,
    h: number,
    rx = 0,
    rz = 0,
    r2 = r,
    segments = 12,
  ) {
    return this.add(new T.CylinderGeometry(r, r2, h, segments), c, x, y, z, rx, 0, rz)
  }
  geometry() {
    const geometry = mergeGeometries(this.parts, false)
    this.parts.length = 0
    return geometry
  }
  finish(shininess = 17, specular = 0x303030) {
    const material = new T.MeshPhongMaterial({ vertexColors: true, shininess, specular })
    return new T.Mesh(this.geometry(), material)
  }
}

export function canvasMap(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void) {
  const el = document.createElement('canvas')
  el.width = w
  el.height = h
  draw(el.getContext('2d')!)
  const t = new T.CanvasTexture(el)
  t.colorSpace = T.SRGBColorSpace
  t.anisotropy = 4
  return t
}
const plates = { horizon, turf, stand }
export function bitmap(file: keyof typeof plates, repeatX = 1, repeatY = 1) {
  const t = new T.TextureLoader().load(plates[file])
  t.colorSpace = T.SRGBColorSpace
  t.wrapS = T.RepeatWrapping
  t.wrapT = repeatY === 1 ? T.ClampToEdgeWrapping : T.RepeatWrapping
  t.repeat.set(repeatX, repeatY)
  t.anisotropy = 4
  return t
}
export function panel(
  parent: T.Object3D,
  material: T.Material,
  w: number,
  h: number,
  x: number,
  y: number,
  z: number,
  ry = 0,
  rx = 0,
) {
  const plane = new T.Mesh(new T.PlaneGeometry(w, h), material)
  plane.position.set(x, y, z)
  plane.rotation.order = 'YXZ'
  plane.rotation.set(rx, ry, 0)
  parent.add(plane)
  return plane
}
/** Mark a geometry/material/texture as cache-owned: disposeScene must never dispose it. */
export function share<T extends { userData: Record<string, unknown> }>(x: T): T {
  x.userData.shared = true
  return x
}

/** Detach per-renderer Three.js dispose listeners from cache-owned assets. */
export function releaseShared(root: T.Object3D) {
  const seen = new Set<T.BufferGeometry | T.Material | T.Texture>()
  const drop = (x: T.BufferGeometry | T.Material | T.Texture | null | undefined) => {
    if (!x || !x.userData?.shared || seen.has(x)) return
    seen.add(x)
    x.dispatchEvent({ type: 'dispose' })
  }
  root.traverse((obj) => {
    if (obj instanceof T.Mesh || obj instanceof T.Sprite || obj instanceof T.Points) {
      drop(obj.geometry)
      const list = Array.isArray(obj.material) ? obj.material : [obj.material]
      for (const m of list) {
        drop(m)
        for (const value of Object.values(m))
          if (value instanceof T.Texture) drop(value)
      }
    }
  })
}

export function disposeScene(root: T.Object3D) {
  const used = new Set<T.Material>()
  root.traverse((obj) => {
    if (obj instanceof T.Mesh || obj instanceof T.Sprite || obj instanceof T.Points) {
      if (!obj.geometry?.userData.shared) obj.geometry?.dispose()
      const list = Array.isArray(obj.material) ? obj.material : [obj.material]
      for (const m of list) {
        if (used.has(m) || m.userData.shared) continue
        for (const value of Object.values(m))
          if (value instanceof T.Texture && !value.userData.shared) value.dispose()
        used.add(m)
        m.dispose()
      }
      if (obj instanceof T.InstancedMesh) obj.dispose()
      if (obj instanceof T.SkinnedMesh) obj.skeleton.dispose()
    }
    if (obj instanceof T.DirectionalLight) obj.shadow.dispose()
  })
  root.clear()
}
