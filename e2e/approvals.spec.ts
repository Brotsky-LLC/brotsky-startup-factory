import { expect, test, type Page } from '@playwright/test'
import { resetApprovals } from './db'

// The demo company has seven pending approvals; see APPROVALS in src/data/misc.ts.
const TITLES = {
  budget: 'Raise the Echofinch AI query budget from $200 to $260 a month',
  migration: 'Run a database migration on Postpuffin production',
  directories: 'Start a directory listing sprint for Postpuffin',
  outreach: 'Send 40 outreach emails for Mergeboat',
  annual: 'Add an annual plan option to Tackpin',
  content: 'Publish 9 scheduled posts across 3 brands',
}

const inbox = (page: Page) => page.getByTestId('approval-inbox')
const rows = (page: Page) => page.getByTestId('approval-row')
const detailTitle = (page: Page) => page.locator('h2').first()

async function pick(page: Page, label: string, option: RegExp | string) {
  await inbox(page).getByLabel(label, { exact: true }).click()
  await page.getByRole('option', { name: option }).click()
}

/** Holds server actions (POSTs to the page) until release() so the test can see the optimistic UI. */
async function holdServerActions(page: Page) {
  let release!: () => void
  const gate = new Promise<void>((r) => { release = r })
  await page.route('**/approvals**', async (route) => {
    if (route.request().method() === 'POST' && route.request().headers()['next-action']) await gate
    await route.continue()
  })
  return release
}

test.beforeEach(async ({ page }) => {
  await resetApprovals()
  await page.goto('/approvals')
  await expect(rows(page)).toHaveCount(7)
})

test('filters by business and text, and keeps the filters in the URL', async ({ page }) => {
  await pick(page, 'Business', /^Postpuffin \(2\)/)
  await expect(rows(page)).toHaveCount(2)
  await expect(page.getByTestId('approval-count')).toHaveText('2 of 7 shown')

  await inbox(page).getByLabel('Search approvals').fill('migration index')
  await expect(rows(page)).toHaveCount(1)
  await expect(rows(page).first()).toContainText(TITLES.migration)
  await expect(page).toHaveURL(/biz=postpuffin/)
  await expect(page).toHaveURL(/q=migration\+index/)

  await page.reload()
  await expect(rows(page)).toHaveCount(1)
  await expect(inbox(page).getByLabel('Search approvals')).toHaveValue('migration index')

  await inbox(page).getByLabel('Search approvals').fill('no such request')
  await expect(page.getByText('No requests match')).toBeVisible()
  await inbox(page).getByRole('button', { name: 'Clear filters' }).click()
  await expect(rows(page)).toHaveCount(7)
  await expect(page).not.toHaveURL(/q=/)
})

test('sorts by cost and by priority, and narrows to requests that cost money', async ({ page }) => {
  await pick(page, 'Sort', 'Cost, highest first')
  await expect(rows(page).first()).toContainText(TITLES.budget)
  await expect(rows(page).nth(1)).toContainText('Approve a $50 validation budget for Leakwatch')

  await pick(page, 'Sort', 'Priority')
  await expect(rows(page).first().getByText('high', { exact: true })).toBeVisible()
  await expect(rows(page).last().getByText('low', { exact: true })).toBeVisible()

  await inbox(page).getByRole('switch', { name: 'Costs money' }).click()
  await expect(rows(page)).toHaveCount(3)
  await pick(page, 'Priority', /^High/)
  await expect(rows(page)).toHaveCount(1)
})

test('bulk approves the selected requests after a confirmation', async ({ page }) => {
  await inbox(page).getByLabel(`Select ${TITLES.migration}`).check()
  await inbox(page).getByLabel(`Select ${TITLES.directories}`).check()
  const bar = page.getByRole('region', { name: 'Bulk actions' })
  await expect(bar).toContainText('2 selected')
  await expect(bar).toContainText('$45')

  await bar.getByRole('button', { name: 'Approve 2' }).click()
  await expect(bar).toContainText('Approve 2 requests committing $45?')
  await bar.getByRole('button', { name: 'Confirm' }).click()

  await expect(rows(page)).toHaveCount(5)
  await expect(page.getByText('Approved 2 requests.')).toBeVisible()
  await expect(bar).toBeHidden()

  await page.reload()
  await expect(rows(page)).toHaveCount(5)
  await inbox(page).getByRole('radio', { name: 'Decided' }).click()
  await expect(rows(page)).toHaveCount(2)
  await expect(rows(page).getByText('approved')).toHaveCount(2)
})

test('select all, then bulk reject what is shown', async ({ page }) => {
  await pick(page, 'Priority', /^Low/)
  await expect(rows(page)).toHaveCount(2)
  await inbox(page).getByLabel('Select all shown pending requests').check()
  const bar = page.getByRole('region', { name: 'Bulk actions' })
  await bar.getByRole('button', { name: 'Reject 2' }).click()
  await bar.getByRole('button', { name: 'Confirm' }).click()
  await expect(page.getByText('Rejected 2 requests.')).toBeVisible()
  await expect(rows(page)).toHaveCount(0)
  await inbox(page).getByRole('button', { name: 'Clear filters' }).click()
  await expect(rows(page)).toHaveCount(5)
})

test('approving is instant: the inbox moves to the next request before the server answers', async ({ page }) => {
  await rows(page).filter({ hasText: TITLES.budget }).getByRole('button').click()
  await expect(detailTitle(page)).toHaveText(TITLES.budget)
  const next = await page.getByTestId('approval-up-next').locator('span').textContent()
  expect(next).toBeTruthy()

  const release = await holdServerActions(page)
  await page.getByRole('button', { name: 'Approve', exact: true }).click()
  // The server has not answered yet, but the request has left the inbox and the next one is open.
  await expect(rows(page)).toHaveCount(6, { timeout: 1_000 })
  await expect(detailTitle(page)).toHaveText(next!, { timeout: 1_000 })
  release()

  await expect(page.getByText('Approved. The requesting agent has been notified.')).toBeVisible()
  await page.reload()
  await expect(rows(page)).toHaveCount(6)
  await expect(rows(page).filter({ hasText: TITLES.budget })).toHaveCount(0)
})

test('a decision the server cannot save is rolled back', async ({ page }) => {
  await page.route('**/approvals**', (route) => (route.request().method() === 'POST' && route.request().headers()['next-action'] ? route.abort() : route.continue()))
  await rows(page).filter({ hasText: TITLES.annual }).getByRole('button').click()
  await page.getByRole('button', { name: 'Reject', exact: true }).click()
  await expect(page.getByText('That change could not be saved.')).toBeVisible()
  await expect(rows(page)).toHaveCount(7)
  await expect(rows(page).filter({ hasText: TITLES.annual })).toHaveCount(1)
})

test('keyboard: / searches, j and k move, x selects', async ({ page }) => {
  await page.locator('body').click({ position: { x: 5, y: 5 } })
  await page.keyboard.press('/')
  await expect(inbox(page).getByLabel('Search approvals')).toBeFocused()
  await page.keyboard.press('Escape')

  const first = (await rows(page).nth(0).getByTestId('approval-title').textContent())!
  const second = (await rows(page).nth(1).getByTestId('approval-title').textContent())!
  await expect(detailTitle(page)).toHaveText(first)
  await page.keyboard.press('j')
  await expect(detailTitle(page)).toHaveText(second)
  await page.keyboard.press('x')
  await expect(page.getByRole('region', { name: 'Bulk actions' })).toContainText('1 selected')
  await page.keyboard.press('k')
  await expect(detailTitle(page)).toHaveText(first)
  await page.keyboard.press('Escape')
  await expect(page.getByRole('region', { name: 'Bulk actions' })).toBeHidden()
})
