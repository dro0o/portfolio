import { test, expect } from './test.js'

test('home shows the card, the globe, the timeline and the layer chips', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('.tab.on')).toHaveText(/About/)
  await expect(page.getByRole('heading', { name: 'Andrew Pittman' })).toBeVisible()
  await expect(page.locator('.maplibregl-canvas')).toBeVisible()
  await expect(page.locator('.lane-name')).toHaveText(['Travel', 'Study', 'Work', 'Certs'])
  await expect(page.locator('.chips:not(.docked) .chip')).toHaveCount(3) // the docked copy is for phones
})

test('tabs change the URL and the panel', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('tab', { name: /Projects/ }).click()
  await expect(page).toHaveURL(/\/projects$/)
  await expect(page.locator('.proj').first()).toBeVisible()
  await page.getByRole('tab', { name: /Resume/ }).click()
  await expect(page).toHaveURL(/\/resume$/)
  await expect(page.getByText('Certifications')).toBeVisible()
  await page.getByRole('tab', { name: /About/ }).click()
  await expect(page).toHaveURL(/\/$/)
})

test('a deep link opens and expands a project', async ({ page }) => {
  await page.goto('/projects#glacier-social')
  await expect(page.locator('#p-glacier-social')).toHaveClass(/open/)
  await expect(page).toHaveTitle(/^Projects · /)
})

test('old /map links land on the selection', async ({ page }) => {
  await page.goto('/map?focus=project:fifa-governance')
  await expect(page).toHaveURL(/#fifa-governance$/)
})

test('clicking a resume entry selects it; hiding Work & Study clears it', async ({ page }) => {
  await page.goto('/resume')
  const entry = page.locator('.role.geo', { hasText: 'Geospatial Software & Data Engineer' })
  await entry.locator('.bullets').click()
  await expect(page).toHaveURL(/#job-quevera/)
  await expect(entry).toHaveClass(/sel/)
  await page.getByRole('button', { name: /work & study/i }).click()
  await expect(page).toHaveURL(/\/resume$/)
  await expect(entry).not.toHaveClass(/sel/)
})

test('layer chips toggle', async ({ page }) => {
  await page.goto('/')
  const chip = page.getByRole('button', { name: 'Travels' })
  await expect(chip).toHaveAttribute('aria-pressed', 'true')
  await chip.click()
  await expect(chip).toHaveAttribute('aria-pressed', 'false')
})

test('play clears the selection and can be paused', async ({ page }) => {
  await page.goto('/projects#glacier-social')
  await page.getByRole('button', { name: 'Play through time' }).click()
  await expect(page).toHaveURL(/\/projects$/)
  await expect(page.getByRole('button', { name: 'Pause' })).toBeVisible()
  await page.getByRole('button', { name: 'Pause' }).click()
  await expect(page.getByRole('button', { name: 'Play through time' })).toBeVisible()
})

test('play rolls a month-by-month window and draws without WebGL errors', async ({ page }) => {
  const errors = []
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
  await page.goto('/')
  await page.getByRole('button', { name: 'Play through time' }).click()
  await expect(page.locator('.range-label')).toHaveText(/^[A-Z][a-z]{2} \d{4} – [A-Z][a-z]{2} \d{4}$/)
  await page.waitForTimeout(1500)
  await page.getByRole('button', { name: 'Pause' }).click()
  expect(errors.filter((e) => /shader|webgl|glsl|deck/i.test(e))).toEqual([])
})

test('dragging across the timeline focuses a range; Show all clears it', async ({ page }) => {
  await page.goto('/')
  const box = await page.locator('.hist').boundingBox()
  await page.mouse.move(box.x + box.width * 0.55, box.y + box.height / 2)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width * 0.75, box.y + box.height / 2, { steps: 6 })
  await page.mouse.up()
  await expect(page.locator('.range-label')).toHaveText(/^[A-Z][a-z]{2} \d{4} – [A-Z][a-z]{2} \d{4}$/) // snapped to months
  await page.getByRole('button', { name: 'Show all' }).click()
  await expect(page.locator('.range-label')).toHaveText('All years')
})

test('the basemap is credited in the card, not on the map', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('.credit')).toContainText('OpenStreetMap contributors')
  await expect(page.locator('.maplibregl-ctrl-attrib')).toHaveCount(0)
})

test('choosing a year clears a selected job and frames that year', async ({ page }) => {
  await page.goto('/resume')
  await page.locator('.role.geo', { hasText: 'Geospatial Software & Data Engineer' }).locator('.bullets').click()
  await expect(page).toHaveURL(/#job-quevera/)
  const box = await page.locator('.hist').boundingBox()
  await page.mouse.click(box.x + box.width * 0.5, box.y + box.height / 2)
  await expect(page).toHaveURL(/\/resume$/)
  await expect(page.locator('.range-label')).toHaveText(/^\d{4}$/)
})

test('a featured trip plays on the globe and Show all ends it', async ({ page }) => {
  await page.goto('/')
  const trip = page.locator('.trip', { hasText: 'Two islands' })
  await trip.click()
  await expect(trip).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('.range-label')).toHaveText('Mar 2023') // the trip's month
  await expect(page.locator('.trip-summary')).toContainText('Haleakal')
  await page.getByRole('button', { name: 'Show all' }).click()
  await expect(trip).toHaveAttribute('aria-pressed', 'false')
})

test('the globe button resets the view to how the page opens', async ({ page }) => {
  await page.goto('/')
  const box = await page.locator('.hist').boundingBox()
  await page.mouse.click(box.x + box.width * 0.5, box.y + box.height / 2)
  await expect(page.locator('.range-label')).toHaveText(/^\d{4}$/)
  await page.getByRole('button', { name: 'Reset the view' }).click()
  await expect(page.locator('.range-label')).toHaveText('All years')
})

test('playing to the end returns to the opening view', async ({ page }) => {
  await page.goto('/')
  const box = await page.locator('.hist').boundingBox()
  await page.mouse.click(box.x + box.width * 0.93, box.y + box.height / 2) // a year near the end
  await expect(page.locator('.range-label')).toHaveText(/^\d{4}$/)
  await page.getByRole('button', { name: 'Play through time' }).click()
  await expect(page.locator('.range-label')).toHaveText('All years', { timeout: 15000 })
  await expect(page.getByRole('button', { name: 'Play through time' })).toBeVisible()
})

test('the orbit button circles the view until the map is taken hold of', async ({ page }) => {
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('/')
  await page.getByRole('button', { name: 'Orbit the view' }).click()
  const stop = page.getByRole('button', { name: 'Stop orbiting' })
  await expect(stop).toHaveAttribute('aria-pressed', 'true')
  await page.waitForTimeout(2000)
  const box = await page.locator('.globe').boundingBox()
  await page.mouse.move(box.x + box.width * 0.6, box.y + box.height * 0.4)
  await page.mouse.down(); await page.mouse.up()
  await expect(page.getByRole('button', { name: 'Orbit the view' })).toHaveAttribute('aria-pressed', 'false')
  expect(errors).toEqual([])
})

test('the map tile worker loads, as JavaScript', async ({ page }) => {
  // MapLibre 6 finds its worker by file address; if the build doesn't ship it, the globe stays black
  const worker = page.waitForResponse((r) => /maplibre-gl-worker/.test(r.url()))
  await page.goto('/')
  const r = await worker
  expect(r.status()).toBe(200)
  expect(r.headers()['content-type']).toMatch(/javascript/)
})

test('the not-found page stands on its own and links back home', async ({ page }) => {
  await page.goto('/404.html')
  await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible()
  await page.getByRole('link', { name: 'Back to the globe' }).click()
  await expect(page.locator('.tab.on')).toHaveText(/About/)
})
