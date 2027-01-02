import { readFile, readdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { afterAll, beforeEach, describe, expect, test } from 'vitest'
import { ESCO_VERSION, openEsco } from '../src/esco.ts'
import { describeMistake } from '../src/messages.ts'
import { readProgramme } from '../src/programme/read-programme.ts'
import type { Programme } from '../src/programme/schema.ts'
import { exampleConcepts, saveEscoCopy, skillUri, startFakeEsco, temporaryDirectory } from './esco-support.ts'
import { lineOf, mistakesOf, programmeText, programmeWith } from './programme-support.ts'
import { WordDraft } from './word-support.ts'

const service = await startFakeEsco()
afterAll(() => service.close())
const { url } = service

describe('opening ESCO', () => {
  beforeEach(() => {
    service.received.length = 0
    service.concepts = structuredClone(exampleConcepts)
    service.answer = undefined
  })

  test('All of it is asked for, page by page, and of the version that is said', async () => {
    service.concepts.skill = Array.from({ length: 2001 }, (_, index) => ({
      uri: skillUri(index),
      preferredLabel: { es: `hacer ${index}`, en: `do ${index}`, fr: `faire ${index}` },
    }))
    const esco = await openEsco({ url })
    expect(esco.version).toBe(ESCO_VERSION)
    expect(esco.namesOf(skillUri(0))).toEqual({ es: 'hacer 0', en: 'do 0' })
    expect(esco.namesOf(skillUri(2000))).toEqual({ es: 'hacer 2000', en: 'do 2000' })
    expect(esco.namesOf(exampleConcepts.occupation[0]!.uri)).toEqual({ es: 'periodista', en: 'journalist' })
    expect(esco.namesOf(skillUri(2001))).toBeUndefined()
    expect(esco.namesOf('constructor')).toBeUndefined()
    const pages = service.received.map(({ type, offset }) => `${type} ${offset}`)
    expect(pages.toSorted()).toEqual(['occupation 0', 'skill 0', 'skill 1', 'skill 2'])
    // Without the version, the service answers with the first one.
    expect(new Set(service.received.map((query) => query['selectedVersion']))).toEqual(
      new Set([ESCO_VERSION]),
    )
  })

  test('Once downloaded, it does not need the service', async () => {
    const cacheDirectory = await temporaryDirectory()
    const downloads: string[] = []
    const onDownload = (version: string): void => void downloads.push(version)
    await openEsco({ url, cacheDirectory, onDownload })
    const asked = service.received.length
    const again = await openEsco({ url: 'http://127.0.0.1:1', cacheDirectory, onDownload })
    expect(again.namesOf(exampleConcepts.skill[0]!.uri)).toEqual({
      es: 'legislación en materia de derechos de autor',
      en: 'copyright legislation',
    })
    expect(again.namesOf('constructor')).toBeUndefined()
    expect([service.received.length, downloads]).toEqual([asked, [ESCO_VERSION]])

    // Each version has its own copy.
    const other = await openEsco({ url, cacheDirectory, version: 'v1.3.0', onDownload })
    expect([other.version, service.received.at(-1)?.['selectedVersion']]).toEqual(['v1.3.0', 'v1.3.0'])
    expect(await readdir(cacheDirectory)).toHaveLength(2)
  })

  test('A damaged copy is downloaded again', async () => {
    const cacheDirectory = await temporaryDirectory()
    await openEsco({ url, cacheDirectory })
    const [name = ''] = await readdir(cacheDirectory)
    const file = join(cacheDirectory, name)
    const right = await readFile(file, 'utf8')
    for (const wrong of [right.slice(0, 50), 'null', '{}', '[]']) {
      await writeFile(file, wrong)
      const esco = await openEsco({ url, cacheDirectory })
      expect(esco.namesOf(exampleConcepts.skill[0]!.uri)).toBeDefined()
      expect(await readFile(file, 'utf8')).toBe(right)
    }
  })

  test.for<[string, typeof service.answer]>([
    ['with less than what it says', ({ total, ...body }) => [200, { ...body, total: total + 1 }]],
    [
      'with the same one twice',
      ({ total, _embedded: { results } }) => [
        200,
        { total: total + 1, _embedded: { results: [...results, results[0]] } },
      ],
    ],
    ['with nothing', () => [200, { total: 0, _embedded: { results: [] } }]],
    ['with a web page', () => [200, '<!DOCTYPE html><title>Service Maintenance</title>']],
    ['with something else', () => [200, { results: [] }]],
    [
      'with concepts without a name',
      ({ total }) => [200, { total, _embedded: { results: [{ uri: skillUri(1) }] } }],
    ],
    ['with an error', () => [500, { message: 'No such version' }]],
  ])('If the service answers %s, it is not ESCO', async ([, answer]) => {
    const cacheDirectory = await temporaryDirectory()
    service.answer = answer
    await expect(openEsco({ url, cacheDirectory })).rejects.toMatchObject({
      code: 'esco-unavailable',
      message: expect.stringContaining(`No se ha podido consultar ESCO ${ESCO_VERSION}`),
    })
    expect(await readdir(cacheDirectory)).toEqual([])
  })

  test('Only from who cannot be changed on the way', async () => {
    await expect(openEsco({ url: 'http://example.org/esco' })).rejects.toMatchObject({
      code: 'esco-unavailable',
      message: expect.stringContaining('no usa HTTPS'),
    })
  })
})

describe('what a programme says of ESCO', async () => {
  const esco = await saveEscoCopy(await temporaryDirectory())
  const [skill] = exampleConcepts.skill
  const uri = skill!.uri
  const wrongUri = `${uri.slice(0, -1)}${uri.endsWith('0') ? '1' : '0'}`
  const read = (text: string) => readProgramme(text, { esco })
  const said = (text: string): string[] => mistakesOf(() => read(text)).map(describeMistake)
  const firstSkill = (programme: Programme) => programme.learningOutcomes.flatMap((one) => one.esco ?? [])[0]!

  test('The example is right', () => {
    expect(read(programmeText)).toEqual(readProgramme(programmeText))
  })

  test('An address that ESCO does not have', () => {
    const text = programmeWith((programme) => {
      firstSkill(programme).uri = wrongUri
      programme.occupations![0]!.uri = wrongUri.replace('/skill/', '/occupation/')
    })
    const occupation = wrongUri.replace('/skill/', '/occupation/')
    expect(said(text)).toEqual([
      `Línea ${lineOf(text, occupation)}, occupations[0].uri: «${occupation}» no está en ESCO v1.2.1. O está mal copiada, o ESCO la ha retirado. Búscala en https://esco.ec.europa.eu.`,
      expect.stringContaining(
        `Línea ${lineOf(text, wrongUri)}, learningOutcomes[1].esco[0].uri: «${wrongUri}»`,
      ),
    ])
    // Who does not want to compare it, can use it.
    expect(readProgramme(text)).toBeDefined()
  })

  test('The name of another skill, in each language', () => {
    const text = programmeWith((programme) => {
      firstSkill(programme).label = { es: 'evaluar la información', en: 'evaluate information' }
    })
    const line = lineOf(text, '"evaluar la información"')
    expect(said(text)).toEqual([
      `Línea ${line}, learningOutcomes[1].esco[0].label.es: en ESCO v1.2.1, esa dirección es la de «legislación en materia de derechos de autor», y no la de «evaluar la información».`,
      `Línea ${line + 1}, learningOutcomes[1].esco[0].label.en: en ESCO v1.2.1, esa dirección es la de «copyright legislation», y no la de «evaluate information».`,
    ])
  })

  test('In only one language, with its name in that one', () => {
    const inEnglish = (programme: Programme): void => {
      const only = (value: unknown): unknown => {
        if (Array.isArray(value)) return value.map(only)
        if (typeof value !== 'object' || value === null) return value
        if ('es' in value && 'en' in value) return value.en
        return Object.fromEntries(Object.entries(value).map(([name, one]) => [name, only(one)]))
      }
      Object.assign(programme, only(programme), { language: 'en' })
    }
    expect(read(programmeWith(inEnglish)).occupations![0]!.label).toBe('journalist')
    const text = programmeWith((programme) => {
      inEnglish(programme)
      programme.occupations![0]!.label = 'periodista'
    })
    expect(said(text)).toEqual([expect.stringContaining('la de «journalist», y no la de «periodista»')])
  })

  test('The capital letters and the spaces do not matter', () => {
    const text = programmeWith((programme) => {
      firstSkill(programme).label = {
        es: ' Legislación en  materia de derechos\u00A0de autor',
        en: 'Copyright Legislation',
      }
    })
    expect(said(text)).toEqual([])
  })

  test('With the other mistakes, and not afterwards', () => {
    const text = programmeWith((programme) => {
      firstSkill(programme).uri = wrongUri
      programme.ects = 13
    })
    expect(mistakesOf(() => read(text)).map(({ code }) => code)).toEqual(['credits-sum', 'esco-unknown'])
  })

  test('In a Word document, with its cell, and once', () => {
    const draft = new WordDraft()
    const [, first] = draft.table('Capacidad de ESCO')
    draft.set('Capacidad de ESCO', uri, 'otra cosa', { column: 3 })
    first![1] = 'CON 1, CON 2'
    draft.row('Ocupación de ESCO', exampleConcepts.occupation[0]!.uri)[0] = skillUri(7).replace(
      '/skill/',
      '/occupation/',
    )
    expect(mistakesOf(() => draft.read({ esco })).map(describeMistake)).toEqual([
      expect.stringMatching(
        /^Ocupación de ESCO, fila 2, Ocupación de ESCO: «http:.*» no está en ESCO v1\.2\.1\./,
      ),
      'Capacidad de ESCO, fila 2, Inglés: en ESCO v1.2.1, esa dirección es la de «copyright legislation», y no la de «otra cosa».',
    ])
  })
})
