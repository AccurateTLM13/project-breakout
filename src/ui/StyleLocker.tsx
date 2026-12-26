import { useEffect, useRef, useState } from 'react'
import { Check, ChevronLeft, LockKeyhole, RotateCw } from 'lucide-react'
import type { Save } from '../sim/career'
import { prepareVanguard } from '../arena/markerAssets'
import { squad, VANGUARD } from '../sim/content'
import { careerLevel, levelSize, styles, slots, item, equipped, type Slot } from '../sim/styles'
import { Title, Action } from './Menu'

const labels = { team: 'Team colors', mask: 'Mask', finish: 'Equipment' }
type Preview = ReturnType<typeof import('../vale6f/view').previewCharacter>
export function StyleLocker({
  save,
  update,
  close,
}: {
  save: Save
  update: (s: Save) => void
  close: () => void
}) {
  const xp = save.xp[0],
    level = careerLevel(xp),
    current = equipped(save.style, xp)
  const [slot, setSlot] = useState<Slot>('team')
  const [id, setId] = useState(current.team)
  const selected = item(slot, id),
    locked = selected.level > level
  const canvas = useRef<HTMLCanvasElement>(null)
  const [preview, setPreview] = useState<Preview>()
  const [failed, setFailed] = useState(false)
  const name = save.name
  useEffect(() => {
    let active = true,
      instance: Preview | undefined
    import('../vale6f/view')
      .then(async (m) => {
        await m.prepareCharacter()
        if (save.gear.marker === VANGUARD) await prepareVanguard()
        if (!active || !canvas.current) return
        instance = m.previewCharacter(canvas.current, squad(0, undefined, name)[0], save.gear)
        setPreview(instance)
      })
      .catch(() => {
        if (active) setFailed(true)
      })
    return () => {
      active = false
      instance?.dispose()
    }
  }, [name, save.gear])
  useEffect(() => {
    if (preview) preview.show({ ...current, [slot]: id }, slot)
  }, [preview, slot, id, current.team, current.mask, current.finish])
  const drag = useRef<number | null>(null)
  const remaining = (selected.level - 1) * levelSize - xp
  return (
    <main className="interior split locker">
      <section className="stack">
        <div className="flex items-center justify-between">
          <Title over={'Level ' + level + ' / ' + xp + ' XP'}>Style</Title>
          <button className="text-button" data-nav onClick={close}>
            <ChevronLeft />
            Loadout
          </button>
        </div>
        <div>
          <div className="style-slots">
            {slots.map((k) => (
              <button
                data-nav
                key={k}
                aria-pressed={slot === k}
                onClick={() => {
                  setSlot(k)
                  setId(current[k])
                }}
              >
                {labels[k]}
              </button>
            ))}
          </div>
          <div className="style-grid">
            {styles[slot].map((v) => (
              <button
                data-nav
                key={v.id}
                aria-label={v.name}
                aria-pressed={id === v.id}
                onClick={() => setId(v.id)}
              >
                <i
                  style={{ background: 'linear-gradient(115deg,' + v.primary + ' 62%,' + v.accent + ' 62%)' }}
                />
                <span>
                  {v.name}
                  <small>
                    {v.id === current[slot] ? 'Equipped' : v.level > level ? 'Level ' + v.level : 'Available'}
                  </small>
                </span>
                {v.level > level ? <LockKeyhole /> : v.id === current[slot] ? <Check /> : null}
              </button>
            ))}
          </div>
        </div>
        <div aria-live="polite" className="copy">
          {locked
            ? remaining + ' XP to unlock at level ' + selected.level + '. Finish matches to earn XP.'
            : slot === 'team'
              ? 'Applies to the full Raptors squad.'
              : slot === 'mask'
                ? 'Changes your mask shell, peak and lens.'
                : 'Changes your marker body and loader.'}
        </div>
        <div className="action-row">
          {locked ? (
            <span className="text-button">
              <LockKeyhole />
              Preview only
            </span>
          ) : id === current[slot] ? (
            <span className="text-button">
              <Check />
              Equipped
            </span>
          ) : (
            <Action
              primary
              onClick={() => update({ ...save, style: equipped({ ...current, [slot]: id }, xp) })}
            >
              Equip {selected.name}
            </Action>
          )}
        </div>
      </section>
      <section className="kit-preview">
        {!preview && <span role="status">{failed ? 'Preview unavailable' : 'Loading athlete…'}</span>}
        <canvas
          ref={canvas}
          aria-label="Athlete preview"
          onPointerDown={(e) => {
            drag.current = e.clientX
            e.currentTarget.setPointerCapture(e.pointerId)
          }}
          onLostPointerCapture={() => {
            drag.current = null
          }}
          onPointerMove={(e) => {
            if (drag.current !== null) {
              preview?.turn((e.clientX - drag.current) * 0.012)
              drag.current = e.clientX
            }
          }}
        />
        <b>{selected.name}</b>
        <button className="text-button" data-nav onClick={() => preview?.turn(Math.PI / 2)}>
          <RotateCw />
          Rotate
        </button>
      </section>
    </main>
  )
}
