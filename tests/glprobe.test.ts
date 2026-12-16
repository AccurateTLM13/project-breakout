import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  planFromProbe,
  recordRendererFailure,
  rendererFailure,
  clearRendererFailure,
  type GlProbe,
} from '../src/arena/glprobe'

const probe = (over: Partial<GlProbe> = {}): GlProbe => ({
  webgl2: true,
  probeError: '',
  renderer: 'ANGLE (NVIDIA GeForce RTX 4070)',
  vendor: 'Google Inc. (NVIDIA)',
  maxTextureSize: 16384,
  maxRenderbufferSize: 16384,
  maxViewportDim: 16384,
  userAgent: 'Mozilla/5.0 (Windows NT 10.0) Chrome/140',
  platform: 'Win32',
  touchCoarse: false,
  finePointer: true,
  cores: 16,
  deviceMemory: null,
  dpr: 1,
  viewport: '1920x1080',
  isIOS: false,
  ...over,
})

test('desktop GPU keeps requested quality and MSAA at High', () => {
  const plan = planFromProbe(probe(), 2)
  assert.equal(plan.quality, 2)
  assert.equal(plan.antialias, true)
  assert.equal(plan.powerPreference, 'high-performance')
  assert.equal(plan.mobileGPU, false)
  assert.equal(plan.reason, '')
})

test('software renderer forces Performance and no MSAA', () => {
  const plan = planFromProbe(
    probe({ renderer: 'ANGLE (Google, Vulkan SwiftShader Device)' }),
    1,
  )
  assert.equal(plan.quality, 0)
  assert.equal(plan.antialias, false)
  assert.equal(plan.software, true)
  assert.match(plan.reason, /software/)
})

test('iPad-class device caps at Balanced, drops MSAA and high-performance', () => {
  const plan = planFromProbe(
    probe({
      renderer: 'Apple M2',
      vendor: 'Apple Inc.',
      userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X) AppleWebKit/605',
      platform: 'MacIntel',
      touchCoarse: true,
      cores: 8,
      dpr: 2,
      isIOS: true,
    }),
    2,
  )
  assert.equal(plan.quality, 1)
  assert.equal(plan.antialias, false)
  assert.equal(plan.powerPreference, 'default')
  assert.equal(plan.mobileGPU, true)
  assert.match(plan.reason, /mobile GPU/)
})

test('iPhone UA is mobile even when renderer string is masked', () => {
  const plan = planFromProbe(
    probe({
      renderer: 'WebKit WebGL',
      userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X) AppleWebKit/605',
      touchCoarse: true,
      finePointer: false,
      cores: 6,
    }),
    1,
  )
  assert.equal(plan.mobileGPU, true)
  assert.equal(plan.antialias, false)
})

test('low core count and low memory cap quality', () => {
  assert.equal(planFromProbe(probe({ cores: 2 }), 1).quality, 0)
  assert.equal(planFromProbe(probe({ cores: 4 }), 2).quality, 1)
  assert.equal(planFromProbe(probe({ deviceMemory: 2 }), 1).quality, 0)
  assert.equal(planFromProbe(probe({ cores: 0 }), 2).quality, 2)
})

test('renderer failure recording keeps the latest stage and message', () => {
  clearRendererFailure()
  assert.equal(rendererFailure(), null)
  recordRendererFailure('create', new Error('Error creating WebGL context.'))
  assert.equal(rendererFailure()?.stage, 'create')
  assert.match(rendererFailure()?.message ?? '', /Error creating WebGL context/)
  recordRendererFailure('contextlost', 'WebGL context lost (OS/GPU memory pressure)')
  assert.equal(rendererFailure()?.stage, 'contextlost')
  clearRendererFailure()
  assert.equal(rendererFailure(), null)
})
