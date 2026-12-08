export interface CardAnswerPart {
  content: string
  /** Zero-based position among the answer columns in the source table. */
  columnIndex: number
}

export interface DeckDocumentCard {
  question: string
  answer: string
  difficulty: number
  /** False disables ratings for sources without a final difficulty header. Omitted on older in-memory cards. */
  hasDifficultyColumn?: boolean
  answerParts?: CardAnswerPart[]
  triviaParts?: CardAnswerPart[]
  answerColumnLabels?: string[]
}

export interface DeckDocumentTopic {
  name: string
  level?: number
  cards: DeckDocumentCard[]
}

export interface DeckDocument {
  title: string
  topics: DeckDocumentTopic[]
  sourceFileName?: string
  categoryName?: string
}

export interface ImportedImage {
  path: string
  blob: Blob
}

export interface ImportBundle {
  decks: DeckDocument[]
  images: ImportedImage[]
}

export interface MarkdownSourceFile {
  name: string
  content: string
}

export interface WorkspaceSnapshot {
  markdownFiles: MarkdownSourceFile[]
  images: ImportedImage[]
}
