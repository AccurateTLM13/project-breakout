/**
 * WebGL capability probe + adaptive renderer plan + failure capture.
 *
 * Why this exists: on iPad-class Safari, WebGL 2 context creation can fail
 * (too many live contexts, MSAA + memory pressure, attribute sets the driver
 * rejects) and the old code collapsed every cause into one misleading
 * "Field offline" message. We now probe once (throwaway context, freed
 * immediately), plan quality attributes BEFORE any scene is built, record
 * the actual failure stage/message, and surface all of it in diagnostics.
 */

export interface GlProbe {
  webgl2: boolean
  probeError: string
  renderer: string
  vendor: string
  maxTextureSize: number
  maxRenderbufferSize: number
  maxViewportDim: number
  userAgent: string
  platform: string
  touchCoarse: boolean
  finePointer: boolean
  cores: number | null
  deviceMemory: number | null
  dpr: number
  viewport: string
  isIOS: boolean
}

export interface RendererPlan {
  /** Effective quality after adaptive caps (0 Performance, 1 Balanced, 2 High). */
  quality: number
  antialias: boolean
  powerPreference: 'high-performance' | 'default'
  mobileGPU: boolean
  software: boolean
  /** Why the plan differs from the requested settings ('' when it doesn't). */
  reason: string
}

export interface RendererFailure {
  stage: 'probe' | 'create' | 'arena-construction' | 'contextlost' | 'kit-preview'
  message: string
  at: string
}

let cachedProbe: GlProbe | null = null
let lastFailure: RendererFailure | null = null

export function recordRendererFailure(stage: RendererFailure['stage'], error: unknown) {
  const message =
    error instanceof Error
      ? `${error.name}: ${error.message}`
      : typeof error === 'string'
        ? error
        : String(error ?? 'unknown error')
  lastFailure = { stage, message: message.slice(0, 500), at: new Date().toISOString() }
}

export function rendererFailure(): RendererFailure | null {
  return lastFailure
}

export function clearRendererFailure() {
  lastFailure = null
}

function num(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : 0
}

export function probeWebGL(): GlProbe {
  if (cachedProbe) return cachedProbe
  const nav = navigator as Navigator & { deviceMemory?: number }
  const ua = nav.userAgent || ''
  const touchCoarse = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches
  const finePointer = typeof matchMedia !== 'undefined' && matchMedia('(pointer: fine)').matches
  const isIOS = /iphone|ipad|ipod/i.test(ua) || (/Macintosh/i.test(ua) && (nav.maxTouchPoints ?? 0) > 0)
  const base: GlProbe = {
    webgl2: false,
    probeError: '',
    renderer: 'unknown',
    vendor: 'unknown',
    maxTextureSize: 0,
    maxRenderbufferSize: 0,
    maxViewportDim: 0,
    userAgent: ua,
    platform: nav.platform || '',
    touchCoarse,
    finePointer,
    cores: typeof nav.hardwareConcurrency === 'number' ? nav.hardwareConcurrency : null,
    deviceMemory: typeof nav.deviceMemory === 'number' ? nav.deviceMemory : null,
    dpr: typeof devicePixelRatio === 'number' ? devicePixelRatio : 1,
    viewport: `${window.innerWidth}x${window.innerHeight}`,
    isIOS,
  }
  try {
    const canvas = document.createElement('canvas')
    let gl: WebGL2RenderingContext | null = null
    try {
      gl = canvas.getContext('webgl2', { failIfMajorPerformanceCaveat: false, antialias: false })
    } catch (error) {
      base.probeError = error instanceof Error ? error.message : String(error)
    }
    if (!gl) {
      if (!base.probeError) base.probeError = "getContext('webgl2') returned null"
      recordRendererFailure('probe', base.probeError)
      cachedProbe = base
      return base
    }
    try {
      const ext = gl.getExtension('WEBGL_debug_renderer_info')
      base.renderer = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : (gl.getParameter(gl.RENDERER) || 'unknown')
      base.vendor = ext ? String(gl.getParameter(ext.UNMASKED_VENDOR_WEBGL)) : (gl.getParameter(gl.VENDOR) || 'unknown')
      base.maxTextureSize = num(gl.getParameter(gl.MAX_TEXTURE_SIZE))
      base.maxRenderbufferSize = num(gl.getParameter(gl.MAX_RENDERBUFFER_SIZE))
      base.maxViewportDim = num(gl.getParameter(gl.MAX_VIEWPORT_DIMS)?.[0])
      base.webgl2 = true
      // Free the throwaway context slot right away (iOS caps live contexts).
      gl.getExtension('WEBGL_lose_context')?.loseContext()
    } catch (error) {
      base.probeError = error instanceof Error ? error.message : String(error)
    }
  } catch (error) {
    base.probeError = error instanceof Error ? error.message : String(error)
    recordRendererFailure('probe', base.probeError)
  }
  cachedProbe = base
  return base
}

const SOFTWARE_RE = /swiftshader|llvmpipe|software/i
const MOBILE_UA_RE = /iphone|ipad|ipod|android/i
const MOBILE_GPU_RE = /apple|powervr|imag|adreno|mali|t[678]\d\d|xclipse/i

/** Pure planning logic (unit-testable without a GPU). */
export function planFromProbe(probe: GlProbe, requested: number): RendererPlan {
  const software = SOFTWARE_RE.test(probe.renderer)
  const mobileGPU =
    probe.webgl2 &&
    ((MOBILE_GPU_RE.test(probe.renderer) && (probe.touchCoarse || MOBILE_UA_RE.test(probe.userAgent))) ||
      MOBILE_UA_RE.test(probe.userAgent))
  const notes: string[] = []
  let quality = requested
  if (software) {
    quality = 0
    notes.push('software renderer detected')
  } else if (mobileGPU) {
    if (quality > 1) {
      quality = 1
      notes.push('mobile GPU: capped at Balanced')
    }
  }
  const cores = probe.cores !== null && probe.cores >= 1 ? probe.cores : null
  if (!software && cores !== null) {
    if (cores <= 2 && quality > 0) {
      quality = 0
      notes.push(`low core count (${cores})`)
    } else if (cores <= 4 && quality > 1) {
      quality = 1
      notes.push(`core count (${cores})`)
    }
  }
  if (!software && probe.deviceMemory !== null && probe.deviceMemory <= 2 && quality > 0) {
    quality = 0
    notes.push(`low device memory (${probe.deviceMemory}GB)`)
  }
  const antialias =
    quality === 2 ? !software : quality === 1 ? !software && !mobileGPU && (cores ?? 8) > 4 : false
  return {
    quality,
    antialias,
    powerPreference: mobileGPU || software ? 'default' : 'high-performance',
    mobileGPU,
    software,
    reason: notes.join('; '),
  }
}

export function rendererPlan(requestedQuality: number): RendererPlan {
  return planFromProbe(probeWebGL(), requestedQuality)
}

/** Backing-pixel budget for mobile GPUs (desktop keeps the existing width caps). */
export const MOBILE_PIXEL_BUDGET = [1_100_000, 2_000_000, 3_200_000]
