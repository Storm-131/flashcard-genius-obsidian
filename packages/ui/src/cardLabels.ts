import type { Card } from './types'
import { hasMarkdownImages } from './images/markdownImages'

function plainText(value: string): string {
  return value
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/!\[\[[^\]]*\]\]/g, '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/\*\*|__|\+\+|`/g, '')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/_([^_]+)_/g, '$1')
    .replace(/\s+/g, ' ')
    .trim()
}

export function cardReferenceName(card: Card): string {
  return plainText(cardReferenceMarkdown(card))
}

export function cardReferenceMarkdown(card: Card): string {
  const content = hasMarkdownImages(card.question) ? card.answer.split('\n\n', 1)[0] : card.question
  return content.replace(/!\[\[[^\]]*\]\]/g, '').replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/[\r\n]+/g, ' ').trim() || 'Image card'
}
