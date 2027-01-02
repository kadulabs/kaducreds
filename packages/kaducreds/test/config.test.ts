import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, expect, test } from 'vitest'
import { readConfig } from '../src/config.ts'
import type { Mistake } from '../src/data/mistakes.ts'
import { summary } from './programme-support.ts'
import { expectError } from './support.ts'

const directory = await mkdtemp(join(tmpdir(), 'kaducreds-config-'))
afterAll(() => rm(directory, { recursive: true }))

async function configWith(content: object): Promise<string> {
  const file = join(directory, 'kaducreds.json')
  await writeFile(file, JSON.stringify(content, null, 2))
  return file
}

test('The viewer can bring credentials from some webs', async () => {
  const viewer = { sources: ['https://example.org/credenciales/', 'http://localhost:8000/'] }
  expect(await readConfig(await configWith({ viewer }))).toEqual({ viewer })
})

test.each([
  // Anybody on the way could see them, and change them.
  'http://example.org/credenciales/',
  // It would also be the one of «credenciales-privadas».
  'https://example.org/credenciales',
  'https://example.org',
  'https://ana:secreto@example.org/',
  'https://example.org/?carpeta=/',
  'example.org/',
])('It is not a web for the viewer: %s', async (source) => {
  const error = await expectError(
    readConfig(await configWith({ viewer: { sources: [source] } })),
    'config-wrong',
  )
  expect(summary((error.details as { mistakes: Mistake[] }).mistakes)).toEqual(['4 value-wrong'])
})
