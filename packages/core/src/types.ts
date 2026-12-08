import type { CardAnswerPart } from "./importExportTypes"

export interface Card {
  id: string
  question: string
  answer: string
  answerParts?: CardAnswerPart[]
  triviaParts?: CardAnswerPart[]
  answerColumnLabels?: string[]
  imageAsQuestion?: boolean
  tags: string[]
  topicId?: string
  difficulty?: number
  /** False disables ratings; omission preserves support for older in-memory cards. */
  hasDifficultyColumn?: boolean
  deckId: string
}

export interface Deck {
  id: string
  name: string
  categoryId: string | null
  color: string
  sourceFileName?: string
}

export interface Category {
  id: string
  name: string
  parentId?: string
  vaultPath?: string
}

export interface DeckTopic {
  id: string
  deckId: string
  name: string
  parentId?: string
  level?: number
}

export type AppMode = "edit" | "study" | "stats"

export type ColorScheme = "neutral" | "indigo" | "sky" | "emerald" | "amber" | "rose"

export type SortOrder = "default" | "alphabetical" | "difficulty-asc" | "difficulty-desc" | "newest"
