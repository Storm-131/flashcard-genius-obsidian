import type { App, TAbstractFile } from "obsidian"
import { TFile, TFolder, normalizePath } from "obsidian"
import {
  materializeDeckDocuments,
  parseDeckMarkdown,
  type DeckDocument,
  type DeckDocumentCard,
  type Category,
  type MaterializedDecks,
} from "@flashcard-genius/core"
import {
  extractMarkdownImages,
  rewriteMarkdownImagePaths,
} from "@flashcard-genius/ui"

export interface VaultSelection {
  path: string
  kind: "file" | "folder"
}

export interface CardSource {
  filePath: string
  cardIndex: number
  question: string
  answer: string
  difficulty: number
  hasDifficultyColumn?: boolean
  onlyRatedTables?: boolean
}

export interface VaultLoadResult extends MaterializedDecks {
  cardSources: Record<string, CardSource>
  sourceContents: Record<string, string>
  sourcePaths: string[]
  skippedFiles: string[]
  sourceLabel: string
}

interface LoadedDocument {
  document: DeckDocument
  originalDocument: DeckDocument
  filePath: string
  content: string
  isImageDeck?: boolean
}

const supportedImageExtensions = new Set([
  "avif",
  "bmp",
  "gif",
  "jpeg",
  "jpg",
  "png",
  "svg",
  "webp",
])

export function createEmptyVaultLoadResult(): VaultLoadResult {
  return {
    categories: [],
    decks: [],
    topics: [],
    cards: [],
    cardOrderByDeck: {},
    cardSources: {},
    sourceContents: {},
    sourcePaths: [],
    skippedFiles: [],
    sourceLabel: "Flashcard Genius",
  }
}

function collectMarkdownFiles(target: TAbstractFile): TFile[] {
  if (target instanceof TFile)
    return target.extension.toLocaleLowerCase() === "md" ? [target] : []
  if (!(target instanceof TFolder)) return []

  return target.children
    .flatMap((child) => collectMarkdownFiles(child))
    .sort((left, right) => left.path.localeCompare(right.path))
}

export function isSupportedVaultImage(file: TFile): boolean {
  return supportedImageExtensions.has(file.extension.toLocaleLowerCase())
}

function collectImageFiles(target: TAbstractFile): TFile[] {
  if (target instanceof TFile)
    return isSupportedVaultImage(target) ? [target] : []
  if (!(target instanceof TFolder)) return []

  return target.children
    .flatMap((child) => collectImageFiles(child))
    .sort((left, right) => left.path.localeCompare(right.path))
}

function parentPath(path: string): string {
  return path.substring(0, path.lastIndexOf("/"))
}

export function withVaultFolders(data: VaultLoadResult, selections: readonly VaultSelection[]): VaultLoadResult {
  const roots = new Set(selections.filter(selection => selection.kind === "folder").map(selection => normalizePath(selection.path).replace(/^\/$/, "")))
  const byPath = new Map<string, Category>()
  const decks = data.decks.map(deck => {
    const path = parentPath(deck.sourceFileName ?? "")
    if (!path) return deck
    const ancestors: string[] = []
    for (let folder = path; folder; folder = parentPath(folder)) ancestors.push(folder)
    let rootIndex = 0
    for (const [index, folder] of ancestors.entries()) if (roots.has(folder)) rootIndex = index
    if (roots.has("")) rootIndex = ancestors.length - 1
    for (const folder of ancestors.slice(0, rootIndex + 1)) {
      if (byPath.has(folder)) continue
      byPath.set(folder, {
        id: `vault-folder:${folder}`,
        name: folder.slice(folder.lastIndexOf("/") + 1),
        vaultPath: folder,
      })
    }
    const categoryId = byPath.get(path)!.id
    return deck.categoryId === categoryId ? deck : { ...deck, categoryId }
  })
  for (const [path, folder] of byPath) {
    for (let parent = parentPath(path); parent; parent = parentPath(parent)) {
      const ancestor = byPath.get(parent)
      if (!ancestor) continue
      folder.parentId = ancestor.id
      break
    }
  }
  const categories = [...byPath.values()].sort((a, b) => a.vaultPath!.localeCompare(b.vaultPath!))
  return { ...data, categories, decks }
}

function resolveImagePath(
  app: App,
  imagePath: string,
  sourcePath: string,
): string | null {
  const withoutTitle = imagePath
    .trim()
    .replace(/^<|>$/g, "")
    .replace(/\s+["'][^"']*["']\s*$/, "")
  if (/^(data:|blob:)/i.test(withoutTitle)) return withoutTitle

  const linkedFile = app.metadataCache.getFirstLinkpathDest(
    withoutTitle,
    sourcePath,
  )
  if (!(linkedFile instanceof TFile)) return null
  return app.vault.getResourcePath(linkedFile)
}

function resolveDocumentImages(
  app: App,
  document: DeckDocument,
  sourcePath: string,
): DeckDocument {
  return {
    ...document,
    topics: document.topics.map((topic) => ({
      ...topic,
      cards: topic.cards.map((card) => {
        const paths = new Map<string, string>()
        for (const image of [
          ...extractMarkdownImages(card.question),
          ...extractMarkdownImages(card.answer),
          ...(card.triviaParts ?? []).flatMap(part => extractMarkdownImages(part.content)),
        ]) {
          const resolvedPath = resolveImagePath(app, image.path, sourcePath)
          if (resolvedPath) paths.set(image.path, resolvedPath)
        }
        return {
          ...card,
          question: rewriteMarkdownImagePaths(card.question, paths),
          answer: rewriteMarkdownImagePaths(card.answer, paths),
          answerParts: card.answerParts?.map((part) => ({
            ...part,
            content: rewriteMarkdownImagePaths(part.content, paths),
          })),
          triviaParts: card.triviaParts?.map(part => ({
            ...part,
            content: rewriteMarkdownImagePaths(part.content, paths),
          })),
        }
      }),
    })),
  }
}

function flattenCards(document: DeckDocument): DeckDocumentCard[] {
  return document.topics.flatMap((topic) => topic.cards)
}

export function resolveVaultSelection(
  app: App,
  selection: VaultSelection,
): TAbstractFile | null {
  const target = app.vault.getAbstractFileByPath(normalizePath(selection.path))
  if (selection.kind === "file" && !(target instanceof TFile)) return null
  if (selection.kind === "folder" && !(target instanceof TFolder)) return null
  return target
}

export async function loadVaultSelections(
  app: App,
  selections: VaultSelection[],
  onlyRatedTables = false,
  existing?: VaultLoadResult,
): Promise<VaultLoadResult> {
  const loadedDocuments: LoadedDocument[] = []
  const skippedFiles: string[] = []
  const sourceContents: Record<string, string> = {}
  const seenMarkdownPaths = new Set<string>()
  const seenImagePaths = new Set<string>()
  const importedMarkdown = new Set(existing?.sourcePaths)
  const importedImageFolders = new Set(existing?.decks
    .map(deck => deck.sourceFileName ?? "")
    .filter(path => path && !/\.md$/i.test(path))
    .map(parentPath))

  for (const selection of selections) {
    const target = resolveVaultSelection(app, selection)
    if (!target) {
      skippedFiles.push(selection.path)
      continue
    }

    let hasMarkdownDeck = false
    for (const file of collectMarkdownFiles(target)) {
      if (importedMarkdown.has(file.path)) {
        hasMarkdownDeck = true
        continue
      }
      if (seenMarkdownPaths.has(file.path)) continue
      seenMarkdownPaths.add(file.path)

      try {
        const content = await app.vault.cachedRead(file)
        const originalDocument = parseDeckMarkdown(content, file.name, { onlyRatedTables })
        if (onlyRatedTables && originalDocument.topics.length === 0) continue
        sourceContents[file.path] = content
        loadedDocuments.push({
          originalDocument,
          document: resolveDocumentImages(
            app,
            {
              ...originalDocument,
              sourceFileName: file.path,
            },
            file.path,
          ),
          filePath: file.path,
          content,
        })
        importedMarkdown.add(file.path)
        hasMarkdownDeck = true
      } catch {
        skippedFiles.push(file.path)
      }
    }

    if (!hasMarkdownDeck) {
      const imageFiles = collectImageFiles(target).filter((file) => {
        if (seenImagePaths.has(file.path) || importedImageFolders.has(parentPath(file.path))) return false
        seenImagePaths.add(file.path)
        return true
      })
      if (imageFiles.length > 0) {
        const imageGroups = new Map<string, TFile[]>()
        for (const file of imageFiles) {
          const path = parentPath(file.path)
          const group = imageGroups.get(path)
          if (group) group.push(file)
          else imageGroups.set(path, [file])
        }

        for (const [path, files] of imageGroups) {
          const imageDeck: DeckDocument = {
            title: path.slice(path.lastIndexOf("/") + 1) || "Images",
            sourceFileName: files[0].path,
            topics: [
              {
                name: "Images",
                cards: files.map((file) => ({
                  question: file.basename,
                  answer: `![${file.basename}](${app.vault.getResourcePath(file)})`,
                  difficulty: 0,
                })),
              },
            ],
          }
          loadedDocuments.push({
            document: imageDeck,
            originalDocument: imageDeck,
            filePath: imageDeck.sourceFileName ?? target.path,
            content: "",
            isImageDeck: true,
          })
        }
      }
    }
  }

  if (loadedDocuments.length === 0) {
    if (selections.length === 0) return createEmptyVaultLoadResult()
    if (existing?.cards.length) return { ...createEmptyVaultLoadResult(), skippedFiles }
    if (onlyRatedTables && skippedFiles.length === 0) return createEmptyVaultLoadResult()
    throw new Error(
      "No valid Flashcard Genius decks were found in the selected files or folders.",
    )
  }

  const materialized = materializeDeckDocuments(
    loadedDocuments.map((item) => item.document),
    existing?.decks.length,
  )
  const cardSources: Record<string, CardSource> = {}
  let materializedCardIndex = 0

  for (const loaded of loadedDocuments) {
    for (const [cardIndex, card] of flattenCards(
      loaded.originalDocument,
    ).entries()) {
      const materializedCard = materialized.cards[materializedCardIndex]
      if (materializedCard) {
        if (loaded.isImageDeck) {
          materializedCard.imageAsQuestion = true
        } else {
          cardSources[materializedCard.id] = {
            filePath: loaded.filePath,
            cardIndex,
            question: card.question,
            answer: card.answer,
            difficulty: card.difficulty,
            hasDifficultyColumn: card.hasDifficultyColumn,
            onlyRatedTables,
          }
        }
      }
      materializedCardIndex += 1
    }
  }

  return withVaultFolders({
    ...materialized,
    cardSources,
    sourceContents,
    sourcePaths: Object.keys(sourceContents),
    skippedFiles,
    sourceLabel:
      loadedDocuments.length === 1
        ? loadedDocuments[0].document.title
        : "Flashcard Genius",
  }, selections)
}

export async function loadVaultSelection(
  app: App,
  selection: VaultSelection,
): Promise<VaultLoadResult> {
  return loadVaultSelections(app, [selection])
}
