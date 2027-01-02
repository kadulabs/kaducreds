import { describe, expect, test } from 'vitest'
import { placesOf } from '../src/data/json-lines.ts'
import { describeMistakes } from '../src/messages.ts'
import { readProgramme } from '../src/programme/read-programme.ts'
import { languagesOf } from '../src/programme/review-programme.ts'
import { type Programme, ProgrammeSchema, isDegree } from '../src/programme/schema.ts'
import { type Vocabulary, hasConcept } from '../src/vocabularies.ts'
import {
  lineOf,
  mistakesOf,
  programmeText,
  programmeWith,
  replaced,
  standaloneText,
  summary,
} from './programme-support.ts'

const mistakesIn = (text: string) => mistakesOf(() => readProgramme(text))

test('The example is right, and it is in two languages', () => {
  const programme = readProgramme(programmeText)
  expect(programme.microcredentials.map(({ code }) => code)).toEqual(['COM-1', 'COM-2', 'COM-3'])
  expect(languagesOf(programme)).toEqual(['es', 'en'])
})

test('Everything that is wrong is said at once, each thing with its line', () => {
  const text = [
    ['"ects": 12,', '"etcs": 12,'],
    ['"hybrid"', '"presencial"'],
    ['"eqfLevel": 6', '"eqfLevel": 9'],
    ['"weight": 30', '"weight": "30"'],
    ['{ "es": "Proyecto final", "en": "Final Project" }', '{ "es": "", "fr": "Projet" }'],
  ].reduce((changed, [from, to]) => replaced(changed, from!, to!), programmeText)
  const mistakes = mistakesIn(text)
  expect(summary(mistakes)).toEqual([
    '1 field-missing',
    `${lineOf(text, '"etcs"')} field-unknown`,
    `${lineOf(text, '"eqfLevel"')} value-wrong`,
    `${lineOf(text, '"presencial"')} value-wrong`,
    `${lineOf(text, '"30"')} value-wrong`,
    `${lineOf(text, '"Projet"')} text-wrong`,
  ])
  const message = describeMistakes(mistakes)
  expect(message).toContain('Línea 17, etcs: el campo «etcs» no existe. ¿Querías decir «ects»?')
  expect(message).toContain('mode: "presencial" no vale. Lo que va aquí: cómo se imparte ("in-person"')
})

test.each<[string, string, string, string]>([
  ['the credits', '"ects": 12,', '"ects": 13,', 'credits-sum'],
  ['the weights', '"weight": 40', '"weight": 30', 'weights-sum'],
  ['a weight that is missing', ',\n            "weight": 40', '', 'weight-missing'],
  ['a unit twice', '"code": "COM-2"', '"code": "COM-1"', 'code-repeated'],
  ['an outcome twice', '"code": "CON 2"', '"code": "CON 1"', 'code-repeated'],
  ['a part of the assessment twice', '"code": "SE 2"', '"code": "SE 1"', 'code-repeated'],
  ['an outcome that does not exist', '["CON 1", "HAB 1"', '["CON 9", "HAB 1"', 'outcome-unknown'],
  ['a field of study', '["0321"]', '["9998"]', 'concept-unknown'],
  ['a language', '"teachingLanguages": ["es"]', '"teachingLanguages": ["xx"]', 'concept-unknown'],
  ['the name of another column', '"code": "ASISTENCIA"', '"code": "date"', 'column-reserved'],
  [
    'a minimum without marks',
    '"scale": "pass-fail",',
    '"scale": "pass-fail", "minimum": 5,',
    'not-with-pass-fail',
  ],
  ['a field twice', '"eqfLevel": 6,', '"eqfLevel": 6, "eqfLevel": 7,', 'field-repeated'],
])('What does not agree: %s', (_, from, to, code) => {
  const text = replaced(programmeText, from, to)
  // The first one that is found, because a code that disappears can also be missing in other places.
  expect(mistakesIn(text).map((one) => one.code)).toContain(code)
  expect(describeMistakes(mistakesIn(text))).toMatch(/^\n {2}- Línea \d+/)
})

test('With decimals the credits also add up', () => {
  const ects = [4.1, 4.2, 0.7]
  const text = programmeWith((programme) => {
    for (const [index, unit] of programme.microcredentials.entries()) unit.ects = ects[index]!
  })
  expect(mistakesIn(text)).toEqual([])
})

describe('Microcredentials that are not part of any degree', () => {
  const missingIn = (text: string) =>
    mistakesOf(() => readProgramme(text)).map(({ code, details }) => `${code} ${String(details['name'])}`)

  test('There is nothing of the degree', () => {
    const programme = readProgramme(standaloneText)
    expect(isDegree(programme)).toBe(false)
    expect(isDegree(readProgramme(programmeText))).toBe(true)
  })

  test('With something of the degree, all that it needs is missing, once', () => {
    const withSomething = (something: Partial<Programme>) =>
      missingIn(JSON.stringify({ ...JSON.parse(standaloneText), ...something }))
    const { finalProject } = JSON.parse(programmeText) as Required<Programme>
    expect(withSomething({ ects: 2 })).toEqual([
      'field-missing code',
      'field-missing kind',
      'field-missing title',
    ])
    const all = ['code', 'kind', 'title', 'ects'].map((name) => `field-missing ${name}`)
    expect(withSomething({ description: 'De qué trata' })).toEqual(all)
    expect(withSomething({ entryMustBeProven: true })).toEqual(all)
    expect(withSomething({ finalProject, graduateProfile: 'Para qué prepara' })).toEqual(all)
  })
})

test('If something is translated, everything has to be', () => {
  const text = replaced(programmeText, '{ "es": "La charla", "en": "The talk" }', '"La charla"')
  const [mistake, ...others] = mistakesIn(text)
  expect(others).toEqual([])
  expect(mistake).toMatchObject({
    code: 'translation-missing',
    line: lineOf(text, '"La charla"'),
    path: 'microcredentials[0].subjects[1].title',
    details: { language: 'en' },
  })
})

test('A programme in only one language, that does not have to be Spanish', () => {
  const inOne = programmeText.replaceAll(/"(?:es)": ("[^"]*"),\s*"en": "[^"]*"/g, '"en": $1')
  const programme = readProgramme(replaced(inOne, '"language": "es"', '"language": "en"'))
  expect(languagesOf(programme)).toEqual(['en'])
})

describe('What is not JSON', () => {
  test.each([
    ['{"a":1,}', 1, 'extra-comma'],
    ['{"a": [1,\n2,\n]}', 2, 'extra-comma'],
    ['{"a": 1\n"b": 2}', 1, 'missing-comma'],
    ['{\n"a": 1,\nb: 2}', 3, 'quotes'],
    ["{'a': 1}", 1, 'quotes'],
    ['{"a" 1}', 1, 'colon'],
    ['{"a":\n"one\ntwo"}', 2, 'broken-text'],
    ['{"a":\n"one}', 2, 'broken-text'],
    ['{"a":\n[1', 2, 'unfinished'],
    ['', 1, 'unfinished'],
    ['{}\n{}', 2, 'more-than-one'],
  ])('%j', (text, line, hint) => {
    expect(mistakesIn(text)).toMatchObject([{ code: 'json-wrong', line, details: { hint } }])
  })

  test('With odd names and values, each one is in its line', () => {
    const { lines } = placesOf('{\n"a/b": {"c~": [1,\n"} ] \\" ,"]},\n"d": null}')
    expect(Object.fromEntries(lines)).toEqual({
      '': 1,
      '/a~1b': 2,
      '/a~1b/c~0': 2,
      '/a~1b/c~0/0': 2,
      '/a~1b/c~0/1': 3,
      '/d': 4,
    })
  })
})

test('All that a programme can say has its European concept', () => {
  const { mode, learningSetting } = ProgrammeSchema.properties
  const wanted: [Vocabulary, readonly string[]][] = [
    ['learning-assessment', mode.enum],
    ['learning-setting', learningSetting.enum],
    ['eqf', ['1', '2', '3', '4', '5', '6', '7', '8']],
    ['language', ['es', 'en', 'ca', 'eu', 'gl', 'fr', 'pt']],
  ]
  for (const [vocabulary, names] of wanted)
    for (const name of names) expect(hasConcept(vocabulary, name), name).toBe(true)
})

test('The schema for the editors is the one that is checked', async () => {
  const file = new URL('../resources/programme.schema.json', import.meta.url)
  const schema = { $schema: 'https://json-schema.org/draft/2020-12/schema', ...ProgrammeSchema }
  // To write it again: pnpm test --update
  await expect(`${JSON.stringify(schema, null, 2)}\n`).toMatchFileSnapshot(file.pathname)
})
