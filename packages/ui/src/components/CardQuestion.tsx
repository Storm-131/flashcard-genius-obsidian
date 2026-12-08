import type { ReactNode } from 'react'
import type { MarkdownRenderContext } from '../markdownRenderer'
import MarkdownContent from './MarkdownContent'

interface Props {
  content: string
  markdownContext?: MarkdownRenderContext
  sourcePath?: string
  children?: ReactNode
}

export default function CardQuestion({ content, markdownContext, sourcePath, children }: Props) {
  return (
    <div data-fit-question className="card-question-text">
      {children ?? <MarkdownContent content={content} markdownContext={markdownContext} sourcePath={sourcePath} style={{ fontSize: 'inherit', color: 'inherit', lineHeight: 'inherit' }} />}
    </div>
  )
}
