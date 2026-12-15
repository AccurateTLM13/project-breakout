import * as T from 'three'
import { bunkerModel, fieldBatches } from '../../src/arena/bunkers'
import { fieldLivery } from '../../src/arena/fieldLivery'
import { ATLAS, isHazard, planLivery, plateFor } from '../../src/arena/fieldLiveryPlan'
import { makeLayout, type Bunker, type Kind } from '../../src/sim/field'

// Run in a real page: livery uses canvas textures. A visual that implies cover,
// clones a printed identity, or outgrows its plate fails here, not in renders.
export function checkBunkers(): number {
  let count = 0
  let where = 'layout 0 flip=false'
  const require = (ok: unknown, problem: string, b?: Bunker) => {
    if (!ok) throw Error(where + (b ? ' • ' + b.key + '/' + b.name : '') + ' • ' + problem)
  }
  const triangles = (geometry: T.BufferGeometry) => (geometry.index ?? geometry.attributes.position).count / 3
  const isShell = (material: T.Material) =>
    material instanceof T.MeshStandardMaterial && !!material.map && !!material.normalMap

  for (let id = 0; id <= 5; id++) {
    for (const flip of [false, true]) {
      where = 'layout ' + id + ' flip=' + flip
      const field = makeLayout(id, flip).bunkers
      if (!field.length) continue
      const bunkerByKey = new Map(field.map(b => [b.key, b]))

      // Planning: one cell per bunker, inside the atlas, whatever the lane order.
      const plan = planLivery(field, id)
      require(plan.cells.length === field.length,
        'planned ' + plan.cells.length + ' cells for ' + field.length + ' bunkers')
      require(plan.cells.length <= ATLAS.columns * ATLAS.rows, 'livery cells exceed atlas capacity')
      const cellKeys = new Set<string>()
      for (const cell of plan.cells) {
        require(!cellKeys.has(cell.key), 'duplicate livery cell ' + cell.key)
        cellKeys.add(cell.key)
        require(cell.u0 >= 0 && cell.v0 >= 0 && cell.u1 <= 1 && cell.v1 <= 1 &&
          cell.u0 < cell.u1 && cell.v0 < cell.v1,
          'livery UV outside atlas for ' + cell.key, bunkerByKey.get(cell.key))
      }
      const fieldKeys = new Set<string>()
      for (const b of field) {
        require(!fieldKeys.has(b.key), 'duplicate bunker key', b)
        fieldKeys.add(b.key)
        require(cellKeys.has(b.key), 'missing livery cell', b)
      }

      // Identity: no two plates in a field may carry the same rendered print.
      const livery = fieldLivery(field, id)
      require(livery.hashes.size === plan.cells.length, 'livery hash count mismatch')
      const hashOwner = new Map<string, string>()
      for (const [key, hash] of livery.hashes) {
        const clash = hashOwner.get(hash)
        require(!clash, 'clone print ' + hash + ' shared by ' + clash + ' and ' + key, bunkerByKey.get(key))
        hashOwner.set(hash, key)
      }

      // Hazard parity: the print finish must agree with the vinyl shell finish.
      for (const cell of plan.cells) {
        const b = bunkerByKey.get(cell.key)
        require(b, 'livery cell without a bunker ' + cell.key)
        require(cell.finish === (isHazard(b!) ? 'hazard' : 'graphite'), 'hazard finish mismatch', b)
      }

      // Whole-field batches: bounded draws, shared finishes, cached identity.
      const batches = fieldBatches(field, id)
      require(batches.length <= 7, 'draw budget exceeded: ' + batches.length + ' batches')
      const again = fieldBatches(field, id)
      require(again.length === batches.length && again.every((batch, i) =>
        batch.geometry === batches[i].geometry && batch.material === batches[i].material),
        'fieldBatches rebuilds instead of returning the cached batches')
      for (const batch of batches)
        require(batch.geometry.userData.shared && batch.material.userData.shared, 'unshared batch')
      const liveryBatch = batches.find(batch =>
        batch.geometry.userData.liveryCount !== undefined || batch.material.alphaTest > 0)
      require(liveryBatch, 'missing livery batch')
      const liveryMaterial = liveryBatch!.material
      require(liveryMaterial instanceof T.MeshStandardMaterial && liveryMaterial.map && liveryMaterial.alphaTest > 0,
        'livery material needs a map with alphaTest cutout')
      const shells = batches.filter(batch => batch !== liveryBatch && isShell(batch.material))
      require(shells.length >= 1, 'missing shell batch')
      for (const shell of shells) {
        const material = shell.material
        require(material instanceof T.MeshStandardMaterial && material.map && material.normalMap,
          'shell material needs map and normalMap')
      }
      const rails = batches.filter(batch => batch !== liveryBatch && !shells.includes(batch))
      require(rails.length === 2, 'expected two rail batches, got ' + rails.length)
      for (const rail of rails) {
        const material = rail.material
        require(material instanceof T.MeshStandardMaterial && material.metalness < .2,
          'rail material must be low-metal standard')
      }
      require(new Set(batches.map(batch => batch.material)).size >= 4, 'fewer than four distinct materials')

      for (const b of field) {
        count++
        // Envelope: the visual must never imply cover the simulation does not provide.
        const single = fieldBatches([b], id)
        require(single.length >= 1, 'missing shell batch', b)
        const shell = single[0]
        shell.geometry.computeBoundingBox()
        const shellBox = shell.geometry.boundingBox!
        const size = shellBox.getSize(new T.Vector3())
        require(size.x <= 2 * b.w * 1.03 && size.z <= 2 * b.d * 1.03,
          'shell footprint ' + size.x.toFixed(3) + 'x' + size.z.toFixed(3) +
          ' exceeds cover ' + (2 * b.w).toFixed(3) + 'x' + (2 * b.d).toFixed(3), b)
        require(shellBox.max.y <= b.h * 1.025,
          'shell top ' + shellBox.max.y.toFixed(3) + ' exceeds ' + (b.h * 1.025).toFixed(3), b)
        // Dorito bevel lifts its shell mesh (0.0835 measured); the base rail grounds it.
        require(shellBox.min.y >= -.03 && shellBox.min.y <= .09,
          'shell base ' + shellBox.min.y.toFixed(3) + ' floats or sinks', b)
        require(triangles(shell.geometry) <= 6000,
          'shell triangle budget exceeded: ' + triangles(shell.geometry), b)

        // Plate: wide and tall enough to read, yet seated on its own bunker.
        const plate = plateFor(b)
        require(2 * plate.halfWidth <= 2 * Math.max(b.w, b.d) + .05, 'plate wider than bunker', b)
        require(2 * plate.halfHeight >= .16, 'plate name too small to survive 20 m', b)
        require(plate.centerY - plate.halfHeight >= 0 && plate.centerY + plate.halfHeight <= b.h + .02,
          'plate outside bunker height', b)
        let patch: T.Mesh | undefined
        bunkerModel(b, field, id).traverse(child => {
          if (child instanceof T.Mesh && !Array.isArray(child.material) && child.material.alphaTest > 0) patch = child
        })
        require(patch, 'missing livery patch', b)
        const patchBox = new T.Box3().setFromObject(patch!, true)
        require(patchBox.min.x >= shellBox.min.x - .06 && patchBox.max.x <= shellBox.max.x + .06 &&
          patchBox.min.z >= shellBox.min.z - .06 && patchBox.max.z <= shellBox.max.z + .06 &&
          patchBox.min.y >= shellBox.min.y - .06 && patchBox.max.y <= shellBox.max.y + .06,
          'livery patch escapes shell envelope', b)
      }
    }
  }

  // Kinds: a renamed clone is still a clone, so hash representative shells.
  where = 'layout 0 flip=false representative shells'
  const firstLayout = makeLayout(0, false).bunkers
  const shellHashes = new Set<string>()
  for (const kind of ['can', 'brick', 'tower', 'dorito', 'beam'] as Kind[]) {
    const representative = firstLayout.find(b => b.kind === kind)
    require(representative, 'first layout missing kind ' + kind)
    const xyz = fieldBatches([representative!], 0)[0].geometry.attributes.position.array
    let hash = 2166136261
    for (const v of xyz) hash = Math.imul(hash ^ Math.round(v * 1e5), 16777619)
    const key = xyz.length + '/' + hash
    require(!shellHashes.has(key), 'duplicate shell geometry for kind ' + kind, representative)
    shellHashes.add(key)
  }
  require(shellHashes.size === 5, 'five kinds must have five distinct shells')
  return count
}
