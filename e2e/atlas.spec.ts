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
  window.atlasMap.queryRenderedFeatures({ layers: ['clusters', 'pins'] }).map((f) => ({ n: Number(f.properties.point_count ?? 1), at: f.geometry.coordinates })))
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
  await page.route(/^https?:\/\/(?!127\.0\.0\.1)/, (route) => { outside.push(route.request().url()); return route.abort() })
  page.on('console', (m) => { if (m.type() === 'error') problems.push(m.text()) })
  page.on('pageerror', (e) => problems.push(e.message))
  await page.goto('/#data=example')
  await settle(page)
})
test.afterEach(() => { expect(problems).toEqual([]) })

test('opens without contacting anyone', async ({ page }) => {
  await expect(page.getByTestId('shown')).toHaveText(/^[1-9]\d* places, [1-9]\d* streets$/)
  await page.getByRole('button', { name: 'Cities', exact: true }).click()
  await expect(page.getByTestId('shown')).toHaveText(/^[1-9]\d* places in 1\d\d cities$/)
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

test('opens on the open watch data, and can switch to the example', async ({ page }) => {
  await page.goto('about:blank')
  await page.goto('/')
  await settle(page)
  await expect(page.locator('main')).toContainText('4 brands so far')
  await expect(page.getByTestId('shown')).toHaveText(/^1,?\d{3} places, \d\d streets$/)
  await expect(page.locator('ul.rows')).toContainText('Ginza')
  expect(outside).toEqual([])
  // The bundled comparison covers two of the four brands, and says so.
  await page.getByRole('button', { name: 'Changes' }).click()
  await expect(page.getByTestId('changes')).toHaveText(/^[1-9]\d* added, [1-9]\d* removed, [1-9]\d* moved$/)
  await expect(page.locator('main')).toContainText('The other brands have no earlier list yet.')
  await expect(page.getByRole('heading', { name: 'Every change' })).toBeVisible()
  await expect(page.locator('table.diverging tbody tr')).toHaveCount(2)
  expect(outside).toEqual([])
  await page.getByRole('button', { name: /open your own data/ }).click()
  await page.getByRole('button', { name: 'Open the invented example with two dates' }).click()
  await settle(page)
  await page.getByRole('button', { name: 'Changes' }).click()
  expect(page.url()).toContain('data=example')
  await expect(page.getByTestId('changes')).toBeVisible()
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

test('data that fails to load leaves the open data in place', async ({ page }) => {
  await page.route('**/watches.geojson', (route) => route.fulfill({ status: 503, body: '' }))
  const before = await page.getByTestId('shown').innerText()
  await page.locator('.data').click()
  await page.getByRole('button', { name: 'Go back to the open watch data' }).click()
  await expect(page.getByRole('alert')).toContainText('status 503')
  await expect(page.getByTestId('shown')).toHaveText(before)
  problems = problems.filter((p) => !/503/.test(p))
})

test('a brand filter changes list and map together', async ({ page }) => {
  await page.getByRole('button', { name: /^Kestrane/ }).click()
  await settle(page)
  const total = Number((await page.getByTestId('shown').innerText()).split(' ')[0])
  expect(total).toBeLessThan(200)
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
  await expect(sheet.getByText('synthetic')).toBeVisible()
})

test('white space: ranking, its test, then a site', async ({ page }) => {
  await page.getByRole('button', { name: 'White space' }).click()
  await expect(page.getByTestId('ranking-test')).toContainText('A coin toss')
  const before = await page.getByTestId('gaps').innerText()
  await page.getByLabel('Highlight').selectOption('Kestrane')
  await expect(page.getByTestId('gaps')).not.toHaveText(before)
  await page.locator('ol.rows > li > button').first().click()
  await page.getByRole('button', { name: 'Try a site here' }).click()
  await expect(page.getByTestId('sites')).toBeVisible()
  await settle(page)
})

test('overlap: a pair of brands lists the cities they share', async ({ page }) => {
  await page.getByRole('button', { name: 'Overlap' }).click()
  await page.getByRole('button', { name: /^Corvane and Dunmarrow:/ }).click()
  await expect(page.getByTestId('pair')).toContainText('Corvane and Dunmarrow')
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
  await page.locator('.data').press('Enter')
  await page.mouse.click(4, 4)
  await expect(page.locator('dialog')).toHaveCount(0)
})

test('changes compares the two example snapshots', async ({ page }) => {
  await page.getByRole('button', { name: 'Changes' }).click()
  await expect(page.getByTestId('changes')).toHaveText(/^[1-9]\d* added, [1-9]\d* removed, [1-9]\d* moved$/)
})

test('own file: errors are named, and every view follows the new data', async ({ page }) => {
  await page.getByRole('button', { name: /Example 2026/ }).click()
  const csv = [
    'id;marka;miasto;kraj;szerokość;długość', 'a1;Alfa;Warszawa;Polska;52,2297;21,0122', 'b1;Beta;Warszawa;Polska;52,2297;21,0122',
    'b2;Beta;Kraków;Polska;50,0614;19,9366', 'b2;Beta;Gdańsk;Polska;54,3520;18,6466', 'c1;Alfa;Lublin;Polska;95;22,5', 'x;<img src=x onerror=alert(1)>;Kraków;Polska;50,0615;19,9367',
  ].join('\n')
  await page.locator('input[type=file]').setInputFiles({ name: 'sklepy.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) })
  const report = page.getByTestId('import-report')
  await expect(report).toContainText('4 rows of 6 can be loaded')
  await expect(report).toContainText('This ID is already used')
  await report.getByText('Row by row').click()
  await expect(report).toContainText('This ID is already used in row 4')
  await expect(report).toContainText('out of range')
  await page.getByRole('button', { name: 'Open this data' }).click()
  await settle(page)
  await expect(page.getByTestId('shown')).toHaveText('4 places in 2 cities')
  await expect.poll(async () => (await onMap(page)).reduce((sum, f) => sum + f.n, 0)).toBe(4)
  await expect(page.locator('main img')).toHaveCount(0)

  // Two brands at one address: no zoom can part them, so they are listed.
  await page.evaluate(() => window.atlasMap.jumpTo({ center: [21.0122, 52.2297], zoom: 16 }))
  await settle(page)
  await clickMap(page, [21.0122, 52.2297])
  await expect(page.getByTestId('sheet')).toContainText('2 places at one address')

  await page.getByRole('button', { name: 'White space' }).click()
  await page.getByRole('slider').fill('1')
  await page.getByLabel('Highlight').selectOption('Alfa')
  await expect(page.getByTestId('gaps')).toHaveText('1 city without Alfa')
  await expect(page.getByTestId('ranking-test')).toContainText('Too little data')
  await page.getByRole('button', { name: 'Changes' }).click()
  await expect(page.getByRole('button', { name: 'Add an earlier snapshot' })).toBeVisible()
})

test('several files at once: one per brand', async ({ page }) => {
  await page.getByRole('button', { name: /Example 2026/ }).click()
  const file = (brand: string, lng: number) => ({
    name: `${brand}.geojson`, mimeType: 'application/geo+json',
    buffer: Buffer.from(JSON.stringify({ type: 'FeatureCollection', features: [{ type: 'Feature', id: brand, geometry: { type: 'Point', coordinates: [lng, 52.2] }, properties: { brand, 'addr:city': 'Warszawa', 'addr:country': 'PL' } }] })),
  })
  await page.locator('input[type=file]').setInputFiles([file('Alfa', 21), file('Beta', 21.01)])
  await expect(page.getByTestId('import-report')).toContainText('2 rows of 2 can be loaded')
  await page.getByRole('button', { name: 'Open this data' }).click()
  await settle(page)
  await expect(page.getByTestId('shown')).toHaveText('2 places in 1 city')
  await expect(page.locator('main')).toContainText('Poland')
})

test('hundreds of brands, and a second file with the same name and size', async ({ page }) => {
  const load = async (rows: string[]) => {
    await page.locator('.data').click()
    await page.locator('input[type=file]').setInputFiles({ name: 'x.csv', mimeType: 'text/csv', buffer: Buffer.from(['id,brand,city,lng,lat', ...rows].join('\n')) })
    await page.getByRole('button', { name: 'Open this data' }).click()
    await settle(page)
  }
  await load(Array.from({ length: 500 }, (_, i) => `${i},Brand ${i},City ${i % 9},${i % 90},10`))
  await page.getByRole('button', { name: 'Overlap' }).click()
  await expect(page.locator('main')).toContainText('out of 500')
  await page.getByRole('button', { name: 'Explore' }).click()
  await load(['1,A,X,1,1', '2,B,X,1.1,1.1'])
  await page.getByRole('button', { name: 'A 1', exact: true }).click()
  await load(['1,C,X,1,1', '2,D,X,1.1,1.1'])
  await expect(page.getByTestId('shown')).toHaveText('2 places in 1 city')
  expect(page.url()).toContain('brand=C')
})

test('the street map is optional, and its failure leaves the plain map', async ({ page }) => {
  await page.getByLabel(/Street map/).click()
  await expect(page.getByRole('alert')).toContainText('The plain map stays on')
  expect(outside.length).toBeGreaterThan(0)
  await expect(page.getByLabel(/Street map/)).not.toBeChecked()
  expect((await onMap(page)).length).toBeGreaterThan(0)
  problems = problems.filter((p) => !/ERR_FAILED|Failed to load resource/.test(p))
})

test('without WebGL2 a simple map takes over and every view still works', async ({ page }) => {
  await page.addInitScript(() => {
    const real = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, kind: string, ...rest: unknown[]) {
      return /webgl/.test(kind) ? null : (real as (...all: unknown[]) => unknown).call(this, kind, ...rest)
    } as typeof real
  })
  await page.goto('about:blank')
  await page.goto('/')
  const map = page.getByTestId('flat-map')
  await expect(map).toBeVisible()
  await expect(page.locator('.legend')).toContainText('Simple map')
  await expect(page.getByLabel(/Street map/)).toHaveCount(0)
  const picture = () => page.locator('canvas').evaluate((c: HTMLCanvasElement) => c.toDataURL())
  // The land and its borders are drawn, not just the places on an empty sea.
  const share = (colour: string) => page.locator('canvas').evaluate((c: HTMLCanvasElement, wanted) => {
    const { data } = c.getContext('2d')!.getImageData(0, 0, c.width, c.height)
    let hits = 0
    for (let i = 0; i < data.length; i += 4) if (`${data[i]},${data[i + 1]},${data[i + 2]}` === wanted) hits += 1
    return hits / (data.length / 4)
  }, colour)
  await expect.poll(() => share('237,240,243')).toBeGreaterThan(0.1)
  expect(await share('185,200,220')).toBeGreaterThan(0.1)
  let before = await picture()
  await page.locator('ul.rows > li > button').first().click()
  await expect.poll(picture).not.toBe(before)
  before = await picture()
  await map.getByRole('button', { name: 'Zoom out' }).click()
  await expect.poll(picture).not.toBe(before)
  await page.locator('.places button').first().click()
  await expect(page.getByTestId('sheet')).toContainText('Position')
  await page.getByRole('button', { name: 'Close' }).click()
  // The chosen place is in the middle of the map, so a click there finds it or its group.
  // On a phone the map is small and places cluster; zoom in to part them first.
  for (let i = 0; i < 6; i += 1) await map.getByRole('button', { name: 'Zoom in' }).click()
  const box = (await map.boundingBox())!
  for (let i = 0; i < 8 && !(await page.getByTestId('sheet').isVisible()); i += 1) await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
  await expect(page.getByTestId('sheet')).toBeVisible()
  await page.getByRole('button', { name: 'Close' }).click()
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
  await page.locator('.data').click()
  await page.locator('input[type=file]').setInputFiles({ name: 'x.csv', mimeType: 'text/csv', buffer: Buffer.from('id,brand,lng,lat\n1,A,1,1') })
  await expect(page.getByTestId('import-report')).toBeVisible()
  expect(await page.evaluate(() => { const d = document.querySelector('dialog')!; return d.scrollWidth <= d.clientWidth })).toBe(true)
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
  await page.goto('/case-study.html')
  await expect(page.getByTestId('test-free').getByRole('listitem')).toHaveCount(6, { timeout: 30_000 })
  const findings = (id: string) => page.getByTestId(id).locator('.pairs .more, .pairs .less').filter({ hasText: 'often' }).count()
  const naive = await findings('test-free')
  await page.getByLabel('The same, but brands avoid themselves').check()
  await expect(page.getByTestId('test-apart').getByRole('listitem')).toHaveCount(6, { timeout: 30_000 })
  expect(await findings('test-apart')).toBeLessThan(naive)
  const third = page.getByTestId('test-apart').getByRole('listitem').nth(2).getByRole('button')
  await third.press('Enter')
  await expect(third).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('heading', { name: 'What this does not show' })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
})
