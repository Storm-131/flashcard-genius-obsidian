import { expect, test, type Locator, type Page } from '@playwright/test'

const picture = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100"><rect width="100" height="100" fill="#99D9BD"/></svg>')}`
const imageParts = ['**Blauer Drache**', '*Glaucus atlanticus*', 'Zusätzliche Informationen über diese Meeresschnecke.']
const fixtures = [
  { id: 'image', question: `![Image](${picture})`, answer: imageParts.join('\n\n'), answerParts: imageParts.map((content, columnIndex) => ({ content, columnIndex })) },
  { id: 'single', question: `![Single](${picture})`, answer: 'Ein kurzer Name', answerParts: [{ content: 'Ein kurzer Name', columnIndex: 0 }] },
  { id: 'text', question: 'Wahrscheinlichkeitsverteilung im Modell?', answer: 'Die Antwort bleibt lesbar und bei Bedarf scrollbar.' },
  { id: 'extreme', question: 'Dies ist eine extrem lange Frage mit verständlichen Wörtern. '.repeat(100), answer: 'Eine kurze Antwort.' },
].map(card => ({ ...card, deckId: 'preview', tags: [], difficulty: 0, hasDifficultyColumn: false }))

const font = (element: Locator) => element.evaluate(node => parseFloat(getComputedStyle(node).fontSize))
async function setColumns(page: Page, count: number) {
  const size = page.getByRole('button', { name: 'Card size', exact: true })
  await size.click()
  await page.getByRole('button', { name: String(count), exact: true }).click()
  await size.click()
}

test.beforeEach(async ({ page }) => {
  await page.route('**/src/previewFixtures.ts', route => route.fulfill({ contentType: 'application/javascript', body: `export const previewCards = ${JSON.stringify(fixtures)}` }))
  await page.goto('/')
  await page.getByRole('button', { name: 'Collapse sidebar', exact: true }).click()
})

test('Library fits all image answer columns above the divider and image', async ({ page }) => {
  const card = page.locator('#workspace-card-image')
  const textArea = card.locator('.image-card-text')
  const answer = card.locator('.image-card-answer')
  const parts = answer.locator('.card-answer-part')
  const divider = card.locator('.study-answer-divider')
  const picture = card.locator('.image-card-picture')

  await expect(parts).toHaveCount(imageParts.length)
  await expect(divider).toHaveCount(1)
  for (const count of [4, 6, 2]) {
    await setColumns(page, count)
    await expect.poll(() => answer.evaluate(node => {
      const area = node.closest('.image-card-text')!
      return node.scrollHeight <= area.clientHeight && node.scrollWidth <= area.clientWidth
    })).toBe(true)

    const textBounds = (await textArea.boundingBox())!
    const dividerBounds = (await divider.boundingBox())!
    const pictureBounds = (await picture.boundingBox())!
    expect(textBounds.y + textBounds.height).toBeLessThanOrEqual(dividerBounds.y + 1)
    expect(dividerBounds.y + dividerBounds.height).toBeLessThanOrEqual(pictureBounds.y + 1)
    expect(pictureBounds.height).toBeGreaterThanOrEqual(textBounds.height - 1)
    expect(await font(parts.nth(1))).toBeCloseTo(await font(parts.first()) * 0.85, 2)
  }

  const single = page.locator('#workspace-card-single')
  await expect(single.locator('.card-answer-part')).toHaveCount(1)
  await expect(single.locator('.study-answer-divider')).toHaveCount(1)
})

test('fits text questions in width and height and derives text and image answer fonts exactly once', async ({ page }, testInfo) => {
  for (const mode of ['library', 'study']) {
    if (mode === 'study') await page.getByRole('button', { name: 'Study', exact: true }).click()
    const card = page.locator('[data-card-id="text"]')
    const question = card.locator('[data-fit-question]').last()
    const answer = card.locator('.card-answer-part').first()
    const divider = card.locator(mode === 'study' ? '.study-answer-divider' : '.question-answer-divider')
    const dividerMargins = await divider.evaluate(node => {
      const style = getComputedStyle(node)
      return [parseFloat(style.marginTop), parseFloat(style.marginBottom)]
    })
    expect(dividerMargins[0]).toBeGreaterThanOrEqual(6)
    expect(dividerMargins[1]).toBeGreaterThanOrEqual(12)
    for (const count of [4, 6, 2]) {
      await setColumns(page, count)
      await expect.poll(() => question.evaluate(node => {
        const face = node.closest<HTMLElement>('.workspace-card, .flip-card-face')!
        const styles = getComputedStyle(face)
        const height = face.clientHeight - parseFloat(styles.paddingTop) - parseFloat(styles.paddingBottom)
        return node.scrollWidth <= node.clientWidth && node.scrollHeight <= height / 2
      })).toBe(true)
      const ratio = await font(answer) / await font(question)
      expect(ratio).toBeGreaterThanOrEqual(0.849)
      expect(ratio).toBeLessThanOrEqual(1)
      await expect(card.getByRole('button', { name: 'Read full question' })).toHaveCount(0)
    }
    await page.getByRole('button', { name: 'Card size', exact: true }).click()
    const slider = page.getByRole('slider', { name: 'Card font size' })
    const before = await font(question)
    await slider.fill('150')
    await expect.poll(() => font(question)).toBeCloseTo(before * 1.5, 2)
    expect(await font(answer)).toBeCloseTo(await font(question) * 0.85, 2)
    await slider.fill('100')
    await page.getByRole('button', { name: 'Card size', exact: true }).click()
    if (mode === 'study') {
      const image = page.locator('.flip-card[data-card-id="image"]')
      await image.click({ position: { x: 5, y: 5 } })
      await expect.poll(() => image.locator('.flip-card-inner').evaluate(node => getComputedStyle(node).transform)).toMatch(/^matrix3d\(-1,/)
      const parts = image.locator('.card-answer-part')
      const imageFonts = await parts.evaluateAll(nodes => nodes.map(node => parseFloat(getComputedStyle(node).fontSize)))
      for (let index = 1; index < imageFonts.length; index++) {
        expect(imageFonts[index]).toBeCloseTo(imageFonts[0] * 0.85, 2)
      }
      await expect(image.locator('.image-card-layout .study-answer-divider')).toHaveCount(1)
    }
    await page.screenshot({ path: testInfo.outputPath(`${mode}-fitting.png`) })
  }
})

test('fits a long question on the card below the former readable minimum', async ({ page }) => {
  const card = page.locator('#workspace-card-extreme')
  const question = card.locator('[data-fit-question]')
  await expect.poll(() => font(question)).toBeLessThan(10)
  await expect(question).toContainText(fixtures[3].question.trim())
  await expect(card.getByRole('button', { name: 'Read full question' })).toHaveCount(0)
  const divider = card.locator('.question-answer-divider')
  expect(await divider.evaluate(node => {
    const card = node.closest('.workspace-card')!.getBoundingClientRect()
    return node.getBoundingClientRect().top <= card.top + card.height / 2 + 1
  })).toBe(true)
})
