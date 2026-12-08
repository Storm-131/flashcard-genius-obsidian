import { TFile, type App, type MarkdownView, type WorkspaceLeaf } from 'obsidian'
import { hasDifficultyColumn, isTableDivider, markdownStructuralLines, parseTableCard, tableCells } from '@flashcard-genius/core/markdownTable'
import type { CardSource } from './vaultLoader'
import type { HighlightSourceRow } from './sourceRowHighlight'

interface SourceTable {
  line: number
  header: string
  chapter: string
}

interface SourceRow {
  line: number
  table: SourceTable
  question: string
  answer: string
  trivia: string
}

function scanSource(markdown: string, onlyRatedTables = false) {
  const lines = markdownStructuralLines(markdown.replace(/\r\n?/g, '\n').split('\n'))
  const rows: SourceRow[] = []
  const tables: SourceTable[] = []
  const headings: { line: number; level: number; text: string }[] = []
  const chapters: { line: number; path: string }[] = []
  const chapterPath = () => JSON.stringify(headings.map(({ level, text }) => [level, text]))

  for (let index = 0; index < lines.length; index++) {
    const heading = lines[index].match(/^\s{0,3}(#{1,6})[ \t]+(.+)$/)
    if (heading) {
      const level = heading[1].length
      while (headings.length && headings[headings.length - 1].level >= level) headings.pop()
      headings.push({ line: index, level, text: heading[2].trim() })
      chapters.push({ line: index, path: chapterPath() })
    }
    if (!lines[index].trim().startsWith('|') || !isTableDivider(lines[index + 1] ?? '')) continue
    const header = tableCells(lines[index])
    const table = { line: index, header: JSON.stringify(header.map(cell => cell.value)), chapter: chapterPath() }
    const include = header.length >= 2 && (!onlyRatedTables || hasDifficultyColumn(header))
    if (include) tables.push(table)
    index += 2
    while (index < lines.length && lines[index].trim().startsWith('|')) {
      const card = include ? parseTableCard(lines[index], header) : null
      if (card?.question && card.answer) {
        rows.push({ line: index, table, question: card.question, answer: card.answer, trivia: JSON.stringify(card.triviaParts ?? []) })
      }
      index++
    }
    index--
  }
  return { rows, tables, chapters }
}

export function findSourceLocation(current: string, original: string, source: CardSource): { line: number; tableLine?: number } | undefined {
  const originalRows = scanSource(original, source.onlyRatedTables).rows
  const oldRow = originalRows[source.cardIndex]
  if (!oldRow || oldRow.question !== source.question || oldRow.answer !== source.answer) return undefined
  if (current === original) return { line: oldRow.line, tableLine: oldRow.table.line }

  const { rows, tables, chapters } = scanSource(current, source.onlyRatedTables)
  const isMatchingTable = (table: SourceTable) => table.header === oldRow.table.header && table.chapter === oldRow.table.chapter
  const isMatchingRow = (row: SourceRow) => row.question === oldRow.question && row.answer === oldRow.answer &&
    row.trivia === oldRow.trivia && isMatchingTable(row.table)
  const matchingRows = rows.filter(isMatchingRow)
  if (matchingRows.length === 1 && originalRows.filter(isMatchingRow).length === 1) {
    const row = matchingRows[0]
    return { line: row.line, tableLine: row.table.line }
  }
  const matchingTables = tables.filter(isMatchingTable)
  if (matchingTables.length === 1) return { line: matchingTables[0].line }
  const matchingChapters = chapters.filter(chapter => chapter.path === oldRow.table.chapter)
  if (matchingChapters.length === 1) return { line: matchingChapters[0].line }
}

export function findSourceLine(current: string, original: string, source: CardSource): number | undefined {
  return findSourceLocation(current, original, source)?.line
}

const pendingNavigation = new WeakMap<WorkspaceLeaf, { controller: AbortController; opening: Promise<WorkspaceLeaf | undefined> }>()

export function cancelSourceNavigation(pluginLeaf: WorkspaceLeaf): void {
  pendingNavigation.get(pluginLeaf)?.controller.abort()
}

function markdownView(leaf: WorkspaceLeaf): MarkdownView | undefined {
  return leaf.view?.getViewType() === 'markdown' ? leaf.view as MarkdownView : undefined
}

async function waitForSourceEditor(leaf: WorkspaceLeaf, file: TFile, signal: AbortSignal) {
  const view = markdownView(leaf)
  const win = view?.containerEl?.ownerDocument.defaultView
  if (!view || !win || signal.aborted) return
  // openFile resolves the file load. Allow the revealed editor to complete its
  // first layout and restore its own scroll state before applying navigation.
  const nextFrame = () => new Promise<void>(resolve => {
    const finish = () => {
      win.cancelAnimationFrame(frame)
      signal.removeEventListener('abort', finish)
      resolve()
    }
    const frame = win.requestAnimationFrame(finish)
    signal.addEventListener('abort', finish, { once: true })
  })
  let previous: MarkdownView['editor'] | undefined
  while (!signal.aborted) {
    await nextFrame()
    if (signal.aborted || markdownView(leaf) !== view || !view.containerEl.isConnected || view.file?.path !== file.path) return
    if (view.getMode() !== 'source') return
    const editor = view.editor
    if (editor && editor === previous) return editor
    previous = editor
  }
}

export async function openMarkdownSourceBesidePlugin(app: App, pluginLeaf: WorkspaceLeaf, filePath: string, source?: CardSource, original?: string, highlight?: HighlightSourceRow): Promise<void> {
  const file = app.vault.getAbstractFileByPath(filePath)
  if (!(file instanceof TFile) || file.extension.toLowerCase() !== 'md') {
    throw new Error('The Markdown source could not be found.')
  }
  const previous = pendingNavigation.get(pluginLeaf)
  previous?.controller.abort()
  const controller = new AbortController()
  const { signal } = controller
  const opening = (async () => {
    await previous?.opening.catch(() => {})
    if (signal.aborted) return
    // Reuse a sibling Markdown pane outside the plugin's tab group.
    const leaf = app.workspace.getLeavesOfType('markdown').find(item =>
      item !== pluginLeaf && item.parent !== pluginLeaf.parent &&
      item.parent.parent === pluginLeaf.parent.parent,
    ) ?? app.workspace.createLeafBySplit(pluginLeaf, 'vertical', false)
    const view = markdownView(leaf)
    if (view?.file?.path !== filePath || view?.getMode() !== 'source') {
      await leaf.openFile(file, { state: { mode: 'source' }, active: false })
    }
    if (signal.aborted) return
    await app.workspace.revealLeaf(leaf)
    return leaf
  })()
  const request = { controller, opening }
  pendingNavigation.set(pluginLeaf, request)

  try {
    const leaf = await opening
    if (!leaf || signal.aborted) return
    const editor = await waitForSourceEditor(leaf, file, signal)
    if (!editor || signal.aborted) return
    const location = source?.filePath === filePath && original !== undefined
      ? findSourceLocation(editor.getValue(), original, source) : undefined
    if (!location) { highlight?.(editor); return }
    const { line, tableLine } = location
    const from = { line, ch: 0 }
    const exactRow = tableLine !== undefined ? { line, tableLine } : undefined
    const to = exactRow ? { line, ch: editor.getLine(line).length } : from
    if (!highlight?.(editor, exactRow) && exactRow) editor.setSelection(from, to)
    editor.scrollIntoView({ from, to }, true)
  } catch (error) {
    if (!signal.aborted) throw error
  } finally {
    if (pendingNavigation.get(pluginLeaf) === request) pendingNavigation.delete(pluginLeaf)
  }
}
