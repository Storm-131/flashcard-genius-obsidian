import { useState } from 'react'
import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import StudyMode from './StudyMode'
import type { Card } from '../types'

const cards: Card[] = ['one', 'two', 'three'].map(id => ({ id, deckId: 'deck', question: id, answer: `answer ${id}`, tags: [], difficulty: 1 }))

function Study() {
  const [selected, setSelected] = useState<string | null>(null)
  return <StudyMode cards={cards} deck={{ id: 'deck', name: 'Deck', categoryId: null, color: '#000' }} decks={[{ id: 'deck', name: 'Deck', categoryId: null, color: '#000' }]} topics={[]} cardOrderByDeck={{ deck: cards.map(card => card.id) }} selectedCardId={selected} onSelectCard={setSelected} onExit={vi.fn()} onDifficultyChange={vi.fn()} showStars={false} onToggleShowStars={vi.fn()} />
}

describe('Hide Revealed', () => {
  it('hides only on request, selects the next card and restores all cards on Reset', () => {
    const { container } = render(<Study />)
    const findControl = (name: string) => {
      if (!screen.queryByRole('button', { name, exact: true })) fireEvent.click(screen.getByRole('button', { name: 'Open study controls' }))
      return screen.getByRole('button', { name, exact: true })
    }
    const card = (id: string) => container.querySelector<HTMLElement>(`[data-card-id="${id}"]`)
    const hide = findControl('Hide Revealed')
    expect(hide).toBeDisabled()
    fireEvent.click(card('one')!)
    fireEvent.keyDown(card('one')!, { key: 'ArrowRight' })
    fireEvent.keyDown(card('two')!, { key: ' ' })
    expect(card('one')).toBeInTheDocument()
    expect(card('two')).toBeInTheDocument()
    expect(findControl('Hide Revealed')).toBeEnabled()
    fireEvent.click(findControl('Hide Revealed'))
    expect(card('one')).toBeNull()
    expect(card('two')).toBeNull()
    expect(card('three')).toHaveAttribute('aria-current', 'true')
    expect(screen.getByText(/2 hidden/)).toBeInTheDocument()
    expect(findControl('Hide Revealed')).toBeDisabled()
    fireEvent.click(findControl('Reset'))
    expect(container.querySelectorAll('[data-card-id]')).toHaveLength(3)
  })
})
