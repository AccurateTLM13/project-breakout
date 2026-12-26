import { CanvasTexture, SRGBColorSpace } from 'three'

const ink = '#10192c',
  ice = '#f3f6f6'
const panels = ['Transfer', 'Raglan', 'Ripstop']

// Draw in the frozen GLB's pattern coordinates. The two halves are separate
// UV islands, so the existing left-hand correction can reverse them independently.
function print(panel, team, player, cloth) {
  const { primary, accent } = team
  const canvas = document.createElement('canvas')
  canvas.width = panel === 'Transfer' ? 1024 : 512
  canvas.height = 512
  const ctx = canvas.getContext('2d')
  ctx.scale(0.5, 0.5)
  ctx.fillStyle = ink
  ctx.fillRect(0, 0, 2048, 1024)
  function poly(color, ...points) {
    ctx.fillStyle = color
    ctx.beginPath()
    for (const [x, y] of points) ctx.lineTo(x, y)
    ctx.closePath()
    ctx.fill()
  }
  function label(value, x, y, width, h, color = ice, outline = 10) {
    const text = String(value).toUpperCase()
    ctx.save()
    ctx.font = '900 160px Impact, "Arial Black", sans-serif'
    const m = ctx.measureText(text)
    const height = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent || 120
    ctx.translate(x, y)
    ctx.transform(
      Math.min(width / Math.max(1, m.width), (h / height) * 1.15),
      0,
      (-0.16 * h) / height,
      h / height,
      0,
      0,
    )
    ctx.textAlign = 'center'
    ctx.strokeStyle = ink
    ctx.lineJoin = 'round'
    ctx.lineWidth = outline
    const baseline = (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2
    ctx.strokeText(text, 0, baseline)
    ctx.fillStyle = color
    ctx.fillText(text, 0, baseline)
    ctx.restore()
  }
  function halves(center, draw) {
    for (const sign of [-1, 1]) {
      ctx.save()
      ctx.translate(center, 0)
      ctx.scale(sign, 1)
      draw()
      ctx.restore()
    }
  }
  if (panel === 'Transfer') {
    for (const center of [512, 1536])
      halves(center, () => {
        poly('#1c2c45', [0, 720], [512, 940], [512, 130], [0, 330])
        poly(primary, [0, 630], [512, 420], [512, 135], [0, 330])
        for (const [dy, c] of [
          [0, accent],
          [-21, ice],
          [-34, ink],
        ])
          poly(c, [0, 555 + dy], [512, 239 + dy], [512, 209 + dy], [0, 525 + dy])
        poly(accent, [119, 0], [512, 0], [512, 90], [270, 178])
        poly(ice, [179, 0], [460, 0], [289, 136])
        for (let i = 0; i < 3; i++)
          poly([accent, ice, primary][i], [125 + 45 * i, 820], [161 + 45 * i, 820], [350 + 45 * i, 530])
        ctx.fillStyle = ink
        for (let i = 0; i < 12; i++)
          for (let j = 0; j < 21; j++) {
            ctx.beginPath()
            ctx.arc(311 + i * 15, 435 + j * 15 - i * 6, i * 0.5, 0, Math.PI * 2)
            ctx.fill()
          }
      })
    label('P R O   /   0 7', 512, 243, 225, 24, accent)
    label(team.name, 512, 373, 465, 132, ice, 19)
    label(player.number, 512, 581, 162, 130, ice, 17)
    label(player.name, 1536, 205, 450, 70)
    label(player.number, 1536, 452, 367, 307, ice, 15)
  } else if (panel === 'Raglan') {
    for (const center of [256, 768]) {
      halves(center, () => {
        poly(primary, [0, 391], [256, 609], [256, 820])
        for (const [dy, c] of [
          [0, ice],
          [-22, accent],
        ])
          poly(c, [0, 441 + dy], [256, 660 + dy], [256, 639 + dy], [0, 420 + dy])
        poly(accent, [0, 350], [256, 152], [256, 127], [0, 316])
        poly(primary, [0, 0], [256, 0], [256, 129], [0, 82])
        for (let j = 0; j < 3; j++)
          poly([ice, accent, primary][j], [12, 900 - j * 32], [220, 705 - j * 32], [12, 880 - j * 32])
      })
      label(player.number, center, 233, 182, 112, ice, 16)
    }
  } else {
    halves(256, () => {
      for (let i = 0; i < 3; i++)
        poly(
          [ice, accent, primary][i],
          [32, 433 + i * 25],
          [246, 125 + i * 25],
          [246, 149 + i * 25],
          [32, 457 + i * 25],
        )
    })
    label(team.name, 256, 227, 181, 42)
  }
  // Preserve the woven surface from the blank trouser panel and the model's normal maps.
  ctx.globalCompositeOperation = 'screen'
  ctx.globalAlpha = 0.32
  for (let x = 0; x < canvas.width * 2; x += 512)
    ctx.drawImage(cloth, 0, 0, cloth.width, cloth.height, x, 0, 512, 1024)
  const map = new CanvasTexture(canvas)
  map.flipY = false
  map.colorSpace = SRGBColorSpace
  return map
}

export function dress(object, team, player, cache) {
  const parts = object.getObjectByName('Uniform').children
  const cloth = parts.find((o) => o.material.name === 'Ripstop').material.map.image
  for (const mesh of parts) {
    const name = mesh.material.name
    if (panels.includes(name)) {
      const key = JSON.stringify([
        team.name,
        team.primary,
        team.accent,
        name,
        name === 'Transfer' ? player.name : null,
        name === 'Ripstop' ? null : player.number,
      ])
      if (!cache.has(key)) cache.set(key, print(name, team, player, cloth))
      mesh.material = mesh.material.clone()
      mesh.material.userData = { ...mesh.material.userData, shared: false }
      mesh.material.map = cache.get(key)
    } else if (name === 'Lagoon' || name === 'Vermilion') {
      mesh.material = mesh.material.clone()
      mesh.material.userData = { ...mesh.material.userData, shared: false }
      mesh.material.color.set(name === 'Lagoon' ? team.accent : team.primary)
    }
  }
}
