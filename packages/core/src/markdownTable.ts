import type { DeckDocumentCard } from "./importExportTypes"
import { isImageOnlyQuestion, markdownImagePattern } from "./markdownImage"

export interface TableCell {
  value: string
  start: number
  end: number
}

// Keep cell offsets so the plugin can update ratings without rewriting Markdown.
export function tableCells(line: string): TableCell[] {
  const separators: number[] = []
  for (let index = 0; index < line.length; index += 1) {
    let tokenEnd = -1
    if (line.startsWith("[[", index)) {
      const closing = line.indexOf("]]", index + 2)
      if (closing >= 0) tokenEnd = closing + 2
    } else if (line[index] === "[") {
      const link = line.slice(index).match(/^\[[^\]\n]*\]\([^)\n]*\)/)
      if (link) tokenEnd = index + link[0].length
    } else if (line[index] === "`") {
      const marker = line.slice(index).match(/^`+/)![0]
      const closing = line.indexOf(marker, index + marker.length)
      if (closing >= 0) tokenEnd = closing + marker.length
    } else if (line[index] === "$") {
      const closing = line.indexOf("$", index + 1)
      if (closing >= 0) tokenEnd = closing + 1
    } else if (line.startsWith("\\(", index)) {
      const closing = line.indexOf("\\)", index + 2)
      if (closing >= 0) tokenEnd = closing + 2
    }
    if (tokenEnd >= 0) {
      index = tokenEnd - 1
      continue
    }
    if (line[index] === "\\") {
      index += 1
      continue
    }
    if (line[index] === "|") separators.push(index)
  }

  let start = 0
  let end = line.length
  if (separators[0] === line.search(/\S/)) start = separators.shift()! + 1
  if (separators[separators.length - 1] === line.trimEnd().length - 1)
    end = separators.pop()!
  const cells: TableCell[] = []
  for (const separator of [...separators, end]) {
    cells.push({
      value: line.slice(start, separator).trim(),
      start,
      end: separator,
    })
    start = separator + 1
  }
  return cells
}

export function isTableDivider(line: string): boolean {
  return /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)+\|?\s*$/.test(line)
}

export function readTableHeader(line: string, divider = ""): TableCell[] | undefined {
  if (!isTableDivider(divider) || isTableDivider(line)) return
  const header = tableCells(line)
  return header.length === tableCells(divider).length ? header : undefined
}

export function isTableBodyRow(line: string, nextLine = ""): boolean {
  return !/^ {0,3}#{1,6}(?:[ \t]|$)/.test(line) && !isTableDivider(line) && !isTableDivider(nextLine) &&
    (line.trimStart().startsWith("|") || tableCells(line).length > 1)
}

// Keep source line indices while ignoring fenced examples and YAML frontmatter.
export function markdownStructuralLines(lines: readonly string[]): string[] {
  const frontmatterEnd = /^(?:\uFEFF)?---\s*$/.test(lines[0] ?? '')
    ? lines.findIndex((line, index) => index > 0 && /^(---|\.\.\.)\s*$/.test(line)) : -1
  let fence: string | undefined
  return lines.map((line, index) => {
    if (index <= frontmatterEnd) return ''
    const marker = line.match(/^ {0,3}(`{3,}|~{3,})(.*)$/)
    if (fence) {
      if (marker && marker[1][0] === fence[0] && marker[1].length >= fence.length && !marker[2].trim()) fence = undefined
      return ''
    }
    if (marker) {
      fence = marker[1]
      return ''
    }
    return index === 0 ? line.replace(/^\uFEFF/, '') : line
  })
}

export function unescapeTableCell(value: string): string {
  return value
    .replace(/\\\|/g, "|")
    .replace(/<br\s*\/?>/gi, "\n")
    .trim()
}

// Match only an explicit final header, never the contents of a card row.
export function hasDifficultyColumn(header: readonly TableCell[]): boolean {
  return isDifficultyHeader(header.map(cell => cell.value))
}

export function isDifficultyHeader(labels: readonly string[]): boolean {
  if (labels.length < 3) return false
  const name = labels[labels.length - 1]
    .replace(/\p{Variation_Selector}/gu, "")
    .trim()
  return ["⭐", "*"].includes(name)
}

export function isTriviaHeader(label: string): boolean {
  return label.trim().toLowerCase() === 'trivia'
}

export function parseTableCard(
  line: string,
  header: readonly TableCell[],
): DeckDocumentCard | null {
  const cells = tableCells(line).map((cell) => cell.value)

  const columnCount = header.length
  const hasDifficulty = hasDifficultyColumn(header)
  const answerColumnCount = columnCount - 1 - Number(hasDifficulty)
  const hasDifficultyCell = hasDifficulty && cells.length >= columnCount
  const answerCells = cells.slice(1, hasDifficultyCell ? -1 : undefined)
  // Older single-answer tables allowed unescaped pipes in answer text.
  const answers = answerColumnCount === 1 ? [answerCells.join("|")] : answerCells
  const rating = hasDifficultyCell
    ? Number(unescapeTableCell(cells[cells.length - 1]))
    : 0
  const question = unescapeTableCell(cells[0] ?? "")
  if (!question) return null
  const answerColumnLabels = header.slice(1, hasDifficulty ? -1 : undefined).map(cell => unescapeTableCell(cell.value))
  const parts = answers
    .map((cell, columnIndex) => ({
      content: unescapeTableCell(cell),
      columnIndex,
    }))
    .filter((part) => part.content)
  const triviaColumns = new Set<number>()
  if (isImageOnlyQuestion(question)) {
    answerColumnLabels.forEach((label, index) => {
      if (isTriviaHeader(label)) triviaColumns.add(index)
    })
  }
  const answerParts = parts.filter(part => !triviaColumns.has(part.columnIndex))
  if (!answerParts.length) return null
  const triviaParts = parts.filter(part => triviaColumns.has(part.columnIndex))
  const card: DeckDocumentCard = {
    question,
    answerColumnLabels,
    answer: answerParts.map((part) => part.content).join("\n\n"),
    hasDifficultyColumn: hasDifficulty,
    difficulty:
      Number.isInteger(rating) && rating >= 1 && rating <= 5 ? rating : 0,
  }
  if (
    answerColumnCount > 1 ||
    markdownImagePattern.test(question)
  ) {
    card.answerParts = answerParts
  }
  if (triviaParts.length) card.triviaParts = triviaParts
  return card
}
