import { Decoration, ViewPlugin, type EditorView, type ViewUpdate } from '@codemirror/view'
import { editorInfoField, editorLivePreviewField, type Editor, type Plugin } from 'obsidian'

export interface SourceRowLocation {
  line: number
  tableLine: number
}

export type HighlightSourceRow = (editor: Editor, row?: SourceRowLocation) => boolean

const rowClass = 'flashcard-genius-source-row'

export function registerSourceRowHighlight(plugin: Plugin): HighlightSourceRow {
  const views = new Set<SourceRowView>()
  let active: SourceRowView | undefined

  class SourceRowView {
    decorations = Decoration.none
    location?: SourceRowLocation
    filePath?: string
    private nativeRow?: HTMLTableRowElement
    private observer?: MutationObserver

    constructor(readonly view: EditorView) {
      views.add(this)
    }

    setLocation(location?: SourceRowLocation): void {
      this.location = location
      this.filePath = this.view.state.field(editorInfoField, false)?.file?.path
      this.view.dispatch({})
    }

    update(update: ViewUpdate): void {
      if (update.docChanged || this.view.state.field(editorInfoField, false)?.file?.path !== this.filePath) this.location = undefined
      const { location, view } = this
      this.decorations = location && location.line < view.state.doc.lines
        ? Decoration.set([Decoration.line({ class: rowClass }).range(view.state.doc.line(location.line + 1).from)])
        : Decoration.none
      if (location && !this.observer) {
        this.observer = new MutationObserver(this.markNativeRow)
        this.observer.observe(view.contentDOM, { childList: true, subtree: true })
      } else if (!location && this.observer) {
        this.observer.disconnect()
        this.observer = undefined
      }
      this.markNativeRow()
    }

    private markNativeRow = () => {
      this.nativeRow?.classList.remove(rowClass)
      this.nativeRow = undefined
      const { location, view } = this
      if (!location || !view.state.field(editorLivePreviewField, false)) return
      for (const widget of view.contentDOM.querySelectorAll('.cm-table-widget')) {
        let line: number
        try {
          line = view.state.doc.lineAt(view.posAtDOM(widget)).number - 1
        } catch {
          continue
        }
        if (line !== location.tableLine) continue
        this.nativeRow = widget.querySelector('table')?.tBodies[0]?.rows[location.line - location.tableLine - 2]
        this.nativeRow?.classList.add(rowClass)
        break
      }
    }

    destroy(): void {
      this.observer?.disconnect()
      this.nativeRow?.classList.remove(rowClass)
      views.delete(this)
      if (active === this) active = undefined
    }
  }

  plugin.registerEditorExtension(ViewPlugin.fromClass(SourceRowView, { decorations: view => view.decorations }))
  return (editor, row) => {
    const target = row ? [...views].find(({ view }) => view.state.field(editorInfoField, false)?.editor === editor) : undefined
    if (active && active !== target) active.setLocation()
    active = target
    if (!active || !row) return false
    active.setLocation(row)
    return true
  }
}
