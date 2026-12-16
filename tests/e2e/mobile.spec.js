import { test, expect } from './test.js'

test('layer chips fold behind one button on phones', async ({ page }) => {
  await page.goto('/')
  const chip = page.getByRole('button', { name: 'Projects', exact: true })
  await expect(chip).toBeHidden()
  await page.getByRole('button', { name: 'Map layers' }).click()
  await expect(chip).toBeVisible()
})

test('the card is a bottom sheet that expands', async ({ page }) => {
  await page.goto('/')
  const card = page.locator('.card')
  const before = (await card.boundingBox()).height
  await page.getByRole('button', { name: 'Expand' }).click()
  await expect.poll(async () => (await card.boundingBox()).height).toBeGreaterThan(before * 1.5)
})

test('selecting a project from the sheet keeps the timeline above the globe', async ({ page }) => {
  await page.goto('/projects')
  await page.locator('#p-glacier-social .row').click()
  await expect(page).toHaveURL(/#glacier-social$/)
  const dock = await page.locator('.dock').boundingBox()
  expect(dock.y).toBeLessThan(120)
})
