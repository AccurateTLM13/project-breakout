import type { Profile } from './sculpt'
import type { Identity } from './markerLivery'

// Original side elevations in the same artwork space as Cobalt. Each station
// controls the silhouette and the highlights across the shoulders of the shell.
// Kept free of renderer imports so the art review tool can measure the family.
export interface Design {
  id: Identity
  shell: Profile[]
  metal: string
  tip: number
  loader: { mount: number; rise: number; length: number; height: number; nose: number }
  relief: number[][]
}

export const designs: Record<string, Design> = {
  'Vector 10': {
    id: 'vector', metal: '#405069', tip: 507,
    shell: [[0,-29,9,12],[5,-34,15,16],[38,-34,15,16],[83,-34,11,14],[115,-34,12,15],
      [134,-34,17,16],[168,-34,17,16],[185,-34,13,14],[211,-34,13,14],[216,-29,11,12]],
    relief: [[8,4],[55,-20],[119,-12],[149,7],[172,7],[126,-22],[55,-29]],
    loader: { mount: 151, rise: 48, length: 1, height: 1, nose: 0 },
  },
  'Arc Lite': {
    id: 'arc', metal: '#333e51', tip: 471,
    shell: [[17,-23,3,9],[26,-30,9,12],[65,-34,15,15],[109,-34,17,15],
      [145,-34,16,15],[171,-34,10,13],[191,-34,12,13],[207,-32,10,12],[213,-20,8,10]],
    relief: [[23,-17],[72,26,157,2],[182,-5,200,-24],[158,0,112,-6],[54,-10,30,-24]],
    loader: { mount: 143, rise: 47, length: .92, height: .92, nose: 9 },
  },
  'Flux S': {
    id: 'flux', metal: '#9aaabc', tip: 537,
    shell: [[-8,-31,10,12],[-4,-34,15,15],[25,-34,15,15],[57,-34,11,14],[126,-34,11,14],
      [139,-34,16,16],[170,-34,16,16],[181,-34,12,14],[224,-34,12,14],[230,-29,10,12]],
    relief: [[1,3],[35,3],[48,-9],[155,-9],[170,3],[216,3],[203,-8],[179,-8],[164,-21],[29,-21]],
    loader: { mount: 156, rise: 48, length: 1.05, height: .97, nose: -6 },
  },
  'Whisper S1': {
    id: 'whisper', metal: '#364659', tip: 462,
    shell: [[11,-16,0,7],[16,-24,7,11],[36,-31,10,14],[71,-35,11,16],[123,-36,15,16],
      [154,-36,15,15],[186,-34,12,15],[208,-32,12,14],[222,-24,8,11],[226,-14,6,10]],
    relief: [[19,-8],[68,-27,111,-7],[158,16,214,-14],[160,2,114,-17],[70,-35,19,-8]],
    loader: { mount: 154, rise: 43, length: 1.06, height: .78, nose: -9 },
  },
  'X9 Poppet': {
    id: 'x9', metal: '#525a70', tip: 503,
    shell: [[-2,-32,9,13],[2,-34,15,16],[57,-34,15,16],[74,-34,8,14],[110,-34,8,14],
      [121,-34,18,16],[180,-34,18,16],[194,-34,12,14],[218,-34,12,14],[224,-31,10,12]],
    relief: [[5,4],[38,4],[52,-10],[99,-10],[121,8],[148,8],[119,-21],[38,-21]],
    loader: { mount: 147, rise: 51, length: 1, height: .98, nose: 6 },
  },
  "'98 Cocker": {
    id: 'classic', metal: '#4f6472', tip: 495,
    shell: [[-15,-34,-11,12],[-11,-36,-8,14],[47,-36,-8,14],[66,-36,-12,12],[147,-36,-12,12],
      [173,-36,-8,14],[240,-36,-8,14],[244,-33,-10,12]],
    relief: [[-7,-16],[33,-16],[47,-24,66,-24],[136,-24],[148,-24,172,-16],[228,-16],[215,-27],[7,-27]],
    loader: { mount: 181, rise: 68, length: .99, height: 1, nose: 3 },
  },
  'Relay P': {
    id: 'relay', metal: '#3b4e67', tip: 469,
    shell: [[23,-25,5,10],[29,-34,12,13],[47,-34,16,16],[124,-34,14,16],
      [151,-34,11,14],[170,-33,9,13],[186,-25,9,11],[190,-15,7,10]],
    relief: [[34,-4],[59,7],[130,7],[169,-18],[123,-6],[66,-6],[34,-14]],
    loader: { mount: 119, rise: 44, length: .91, height: .81, nose: 8 },
  },
  'Meridian P': {
    id: 'meridian', metal: '#b6bcc4', tip: 546,
    shell: [[-7,-29,6,12],[0,-34,12,15],[75,-34,10,14],[114,-34,15,16],[140,-34,15,16],
      [161,-34,10,14],[214,-34,10,14],[219,-31,8,12]],
    relief: [[2,-5],[43,-5],[57,-14],[144,-14],[157,-5],[204,-5],[191,-22],[15,-22]],
    loader: { mount: 129, rise: 52, length: 1, height: .99, nose: -5 },
  },
  Angel: {
    id: 'angel', metal: '#c47e60', tip: 526,
    shell: [[-6,-27,12,11],[-3,-34,16,15],[28,-34,16,15],[38,-34,13,15],[111,-34,13,14],
      [123,-34,17,16],[154,-34,17,16],[170,-34,14,15],[209,-34,14,15],[217,-28,9,12]],
    relief: [[3,6],[64,6],[88,-4],[129,5],[197,5],[137,-6],[91,-18],[53,-5],[18,-5]],
    loader: { mount: 130, rise: 49, length: .98, height: .93, nose: 10 },
  },
  'WNG Speed5': {
    // Envelope for the distant proxy only; the close-up mesh is the bespoke
    // builder in WngSpeed5.ts. Stations track its silhouette: one high axis —
    // the bolt chamber domes up to a +25 crest, steps down at x178 to the
    // valve tube whose top edge is flush with the barrel's, and the belly
    // holds deep until the cone hands off to the thin barrel at x344. The
    // feedneck clamps at x166 and tops out at y70.
    id: 'wng', metal: '#c0102e', tip: 530,
    shell: [[0,-18,2,10],[10,-34,15,14.2],[36,-51,25,16.2],[122,-52,25,16],
      [178,-51,16,15.4],[250,-52.2,12.4,14.4],[310,-50.5,12.4,12.8],
      [344,-8.4,12.4,10.4]],
    relief: [[18,-30],[90,-34],[128,-32],[142,-24],[158,-18],[170,-24],[180,-32],[206,-35],[200,-40],[30,-40]],
    loader: { mount: 166, rise: 54, length: .96, height: .76, nose: 0 },
  },
  'Mantis S1': {
    id: 'mantis', metal: '#b6bbc1', tip: 540,
    shell: [
      [0, -20, 6, 8], [8, -25, 11, 10], [28, -27, 13.5, 12], [80, -28, 14, 12.8],
      [128, -27, 12.5, 12], [158, -27, 12, 12.4], [186, -27, 14, 12.6],
      [210, -26, 15, 12], [224, -24, 12, 10], [232, -18, 8, 7.5],
    ],
    relief: [[8,5],[40,11],[96,7],[150,-3],[196,-11],[212,-13],[192,-7],[148,1],[96,9],[40,13],[10,7]],
    loader: { mount: 208, rise: 38, length: 1.04, height: .84, nose: -7 },
  },
}
