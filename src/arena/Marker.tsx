import { useEffect, useRef, useState } from 'react'
import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { Builder, canvasMap, disposeScene, share } from './model'
import { equipment } from './surfaces'
import { film, lightProbe, rigLighting } from './daylight'
import { COBALT, COLORS, MARKERS, type Gear } from '../sim/content'
import { cobalt } from './Cobalt'

const dark = '#252c31',
  black = '#15181d',
  grey = '#394149',
  steel = '#606a76',
  light = '#b4c1c9'
const PI = Math.PI,
  half = PI / 2

const markerCache = new Map<string, T.Group>()

function buildMarker(gear: Gear) {
  const size = [1, 1.08, 0.87][gear.hopper]
  if (gear.marker === COBALT) return cobalt(size)
  const b = new Builder(),
    color = COLORS[gear.color]
  const outline = gear.marker === 1 ? color : dark,
    trim = gear.marker === 2 ? light : color
  const pump = !!MARKERS[gear.marker].pump
  const compact = gear.marker === 6
  const slide = pump ? new Builder() : null
  if (slide) {
    pumpBody(b, slide, color, compact)
  } else if (gear.marker >= 3) {
    if (gear.marker === 3) spoolBody(b, color)
    else if (gear.marker === 4) poppetBody(b, color)
    else cockerBody(b, color)
  } else {
    // An original stylized sports silhouette. Model units are for the view camera.
    b.tube(dark, 0, 0, -0.36, 0.022, 0.53, half, 0, 0.019, 28)
      .tube(steel, 0, 0, -0.238, 0.026, 0.185, half, 0, 0.024, 28)
      .tube(trim, 0, 0, -0.325, 0.025, 0.023, half, 0, 0.025, 28)
      .tube(outline, 0, 0, -0.273, 0.027, 0.076, half, 0, 0.027, 28)
    for (let j = 0; j < 7; j++)
      b.tube(j === 5 ? color : grey, 0, 0, -0.599 + j * 0.005, 0.0206, 0.003, half, 0, 0.0206, 24)
    for (let j = 0; j < 6; j++)
      for (let i = 0; i < 3; i++)
        b.oval(
          black,
          -0.014 + i * 0.014,
          0.016 + (i === 1 ? 0.005 : 0),
          -0.545 + j * 0.022,
          0.003,
          0.002,
          0.006,
          7,
        )
    b.box(outline, 0, -0.011, -0.016, 0.076, 0.098, 0.347, 0.026)
      .tube(grey, 0, 0.008, -0.009, 0.043, 0.345, half, 0, 0.04, 28)
      .tube(trim, 0, 0.006, 0.132, 0.044, 0.029, half, 0, 0.044, 28)
      .tube(black, 0, 0.006, 0.149, 0.045, 0.028, half, 0, 0.046, 28)
      .tube(steel, 0, 0.006, 0.166, 0.038, 0.012, half, 0, 0.038, 28)
      .tube(grey, 0, 0.006, 0.173, 0.031, 0.009, half, 0, 0.031, 28)
      .tube(dark, 0, 0.006, 0.179, 0.024, 0.005, half, 0, 0.024, 22)
      .box(trim, 0, 0.013, -0.127, 0.087, 0.05, 0.059, 0.012)
      .box(black, 0, -0.131, -0.15, 0.065, 0.183, 0.084, 0.024, 0.075)
      .box(grey, 0, -0.14, 0.069, 0.067, 0.207, 0.081, 0.018, -0.17)
      .box(black, 0, -0.158, -0.009, 0.035, 0.024, 0.102, 0.01)
      .box(grey, 0, -0.096, -0.055, 0.032, 0.105, 0.025, 0.01)
      .box(steel, 0, -0.082, -0.001, 0.014, 0.064, 0.014, 0.004, -0.15)
      .box(color, 0, -0.225, 0.075, 0.069, 0.026, 0.09, 0.009)
      .tube(steel, 0, -0.211, 0.15, 0.036, 0.12, half)
      .oval(black, 0, -0.21, 0.31, 0.092, 0.091, 0.201, 28)
      .tube(trim, 0, -0.21, 0.29, 0.093, 0.048, half, 0, 0.093, 32)
      .tube(dark, 0, -0.21, 0.301, 0.094, 0.017, half, 0, 0.094, 32)
    for (const s of [-1, 1]) {
      b.box(trim, 0.041 * s, -0.021, -0.004, 0.006, 0.018, 0.247, 0.002, 0.11)
        .box(black, 0.043 * s, -0.012, 0.009, 0.005, 0.018, 0.174, 0.002, 0.11)
        .box(steel, 0.042 * s, 0.015, 0.037, 0.004, 0.016, 0.145, 0.002, -0.12)
      for (let i = 0; i < 6; i++)
        b.box(i === 3 ? trim : dark, 0.043 * s, -0.002, 0.092 - i * 0.015, 0.005, 0.048, 0.008, 0, 0.4)
      for (let j = 0; j < 4; j++) b.box(grey, 0.029 * s, -0.092 - j * 0.023, -0.145, 0.015, 0.012, 0.084, 0.005)
      for (let j = 0; j < 3; j++) b.tube(steel, 0.044 * s, 0.002, -0.13 + j * 0.12, 0.004, 0.005, 0, half)
    }
  }
  const cz = gear.marker === 5 ? -.14 : gear.marker === 3 ? -.07 : pump ? -.009 : -.052
  const low = gear.marker === 3 || compact ? .82 : 1
  const tall = gear.marker === 5 ? .03 : low < 1 ? -.012 : 0
  hopperTop(b, trim, size, cz, low, tall)
  // Contrasting grip insets, ribbed edging and metallic stops read at turntable distance.
  for (const s of [-1, 1]) {
    b.box(black, .033 * s, -.139, .069, .009, .144, .065, .004, -.17)
    for (let j = 0; j < 10; j++) {
      b.box(j === 2 ? color : grey, .038 * s, -.089 - j * .011, .06 + j * .002, .002, .004, .05, 0, .13)
    }
    for (const j of [-1, 1]) {
      b.tube(steel, .038 * s, -.139 + j * .061, .069 - j * .01, .006, .004, 0, half, .006, 10)
        .tube(black, .041 * s, -.139 + j * .061, .069 - j * .01, .003, .002, 0, half, .003, 6)
    }
    b.box(steel, s * .034, .071 + tall, cz, .015, .027, .046, .005)
      .box(black, s * .041, .071 + tall, cz, .005, .019, .039, .002)
      .box(color, s * .044, .071 + tall, cz - .005, .003, .006, .022)
  }
  const model = new T.Group()
  const material = share(equipment('shell'))
  model.add(new T.Mesh(share(b.geometry()), material))
  const { decal, wrap } = raceLivery(gear, size, cz, low, tall)
  const print = new T.Mesh(wrap, decal)
  print.name = 'livery'
  model.add(print)
  if (slide) {
    const stroke = new T.Mesh(share(slide.geometry()), material)
    stroke.name = 'stroke'
    model.add(stroke)
  }
  return model
}

const gloveCache = new Map<string, { hands: T.Mesh; front: T.Mesh | null }>()
function addGloves(model: T.Group, color: string) {
  const stroke = model.getObjectByName('stroke')
  const pump = !!stroke
  const key = color + pump
  let pair = gloveCache.get(key)
  if (!pair) {
    const hands = new Builder(), support = pump ? new Builder() : hands
    support
      .oval(black, -0.066, -0.138, -0.126, 0.077, 0.079, 0.076, 18)
      .oval(grey, -0.045, -0.092, -0.084, 0.033, 0.039, 0.068, 15, -0.32)
    hands.oval(dark, 0.05, -0.125, 0.09, 0.072, 0.078, 0.088, 18)
      .oval(black, -0.045, -0.111, 0.082, 0.042, 0.048, 0.063, 15, -0.4)
    for (let j = 0; j < 4; j++) {
      support
        .box(j % 2 ? dark : grey, -0.096, -0.09 - 0.029 * j, -0.154, 0.078, 0.029, 0.085, 0.012, 0.04, -0.32)
        .box(
          j === 0 ? color : steel,
          -0.112,
          -0.08 - j * 0.028,
          -0.137,
          0.017,
          0.014,
          0.022,
          0.005,
          0.2,
          -0.56,
        )
    }
    for (let j = 0; j < 4; j++)
      hands.box(grey, -0.037, -0.089 - 0.028 * j, 0.104, 0.045, 0.025, 0.058, 0.011)
    support
      .box(dark, -0.117, -0.143, -0.102, 0.103, 0.129, 0.074, 0.019, 0.28, -0.49, -0.33)
      .box(steel, -0.129, -0.136, -0.077, 0.091, 0.064, 0.022, 0.009, 0, -0.5, -0.33)
    for (let i = 0; i < 3; i++)
      support.box(
        color,
        -0.152 + 0.016 * i,
        -0.138 - 0.004 * i,
        -0.081 + 0.008 * i,
        0.008,
        0.04,
        0.01,
        0.002,
        0,
        -0.56,
        -0.55,
      )
    support
      .oval(dark, -0.237, -0.297, -0.028, 0.107, 0.22, 0.099, 20, -0.43, -0.31, -0.8)
    hands.oval(grey, 0.145, -0.286, 0.18, 0.12, 0.19, 0.115, 20, -0.34, 0, 0.44)
    for (let i = 0; i < 4; i++)
      support.tube(
        i === 0 || i === 2 ? color : black,
        -0.145 - i * 0.017,
        -0.21 - i * 0.018,
        -0.069 + i * 0.009,
        0.1,
        0.026,
        -0.44,
        -0.78,
        0.102,
        22,
      )
    const cloth = share(equipment('cloth'))
    pair = {
      hands: new T.Mesh(share(hands.geometry()), cloth),
      front: pump ? new T.Mesh(share(support.geometry().translate(0, .039, -.132)), cloth) : null,
    }
    gloveCache.set(key, pair)
  }
  model.add(pair.hands.clone())
  if (stroke && pair.front) stroke.add(pair.front.clone())
}

// Conform the two prints to the shell. The typography stays legible on both hands.
function raceLivery(gear: Gear, size: number, cz: number, low: number, tall: number) {
  const profile = MARKERS[gear.marker], accent = COLORS[gear.color]
  const map = share(canvasMap(768, 216, c => {
    c.transform(1, 0, -.22, 1, 51, 0)
    c.fillStyle = '#111a22'
    c.fillRect(12, 40, 666, 141)
    c.fillStyle = accent
    c.fillRect(12, 36, 666, 7)
    for (let i = 0; i < 3; i++) c.fillRect(32 + 39 * i, 62, 25, 94)
    c.fillStyle = '#f4f6ef'
    c.font = '900 82px "Barlow Condensed", sans-serif'
    c.fillText(profile.name.toUpperCase(), 171, 127, 455)
    c.fillStyle = accent
    c.font = 'bold 24px monospace'
    c.fillText((profile.pump ? 'PUMP' : 'OPEN') + '   /   SERIES    0' + (gear.marker + 1), 174, 160)
    for (let i = 0; i < 27; i++) {
      c.fillStyle = i % 6 ? '#e1ebf469' : accent
      c.fillRect(15 + 25 * i, 187, 14, i % 6 ? 5 : 13)
    }
    for (let j = 0; j < 4; j++)
      for (let i = 0; i < 7; i++) {
        c.fillStyle = i + j === 5 ? accent : '#929aa985'
        c.fillRect(558 + 15 * i, 63 + j * 15, 7, 7)
      }
  }))
  const patches = [-1, 1].map(side => {
    const geo = new T.PlaneGeometry(1, 1, 24, 8)
    const { position, uv } = geo.attributes
    for (let i = 0; i < position.count; i++) {
      const a = (uv.getX(i) - .5) * 1.04, b = .29 + uv.getY(i) * .65
      position.setXYZ(i, side * .1105 * Math.cos(a) * Math.cos(b), .0955 * low * Math.sin(b),
        -side * .191 * Math.sin(a) * Math.cos(b))
    }
    geo.computeVertexNormals()
    return geo.scale(size, size, size).rotateX(.15).translate(0, .178 + tall, cz - .001)
  })
  const decal = share(new T.MeshStandardMaterial({ map, roughness: .48, metalness: .18, alphaTest: .36 }))
  return { decal, wrap: share(mergeGeometries(patches)!) }
}

function pumpBody(b: Builder, slide: Builder, color: string, compact: boolean) {
  const shell = compact ? '#344252' : '#96a2a8'
  const end = compact ? -.56 : -.68
  const rise = compact ? .012 : .025
  const length = compact ? .26 : .33
  b.box(shell, 0, -.009, .006, .084, .092, length, compact ? .03 : .014)
    .tube(black, 0, rise, (end - .1) / 2, .021, -end - .1, half, 0, .019, 32)
    .tube(shell, 0, rise, -.17, .028, .17, half, 0, .031, 26)
    .tube(color, 0, rise, -.255, .029, .014, half, 0, .029, 26)
    .tube(steel, 0, -.035, -.195, .019, .31, half, 0, .019, 24)
    .box(dark, 0, -.04, 0, .077, .041, length + .014, .009)
    .tube(black, 0, rise, length / 2, .034, .045, half, 0, .036, 24)
    .tube(color, 0, rise, length / 2 + .024, .029, .008, half, 0, .031, 24)
    .tube(steel, 0, rise, length / 2 + .031, .024, .012, half, 0, .025, 24)
  if (!compact) {
    b.tube(shell, 0, rise, -.022, .037, .344, half, 0, .036, 30)
      .tube(grey, 0, rise, -.442, .0225, .164, half, 0, .023, 28)
      .tube(color, 0, rise, -.524, .023, .01, half, 0, .023, 28)
  }
  for (const s of [-1, 1]) {
    b.box(black, s * .041, -.007, .004, .007, .044, length * .8, .003)
      .box(color, s * .044, -.016, .002, .004, .011, length * .75, .001, -.028)
    for (let i = 0; i < 6; i++)
      b.box(i % 3 ? shell : color, s * .045, .004, -.08 + i * .022, .004, .015, .011, 0, -.51)
    for (const z of [-1, 1]) {
      b.tube(light, .045 * s, -.006, z * length * .36 + .004, .006, .005, 0, half, .006, 12)
        .tube(black, .048 * s, -.006, z * length * .36 + .004, .003, .002, 0, half, .003, 6)
    }
  }
  gripCluster(b, color, true)
  barrelTip(b, color, end + .006, 6, rise)
  rearTank(b, color, compact ? .157 : .2, compact ? .27 : .31)
  slide.box(black, 0, -.065, -.283, .096, .093, .18, .029)
    .box(color, 0, -.048, -.356, .097, .058, .024, .011)
    .box(shell, 0, -.056, -.206, .098, .063, .025, .011)
  for (let j = 0; j < 8; j++)
    slide.box(j === 6 ? color : grey, 0, -.063, -.338 + .015 * j, .103, .081, .009, .004, .08)
}

/** Shared grip/frame cluster: every archetype anchors here so the gloved hands always fit. */
function gripCluster(b: Builder, color: string, pump = false) {
  if (!pump) b.box(black, 0, -0.131, -0.15, 0.065, 0.183, 0.084, 0.024, 0.075)
  b.box(grey, 0, -0.14, 0.069, 0.067, 0.207, 0.081, 0.018, -0.17)
    .box(black, 0, -0.158, -0.009, 0.035, 0.024, 0.102, 0.01)
    .box(grey, 0, -0.096, -0.055, 0.032, 0.105, 0.025, 0.01)
    .box(steel, 0, -0.082, -0.001, 0.014, 0.064, 0.014, 0.004, -0.15)
    .box(color, 0, -0.225, 0.075, 0.069, 0.026, 0.09, 0.009)
}
function rearTank(b: Builder, accent: string, len = 0.201, z = 0.31) {
  b.tube(steel, 0, -0.211, 0.15, 0.036, 0.12, half)
    .oval(black, 0, -0.21, z, 0.092, 0.091, len, 28)
    .tube(accent, 0, -0.21, z - 0.02, 0.093, 0.048, half, 0, 0.093, 32)
    .tube(dark, 0, -0.21, z - 0.009, 0.094, 0.017, half, 0, 0.094, 32)
}
function barrelTip(b: Builder, accent: string, z0: number, count = 5, y = 0) {
  for (let j = 0; j < count; j++)
    b.tube(j === count - 2 ? accent : grey, 0, y, z0 + j * 0.005, 0.0206, 0.003, half, 0, 0.0206, 24)
}
function hopperTop(b: Builder, accent: string, size: number, cz = -0.052, low = 1, tall = 0) {
  b.tube(black, 0, 0.073 + tall, cz, 0.036, 0.097 + tall * 2, 0, 0, 0.034, 24)
    .tube(accent, 0, 0.079 + tall, cz, 0.037, 0.013, 0, 0, 0.037, 24)
    .oval(grey, 0, 0.178 + tall, cz - 0.001, 0.109 * size, 0.094 * size * low, 0.189 * size, 32, 0.15)
    .oval(accent, 0, 0.171 + tall, cz, 0.111 * size, 0.063 * size * low, 0.191 * size, 32, 0.15)
    .oval(black, 0, 0.165 + tall, cz + 0.001, 0.113 * size, 0.059 * size * low, 0.191 * size, 32, 0.15)
    .oval(dark, 0, 0.15 + tall, cz + 0.001, 0.106 * size, 0.065 * size * low, 0.178 * size, 30, 0.15)
  // Follow the curve of each size with a recessed, ribbed lid and a rubber gasket.
  const capY = .178 + tall + .068 * size * low, capZ = cz + .106 * size
  b.oval(black, 0, capY - .021, capZ - .009, .092 * size, .022, .101 * size, 30, .45)
    .tube(dark, 0, capY - .01, capZ - .004, .085 * size, .019, .45, 0, .087 * size, 36)
    .tube(steel, 0, capY, capZ, .077 * size, .012, .45, 0, .08 * size, 36)
    .tube(black, 0, capY + .004, capZ + .002, .069 * size, .012, .45, 0, .071 * size, 36)
    .add(new T.TorusGeometry(.071 * size, .004, 6, 36), black, 0, capY + .007, capZ + .003, half + .45)
    .add(new T.TorusGeometry(.059 * size, .0013, 5, 36), accent, 0, capY + .009, capZ + .004, half + .45)
  for (let j = 0; j < 16; j++) {
    const a = (j * PI) / 8
    const r = .041 * size
    const rib = new T.BoxGeometry(.012 * size, .005, .031 * size)
    rib.rotateY(a).translate(r * Math.sin(a), .011, r * Math.cos(a))
    b.add(rib, j % 4 ? dark : grey, 0, capY, capZ, .45)
  }
  for (const s of [-1, 1]) {
    // Stepped rubber latches, edge relief and polished trim.
    b.box(black, s * .075 * size, capY - .011, capZ, .017, .024, .041, .005, .45)
      .box(accent, s * .082 * size, capY - .008, capZ, .005, .013, .026, .002, .45)
    for (let j = 0; j < 3; j++)
      b.box(j === 2 ? accent : grey, .112 * s * size, .165 + tall, cz - .035 * size + j * .018, .007, .021, .009, .002, .48)
  }
}

/** Whisper S1: sleek unibody spool, internal airline, foregrip regulator, low rotor. */
function spoolBody(b: Builder, color: string) {
  b.box(dark, 0, 0.008, -0.03, 0.084, 0.102, 0.36, 0.038)
    .box(black, 0, 0.058, -0.08, 0.032, 0.016, 0.22, 0.007)
    .tube(steel, 0, 0, -0.24, 0.027, 0.17, half, 0, 0.024, 28)
    .tube(dark, 0, 0, -0.39, 0.022, 0.32, half, 0, 0.019, 28)
    .tube(color, 0, 0, -0.335, 0.025, 0.02, half, 0, 0.025, 28)
    .tube(steel, 0, -0.085, -0.3, 0.027, 0.13, 0, 0, 0.027, 20)
    .tube(color, 0, -0.045, -0.3, 0.029, 0.016, 0, 0, 0.029, 20)
    .box(steel, 0, 0.012, 0.165, 0.05, 0.07, 0.03, 0.012)
  barrelTip(b, color, -0.545, 6)
  gripCluster(b, color)
  rearTank(b, color, 0.16, 0.27)
  for (const s of [-1, 1])
    b.box(color, 0.043 * s, 0.008, -0.07, 0.005, 0.032, 0.17, 0.002, 0.08).box(black, 0.031 * s, -0.1, -0.2, 0.004, 0.01, 0.1, 0.002)
}

/** X9 Poppet: angular milled body, macroline hose, turned barrel, rammer cap. */
function poppetBody(b: Builder, color: string) {
  b.box(dark, 0, 0.01, -0.02, 0.086, 0.104, 0.35, 0.012)
    .box(black, 0, 0.062, -0.05, 0.04, 0.012, 0.2, 0.004)
    .tube(steel, 0, 0, -0.25, 0.026, 0.18, half, 0, 0.024, 28)
    .tube(black, 0, 0, -0.42, 0.022, 0.36, half, 0, 0.019, 28)
    .tube(color, 0, 0, -0.35, 0.025, 0.018, half, 0, 0.025, 28)
    .tube(steel, 0, 0.01, 0.17, 0.034, 0.05, half, 0, 0.034, 28)
    .oval(color, 0, 0.01, 0.2, 0.036, 0.036, 0.018, 20)
  barrelTip(b, color, -0.575, 7)
  for (let j = 0; j < 6; j++)
    for (let i = 0; i < 3; i++)
      b.oval(black, -0.014 + i * 0.014, 0.016 + (i === 1 ? 0.005 : 0), -0.53 + j * 0.022, 0.003, 0.002, 0.006, 7)
  b.tube(steel, 0, -0.12, 0.14, 0.011, 0.16, 0.5, 0, 0.011, 12)
    .tube(black, 0, -0.19, 0.19, 0.011, 0.14, 1.1, 0, 0.011, 12)
    .tube(steel, 0, -0.215, 0.24, 0.011, 0.08, 1.5, 0, 0.011, 12)
  gripCluster(b, color)
  rearTank(b, color)
  for (const s of [-1, 1])
    for (let i = 0; i < 4; i++) b.box(i === 1 ? color : steel, 0.044 * s, 0.012, -0.14 + i * 0.055, 0.005, 0.04, 0.03, 0.002, 0.1)
}

/** '98 Cocker: stacked twin tubes, front block and LPR, hinge frame, cocking rod, beavertail. */
function cockerBody(b: Builder, color: string) {
  b.tube(dark, 0, 0.03, -0.1, 0.033, 0.52, half, 0, 0.033, 24)
    .tube(black, 0, 0.03, -0.42, 0.021, 0.34, half, 0, 0.018, 28)
    .tube(color, 0, 0.03, -0.36, 0.024, 0.018, half, 0, 0.024, 28)
    .tube(steel, 0, -0.048, -0.08, 0.025, 0.44, half, 0, 0.025, 24)
    .box(steel, 0, -0.01, -0.3, 0.055, 0.11, 0.07, 0.01)
    .tube(dark, 0, -0.085, -0.31, 0.02, 0.09, 0, 0, 0.02, 20)
    .tube(color, 0, -0.055, -0.31, 0.021, 0.014, 0, 0, 0.021, 20)
    .box(dark, 0, 0.028, 0.24, 0.045, 0.05, 0.09, 0.01, 0.35)
    .tube(steel, 0, 0.058, 0.08, 0.006, 0.26, half, 0, 0.006, 10)
    .box(steel, 0, 0.055, -0.04, 0.03, 0.02, 0.05, 0.006)
    .box(black, 0, -0.055, 0.06, 0.028, 0.05, 0.2, 0.008, -0.1)
    .box(color, 0, -0.02, 0.22, 0.04, 0.03, 0.05, 0.008, 0.3)
  barrelTip(b, color, -0.575, 6, 0.03)
  gripCluster(b, color)
  rearTank(b, color)
  for (const s of [-1, 1]) b.box(color, 0.034 * s, 0.03, -0.12, 0.005, 0.02, 0.2, 0.002, 0.05)
}

export function marker(gear: Gear, withGloves: boolean) {
  const key = `${gear.marker}|${gear.hopper}|${gear.marker === COBALT ? 0 : gear.color}`
  let template = markerCache.get(key)
  if (!template) {
    template = buildMarker(gear)
    markerCache.set(key, template)
  }
  const model = template.clone()
  if (withGloves) addGloves(model, COLORS[gear.color])
  return model
}

export function KitPreview({ gear }: { gear: Gear }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const selected = useRef(gear)
  const [error, setError] = useState(false)
  useEffect(() => { selected.current = gear }, [gear])
  useEffect(() => {
    const canvas = ref.current
    if (!canvas) return
    let renderer: T.WebGLRenderer
    try {
      renderer = new T.WebGLRenderer({ canvas, alpha: true, antialias: true })
    } catch {
      setError(true)
      return
    }
    // One renderer per canvas. Reinitializing GL on every selection inherits
    // pixel unpack state from the previous kit's texture uploads.
    const scene = new T.Scene()
    const cam = new T.PerspectiveCamera(32, 1, 0.01, 8)
    let current = selected.current
    let model = marker(current, false)
    let slide = model.getObjectByName('stroke')
    film(renderer)
    const probe = lightProbe()
    rigLighting(scene, probe)
    scene.add(model)
    let classic = current.marker === COBALT
    let rotation = classic ? -1.36 : 1.25,
      prev = 0,
      drag = false,
      raf = 0,
      last = 0
    canvas.onpointerdown = (e) => {
      canvas.setPointerCapture(e.pointerId)
      prev = e.clientX
      drag = true
    }
    canvas.onpointerup = canvas.onlostpointercapture = () => {
      drag = false
    }
    canvas.onpointermove = (e) => {
      if (drag) {
        rotation += (e.clientX - prev) * 0.013
        prev = e.clientX
      }
    }
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.6))
    function draw(t: number) {
      raf = requestAnimationFrame(draw)
      if (!drag && t - last < 32) return
      last = t
      if (current !== selected.current) {
        const next = selected.current
        if (current.marker !== next.marker) {
          classic = next.marker === COBALT
          rotation = classic ? -1.36 : 1.25
        }
        current = next
        scene.remove(model)
        model = marker(current, false)
        slide = model.getObjectByName('stroke')
        scene.add(model)
      }
      const w = canvas!.clientWidth,
        h = canvas!.clientHeight
      if (!w || !h) return
      if (w !== renderer.getSize(new T.Vector2()).x || cam.aspect !== w / h) {
        renderer.setSize(w, h, false)
        cam.aspect = w / h
        cam.updateProjectionMatrix()
      }
      cam.position.set(0, 0.13, classic ? Math.max(1.4, 2.54 / cam.aspect) : Math.max(1.32, 2.15 / cam.aspect))
      cam.lookAt(0, 0, 0)
      model.rotation.set(0.08, rotation + Math.sin(t * 0.0005) * 0.16, classic ? -.07 : .08, 'ZXY')
      if (slide) slide.position.z = .084 * Math.max(0, Math.sin(t * .002)) ** 6
      renderer.render(scene, cam)
    }
    raf = requestAnimationFrame(draw)
    return () => {
      cancelAnimationFrame(raf)
      disposeScene(scene)
      probe.dispose()
      renderer.dispose()
      canvas.onpointerdown = canvas.onpointerup = canvas.onpointermove = canvas.onlostpointercapture = null
    }
  }, [])
  return error ? (
    <span>3D preview requires WebGL 2.</span>
  ) : (
    <canvas ref={ref} aria-label="3D kit preview. Drag to rotate." />
  )
}
