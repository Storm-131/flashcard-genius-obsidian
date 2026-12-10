import { expect, test, type Locator, type Page } from '@playwright/test'

const picture = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100"><rect width="100" height="100" fill="#99D9BD"/></svg>')}`
const tallPicture = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="150" height="600"><rect width="150" height="600" fill="#D9B967"/></svg>')}`
const imageParts = ['**Blauer Drache**', '*Glaucus atlanticus*', 'Zusätzliche Informationen über diese Meeresschnecke.']
const fixtures = [
  { id: 'image', question: `![Image](${picture})`, answer: imageParts.join('\n\n'), answerParts: imageParts.map((content, columnIndex) => ({ content, columnIndex })) },
  { id: 'single', question: `![Single](${picture})`, answer: 'Ein kurzer Name', answerParts: [{ content: 'Ein kurzer Name', columnIndex: 0 }] },
  { id: 'text', question: 'Wahrscheinlichkeitsverteilung im Modell?', answer: 'Die Antwort bleibt lesbar und bei Bedarf scrollbar.' },
  { id: 'extreme', question: 'Dies ist eine extrem lange Frage mit verständlichen Wörtern. '.repeat(100), answer: 'Eine kurze Antwort.' },
  { id: 'mixed', question: `![[${tallPicture}|150]]\n\n**Gold**\n\n$Au$`, answer: 'Ein chemisches Element.' },
  { id: 'gold', question: `![[${tallPicture}|150]]`, answer: '**Gold**\n\n$Au$', answerParts: [{ content: '**Gold**', columnIndex: 0 }, { content: '$Au$', columnIndex: 1 }] },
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

test('fits a mixed prompt by giving the image the height left by text and inline math', async ({ page }) => {
  const question = page.locator('[data-card-id="mixed"] [data-fit-question]').first()
  const image = question.locator('img')
  const assertFit = async () => {
    await expect.poll(() => font(question)).toBeGreaterThanOrEqual(12)
    await expect(image).toBeVisible()
    await expect.poll(() => question.evaluate(node => {
      const viewport = node.closest<HTMLElement>('.card-content-viewport')
      if (viewport) return Math.abs(viewport.clientHeight - node.scrollHeight)
      const card = node.closest<HTMLElement>('.workspace-card')!
      const divider = card.querySelector<HTMLElement>('.question-answer-divider')!
      const { paddingTop, paddingBottom } = getComputedStyle(card)
      const available = (card.clientHeight - parseFloat(paddingTop) - parseFloat(paddingBottom)) / 2 -
        parseFloat(getComputedStyle(divider).marginTop) - divider.offsetHeight / 2
      return Math.abs(Math.floor(available) - node.scrollHeight)
    })).toBeLessThanOrEqual(1)
  }

  for (const mode of ['library', 'study']) {
    if (mode === 'study') await page.getByRole('button', { name: 'Study', exact: true }).click()
    await expect(question.locator('.katex')).toBeVisible()
    for (const count of [6, 2]) {
      await setColumns(page, count)
      await assertFit()
    }
  }
  await page.setViewportSize({ width: 390, height: 844 })
  await assertFit()

  const previousImageHeight = await image.evaluate(node => node.clientHeight)
  await question.locator('.inline-math').evaluate(node => {
    const math = document.createElement('mjx-container')
    math.style.cssText = 'display: inline-block; height: 2em; width: 2em'
    math.textContent = 'Au'
    node.replaceChildren(math)
  })
  await expect.poll(() => image.evaluate(node => node.clientHeight)).toBeLessThan(previousImageHeight)
  await assertFit()
})

test('fits native inline math in an image card answer against the available card height', async ({ page }) => {
  for (const mode of ['library', 'study']) {
    if (mode === 'study') await page.getByRole('button', { name: 'Study', exact: true }).click()
    const card = page.locator('[data-card-id="gold"]')
    if (mode === 'study') await card.press('Space')
    const answer = card.locator('.image-card-answer')
    const preferred = await font(answer)
    await answer.locator('.inline-math').evaluate(node => {
      // CommonHTML glyphs can extend below their inline layout box.
      const math = document.createElement('mjx-container')
      math.style.cssText = 'display: inline-block; height: 0.7em; line-height: 0'
      const glyph = math.appendChild(document.createElement('mjx-c'))
      glyph.style.cssText = 'position: relative; top: 0.8em'
      glyph.textContent = 'Au'
      node.replaceChildren(math)
    })
    const assertFit = async () => {
      await expect(answer.locator('mjx-container')).toBeVisible()
      await expect.poll(() => font(answer)).toBeCloseTo(preferred, 2)
      await expect.poll(() => answer.evaluate(node => {
        const text = node.parentElement!
        const picture = text.parentElement!.querySelector<HTMLElement>('.image-card-picture')!
        return node.scrollHeight <= text.clientHeight && picture.clientHeight > 0
      })).toBe(true)
    }
    await assertFit()
    if (mode === 'study') {
      await page.setViewportSize({ width: 390, height: 844 })
      await assertFit()
    }
  }
})
