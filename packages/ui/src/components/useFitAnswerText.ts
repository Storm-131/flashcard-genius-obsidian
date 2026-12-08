import { useLayoutEffect, useRef } from 'react'
import { setCssProps } from '../domStyles'

type FitKind = 'question' | 'image-answer'

// Measure the rendered Markdown, including asynchronous native rendering and
// font loading. A single pixel font is the reference; derived sizes never apply
// the manual scale a second time.
export default function useFitAnswerText(content: string, enabled: boolean, fontScale: number, kind: FitKind = 'image-answer') {
  const ref = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    const root = ref.current
    if (!root || !enabled) return
    const isQuestion = kind === 'question'
    const px = (value: string) => parseFloat(value) || 0
    const property = isQuestion ? '--card-question-font-size' : '--image-primary-font-size'
    const viewport = root.closest<HTMLElement>('.card-content-viewport')
    const card = root.closest<HTMLElement>('.workspace-card, .flip-card') ?? root
    let frame = 0
    let disposed = false
    const win = root.ownerDocument.defaultView ?? window

    const fit = () => {
      frame = 0
      const targets = Array.from(root.querySelectorAll<HTMLElement>(isQuestion ? '[data-fit-question]' : '.card-answer-part'))
      if (!targets.length || !targets.some(target => target.textContent?.trim() || target.querySelector('img, svg, mjx-container, math'))) return
      if (isQuestion) {
        for (const target of targets) {
          const face = target.closest<HTMLElement>('.flip-card-face') ?? card
          const style = win.getComputedStyle(face)
          const paddingBottom = px(style.paddingBottom)
          const usableHeight = face.clientHeight - px(style.paddingTop) - paddingBottom
          const stars = face.querySelector<HTMLElement>('.difficulty-stars')
          const ratingReserve = stars
            ? Math.max(0, stars.offsetHeight + px(win.getComputedStyle(stars).bottom) - paddingBottom)
            : 0
          const front = target.closest<HTMLElement>('.card-content-viewport')
          const divider = front ? null : face.querySelector<HTMLElement>('.question-answer-divider, .study-answer-divider')
          const dividerOffset = divider
            ? px(win.getComputedStyle(divider).marginTop) + divider.offsetHeight / 2
            : 0
          const height = front
            ? front.clientHeight - ratingReserve
            : usableHeight / 2 - dividerOffset
          if (height <= 0 || target.clientWidth <= 0 || !(target.textContent?.trim() || target.querySelector("img, svg"))) continue
          face.style.removeProperty(property)
          const preferred = px(win.getComputedStyle(target).fontSize)
          if (preferred <= 0) continue
          const setFont = (size: number) => setCssProps(face, { [property]: `${size}px` })
          const fits = () => target.scrollHeight <= Math.floor(height) && target.scrollWidth <= target.clientWidth
          let size = preferred
          if (!fits()) {
            let lower = 0
            let upper = preferred
            for (let iteration = 0; iteration < 20 && upper - lower > upper / 2048; iteration++) {
              const candidate = (lower + upper) / 2
              setFont(candidate)
              if (fits()) lower = candidate
              else upper = candidate
            }
            size = lower || upper
            setFont(size)
          }
          // Keep the hierarchy at normal sizes and narrow it as the fitted text gets smaller.
          const ratio = 0.85 + 0.15 * Math.max(0, Math.min(1, (12 - size) / 6))
          setCssProps(face, { '--card-answer-font-ratio': String(ratio) })
        }
        return
      }
      const textArea = root.closest<HTMLElement>('.image-card-text')
      if (root.clientWidth <= 0 || (textArea && textArea.clientHeight <= 0)) return
      root.style.removeProperty(property)
      const preferred = px(win.getComputedStyle(targets[0]).fontSize)
      if (preferred <= 0) return
      const setFont = (font: number) => setCssProps(root, { [property]: `${font}px` })
      const fits = () => root.scrollWidth <= root.clientWidth &&
        (!textArea || root.scrollHeight <= textArea.clientHeight)
      if (!fits()) {
        let lower = 0
        let upper = preferred
        for (let iteration = 0; iteration < 18; iteration++) {
          const font = (lower + upper) / 2
          setFont(font)
          if (fits()) lower = font
          else upper = font
        }
        setFont(lower || upper)
      } else {
        setFont(preferred)
      }
    }
    const schedule = () => { if (!disposed && !frame) frame = win.requestAnimationFrame(fit) }
    const resize = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(schedule)
    resize?.observe(card)
    if (viewport && viewport !== card) resize?.observe(viewport)
    if (!resize) win.addEventListener('resize', schedule)
    const mutations = new MutationObserver(schedule)
    mutations.observe(root, { childList: true, subtree: true, characterData: true })
    root.addEventListener('load', schedule, true)
    const fonts = root.ownerDocument.fonts
    void fonts?.ready.then(schedule)
    fonts?.addEventListener('loadingdone', schedule)
    fit()
    return () => {
      disposed = true
      if (frame) win.cancelAnimationFrame(frame)
      resize?.disconnect()
      mutations.disconnect()
      win.removeEventListener('resize', schedule)
      fonts?.removeEventListener('loadingdone', schedule)
      root.style.removeProperty(property)
      root.removeEventListener('load', schedule, true)
      root.style.removeProperty('--card-answer-font-ratio')
      for (const face of root.querySelectorAll<HTMLElement>('.flip-card-face')) {
        face.style.removeProperty(property)
        face.style.removeProperty('--card-answer-font-ratio')
      }
    }
  }, [content, enabled, fontScale, kind])
  return ref
}
