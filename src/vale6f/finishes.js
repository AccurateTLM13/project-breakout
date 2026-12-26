import { Color, Float32BufferAttribute } from 'three'
import { item } from '../sim/styles'

// All modifications are made on private geometry or materials. The shared rig,
// marker socket, grip transforms and numeric hit zones stay in the original pose.
function pattern(id, x, y, z) {
  const edge = Math.abs(x)
  if (id === 'ridge') return y > 1.735 || y < 1.603 + edge * 0.6
  if (id === 'ember') return y < 1.637 + edge * 0.32 || edge > 0.096
  if (id === 'stealth') return y > 1.731 || (y < 1.65 && Math.abs(y - 1.584 - edge * 0.52) < 0.015)
  return y > 1.735 || y < 1.58 || edge > 0.065 || (z > 0.13 && edge < 0.017)
}
function shell(geo, mask, base) {
  const pos = geo.attributes.position
  const colors = new Float32BufferAttribute(new Float32Array(pos.count * 3), 3)
  const panel = new Color(mask.primary),
    trim = new Color(mask.id === 'stealth' ? mask.accent : '#192133')
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i),
      y = pos.getY(i),
      z = pos.getZ(i)
    let color = base
    if (y > 1.535) {
      color = pattern(mask.id, x, y, z) ? panel : trim
      // Shape the existing sun peak without pulling on the lens rim.
      if (y > 1.733 && z > 0.168) {
        const weight = Math.min(1, (z - 0.168) / 0.024),
          edge = Math.min(1, Math.abs(x) / 0.09)
        const length = {
          ridge: 0.018 * (1 - edge),
          ember: -0.013,
          stealth: -0.018,
          crown: 0.012 * Math.abs(1 - 2 * edge),
        }[mask.id]
        pos.setZ(i, z + length * weight)
        pos.setY(i, y + weight * (mask.id === 'ridge' ? 0.008 : mask.id === 'ember' ? -0.006 : 0.002))
      }
    }
    colors.setXYZ(i, color.r, color.g, color.b)
  }
  geo.setAttribute('color', colors)
  geo.computeVertexNormals()
}
export function paintMask(object, style) {
  const mask = item('mask', style?.mask)
  if (mask.id === 'classic') return
  for (const mesh of object.getObjectByName('Uniform').children) {
    if (mesh.material.name === 'Fire lens') {
      mesh.material = mesh.material.clone()
      mesh.material.userData = { ...mesh.material.userData, shared: false }
      mesh.material.color.set(mask.accent)
      mesh.material.metalness = 0.77
    }
    if (mesh.material.name === 'Moulded graphite') {
      mesh.material = mesh.material.clone()
      mesh.material.userData = { ...mesh.material.userData, shared: false }
      mesh.geometry = mesh.geometry.clone()
      mesh.geometry.userData = { ...mesh.geometry.userData, shared: false }
      shell(mesh.geometry, mask, mesh.material.color)
      mesh.material.vertexColors = true
      mesh.material.color.set(0xffffff)
    }
  }
}

// The distant body combines materials into vertex colors.
export function distant(base, style) {
  const finish = item('mask', style?.mask)
  if (finish.level === 1) return base
  const geo = base.clone()
  const { position: p, color: c } = geo.attributes
  const primary = new Color(finish.primary),
    accent = new Color(finish.accent)
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i)
    if (y <= 1.535 || y >= 1.76 || z <= 0.025) continue
    const color = c.getX(i) > 0.5 && c.getY(i) < 0.4 ? accent : pattern(finish.id, x, y, z) ? primary : null
    if (color) c.setXYZ(i, color.r, color.g, color.b)
  }
  return geo
}
