import { expect, test } from 'vitest'
import { remoteIn } from '../src/web/source.ts'

test.each([
  ['https://example.org/a/COM%201.jsonld?v=2', 'COM 1.jsonld'],
  ['https://example.org/a/', 'example.org'],
  ['https://example.org/%E0%A4%A', 'https://example.org/%E0%A4%A'],
  ['example', 'example'],
])('The name of %s', (address, name) => {
  expect(remoteIn(`#from=${encodeURIComponent(address)}`)).toEqual({ name, address })
})

test('An address that nobody has encoded', () => {
  expect(remoteIn('#from=https://example.org/a.jsonld')?.address).toBe('https://example.org/a.jsonld')
})

test.each(['', '#', '#checks', '#from=', '#other=https://example.org/a.jsonld'])('None in «%s»', (hash) => {
  expect(remoteIn(hash)).toBeUndefined()
})
