import { expect, test, type Page } from '@playwright/test'

interface TestMap {
  loaded(): boolean; isMoving(): boolean; getZoom(): number
  jumpTo(options: object): void
  project(at: [number, number]): { x: number; y: number }
  queryRenderedFeatures(options: object): Array<{ properties: Record<string, unknown>; geometry: { coordinates: [number, number] } }>
}
declare global { interface Window { atlasMap: TestMap } }

const settle = async (page: Page) => {
  await page.waitForTimeout(150)
  await page.waitForFunction(() => window.atlasMap?.loaded() && !window.atlasMap.isMoving(), null, { timeout: 30_000 })
}
const onMap = (page: Page) => page.evaluate(() =>
  window.atlasMap.queryRenderedFeatures({ layers: ['clusters', 'pins', 'pins-far'] }).map((f) => ({ n: Number(f.properties.point_count ?? 1), at: f.geometry.coordinates })))
const clickMap = async (page: Page, at: [number, number]) => {
  const { x, y } = await page.evaluate((p) => window.atlasMap.project(p), at)
  const box = (await page.getByTestId('map').boundingBox())!
  await page.mouse.click(box.x + x, box.y + y)
}

/** On a phone an open street is a page of its own. */
const leaveStreet = async (page: Page) => {
  const back = page.getByRole('button', { name: 'All streets' })
  if (await back.isVisible()) await back.click()
}

let outside: string[]
let problems: string[]
test.beforeEach(async ({ page }) => {
  outside = []
  problems = []
  await page.emulateMedia({ reducedMotion: 'reduce' })
  // The street tiles answer, but are empty.
  await page.route(/^https?:\/\/(?!127\.0\.0\.1)/, (route) => {
    const url = route.request().url()
    outside.push(url)
    const headers = { 'access-control-allow-origin': '*' }
    if (url === 'https://tiles.openfreemap.org/planet') return route.fulfill({ headers, json: { tiles: ['https://tiles.openfreemap.org/x/{z}/{x}/{y}.pbf'], maxzoom: 14, attribution: 'OpenStreetMap' } })
    return url.startsWith('https://tiles.openfreemap.org/x/') ? route.fulfill({ status: 204, headers }) : route.abort()
  })
  page.on('console', (m) => { if (m.type() === 'error') problems.push(m.text()) })
  page.on('pageerror', (e) => problems.push(e.message))
  await page.goto('/')
  await settle(page)
})
test.afterEach(() => { expect(problems).toEqual([]) })

test('starts without contacting anyone', async ({ page }) => {
  await expect(page.getByTestId('shown')).toHaveText(/^1,?\d{3} places, \d\d streets$/)
  await page.getByRole('button', { name: 'Cities', exact: true }).click()
  await expect(page.getByTestId('shown')).toHaveText(/^1,?\d{3} places in \d{3} cities$/)
  expect(outside).toEqual([])
})

test('a street opens with its walk, and the walk can be saved', async ({ page }) => {
  await page.locator('ul.rows > li > button').first().click()
  await settle(page)
  await expect(page.locator('main')).toContainText('Suggested order')
  await expect.poll(() => page.evaluate(() => window.atlasMap.queryRenderedFeatures({ layers: ['area-line'] }).length)).toBeGreaterThan(0)
  const saved = page.waitForEvent('download')
  await page.getByRole('button', { name: /Save the stops/ }).click()
  expect((await saved).suggestedFilename()).toMatch(/\.gpx$/)
  // The stops in the list are the numbers on the map.
  await expect.poll(() => page.evaluate(() => window.atlasMap.queryRenderedFeatures({ layers: ['fixed'] }).length)).toBeGreaterThan(1)
  await leaveStreet(page)
  // The same lens in the other views.
  await page.getByRole('button', { name: 'White space' }).click()
  await expect(page.getByTestId('gaps')).toContainText(/streets? without/)
  await page.getByRole('button', { name: 'Cities', exact: true }).click()
  await expect(page.getByTestId('gaps')).toContainText(/cit(y|ies) without/)
})

test('a street is found by its name without accents, and its link opens it again', async ({ page }) => {
  await page.goto('about:blank')
  await page.goto('/')
  await settle(page)
  const search = page.getByRole('searchbox')
  await search.fill('rue du rhone')
  await expect(page.getByTestId('shown')).toHaveText('3 places, 1 street')
  await page.locator('ul.rows > li > button').first().click()
  await settle(page)
  const link = page.url()
  expect(link).toContain('street=')
  await leaveStreet(page)
  await search.fill('ginza')
  await expect(page.locator('ul.rows')).not.toContainText('Rhône')
  await settle(page)
  expect(await page.evaluate(() => window.atlasMap.queryRenderedFeatures({ layers: ['area-line'] }).length)).toBe(0)
  await page.goto('about:blank')
  await page.goto(link)
  await settle(page)
  await expect(page.locator('main')).toContainText('Suggested order')
  await expect(page.locator('.stops')).toContainText('Omega')
})

test('a brand filter changes list and map together', async ({ page }) => {
  await page.locator('.bars button').nth(1).click()
  await settle(page)
  const total = Number((await page.getByTestId('shown').innerText()).split(' ')[0])
  expect(total).toBeLessThan(400)
  await page.getByLabel('Country').selectOption('Switzerland')
  await settle(page)
  await expect.poll(async () => (await onMap(page)).reduce((sum, f) => sum + f.n, 0))
    .toBe(Number((await page.getByTestId('shown').innerText()).split(' ')[0]))
})

test('a cluster opens step by step down to one place', async ({ page }) => {
  await page.evaluate(() => window.atlasMap.jumpTo({ center: [8.54, 47.37], zoom: 9 }))
  await settle(page)
  for (let step = 0; step < 14 && !(await page.getByTestId('sheet').isVisible()); step += 1) {
    const features = await onMap(page)
    const { width, height } = (await page.getByTestId('map').boundingBox())!
    const spots = await page.evaluate((all) => all.map((f) => window.atlasMap.project(f.at)), features)
    const middle = features.map((f, i) => ({ f, d: Math.hypot(spots[i].x - width / 2, spots[i].y - height / 2) })).sort((a, b) => a.d - b.d)[0].f
    await clickMap(page, middle.at)
    await settle(page)
  }
  const sheet = page.getByTestId('sheet')
  await expect(sheet).toBeVisible()
  if (await sheet.getByText('at one address').isVisible()) await sheet.getByRole('listitem').first().getByRole('button').click()
  await expect(sheet).toContainText('Position')
})

test('white space: ranking, its test, then a site', async ({ page }) => {
  await page.getByRole('button', { name: 'White space' }).click()
  await expect(page.getByTestId('ranking-test')).toContainText('the order cannot tell them apart')
  await page.getByRole('button', { name: 'Cities', exact: true }).click()
  await expect(page.getByTestId('ranking-test')).toContainText('A coin toss')
  const before = await page.getByTestId('gaps').innerText()
  await page.getByLabel('Highlight').selectOption({ index: 1 })
  await expect(page.getByTestId('gaps')).not.toHaveText(before)
  await page.locator('ol.rows > li > button').first().click()
  await page.getByRole('button', { name: 'Try a site here' }).click()
  await expect(page.getByTestId('sites')).toBeVisible()
  await settle(page)
})

test('overlap: a pair of brands lists the cities they share', async ({ page }) => {
  await page.getByRole('button', { name: 'Overlap' }).click()
  const pair = page.getByRole('grid').locator('button:not([aria-pressed=true])').last()
  const names = (await pair.getAttribute('aria-label'))!.split(':')[0]
  await pair.click()
  await expect(page.getByTestId('pair')).toContainText(names)
})

test('a site is placed on the map and the radius changes the count', async ({ page }) => {
  await page.getByRole('button', { name: 'New site' }).click()
  await page.evaluate(() => window.atlasMap.jumpTo({ center: [2.33, 48.87], zoom: 10 }))
  await settle(page)
  await page.getByRole('button', { name: 'Place a site' }).click()
  await clickMap(page, [2.33, 48.87])
  const cell = page.getByTestId('sites').locator('tbody td').first()
  await page.getByLabel('Radius').selectOption('1')
  const near = Number(await cell.innerText())
  await page.getByLabel('Radius').selectOption('25')
  expect(Number(await cell.innerText())).toBeGreaterThan(near)
})

test('keyboard alone: a place, a pair of brands and a new site', async ({ page }) => {
  await page.locator('ul.rows > li > button').first().press('Enter')
  await page.locator('.places button').first().press('Enter')
  await expect(page.getByTestId('sheet')).toContainText('Position')
  await leaveStreet(page)
  await page.getByRole('button', { name: 'Overlap' }).press('Enter')
  const matrix = page.getByRole('grid')
  await expect(matrix.locator('button[tabindex="0"]')).toHaveCount(1)
  await matrix.locator('button[tabindex="0"]').focus()
  const before = await page.getByTestId('pair').innerText()
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Enter')
  await expect(page.getByTestId('pair')).not.toHaveText(before)
  await page.getByRole('button', { name: 'New site' }).press('Enter')
  await page.getByRole('button', { name: 'Place a site' }).press('Enter')
  await page.locator('canvas').focus()
  await page.keyboard.press('Enter')
  await expect(page.getByTestId('sites')).toContainText('Site 1')
  await page.getByRole('button', { name: 'About' }).press('Enter')
  await expect(page.locator('dialog')).toHaveCount(1)
  await page.mouse.click(4, 4)
  await expect(page.locator('dialog')).toHaveCount(0)
})

test('without WebGL2 a simple map takes over and every view still works', async ({ page }) => {
  await page.addInitScript(() => {
    const real = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, kind: string, ...rest: unknown[]) {
      return /webgl/.test(kind) ? null : (real as (...all: unknown[]) => unknown).call(this, kind, ...rest)
    } as typeof real
  })
  await page.goto('/case-study.html')
  await page.locator('[data-step=relief]').evaluate((el) => scrollTo(0, scrollY + el.getBoundingClientRect().top - innerHeight / 2))
  await expect(page.getByText('a darker cell stands for a taller one')).toBeVisible()
  await page.goto('about:blank')
  await page.goto('/')
  const map = page.getByTestId('flat-map')
  await expect(map).toBeVisible()
  await expect(page.locator('.legend')).toContainText('Simple map')
  const picture = () => page.locator('canvas').evaluate((c: HTMLCanvasElement) => c.toDataURL())
  // The land and its borders are drawn, not just the places on an empty sea.
  const share = (colour: string) => page.locator('canvas').evaluate((c: HTMLCanvasElement, wanted) => {
    if (!c.width || !c.height) return 0
    const { data } = c.getContext('2d')!.getImageData(0, 0, c.width, c.height)
    let hits = 0
    for (let i = 0; i < data.length; i += 4) if (`${data[i]},${data[i + 1]},${data[i + 2]}` === wanted) hits += 1
    return hits / (data.length / 4)
  }, colour)
  await expect.poll(() => share('240,242,245')).toBeGreaterThan(0.1)
  expect(await share('188,205,228')).toBeGreaterThan(0.1)
  let before = await picture()
  await page.locator('ul.rows > li > button').first().click()
  await expect.poll(picture).not.toBe(before)
  before = await picture()
  await map.getByRole('button', { name: 'Zoom out' }).click()
  await expect.poll(picture).not.toBe(before)
  await page.locator('.places button').first().click()
  await expect(page.getByTestId('sheet')).toContainText('Position')
  await page.getByRole('button', { name: 'Close', exact: true }).click()
  // The chosen place is in the middle of the map, so a click there finds it or its group.
  // On a phone the map is small and places cluster; zoom in to part them first.
  for (let i = 0; i < 6; i += 1) await map.getByRole('button', { name: 'Zoom in' }).click()
  const box = (await map.boundingBox())!
  for (let i = 0; i < 8 && !(await page.getByTestId('sheet').isVisible()); i += 1) await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
  await expect(page.getByTestId('sheet')).toBeVisible()
  await page.getByRole('button', { name: 'Close', exact: true }).click()
  await leaveStreet(page)
  for (const name of ['White space', 'Overlap', 'Changes', 'New site']) await page.getByRole('navigation').getByRole('button', { name }).click()
  await page.getByRole('button', { name: 'Place a site' }).click()
  const now = (await map.boundingBox())!
  await page.mouse.click(now.x + now.width / 2, now.y + now.height / 3)
  await expect(page.getByTestId('sites')).toContainText('Site 1')
  await page.getByRole('button', { name: 'Place another site' }).press('Enter')
  await page.locator('canvas').press('ArrowRight')
  await page.locator('canvas').press('Enter')
  await expect(page.getByTestId('sites')).toContainText('Site 2')
  expect(outside).toEqual([])
})

test('on a phone the street is a page, and the back button leaves it', async ({ page }) => {
  test.skip(page.viewportSize()!.width > 820, 'phone only')
  const row = page.locator('ul.rows > li > button').nth(2)
  const name = await row.locator('strong').innerText()
  await row.click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(name)
  const map = page.getByTestId('map')
  const before = (await map.boundingBox())!.height
  await page.getByRole('button', { name: 'Show more of the list' }).click()
  await expect.poll(async () => (await map.boundingBox())!.height).toBeLessThan(before)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true)
  // Choosing a stop gives the map its room back.
  await page.locator('.stops button').first().click()
  await expect(page.getByTestId('sheet')).toBeVisible()
  await expect.poll(async () => (await map.boundingBox())!.height).toBe(before)
  await page.goBack()
  await expect(page.getByTestId('sheet')).toHaveCount(0)
  await expect(page.getByTestId('shown')).toBeVisible()
  await expect(row).toBeFocused()
  expect(page.url()).not.toContain('street=')
})

test('nothing spills sideways', async ({ page }) => {
  for (const name of ['Explore', 'White space', 'Overlap', 'New site', 'Changes']) {
    await page.getByRole('navigation').getByRole('button', { name }).click()
    expect(await page.evaluate(() => [document.documentElement, document.querySelector('.panel')!].every((e) => e.scrollWidth <= e.clientWidth)), name).toBe(true)
  }
  await page.getByRole('navigation').getByRole('button', { name: 'Explore' }).click()
  await page.getByRole('button', { name: /^Unrolled/ }).click()
  expect(await page.getByTestId('unrolled').evaluate((e) => e.scrollWidth <= e.clientWidth)).toBe(true)
  await page.getByRole('button', { name: 'About' }).click()
  expect(await page.locator('dialog').evaluate((d) => d.scrollWidth <= d.clientWidth)).toBe(true)
})

test('houses that also make watches appear on request and are never counted', async ({ page }) => {
  await page.goto('/')
  await page.reload()
  await settle(page)
  const total = await page.getByTestId('shown').innerText()
  const also = () => page.evaluate(() => window.atlasMap.queryRenderedFeatures({ layers: ['also-far'] }).length)
  expect(await also()).toBe(0)
  await page.getByRole('checkbox', { name: /Also make watches/ }).check()
  await expect.poll(also).toBeGreaterThan(50)
  await expect(page.getByTestId('shown')).toHaveText(total)
  await page.locator('ul.rows > li > button').filter({ hasText: 'Ginza' }).click()
  const line = page.locator('main p').filter({ hasText: 'Also here, not counted' })
  await expect(line).toBeVisible()
  await line.getByRole('button').first().click()
  await expect(page.getByTestId('sheet')).toContainText('It is not counted')
})

test('an open street names reported shops as not checked and does not count them', async ({ page }) => {
  const asked: string[] = []
  page.on('request', (r) => asked.push(r.url()))
  await page.goto('/')
  await page.reload()
  await settle(page)
  expect(asked.some((url) => url.includes('reported.geojson'))).toBe(false)
  await page.locator('ul.rows > li > button').filter({ hasText: 'Ginza' }).click()
  const line = page.locator('main p').filter({ hasText: 'Reported here, not checked' })
  await expect(line).toBeVisible()
  expect(await line.getByRole('button').count()).toBeGreaterThan(3)
  await expect(page.locator('main')).toContainText('All 4 brands in this data are here.')
  await expect(page.locator('.stops > li')).toHaveCount(8)
  await line.getByRole('button').first().click()
  await expect(page.getByTestId('sheet')).toContainText('Nobody has checked it')
})

test('overlap says whether the pair stands side by side more than chance', async ({ page }) => {
  await page.goto('/')
  await page.reload()
  await page.getByRole('button', { name: 'Overlap' }).click()
  await expect(page.getByTestId('neighbours')).toContainText(/chance|difference/i)
  await expect(page.getByTestId('neighbours')).toContainText('1,999 times', { timeout: 30_000 })
  await page.getByRole('link', { name: 'How this works' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Next door by choice, or by chance?')
})

test('case study: the stricter rule leaves fewer findings, and the keyboard can pick a pair', async ({ page }) => {
  await page.goto('/next-door.html')
  await expect(page.getByTestId('test-free').locator('.pairs li')).toHaveCount(6, { timeout: 30_000 })
  const findings = (id: string) => page.getByTestId(id).locator('.pairs .more, .pairs .less').filter({ hasText: 'often' }).count()
  const naive = await findings('test-free')
  await page.getByLabel('The same, but brands avoid themselves').check()
  await expect(page.getByTestId('test-apart').locator('.pairs li')).toHaveCount(6, { timeout: 30_000 })
  expect(await findings('test-apart')).toBeLessThan(naive)
  const third = page.getByTestId('test-apart').locator('.pairs li').nth(2).getByRole('button')
  await third.press('Enter')
  await expect(third).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('heading', { name: 'What this does not show' })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
})

test('changes covers two of the four brands, and says so', async ({ page }) => {
  await page.getByRole('button', { name: 'Changes' }).click()
  await expect(page.getByTestId('changes')).toHaveText(/^[1-9]\d* added, [1-9]\d* removed, [1-9]\d* moved$/)
  await expect(page.locator('main')).toContainText('The other brands have no earlier list yet.')
  await expect(page.locator('table.diverging tbody tr')).toHaveCount(2)
})

test('three ways to see the shops, and the address remembers which', async ({ page }) => {
  const drawn = (layer: string) => page.evaluate((id) => window.atlasMap.queryRenderedFeatures({ layers: [id] }).length, layer)
  await expect.poll(() => drawn('clusters')).toBeGreaterThan(3)
  await page.getByRole('button', { name: /^Relief/ }).click()
  await settle(page)
  await expect.poll(() => drawn('columns')).toBeGreaterThan(3)
  expect(await drawn('clusters')).toBe(0)
  // Closer in, the same shops stand in smaller columns.
  await page.evaluate(() => window.atlasMap.jumpTo({ center: [139.765, 35.672], zoom: 14 }))
  await settle(page)
  await expect.poll(() => drawn('columns')).toBeGreaterThan(1)
  await page.getByRole('button', { name: /^Unrolled/ }).click()
  const strips = page.getByTestId('unrolled').locator('ol > li')
  await expect(strips).toHaveCount(85)
  await expect(strips.first()).toContainText('Ginza')
  await page.reload()
  await expect(strips).toHaveCount(85)
  await strips.first().getByRole('button').press('Enter')
  await expect(page.getByTestId('unrolled')).toHaveCount(0)
  await expect(page.locator('main')).toContainText('Suggested order')
  await settle(page)
  await expect.poll(() => drawn('fixed')).toBeGreaterThan(1)
})

test('streets are asked for on a close look, and the map does without them', async ({ page }) => {
  expect(outside).toEqual([])
  await page.evaluate(() => window.atlasMap.jumpTo({ center: [139.765, 35.672], zoom: 14 }))
  await expect(page.locator('.maplibregl-ctrl-attrib')).toContainText('OpenStreetMap')
  expect(outside.every((url) => url.startsWith('https://tiles.openfreemap.org/'))).toBe(true)
  await page.route('https://tiles.openfreemap.org/**', (route) => { outside.push('failed'); return route.abort() })
  await page.reload()
  await settle(page)
  await page.evaluate(() => window.atlasMap.jumpTo({ center: [139.765, 35.672], zoom: 14 }))
  await settle(page)
  expect((await onMap(page)).length).toBeGreaterThan(0)
  // One failed attempt is not repeated with every move.
  for (const zoom of [13, 14, 13]) await page.evaluate((z) => window.atlasMap.jumpTo({ zoom: z }), zoom)
  await settle(page)
  expect(outside.filter((x) => x === 'failed')).toHaveLength(1)
  problems = problems.filter((p) => !/ERR_FAILED|Failed to load resource|Cross-Origin Request Blocked/.test(p))
})

test('the case study is one click away, and back', async ({ page }) => {
  await page.getByRole('link', { name: 'Case study' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('One dataset, three maps')
  await page.getByRole('link', { name: 'Next door', exact: true }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Next door by choice, or by chance?')
  await page.getByRole('link', { name: 'Atlas', exact: true }).click()
  await expect(page.getByTestId('shown')).toBeVisible()
})

test('the picture in the case study follows the text and leaves the page free to scroll', async ({ page }) => {
  await page.goto('/case-study.html')
  const stage = page.locator('.walkthrough .stage')
  await expect(stage).toHaveAttribute('data-way', 'dots')
  for (const [step, way] of [['rings', 'rings'], ['rings-close', 'rings'], ['relief', 'relief'], ['relief-close', 'relief'], ['unrolled', 'unrolled'], ['dots', 'dots']]) {
    await page.locator(`[data-step=${step}]`).evaluate((el) => scrollTo(0, scrollY + el.getBoundingClientRect().top - innerHeight / 2))
    await expect(stage).toHaveAttribute('data-way', way)
    await expect(page.locator('[aria-current=step]')).toHaveAttribute('data-step', step)
  }
  // The wheel over the map moves the page, and the map keeps its zoom. A test cannot turn a wheel on an iPhone.
  if (test.info().project.name === 'iphone') return
  await settle(page)
  const before = await page.evaluate(() => ({ y: scrollY, zoom: window.atlasMap.getZoom() }))
  const box = (await stage.boundingBox())!
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.mouse.wheel(0, 200)
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(before.y + 100)
  expect(await page.evaluate(() => window.atlasMap.getZoom())).toBeCloseTo(before.zoom, 3)
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
})
