import { readFile } from 'node:fs/promises'
import { type Page, expect } from '@playwright/test'
import { expectAccessible, fileOf, openCredential, test } from './support.ts'

const verdict = (page: Page) => page.getByRole('heading', { level: 1 })
const reasons = (page: Page) => page.locator('.reasons')
const summary = (page: Page) => page.getByRole('region', { name: 'Lo esencial' })
const checkOf = (page: Page, name: string) =>
  page
    .getByRole('region', { name: 'Qué se ha comprobado' })
    .getByRole('listitem')
    .filter({ has: page.getByRole('heading', { name, exact: true }) })

test('says what it is for, with the image of the university', async ({ page }) => {
  await page.goto('./')
  await expect(verdict(page)).toHaveText('Comprueba una credencial digital')
  await expect(page.getByRole('img', { name: 'Universidad de Ejemplo' })).toBeVisible()
  await expect(
    page.getByText('El fichero se envía a Universidad de Ejemplo solo para comprobarlo.'),
  ).toBeVisible()
  await expect(page).toHaveTitle('Comprueba una credencial digital · Universidad de Ejemplo')
  await expectAccessible(page)
})

test.describe('an authentic one', () => {
  test('says that it is, who issued it, and what it says', async ({ page }) => {
    await openCredential(page, 'authentic.jsonld')
    await expect(verdict(page)).toHaveText('Es auténtica')
    await expect(verdict(page)).toBeFocused()
    await expect(reasons(page)).toContainText('La emitió Universidad de Ejemplo')
    await expect(reasons(page)).toContainText('Nadie la ha cambiado')
    await expect(summary(page)).toContainText('Marcos Ejemplo Ejemplo')
    await expect(summary(page).getByRole('img', { name: 'Página 1 del diploma' })).toBeVisible()
    await expect(page.locator('.stamp, .watermark, .mark')).toHaveCount(0)
    await expect(checkOf(page, 'Sello')).toContainText('Bien')
    await expectAccessible(page)
  })

  test('has all the checks at hand, in sight', async ({ page }) => {
    await openCredential(page, 'authentic.jsonld')
    await page.getByRole('link', { name: 'Ver todo lo que se ha comprobado' }).click()
    const title = page.getByRole('heading', { name: 'Qué se ha comprobado' })
    await expect(title).toBeInViewport()
    // The answer stays above, and cannot be over it.
    await expect
      .poll(async () => {
        const [above, below] = await Promise.all([
          page.locator('.verdict').boundingBox(),
          title.boundingBox(),
        ])
        return below!.y - (above!.y + above!.height)
      })
      .toBeGreaterThanOrEqual(0)
  })

  test('that says where to ask if it is revoked, is not', async ({ page }) => {
    await openCredential(page, 'degree.jsonld')
    await expect(verdict(page)).toHaveText('Es auténtica')
    await expect(reasons(page)).toContainText('No la han anulado')
    await expect(checkOf(page, 'Anulación')).toContainText('Bien')
  })

  test('made with another program, says what its university wanted to say', async ({ page }) => {
    await openCredential(page, 'own.jsonld')
    await expect(verdict(page)).toHaveText('Es auténtica')
    await expect(summary(page)).toContainText('Taller de divulgación científica')
    await expect(summary(page).getByRole('img', { name: 'Página 1 del diploma' })).toBeVisible()
    await expect(page.getByText('Organiza: Unidad de Cultura Científica')).toBeVisible()
    await expectAccessible(page)
  })

  test('of some parts, shows one each time', async ({ page }) => {
    await openCredential(page, 'degree.jsonld')
    const parts = page.getByRole('navigation', { name: 'Partes de la credencial' })
    const toggle = parts.getByRole('button', { name: 'Estás viendo' })
    const names = await parts.locator('.parts__name').allTextContents()
    expect(names.length).toBeGreaterThan(5)
    for (const [index, name] of names.entries()) {
      // One after another: it is one page.
      // oxlint-disable no-await-in-loop
      if (await toggle.isVisible()) await toggle.click()
      await parts.locator('.parts__button').nth(index).click()
      await expect(page.locator('.part__title')).toBeFocused()
      await expect(page.locator('.part')).toContainText(name)
      await expectAccessible(page)
      // oxlint-enable no-await-in-loop
    }
  })

  test('with a diploma of some pages, can be seen in large', async ({ page }) => {
    await openCredential(page, 'degree.jsonld')
    await page.getByRole('button', { name: 'Ver en grande' }).click()
    const large = page.getByRole('dialog')
    await expect(large.getByRole('heading')).toHaveText(/^Página 1 de \d$/)
    await large.getByRole('button', { name: 'Siguiente' }).click()
    await expect(large.getByRole('img', { name: 'Página 2 del diploma' })).toBeVisible()
    // It is the last one, and the keyboard still works.
    await expect(large.getByRole('button', { name: 'Siguiente' })).toBeDisabled()
    await page.keyboard.press('ArrowLeft')
    await expect(large.getByRole('img', { name: 'Página 1 del diploma' })).toBeVisible()
    await expectAccessible(page)
    await large.getByRole('button', { name: 'Cerrar' }).click()
    await expect(large).toHaveCount(0)
  })

  test('can be read in another of its languages, and the page too', async ({ page }) => {
    await openCredential(page, 'authentic.jsonld')
    await page.getByRole('button', { name: 'English' }).click()
    await expect(page.locator('.summary__title')).toContainText('Micro-credential')
    await expect(verdict(page)).toHaveText('Es auténtica')
    await page.getByRole('link', { name: 'English' }).click()
    await expect(verdict(page)).toHaveText('It is authentic')
    await expect(page).toHaveURL(/\?lang=en$/)
    await expect(page.locator('html')).toHaveAttribute('lang', 'en')
    await expectAccessible(page)
  })
})

const NOT_VALID = [
  ['changed.jsonld', 'Alguien la ha cambiado', 'Sello'],
  ['of-another.jsonld', 'La ha sellado otra organización', 'Emisor'],
  ['expired.jsonld', 'Ha caducado', 'Vigencia'],
  ['revoked.jsonld', 'La han anulado', 'Anulación'],
  ['not-sealed.jsonld', 'No está sellada', 'Sello'],
] as const
for (const [file, reason, check] of NOT_VALID)
  test(`one that is not valid cannot look as if it was: ${file}`, async ({ page }) => {
    await openCredential(page, file)
    await expect(verdict(page)).toHaveText('No es válida')
    await expect(reasons(page)).toContainText(reason)
    await expect(checkOf(page, check)).toContainText('Mal')
    // Each piece says it: a capture of any of them cannot deceive.
    const pieces = page.locator('.page > .block')
    await expect(pieces).toHaveCount(3)
    await expect(pieces.locator('.mark')).toHaveText(Array.from({ length: 3 }, () => 'No es válida'))
    await expect(summary(page).locator('.diploma .stamp').first()).toBeVisible()
    await page.getByRole('button', { name: 'Ver en grande' }).click()
    const large = page.getByRole('dialog')
    await expect(large).toContainText(`No es válida. ${reason}`)
    await expect(large.locator('.stamp')).toBeVisible()
    await expectAccessible(page)
    await page.keyboard.press('Escape')
    await expect(large).toHaveCount(0)
    await expectAccessible(page)
    await page.emulateMedia({ media: 'print' })
    await expect(page.locator('.paper__state').first()).toContainText('NO ES VÁLIDA.')
    await expect(page.locator('.paper .stamp').first()).toBeVisible()
    await expect(page.locator('.verdict')).toBeVisible()
  })

test('says that it does not know it, when it does not', async ({ page }) => {
  await openCredential(page, 'other-name.jsonld')
  await expect(verdict(page)).toHaveText('No se ha podido comprobar del todo')
  await expect(reasons(page)).toContainText('Academia Inventada')
  await expect(checkOf(page, 'Emisor')).toContainText('No se sabe')
  await expect(page.getByRole('button', { name: 'Volver a intentarlo' })).toBeVisible()
  await expect(summary(page).locator('.diploma .stamp')).toBeVisible()
  await expectAccessible(page)
})

test('explains what is not a credential, and goes on', async ({ page }) => {
  await page.goto('./')
  await page.locator('input[type=file]').setInputFiles(fileOf('diploma.pdf'))
  // The name and the description are what a screen reader says.
  const problem = page.getByRole('alert', { name: '«diploma.pdf» no es una credencial' })
  await expect(problem).toHaveAccessibleDescription(/^Las credenciales son ficheros/)
  await expect(problem).toBeFocused()
  await expectAccessible(page)
  await page.locator('input[type=file]').setInputFiles(fileOf('authentic.jsonld'))
  await expect(verdict(page)).toHaveText('Es auténtica')
  // And the next one, from there.
  await page.locator('input[type=file]').setInputFiles(fileOf('changed.jsonld'))
  await expect(verdict(page)).toHaveText('No es válida')
})

test('says that there is no connection, and tries it again', async ({ page }) => {
  await page.goto('./')
  await page.route('**/api/checks', (route) => route.abort())
  await page.locator('input[type=file]').setInputFiles(fileOf('authentic.jsonld'))
  await expect(page.getByRole('alert')).toContainText('No hay conexión')
  await page.unroute('**/api/checks')
  await page.getByRole('button', { name: 'Volver a intentarlo' }).click()
  await expect(verdict(page)).toHaveText('Es auténtica')
})

test('what has the focus while it is checking is still there with the answer', async ({ page }) => {
  // If not, Orca goes to the answer without saying it, and does not listen to its keys.
  let answer = (): void => undefined
  const asked = new Promise<void>((resolve) => (answer = resolve))
  await page.goto('./')
  await page.route('**/api/checks', async (route) => {
    await asked
    await route.continue()
  })
  await page.locator('input[type=file]').setInputFiles(fileOf('authentic.jsonld'))
  const focused = page.getByRole('main', { name: 'Comprobando la credencial…' })
  await expect(focused).toBeFocused()
  await page.evaluate(() => document.activeElement!.setAttribute('data-was-focused', ''))
  answer()
  await expect(verdict(page)).toBeFocused()
  await expect(page.locator('[data-was-focused]')).toBeVisible()
})

test('can be cancelled while it is checking', async ({ page }) => {
  await page.goto('./')
  await page.route('**/api/checks', () => undefined)
  await page.locator('input[type=file]').setInputFiles(fileOf('authentic.jsonld'))
  await expect(verdict(page)).toHaveText('Comprobando la credencial…')
  await expectAccessible(page)
  await page.getByRole('button', { name: 'Cancelar' }).click()
  await expect(verdict(page)).toHaveText('Comprueba una credencial digital')
  await expect(page.getByRole('button', { name: 'Elegir el fichero' })).toBeFocused()
})

test('a file can be dropped in any place', async ({ page }) => {
  await page.goto('./')
  const content = await readFile(fileOf('authentic.jsonld'), 'utf8')
  const data = await page.evaluateHandle((text) => {
    const transfer = new DataTransfer()
    transfer.items.add(new File([text], 'authentic.jsonld'))
    return transfer
  }, content)
  await page.locator('footer').dispatchEvent('dragover', { dataTransfer: data })
  await expect(page.getByText('Suelta el fichero para comprobarlo')).toBeVisible()
  await page.locator('footer').dispatchEvent('drop', { dataTransfer: data })
  await expect(verdict(page)).toHaveText('Es auténtica')
})

test('everything can be done with the keyboard', async ({ page }) => {
  await page.goto('./')
  const choosing = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: 'Elegir el fichero' }).focus()
  await page.keyboard.press('Enter')
  await (await choosing).setFiles(fileOf('authentic.jsonld'))
  await expect(verdict(page)).toHaveText('Es auténtica')
  await expect(verdict(page)).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(page.getByRole('link', { name: 'Ver todo lo que se ha comprobado' })).toBeFocused()
  await page.getByRole('button', { name: 'Ver en grande' }).focus()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('button', { name: 'Ver en grande' })).toBeFocused()
})

test.describe('from an address', () => {
  /** What is in the web of the university. The address goes after the `#`, that no server sees. */
  const linkTo = async (name: string): Promise<string> =>
    `./#from=${encodeURIComponent((await readFile(fileOf('source'), 'utf8')) + name)}`

  test('is opened without choosing any file', async ({ page }) => {
    await page.goto(await linkTo('authentic.jsonld'))
    await expect(verdict(page)).toHaveText('Es auténtica')
    await expect(verdict(page)).toBeFocused()
    const file = page.getByRole('link', { name: 'authentic.jsonld' })
    await expect(file).toHaveAttribute('href', `${await readFile(fileOf('source'), 'utf8')}authentic.jsonld`)
    await expectAccessible(page)
  })

  test('can be read, and still be in the address', async ({ page }) => {
    const link = await linkTo('authentic.jsonld')
    await page.goto(link)
    await page.getByRole('link', { name: 'Ver todo lo que se ha comprobado' }).click()
    await expect(page.getByRole('heading', { name: 'Qué se ha comprobado' })).toBeInViewport()
    await page.getByRole('link', { name: 'English' }).click()
    await expect(verdict(page)).toHaveText('It is authentic')
    expect(page.url()).toContain(`?lang=en${link.slice(2)}`)
    await page.reload()
    await expect(verdict(page)).toHaveText('It is authentic')
  })

  test('and another one, in the same tab', async ({ page }) => {
    await page.goto(await linkTo('authentic.jsonld'))
    await expect(verdict(page)).toHaveText('Es auténtica')
    await page.goto(await linkTo('changed.jsonld'))
    await expect(verdict(page)).toHaveText('No es válida')
    // A file that is chosen is not the one of the address.
    await page.locator('input[type=file]').setInputFiles(fileOf('authentic.jsonld'))
    await expect(verdict(page)).toHaveText('Es auténtica')
    expect(page.url()).not.toContain('#')
  })

  test('that is not there, or is of another web, is explained', async ({ page }) => {
    await page.goto(await linkTo('nobody.jsonld'))
    const problem = page.getByRole('alert')
    await expect(problem).toContainText('No hay ninguna credencial en esa dirección')
    await expect(problem).toBeFocused()
    await expectAccessible(page)
    await page.goto('./#from=https%3A%2F%2Fexample.com%2Fa.jsonld')
    await expect(problem).toContainText('Este visor no abre credenciales de esa dirección')
    await page.goto('./#from=javascript%3Aalert(1)')
    await expect(problem).toContainText('Este visor no abre credenciales de esa dirección')
  })
})

test.describe('for who reads another language', () => {
  test.use({ locale: 'de-DE' })
  test('is in English, with the credential too', async ({ page }) => {
    await openCredential(page, 'authentic.jsonld')
    await expect(verdict(page)).toHaveText('It is authentic')
    await expect(page.locator('.summary__title')).toContainText('Micro-credential')
  })
})
