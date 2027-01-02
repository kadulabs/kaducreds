import { join } from 'node:path'
import { AxeBuilder } from '@axe-core/playwright'
import { type Page, test as base, expect } from '@playwright/test'

/** In all the tests: the page asks nothing to anybody else, and the browser complains of nothing. */
export const test = base.extend({
  page: async ({ page, baseURL }, use) => {
    const wrong: string[] = []
    page.on('request', (request) => {
      if (!/^(data|blob):/.test(request.url()) && !request.url().startsWith(baseURL!))
        wrong.push(request.url())
    })
    page.on('pageerror', (error) => wrong.push(error.message))
    page.on('console', (message) => {
      // The browser writes each answer that is an error, also the ones that are expected.
      const isAnswer = message.text().startsWith('Failed to load resource')
      // Safari says when a page is reloaded that it cannot use a kind of memory, that nobody needs here.
      const isNote = message.text().startsWith('This document is not cross-origin isolated')
      if (['error', 'warning'].includes(message.type()) && !isAnswer && !isNote) wrong.push(message.text())
    })
    await use(page)
    expect(wrong).toEqual([])
  },
})

export const fileOf = (name: string): string => join(process.env['E2E_FILES']!, name)

/** Open the page, and a credential in it. */
export async function openCredential(page: Page, name: string, address = './'): Promise<void> {
  await page.goto(address)
  await page.locator('input[type=file]').setInputFiles(fileOf(name))
  await expect(page.locator('.verdict')).toBeVisible()
}

/** What an automatic check can find in a page of the level AA of WCAG 2.2, and that nothing is wider than the window. */
export async function expectAccessible(page: Page): Promise<void> {
  // Before that, what is measured can move.
  await page.evaluate(async () => {
    await document.fonts.ready
    await Promise.allSettled(
      document
        .getAnimations()
        // What never ends is not waited for, nor what goes with how far down the page is.
        .filter(
          ({ effect, timeline }) =>
            timeline === document.timeline && effect?.getComputedTiming().endTime !== Infinity,
        )
        .map(({ finished }) => finished),
    )
  })
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'])
    .analyze()
  expect(violations.map(({ id, nodes }) => ({ id, where: nodes.map(({ target }) => target) }))).toEqual([])
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  )
  expect(overflow).toBe(0)
}
