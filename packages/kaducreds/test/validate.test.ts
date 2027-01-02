import { describe, expect, test } from 'vitest'
import { type Credential, readCredential } from '../src/elm/credential.ts'
import { validateCredential } from '../src/elm/validate.ts'
import { describeProblem, describeProblems } from '../src/messages.ts'
import { example, expectError } from './support.ts'

test('the example follows the European model', async () => {
  expect(await validateCredential(example())).toEqual({ valid: true, problems: [] })
})

test('it says what is missing, and where', async () => {
  const credential = example()
  delete credential.issuer
  const { valid, problems } = await validateCredential(credential)
  expect(valid).toBe(false)
  expect(problems.map(({ property }) => property)).toContain('issuer')
  expect(describeProblems(problems)).toContain('issuer: ')
})

test('a property that the model does not have is a problem, and not something to ignore', async () => {
  const credential = { ...example(), nota: 'Sobresaliente' }
  const { valid, problems } = await validateCredential(credential)
  expect(valid).toBe(false)
  expect(JSON.stringify(problems)).toContain('nota')
})

describe('a person understands what is wrong', () => {
  interface Achievement extends Record<string, unknown> {
    awardedBy?: Record<string, unknown>
  }
  const achievementOf = (credential: Credential): Achievement =>
    (credential.credentialSubject as { hasClaim: Achievement }).hasClaim
  const inAchievement =
    '(en LearningAchievement «Microcredencial Universitaria en Comunicar la ciencia en público»)'
  test.for<[string, (credential: Credential) => void, string]>([
    ['it is missing', (one) => delete achievementOf(one).awardedBy, `awardedBy: falta ${inAchievement}`],
    [
      'without the time',
      (one) => (achievementOf(one).awardedBy!.awardingDate = '2026-11-20'),
      'awardingDate: tiene que ser una fecha con su hora, como «2026-11-20T00:00:00+01:00» (en AwardingProcess',
    ],
    [
      'without the language',
      (one) => (achievementOf(one)['title'] = 'Curso'),
      'title: tiene que ser un texto con su idioma, como { "es": "…" } (en LearningAchievement',
    ],
    ['a property', (one) => (one['horas'] = 8), 'horas: no es una propiedad del modelo europeo'],
    ['a type', (one) => (achievementOf(one)['type'] = 'Curso'), '«Curso» no es un tipo del modelo europeo'],
    [
      'a text instead of a thing',
      (one) => (achievementOf(one).awardedBy!.awardingBody = 'La universidad'),
      '«La universidad» está donde tiene que ir un objeto, o la dirección que lo identifica',
    ],
    [
      'another context',
      (one) => (one['@context'] = 'https://example.org/other.jsonld'),
      '@context: «https://example.org/other.jsonld» no es ninguno de los europeos',
    ],
  ])('%s', async ([, change, said]) => {
    const credential = example()
    change(credential)
    const { problems } = await validateCredential(credential)
    expect(problems.map(describeProblem)).toContainEqual(expect.stringContaining(said))
  })
})

test('it never asks the network for a context', async () => {
  const credential = { ...example(), '@context': ['https://example.org/other.jsonld'] }
  const { valid, problems } = await validateCredential(credential)
  expect(valid).toBe(false)
  expect(JSON.stringify(problems)).toContain('https://example.org/other.jsonld')
})

test('a draft for the web issuer of Europass is also a credential', async () => {
  const { '@context': _context, ...withoutContext } = example()
  const { credential, draft } = readCredential({ credential: withoutContext })
  expect(draft).toBe(true)
  expect(await validateCredential(credential)).toMatchObject({ valid: true })
})

test('what is not a credential says so', async () => {
  const read = async (content: string): Promise<unknown> => readCredential(content)
  await expectError(read('PK\u0003\u0004'), 'file-not-json')
  await expectError(read('[]'), 'not-a-credential')
  await expectError(read('null'), 'not-a-credential')
  await expectError(read('{"type":"Person"}'), 'not-a-credential')
  await expectError(read('{"payload":"{}","signatures":[]}'), 'not-a-credential')
})

test('the byte order mark that some editors write does not matter', () => {
  expect(readCredential(`\uFEFF${JSON.stringify(example())}`).credential).toEqual(example())
})

test('what has too many levels is not read: looking at it would never end', async () => {
  // By hand: with so many, neither can JSON.stringify.
  const nested = (levels: number): string => {
    const text = JSON.stringify({ ...example(), credentialSubject: '@' })
    return text.replace('"@"', `${'{"hasClaim":'.repeat(levels)}1${'}'.repeat(levels)}`)
  }
  const read = async (content: string): Promise<unknown> => readCredential(content)
  for (const levels of [150, 5000, 1_000_000]) await expectError(read(nested(levels)), 'credential-too-deep')
  const sealed = { payload: nested(5000), signatures: [{ protected: '', signature: '' }] }
  await expectError(read(JSON.stringify(sealed)), 'credential-too-deep')
  // Lists too, and what nobody knows.
  const lists = JSON.stringify({ ...example(), note: '@' }).replace(
    '"@"',
    '['.repeat(5000) + ']'.repeat(5000),
  )
  await expectError(read(lists), 'credential-too-deep')
  expect(readCredential(nested(80)).credential).toBeDefined()
})
