import { useLayoutEffect, useRef } from 'react'
import { setCssProps } from '../domStyles'

type FitKind = 'question' | 'image-answer'

const mixedQuestionMinFont = 12
const questionImageHeight = '--question-image-max-height'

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
    const targetSelector = isQuestion ? '[data-fit-question]' : '.card-answer-part'
    const viewport = root.closest<HTMLElement>('.card-content-viewport')
    const textArea = isQuestion ? null : root.closest<HTMLElement>('.image-card-text')
    const card = root.closest<HTMLElement>('.workspace-card, .flip-card') ?? root
    let frame = 0
    let disposed = false
    const win = root.ownerDocument.defaultView ?? window

    const fit = () => {
      frame = 0
      const targets = Array.from(root.querySelectorAll<HTMLElement>(targetSelector))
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
          if (height <= 0 || target.clientWidth <= 0 || !(target.textContent?.trim() || target.querySelector('img, svg, mjx-container, math'))) continue
          face.style.removeProperty(property)
          const preferred = px(win.getComputedStyle(target).fontSize)
          if (preferred <= 0) continue
          const imageCount = target.querySelectorAll('.markdown-image > img').length
          const minFont = imageCount ? Math.min(mixedQuestionMinFont, preferred) : 0
          const availableHeight = Math.floor(height)
          // Keep the surrounding Markdown flow while measuring text and math without image height.
          if (imageCount) setCssProps(target, { [questionImageHeight]: '0px' })
          else target.style.removeProperty(questionImageHeight)
          const setFont = (size: number) => setCssProps(face, { [property]: `${size}px` })
          const fits = () => target.scrollHeight <= availableHeight && target.scrollWidth <= target.clientWidth
          let size = preferred
          if (!fits()) {
            let lower = minFont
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
          if (imageCount) {
            const imageHeight = Math.max(0, availableHeight - target.scrollHeight) / imageCount
            setCssProps(target, { [questionImageHeight]: `${imageHeight}px` })
          }
          // Keep the hierarchy at normal sizes and narrow it as the fitted text gets smaller.
          const ratio = 0.85 + 0.15 * Math.max(0, Math.min(1, (12 - size) / 6))
          setCssProps(face, { '--card-answer-font-ratio': String(ratio) })
        }
        return
      }
      // The image layout's text area grows with the answer up to its CSS limit.
      // Inline math can extend outside its line box, so the current area height
      // is not the available height for fitting.
      const maxTextHeight = textArea ? parseFloat(win.getComputedStyle(textArea).maxBlockSize) : NaN
      const availableHeight = Number.isFinite(maxTextHeight)
        ? Math.round(maxTextHeight)
        : textArea?.clientHeight ?? Infinity
      if (root.clientWidth <= 0 || availableHeight <= 0) return
      root.style.removeProperty('min-block-size')
      root.style.removeProperty(property)
      const preferred = px(win.getComputedStyle(targets[0]).fontSize)
      if (preferred <= 0) return
      const setFont = (font: number) => setCssProps(root, { [property]: `${font}px` })
      const fits = () => root.scrollWidth <= root.clientWidth &&
        root.scrollHeight <= availableHeight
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
      if (Number.isFinite(maxTextHeight) && root.scrollHeight > root.clientHeight) {
        root.style.minBlockSize = `${Math.min(root.scrollHeight, availableHeight)}px`
      }
    }
    const schedule = () => { if (!disposed && !frame) frame = win.requestAnimationFrame(fit) }
    const resize = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(schedule)
    resize?.observe(card)
    if (viewport && viewport !== card) resize?.observe(viewport)
    if (textArea) resize?.observe(root)
    if (isQuestion) {
      for (const target of root.querySelectorAll<HTMLElement>(targetSelector)) {
        const front = target.closest<HTMLElement>('.card-content-viewport')
        if (front) resize?.observe(front)
      }
    }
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
      if (textArea) root.style.removeProperty('min-block-size')
      root.removeEventListener('load', schedule, true)
      root.style.removeProperty('--card-answer-font-ratio')
      if (isQuestion) {
        for (const target of root.querySelectorAll<HTMLElement>(targetSelector)) {
          target.style.removeProperty(questionImageHeight)
        }
      }
      for (const face of root.querySelectorAll<HTMLElement>('.flip-card-face')) {
        face.style.removeProperty(property)
        face.style.removeProperty('--card-answer-font-ratio')
      }
    }
  }, [content, enabled, fontScale, kind])
  return ref
}
