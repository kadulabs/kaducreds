import { readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { expect, test } from 'vitest'
import { validateCredential } from '../src/elm/validate.ts'
import { isMarked } from '../src/status/bits.ts'
import { openStatusRegister } from '../src/status/register.ts'
import { temporaryDirectory, withStatus } from './status-support.ts'
import { expectError } from './support.ts'

const directory = await temporaryDirectory()
let count = 0
const newFile = (): string => join(directory, `register-${++count}.jsonl`)
const url = 'https://example.org/credenciales/estado.jsonld'

test('Gives each credential a place that nobody else has', async () => {
  const register = await openStatusRegister(newFile(), url)
  const entries = []
  // oxlint-disable-next-line no-await-in-loop
  for (let each = 0; each < 50; each++) entries.push(await register.assign(`urn:credential:${each}`))
  const indexes = entries.map(({ statusListIndex }) => Number(statusListIndex))
  expect(new Set(indexes).size).toBe(50)
  // Without an order: it would say who was before whom.
  expect(indexes).not.toEqual(indexes.toSorted((a, b) => a - b))
  expect(entries[0]).toEqual({
    id: `${url}#${indexes[0]}`,
    type: ['CredentialStatus', 'BitstringStatusListEntry'],
    statusPurpose: 'revocation',
    statusListIndex: String(indexes[0]),
    statusListCredential: url,
  })
  const { valid } = await validateCredential(withStatus(url, entries[0]))
  expect(valid).toBe(true)
})

test('The same credential keeps its place', async () => {
  const register = await openStatusRegister(newFile(), url)
  const first = await register.assign('urn:credential:1')
  expect(await register.assign('urn:credential:1')).toEqual(first)
})

test('Remembers all of them, and which ones are revoked', async () => {
  const file = newFile()
  const register = await openStatusRegister(file, url)
  const [one, two] = [await register.assign('urn:credential:1'), await register.assign('urn:credential:2')]
  await register.revoke(['urn:credential:2'], new Date('2027-01-02T10:00:00Z'))

  const again = await openStatusRegister(file, url)
  expect(again.assigned).toBe(2)
  expect(again.revokedSince('urn:credential:1')).toBeUndefined()
  expect(again.revokedSince('urn:credential:2')).toEqual(new Date('2027-01-02T10:00:00Z'))
  const { encodedList } = again.listWith([]).credentialSubject
  expect(isMarked(encodedList, one.statusListIndex)).toBe(false)
  expect(isMarked(encodedList, two.statusListIndex)).toBe(true)
  // The list can be made before writing anything.
  const both = again.listWith(['urn:credential:1']).credentialSubject
  expect(isMarked(both.encodedList, one.statusListIndex)).toBe(true)
  expect(again.revokedSince('urn:credential:1')).toBeUndefined()
})

test('Only adds lines: what was there is not touched', async () => {
  const file = newFile()
  const register = await openStatusRegister(file, url)
  await register.assign('urn:credential:1')
  const before = await readFile(file, 'utf8')
  await register.revoke(['urn:credential:1'], new Date('2027-01-02T10:00:00Z'))
  const lines = (await readFile(file, 'utf8')).slice(before.length)
  expect(lines).toBe('{"revoked":"urn:credential:1","at":"2027-01-02T10:00:00.000Z"}\n')
  expect(before.split('\n')[0]).toBe(`{"list":"${url}","size":131072}`)
})

test('Nothing is written until there is something', async () => {
  const file = newFile()
  await openStatusRegister(file, url)
  await expect(readFile(file)).rejects.toThrow('ENOENT')
})

test('The one of another list is not used', async () => {
  const file = newFile()
  await (await openStatusRegister(file, url)).assign('urn:credential:1')
  await expectError(openStatusRegister(file, 'https://example.org/otra.jsonld'), 'status-register-of-another')
})

test.each([
  ['a line that is not finished', '{"id":"urn:credential:2","ind'],
  ['a place that is taken', '{"id":"urn:credential:2","index":5}\n'],
  ['a place that does not exist', '{"id":"urn:credential:2","index":131072}\n'],
  ['one that is revoked and is not there', '{"revoked":"urn:credential:3","at":"2027-01-02T10:00:00Z"}\n'],
  ['something else', '{"a":1}\n'],
])('It is not used with %s', async (_, line) => {
  const file = newFile()
  await writeFile(file, `{"list":"${url}","size":131072}\n{"id":"urn:credential:1","index":5}\n${line}`)
  const error = await expectError(openStatusRegister(file, url), 'status-register-wrong')
  expect(error.details).toMatchObject({ file, line: 3 })
})

test('When there are no more places, it says it', async () => {
  const file = newFile()
  await writeFile(file, `{"list":"${url}","size":131072}\n`)
  const lines = Array.from(
    { length: 131_072 },
    (__, index) => `{"id":"urn:credential:${index}","index":${index}}\n`,
  )
  await writeFile(file, lines.join(''), { flag: 'a' })
  const register = await openStatusRegister(file, url)
  await expectError(register.assign('urn:credential:new'), 'status-list-full')
})
