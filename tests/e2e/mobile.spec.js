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

for (const sheet of ['half', 'full']) {
  test(`a highlight chosen with the sheet at ${sheet} height shows its story under it, in view`, async ({ page }) => {
    await page.goto('/')
    if (sheet === 'full') await page.getByRole('button', { name: 'Expand' }).click()
    const items = page.locator('.trip-item')
    // an early one first, then the last, so a story closes above the one that opens
    for (const item of [items.first(), items.last()]) {
      await item.locator('.trip').click()
      await expect(page.locator('.card')).toHaveClass(/sheet-half/)
      await expect(item.locator('.trip')).toBeInViewport({ ratio: 1 })
      await expect(item.locator('.trip-summary')).toBeInViewport({ ratio: 1 })
    }
  })
}

test('swiping the bar opens and closes the sheet', async ({ page }) => {
  await page.goto('/')
  const card = page.locator('.card'), grip = page.locator('.grip')
  const short = (await card.boundingBox()).height
  const g = await grip.boundingBox()
  const swipe = async (dy) => {
    await page.mouse.move(g.x + g.width / 2, g.y + g.height / 2)
    await page.mouse.down()
    await page.mouse.move(g.x + g.width / 2, g.y + g.height / 2 + dy, { steps: 8 })
    await page.mouse.up()
  }
  await swipe(-150)
  await expect.poll(async () => (await card.boundingBox()).height).toBeGreaterThan(short * 1.5)
  // the sheet animates its height: wait until it stops before finding the bar again, or a slow
  // machine grabs where the bar was mid-animation and misses it
  let last = -1
  await expect.poll(async () => {
    const y = (await grip.boundingBox()).y
    const still = Math.abs(y - last) < 0.5
    last = y
    return still
  }, { intervals: [100] }).toBe(true)
  g.y = (await grip.boundingBox()).y
  expect(g.y, 'the open sheet keeps its bar on screen').toBeGreaterThanOrEqual(0)
  await swipe(150)
  await expect.poll(async () => (await card.boundingBox()).height).toBeLessThan(short * 1.2)
})

test('the lowered sheet leaves the globe free, keeps its tabs, and a timeline pick raises it to half', async ({ page }) => {
  await page.goto('/')
  const card = page.locator('.card')
  const half = (await card.boundingBox()).height
  const swipeDown = async () => {
    const g = await page.locator('.grip').boundingBox()
    await page.mouse.move(g.x + g.width / 2, g.y + g.height / 2)
    await page.mouse.down()
    await page.mouse.move(g.x + g.width / 2, g.y + g.height / 2 + 150, { steps: 8 })
    return () => page.mouse.up()
  }
  await (await swipeDown())()
  await expect.poll(async () => (await card.boundingBox()).height).toBeLessThan(half * 0.5)
  const peek = (await card.boundingBox()).height
  await expect(page.getByRole('tab', { name: /Resume/ })).toBeInViewport()
  await expect(page.locator('.credit')).toBeInViewport() // the basemap credit stays
  expect((await page.locator('.grip').boundingBox()).height, 'the bar keeps its height').toBeGreaterThan(15)
  // pulling down again, twice, keeps it lowered: no jump open while dragging or after letting go
  for (let i = 0; i < 2; i++) {
    const release = await swipeDown()
    expect((await card.boundingBox()).height).toBeLessThan(peek + 2)
    await release()
    await page.waitForTimeout(400)
    expect((await card.boundingBox()).height).toBeLessThan(peek + 2)
  }
  await page.locator('.lane-bar').first().click()
  await expect.poll(async () => (await card.boundingBox()).height).toBeGreaterThan(half * 0.9)
  await expect(page.locator('.card .entry.sel')).toBeInViewport()
})

test('choosing a project with the sheet full lowers it to half', async ({ page }) => {
  await page.goto('/projects')
  const card = page.locator('.card')
  const half = (await card.boundingBox()).height
  await page.getByRole('button', { name: 'Expand the card' }).click()
  await expect.poll(async () => (await card.boundingBox()).height).toBeGreaterThan(half * 1.5)
  await page.locator('#p-glacier-social .row').click()
  await expect.poll(async () => (await card.boundingBox()).height).toBeLessThan(half * 1.1)
  await expect(page.locator('#p-glacier-social')).toBeInViewport()
})

test('the layers button and the reset button sit in the timeline on phones', async ({ page }) => {
  await page.goto('/')
  const dock = page.locator('.dock')
  await expect(dock.getByRole('button', { name: 'Map layers' })).toBeVisible()
  await expect(dock.getByRole('button', { name: 'Reset the view' })).toBeVisible()
})

test('tabs, map picks and timeline picks leave the sheet at its height', async ({ page }) => {
  await page.goto('/')
  const card = page.locator('.card')
  const short = (await card.boundingBox()).height
  await page.getByRole('tab', { name: /Projects/ }).click()
  await page.getByRole('tab', { name: /Resume/ }).click()
  await page.locator('.lane-bar').first().click()
  await page.waitForTimeout(500)
  expect((await card.boundingBox()).height).toBeLessThan(short * 1.1)
})

test('the layers menu closes when you tap elsewhere', async ({ page }) => {
  await page.goto('/')
  const dock = page.locator('.dock')
  await dock.getByRole('button', { name: 'Map layers' }).click()
  const chip = dock.getByRole('button', { name: 'Travels' })
  await expect(chip).toBeVisible()
  await chip.click() // toggling a layer keeps the menu open
  await expect(chip).toBeVisible()
  await page.getByRole('tab', { name: /Projects/ }).click()
  await expect(chip).toBeHidden()
})
