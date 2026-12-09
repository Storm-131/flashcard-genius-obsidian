export const markdownImagePattern = /!\[([^\]]*)\]\(([^)\n]+)\)|!\[\[([^\]\n]+)\]\]/

export function isImageOnlyQuestion(question: string): boolean {
  let content = question.trim()
  for (;;) {
    const wrapper = ['**', '__', '~~', '==', '*', '_'].find(
      marker => content.startsWith(marker) && content.endsWith(marker) && content.length > marker.length * 2,
    )
    if (!wrapper) break
    content = content.slice(wrapper.length, -wrapper.length).trim()
  }
  return markdownImagePattern.exec(content)?.[0] === content
}
