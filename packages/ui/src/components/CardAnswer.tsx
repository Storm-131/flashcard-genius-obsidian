import { createContext, useContext } from 'react'
import { isImageOnlyQuestion } from '@flashcard-genius/core/markdownImage'
import type { Card } from '../types'
import type { MarkdownRenderContext } from '../markdownRenderer'
import MarkdownContent from './MarkdownContent'
import useFitAnswerText from './useFitAnswerText'

interface Props {
  card: Card
  content: string
  imageQuestion: boolean
  fontScale: number
  markdownContext?: MarkdownRenderContext
  sourcePath: string
  useSourceColumns?: boolean
}

export const AnswerColumnLabels = createContext(false)

function answerSections(card: Card, content: string) {
  if (content !== card.answer) return [{ content, columnIndex: 0 }]
  return card.answerParts?.length && card.answerParts.map(part => part.content).join('\n\n') === content
    ? card.answerParts
    : [{ content, columnIndex: 0 }]
}

export function AnswerColumnContent({ content, label, markdownContext, sourcePath }: {
  content: string
  label?: string
  markdownContext?: MarkdownRenderContext
  sourcePath?: string
}) {
  const showLabels = useContext(AnswerColumnLabels)
  return <>
    {showLabels && label && <div className="answer-column-label">{label}</div>}
    <MarkdownContent content={content} markdownContext={markdownContext} sourcePath={sourcePath} style={{ fontSize: 'inherit', color: 'inherit', lineHeight: 'inherit' }} />
  </>
}

export function AnswerAsQuestion({ card, markdownContext, sourcePath }: { card: Card; markdownContext?: MarkdownRenderContext; sourcePath: string }) {
  const parts = answerSections(card, card.answer).filter(part => part.content.trim())
  const Column = parts.length > 1 ? 'li' : 'div'
  const sections = parts.map(part => (
    <Column key={part.columnIndex} className="answer-column-section">
      <AnswerColumnContent content={part.content} label={card.answerColumnLabels?.[part.columnIndex]} markdownContext={markdownContext} sourcePath={sourcePath} />
    </Column>
  ))
  return parts.length > 1 ? <ul className="answer-column-list">{sections}</ul> : sections
}

export default function CardAnswer({ card, content, imageQuestion, fontScale, markdownContext, sourcePath, useSourceColumns = true }: Props) {
  // Stale metadata is ignored after editing. Paragraphs inside a cell remain intact.
  const parts = useSourceColumns ? answerSections(card, content) : [{ content, columnIndex: 0 }]
  const visibleParts = parts.filter(part => part.content.trim())
  const ref = useFitAnswerText(content, imageQuestion, fontScale)
  const showColumnList = visibleParts.length > 1 && !isImageOnlyQuestion(card.question)
  const Column = showColumnList ? 'li' : 'div'
  const sections = visibleParts.map((part, index) => (
    <Column key={`${part.columnIndex}-${index}`} className="answer-column-section">
      <div className={`card-answer-part${index === 0 ? ' is-primary-answer' : ''}`} data-column-index={part.columnIndex}>
        <AnswerColumnContent content={part.content} label={useSourceColumns && content === card.answer ? card.answerColumnLabels?.[part.columnIndex] : undefined} markdownContext={markdownContext} sourcePath={sourcePath} />
      </div>
    </Column>
  ))
  return (
    <div ref={ref} className={`card-answer-group text-question-answer${imageQuestion ? ' image-card-answer' : ''}`}>
      {showColumnList ? <ul className="answer-column-list">{sections}</ul> : sections}
    </div>
  )
}
