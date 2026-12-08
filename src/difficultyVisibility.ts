import { ViewPlugin } from '@codemirror/view'
import { editorLivePreviewField, MarkdownRenderChild, type Plugin } from 'obsidian'
import { hasDifficultyColumn, isDifficultyHeader, isTableDivider, tableCells } from '@flashcard-genius/core/markdownTable'

const hiddenCellClass = 'flashcard-genius-hidden-rating'

export function markDifficultyCells(table: HTMLTableElement, hide: boolean, sourceHeader?: string): void {
  const headers = table.tHead?.rows[0]?.cells
  const last = headers?.[headers.length - 1]
  // An emphasized or linked star is ordinary Markdown, not a rating header.
  const recognized = hide && headers && last && (sourceHeader !== undefined
    ? hasDifficultyColumn(tableCells(sourceHeader)) && tableCells(sourceHeader).length === headers.length
    : !last.querySelector('a, strong, em, code, img, s') && isDifficultyHeader(Array.from(headers, cell => cell.textContent ?? '')))
  for (const row of table.rows) {
    for (const cell of row.cells) {
      cell.classList.toggle(hiddenCellClass, Boolean(recognized && cell.cellIndex === headers.length - 1))
    }
  }
}

export function registerDifficultyVisibility(plugin: Plugin, settings: () => { hideReadingDifficulty: boolean; hideLivePreviewDifficulty: boolean }) {
  const readingTables = new Map<HTMLTableElement, string | undefined>()
  const updateEditors = new Set<() => void>()
  plugin.registerMarkdownPostProcessor((element, context) => {
    const tables = element.tagName === 'TABLE' ? [element as HTMLTableElement] : element.querySelectorAll('table')
    for (const table of tables) {
      if (readingTables.has(table)) continue
      const section = context.getSectionInfo(table)
      const lines = section?.text.split(/\r?\n/)
      const header = lines && section && isTableDivider(lines[section.lineStart + 1] ?? '') ? lines[section.lineStart] : undefined
      readingTables.set(table, header)
      markDifficultyCells(table, settings().hideReadingDifficulty, header)
      const child = new MarkdownRenderChild(table)
      child.register(() => {
        readingTables.delete(table)
        markDifficultyCells(table, false)
      })
      context.addChild(child)
    }
  })

  plugin.registerEditorExtension(ViewPlugin.define(view => {
    let marked = new Set<HTMLTableElement>()
    const refresh = () => {
      const enabled = settings().hideLivePreviewDifficulty && view.state.field(editorLivePreviewField, false)
      const tables = new Set(enabled ? view.contentDOM.querySelectorAll<HTMLTableElement>('.cm-table-widget table') : [])
      for (const table of marked) if (!tables.has(table)) markDifficultyCells(table, false)
      for (const table of tables) {
        let header: string | undefined
        const widget = table.closest('.cm-table-widget')
        if (widget) {
          try {
            const doc = view.state.doc
            const line = doc.lineAt(view.posAtDOM(widget)).number
            if (line < doc.lines && isTableDivider(doc.line(line + 1).text)) header = doc.line(line).text
          } catch {
            // A widget can be replaced while CodeMirror redraws the viewport.
          }
        }
        markDifficultyCells(table, true, header)
      }
      marked = tables
    }
    // CodeMirror updates and native cell rendering can happen separately.
    // Observe the editor's content only and never write to its document.
    const observer = new MutationObserver(refresh)
    observer.observe(view.contentDOM, { childList: true, subtree: true, characterData: true })
    updateEditors.add(refresh)
    refresh()
    return {
      update(update) {
        if (update.docChanged || update.startState.field(editorLivePreviewField, false) !== update.state.field(editorLivePreviewField, false)) refresh()
      },
      destroy() {
        observer.disconnect()
        updateEditors.delete(refresh)
        for (const table of marked) markDifficultyCells(table, false)
      },
    }
  }))

  plugin.register(() => {
    for (const table of readingTables.keys()) markDifficultyCells(table, false)
    readingTables.clear()
  })

  return () => {
    for (const [table, header] of readingTables) markDifficultyCells(table, settings().hideReadingDifficulty, header)
    for (const refresh of updateEditors) refresh()
  }
}
