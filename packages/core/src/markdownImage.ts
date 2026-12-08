export const markdownImagePattern = /!\[([^\]]*)\]\(([^)\n]+)\)|!\[\[([^\]\n]+)\]\]/

export function isImageOnlyQuestion(question: string): boolean {
  const content = question.trim()
  return markdownImagePattern.exec(content)?.[0] === content
}
