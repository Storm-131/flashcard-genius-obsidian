import { useLayoutEffect, useRef, useState, type ComponentProps } from 'react'
import CardAnswer from './CardAnswer'
import CardQuestionImage, { fittedImageInsets } from './CardQuestionImage'
import { setCssProps } from '../domStyles'
import MarkdownContent from './MarkdownContent'

type Props = Omit<ComponentProps<typeof CardAnswer>, 'imageQuestion'> & {
  image: string
  reserveControls?: boolean
  enableTrivia?: boolean
  imageTabIndex?: number
}

export default function ImageCardLayout({ image, reserveControls, enableTrivia = true, imageTabIndex, ...answer }: Props) {
  const trivia = enableTrivia ? answer.card.triviaParts : undefined
  const hasTrivia = Boolean(trivia?.length)
  const [triviaState, setTriviaState] = useState<'idle' | 'open' | 'closed'>('idle')
  const pictureRef = useRef<HTMLDivElement>(null)
  const triviaRef = useRef<HTMLDivElement>(null)
  const infoRef = useRef<HTMLButtonElement>(null)
  const showTrivia = hasTrivia && triviaState === 'open'
  const toggleTrivia = () => setTriviaState(state => state === 'open' ? 'closed' : 'open')

  useLayoutEffect(() => {
    if (!hasTrivia) setTriviaState('idle')
  }, [hasTrivia])

  useLayoutEffect(() => {
    if (!hasTrivia) return
    if (showTrivia) triviaRef.current?.focus({ preventScroll: true })
    else if (triviaState === 'closed') infoRef.current?.focus({ preventScroll: true })
  }, [hasTrivia, showTrivia, triviaState])

  useLayoutEffect(() => {
    const picture = pictureRef.current
    if (!picture || !hasTrivia || showTrivia) return
    const alignInfo = () => {
      const image = picture.querySelector<HTMLImageElement>('.card-question-image img')
      if (!image) return
      const { x, y } = fittedImageInsets(image)
      setCssProps(picture, { '--info-inset-x': `${x}px`, '--info-inset-y': `${y}px` })
    }
    const resize = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(alignInfo)
    const mutations = new MutationObserver(alignInfo)
    resize?.observe(picture)
    mutations.observe(picture, { childList: true, subtree: true })
    picture.addEventListener('load', alignInfo, true)
    alignInfo()
    return () => {
      resize?.disconnect()
      mutations.disconnect()
      picture.removeEventListener('load', alignInfo, true)
    }
  }, [hasTrivia, showTrivia])

  return (
    <div className={`card-content-viewport image-card-layout${reserveControls ? ' has-card-controls' : ''}`}
      onContextMenu={hasTrivia ? event => {
        event.preventDefault()
        event.stopPropagation()
        toggleTrivia()
      } : undefined}>
      <div className="image-card-text">
        <CardAnswer {...answer} imageQuestion />
      </div>
      <div className="study-answer-divider" aria-hidden="true" />
      <div
        ref={pictureRef}
        className={`image-card-picture${showTrivia ? ' is-showing-trivia' : ''}`}
        onPointerDown={hasTrivia ? event => event.stopPropagation() : undefined}
        onClick={event => {
          const target = event.target as Element
          if (!event.currentTarget.contains(target)) return
          if (hasTrivia || target.matches?.('img')) event.stopPropagation()
          if (showTrivia && !target.closest?.('a, button')) toggleTrivia()
        }}
      >
        <CardQuestionImage content={image} markdownContext={answer.markdownContext} sourcePath={answer.sourcePath}
          tabIndex={showTrivia ? -1 : imageTabIndex} />
        {showTrivia && (
          <div ref={triviaRef} className="image-card-trivia" role="region" aria-label="Trivia" tabIndex={0}
            onKeyDown={event => {
              if (event.target !== event.currentTarget || !['Enter', 'Escape'].includes(event.key)) return
              event.preventDefault()
              toggleTrivia()
            }}>
            {trivia?.map(part => (
              <MarkdownContent key={part.columnIndex} content={part.content}
                markdownContext={answer.markdownContext} sourcePath={answer.sourcePath} />
            ))}
          </div>
        )}
        {hasTrivia && !showTrivia && (
          <button ref={infoRef} type="button" className="image-card-trivia-toggle"
            title="Show trivia" aria-label="Show trivia" onClick={toggleTrivia}>
            <span aria-hidden="true">i</span>
          </button>
        )}
      </div>
    </div>
  )
}
