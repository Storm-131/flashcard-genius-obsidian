import { TFile, TFolder, type App } from 'obsidian'
import type { VaultSelection } from './vaultLoader'

// Obsidian's native File Explorer exposes its current internal drag here.
type FileDrag = { type: 'file' | 'folder'; file: unknown } | { type: 'files'; files: unknown[] }

export function getDroppedMarkdown(app: App, transfer?: DataTransfer | null): VaultSelection[] {
  const drag = (app as App & { dragManager?: { draggable?: FileDrag } }).dragManager?.draggable
  const files = drag?.type === 'file' || drag?.type === 'folder' ? [drag.file]
    : drag?.type === 'files' && Array.isArray(drag.files) ? drag.files : []
  const paths = new Set<string>()
  for (const file of files) {
    if (file instanceof TFile || file instanceof TFolder) paths.add(file.path)
  }
  if (!paths.size && transfer) {
    const uriList = transfer.getData('text/uri-list') || transfer.getData('text/plain')
    for (const line of uriList.split(/\r?\n/)) {
      try {
        const url = new URL(line.trim())
        const file = url.searchParams.get('file')
        if (url.protocol === 'obsidian:' && url.hostname === 'open' && file &&
          url.searchParams.get('vault') === app.vault.getName()) paths.add(file)
      } catch {
        // Other drag payloads are left to Obsidian.
      }
    }
  }
  return [...paths].flatMap((path): VaultSelection[] => {
    const file = app.vault.getAbstractFileByPath(path)
    if (file instanceof TFolder) return [{ kind: 'folder', path: file.path }]
    return file instanceof TFile && file.extension.toLowerCase() === 'md' ? [{ kind: 'file', path: file.path }] : []
  })
}
