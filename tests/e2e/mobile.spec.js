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

test('tapping About with the sheet open keeps the map working', async ({ page }) => {
  // the open sheet covers most of the screen; the camera math used to break (NaN zoom) there
  const errors = []
  page.on('console', (m) => { if (m.type() === 'error' && /TypeError|Cannot read/.test(m.text())) errors.push(m.text()) })
  await page.goto('/')
  await page.getByRole('tab', { name: /About/ }).click()
  await page.waitForTimeout(500)
  await page.getByRole('tab', { name: /About/ }).click()
  await page.waitForTimeout(2500)
  expect(errors).toEqual([])
})

test('choosing a project with the sheet expanded keeps the map working', async ({ page }) => {
  const errors = []
  page.on('console', (m) => { if (m.type() === 'error' && /TypeError|Cannot read/.test(m.text())) errors.push(m.text()) })
  await page.goto('/projects')
  await page.getByRole('button', { name: 'Expand' }).click()
  await page.locator('#p-glacier-social .row').click()
  await expect(page).toHaveURL(/#glacier-social$/)
  await page.waitForTimeout(2500)
  expect(errors).toEqual([])
})
