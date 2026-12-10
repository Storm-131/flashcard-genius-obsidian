import { fireEvent, render, screen } from '@testing-library/react'
import { expect, it } from 'vitest'
import ImageCardLayout from './ImageCardLayout'
import type { Card } from '../types'

it('toggles image trivia with a left click and retains the info button', () => {
  const card: Card = {
    id: 'image', deckId: 'deck', tags: [], question: '![[bird.jpg]]', answer: 'Bird',
    triviaParts: [{ content: 'Additional information', columnIndex: 1 }],
  }
  const { container } = render(<ImageCardLayout card={card} content={card.answer} image={card.question} fontScale={1} sourcePath="" />)
  const layout = container.querySelector('.image-card-layout')!
  fireEvent.click(container.querySelector('.image-card-picture')!)
  expect(screen.getByRole('region', { name: 'Trivia' })).toHaveTextContent('Additional information')
  fireEvent.click(container.querySelector('.image-card-picture')!)
  expect(screen.queryByRole('region', { name: 'Trivia' })).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: 'Show trivia' }))
  expect(screen.getByRole('region', { name: 'Trivia' })).toBeVisible()
})

it('keeps the context menu available when a card has no trivia', () => {
  const card: Card = { id: 'image', deckId: 'deck', tags: [], question: '![[bird.jpg]]', answer: 'Bird' }
  const { container } = render(<ImageCardLayout card={card} content={card.answer} image={card.question} fontScale={1} sourcePath="" />)
  expect(fireEvent.contextMenu(container.querySelector('.image-card-layout')!)).toBe(true)
})
