import { expect, test } from '@playwright/test'

test('Hide Revealed fills the grid after keyboard and mouse reveals', async ({ page }) => {
  const cards = Array.from({ length: 28 }, (_, index) => ({
    id: `session-${index}`, deckId: 'preview', question: `Question ${index}`, answer: `Answer ${index}`, tags: [],
  }))
  await page.route('**/src/previewFixtures.ts', route => route.fulfill({
    contentType: 'application/javascript', body: `export const previewCards = ${JSON.stringify(cards)}`,
  }))
  await page.goto('/')
  await page.setViewportSize({ width: 1440, height: 720 })
  await page.getByRole('button', { name: 'Study', exact: true }).click()
  const hide = page.getByRole('button', { name: 'Hide Revealed', exact: true })

  const prompts = page.locator('.flip-card')
  const first = prompts.nth(1)
  await first.click()
  await expect(prompts).toHaveCount(28)
  const nextRow = page.locator('[data-card-id="session-12"]')
  await nextRow.scrollIntoViewIfNeeded()
  await nextRow.focus()
  await page.keyboard.press('Space')
  await expect(prompts).toHaveCount(28)
  await expect(nextRow).toHaveAttribute('aria-current', 'true')
  if (!await hide.isVisible()) await page.getByRole('button', { name: 'Open study controls' }).click()
  await hide.click()
  await expect(prompts).toHaveCount(26)
  await expect(page.locator('[data-card-id="session-1"], [data-card-id="session-12"]')).toHaveCount(0)
  await expect(page.locator('[data-card-id="session-13"]')).toHaveAttribute('aria-current', 'true')
  expect(await prompts.nth(1).getAttribute('data-card-id')).toBe('session-2')
  await expect(page.getByText(/2 hidden/)).toBeVisible()

})

test('Reverse fits the answer as the question and reveals the original image', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Study', exact: true }).click()
  const toggle = page.getByRole('button', { name: 'Flip Cards', exact: true })
  if (!await toggle.isVisible()) await page.getByRole('button', { name: 'Open study controls' }).click()
  await toggle.click()
  const card = page.locator('[data-card-id="bird-long"]')
  const front = card.locator('.flip-card-face:not(.flip-card-back)')
  await expect(front.locator('.answer-column-section')).toHaveText(['Türkentaube', 'Streptopelia', 'Zusatzinformation'])
  await expect(card).toHaveAttribute('data-card-kind', 'image')
  await expect(front.locator('img')).toHaveCount(0)
  await expect(card.locator('.flip-card-back img')).toHaveCount(1)
  await expect(card.locator('.study-answer-divider')).toHaveCount(1)
  const fonts = await front.locator('.card-answer-part').evaluateAll(nodes => nodes.map(node => parseFloat(getComputedStyle(node).fontSize)))
  expect(fonts).toHaveLength(3)
  expect(fonts[1]).toBeCloseTo(fonts[0] * 0.85, 2)
  expect(fonts[2]).toBeCloseTo(fonts[0] * 0.85, 2)
  await card.press('Space')
  await expect(card.getByRole('img')).toHaveCount(1)

  const pureImage = page.locator('[data-card-id="landscape"] .study-image-question img')
  await expect(pureImage).toHaveCount(0)
  await expect(page.locator('[data-card-id="landscape"] .flip-card-back img')).toHaveCSS('object-fit', 'contain')
  const mixed = page.locator('[data-card-id="long-text"] .study-mixed-question')
  await expect(mixed.locator('img')).toHaveCount(1)
  await expect(mixed).toContainText('Paragraph 30:')
})
