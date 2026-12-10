import { useState, type ComponentProps } from 'react'
import ImageOverlay from './ImageOverlay'
import MarkdownContent from './MarkdownContent'

type Props = Pick<ComponentProps<typeof MarkdownContent>, 'content' | 'sourcePath' | 'markdownContext' | 'className'> & {
  tabIndex?: number
  onImageClick?: () => void
}

export function fittedImageInsets(image: HTMLImageElement) {
  const width = image.clientWidth
  const height = image.clientHeight
  const { naturalWidth, naturalHeight } = image
  if (!naturalWidth || !naturalHeight) return { x: 0, y: 0 }
  const scale = Math.min(width / naturalWidth, height / naturalHeight)
  return { x: (width - naturalWidth * scale) / 2, y: (height - naturalHeight * scale) / 2 }
}

export default function CardQuestionImage({ tabIndex = 0, className = '', onImageClick, ...markdown }: Props) {
  const [overlay, setOverlay] = useState<{ src: string; alt: string; focusTarget: HTMLElement } | null>(null)

  const enlarge = (image: HTMLImageElement, focusTarget: HTMLElement) => {
    const src = image.currentSrc || image.src
    if (src) setOverlay({ src, alt: image.alt || 'Flashcard image', focusTarget })
  }

  return <>
    <MarkdownContent {...markdown} className={`card-question-image ${className}`} showImageZoom={false}
      rootProps={{
        role: 'button',
        tabIndex,
        'aria-label': 'Enlarge image',
        onClick: event => {
          const image = event.target as HTMLImageElement
          if (image.tagName !== 'IMG') return
          onImageClick?.()
        },
        onContextMenu: event => {
          const image = event.currentTarget.querySelector('img')
          if (!image) return
          event.preventDefault()
          event.stopPropagation()
          enlarge(image, event.currentTarget)
        },
        onDragStart: event => {
          event.preventDefault()
          event.stopPropagation()
        },
        onKeyDownCapture: event => {
          if (!['Enter', ' '].includes(event.key)) return
          event.preventDefault()
          event.stopPropagation()
          const image = event.currentTarget.querySelector('img')
          if (image && !event.repeat) enlarge(image, event.currentTarget)
        },
      }} />
    {overlay && <ImageOverlay src={overlay.src} alt={overlay.alt} onClose={() => {
      setOverlay(null)
      overlay.focusTarget.focus({ preventScroll: true })
    }} />}
  </>
}
