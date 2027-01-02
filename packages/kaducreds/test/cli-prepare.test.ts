import { readFile, readdir, writeFile } from 'node:fs/promises'
import { afterAll, beforeAll, expect, test } from 'vitest'
import { createTestSeal } from '../src/test-seal/index.ts'
import { type Terminal, openTerminal } from './command.ts'
import { startWeb } from './status-support.ts'

// Who brings their own credentials, as a person does it.

const examples = new URL('../../../examples/', import.meta.url)
const web = await startWeb()
const list = web.address()
let terminal: Terminal

beforeAll(async () => {
  terminal = await openTerminal()
  await writeFile(terminal.at('own.jsonld'), await readFile(new URL('own-credential.jsonld', examples)))
  await createTestSeal(terminal.at('test-seal'), { port: 18_979 })
  const { seal, trust } = await terminal.readJson('test-seal/kaducreds.json')
  seal.key.directory = 'test-seal'
  const roots = trust.roots.map((root: string) => `test-seal/${root}`)
  const own = { seal, trust: { ...trust, roots } }
  await writeFile(terminal.at('kaducreds.json'), JSON.stringify(own))
  const { institution } = JSON.parse(await readFile(new URL('kaducreds.json', examples), 'utf8'))
  await writeFile(terminal.at('logo.svg'), await readFile(new URL('logo.svg', examples)))
  await writeFile(
    terminal.at('revocable.json'),
    JSON.stringify({ ...own, institution, status: { list, register: 'places.jsonl' } }),
  )
}, 60_000)
afterAll(() => terminal.close())

test('It is sealed as it is, and it says what it has been given', async () => {
  const validated = await terminal.run('validate', 'own.jsonld')
  expect(validated.code).toBe(1)
  expect(validated.out).toMatch(
    /Le falta: las reglas que cumple, .* y el diploma\.\n\nTodo eso lo pone «kaducreds sign»/,
  )

  const signed = await terminal.run('sign', 'own.jsonld')
  expect(signed).toMatchObject({ code: 0, error: '' })
  expect(signed.out).toMatch(
    /^✔ own\.jsonld → own\.sealed\.jsonld\n {2}Le faltaba, y se le ha puesto: .*el diploma/,
  )
  const verified = await terminal.run('verify', 'own.sealed.jsonld')
  expect(verified.code).toBe(0)
  expect(verified.out).toContain('«Taller de divulgación científica»')
})

test('One that has everything is sealed without touching it', async () => {
  const { out } = await terminal.run('sign', 'diploma.jsonld')
  expect(out).toBe('✔ diploma.jsonld → diploma.sealed.jsonld\n')
  const { payload } = await terminal.readJson('diploma.sealed.jsonld')
  expect(payload).toBe(JSON.stringify(await terminal.readJson('diploma.jsonld')))
})

test('It can be seen before, and what is sealed is what has been seen', async () => {
  const prepared = await terminal.run('prepare', 'own.jsonld', 'nobody.jsonld', '--output', 'seen')
  expect(prepared.code).toBe(2)
  expect(prepared.error).toContain('✘ nobody.jsonld: No se puede leer')
  expect(prepared.out).toContain('✔ own.jsonld → seen/own.jsonld')
  expect(prepared.out).toContain('kaducreds sign seen/*.jsonld')
  expect((await readdir(terminal.at('seen'))).toSorted()).toEqual(['own.jsonld', 'own.pdf'])
  const signed = await terminal.run('sign', 'seen/own.jsonld')
  expect(signed.out).toBe('✔ seen/own.jsonld → seen/own.sealed.jsonld\n')

  // Another time in the same place, it does not touch anything.
  const again = await terminal.run('prepare', 'own.jsonld', '--output', 'seen')
  expect(again).toMatchObject({ code: 2, out: '' })
  expect(again.error).toContain('ya existe y no se ha tocado')
})

test('What is wrong is said before sealing it', async () => {
  const wrong = await terminal.readJson('own.jsonld')
  delete wrong.credentialSubject.hasClaim.awardedBy
  await writeFile(terminal.at('wrong.jsonld'), JSON.stringify(wrong))
  const { code, error } = await terminal.run('prepare', 'wrong.jsonld')
  expect(code).toBe(2)
  expect(error).toContain('awardedBy')
  const validated = await terminal.run('validate', 'wrong.jsonld')
  expect(validated.code).toBe(1)
  // Only what a person has to correct is a problem.
  expect(validated.out.split('\n').filter((line) => line.startsWith('  - '))).toEqual([
    expect.stringContaining('awardedBy'),
  ])
  expect(validated.out).toContain('Lo demás que le falta lo pone «kaducreds sign»')
})

test('If the university has a list, it can be revoked', async () => {
  const config = ['--config', 'revocable.json']
  const signed = await terminal.run('sign', 'own.jsonld', '--output', 'revocable.jsonld', ...config)
  expect(signed).toMatchObject({ code: 0, error: '' })
  expect(signed.out).toContain('dónde mirar si está anulada')
  const listFile = list.slice(list.lastIndexOf('/') + 1)
  const publish = async () => web.publish(list, await readFile(terminal.at(listFile), 'utf8'))
  expect((await terminal.run('revoke', ...config)).code).toBe(0)
  await publish()
  expect((await terminal.run('verify', 'revocable.jsonld', ...config)).code).toBe(0)
  expect((await terminal.run('revoke', 'revocable.jsonld', ...config)).code).toBe(0)
  await publish()
  expect((await terminal.run('verify', 'revocable.jsonld', ...config)).code).toBe(1)
})
