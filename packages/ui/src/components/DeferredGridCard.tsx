import { useEffect, useRef, useState, type ReactNode } from 'react'
import { whenNearViewport } from '../nearViewport'

export const deferredGridThreshold = 400

export default function DeferredGridCard({ id, selected, defer, square, height, children }: {
  id: string
  selected?: boolean
  defer: boolean
  square: boolean
  height: number
  children: ReactNode
}) {
  const placeholder = useRef<HTMLDivElement>(null)
  const [ready, setReady] = useState(false)
  const show = ready || selected || !defer
  useEffect(() => {
    const element = placeholder.current
    if (!show && element) return whenNearViewport(element, () => setReady(true), element.closest('.flashcard-card-grid-viewport'))
    if (defer && selected && !ready) setReady(true)
  }, [show, ready, defer, selected])
  if (show) return children
  return <div ref={placeholder} data-card-id={id} className="flashcard-grid-placeholder" aria-hidden="true"
    style={square ? { aspectRatio: '1 / 1' } : { height }} />
}
