import { StrictMode, useMemo } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { Component, ItemView, MarkdownRenderer, Notice, TFile, type App, type TAbstractFile, type WorkspaceLeaf } from 'obsidian'
import type { Card, MaterializedDecks } from '@flashcard-genius/core'
import { ImageAssetsProvider, ReadonlyFlashcardApp, type MarkdownRenderContext } from '@flashcard-genius/ui'
import { VaultImageResolver } from './VaultImageResolver'
import { createDemoDeck } from './demoDeck'
import { FinderMath } from './FinderMath'
import { getDroppedMarkdown } from './vaultDrop'
import type { HighlightSourceRow } from './sourceRowHighlight'
import { cancelSourceNavigation, openMarkdownSourceBesidePlugin } from './cardSource'
import { persistCardDifficulty, StarConflictError } from './starPersistence'
import { DEFAULT_SETTINGS, type FlashcardGeniusSettings } from './settings'
import {
  createEmptyVaultLoadResult,
  loadVaultSelections,
  withVaultFolders,
  type VaultLoadResult,
  type VaultSelection,
} from './vaultLoader'

export const FLASHCARD_GENIUS_VIEW_TYPE = 'flashcard-genius-view'

interface ContentProps {
  data: VaultLoadResult
  error: string | null
  loading: boolean
  onPersistDifficulty: (card: Card, difficulty: number) => Promise<void>
  onOpenMarkdownSource: (filePath: string, cardId?: string) => void
  onClearDecksFromView: () => void
  markdownContext: MarkdownRenderContext
  demo: MaterializedDecks | null
  showAnswerColumnLabels: boolean
}

const renderInlineMath = (expression: string) => <FinderMath expression={expression} />
const imageResolver = new VaultImageResolver()

function ViewContent({
  data, error, loading, onPersistDifficulty, onOpenMarkdownSource, onClearDecksFromView,
  markdownContext, demo, showAnswerColumnLabels,
}: ContentProps) {
  const hasVaultDecks = data.cards.length > 0
  const showingDemo = !hasVaultDecks && Boolean(demo) && !loading
  const displayed = showingDemo ? demo! : data
  const { cardSourceKeys, cardSourcePaths } = useMemo(() => ({
    cardSourceKeys: Object.fromEntries(Object.entries(data.cardSources).map(([cardId, source]) => [
      cardId, JSON.stringify([source.filePath, source.cardIndex, source.question]),
    ])),
    cardSourcePaths: Object.fromEntries(Object.entries(data.cardSources).map(([cardId, source]) => [cardId, source.filePath])),
  }), [data.cardSources])
  return (
    <div className="flashcard-genius-host-content">
      {!hasVaultDecks && <div className="flashcard-genius-drop-prompt">
        {loading ? 'Loading flashcards…' : 'Drop Markdown files from the Obsidian File Explorer here'}
        {error && <span role="status">{error}</span>}
      </div>}
      {(hasVaultDecks || showingDemo) && (
        <ImageAssetsProvider resolver={imageResolver}>
          <div className="flashcard-genius-host-app">
            <ReadonlyFlashcardApp
              key={showingDemo ? 'demo' : 'vault'}
              categories={displayed.categories}
              decks={displayed.decks}
              topics={displayed.topics}
              cards={displayed.cards}
              cardOrderByDeck={displayed.cardOrderByDeck}
              onPersistDifficulty={showingDemo ? undefined : onPersistDifficulty}
              onOpenMarkdownSource={showingDemo ? undefined : onOpenMarkdownSource}
              cardSourceKeys={cardSourceKeys}
              cardSourcePaths={cardSourcePaths}
              showAnswerColumnLabels={showAnswerColumnLabels}
              renderInlineMath={renderInlineMath}
              markdownContext={markdownContext}
              onClearDecksFromView={hasVaultDecks ? onClearDecksFromView : undefined}
              onImageDeckActionBlocked={action => {
                new Notice(action === 'edit'
                  ? 'Edit is not available for image decks.'
                  : 'Stars are not available for image decks.')
              }}
              sidebarCollapseBreakpoint={1024}
            />
          </div>
        </ImageAssetsProvider>
      )}
    </div>
  )
}

export class FlashcardGeniusView extends ItemView {
  private reactRoot: Root | null = null
  private selections: VaultSelection[] = []
  private data: VaultLoadResult = createEmptyVaultLoadResult()
  private error: string | null = null
  private loading = false
  private initialized = false
  private modifyTimers = new Map<string, number>()
  private ownWriteTimers = new Map<string, number>()
  private ownWritePaths = new Set<string>()
  private loadQueue: Promise<void> = Promise.resolve()
  private demoDeck?: MaterializedDecks
  private readonly markdownContext: MarkdownRenderContext

  constructor(
    leaf: WorkspaceLeaf,
    private readonly obsidianApp: App,
    private readonly settings: () => FlashcardGeniusSettings = () => DEFAULT_SETTINGS,
    private readonly highlightSourceRow?: HighlightSourceRow,
  ) {
    super(leaf)
    this.markdownContext = {
      app: obsidianApp,
      component: this,
      createComponent: () => new Component(),
      render: (app, markdown, element, sourcePath, component) => MarkdownRenderer.render(app, markdown, element, sourcePath, component),
    }
  }

  getViewType(): string {
    return FLASHCARD_GENIUS_VIEW_TYPE
  }

  getDisplayText(): string {
    return this.data.sourceLabel ? `Flashcard Genius: ${this.data.sourceLabel}` : 'Flashcard Genius'
  }

  getIcon(): string {
    return 'brain-circuit'
  }

  async onOpen(): Promise<void> {
    this.contentEl.empty()
    this.contentEl.addClass('flashcard-genius-obsidian-host')
    const clearDrop = () => this.contentEl.classList.remove('is-markdown-drop-target')
    const acceptDrag = (event: DragEvent) => {
      if (!getDroppedMarkdown(this.obsidianApp).length) return
      event.preventDefault()
      event.stopPropagation()
      if (event.dataTransfer) event.dataTransfer.dropEffect = 'link'
      this.contentEl.classList.add('is-markdown-drop-target')
    }
    this.registerDomEvent(this.contentEl, 'dragenter', acceptDrag, true)
    this.registerDomEvent(this.contentEl, 'dragover', acceptDrag, true)
    this.registerDomEvent(this.contentEl, 'dragleave', event => {
      if (!(event.relatedTarget instanceof Node) || !this.contentEl.contains(event.relatedTarget)) clearDrop()
    })
    this.registerDomEvent(this.contentEl.ownerDocument, 'dragend', clearDrop)
    this.registerDomEvent(this.contentEl, 'drop', event => {
      clearDrop()
      const selections = getDroppedMarkdown(this.obsidianApp, event.dataTransfer)
      if (!selections.length) return
      event.preventDefault()
      event.stopPropagation()
      void this.appendSelections(selections)
    }, true)
    this.registerEvent(this.obsidianApp.vault.on('modify', file => {
      if (file instanceof TFile) this.handleVaultModify(file)
    }))
    this.registerEvent(this.obsidianApp.vault.on('rename', (file, oldPath) => { void this.handleVaultRename(file, oldPath) }))
    this.registerEvent(this.obsidianApp.vault.on('delete', file => { void this.handleVaultDelete(file) }))
    this.reactRoot = createRoot(this.contentEl)
    this.render()
  }

  async onClose(): Promise<void> {
    cancelSourceNavigation(this.leaf)
    for (const timer of this.modifyTimers.values()) window.clearTimeout(timer)
    for (const timer of this.ownWriteTimers.values()) window.clearTimeout(timer)
    this.modifyTimers.clear()
    this.ownWriteTimers.clear()
    this.ownWritePaths.clear()
    this.reactRoot?.unmount()
    this.reactRoot = null
  }

  hasInitializedContent(): boolean {
    return this.initialized
  }

  async refreshSettings(reload: boolean): Promise<void> {
    if (reload && this.initialized && this.selections.length) await this.enqueueLoad(() => this.reloadSelections())
    else this.render()
  }

  async showEmpty(): Promise<void> {
    await this.replaceSelections([])
  }

  async openSelection(selection: VaultSelection): Promise<void> {
    await this.replaceSelections([selection])
  }

  async appendSelection(selection: VaultSelection): Promise<void> {
    await this.appendSelections([selection])
  }

  private enqueueLoad(load: () => Promise<void>): Promise<void> {
    const next = this.loadQueue.then(load)
    this.loadQueue = next.catch(() => {})
    return next
  }

  private async appendSelections(selections: VaultSelection[]): Promise<void> {
    await this.enqueueLoad(async () => {
      const loadedNotes = new Set(this.data.sourcePaths)
      const added = this.uniqueSelections(selections).filter(selection => selection.kind === 'folder' || !loadedNotes.has(selection.path))
      if (!added.length) return

      this.initialized = true
      this.loading = true
      this.error = null
      this.render()
      try {
        const loaded = await loadVaultSelections(this.obsidianApp, added, this.settings().onlyRatedTables, this.data)
        this.selections = this.uniqueSelections([...this.selections, ...added])
        const decks = [...this.data.decks, ...loaded.decks]
        this.data = withVaultFolders({
          ...this.data,
          decks,
          topics: [...this.data.topics, ...loaded.topics],
          cards: [...this.data.cards, ...loaded.cards],
          cardOrderByDeck: { ...this.data.cardOrderByDeck, ...loaded.cardOrderByDeck },
          cardSources: { ...this.data.cardSources, ...loaded.cardSources },
          sourceContents: { ...this.data.sourceContents, ...loaded.sourceContents },
          sourcePaths: [...this.data.sourcePaths, ...loaded.sourcePaths],
          skippedFiles: [...new Set([...this.data.skippedFiles, ...loaded.skippedFiles])],
          sourceLabel: decks.length === 1 ? decks[0].name : 'Flashcard Genius',
        }, this.selections)
        if (!loaded.cards.length && added.some(selection => selection.kind === 'file' && !this.data.sourcePaths.includes(selection.path))) {
          new Notice('No compatible flashcards were found in the added notes.')
        }
      } catch (error) {
        this.error = error instanceof Error ? error.message : 'The flashcards could not be loaded.'
        if (this.data.cards.length) new Notice(this.error)
      } finally {
        this.loading = false
        this.render()
        this.app.workspace.requestSaveLayout()
      }
    })
  }

  async replaceSelections(selections: VaultSelection[]): Promise<void> {
    await this.enqueueLoad(async () => {
      this.selections = this.uniqueSelections(selections)
      this.initialized = true
      await this.reloadSelections()
    })
  }

  getState(): Record<string, unknown> {
    return this.selections.length > 0 ? { selections: this.selections } : {}
  }

  async setState(state: Record<string, unknown>): Promise<void> {
    const rawSelections: unknown[] = Array.isArray(state.selections)
      ? state.selections
      : state.selection ? [state.selection] : []
    const selections = rawSelections.filter((selection): selection is VaultSelection => (
      selection !== null
      && typeof selection === 'object'
      && 'path' in selection
      && typeof selection.path === 'string'
      && 'kind' in selection
      && (selection.kind === 'file' || selection.kind === 'folder')
    ))

    if (selections.length > 0) await this.replaceSelections(selections)
  }

  private async persistDifficulty(card: Card, difficulty: number): Promise<void> {
    const source = this.data.cardSources[card.id]
    if (!source) {
      throw new Error('This card has no writable Markdown source.')
    }

    const expectedContent = this.data.sourceContents[source.filePath]
    if (expectedContent === undefined) {
      throw new Error('The source Markdown file is no longer loaded.')
    }

    try {
      this.markOwnWrite(source.filePath)
      const updatedContent = await persistCardDifficulty(this.obsidianApp, source, expectedContent, difficulty)
      this.data.sourceContents[source.filePath] = updatedContent
      this.data.cardSources[card.id] = { ...source, difficulty }
      this.data.cards = this.data.cards.map(item => item.id === card.id ? { ...item, difficulty } : item)
    } catch (error) {
      const message = error instanceof Error ? error.message : 'The star rating could not be saved.'
      new Notice(message)
      if (error instanceof StarConflictError) await this.enqueueLoad(() => this.reloadSelections())
      throw error
    }
  }

  private markOwnWrite(path: string): void {
    this.ownWritePaths.add(path)
    const previousTimer = this.ownWriteTimers.get(path)
    if (previousTimer) window.clearTimeout(previousTimer)
    const timer = window.setTimeout(() => {
      this.ownWritePaths.delete(path)
      this.ownWriteTimers.delete(path)
    }, 1000)
    this.ownWriteTimers.set(path, timer)
  }

  private handleVaultModify(file: TFile): void {
    if (file.extension.toLocaleLowerCase() !== 'md' || !this.data.sourcePaths.includes(file.path)) return
    if (this.ownWritePaths.has(file.path)) return

    const previousTimer = this.modifyTimers.get(file.path)
    if (previousTimer) window.clearTimeout(previousTimer)
    const timer = window.setTimeout(() => {
      this.modifyTimers.delete(file.path)
      void this.refreshDeck(file.path)
    }, 250)
    this.modifyTimers.set(file.path, timer)
  }

  private async handleVaultRename(file: TAbstractFile, oldPath: string): Promise<void> {
    const affectedPaths = this.data.sourcePaths.filter(path => path === oldPath || path.startsWith(`${oldPath}/`))
    if (affectedPaths.length === 0) return

    const newPathForOldPath = (path: string) => `${file.path}${path.slice(oldPath.length)}`
    this.selections = this.selections.map(selection => (
      selection.path === oldPath || selection.path.startsWith(`${oldPath}/`)
        ? { ...selection, path: `${file.path}${selection.path.slice(oldPath.length)}` }
      : selection
    ))
    for (const affectedPath of affectedPaths) {
      await this.refreshDeck(affectedPath, newPathForOldPath(affectedPath))
    }
  }

  private async handleVaultDelete(file: TAbstractFile): Promise<void> {
    const affectedPaths = this.data.sourcePaths.filter(path => path === file.path || path.startsWith(`${file.path}/`))
    if (affectedPaths.length === 0) return

    this.selections = this.selections.filter(selection => selection.path !== file.path)
    this.removeDecks(affectedPaths)
    new Notice(`${affectedPaths.length} deck${affectedPaths.length === 1 ? '' : 's'} removed because the source was deleted.`)
  }

  private async refreshDeck(oldPath: string, newPath = oldPath): Promise<void> {
    if (oldPath !== newPath && !this.data.sourcePaths.includes(oldPath)) return
    if (oldPath === newPath && !this.data.sourcePaths.includes(oldPath)) return

    try {
      const refreshed = await loadVaultSelections(this.obsidianApp, [{ path: newPath, kind: 'file' }], this.settings().onlyRatedTables)
      this.mergeDeck(oldPath, newPath, refreshed)
      this.error = null
      this.render()
    } catch (error) {
      const message = error instanceof Error ? error.message : 'The changed deck could not be reloaded.'
      this.error = message
      new Notice(message)
      this.render()
    }
  }

  private mergeDeck(oldPath: string, newPath: string, refreshed: VaultLoadResult): void {
    const oldDeck = this.data.decks.find(deck => deck.sourceFileName === oldPath)
    const oldDeckId = oldDeck?.id
    const refreshedDeck = refreshed.decks[0]
    if (!refreshedDeck) {
      this.removeDecks([oldPath])
      return
    }

    const keptDecks = oldDeckId ? this.data.decks.filter(deck => deck.id !== oldDeckId) : this.data.decks
    const keptTopics = oldDeckId ? this.data.topics.filter(topic => topic.deckId !== oldDeckId) : this.data.topics
    const keptCards = oldDeckId ? this.data.cards.filter(card => card.deckId !== oldDeckId) : this.data.cards
    const keptOrders = oldDeckId
      ? Object.fromEntries(Object.entries(this.data.cardOrderByDeck).filter(([deckId]) => deckId !== oldDeckId))
      : this.data.cardOrderByDeck
    const refreshedTopics = refreshed.topics.map(topic => ({
      ...topic,
      deckId: oldDeckId ?? topic.deckId,
    }))
    const refreshedCards = refreshed.cards.map(card => ({
      ...card,
      deckId: oldDeckId ?? card.deckId,
    }))
    const refreshedOrder = refreshed.cardOrderByDeck[refreshedDeck.id] ?? []
    const deck = {
      ...refreshedDeck,
      id: oldDeckId ?? refreshedDeck.id,
      color: oldDeck?.color ?? refreshedDeck.color,
      sourceFileName: newPath,
    }
    const refreshedSourceEntries = Object.entries(refreshed.cardSources)
    const keptSourceEntries = Object.entries(this.data.cardSources).filter(([, source]) => source.filePath !== oldPath && source.filePath !== newPath)
    const keptContents = Object.fromEntries(Object.entries(this.data.sourceContents).filter(([path]) => path !== oldPath && path !== newPath))
    const keptPaths = this.data.sourcePaths.filter(path => path !== oldPath && path !== newPath)

    this.data = withVaultFolders({
      ...this.data,
      decks: [...keptDecks, deck],
      topics: [...keptTopics, ...refreshedTopics],
      cards: [...keptCards, ...refreshedCards],
      cardOrderByDeck: { ...keptOrders, [deck.id]: refreshedOrder },
      cardSources: Object.fromEntries([...keptSourceEntries, ...refreshedSourceEntries]),
      sourceContents: { ...keptContents, ...refreshed.sourceContents },
      sourcePaths: [...keptPaths, newPath],
      skippedFiles: this.data.skippedFiles.filter(path => path !== oldPath && path !== newPath),
    }, this.selections)
  }

  private removeDecks(paths: string[]): void {
    const pathSet = new Set(paths)
    const removedDeckIds = new Set(this.data.decks.filter(deck => deck.sourceFileName && pathSet.has(deck.sourceFileName)).map(deck => deck.id))
    if (removedDeckIds.size === 0) return

    this.data = withVaultFolders({
      ...this.data,
      decks: this.data.decks.filter(deck => !removedDeckIds.has(deck.id)),
      topics: this.data.topics.filter(topic => !removedDeckIds.has(topic.deckId)),
      cards: this.data.cards.filter(card => !removedDeckIds.has(card.deckId)),
      cardOrderByDeck: Object.fromEntries(Object.entries(this.data.cardOrderByDeck).filter(([deckId]) => !removedDeckIds.has(deckId))),
      cardSources: Object.fromEntries(Object.entries(this.data.cardSources).filter(([, source]) => !pathSet.has(source.filePath))),
      sourceContents: Object.fromEntries(Object.entries(this.data.sourceContents).filter(([path]) => !pathSet.has(path))),
      sourcePaths: this.data.sourcePaths.filter(path => !pathSet.has(path)),
    }, this.selections)
    this.render()
  }

  private async openMarkdownSource(filePath: string, cardId?: string): Promise<void> {
    try {
      await openMarkdownSourceBesidePlugin(this.obsidianApp, this.leaf, filePath, cardId ? this.data.cardSources[cardId] : undefined, this.data.sourceContents[filePath], this.highlightSourceRow)
    } catch (error) {
      new Notice(error instanceof Error ? error.message : 'The Markdown source could not be opened.')
    }
  }

  private async reloadSelections(): Promise<void> {
    this.loading = true
    this.error = null
    this.render()

    try {
      this.data = await loadVaultSelections(this.obsidianApp, this.selections, this.settings().onlyRatedTables)
    } catch (error) {
      this.data = createEmptyVaultLoadResult()
      this.error = error instanceof Error ? error.message : 'The flashcards could not be loaded.'
    } finally {
      this.loading = false
      this.render()
      this.app.workspace.requestSaveLayout()
    }
  }

  private uniqueSelections(selections: VaultSelection[]): VaultSelection[] {
    const seen = new Set<string>()
    return selections.filter(selection => {
      const key = `${selection.kind}:${selection.path}`
      if (seen.has(key)) return false
      seen.add(key)
      return true
    })
  }

  private render(): void {
    this.reactRoot?.render(
      <StrictMode>
        <ViewContent
          data={this.data}
          error={this.error}
          loading={this.loading}
          onPersistDifficulty={(card, difficulty) => this.persistDifficulty(card, difficulty)}
          onOpenMarkdownSource={(filePath, cardId) => { void this.openMarkdownSource(filePath, cardId) }}
          onClearDecksFromView={() => { void this.showEmpty() }}
          markdownContext={this.markdownContext}
          demo={this.settings().showDemoDeck && !this.data.cards.length && !this.loading ? this.demoDeck ??= createDemoDeck() : null}
          showAnswerColumnLabels={this.settings().showAnswerColumnLabels}
        />
      </StrictMode>,
    )
  }
}
