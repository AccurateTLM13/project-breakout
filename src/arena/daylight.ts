import * as T from 'three'
import { horizon, venues } from 'virtual:media'
import { randomSource } from './surfaces'
import { bitmap, canvasMap, share } from './model'

// One world-space key for the sky, the shadow camera, the reflection probe and the view rig.
export const sunlight = new T.Vector3(-0.56, 0.425, -0.83).normalize()

export function film(renderer: T.WebGLRenderer) {
  renderer.toneMapping = T.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.06
}

let radiance: Uint16Array | undefined

/** Compact linear HDR panorama. Three prefilters it once per WebGL context for rough surfaces.
 * Keep the data across matches but dispose the context's texture (and derived PMREM) on exit. */
export function lightProbe() {
  const w = 512, h = w / 2
  if (!radiance) {
    radiance = new Uint16Array(w * h * 4)
    const dir = new T.Vector3(), color = new T.Color()
    const zenith = new T.Color(0.36, 0.68, 1.15), horizon = new T.Color(1.4, 1.56, 1.74)
    const warm = new T.Color()
    for (let j = 0, i = 0; j < h; j++) {
      const lat = Math.PI * ((j + 0.5) / h - 0.5)
      const y = Math.sin(lat)
      for (let k = 0; k < w; k++) {
        const a = 2 * Math.PI * ((k + 0.5) / w - 0.5)
        dir.set(Math.cos(a) * Math.cos(lat), y, Math.sin(a) * Math.cos(lat))
        const alignment = Math.max(0, sunlight.dot(dir))
        color.copy(horizon).lerp(zenith, Math.max(y, 0) ** 0.6)
        color.add(warm.setRGB(1, 0.58, 0.24).multiplyScalar(3.8 * alignment ** 9 + 15 * alignment ** 100))
        // Stands, contrasting roofline, lit panels and turf.
        if (y < 0.18 + 0.045 * Math.sin(a * 6)) {
          const board = y > 0.072 && y < 0.116 && Math.sin(17 * a) > -0.1
          if (board) color.setRGB(0.76, 0.83, 0.46)
          else if (y > -0.07) color.setRGB(0.044, 0.055, 0.068)
          else color.setRGB(0.095, 0.126, 0.065)
        }
        const bank = Math.abs(Math.cos(4 * a + 0.45))
        if (bank > 0.952 && Math.abs(y - 0.32) < 0.039)
          color.setRGB(16, 17, 19)
        radiance[i++] = T.DataUtils.toHalfFloat(color.r)
        radiance[i++] = T.DataUtils.toHalfFloat(color.g)
        radiance[i++] = T.DataUtils.toHalfFloat(color.b)
        radiance[i++] = T.DataUtils.toHalfFloat(1)
      }
    }
  }
  const map = new T.DataTexture(radiance, w, h, T.RGBAFormat, T.HalfFloatType)
  map.minFilter = map.magFilter = T.LinearFilter
  map.mapping = T.EquirectangularReflectionMapping
  map.needsUpdate = true
  return map
}

let atlas: T.Texture | undefined
let plate: T.Texture | undefined
const domes = new Map<number, T.Mesh>()
function skyDome(id: number) {
  let dome = domes.get(id)
  if (!dome) {
    plate ??= share(bitmap(horizon))
    plate.wrapS = T.MirroredRepeatWrapping
    atlas ??= share(new T.TextureLoader().load(venues))
    atlas.colorSpace = T.SRGBColorSpace
    atlas.wrapS = T.MirroredRepeatWrapping
    atlas.anisotropy = 4
    const material = share(new T.ShaderMaterial({
      side: T.BackSide, depthWrite: false,
      uniforms: {
        plate: { value: plate }, sun: { value: sunlight }, skyline: { value: atlas }, course: { value: id },
      },
      vertexShader: `
        varying vec3 ray;
        varying vec2 st;
        void main() {
          st = uv;
          ray = position;
          vec4 screen = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.);
          gl_Position = screen.xyww;
        }`,
      fragmentShader: `
        uniform sampler2D plate;
        uniform sampler2D skyline;
        uniform float course;
        uniform vec3 sun;
        varying vec3 ray;
        varying vec2 st;
        void main() {
          vec3 v = normalize(ray);
          float d = max(0., 1. - dot(v, sun));
          vec2 uv = vec2(st.x * 4. + .39, (st.y - .5) * 1.66 + .193);
          // Break the mirrored edges of the panorama with a second, oblique cloud sample.
          float edge = 1. - smoothstep(.015, .23, abs(fract(uv.x + .5) - .5));
          vec3 photo = texture2D(plate, uv).rgb;
          vec2 shifted = vec2(uv.x + .32 + .24 * v.y, uv.y * .84 + .061);
          photo = mix(photo, texture2D(plate, shifted).rgb, edge * smoothstep(.13, .28, v.y));
          float cloud = smoothstep(.19, .94, photo.r - .21 * (photo.b - photo.r));
          float veil = texture2D(plate, vec2(1. - uv.x * .5, .28 + v.y * .32)).r;
          cloud = max(cloud, smoothstep(.28, .91, veil) * .52);
          float low = exp(-max(0., v.y) * 4.6);
          vec3 air = mix(vec3(.016, .078, .157), vec3(.39, .54, .72), low);
          vec3 sky = mix(air, vec3(.61, .71, .78), cloud);
          // Relight the existing mountain panorama without attaching it to camera translation.
          vec3 hills = photo * vec3(.61, .57, .50) + vec3(.04, .065, .094);
          sky = mix(hills, sky, smoothstep(.103, .156, v.y));
          sky = mix(sky, vec3(.052, .134, .23), smoothstep(.68, .97, v.y));
          float silver = .22 + 1.26 * cloud + .6 * low;
          sky += vec3(1., .47, .126) * silver * (1.49 * exp(-6.2*d) + 1.85 * exp(-56.*d));
          sky += vec3(1., .72, .39) * (.003 / (d + .00008) + 33.*(1.-smoothstep(.00008,.00018,d)));
          // Directional sampling keeps the horizon at infinity. Clamp within each atlas band.
          if (course >= 3.) {
            float height = course == 5. ? .56 : course == 4. ? .38 : .42;
            float h = clamp(v.y / height, .03, .982);
            vec2 landUV = vec2(st.x * 4. + .47, (5. - course + h) / 3.);
            vec4 ridge = texture2D(skyline, landUV);
            vec3 haze = course == 4. ? vec3(.63,.41,.29) : vec3(.27,.34,.44);
            vec3 distant = mix(ridge.rgb * 1.17, haze, .23 - .13 * h);
            distant += vec3(1.,.54,.21) * .34 * exp(-6. * d);
            sky = mix(sky, distant, smoothstep(.06, .81, ridge.a) * (1. - smoothstep(.969,1.,h)));
          }
          if (course == 5.) sky = mix(sky, vec3(dot(sky,vec3(.21,.72,.07))) * vec3(.78,.94,1.2), .41);
          if (course == 1. || course == 4.) sky *= vec3(1.15,.96,.83);
          gl_FragColor = vec4(sky, 1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }))
    dome = new T.Mesh(share(new T.SphereGeometry(1, 64, 40)), material)
    dome.frustumCulled = false
    dome.renderOrder = 5
    domes.set(id, dome)
  }
  return dome.clone()
}

// Sparse backlit dust stays in world space, well below the brightness and size of paint.
function dust() {
  const rand = randomSource(196)
  const data = new Float32Array(1900 * 3)
  for (let i = 0; i < data.length; i += 3) {
    data[i] = (rand() - .5) * 42
    data[i + 1] = rand() * 6
    data[i + 2] = (rand() - .5) * 52
  }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.BufferAttribute(data, 3))
  const material = new T.ShaderMaterial({
    uniforms: { time: { value: 0 }, sun: { value: sunlight } },
    transparent: true, blending: T.AdditiveBlending, depthWrite: false,
    vertexShader: `
      uniform float time;
      uniform vec3 sun;
      varying float strength;
      void main() {
        float t = time * .6 + position.z * 18.;
        vec3 p = position + vec3(.74 * sin(t), .16 * cos(1.73*t), .29 * sin(1.2*t));
        vec4 pos = modelViewMatrix * vec4(p, 1.);
        float align = max(0., dot(normalize(p - cameraPosition), sun));
        strength = smoothstep(.8, 3., -pos.z) * (1. - smoothstep(7., 16., -pos.z)) * align * align;
        gl_Position = projectionMatrix * pos;
        gl_PointSize = clamp(19. / max(.1, -pos.z), 1., 5.);
      }`,
    fragmentShader: `
      varying float strength;
      void main() {
        float a = 1. - smoothstep(.07, .5, length(gl_PointCoord - .5));
        gl_FragColor = vec4(1., .84, .58, a * strength * .47);
      }`,
  })
  return new T.Points(geometry, material)
}

let glare: T.SpriteMaterial | undefined
export function daylight(scene: T.Scene, detail: boolean, id: number) {
  scene.background = new T.Color(0xb2c7cf)
  const alpine = id === 5
  const warm = id === 4 || id === 1
  scene.fog = new T.FogExp2(alpine ? 0xabbfce : warm ? 0xd9b290 : 0x9aafbe, 0.0118)
  const hemi = new T.HemisphereLight(0xc4defe, 0xb6a88c, 1.32)
  const sun = new T.DirectionalLight(alpine ? 0xe7f2ff : warm ? 0xffc28d : 0xffdbac, alpine ? 4.05 : 5.35)
  sun.position.copy(sunlight).multiplyScalar(42)
  sun.castShadow = true
  Object.assign(sun.shadow.camera, { left: -32, right: 32, top: 17, bottom: -15, near: 1, far: 86 })
  sun.shadow.camera.updateProjectionMatrix()
  sun.shadow.mapSize.set(detail ? 3072 : 1536, detail ? 1536 : 768)
  sun.shadow.normalBias = 0.014
  sun.shadow.bias = -0.00012
  scene.add(skyDome(id), sun, hemi)
  // Depth-tested light scatter. The halo disappears behind cover with the light source.
  glare ??= share(new T.SpriteMaterial({
    blending: T.AdditiveBlending, transparent: true, depthWrite: false, fog: false, toneMapped: false,
    map: share(canvasMap(256, 256, c => {
      const g = c.createRadialGradient(128, 128, 0, 128, 128, 128)
      g.addColorStop(0, '#fff6d8ea')
      g.addColorStop(.13, '#ffb45d3f')
      g.addColorStop(.45, '#ffaf5028')
      g.addColorStop(1, '#ff9a4000')
      c.fillStyle = g
      c.fillRect(0, 0, 256, 256)
    })),
  }))
  const halo = new T.Sprite(glare)
  halo.scale.setScalar(67)
  halo.renderOrder = 3
  const air = dust()
  scene.add(halo, air)
  const fog = scene.fog
  return (camera: T.Camera, top: boolean, quality: number, time: number) => {
    air.visible = !top && quality === 2 && time > 0
    air.material.uniforms.time.value = time
    // Keep the light list and shader defines in sync when the shadow pass changes mid-match.
    sun.castShadow = quality !== 0
    hemi.intensity = scene.environment ? 1.32 : 3.1
    halo.position.copy(camera.position).addScaledVector(sunlight, 120)
    // On the desert plate the ridge can occlude the solar disc. Use the sky
    // shader's masked glare there so no additive sprite shines through rock.
    halo.visible = !top && id !== 4
    fog.density = top ? .004 : alpine ? .0155 : .0118
  }
}

export function rigLighting(scene: T.Scene, probe: T.Texture) {
  scene.environment = probe
  scene.environmentIntensity = 0.84
  const sky = new T.HemisphereLight(0xe0efff, 0xbeb497, 1.05)
  const sun = new T.DirectionalLight(0xffdfb7, 4.4)
  sun.position.copy(sunlight)
  const rim = new T.DirectionalLight(0xb3dfff, 1.65)
  rim.position.set(3, 2, 2)
  scene.add(sky, sun, rim)
  const rotation = new T.Quaternion()
  return (camera: T.Camera, visibility: number) => {
    sun.intensity = 4.4 * visibility
    scene.environmentIntensity = .5 + .34 * visibility
    sky.intensity = scene.environment ? 1.05 : 3.95
    rotation.copy(camera.quaternion).invert()
    sun.position.copy(sunlight).applyQuaternion(rotation)
    scene.environmentRotation.setFromQuaternion(rotation)
  }
}
