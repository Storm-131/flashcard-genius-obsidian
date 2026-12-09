import type { App } from 'obsidian'
import { TFile, TFolder } from 'obsidian'
import { describe, expect, it, vi } from 'vitest'
import birdsMarkdown from '../packages/core/src/fixtures/birds.md?raw'
import { loadVaultSelections } from './vaultLoader'
import { createDemoDeck } from './demoDeck'
import { getDroppedMarkdown } from './vaultDrop'
import { findSourceLocation } from './cardSource'
import { persistCardDifficulty } from './starPersistence'

describe('vault Markdown import', () => {
  it('skips unusable notes and keeps source navigation and rating writes aligned after skipped rows', async () => {
    const invalid = Object.assign(new TFile(), { path: 'Broken.md', name: 'Broken.md' })
    const valid = Object.assign(new TFile(), { path: 'Wildlife.md', name: 'Wildlife.md' })
    const markdown = [
      '| Q | A | ⭐️ |', '| --- | --- | --- |', '| First | Answer | 2 |', '| Incomplete | | 4 |',
      'Q | A | ⭐\uFE0E', '--- | --- | ---', 'Second | Answer | 0',
    ].join('\n')
    const modify = vi.fn().mockResolvedValue(undefined)
    const app = {
      vault: {
        getAbstractFileByPath: (path: string) => [invalid, valid].find(file => file.path === path),
        cachedRead: async (file: TFile) => file === valid ? markdown : '| Q | A |\n| --- | --- |\n| Empty answer | |',
        modify,
      },
    } as unknown as App

    const data = await loadVaultSelections(app, [invalid, valid].map(file => ({ path: file.path, kind: 'file' })))
    expect(data.skippedFiles).toEqual([invalid.path])
    expect(data.decks.map(deck => deck.name)).toEqual(['Wildlife'])
    expect(data.cards.map(card => card.question)).toEqual(['First', 'Second'])
    const source = data.cardSources[data.cards[1].id]
    expect(source.cardIndex).toBe(1)
    expect(findSourceLocation(markdown, markdown, source)).toEqual({ line: 6, tableLine: 4 })
    const updated = markdown.replace('Second | Answer | 0', 'Second | Answer | 5')
    await expect(persistCardDifficulty(app, source, markdown, 5)).resolves.toBe(updated)
    expect(modify).toHaveBeenCalledWith(valid, updated)
  })

  it('uses full folder paths and deduplicates overlapping native file and folder drops', async () => {
    const file = (path: string) => Object.assign(new TFile(), { path, name: 'Deck.md', extension: 'md' })
    const folder = (path: string, children: (TFile | TFolder)[]) => Object.assign(new TFolder(), { path, children })
    const a = file('Notes/A/Same/Deck.md')
    const b = file('Notes/B/Same/Deck.md')
    const root = folder('Notes', [folder('Notes/A', [folder('Notes/A/Same', [a])]), folder('Notes/B', [folder('Notes/B/Same', [b])])])
    const app = {
      dragManager: { draggable: { type: 'files', files: [a, a, root, b] } },
      vault: {
        getAbstractFileByPath: (path: string) => [root, a, b].find(entry => entry.path === path) ?? null,
        cachedRead: vi.fn(async () => '# Deck\n| Q | A | ⭐ |\n| --- | --- | --- |\n| One | Answer | 5 |'),
      },
    } as unknown as App
    const drop = getDroppedMarkdown(app)
    expect(drop).toEqual([
      { path: a.path, kind: 'file' },
      { path: root.path, kind: 'folder' },
      { path: b.path, kind: 'file' },
    ])
    const data = await loadVaultSelections(app, drop, true)
    expect(data.decks.map(deck => deck.sourceFileName)).toEqual([a.path, b.path])
    expect(data.categories.filter(category => category.name === 'Same').map(category => category.parentId))
      .toEqual(['vault-folder:Notes/A', 'vault-folder:Notes/B'])
    expect((await loadVaultSelections(app, drop, true, data)).cards).toEqual([])
    expect(app.vault.cachedRead).toHaveBeenCalledTimes(2)
  })

  it('builds the offline demo with the normal parser and no source file', () => {
    const data = createDemoDeck()
    expect(data.decks[0]).toMatchObject({ name: 'Getting started – Demo deck' })
    expect(data.decks[0].sourceFileName).toBeUndefined()
    expect(data.cards).toHaveLength(12)
    expect(data.cards.every(card => !card.question.includes('![') && !card.answer.includes('!['))).toBe(true)
    expect(data.cards.some(card => card.hasDifficultyColumn === false)).toBe(true)
  })
  it('retains rating support per card and source when loading mixed tables', async () => {
    const markdown = '# Mixed\n| Q | A | Notes |\n| --- | --- | --- |\n| One | Answer | 5 |\n\n| Q | A | ⭐ |\n| --- | --- | --- |\n| Two | Answer | 3 |'
    const note = Object.assign(new TFile(), { path: 'Mixed.md', name: 'Mixed.md', basename: 'Mixed', extension: 'md' })
    const app = { vault: { getAbstractFileByPath: () => note, cachedRead: async () => markdown } } as unknown as App
    const loaded = await loadVaultSelections(app, [{ kind: 'file', path: note.path }])
    expect(loaded.cards.map(card => card.hasDifficultyColumn)).toEqual([false, true])
    expect(loaded.cards.map(card => card.answer)).toEqual(['Answer\n\n5', 'Answer'])
    expect(loaded.cards.map(card => loaded.cardSources[card.id].hasDifficultyColumn)).toEqual([false, true])
    expect(loaded.sourceContents[note.path]).toBe(markdown)
  })

  it('imports all birds, resolves image questions and retains the original source for star writes', async () => {
    const note = Object.assign(new TFile(), { path: 'Species/Vögel 🦜.md', name: 'Vögel 🦜.md', basename: 'Vögel 🦜', extension: 'md' })
    const getFirstLinkpathDest = vi.fn((imagePath: string) => Object.assign(new TFile(), { path: `attachments/${imagePath}` }))
    const app = {
      vault: {
        getAbstractFileByPath: () => note,
        cachedRead: async () => birdsMarkdown,
        getResourcePath: (file: TFile) => `app://vault/${file.path}`,
      },
      metadataCache: { getFirstLinkpathDest },
    } as unknown as App
    const loaded = await loadVaultSelections(app, [{ kind: 'file', path: note.path }])
    expect(loaded.skippedFiles).toEqual([])
    expect(loaded.cards).toHaveLength(27)
    expect(loaded.cards[0].question).toBe('![[app://vault/attachments/Kohlmeise.webp|100]]')
    expect(loaded.cards[0].answer).toBe('**Kohlmeise**\n(*Parus major*)')
    expect(loaded.cardSources[loaded.cards[0].id].question).toBe('![[Kohlmeise.webp|100]]')
    expect(loaded.sourceContents[note.path]).toBe(birdsMarkdown)
    expect(getFirstLinkpathDest).toHaveBeenCalledWith('Kohlmeise.webp', note.path)
    expect(getFirstLinkpathDest).not.toHaveBeenCalledWith('Kohlmeise.webp|100', note.path)
  })
})
