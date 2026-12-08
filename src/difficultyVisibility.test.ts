import { Compartment, EditorState } from '@codemirror/state'
import { Decoration, EditorView, WidgetType } from '@codemirror/view'
import { waitFor } from '@testing-library/react'
import type { MarkdownPostProcessor, Plugin } from 'obsidian'
import { editorLivePreviewField } from 'obsidian'
import { describe, expect, it, vi } from 'vitest'
import { registerDifficultyVisibility } from './difficultyVisibility'

vi.mock('obsidian', async () => {
  const { StateField } = await import('@codemirror/state')
  return {
    editorLivePreviewField: StateField.define({ create: () => true, update: value => value }),
    MarkdownRenderChild: class {
      register() {}
    },
  }
})

const rated = '<table><thead><tr><th>Q</th><th>A</th><th>⭐️</th></tr></thead><tbody><tr><td>Question</td><td>Answer</td><td>4</td></tr></tbody></table>'
const selector = '.flashcard-genius-hidden-rating'

describe('difficulty column visibility', () => {
  it('updates rendered notes, preserves ordinary tables and restores cells on unload', () => {
    const settings = { hideReadingDifficulty: true, hideLivePreviewDifficulty: false }
    const plugin = { registerMarkdownPostProcessor: vi.fn(), registerEditorExtension: vi.fn(), register: vi.fn() }
    const refresh = registerDifficultyVisibility(plugin as unknown as Plugin, () => settings)
    const element = document.createElement('div')
    element.innerHTML = rated + rated.replace('⭐️', 'Rating') + rated.replace('⭐️', '<strong>⭐</strong>')
    const processor: MarkdownPostProcessor = plugin.registerMarkdownPostProcessor.mock.calls[0][0]
    processor(element, { addChild: vi.fn(), getSectionInfo: () => null, docId: '', sourcePath: '', frontmatter: null })
    expect(Array.from(element.querySelectorAll(selector), cell => cell.textContent)).toEqual(['⭐️', '4'])
    settings.hideReadingDifficulty = false
    settings.hideLivePreviewDifficulty = true
    refresh()
    expect(element.querySelectorAll(selector)).toHaveLength(0)
    settings.hideReadingDifficulty = true
    refresh()
    expect(element.querySelectorAll(selector)).toHaveLength(2)
    plugin.register.mock.calls[0][0]()
    expect(element.querySelectorAll(selector)).toHaveLength(0)
    expect(element.querySelector('tbody')?.textContent).toBe('QuestionAnswer4')
  })

  it('marks native widgets in Live Preview, leaves Source Mode alone and never changes the document', async () => {
    const settings = { hideReadingDifficulty: false, hideLivePreviewDifficulty: true }
    const plugin = { registerMarkdownPostProcessor: vi.fn(), registerEditorExtension: vi.fn(), register: vi.fn() }
    const refresh = registerDifficultyVisibility(plugin as unknown as Plugin, () => settings)
    const parent = document.createElement('div')
    const markdown = '| Q | A | * |\n| --- | --- | --- |\n| Question | Answer | 4 |'
    class TableWidget extends WidgetType {
      toDOM() {
        const widget = document.createElement('div')
        widget.className = 'cm-table-widget'
        widget.innerHTML = rated.replace('⭐️', '*')
        return widget
      }
    }
    const livePreview = new Compartment()
    const view = new EditorView({
      parent, doc: markdown, extensions: [
        livePreview.of(editorLivePreviewField),
        EditorView.decorations.of(Decoration.set([Decoration.replace({ widget: new TableWidget(), block: true }).range(0, markdown.length)])),
        plugin.registerEditorExtension.mock.calls[0][0],
      ],
    })
    try {
      await waitFor(() => expect(parent.querySelectorAll(selector)).toHaveLength(2))
      settings.hideLivePreviewDifficulty = false
      refresh()
      expect(parent.querySelectorAll(selector)).toHaveLength(0)
      settings.hideLivePreviewDifficulty = true
      refresh()
      view.dispatch({ effects: livePreview.reconfigure([]) })
      expect(parent.querySelectorAll(selector)).toHaveLength(0)
      view.dispatch({ effects: livePreview.reconfigure(editorLivePreviewField) })
      expect(parent.querySelectorAll(selector)).toHaveLength(2)
      expect(view.state.doc.toString()).toBe(markdown)
    } finally {
      const table = parent.querySelector('table')!
      view.destroy()
      expect(table.querySelectorAll(selector)).toHaveLength(0)
    }
  })
})
