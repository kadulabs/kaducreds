import { gunzipSync, gzipSync } from 'node:zlib'
import { expect, test } from 'vitest'
import { encodeList, isMarked } from '../src/status/bits.ts'

const SIZE = 131_072
const encode = (bytes: Uint8Array): string => `u${gzipSync(bytes).toString('base64url')}`

test('The example of the standard has nobody', () => {
  // Bitstring Status List v1.0, example 3.
  const encoded = 'uH4sIAAAAAAAAA-3BMQEAAADCoPVPbQwfoAAAAAAAAAAAAAAAAAAAAIC3AYbSVKsAQAAA'
  for (const index of ['0', '7', String(SIZE - 1)]) expect(isMarked(encoded, index)).toBe(false)
  expect(() => isMarked(encoded, String(SIZE))).toThrow('131072')
})

test('The first one is the bit of the left', () => {
  const bytes = gunzipSync(Buffer.from(encodeList([0, 9, SIZE - 1], SIZE).slice(1), 'base64url'))
  expect(bytes.length).toBe(SIZE / 8)
  expect([bytes[0], bytes[1], bytes.at(-1)]).toEqual([0b1000_0000, 0b0100_0000, 1])
})

test('What is marked is what comes out', () => {
  const marked = [0, 7, 8, 4242, SIZE - 1]
  const encoded = encodeList(marked, SIZE)
  for (const index of marked) expect(isMarked(encoded, String(index))).toBe(true)
  for (const index of [1, 6, 9, 4241, SIZE - 2]) expect(isMarked(encoded, String(index))).toBe(false)
})

test.each([
  ['an index that is not one', encodeList([], SIZE), '-1'],
  ['an index with something else', encodeList([], SIZE), '7 '],
  ['a number that is not written as a text', encodeList([], SIZE), 7],
  ['without the letter of its encoding', encodeList([], SIZE).slice(1), '7'],
  ['what is not compressed', `u${Buffer.alloc(SIZE / 8).toString('base64url')}`, '7'],
  // With a few, who asks for one says who it is.
  ['one that is too short', encode(Buffer.alloc(SIZE / 8 - 1)), '7'],
  // Some bytes that would fill the memory.
  ['one that never ends', encode(Buffer.alloc(40_000_000)), '7'],
  ['none', undefined, '7'],
])('Does not accept %s', (_, encoded, index) => {
  expect(() => isMarked(encoded, index)).toThrow()
})
