import { ImportExportError } from './errors'
import type { DeckDocument, DeckDocumentTopic } from './importExportTypes'
import { hasDifficultyColumn, isTableBodyRow, markdownStructuralLines, parseTableCard, readTableHeader } from './markdownTable'

function normalizeTopicName(value: string): string {
  const trimmed = value.trim()
  return trimmed.toLocaleLowerCase() === 'allgemein' ? 'General' : trimmed
}

const legacyDelimiterPattern = /^\s*-\s+-\s+-\s*$/

function parseLegacyTopics(lines: string[], structuralLines: string[]): DeckDocumentTopic[] {
  const topics: DeckDocumentTopic[] = []
  let currentTopic: DeckDocumentTopic | null = null
  let currentQuestion: string | null = null
  let answerLines: string[] = []

  const ensureTopic = () => {
    if (!currentTopic) {
      currentTopic = { name: 'General', cards: [] }
      topics.push(currentTopic)
    }
    return currentTopic
  }
  const finishCard = () => {
    if (currentQuestion === null) return
    const answer = answerLines.join('\n').trim()
    if (currentQuestion.trim() && answer) ensureTopic().cards.push({ question: currentQuestion.trim(), answer, difficulty: 0, hasDifficultyColumn: false })
    currentQuestion = null
    answerLines = []
  }

  for (const [index, line] of structuralLines.entries()) {
    if (legacyDelimiterPattern.test(line)) {
      finishCard()
      continue
    }
    const topicMatch = line.match(/^##\s+(.+)$/)
    if (topicMatch && !line.startsWith('###')) {
      finishCard()
      currentTopic = { name: normalizeTopicName(topicMatch[1]) || 'General', cards: [] }
      topics.push(currentTopic)
      continue
    }
    const questionMatch = line.match(/^####\s+(.+)$/)
    if (questionMatch) {
      finishCard()
      const question = questionMatch[1].trim()
      currentQuestion = question.startsWith('**') && question.endsWith('**') ? question.slice(2, -2).trim() : question
      continue
    }
    if (currentQuestion !== null) answerLines.push(lines[index])
  }
  finishCard()
  return topics.filter(topic => topic.cards.length > 0)
}

export function parseDeckMarkdown(markdown: string, sourceFileName?: string, options: { onlyRatedTables?: boolean } = {}): DeckDocument {
  const rawLines = markdown.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').split('\n')
  const lines = markdownStructuralLines(rawLines)
  const heading = lines.map(line => line.match(/^ {0,3}#[ \t]+(.+)$/)?.[1]?.trim()).find(Boolean)
  const fileTitle = sourceFileName?.split(/[\\/]/).pop()?.replace(/\.md$/i, '').trim()
  const title = heading || fileTitle || 'Untitled deck'

  const topics: DeckDocumentTopic[] = []
  let currentTopic: DeckDocumentTopic | null = null
  let recognizedTable = false

  for (let index = 0; index < lines.length; index += 1) {
    const topicMatch = lines[index].match(/^\s{0,3}(#{2,6})[ \t]+(.+?)\s*$/)
    if (topicMatch) {
      const name = normalizeTopicName(topicMatch[2].replace(/\s+#+$/, ''))
      const level = topicMatch[1].length
      currentTopic = { name: name || 'General', ...(level > 2 ? { level } : {}), cards: [] }
      topics.push(currentTopic)
      continue
    }

    const header = readTableHeader(lines[index], lines[index + 1])
    if (!header) continue
    const include = !options.onlyRatedTables || hasDifficultyColumn(header)
    if (include) {
      recognizedTable = true
      if (!currentTopic) {
        currentTopic = { name: 'General', cards: [] }
        topics.push(currentTopic)
      }
    }

    index += 2
    while (index < lines.length && isTableBodyRow(lines[index], lines[index + 1])) {
      const card = include ? parseTableCard(lines[index], header) : null
      if (card && currentTopic) currentTopic.cards.push(card)
      index += 1
    }
    index -= 1
  }

  let populatedTopics = retainPopulatedTopics(topics)
  if (options.onlyRatedTables && !recognizedTable) return { title, topics: [], sourceFileName }
  if (populatedTopics.length === 0 && !options.onlyRatedTables) populatedTopics = parseLegacyTopics(rawLines, lines)
  if (populatedTopics.length === 0) {
    throw new ImportExportError(
      sourceFileName ? `"${sourceFileName}" does not match the deck format.` : 'The Markdown does not match the deck format.',
      ['No cards were found in Markdown tables.'],
    )
  }

  return { title, topics: populatedTopics, sourceFileName }
}

export function retainPopulatedTopics(topics: DeckDocumentTopic[]): DeckDocumentTopic[] {
  const ancestors: { topic: DeckDocumentTopic; level: number }[] = []
  const keep = new Set<DeckDocumentTopic>()
  for (const topic of topics) {
    const level = topic.level ?? 2
    while (ancestors.length && ancestors[ancestors.length - 1].level >= level) ancestors.pop()
    ancestors.push({ topic, level })
    if (topic.cards.length) for (const ancestor of ancestors) keep.add(ancestor.topic)
  }
  return topics.filter(topic => keep.has(topic))
}
