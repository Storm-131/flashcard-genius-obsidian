import { materializeDeckDocuments, parseDeckMarkdown } from '@flashcard-genius/core'

const triangle = encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 160"><rect width="240" height="160" rx="14" fill="#ecfdf5"/><path d="M47 125V34L189 125Z" fill="#a7f3d0" stroke="#047857" stroke-width="4"/><path d="M47 108H64V125" fill="none" stroke="#047857" stroke-width="3"/><g fill="#064e3b" font-family="sans-serif" font-size="16"><text x="26" y="85">a</text><text x="109" y="148">b</text><text x="125" y="71">c</text></g></svg>')

const markdown = [
  '# Getting started – Demo deck',
  '## Learn with cards',
  '| Prompt | Answer | ⭐ |',
  '| --- | --- | --- |',
  '| What does a good flashcard ask? | A **specific question** that can be answered from memory. | 1 |',
  '| What is active recall? | Retrieving information from memory before checking the answer. | 2 |',
  '| How can you navigate with the keyboard? | - Use **arrow keys** to move.<br>- Press **Space** to flip the selected card.<br>- Press **1–5** to rate a card that supports ratings. | 2 |',
  '| What does **Hide Revealed** do? | It hides the cards whose answers are currently showing. **Reset** brings them back. | 1 |',
  '### Organize your notes',
  '| Prompt | Answer |',
  '| --- | --- |',
  '| What does a chapter selection include? | Cards in that chapter and its subchapters. |',
  '| How can a note become a deck? | Give it an H1 title, then drag the Markdown file from the Obsidian File Explorer into Flashcard Genius. |',
  '| Why does this card have no rating? | Its table has two columns: a question and an answer. A final **⭐** header enables ratings. |',
  '## Explore card formats',
  '### Math and code',
  '| Prompt | Answer | Example | ⭐ |',
  '| --- | --- | --- | --- |',
  '| What does $p_i$ represent in a probability distribution? | The probability of outcome $i$. | $\\sum_i p_i = 1$ | 3 |',
  '| What does `map` do? | Applies a function to each element and returns a new array. | `[1, 2, 3].map(n => n * 2)` returns `[2, 4, 6]`. | 2 |',
  '| What does **Flip Cards** do? | It puts the complete answer on the front. | These two answer columns become one prompt, in order. | 1 |',
  '| Which formatting works in cells? | Use **bold**, *italic*, `inline code` and inline math such as $x^2$. | Use `<br>` for a line break inside a cell. | 1 |',
  '### Images',
  '| Prompt | Answer | Formula | ⭐ |',
  '| --- | --- | --- | --- |',
  '| ![Right triangle with legs a and b and hypotenuse c](data:image/svg+xml,' + triangle + ') | A **right triangle**. Its longest side, opposite the right angle, is the *hypotenuse*. | $a^2 + b^2 = c^2$ | 2 |',
].join('\n')

export function createDemoDeck() {
  return materializeDeckDocuments([parseDeckMarkdown(markdown)])
}
