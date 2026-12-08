import type { App } from 'obsidian'
import { TFile } from 'obsidian'
import { describe, expect, it, vi } from 'vitest'
import { parseDeckMarkdown } from '@flashcard-genius/core'
import { persistCardDifficulty } from './starPersistence'

describe('rated table recognition', () => {
  it.each(['Stars', 'Difficulty', 'Rating', 'Schwierigkeit', '★'])('treats %s as an answer header', header => {
    const card = parseDeckMarkdown(`# Deck\n| Q | A | ${header} |\n| --- | --- | --- |\n| Q | A | 3 |`).topics[0].cards[0]
    expect(card).toMatchObject({ answer: 'A\n\n3', difficulty: 0, hasDifficultyColumn: false })
  })

  it('ignores malformed knowledge rows and writes the correct rated cell', async () => {
    const markdown = '# Deck\n```markdown\n## Example\n| Q | A | ⭐ |\n| --- | --- | --- |\n| Example | Ignore | 1 |\n```\n\n| Knowledge | Detail |\n| --- | --- |\n| | ignored |\n\n| Q | A | ⭐ |\n| --- | --- | --- |\n| Question | Answer | 2 |'
    const card = parseDeckMarkdown(markdown, 'deck.md', { onlyRatedTables: true }).topics[0].cards[0]
    const modify = vi.fn()
    const app = { vault: { getAbstractFileByPath: () => new TFile(), cachedRead: async () => markdown, modify } } as unknown as App
    await persistCardDifficulty(app, { ...card, filePath: 'deck.md', cardIndex: 0, onlyRatedTables: true }, markdown, 4)
    expect(modify).toHaveBeenCalledWith(expect.any(TFile), markdown.replace('| Answer | 2 |', '| Answer | 4 |'))
  })

  it('ignores a note containing no rated tables', () => {
    expect(parseDeckMarkdown('| Knowledge | Data |\n| --- | --- |\n| | ignored |', undefined, { onlyRatedTables: true }).topics).toEqual([])
  })
})
