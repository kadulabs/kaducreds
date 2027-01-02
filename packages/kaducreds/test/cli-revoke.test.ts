import { readFile, readdir, writeFile } from 'node:fs/promises'
import { afterAll, beforeAll, expect, test } from 'vitest'
import { createTestSeal } from '../src/test-seal/index.ts'
import { type Terminal, openTerminal } from './command.ts'
import { startWeb } from './status-support.ts'

const examples = new URL('../../../examples/', import.meta.url)
const web = await startWeb()
const url = web.address()
const listFile = url.slice(url.lastIndexOf('/') + 1)
let terminal: Terminal
const config = ['--config', 'kaducreds.json']

/** A university that has already issued and sealed the credentials of some students. */
beforeAll(async () => {
  terminal = await openTerminal()
  for (const name of ['programme.json', 'grades.csv', 'logo.svg'])
    await writeFile(terminal.at(name), await readFile(new URL(name, examples)))
  // In a port of its own: the one that the command chooses is always the same, and `cli.test.ts` uses it at the same time.
  await createTestSeal(terminal.at('test-seal'), { port: 18_978 })
  const { institution } = JSON.parse(await readFile(new URL('kaducreds.json', examples), 'utf8'))
  const { seal, trust } = await terminal.readJson('test-seal/kaducreds.json')
  seal.key.directory = 'test-seal'
  const roots = trust.roots.map((root: string) => `test-seal/${root}`)
  await writeFile(
    terminal.at('kaducreds.json'),
    JSON.stringify({ institution, seal, trust: { ...trust, roots }, status: { list: url } }),
  )
}, 60_000)
afterAll(() => terminal.close())

test('A credential says if it is revoked, from when it is issued until it is', async () => {
  const issued = await terminal.run('issue', 'programme.json', 'grades.csv', ...config)
  expect(issued.error).toBe('')
  expect(issued.out).toContain('kaducreds revoke')
  const names = (await readdir(terminal.at('credentials'))).filter((name) => name.endsWith('.jsonld'))
  const register = (await readFile(terminal.at('status-register.jsonl'), 'utf8')).trim().split('\n')
  expect(register).toHaveLength(names.length + 1)
  const [one, other] = names.map((name) => `credentials/${name}`) as [string, string]
  expect((await terminal.run('sign', one, other, ...config)).code).toBe(0)
  const sealed = (file: string): string => file.replace('.jsonld', '.sealed.jsonld')

  // The list is not in the web yet.
  const without = await terminal.run('verify', sealed(one), ...config)
  expect(without.code).toBe(3)
  expect(without.out).toContain('? Anulación')

  const first = await terminal.run('revoke', ...config)
  expect(first).toMatchObject({ code: 0, error: '' })
  expect(first.out).toContain(listFile)
  expect(first.out).toContain(url)
  web.publish(url, await readFile(terminal.at(listFile), 'utf8'))
  const right = await terminal.run('verify', sealed(one), ...config)
  expect(right.out).toContain('✔ Anulación')
  expect(right.code).toBe(0)

  // One by its file, and it is the only one.
  const revoked = await terminal.run('revoke', sealed(one), ...config)
  expect(revoked).toMatchObject({ code: 0, error: '' })
  expect(revoked.out).toContain(`✔ ${sealed(one)}`)
  web.publish(url, await readFile(terminal.at(listFile), 'utf8'))
  const wrong = await terminal.run('verify', sealed(one), ...config)
  expect(wrong.code).toBe(1)
  expect(wrong.out).toContain('✘ Anulación')
  expect((await terminal.run('verify', sealed(other), ...config)).code).toBe(0)

  // Another one by its identifier, for who has lost the file. And what is done twice is not wrong.
  const { id } = await terminal.readJson(other)
  const more = await terminal.run('revoke', id, one, ...config)
  expect(more.code).toBe(0)
  expect(more.out).toContain(`✔ ${id}`)
  expect(more.out).toContain(`· ${one}`)
  web.publish(url, await readFile(terminal.at(listFile), 'utf8'))
  expect((await terminal.run('verify', sealed(other), ...config)).code).toBe(1)
}, 120_000)

test('If one of them cannot be, none is', async () => {
  const before = await readFile(terminal.at('status-register.jsonl'), 'utf8')
  const list = await readFile(terminal.at(listFile), 'utf8')
  const last = before
    .trim()
    .split('\n')
    .findLast((line) => line.includes('"index"'))!
  const { id } = JSON.parse(last)
  // The example of always does not say where to ask for it.
  const { code, error } = await terminal.run('revoke', id, 'diploma.jsonld', ...config)
  expect(code).toBe(2)
  expect(error).toContain('diploma.jsonld')
  expect((await terminal.run('revoke', 'nobody.jsonld', ...config)).code).toBe(2)
  expect(await readFile(terminal.at('status-register.jsonl'), 'utf8')).toBe(before)
  expect(await readFile(terminal.at(listFile), 'utf8')).toBe(list)
})

test('Without an address for the list, it says what is missing', async () => {
  await writeFile(
    terminal.at('without.json'),
    JSON.stringify({ seal: { key: { type: 'p12', file: 'a.p12' } } }),
  )
  const { code, error } = await terminal.run('revoke', '--config', 'without.json')
  expect(code).toBe(2)
  expect(error).toContain('«status»')
})

test('The list of a university is not sealed by another one', async () => {
  await createTestSeal(terminal.at('another'), {
    organization: { name: 'Otra', id: 'VATES-B00000000' },
    port: 18_981,
  })
  const changed = await terminal.readJson('kaducreds.json')
  changed.seal.key.directory = 'another'
  await writeFile(terminal.at('another.json'), JSON.stringify(changed))
  const list = await readFile(terminal.at(listFile), 'utf8')
  const { code, error } = await terminal.run('revoke', '--config', 'another.json')
  expect(code).toBe(2)
  expect(error).toContain('«Otra»')
  expect(await readFile(terminal.at(listFile), 'utf8')).toBe(list)
}, 60_000)
