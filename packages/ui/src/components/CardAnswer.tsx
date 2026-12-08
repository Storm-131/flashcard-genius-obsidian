import { createContext, useContext } from 'react'
import type { Card } from '../types'
import type { MarkdownRenderContext } from '../markdownRenderer'
import MarkdownContent from './MarkdownContent'
import useFitAnswerText from './useFitAnswerText'

interface Props {
  card: Card
  content: string
  imageQuestion: boolean
  fontScale: number
  libraryImageAnswer?: boolean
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
  return answerSections(card, card.answer).filter(part => part.content.trim()).map(part => (
    <div key={part.columnIndex} className="answer-column-section">
      <AnswerColumnContent content={part.content} label={card.answerColumnLabels?.[part.columnIndex]} markdownContext={markdownContext} sourcePath={sourcePath} />
    </div>
  ))
}

export default function CardAnswer({ card, content, imageQuestion, fontScale, libraryImageAnswer = false, markdownContext, sourcePath, useSourceColumns = true }: Props) {
  // Stale metadata is ignored after editing. Paragraphs inside a cell remain intact.
  const parts = useSourceColumns ? answerSections(card, content) : [{ content, columnIndex: 0 }]
  const visibleParts = parts.filter(part => part.content.trim())
  const { ref } = useFitAnswerText(content, imageQuestion, fontScale)
  const renderPart = (part: typeof visibleParts[number], index: number) => (
    <div key={`${part.columnIndex}-${index}`} className="answer-column-section">
      <div
        className={`card-answer-part${index === 0 ? ' is-primary-answer' : ''}`}
        data-column-index={part.columnIndex}
        style={imageQuestion ? { fontSize: `calc(var(--image-primary-font-size, var(--image-preferred-font)) * ${index === 0 ? 1 : 0.85})` } : undefined}
      >
        <AnswerColumnContent content={part.content} label={useSourceColumns && content === card.answer ? card.answerColumnLabels?.[part.columnIndex] : undefined} markdownContext={markdownContext} sourcePath={sourcePath} />
      </div>
    </div>
  )
  return (
    <div ref={ref} className={`card-answer-group text-question-answer${imageQuestion ? ' image-card-answer' : ''}${libraryImageAnswer ? ' library-image-answer' : ''}`}>
      {libraryImageAnswer && visibleParts.length > 1 ? <>
        <div className="library-primary-answer">{renderPart(visibleParts[0], 0)}</div>
        <div className="library-additional-answers">{visibleParts.slice(1).map((part, index) => renderPart(part, index + 1))}</div>
      </> : visibleParts.map(renderPart)}
    </div>
  )
}
