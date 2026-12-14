export type ActionKey =
  | 'forward'
  | 'back'
  | 'left'
  | 'right'
  | 'sprint'
  | 'crouch'
  | 'dive'
  | 'leanLeft'
  | 'leanRight'
  | 'swap'
  | 'reload'
  | 'pump'
  | 'fireMode'
  | 'callMark'
  | 'callPush'
  | 'callHold'
  | 'takeover'
  | 'board'

export type KeyBinds = Record<ActionKey, string>
export type PresetId = 'default' | 'tactical' | 'esdf' | 'lefty' | 'custom'

export const ACTION_META: { id: ActionKey; label: string; pad: string }[] = [
  { id: 'forward', label: 'Move forward', pad: 'LS up' },
  { id: 'back', label: 'Move back', pad: 'LS down' },
  { id: 'left', label: 'Strafe left', pad: 'LS left' },
  { id: 'right', label: 'Strafe right', pad: 'LS right' },
  { id: 'sprint', label: 'Sprint', pad: 'LS click' },
  { id: 'crouch', label: 'Crouch / slide', pad: 'B' },
  { id: 'dive', label: 'Dive', pad: 'A' },
  { id: 'leanLeft', label: 'Snap left', pad: 'LB' },
  { id: 'leanRight', label: 'Snap right', pad: 'RB' },
  { id: 'fireMode', label: 'Fire mode (Semi / 3-Burst / Auto)', pad: '—' },
  { id: 'pump', label: 'Pump cycle', pad: 'D-pad right' },
  { id: 'swap', label: 'Swap hand', pad: 'Y' },
  { id: 'reload', label: 'Reload pod', pad: 'X' },
  { id: 'callMark', label: 'Call lane', pad: 'RS click' },
  { id: 'callPush', label: 'Call push', pad: 'D-pad up' },
  { id: 'callHold', label: 'Call hold', pad: 'D-pad down' },
  { id: 'takeover', label: 'Switch to teammate (when out)', pad: 'A' },
  { id: 'board', label: 'Scoreboard', pad: 'View' },
]

export const CONTROL_PRESETS: { id: Exclude<PresetId, 'custom'>; name: string; binds: KeyBinds }[] = [
  {
    id: 'default',
    name: 'Standard (WASD)',
    binds: {
      forward: 'KeyW',
      back: 'KeyS',
      left: 'KeyA',
      right: 'KeyD',
      sprint: 'ShiftLeft',
      crouch: 'KeyC',
      dive: 'Space',
      leanLeft: 'KeyQ',
      leanRight: 'KeyE',
      swap: 'KeyF',
      reload: 'KeyR',
      pump: 'KeyV',
      fireMode: 'KeyB',
      callMark: 'KeyG',
      callPush: 'Digit1',
      callHold: 'Digit2',
      takeover: 'Enter',
      board: 'Tab',
    },
  },
  {
    id: 'tactical',
    name: 'Tactical FPS',
    binds: {
      forward: 'KeyW',
      back: 'KeyS',
      left: 'KeyA',
      right: 'KeyD',
      sprint: 'ShiftLeft',
      crouch: 'ControlLeft',
      dive: 'KeyX',
      leanLeft: 'KeyQ',
      leanRight: 'KeyE',
      swap: 'KeyF',
      reload: 'KeyR',
      pump: 'KeyV',
      fireMode: 'KeyB',
      callMark: 'KeyG',
      callPush: 'Digit1',
      callHold: 'Digit2',
      takeover: 'Space',
      board: 'Tab',
    },
  },
  {
    id: 'esdf',
    name: 'ESDF',
    binds: {
      forward: 'KeyE',
      back: 'KeyD',
      left: 'KeyS',
      right: 'KeyF',
      sprint: 'KeyA',
      crouch: 'KeyC',
      dive: 'Space',
      leanLeft: 'KeyW',
      leanRight: 'KeyR',
      swap: 'KeyG',
      reload: 'KeyT',
      pump: 'KeyV',
      fireMode: 'KeyB',
      callMark: 'KeyH',
      callPush: 'Digit1',
      callHold: 'Digit2',
      takeover: 'Enter',
      board: 'Tab',
    },
  },
  {
    id: 'lefty',
    name: 'Left-Handed (IJKL)',
    binds: {
      forward: 'KeyI',
      back: 'KeyK',
      left: 'KeyJ',
      right: 'KeyL',
      sprint: 'ShiftRight',
      crouch: 'KeyM',
      dive: 'Space',
      leanLeft: 'KeyU',
      leanRight: 'KeyO',
      swap: 'KeyH',
      reload: 'KeyP',
      pump: 'KeyN',
      fireMode: 'KeyB',
      callMark: 'Semicolon',
      callPush: 'Digit7',
      callHold: 'Digit8',
      takeover: 'Enter',
      board: 'Tab',
    },
  },
]

export const ACTION_KEYS = ACTION_META.map((a) => a.id)

export function defaultBinds(): KeyBinds {
  return { ...CONTROL_PRESETS[0].binds }
}

export function presetBinds(id: Exclude<PresetId, 'custom'>): KeyBinds {
  const found = CONTROL_PRESETS.find((p) => p.id === id)
  return { ...(found ? found.binds : CONTROL_PRESETS[0].binds) }
}

export function matchPreset(binds: KeyBinds): PresetId {
  for (const preset of CONTROL_PRESETS) {
    if (ACTION_KEYS.every((k) => binds[k] === preset.binds[k])) return preset.id
  }
  return 'custom'
}

export function rebind(binds: KeyBinds, action: ActionKey, code: string): KeyBinds {
  const next = { ...binds }
  const prev = next[action]
  for (const k of ACTION_KEYS) {
    if (k !== action && next[k] === code) next[k] = prev
  }
  next[action] = code
  return next
}

const specialLabels: Record<string, string> = {
  Space: 'Space',
  ShiftLeft: 'L-Shift',
  ShiftRight: 'R-Shift',
  ControlLeft: 'L-Ctrl',
  ControlRight: 'R-Ctrl',
  AltLeft: 'L-Alt',
  AltRight: 'R-Alt',
  Tab: 'Tab',
  Enter: 'Enter',
  Backspace: 'Backspace',
  ArrowUp: 'Up',
  ArrowDown: 'Down',
  ArrowLeft: 'Left',
  ArrowRight: 'Right',
  Semicolon: ';',
  BracketLeft: '[',
  BracketRight: ']',
  Comma: ',',
  Period: '.',
  Slash: '/',
  Quote: "'",
  Minus: '-',
  Equal: '=',
  Backquote: '`',
}

export function keyLabel(code: string): string {
  if (specialLabels[code]) return specialLabels[code]
  if (code.startsWith('Key')) return code.slice(3)
  if (code.startsWith('Digit')) return code.slice(5)
  if (code.startsWith('Numpad')) return 'Num ' + code.slice(6)
  return code
}
