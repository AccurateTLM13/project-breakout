export function bore(p) {
  // Local +X is the player's right. Distances are calibrated to the level poses.
  const lean = p.lean * p.hand,
    amount = Math.abs(lean),
    low = p.pose === 'Crouch' ? 1 : 0
  const reach = low ? 0.884 : 0.924 - 0.019 * amount
  const lateral = p.hand * ((low ? 0.068 : 0.16) - amount * (lean < 0 ? 0.034 : 0.084))
  const drop = (low ? 0.1 : 0.047) + 0.082 * lean - 0.008 * amount
  const ahead = reach * Math.cos(p.pitch) + drop * Math.sin(p.pitch)
  const right = Math.cos(p.yaw),
    forward = Math.sin(p.yaw)
  const axis = { x: forward * Math.cos(p.pitch), y: Math.sin(p.pitch), z: -right * Math.cos(p.pitch) }
  const tip = {
    x: p.eye.x + lateral * right + ahead * forward,
    y: p.eye.y + reach * Math.sin(p.pitch) - drop * Math.cos(p.pitch),
    z: p.eye.z + lateral * forward - ahead * right,
  }
  return { tip, axis }
}
