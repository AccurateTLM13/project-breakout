/// <reference types="vite/client" />

declare const __VALE6F__: boolean

declare module 'virtual:media' {
  export const cover: string
  export const horizon: string
  export const stand: string
  export const turf: string
  export const venues: string
}

interface ImportMetaEnv {
  readonly VITE_ALPHA?: string
  readonly VITE_ALPHA_ENDPOINT?: string
  readonly VITE_ALPHA_FEEDBACK?: string
  readonly VITE_PULSE?: string
  readonly VITE_STANDALONE?: string
  readonly VITE_APP_VERSION?: string
  readonly VITE_BUILD_ID?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}

interface Window {
  __PB_BOOT_READY__?: () => void
  __PB_APP_BOOTED__?: boolean
  __PB_BOOT_TIMEOUT_MS__?: number
}