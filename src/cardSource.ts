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
      if (card?.question && card.answer) rows.push({ line: index, table, question: card.question, answer: card.answer })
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
  const isMatchingRow = (row: SourceRow) => row.question === oldRow.question && row.answer === oldRow.answer && isMatchingTable(row.table)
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

export async function openMarkdownSourceBesidePlugin(app: App, pluginLeaf: WorkspaceLeaf, filePath: string, source?: CardSource, original?: string, highlight?: HighlightSourceRow): Promise<void> {
  const file = app.vault.getAbstractFileByPath(filePath)
  if (!(file instanceof TFile) || file.extension.toLowerCase() !== 'md') {
    throw new Error('The Markdown source could not be found.')
  }
  // Reuse a sibling Markdown pane, never another tab in the plugin's tab group.
  const neighbor = app.workspace.getLeavesOfType('markdown').find(leaf =>
    leaf !== pluginLeaf && leaf.parent !== pluginLeaf.parent &&
    leaf.parent.parent === pluginLeaf.parent.parent,
  )
  const leaf = neighbor ?? app.workspace.createLeafBySplit(pluginLeaf, 'vertical', false)
  await leaf.openFile(file, { state: { mode: 'source' } })
  await app.workspace.revealLeaf(leaf)
  if (leaf.view?.getViewType() === 'markdown') {
    const editor = (leaf.view as MarkdownView).editor
    const location = source?.filePath === filePath && original !== undefined
      ? findSourceLocation(editor.getValue(), original, source) : undefined
    if (!location) { highlight?.(editor); return }
    const { line, tableLine } = location
    const from = { line, ch: 0 }
    const exactRow = tableLine !== undefined ? { line, tableLine } : undefined
    const to = exactRow ? { line, ch: editor.getLine(line).length } : from
    editor.setCursor(from)
    editor.scrollIntoView({ from, to }, true)
    if (!highlight?.(editor, exactRow) && exactRow) editor.setSelection(from, to)
  }
}
