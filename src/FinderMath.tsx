import { useEffect, useRef } from 'react'
import { finishRenderMath, loadMathJax, renderMath } from 'obsidian'

import { whenNearViewport } from '@flashcard-genius/ui'

let mathReady: Promise<void> | undefined
let flushPending = false

export function FinderMath({ expression }: { expression: string }) {
  const ref = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    const element = ref.current
    if (!element) return
    let active = true
    element.textContent = expression
    const stop = whenNearViewport(element, () => {
      mathReady ??= loadMathJax()
      void mathReady.then(() => {
        if (!active) return
        element.replaceChildren(renderMath(expression, false))
        if (!flushPending) {
          flushPending = true
          queueMicrotask(() => {
            flushPending = false
            void finishRenderMath().catch(() => {})
          })
        }
      }).catch(() => {})
    })
    return () => { active = false; stop() }
  }, [expression])
  return <span ref={ref} />
}
