declare const __APP_VERSION__: string

// libheif-js ships no type declarations; we probe its runtime shape defensively in src/lib/heic.ts.
declare module 'libheif-js' {
  const mod: {
    default?: { instantiate?: () => Promise<unknown> }
    instantiate?: () => Promise<unknown>
  }
  export default mod
}

interface Window {
  OPENLIST_CONFIG?: { cdn?: string; base_path?: string; api?: string; main_color?: string }
  showSaveFilePicker?(o?: { suggestedName?: string; types?: { description?: string; accept: Record<string, string[]> }[] }): Promise<FileSystemFileHandle>
}
