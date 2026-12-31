import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, describe, expect, test } from 'vitest'
import { readConfig } from '../src/config.ts'
import type { Mistake } from '../src/data/mistakes.ts'
import { type InstitutionConfig, openInstitution } from '../src/institution.ts'
import { summary } from './programme-support.ts'
import { expectError } from './support.ts'

const directory = await mkdtemp(join(tmpdir(), 'kaducreds-institution-'))
afterAll(() => rm(directory, { recursive: true }))

const university: InstitutionConfig = {
  name: 'Universidad de Ejemplo',
  taxId: 'Q0000000J',
  country: 'ES',
  address: 'Plaza Mayor, 1, 28000 Madrid',
  website: 'https://example.org',
}
const written = async (name: string, content: string | Uint8Array): Promise<string> => {
  await writeFile(join(directory, name), content)
  return join(directory, name)
}
const configWith = (change: object): Promise<string> =>
  written('kaducreds.json', JSON.stringify({ institution: { ...university, ...change } }, null, 2))

test('The file of the logo is next to the configuration', async () => {
  const { institution } = await readConfig(await configWith({ logo: 'logo.svg' }))
  expect(institution).toEqual({ ...university, logo: join(directory, 'logo.svg') })
})

test.each([
  [{ color: 'granate' }, ['8 value-wrong']],
  [{ color: '#7b1' }, ['8 value-wrong']],
  [{ colour: '#7b1e3a' }, ['8 field-unknown']],
  [{ country: 'XX' }, ['5 concept-unknown']],
  [{ website: 'example.org' }, ['7 value-wrong']],
  [{ timeZone: 'Madrid' }, ['8 time-zone-unknown']],
  [{ taxId: undefined }, ['2 field-missing']],
])('A mistake is said with its line: %j', async (change, expected) => {
  const error = await expectError(readConfig(await configWith(change)), 'config-wrong')
  expect(summary((error.details as { mistakes: Mistake[] }).mistakes)).toEqual(expected)
})

describe('The logo', () => {
  const open = async (name: string, content: string | Uint8Array) =>
    openInstitution({ ...university, logo: await written(name, content), logoForDark: true })

  test.each([
    ['logo.svg', '<?xml version="1.0"?>\n<svg xmlns="http://www.w3.org/2000/svg"/>'],
    // It counts what it is, and not what its name says.
    ['logo.svg', Buffer.from('89504e470d0a1a0a00', 'hex')],
  ])('%s', async (name, content) => {
    const { logo } = await open(name, content)
    expect(logo).toEqual({ image: Buffer.from(content), forDark: true })
  })

  test('None', async () => {
    expect(await openInstitution(university)).toEqual(university)
  })

  test('What is not a picture, is too big or is not there', async () => {
    await expectError(open('logo.png', '<html>'), 'logo-not-an-image')
    await expectError(open('logo.svg', `<svg>${' '.repeat(500_000)}</svg>`), 'logo-too-big')
    await expectError(
      openInstitution({ ...university, logo: join(directory, 'no.svg') }),
      'logo-not-readable',
    )
  })
})
