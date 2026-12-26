import { careerLevel, levelSize } from '../sim/styles'
import type { CSSProperties } from 'react'
import { type Save } from '../sim/career'

// Original cut-letter lockup. A stable ink mask avoids flickering or animating a noise filter.
function wear() {
  const canvas = document.createElement('canvas')
  canvas.width = 1540
  canvas.height = 320
  const ctx = canvas.getContext('2d')!
  let seed = 6303
  const rnd = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  ctx.fillRect(0, 0, 1540, 320)
  ctx.globalCompositeOperation = 'destination-out'
  for (let i = 0; i < 990; i++) {
    const x = rnd() * 1540,
      y = rnd() * 320,
      scale = rnd() ** 6 * 2.5 + 0.45
    for (let j = 0; j < 16; j++) {
      const r = scale * rnd() ** 3 + 0.28,
        u = rnd() - 0.5
      ctx.globalAlpha = 0.25 + rnd() * 0.75
      ctx.beginPath()
      ctx.ellipse(x + u * 30, y - u * 10 + (rnd() - 0.5) * 16, r * 1.35, r * 0.8, -0.4, 0, 6.29)
      ctx.fill()
    }
    if (i % 12 === 0) {
      ctx.save()
      ctx.translate(x, y)
      ctx.rotate(-0.35 + rnd() * 0.24)
      ctx.fillRect(0, 0, 18 + rnd() * 68, 0.25 + rnd() * 1.35)
      ctx.restore()
    }
  }
  return `url(${canvas.toDataURL()})`
}
export const ink = { '--ink': wear() } as CSSProperties

export function Brand() {
  return (
    <h1 className="wordmark" aria-label="Project Breakout">
      <span aria-hidden="true" className="project">
        Project
        <i />
        <i />
        <i />
      </span>
      <svg aria-hidden="true" className="ink" viewBox="0 0 718 114" fill="currentColor" fillRule="evenodd">
        <g transform="translate(24,0) skewX(-11.8)">
          <path d="M0 0H67L81 14V45L70 55L82 65V99L67 114H0ZM28 22V45H50L53 42V25L50 22ZM28 67V92H51L54 89V70L51 67Z" />
          <path
            transform="translate(88)"
            d="M0 0H68L82 14V58L68 71L85 114H55L40 74H28V114H0ZM28 23V51H51L54 48V26L51 23Z"
          />
          <path transform="translate(178)" d="M0 0H73V23H28V44H67V67H28V91H73V114H0Z" />
          <path transform="translate(255)" d="M20 0H69L90 114H61L58 94H31L28 114H0ZM34 72H55L47 24H42Z" />
          <path transform="translate(349)" d="M0 0H28V48L55 0H86L52 55L86 114H54L28 66V114H0Z" />
          <path
            transform="translate(436)"
            d="M14 0H71L85 14V100L71 114H14L0 100V14ZM31 23L28 26V88L31 91H54L57 88V26L54 23Z"
          />
          <path transform="translate(528)" d="M0 0H28V88L31 91H53L56 88V0H84V100L70 114H14L0 100Z" />
          <path transform="translate(618)" d="M0 0H76V24H52V114H24V24H0Z" />
        </g>
      </svg>
    </h1>
  )
}

export function Crest({ team = 0 }: { team?: number }) {
  return (
    <svg className="crest" viewBox="0 0 66 58" fill="currentColor" aria-hidden="true">
      {team === 0 ? (
        <>
          <path d="M1 4L43 10L56 19L39 16L49 23L59 24L64 30L63 38L59 33L45 33L53 37L37 41L44 44L23 55L30 42L14 49L25 35L7 30L23 29L3 18L31 23L16 16L26 16Z" />
          <path
            fill="#0b0e09"
            d="M28 18L47 25L42 28L37 27L39 30L13 24L33 26L24 22L34 23ZM33 34L47 31L30 39Z"
          />
          <path fill="#fff" d="M36 23L44 26L40 27Z" />
          <path d="M33 5L48 7L54 13Z" />
        </>
      ) : team === 1 ? (
        <path
          fillRule="evenodd"
          d="M2 3L29 14L23 28L43 4L64 3L47 28L58 44L32 55L8 39L17 31ZM32 33L23 38L33 46L42 39Z"
        />
      ) : team === 2 ? (
        <path d="M12 5H58L43 15H24L34 21H62L18 56L27 36H1L14 26L32 28L6 16Z" />
      ) : (
        <path fillRule="evenodd" d="M33 1L64 20L50 48L33 56L16 48L2 20ZM32 13L16 24L32 44L49 23Z" />
      )}
    </svg>
  )
}
export const level = (xp: number) => String(careerLevel(xp)).padStart(2, '0')
export function Identity({ save }: { save: Save }) {
  return (
    <div className="identity flex items-center">
      <Crest />
      <div>
        <strong>Raptors</strong>
        <div className="xp flex items-center">
          <b>LVL {level(save.xp[0])}</b>
          <i>
            <i style={{ width: `${(save.xp[0] % levelSize) * 100 / levelSize}%` }} />
          </i>
        </div>
      </div>
    </div>
  )
}
