import { materializeDeckDocuments, parseDeckMarkdown } from '@flashcard-genius/core'

const markdown = [
  '# Getting started – Demo deck',
  '## Load and organize',
  '| Guide | Instructions | ⭐ |',
  '| --- | --- | --- |',
  '| Import notes and folders | Right-click a Markdown note or folder in Obsidian and choose **Open in Flashcard Genius**. A folder loads compatible notes in its subfolders. | 1 |',
  '| Drag and drop | Drag one or more Markdown files from the Obsidian File Explorer into the Flashcard Genius view. New decks join the Finder. Expand folders and chapters with their chevrons. | 1 |',
  '| Create a card table | Start a note with an H1 deck title. In a Markdown table, put the question first and the answer in the following column. Optional H2–H6 headings organize chapters. | 2 |',
  '| Ratings and table recognition | Name the final column `⭐` or `*` to enable ratings from 1 to 5. In settings, **Table recognition** can restrict imports to tables with that column. | 2 |',
  '## Browse and study',
  '| Guide | Instructions | Extra | ⭐ |',
  '| --- | --- | --- | --- |',
  '| Library and Study | **Library** shows questions and answers together. **Study** presents each question first and reveals its answer when you click the card. | Click the card again to turn it back. | 1 |',
  '| Keyboard shortcuts | Select a card, then use arrow keys to navigate, **Space** to flip it and **1–5** to change its difficulty. | Shortcuts work inside the Flashcard Genius view. | 2 |',
  '| Flip Cards | Use **Flip Cards** in Study to put the complete answer on the front and the original question on the back. | Multiple answer columns stay together in their original order, as these two sections show. | 1 |',
  '| Hide Revealed | In Study, select **Hide Revealed** to temporarily remove currently revealed cards. Newly revealed cards remain until the next click. | **Reset** restores all cards. | 1 |',
  '## Customize and review',
  '| Guide | Instructions |',
  '| --- | --- |',
  '| Edit a source note | Select a card and click **Edit** to open its Markdown source beside the plugin. The matching table row is highlighted when it can be identified. |',
  '| Card appearance and settings | Use **Card size** to adjust the grid and font size. Plugin settings can show answer-column labels and hide the difficulty column in Reading view or Live Preview. |',
  '| Statistics | Open **Stats** to filter cards by deck or difficulty. Click a card row to open it in Library, or start a Study session with the filtered cards. |',
  '| Markdown in cells | Use **bold**, *italic*, `inline code`, and inline math such as $x^2$. Use `<br>` for line breaks.<br>- Lists can show steps.<br>- Formatting is rendered on cards. |',
].join('\n')

export function createDemoDeck() {
  return materializeDeckDocuments([parseDeckMarkdown(markdown)])
}
