const observers = new WeakMap<Document | Element, {
  observer: IntersectionObserver
  jobs: WeakMap<Element, () => void>
}>()

export function whenNearViewport(element: HTMLElement, render: () => void, root: Element | null = null) {
  const doc = element.ownerDocument
  const Observer = doc.defaultView?.IntersectionObserver
  if (!Observer) {
    render()
    return () => {}
  }
  const key = root ?? doc
  let state = observers.get(key)
  if (!state) {
    const jobs = new WeakMap<Element, () => void>()
    const observer = new Observer(entries => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue
        observer.unobserve(entry.target)
        jobs.get(entry.target)?.()
        jobs.delete(entry.target)
      }
    }, { root, rootMargin: '200px 0px' })
    state = { observer, jobs }
    observers.set(key, state)
  }
  const { observer, jobs } = state
  jobs.set(element, render)
  observer.observe(element)
  return () => {
    jobs.delete(element)
    observer.unobserve(element)
  }
}
