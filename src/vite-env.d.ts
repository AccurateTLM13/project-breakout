/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_ALPHA?: string
  readonly VITE_ALPHA_ENDPOINT?: string
  readonly VITE_ALPHA_FEEDBACK?: string
  readonly VITE_PULSE?: string
  readonly VITE_APP_VERSION?: string
  readonly VITE_BUILD_ID?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}