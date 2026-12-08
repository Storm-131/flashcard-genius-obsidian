import { cardReferenceMarkdown, cardReferenceName } from '../cardLabels'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { AppMode, Card, Category, Deck, DeckTopic } from '../types'
import { InlineMarkdown } from './MarkdownContent'
import type { FallbackMathRenderer } from '../markdownRenderer'

interface Props {
  categories: Category[]
  decks: Deck[]
  cards: Card[]
  topics: DeckTopic[]
  trash: Card[]
  cardOrderByDeck: Record<string, string[]>
  cardCounts: Record<string, number>
  mode: AppMode
  selectedDeckId: string | null
  selectedCardId?: string | null
  selectedStudyTopicId: string | null | undefined
  onSelectDeck: (id: string | null) => void
  selectedFolderId?: string | null
  onSelectFolder?: (id: string) => void
  renderInlineMath?: FallbackMathRenderer
  onSelectTopic: (deckId: string, topicId: string | null) => void
  onSelectCard: (id: string) => void
  onCreateTopic: (deckId: string, name: string) => void
  onRenameTopic: (id: string, name: string) => void
  onMoveTopic: (deckId: string, topicId: string, beforeTopicId: string) => void
  onMoveCard: (cardId: string, topicId: string | null, beforeCardId?: string) => void
  onRestoreCard: (id: string) => void
  onEmptyTrash: () => void
  onAddDeck: () => void
  onDeleteDeck: (id: string) => void
  onDeleteAllDecks: () => void
  importExportPanel?: ReactNode
  isOpen: boolean
  immutable?: boolean
  flushCategoryLabels?: boolean
  onClearDecksFromView?: () => void
}

function IconChevron({ down }: { down: boolean }) {
  return (
    <svg
      width="12"
      height="12"
      viewBox="0 0 12 12"
      fill="none"
      style={{ transform: down ? 'rotate(0deg)' : 'rotate(-90deg)', transition: 'transform 0.2s' }}
    >
      <path d="M2.5 4L6 7.5L9.5 4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

function IconPlus() {
  return (
    <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
      <line x1="6" y1="1" x2="6" y2="11" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      <line x1="1" y1="6" x2="11" y2="6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  )
}

function IconCards() {
  return (
    <svg width="13" height="13" viewBox="0 0 13 13" fill="none">
      <rect x="1" y="1" width="11" height="8" rx="1.5" stroke="currentColor" strokeWidth="1.2" />
      <line x1="1.5" y1="11" x2="11.5" y2="11" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
    </svg>
  )
}

function IconTrash() {
  return (
    <svg width="13" height="13" viewBox="0 0 13 13" fill="none">
      <path d="M2 3.5h9M5 3.5V2h3v1.5M3.5 3.5l.5 7h5l.5-7" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

function IconSearch() {
  return (
    <svg width="13" height="13" viewBox="0 0 13 13" fill="none">
      <circle cx="5.5" cy="5.5" r="3.5" stroke="currentColor" strokeWidth="1.3" />
      <line x1="8.2" y1="8.2" x2="11.5" y2="11.5" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
    </svg>
  )
}


function readStoredSidebarWidth(): number {
  if (typeof window === 'undefined') return 224
  try {
    const storedWidth = Number(window.localStorage.getItem('flashcard-genius.sidebar-width'))
    return Number.isFinite(storedWidth) ? Math.min(420, Math.max(164, storedWidth)) : 224
  } catch {
    return 224
  }
}

export default function Sidebar({
  categories,
  decks,
  cards,
  topics,
  trash,
  cardOrderByDeck,
  cardCounts,
  mode,
  selectedDeckId,
  selectedCardId,
  selectedStudyTopicId,
  onSelectDeck,
  selectedFolderId,
  onSelectFolder,
  renderInlineMath,
  onSelectTopic,
  onSelectCard,
  onCreateTopic,
  onRenameTopic,
  onMoveTopic,
  onMoveCard,
  onRestoreCard,
  onEmptyTrash,
  onAddDeck,
  onDeleteDeck,
  onDeleteAllDecks,
  importExportPanel,
  isOpen,
  immutable = false,
  flushCategoryLabels = false,
  onClearDecksFromView,
}: Props) {
  const [collapsedCats, setCollapsedCats] = useState<Set<string>>(() => new Set(categories.map(category => category.id)))
  const [expandedDeckIds, setExpandedDeckIds] = useState<Set<string>>(new Set())
  const [collapsedTopics, setCollapsedTopics] = useState<Set<string>>(() => new Set(topics.map(topic => topic.id)))
  const [uncategorizedCollapsed, setUncategorizedCollapsed] = useState(true)
  const [sidebarSearch, setSidebarSearch] = useState('')
  const [creatingTopicForDeckId, setCreatingTopicForDeckId] = useState<string | null>(null)
  const [newTopicName, setNewTopicName] = useState('')
  const [editingTopicId, setEditingTopicId] = useState<string | null>(null)
  const [editedTopicName, setEditedTopicName] = useState('')
  const [draggedTopicId, setDraggedTopicId] = useState<string | null>(null)
  const [draggedCardId, setDraggedCardId] = useState<string | null>(null)
  const [trashOpen, setTrashOpen] = useState(false)
  const [dropPreview, setDropPreview] = useState<{ cardId: string; position: 'before' | 'after' } | null>(null)
  const [highlightedTopicId, setHighlightedTopicId] = useState<string | null>(null)
  const [sidebarWidth, setSidebarWidth] = useState(readStoredSidebarWidth)
  const [availableWidth, setAvailableWidth] = useState(() => typeof window === 'undefined' ? 1200 : window.innerWidth)
  const sidebarRef = useRef<HTMLElement>(null)
  const resizingRef = useRef(false)
  const manuallyResizedRef = useRef(false)
  const resizeStartRef = useRef({ x: 0, width: 224 })

  const categoryById = useMemo(() => new Map(categories.map(category => [category.id, category])), [categories])
  const folderPathById = useMemo(() => new Map(categories.map(category => {
    const path = [category.id]
    let parentId = category.parentId
    while (parentId) {
      path.push(parentId)
      parentId = categoryById.get(parentId)?.parentId
    }
    return [category.id, path]
  })), [categories, categoryById])
  const cardsByDeck = useMemo(() => {
    const groups = new Map<string, Card[]>()
    for (const card of cards) {
      const group = groups.get(card.deckId)
      if (group) group.push(card)
      else groups.set(card.deckId, [card])
    }
    return groups
  }, [cards])
  const topicsById = useMemo(() => new Map(topics.map(topic => [topic.id, topic])), [topics])
  const topicPath = (topicId: string) => {
    const path = [topicId]
    let parentId = topicsById.get(topicId)?.parentId
    while (parentId) {
      path.push(parentId)
      parentId = topicsById.get(parentId)?.parentId
    }
    return path
  }

  const finderDecks = useMemo(() => {
    const query = sidebarSearch.toLocaleLowerCase()
    const direct = new Map<string | null, Deck[]>()
    const totals = new Map<string, number>()
    for (const deck of decks) {
      const path = deck.categoryId ? folderPathById.get(deck.categoryId) ?? [] : []
      for (const id of path) totals.set(id, (totals.get(id) ?? 0) + (cardCounts[deck.id] ?? 0))
      if (query && !deck.name.toLocaleLowerCase().includes(query) &&
        !path.some(id => (categoryById.get(id)?.vaultPath ?? '').toLocaleLowerCase().includes(query))) continue
      const group = direct.get(deck.categoryId)
      if (group) group.push(deck)
      else direct.set(deck.categoryId, [deck])
    }
    const visibleFolders = new Set([...direct.keys()].flatMap(id => id ? folderPathById.get(id) ?? [] : []))
    const children = new Map<string | null, Category[]>()
    for (const folder of categories) {
      if (!visibleFolders.has(folder.id) && (query || folder.vaultPath !== undefined)) continue
      const parent = folder.parentId ?? null
      const group = children.get(parent)
      if (group) group.push(folder)
      else children.set(parent, [folder])
    }
    return { direct, totals, children }
  }, [sidebarSearch, categories, categoryById, decks, cardCounts, folderPathById])

  useEffect(() => {
    const card = cards.find(item => item.id === selectedCardId)
    const deck = decks.find(item => item.id === card?.deckId)
    if (!card || !deck) return
    if (deck.categoryId) {
      const path = folderPathById.get(deck.categoryId) ?? [deck.categoryId]
      setCollapsedCats(current => new Set([...current].filter(id => !path.includes(id))))
    }
    else setUncategorizedCollapsed(false)
    setExpandedDeckIds(current => new Set([...current, deck.id]))
    const topicId = card.topicId ?? `${deck.id}:unassigned`
    const path = new Set(topicPath(topicId))
    setCollapsedTopics(current => new Set([...current].filter(id => !path.has(id))))
  }, [selectedCardId, cards, decks, topicsById, folderPathById, mode])

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      const selected = Array.from(sidebarRef.current?.querySelectorAll<HTMLElement>('[data-sidebar-card-id]') ?? [])
        .find(element => element.dataset.sidebarCardId === selectedCardId)
      selected?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' })
    })
    return () => window.cancelAnimationFrame(frame)
  }, [selectedCardId, isOpen, expandedDeckIds, collapsedCats, collapsedTopics, uncategorizedCollapsed])

  const maxSidebarWidth = Math.max(164, Math.floor(availableWidth / 3))
  const automaticSidebarWidth = useMemo(() => {
    let longestLabel = 18
    const measure = (value: string) => { longestLabel = Math.max(longestLabel, value.length) }
    const visibleDecks = new Set<string>()
    for (const [folderId, group] of finderDecks.direct) {
      if (folderId ? folderPathById.get(folderId)?.some(id => collapsedCats.has(id)) : uncategorizedCollapsed) continue
      for (const deck of group) {
        visibleDecks.add(deck.id)
        measure(deck.name)
      }
    }
    for (const topic of topics) {
      if (visibleDecks.has(topic.deckId) && expandedDeckIds.has(topic.deckId)) measure(topic.name)
    }
    for (const deckId of expandedDeckIds) {
      if (!visibleDecks.has(deckId)) continue
      for (const card of cardsByDeck.get(deckId) ?? []) {
        if (longestLabel >= 42) break
        const topicId = card.topicId ?? `${deckId}:unassigned`
        if (!topicPath(topicId).some(id => collapsedTopics.has(id))) measure(cardReferenceName(card))
      }
    }
    return Math.min(maxSidebarWidth, Math.max(164, Math.ceil(84 + Math.min(longestLabel, 42) * 7.2)))
  }, [cardsByDeck, collapsedCats, collapsedTopics, expandedDeckIds, finderDecks, folderPathById, maxSidebarWidth, topics, topicsById, uncategorizedCollapsed])

  useEffect(() => {
    const element = sidebarRef.current
    const parent = element?.parentElement
    if (!parent) return

    const updateAvailableWidth = () => setAvailableWidth(parent.clientWidth || window.innerWidth)
    updateAvailableWidth()
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', updateAvailableWidth)
      return () => window.removeEventListener('resize', updateAvailableWidth)
    }

    const observer = new ResizeObserver(updateAvailableWidth)
    observer.observe(parent)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    if (!manuallyResizedRef.current) setSidebarWidth(automaticSidebarWidth)
  }, [automaticSidebarWidth])

  useEffect(() => {
    const handlePointerMove = (event: PointerEvent) => {
      if (!resizingRef.current) return
      const nextWidth = resizeStartRef.current.width + event.clientX - resizeStartRef.current.x
      setSidebarWidth(Math.min(maxSidebarWidth, Math.max(164, nextWidth)))
    }
    const stopResizing = () => {
      if (!resizingRef.current) return
      resizingRef.current = false
      document.body.classList.remove('flashcard-genius-resizing-sidebar')
    }
    window.addEventListener('pointermove', handlePointerMove)
    window.addEventListener('pointerup', stopResizing)
    return () => {
      window.removeEventListener('pointermove', handlePointerMove)
      window.removeEventListener('pointerup', stopResizing)
      document.body.classList.remove('flashcard-genius-resizing-sidebar')
    }
  }, [maxSidebarWidth])

  useEffect(() => {
    try {
      window.localStorage.setItem('flashcard-genius.sidebar-width', String(sidebarWidth))
    } catch {
      // Persistence is optional when storage is unavailable.
    }
  }, [sidebarWidth])

  const toggleCat = (id: string) => {
    setCollapsedCats(prev => {
      const next = new Set(prev)
      next.has(id) ? next.delete(id) : next.add(id)
      return next
    })
  }

  const toggleDeckQuestions = (id: string) => {
    setExpandedDeckIds(prev => {
      const next = new Set(prev)
      next.has(id) ? next.delete(id) : next.add(id)
      return next
    })
  }

  const toggleTopic = (id: string) => {
    setCollapsedTopics(prev => {
      const next = new Set(prev)
      next.has(id) ? next.delete(id) : next.add(id)
      return next
    })
  }

  const totalCards = Object.values(cardCounts).reduce((a, b) => a + b, 0)

  const collapseAll = () => {
    setCollapsedCats(new Set(categories.map(category => category.id)))
    setExpandedDeckIds(new Set())
    setCollapsedTopics(new Set(topics.map(topic => topic.id)))
    setUncategorizedCollapsed(true)
  }

  const filteredDecks = (categoryId: string | null) => finderDecks.direct.get(categoryId) ?? []

  const resetDragState = () => {
    setDraggedTopicId(null)
    setDraggedCardId(null)
    setDropPreview(null)
    setHighlightedTopicId(null)
  }

  const deckItem = (deck: Deck) => {
    const isSelected = selectedDeckId === deck.id
    const count = cardCounts[deck.id] ?? 0
    const questionsExpanded = expandedDeckIds.has(deck.id)
    const orderIndex = questionsExpanded ? new Map((cardOrderByDeck[deck.id] ?? []).map((id, index) => [id, index])) : null
    const deckCards = orderIndex ? [...cardsByDeck.get(deck.id) ?? []]
      .sort((a, b) => (orderIndex.get(a.id) ?? Number.MAX_SAFE_INTEGER) - (orderIndex.get(b.id) ?? Number.MAX_SAFE_INTEGER)) : []
    const deckTopics = questionsExpanded ? topics.filter(topic => topic.deckId === deck.id) : []
    const cardsByTopic = new Map<string | undefined, Card[]>()
    for (const card of deckCards) {
      const key = card.topicId && topicsById.has(card.topicId) ? card.topicId : undefined
      const group = cardsByTopic.get(key)
      if (group) group.push(card)
      else cardsByTopic.set(key, [card])
    }
    const topicGroups = deckTopics.map(topic => ({ ...topic, cards: cardsByTopic.get(topic.id) ?? [] }))
    const chapterCounts = new Map<string, number>()
    for (const topic of topicGroups) {
      for (const id of topicPath(topic.id)) {
        chapterCounts.set(id, (chapterCounts.get(id) ?? 0) + topic.cards.length)
      }
    }
    const unassignedCards = cardsByTopic.get(undefined) ?? []

    const renderCard = (card: Card, topicId: string | null, nextCardId?: string) => {
      const previewPosition = dropPreview?.cardId === card.id ? dropPreview.position : null
      return (
        <div key={card.id} style={{ position: 'relative' }}>
          {previewPosition && <span style={{ position: 'absolute', left: '2px', right: '2px', [previewPosition === 'before' ? 'top' : 'bottom']: '-1px', height: '2px', background: 'var(--app-accent, #4F46E5)', borderRadius: '2px', pointerEvents: 'none', zIndex: 2 }} />}
          <button
            type="button"
            className={`sidebar-card-preview${selectedCardId === card.id ? " is-card-selected" : ""}`}
            data-sidebar-card-id={card.id}
            aria-current={selectedCardId === card.id ? "true" : undefined}
            draggable={!immutable}
            onDragStart={event => {
              setDraggedCardId(card.id)
              setDraggedTopicId(null)
              event.dataTransfer.effectAllowed = 'move'
            }}
            onDragEnd={resetDragState}
            onDragOver={event => {
              event.preventDefault()
              event.stopPropagation()
              if (!draggedCardId || draggedCardId === card.id) return
              setHighlightedTopicId(null)
              const bounds = event.currentTarget.getBoundingClientRect()
              setDropPreview({ cardId: card.id, position: event.clientY - bounds.top < bounds.height / 2 ? 'before' : 'after' })
            }}
            onDrop={event => {
              event.preventDefault()
              event.stopPropagation()
              if (draggedCardId && draggedCardId !== card.id) {
                const bounds = event.currentTarget.getBoundingClientRect()
                const position = event.clientY - bounds.top < bounds.height / 2 ? 'before' : 'after'
                onMoveCard(draggedCardId, topicId, position === 'before' ? card.id : nextCardId)
              }
              resetDragState()
            }}
            onClick={() => onSelectCard(card.id)}
            title={cardReferenceName(card)}
            onMouseEnter={event => event.currentTarget.classList.add('is-hovered')}
            onMouseLeave={event => event.currentTarget.classList.remove('is-hovered')}
            style={{ width: '100%', border: 'none', color: '#6B6560', cursor: 'grab', padding: '4px 5px 4px 18px', textAlign: 'left', fontFamily: 'inherit', fontSize: 'calc(11px * var(--app-ui-font-scale, 1.125))', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
          >
            <InlineMarkdown content={cardReferenceMarkdown(card)} renderMath={renderInlineMath} />
          </button>
        </div>
      )
    }

    const renderTopic = (topic: typeof topicGroups[number]): ReactNode => {
      const topicCards = topic.cards
      const children = topicGroups.filter(child => child.parentId === topic.id)
      const cardCount = chapterCounts.get(topic.id) ?? 0
      const isTopicCollapsed = collapsedTopics.has(topic.id)
      const isEditing = editingTopicId === topic.id
      return (
        <div
          key={topic.id}
          style={{ marginTop: '2px', borderRadius: '5px', background: highlightedTopicId === topic.id ? 'var(--app-accent-soft, #EEF2FF)' : 'transparent', outline: highlightedTopicId === topic.id ? '1px solid var(--app-accent, #4F46E5)' : 'none', transition: 'background 0.12s, outline 0.12s' }}
          onDragOver={event => {
            event.stopPropagation()
            event.preventDefault()
            if (draggedCardId) setHighlightedTopicId(topic.id)
          }}
          onDrop={event => {
            event.stopPropagation()
            event.preventDefault()
            if (draggedTopicId) onMoveTopic(deck.id, draggedTopicId, topic.id)
            if (draggedCardId) onMoveCard(draggedCardId, topic.id)
            resetDragState()
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center' }}>
            {isEditing ? (
              <input
                autoFocus
                value={editedTopicName}
                onChange={event => setEditedTopicName(event.target.value)}
                onKeyDown={event => {
                  if (event.key === 'Enter') { onRenameTopic(topic.id, editedTopicName); setEditingTopicId(null) }
                  if (event.key === 'Escape') setEditingTopicId(null)
                }}
                onBlur={() => { onRenameTopic(topic.id, editedTopicName); setEditingTopicId(null) }}
                style={{ flex: 1, minWidth: 0, height: '23px', padding: '0 5px', borderRadius: '4px', border: '1px solid #C8C4B8', background: '#F7F6F2', color: '#4A4640', fontSize: 'calc(10.5px * var(--app-ui-font-scale, 1.125))', fontFamily: 'inherit' }}
              />
            ) : (
              <button
                type="button"
                className="subtopic-item"
                draggable={!immutable}
                onDragStart={event => { setDraggedTopicId(topic.id); setDraggedCardId(null); event.dataTransfer.effectAllowed = 'move' }}
                onDragEnd={resetDragState}
                onClick={() => {
                  if (mode === 'study') onSelectTopic(deck.id, topic.id)
                  else toggleTopic(topic.id)
                }}
                aria-expanded={mode === 'study' ? undefined : !isTopicCollapsed}
                style={{ flex: 1, minWidth: 0, display: 'flex', alignItems: 'center', gap: '4px', padding: '4px 4px', border: 'none', background: mode === 'study' && selectedStudyTopicId === topic.id ? 'var(--app-accent-soft, #EEF2FF)' : 'transparent', color: mode === 'study' && selectedStudyTopicId === topic.id ? 'var(--app-accent, #4F46E5)' : '#9B9488', cursor: 'grab', fontSize: 'calc(10.5px * var(--app-ui-font-scale, 1.125))', fontWeight: 600, textAlign: 'left', fontFamily: 'inherit' }}
              >
                {mode !== 'study' && <IconChevron down={!isTopicCollapsed} />}
                <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{topic.name}</span>
                <span className="topic-count">{cardCount}</span>
              </button>
            )}
            {mode === 'study' && <button className="topic-expander" type="button" aria-expanded={!isTopicCollapsed} aria-label={`Toggle chapter ${topic.name}`} onClick={() => toggleTopic(topic.id)}><IconChevron down={!isTopicCollapsed} /></button>}
            {!immutable && <button type="button" onClick={() => { setEditingTopicId(topic.id); setEditedTopicName(topic.name) }} title="Rename subtopic" aria-label={`Rename ${topic.name}`} style={{ width: '22px', height: '22px', border: 'none', background: 'transparent', color: '#9B9488', cursor: 'pointer', padding: 0, fontSize: 'calc(12px * var(--app-ui-font-scale, 1.125))' }}>✎</button>}
          </div>
          {!isTopicCollapsed && topicCards.map((card, index) => renderCard(card, topic.id, topicCards[index + 1]?.id))}
          {!isTopicCollapsed && children.length > 0 && <div className="finder-child-topics">{children.map(renderTopic)}</div>}
        </div>
      )
    }

    return (
      <div key={deck.id} style={{ marginBottom: '2px' }}>
        <div style={{ display: 'flex', alignItems: 'center' }}>
          <button title={deck.name} className={`deck-item${isSelected ? ' is-selected' : ''}`} onClick={() => onSelectDeck(deck.id)} style={{ flex: 1, minWidth: 0, display: 'flex', alignItems: 'center', gap: '8px', padding: '6px 6px 6px 22px', borderRadius: '6px 0 0 6px', border: 'none', cursor: 'pointer', color: isSelected ? '#111110' : '#4A4640', fontSize: 'calc(12.5px * var(--app-ui-font-scale, 1.125))', fontWeight: isSelected ? 500 : 400, textAlign: 'left', transition: 'all 0.13s', fontFamily: 'inherit' }} onMouseEnter={event => event.currentTarget.classList.add('is-hovered')} onMouseLeave={event => event.currentTarget.classList.remove('is-hovered')}>
            <span style={{ width: '7px', height: '7px', borderRadius: '50%', background: deck.color, flexShrink: 0 }} />
            <span title={deck.name} aria-label={deck.name} style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{deck.name}</span>
            <span className="deck-count" style={{ fontSize: 'calc(10.5px * var(--app-ui-font-scale, 1.125))', fontWeight: 500, color: isSelected ? '#6B6560' : '#9B9488', background: isSelected ? 'rgba(0,0,0,0.06)' : '#E3E0D7', borderRadius: '10px', padding: '1px 6px', flexShrink: 0 }}>{count}</span>
          </button>
          <button type="button" onClick={() => toggleDeckQuestions(deck.id)} aria-label={questionsExpanded ? `Collapse questions in ${deck.name}` : `Show questions in ${deck.name}`} title={questionsExpanded ? 'Collapse questions' : 'Show questions'} style={{ width: '26px', height: '28px', border: 'none', borderRadius: '0 6px 6px 0', background: isSelected ? '#D8D4C8' : 'transparent', color: '#6B6560', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 0 }}>
            <IconChevron down={questionsExpanded} />
          </button>
          {!immutable && <button className="sidebar-delete-deck" type="button" onClick={() => onDeleteDeck(deck.id)} aria-label={`Delete ${deck.name}`} title={`Delete ${deck.name}`} style={{ width: '24px', height: '28px', border: 'none', borderRadius: '5px', background: 'transparent', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 0, fontSize: 'calc(13px * var(--app-ui-font-scale, 1.125))' }} onMouseEnter={event => event.currentTarget.classList.add('is-hovered')} onMouseLeave={event => event.currentTarget.classList.remove('is-hovered')}>
            <IconTrash />
          </button>}
        </div>

        {questionsExpanded && (
          <div style={{ padding: '4px 0 6px 28px' }}>
            {topicGroups.filter(topic => !topic.parentId || !deckTopics.some(parent => parent.id === topic.parentId)).map(renderTopic)}
            {(!immutable || unassignedCards.length > 0) && <div onDragOver={event => { event.preventDefault(); if (draggedCardId) setHighlightedTopicId(null) }} onDrop={event => { event.preventDefault(); if (draggedCardId) onMoveCard(draggedCardId, null); resetDragState() }}>
              <button className="subtopic-item" type="button" onClick={() => { if (mode === 'study') onSelectTopic(deck.id, null); toggleTopic(`${deck.id}:unassigned`) }} style={{ width: '100%', display: 'flex', alignItems: 'center', gap: '4px', padding: '4px', border: 'none', background: mode === 'study' && selectedStudyTopicId === null && selectedDeckId === deck.id ? 'var(--app-accent-soft, #EEF2FF)' : 'transparent', color: mode === 'study' && selectedStudyTopicId === null && selectedDeckId === deck.id ? 'var(--app-accent, #4F46E5)' : '#9B9488', cursor: 'pointer', fontSize: 'calc(10.5px * var(--app-ui-font-scale, 1.125))', fontWeight: 600, textAlign: 'left', fontFamily: 'inherit' }}>
                <IconChevron down={!collapsedTopics.has(`${deck.id}:unassigned`)} />
                <span style={{ flex: 1 }}>No subtopic</span>
                <span className="topic-count">{unassignedCards.length}</span>
              </button>
              {!collapsedTopics.has(`${deck.id}:unassigned`) && unassignedCards.map((card, index) => renderCard(card, null, unassignedCards[index + 1]?.id))}
            </div>}

            {!immutable && (creatingTopicForDeckId === deck.id ? (
              <div style={{ display: 'flex', gap: '4px', marginTop: '5px' }}>
                <input autoFocus value={newTopicName} onChange={event => setNewTopicName(event.target.value)} onKeyDown={event => { if (event.key === 'Enter') { onCreateTopic(deck.id, newTopicName); setNewTopicName(''); setCreatingTopicForDeckId(null) }; if (event.key === 'Escape') setCreatingTopicForDeckId(null) }} placeholder="Subtopic name" style={{ minWidth: 0, flex: 1, height: '24px', padding: '0 5px', borderRadius: '4px', border: '1px solid #C8C4B8', background: '#F7F6F2', fontSize: 'calc(10.5px * var(--app-ui-font-scale, 1.125))', fontFamily: 'inherit' }} />
                <button type="button" onClick={() => { onCreateTopic(deck.id, newTopicName); setNewTopicName(''); setCreatingTopicForDeckId(null) }} style={{ border: 'none', borderRadius: '4px', background: '#E3E0D7', color: '#4A4640', cursor: 'pointer', fontSize: 'calc(10.5px * var(--app-ui-font-scale, 1.125))' }}>Add</button>
              </div>
            ) : (
              <button type="button" onClick={() => { setCreatingTopicForDeckId(deck.id); setNewTopicName('') }} style={{ marginTop: '5px', display: 'flex', alignItems: 'center', gap: '4px', border: 'none', background: 'transparent', color: '#6B6560', cursor: 'pointer', fontSize: 'calc(10.5px * var(--app-ui-font-scale, 1.125))', fontFamily: 'inherit', padding: '3px 4px' }}><IconPlus /> Add subtopic</button>
            ))}
          </div>
        )}
      </div>
    )
  }

  if (!isOpen) return null

  const renderFolder = (folder: Category): ReactNode => {
    const collapsed = collapsedCats.has(folder.id)
    const active = selectedFolderId === folder.id
    const selectable = Boolean(folder.vaultPath && onSelectFolder)
    return (
      <div key={folder.id} className="finder-folder">
        <div className="finder-folder-row">
          <button type="button" className={`sidebar-category-button finder-folder-name${active ? ' is-selected' : ''}`}
            title={folder.vaultPath}
            aria-current={active ? 'true' : undefined}
            aria-expanded={selectable ? undefined : !collapsed}
            onClick={() => selectable ? onSelectFolder?.(folder.id) : toggleCat(folder.id)}>
            {!selectable && <IconChevron down={!collapsed} />}
            <span>{folder.name}</span>
            {selectable && <span className="deck-count">{finderDecks.totals.get(folder.id) ?? 0}</span>}
          </button>
          {selectable && <button className="topic-expander" type="button" aria-expanded={!collapsed}
            aria-label={`Toggle folder ${folder.name}`} onClick={() => toggleCat(folder.id)}><IconChevron down={!collapsed} /></button>}
        </div>
        {!collapsed && <div className={selectable ? 'finder-child-folders' : undefined}>
          {(finderDecks.children.get(folder.id) ?? []).map(renderFolder)}
          {filteredDecks(folder.id).map(deckItem)}
        </div>}
      </div>
    )
  }

  return (
    <aside className="sidebar"
      ref={sidebarRef}
      style={{
        width: `${sidebarWidth}px`,
        minWidth: '164px',
        maxWidth: `${maxSidebarWidth}px`,
        flexShrink: 0,
        background: '#EDEBE4',
        borderRight: '1px solid #E2DED4',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'stretch',
        textAlign: 'left',
        overflow: 'hidden',
        position: 'relative',
      }}
    >
      {/* Search */}
      <div style={{ padding: '12px 10px 8px' }}>
        <div style={{ position: 'relative' }}>
          <span className="deck-count"
            style={{
              position: 'absolute',
              left: '9px',
              top: '50%',
              transform: 'translateY(-50%)',
              color: '#9B9488',
              pointerEvents: 'none',
            }}
          >
            <IconSearch />
          </span>
          <input
            className="sidebar-search-input"
            type="text"
            placeholder="Search decks…"
            value={sidebarSearch}
            onChange={e => setSidebarSearch(e.target.value)}
            style={{
              width: '100%',
              height: '30px',
              paddingLeft: '28px',
              paddingRight: '8px',
              borderRadius: '6px',
              background: '#F7F6F2',
              fontSize: 'calc(12px * var(--app-ui-font-scale, 1.125))',
              color: '#111110',
              outline: 'none',
              fontFamily: 'inherit',
              transition: 'border-color 0.15s',
            }}
          />
        </div>
      </div>

      {!immutable && importExportPanel}

      {/* All Decks */}
      <div style={{ padding: '0 10px 4px' }}>
        <button
          className={`deck-item${selectedDeckId === null ? ' is-selected' : ''}`}
          onClick={() => onSelectDeck(null)}
          onMouseEnter={event => event.currentTarget.classList.add('is-hovered')}
          onMouseLeave={event => event.currentTarget.classList.remove('is-hovered')}
          style={{
            width: '100%',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            padding: '6px 10px',
            borderRadius: '6px',
            border: 'none',
            cursor: 'pointer',
            color: selectedDeckId === null ? '#111110' : '#4A4640',
            fontSize: 'calc(12.5px * var(--app-ui-font-scale, 1.125))',
            fontWeight: selectedDeckId === null ? 500 : 400,
            textAlign: 'left',
            transition: 'all 0.13s',
            fontFamily: 'inherit',
          }}
        >
          <IconCards />
          <span style={{ flex: 1 }}>All Decks</span>
          <span
            style={{
              fontSize: 'calc(10.5px * var(--app-ui-font-scale, 1.125))',
              fontWeight: 500,
              color: selectedDeckId === null ? '#6B6560' : '#9B9488',
              background: selectedDeckId === null ? 'rgba(0,0,0,0.06)' : '#E3E0D7',
              borderRadius: '10px',
              padding: '1px 6px',
            }}
          >
            {totalCards}
          </span>
        </button>
      </div>

      <div style={{ padding: '0 10px 7px' }}>
        <button
          type="button"
          onClick={collapseAll}
          title="Collapse all categories, decks, and subtopics"
          style={{ width: '100%', height: '26px', borderRadius: '5px', border: '1px solid #D8D4C8', background: 'transparent', color: '#6B6560', cursor: 'pointer', fontSize: 'calc(10.5px * var(--app-ui-font-scale, 1.125))', fontFamily: 'inherit', textAlign: 'left', padding: '0 10px' }}
        >
          Collapse all
        </button>
      </div>

      {!immutable && <div style={{ padding: '0 10px 7px' }}>
        <button
          type="button"
          disabled={decks.length === 0}
          onClick={onDeleteAllDecks}
          style={{ width: '100%', height: '26px', borderRadius: '5px', border: '1px solid #FCA5A5', background: 'transparent', color: decks.length === 0 ? '#C8C4B8' : '#DC2626', cursor: decks.length === 0 ? 'not-allowed' : 'pointer', fontSize: 'calc(10.5px * var(--app-ui-font-scale, 1.125))', fontFamily: 'inherit' }}
        >
          Delete all decks
        </button>
      </div>}

      {immutable && onClearDecksFromView && <div style={{ padding: '0 10px 7px' }}>
        <button
          type="button"
          disabled={decks.length === 0}
          onClick={onClearDecksFromView}
          title="Remove all loaded decks from this view. Markdown files are not changed."
          style={{ width: '100%', height: '26px', borderRadius: '5px', border: '1px solid #C8C4B8', background: 'transparent', color: decks.length === 0 ? '#C8C4B8' : '#6B6560', cursor: decks.length === 0 ? 'not-allowed' : 'pointer', fontSize: 'calc(10.5px * var(--app-ui-font-scale, 1.125))', fontFamily: 'inherit' }}
        >
          Clear loaded decks
        </button>
      </div>}

      {!immutable && <div style={{ padding: '0 10px 4px' }}>
        <button
          type="button"
          onClick={() => setTrashOpen(open => !open)}
          style={{ width: '100%', display: 'flex', alignItems: 'center', gap: '8px', padding: '6px 10px', borderRadius: '6px', border: 'none', cursor: 'pointer', background: trashOpen ? '#E3E0D7' : 'transparent', color: '#4A4640', fontSize: 'calc(12.5px * var(--app-ui-font-scale, 1.125))', textAlign: 'left', fontFamily: 'inherit' }}
        >
          <IconTrash />
          <span style={{ flex: 1 }}>Trash</span>
          <span style={{ fontSize: 'calc(10.5px * var(--app-ui-font-scale, 1.125))', fontWeight: 500, color: '#9B9488', background: '#E3E0D7', borderRadius: '10px', padding: '1px 6px' }}>{trash.length}</span>
          <IconChevron down={trashOpen} />
        </button>
        {trashOpen && (
          <div style={{ padding: '4px 0 4px 18px' }}>
            {trash.map(card => (
              <button
                key={card.id}
                className="sidebar-trash-card"
                type="button"
                onClick={() => onRestoreCard(card.id)}
                title="Restore to its original position"
                onMouseEnter={event => event.currentTarget.classList.add('is-hovered')}
                onMouseLeave={event => event.currentTarget.classList.remove('is-hovered')}
                style={{ width: '100%', border: 'none', color: '#6B6560', cursor: 'pointer', padding: '4px 5px', textAlign: 'left', fontFamily: 'inherit', fontSize: 'calc(11px * var(--app-ui-font-scale, 1.125))', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
              >
                ↩ {cardReferenceName(card)}
              </button>
            ))}
            {trash.length === 0 && <p style={{ margin: '4px 0', color: '#9B9488', fontSize: 'calc(11px * var(--app-ui-font-scale, 1.125))' }}>Trash is empty</p>}
            <button
              type="button"
              disabled={trash.length === 0}
              onClick={onEmptyTrash}
              style={{ marginTop: '5px', width: '100%', height: '25px', borderRadius: '5px', border: '1px solid #FCA5A5', background: 'transparent', color: trash.length === 0 ? '#C8C4B8' : '#DC2626', cursor: trash.length === 0 ? 'not-allowed' : 'pointer', fontSize: 'calc(10.5px * var(--app-ui-font-scale, 1.125))', fontFamily: 'inherit' }}
            >
              Empty trash
            </button>
          </div>
        )}
      </div>}

      <div
        style={{
          height: '1px',
          background: '#D8D4C8',
          margin: '4px 10px 8px',
        }}
      />

      {/* Deck list */}
      <div style={{ flex: 1, overflowY: 'auto', padding: '0 10px' }}>
        {(finderDecks.children.get(null) ?? []).map(renderFolder)}

        {/* Uncategorized decks */}
        {filteredDecks(null).length > 0 && (
          <div style={{ marginBottom: '4px' }}>
            <button
              type="button"
              onClick={() => setUncategorizedCollapsed(value => !value)}
              style={{
                width: '100%',
                display: 'flex',
                alignItems: 'center',
                gap: '5px',
                padding: flushCategoryLabels ? '5px 0' : '5px 8px',
                border: 'none',
                borderRadius: '5px',
                background: 'transparent',
                fontSize: 'calc(10.5px * var(--app-ui-font-scale, 1.125))',
                fontWeight: 600,
                letterSpacing: '0.06em',
                textTransform: 'uppercase',
                color: '#9B9488',
                cursor: 'pointer',
                textAlign: 'left',
                fontFamily: 'inherit',
              }}
            >
              <IconChevron down={!uncategorizedCollapsed} />
              Other
            </button>
            {!uncategorizedCollapsed && <div style={{ marginTop: '2px' }}>{filteredDecks(null).map(deckItem)}</div>}
          </div>
        )}
      </div>

      {/* Add deck button */}
      {!immutable && <div style={{ padding: '10px', borderTop: '1px solid #D8D4C8' }}>
        <button
          className="sidebar-add-deck"
          onClick={onAddDeck}
          onMouseEnter={event => event.currentTarget.classList.add('is-hovered')}
          onMouseLeave={event => event.currentTarget.classList.remove('is-hovered')}
          style={{
            width: '100%',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '6px',
            padding: '7px',
            borderRadius: '6px',
            fontSize: 'calc(12px * var(--app-ui-font-scale, 1.125))',
            fontWeight: 500,
            cursor: 'pointer',
            transition: 'all 0.15s',
            fontFamily: 'inherit',
          }}
        >
          <IconPlus />
          New Deck
        </button>
      </div>}
      <div
        role="separator"
        aria-label="Resize sidebar"
        aria-orientation="vertical"
        onPointerDown={event => {
          event.preventDefault()
          manuallyResizedRef.current = true
          resizingRef.current = true
          resizeStartRef.current = { x: event.clientX, width: sidebarWidth }
          document.body.classList.add('flashcard-genius-resizing-sidebar')
        }}
        style={{ position: 'absolute', top: 0, right: '-4px', bottom: 0, width: '8px', cursor: 'col-resize', zIndex: 5, touchAction: 'none' }}
      />
    </aside>
  )
}
