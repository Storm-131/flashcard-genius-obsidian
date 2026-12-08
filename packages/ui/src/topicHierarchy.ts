import type { DeckTopic } from './types'

export function topicAncestors(topicId: string, topics: readonly DeckTopic[]): string[] {
  const ancestors: string[] = []
  let parentId = topics.find(topic => topic.id === topicId)?.parentId
  while (parentId && !ancestors.includes(parentId)) {
    ancestors.push(parentId)
    parentId = topics.find(topic => topic.id === parentId)?.parentId
  }
  return ancestors
}
