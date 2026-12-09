# 🧞‍♂️ Flashcard Genius for Obsidian

Flashcard Genius turns Markdown tables in your Obsidian vault into decks you can browse, study, and review. Your notes remain the source of the cards and their difficulty ratings. The plugin works locally inside Obsidian and is independent of the Obsidian team.

## 🚀 Get started

1. Open **Flashcard Genius** from the Obsidian ribbon.
2. Drag one or more Markdown notes or folders from Obsidian’s File Explorer into the view. You can also right-click a note or folder and choose **Open in Flashcard Genius**, or run **Flashcard Genius: Open current note** from the command palette.
3. Choose a deck, folder, or chapter in the Finder. Use **Library** to browse the cards or **Study** to quiz yourself.

Folder imports search recursively and preserve the populated folder tree in the Finder. Imports add to the current view and skip Markdown decks already loaded from the same vault path. Folders without eligible Markdown decks can also provide image quizzes from local PNG, JPEG, GIF, WebP, SVG, AVIF, or BMP files. These quizzes use the image as the Study prompt and its filename as the answer. They have no Markdown row to edit or rate.

Select a folder or chapter name to include its descendants. Use the chevron to expand a branch independently. Use **Clear loaded decks** to clear the view.

The empty view shows **Getting started – Demo deck** by default. Its 12 English cards walk through the plugin and demonstrate Markdown formatting. Loading your own decks replaces the demo. Demo ratings are kept in memory.

## 📝 Write a deck

![Example Markdown flashcard table](docs/Template.png.png)

An H1 heading supplies the deck title when present. Otherwise, Flashcard Genius uses the file name. Put the question in the first table column, followed by one or more answer columns. Optional H2–H6 headings form nested chapters. Tables belong to the preceding chapter. The Finder shows chapters with cards or with populated descendants.

```markdown
# Marine life

## Reef inhabitants

### Fish

| Image | Common name | Scientific name | Trivia | ⭐ |
| --- | --- | --- | --- | --- |
| ![[Lionfish.jpg]] | **Lionfish** | *Pterois* | Its fan-like pectoral fins can help corner prey.<br>Also see [[Reef ecology]]. | 1 |

### Ecology

| Question | Answer | Trivia |
| --- | --- | --- |
| What is a trophic level? | An organism’s position in a food chain. | Primary producers occupy the first level. |
```

Answer cells follow the original column order and empty cells are skipped. Multiple filled answer cells appear as bullet points on text cards and as separate blocks on image cards. Rows without a question or a regular answer are skipped individually. Cells support Markdown formatting and LaTeX through Obsidian’s renderer. Use `<br>` for line breaks and escape literal pipes as `\|`. The older heading-based format is also supported under **All compatible tables**.

### ⭐ Difficulty and table recognition

A difficulty column is recognised only when the **last header** is `⭐` or `*`. Surrounding whitespace and emoji presentation variants such as `⭐️` are accepted. Values `1`–`5` are ratings, and blank or invalid values count as unrated. Headers such as `Rating` or `Difficulty`, and numbers in answer cells, are ordinary answer data.

Use **Stars** to show rating controls and click a star or press **1–5** on a selected card to rate it. The plugin writes the rating back to the existing final cell in the source note. Cards without a difficulty column are unrated and their ratings cannot be edited.

**Table recognition** defaults to **All compatible tables**. Choose **Only tables with a difficulty column** to load only tables marked with the final rating header.

### 💡 Optional Trivia on image cards

When the first cell consists of a single Markdown or Obsidian image embed, a `Trivia` header anywhere among the answer columns marks supplementary content. Header matching ignores case and surrounding whitespace. Keep at least one populated regular answer column. Empty Trivia cells add no controls. On text cards, a column named `Trivia` remains a regular answer column, as in the Ecology example.

In **Library** and on revealed **Study** cards, click the info icon to replace the image with a theme-coloured Trivia panel. Click the panel to restore the image. Long supplements scroll within the picture area and retain Markdown and LaTeX formatting. Click a question image to enlarge it, or focus it and press Enter or Space. Click anywhere in the enlarged view or press Escape to close it. Trivia stays outside the active question and answer, and the card layout stays fixed when toggling it.

## 🧭 Browse, study, and review

### 📚 Library and source editing

![Flashcard Genius Library showing a deck of cards](docs/Flashcards.png)

Library shows questions and answers together. Select a card in the grid or Finder. The selection is shared with Study. Click **Edit** in either view to open the selected card’s source note beside the plugin. When the original table row can be verified, the editor scrolls to it and highlights it. If the row has changed or is ambiguous, Edit can locate the table or enclosing chapter instead. With no card selected, Edit opens the current deck’s note when it has a single identifiable source. Changes saved in the note refresh the loaded deck.

### 🧠 Study

![Image quiz in Study mode](docs/Image_Quiz.png.png)

Click a card to select it and reveal its answer. On image cards, click outside the image to flip the card. Click the card again or press **Space** on the selected card to turn it back. Use **Flip Cards** to start with all regular answer columns in their original order. Switching direction clears reveals and restores hidden cards. Image cards start with the question image normally and with the regular answer text when flipped. Once revealed, they use the same answer-and-image layout in both directions. Turning a card back or resetting Study closes its Trivia.

**Hide Revealed** removes the currently revealed cards from the grid on demand. **Reset** restores all cards, their fronts, and their original order. Narrow panes offer the same commands in **Open study controls**.

| Key | Action |
| --- | --- |
| **← / →** | Select the previous or next visible card. |
| **↑ / ↓** | Move between grid rows using the current column count. |
| **Space** | Flip the selected card in Study. |
| **1–5** | Rate the selected card when it has a writable difficulty cell. |

The arrow keys and Finder selection leave revealed answers as they are. Shortcuts apply within Flashcard Genius and leave editing fields, dialogs, and card controls to handle their own input.

### 📊 Stats

Use **Stats** to review difficulty counts by deck and filter the card list. **Study filtered cards** starts a session with the filtered set. Click a row, or focus it and press **Enter** or **Space**, to open that card in Library and expand its Finder path.

### 🎨 Layout and appearance

Use **Card size** to adjust the grid, card height, and **Font size**. The grid adapts to narrow panes. Use the theme picker to change colours.

Text questions fit the available space. Where a text question and answer share a card, the question fits within roughly half the usable height and the answer follows a single divider. Long regular content can scroll on the selected card. Scrolling over other cards moves the grid.

Image cards place the regular answers above a single divider and show the original image below it. The first populated answer is emphasized and each additional answer uses 85% of its rendered font size. The text area fits its content up to half of the usable height. The font scales proportionally across answer columns to fit long lines or taller content, and explicit line breaks are preserved. The image uses the remaining space and keeps its aspect ratio.

## ⚙️ Global settings

| Setting | Effect |
| --- | --- |
| **Default flashcard folder** | Loads decks from the chosen vault folder and its subfolders when opening the view. Use **Clear default flashcard folder** to remove the selection. |
| **Table recognition** | Selects all compatible tables or only those with a recognised difficulty column. |
| **Show demo deck when empty** | Shows the built-in guide when no user cards are loaded. On by default. |
| **Show answer column labels** | Shows original headers above regular answer sections, including on flipped prompts. Off by default. |
| **Hide difficulty column in Reading view** | Hides the rating header and cells in rendered notes. Off by default. |
| **Hide difficulty column in Live Preview** | Hides the rating column in native table widgets while they are unfocused. Focusing a table restores the full widget for editing. Off by default. |

Run **Flashcard Genius: Toggle difficulty column visibility** to control both note views together. When either view shows the column, the command hides it in both. The next invocation shows it in both. Source Mode continues to show the raw Markdown table.

## 🛠️ Installation and development

Requires Obsidian 1.7.2 or newer. To build locally, use Node.js 24 or newer:

```bash
npm ci
npm run build
```

Copy `main.js`, `manifest.json`, and `styles.css` from `dist/` to `<your-vault>/.obsidian/plugins/flashcard-genius/`. Reload Obsidian and enable **Flashcard Genius** under **Settings → Community plugins**. You can also use those three files from a published plugin release.

Markdown and local images are read through Obsidian. Settings are stored locally through Obsidian’s plugin data storage. The plugin requires no account and sends no deck data to an external service.

Licensed under the [MIT License](LICENSE). See [third-party notices](THIRD_PARTY_NOTICES.md).
