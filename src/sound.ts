import type { Settings } from './sim/career'
import { defaultSettings } from './sim/career'
import type { Effect } from './sim/match'
import { clear, dist, type Bunker, type Point } from './sim/field'
import type { Player } from './sim/player'
import { DT } from './sim/content'
import { feedback } from './markerFeedback'

// Voices share a stereo reflection bus and output limiter. Everything starts on a gesture.
class AudioBus {
  ctx?: AudioContext
  master?: GainNode
  hiss?: AudioBuffer
  ambient?: AudioBufferSourceNode
  crowd?: AudioBuffer
  swell?: GainNode
  reflections?: ConvolverNode
  loop?: number
  beat = 0
  menus = true
  prefs = defaultSettings()
  unlock() {
    if (!window.AudioContext) return
    if (!this.ctx) {
      const ac = (this.ctx = new AudioContext())
      this.master = ac.createGain()
      const limiter = ac.createDynamicsCompressor()
      limiter.threshold.value = -12
      limiter.ratio.value = 5
      limiter.attack.value = .003
      limiter.release.value = .14
      this.master.connect(limiter).connect(ac.destination)
      const impulse = ac.createBuffer(2, Math.ceil(ac.sampleRate * .62), ac.sampleRate)
      for (let ch = 0; ch < 2; ch++) {
        const channel = impulse.getChannelData(ch)
        for (let j = 0; j < channel.length; j++) {
          const t = j / ac.sampleRate
          if (t > .035) channel[j] = (Math.random() - .5) * .022 * Math.exp(-11 * t)
        }
        for (const t of [.027, .048, .082, .113])
          channel[Math.round((t + Math.random() * .012) * ac.sampleRate)] = .18 * Math.exp(-t * 10)
      }
      this.reflections = ac.createConvolver()
      this.reflections.normalize = false
      this.reflections.buffer = impulse
      this.reflections.connect(this.master)
      this.crowd = this.stands(ac)
      const buffer = (this.hiss = ac.createBuffer(1, ac.sampleRate * 3, ac.sampleRate))
      const d = buffer.getChannelData(0)
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
      this.apply(this.prefs)
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume().catch(() => {})
  }
  private stands(ac: AudioContext) {
    // Independent banks of voices with sliding pitch, a chest resonance and a brighter vowel.
    const buffer = ac.createBuffer(2, 6 * ac.sampleRate, ac.sampleRate)
    for (let ch = 0; ch < 2; ch++) {
      const d = buffer.getChannelData(ch)
      for (let n = 0; n < 110; n++) {
        const start = Math.floor(Math.random() * d.length)
        const len = Math.floor((.25 + Math.random() * 1.55) * ac.sampleRate)
        const step = (130 + Math.random() * 183) * 2 * Math.PI / ac.sampleRate
        let phase = 0
        for (let i = 0; i < len; i++) {
          const t = i / len
          phase += step * (1 - .092 * t + .031 * Math.sin(19 * t + n))
          const body = Math.sin(phase * 2) + Math.sin(phase * 4) * .68 + Math.sin(phase * 7) * .23
          d[(start + i) % d.length] += .044 * Math.sin(t * Math.PI) * (body + Math.random() - .5)
        }
      }
    }
    return buffer
  }
  private cheer(level: number) {
    if (!this.swell || !this.ctx || !this.ambient) return
    const t = this.ctx.currentTime, gain = this.swell.gain
    gain.cancelScheduledValues(t)
    gain.setTargetAtTime(level, t, .09)
    gain.setTargetAtTime(.085, t + .48, .57)
  }
  apply(s: Settings) {
    this.prefs = s
    if (this.master && this.ctx)
      this.master.gain.setTargetAtTime(s.muted ? 0 : s.volume / 100, this.ctx.currentTime, 0.03)
    this.mode(this.menus)
  }
  mode(menu: boolean) {
    this.menus = menu
    if (!this.ctx) return
    if (this.loop && (!menu || !this.prefs.music || this.prefs.muted)) {
      window.clearInterval(this.loop)
      this.loop = undefined
    }
    if (menu) {
      this.ambient?.stop()
      this.ambient = undefined
      if (this.prefs.music && !this.prefs.muted && !this.loop)
        this.loop = window.setInterval(() => this.music(), 156.25)
    } else if (!this.ambient) {
      const a = this.ctx
      this.swell = a.createGain()
      this.swell.gain.value = .085
      this.ambient = a.createBufferSource()
      this.ambient.buffer = this.crowd!
      this.ambient.loop = true
      this.ambient.connect(this.swell).connect(this.master!)
      this.ambient.start()
    }
  }
  private voice(
    start: number,
    end: number,
    sec: number,
    strength: number,
    type: OscillatorType | 'noise',
    pan = 0,
    delay = 0,
    wet = false,
  ) {
    if (!this.ctx || this.prefs.muted || !this.prefs.volume || !this.master) return
    const a = this.ctx,
      t = a.currentTime + delay
    const vol = a.createGain(),
      stereo = a.createStereoPanner()
    stereo.pan.value = Math.max(-1, Math.min(1, pan))
    vol.gain.setValueAtTime(0.0001, t)
    vol.gain.exponentialRampToValueAtTime(Math.max(0.0001, strength), t + 0.004)
    vol.gain.exponentialRampToValueAtTime(0.0001, t + sec)
    vol.connect(stereo).connect(this.master)
    if (wet && this.reflections) stereo.connect(this.reflections)
    if (type === 'noise') {
      const source = a.createBufferSource(),
        filter = a.createBiquadFilter()
      source.buffer = this.hiss!
      filter.type = 'bandpass'
      filter.Q.value = 0.84
      filter.frequency.setValueAtTime(start, t)
      filter.frequency.exponentialRampToValueAtTime(end, t + sec)
      source.connect(filter).connect(vol)
      source.start(t, Math.random())
      source.stop(t + sec)
    } else {
      const o = a.createOscillator()
      o.type = type
      o.frequency.setValueAtTime(start, t)
      o.frequency.exponentialRampToValueAtTime(end, t + sec)
      o.connect(vol)
      o.start(t)
      o.stop(t + sec)
    }
  }
  private music() {
    if (document.hidden || this.ctx?.state !== 'running') return
    const n = this.beat++ % 64,
      f = [55, 55, 65.41, 49][Math.floor(n / 16)]
    if ([0, 3, 6, 10, 12].includes(n % 16)) this.voice(f * 1.03, f, 0.52, 0.09, 'triangle')
    if (n % 8 === 0 || n % 16 === 10) this.voice(115, 37, 0.32, 0.14, 'sine')
    if (n % 8 === 4) this.voice(2500, 420, 0.18, 0.06, 'noise')
    if (n % 2 === 0) this.voice(9600, 4000, 0.053, 0.025, 'noise')
    if (n % 4 === 2) this.voice(f * 4, f * 4, 0.66, 0.018, 'triangle', Math.sin(n))
    if (n % 16 === 0) this.voice(f * 3, f * 3, 2.3, 0.019, 'sine')
  }
  tap() {
    this.voice(440, 120, 0.07, 0.09, 'triangle')
    this.voice(1100, 590, 0.055, 0.08, 'noise')
  }
  select() {
    this.voice(150, 55, 0.2, 0.21, 'sine')
    this.voice(420, 670, 0.12, 0.065, 'triangle')
  }
  horn(go = false) {
    this.voice(go ? 820 : 580, go ? 830 : 582, go ? .71 : .18, .14, 'triangle', 0, 0, true)
    if (go) {
      this.voice(409, 415, .62, .12, 'triangle', .18, .012, true)
      this.cheer(.21)
    }
  }
  tag() {
    this.voice(1040, 1650, .12, .19, 'triangle')
    this.voice(1650, 2120, .11, .10, 'sine', 0, .052)
  }
  point(win: boolean) {
    this.cheer(.46)
    ;(win ? [320, 480, 640] : [320, 220, 160]).forEach((f, i) =>
      this.voice(f, f, 0.48, 0.16, 'triangle', 0, i * 0.105),
    )
  }
  effect(e: Effect, players: Player[], pos: Point, yaw: number, id: number, field: Bunker[]) {
    if (!this.ctx || this.prefs.muted || !this.prefs.volume) return
    if (e.kind === 'target') {
      this.tag()
      return
    }
    const source = e.kind === 'paint' ? e.hit : players[e.player]
    const r = dist(pos, source)
    const pan = ((source.x - pos.x) * Math.cos(yaw) + (source.z - pos.z) * Math.sin(yaw)) / Math.max(1, r)
    const blocked = e.kind !== 'paint' && r > 1 && !clear(field, pos, players[e.player].eye)
    const v = (blocked ? .56 : 1) / (1 + r * .245)
    const delay = r / 336
    if (e.kind === 'step' && r < 10) {
      const p = players[e.player], force = v * Math.min(1, p.speed / 6)
      const x = r > .01 ? pan : Math.floor(p.stride / 1.19) % 2 ? -.19 : .19
      this.voice(146, 43, .145, .18 * force, 'sine', x, delay)
      this.voice(1340 + 700 * Math.random(), 290, .117, .17 * force, 'noise', x, delay + .013)
    } else if (e.kind === 'slide' && r < 14) {
      this.voice(185, 44, .22, .34 * v, 'sine', pan, delay, true)
      this.voice(1930, 164, .73, .37 * v, 'noise', pan, delay + .04)
      this.voice(3040, 850, .48, .21 * v, 'noise', pan, delay + .13)
    } else if (e.kind === 'shot') {
      const actor = players[e.player]
      const [pitch, snap, length, click, gain] = feedback[actor.gear.marker].sound
      const local = e.player === id
      const volume = local ? .46 : v * .41
      const air = (blocked ? .34 : 1) / (1 + r * .025)
      const side = local ? actor.hand * .12 : pan
      const color = .965 + Math.random() * .07
      this.voice(pitch * color, 70, length, volume, 'sine', side, delay)
      this.voice(snap * air * color, 430 * air, length * 1.25, volume * .76, 'noise', side, delay, true)
      if (r < 8)
        this.voice(pitch * 4, 215, length * .62, volume * gain, 'triangle', side, delay + click)
      // Short, dry attack stays local. The reflected body gives other players distance cues.
      if (local)
        this.voice(snap * 1.65, snap * .55, .023, gain * .48, 'noise', side)
    } else if (e.kind === 'pump' && e.player === id) {
      const actor = players[id], stroke = actor.marker.interval * DT
      const [pitch, snap] = feedback[actor.gear.marker].sound
      const side = -.16 * actor.hand
      this.voice(pitch * 3, 260, stroke * .48, .19, 'noise', side)
      this.voice(snap * .54, 620, .065, .19, 'noise', side, stroke * .48)
      this.voice(pitch, 130, .088, .17, 'triangle', side, stroke * .92)
    } else if (e.kind === 'paint' && r < 11) {
      const cloth = e.hit.target >= 0, turf = e.hit.ny === 1 && e.hit.y < .05
      this.voice(cloth ? 920 : turf ? 1840 : 2800, 190, cloth ? .18 : .11, .36 * v, 'noise', pan, delay, true)
      this.voice(cloth ? 250 : 450, 76, .095, (turf ? .06 : .18) * v, 'sine', pan, delay)
      if (r < 3) this.voice(620, 1430, .046, .093 * v, 'noise', pan, delay + .035)
    } else if (e.kind === 'out') {
      this.cheer(.24)
      if (e.player === id) {
        this.voice(270, 52, .54, .4, 'triangle')
        this.voice(430, 210, .69, .32, 'noise')
      } else if (players[e.player].taggedBy === id) this.tag()
    } else if (e.kind === 'load' && e.player === id) {
      const actor = players[id], duration = actor.loader.seconds
      const side = .21 * actor.hand
      this.voice(540, 180, .079, .12, 'triangle', side)
      for (let i = 0; i < 15; i++)
        this.voice(1700 + Math.random() * 800, 500, .09, .15, 'noise', side, duration * (.21 + i * .034))
    } else if (e.kind === 'call') this.voice(1220, 920, 0.097, 0.06, 'sine')
  }
}
export const sound = new AudioBus()
