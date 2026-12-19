import * as T from 'three'
import { turf as turfPlate } from 'virtual:media'
import { X, Z } from '../sim/field'
import { bitmap, canvasMap, panel, share } from './model'
import { randomSource } from './surfaces'

// One field-sized map. Red controls the wet sheen, green records wear, blue is chalk.
function grounds() {
  const size = 2048
  const map = canvasMap(size, size, c => {
    const rand = randomSource(932)
    c.scale(size / 54, size / 54)
    c.translate(27, 27)
    c.fillStyle = '#370900'
    c.fillRect(-27, -27, 54, 54)
    for (let i = -8; i <= 8; i += 2) {
      c.fillStyle = '#633100'
      c.fillRect(-27, i * 3.25, 54, 3.25)
    }
    for (let i = 0; i < 5300; i++) {
      const x = (rand() - .5) * 44, y = (rand() - .5) * 52
      const g = c.createRadialGradient(0, 0, 0, 0, 0, 1)
      g.addColorStop(0, i % 3 ? '#ffa40099' : '#021a0080')
      g.addColorStop(1, '#721a0000')
      c.save()
      c.translate(x, y)
      c.rotate(rand() * Math.PI)
      c.scale(.13 + rand() ** 5 * 3.8, .07 + rand() ** 4 * 1.8)
      c.fillStyle = g
      c.fillRect(-1, -1, 2, 2)
      c.restore()
    }
    for (let i = 0; i < 720; i++) {
      c.save()
      c.translate((rand() - .5) * 38, (rand() - .5) * 46)
      c.rotate((rand() - .5) * 2.2)
      for (let j = 0; j < 52; j++) {
        c.fillStyle = j % 4 ? '#bada002b' : '#1635004e'
        c.fillRect(rand() * .34, rand() * .78, .019 + .041 * rand(), .1 + rand() ** 4 * .56)
      }
      c.restore()
    }
    c.fillStyle = '#5660e6'
    for (const s of [-1, 1]) {
      c.fillRect(s * X - .048, -Z, .096, 2 * Z)
      c.fillRect(-X, s * Z - .06, 2 * X, .12)
      c.fillRect(-2.16, s * 21.12 - .035, 4.32, .07)
      for (const x of [-2.16, 2.16]) c.fillRect(x - .03, s * 22.06 - .935, .06, 1.87)
      for (let i = -6; i <= 6; i++)
        for (let j = 1; j < 8; j++) c.fillRect(i * 2.94 - .08, s * j * 2.88 - .03, .16, .06)
      for (let i = -7; i <= 7; i++) c.fillRect(s * (X - .26) - .25, i * 2.88 - .03, .5, .06)
    }
    c.fillRect(-X, -.057, 2 * X, .114)
  })
  map.colorSpace = T.NoColorSpace
  map.anisotropy = 4
  return share(map)
}

function turfMaterial() {
  const grass = share(bitmap(turfPlate, 46, 46))
  grass.anisotropy = 8
  const mask = grounds()
  const m = new T.MeshPhongMaterial({
    map: grass, bumpMap: grass, bumpScale: .31, shininess: 25, specular: 0x474840,
  })
  m.onBeforeCompile = shader => {
    shader.uniforms.ground = { value: mask }
    shader.fragmentShader = 'uniform sampler2D ground;\n' + shader.fragmentShader
      .replace('#include <map_fragment>', `
        vec3 fiber = texture2D(map, vMapUv).rgb;
        vec3 pitch = texture2D(ground, (vMapUv / 46. - .5) * (166. / 54.) + .5).rgb;
        float blades = dot(fiber, vec3(.22, .65, .13));
        vec3 tint = mix(vec3(.34,.94,.39), vec3(1.18,1.12,.47), pitch.g);
        diffuseColor.rgb = blades * mix(tint, vec3(4.8,4.94,4.84), pitch.b);
      `).replace('#include <specularmap_fragment>', `
        float specularStrength = (.012 + pitch.r * pitch.r * .26) * min(blades * 12., 2.);
      `)
  }
  return share(m)
}

// A toroidal patch follows the player. The blades stay fixed in world space and shrink
// below the turf before wrapping to the opposite edge. No streaming or CPU updates.
function blades() {
  const rand = randomSource(1424)
  const positions: number[] = [], colors: number[] = [], normals: number[] = [], roots: number[] = []
  for (let i = 0; i < 12500; i++) {
    const x = rand() * 10, z = rand() * 10
    const luma = .4 + rand() ** 2 * 1.19
    for (let j = 0; j < 3; j++) {
      const a = rand() * 6.28, dx = Math.cos(a), dz = Math.sin(a)
      const width = .003 + rand() * .006, length = .018 + rand() * .037
      positions.push(x, 0, z, x + width * dx, 0, z + width * dz,
        x + .019 * dz + .012, length, z - .019 * dx)
      for (const shade of [.35, .35, 1.7]) {
        const v = shade * luma
        roots.push(x, z)
        colors.push(.083 * v, .135 * v, .037 * v)
        normals.push(dx * .36, .92, dz * .36)
      }
    }
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('rootXZ', new T.Float32BufferAttribute(roots, 2))
  geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  geo.setAttribute('normal', new T.Float32BufferAttribute(normals, 3))
  const mat = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide })
  mat.onBeforeCompile = shader => {
    shader.vertexShader = 'attribute vec2 rootXZ;\n' + shader.vertexShader.replace('#include <begin_vertex>', `
      vec3 transformed = position;
      vec2 rel = rootXZ - cameraPosition.xz;
      transformed.xz -= floor(rel * .1 + .5) * 10.;
      transformed.y *= 1. - smoothstep(2.6, 4.85, distance(transformed.xz, cameraPosition.xz));
    `)
  }
  const lawn = new T.Mesh(share(geo), share(mat))
  lawn.receiveShadow = true
  lawn.frustumCulled = false
  return lawn
}

let material: T.Material | undefined
let patch: T.Mesh | undefined
export function turf(scene: T.Scene) {
  material ??= turfMaterial()
  const lawn = panel(scene, material, 166, 166, 0, 0, 0, 0, -Math.PI / 2)
  lawn.receiveShadow = true
  let local: T.Mesh | undefined
  return (visible: boolean) => {
    if (visible && !local) {
      patch ??= blades()
      local = patch.clone()
      scene.add(local)
    }
    if (local) local.visible = visible
  }
}
