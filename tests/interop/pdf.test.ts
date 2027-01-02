import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import {
  type IssuedCredential,
  issueCredentials,
  readGrades,
  readProgramme,
} from '../../packages/kaducreds/src/index.ts'
import { buildImage, runImage } from './docker.ts'

// The PDF of a diploma, read by a program that is not ours.

const examples = new URL('../../examples/', import.meta.url)
let directory: string
let image: string
let issued: IssuedCredential

beforeAll(async () => {
  directory = await mkdtemp(join(tmpdir(), 'kaducreds-pdf-'))
  image = await buildImage('pdf')
  const programme = readProgramme(await readFile(new URL('programme.json', examples)))
  const records = readGrades(await readFile(new URL('grades.csv', examples)), programme)
  const institution = {
    name: { es: 'Universidad de Ejemplo', en: 'Example University' },
    taxId: 'Q0000000J',
    country: 'ES',
    address: 'Plaza Mayor, 1, 28000 Madrid',
    website: 'https://example.org',
  }
  for await (const one of issueCredentials({ institution, programme, records: records.slice(1, 2) })) {
    issued = one
    break
  }
  await writeFile(join(directory, 'diploma.pdf'), issued.pdf)
})
afterAll(() => rm(directory, { recursive: true }))

const read = (...args: string[]): Promise<string> => runImage(image, args, { directory })

describe('What can be selected, searched and copied', () => {
  test.for([
    [
      'es',
      1,
      [
        'Universidad',
        'certifica que',
        'Muestra Ejemplo',
        'Comunicar la ciencia',
        '9,3 / 10',
        'no demuestra nada',
      ],
    ],
    [
      'en',
      3,
      [
        'Example University',
        'certifies that',
        'Muestra Ejemplo',
        'Communicating',
        '9.3 / 10',
        'proves nothing',
      ],
    ],
  ] as const)('The first page in %s', async ([, page, texts]) => {
    const text = await read('pdftotext', '-layout', '-f', `${page}`, '-l', `${page}`, 'diploma.pdf', '-')
    for (const part of texts) expect(text).toContain(part)
  })

  test('With accents and without joined letters, that would break a web address', async () => {
    const text = await read('pdftotext', 'diploma.pdf', '-')
    expect(text).toContain('Inés')
    expect(text).toContain('Calificación final')
    expect(text).not.toMatch(/[\uFB00-\uFB06\uFFFD\uE000-\uF8FF]/)
  })
})

test('It has its pages, its title and its fonts', async () => {
  const information = await read('pdfinfo', 'diploma.pdf')
  expect(information).toMatch(/^Title: +Comunicar la ciencia en público\. Inés Muestra Ejemplo$/m)
  expect(information).toMatch(/^Pages: +4$/m)
  expect(information).toMatch(/^Page size: +842 x 595 pts \(A4\)$/m)
  const fonts = (await read('pdffonts', 'diploma.pdf')).split('\n').slice(2).filter(Boolean)
  expect(fonts.length).toBeGreaterThan(3)
  // `emb`, `sub` and `uni`: they are inside, only with the letters that are used, and it is known which letters they are.
  for (const font of fonts) expect(font).toMatch(/ yes yes yes /)
})
