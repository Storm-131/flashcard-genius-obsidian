import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { materializeDeckDocuments, parseDeckMarkdown } from '@flashcard-genius/core'
import ReadonlyFlashcardApp from './ReadonlyFlashcardApp'

const row = '| German | Latin | Habitat | ⭐ |\n| --- | --- | --- | --- |\n'
const markdown = '# Birds\n## Northern birds\n### Empty sibling\n#### Tits\n' +
  row + '| Great tit | *Parus major* | Woodland | 2 |\n' +
  '###### Other tits\n' + row + '| Blue tit | *Cyanistes caeruleus* | | 4 |\n' +
  '## Southern birds\n' + row + '| Parrot | Psittacidae | Tropical | 3 |'

function openStudy() {
  fireEvent.click(screen.getByRole('button', { name: 'Study', exact: true }))
}

function studyControl<T extends HTMLElement>(name: string, role: string): T {
  if (!screen.queryByRole(role, { name, exact: true })) fireEvent.click(screen.getByRole('button', { name: 'Open study controls' }))
  return screen.getByRole(role, { name, exact: true }) as T
}

describe('Finder chapters and Study sessions', () => {
  it('studies a whole parent chapter and narrows to descendants at skipped heading levels', { timeout: 10_000 }, () => {
    const data = materializeDeckDocuments([parseDeckMarkdown(markdown)])
    const { container } = render(<ReadonlyFlashcardApp {...data} />)
    if (screen.queryByRole('button', { name: 'Expand sidebar' })) fireEvent.click(screen.getByRole('button', { name: 'Expand sidebar' }))
    openStudy()
    const finder = within(container.querySelector<HTMLElement>('.sidebar')!)
    if (!finder.queryByRole('button', { name: /^Birds/ })) fireEvent.click(finder.getByRole('button', { name: 'Other' }))
    const expandDeck = finder.queryByRole('button', { name: 'Show questions in Birds' })
    if (expandDeck) fireEvent.click(expandDeck)
    const lists = () => container.querySelectorAll('.flip-card')
    fireEvent.click(finder.getByRole('button', { name: /^Northern birds/ }))
    expect(lists()).toHaveLength(2)
    fireEvent.click(finder.getByRole('button', { name: 'Toggle chapter Northern birds' }))
    fireEvent.click(finder.getByRole('button', { name: 'Toggle chapter Empty sibling' }))
    fireEvent.click(finder.getByRole('button', { name: 'Toggle chapter Tits' }))
    fireEvent.click(finder.getByRole('button', { name: /^Other tits/ }))
    expect(lists()).toHaveLength(1)
    expect(lists()[0]).toHaveTextContent('Blue tit')
  })

  it('flips all populated columns with labels while keeping the source card and its rating', async () => {
    const data = materializeDeckDocuments([parseDeckMarkdown('# Birds\n' + row + '| Great tit | *Parus major* | Woodland | 2 |')])
    const onPersistDifficulty = vi.fn().mockResolvedValue(undefined)
    const { container } = render(<ReadonlyFlashcardApp {...data} onPersistDifficulty={onPersistDifficulty} showAnswerColumnLabels />)
    openStudy()
    const original = container.querySelector<HTMLElement>('.flip-card')!
    fireEvent.click(original)
    fireEvent.keyDown(original, { key: '5' })
    await waitFor(() => expect(onPersistDifficulty).toHaveBeenCalledWith(data.cards[0], 5))
    fireEvent.click(studyControl('Hide Revealed', 'button'))
    expect(container.querySelector('.flip-card')).toBeNull()
    fireEvent.click(studyControl('Flip Cards', 'button'))
    const reverse = container.querySelector<HTMLElement>('[data-study-direction="reverse"]')!
    expect(reverse.dataset.cardId).toBe(data.cards[0].id)
    expect(reverse.querySelector('.is-flipped')).toBeNull()
    const front = reverse.querySelector('.flip-card-face:not(.flip-card-back)')!
    expect([...front.querySelectorAll('.answer-column-section')].map(section => section.textContent)).toEqual([
      'LatinParus major', 'HabitatWoodland',
    ])
    expect(front.querySelector('em')).toHaveTextContent('Parus major')
    expect(reverse.querySelector('.flip-card-back .card-answer-part')).toHaveTextContent('Great tit')
    fireEvent.click(studyControl('Stars', 'button'))
    for (const fifthStar of within(reverse).getAllByRole('button', { name: 'Set difficulty to 5 out of 5' })) {
      expect(fifthStar).toHaveAttribute('aria-pressed', 'true')
    }
    fireEvent.click(screen.getByRole('button', { name: 'Library', exact: true }))
    expect(container.querySelector('.workspace-card .card-heading')).toHaveTextContent('Great tit')
  })

  it('opens the source deck, folder path, and card from a Stats row', () => {
    const data = materializeDeckDocuments([parseDeckMarkdown(markdown)])
    const path = [{ id: 'notes', name: 'Notes', vaultPath: 'Notes' },
      { id: 'bio', name: 'Biology', parentId: 'notes', vaultPath: 'Notes/Biology' }]
    const decks = data.decks.map(deck => ({ ...deck, categoryId: 'bio' }))
    const { container } = render(<ReadonlyFlashcardApp {...data} categories={path} decks={decks} />)
    fireEvent.click(screen.getByRole('button', { name: 'Stats', exact: true }))
    const row = screen.getByText('Blue tit').closest('tr')!
    fireEvent.keyDown(row, { key: 'Enter' })
    expect(container.querySelector('.workspace-card.is-card-selected')).toHaveTextContent('Blue tit')
    expect(container.querySelector('.sidebar-card-preview.is-card-selected')).toHaveTextContent('Blue tit')
    expect(screen.getByRole('button', { name: 'Toggle folder Notes' })).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByRole('button', { name: 'Toggle folder Biology' })).toHaveAttribute('aria-expanded', 'true')
  })
})
