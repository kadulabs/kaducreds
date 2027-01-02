import { gunzipSync, gzipSync } from 'node:zlib'

// A list of the W3C standard Bitstring Status List: a bit for each credential, compressed. The first one is the bit of the left.

/** With a few, who asks for one is saying which one it is. */
export const SHORTEST_LIST = 131_072
/** A hundred million credentials. Some bytes can become more than what fits in the memory. */
const MOST_BYTES = 16_000_000

/** Base64url, as the letter in front says (Multibase). */
const PREFIX = 'u'

export function encodeList(marked: Iterable<number>, size: number): string {
  const bytes = Buffer.alloc(Math.ceil(size / 8))
  for (const index of marked) bytes[index >> 3]! |= 0x80 >> (index & 7)
  return PREFIX + gzipSync(bytes).toString('base64url')
}

/** It fails if the list or the index are not what the standard says. */
export function isMarked(encoded: unknown, index: unknown): boolean {
  if (typeof encoded !== 'string' || !encoded.startsWith(PREFIX)) throw new Error('encodedList')
  if (typeof index !== 'string' || !/^\d{1,15}$/.test(index)) throw new Error('statusListIndex')
  const compressed = Buffer.from(encoded.slice(PREFIX.length), 'base64url')
  const bytes = gunzipSync(compressed, { maxOutputLength: MOST_BYTES })
  const size = bytes.length * 8
  const position = Number(index)
  if (size < SHORTEST_LIST) throw new Error(`encodedList: ${size} < ${SHORTEST_LIST}`)
  if (position >= size) throw new Error(`statusListIndex: ${position} >= ${size}`)
  return (bytes[Math.floor(position / 8)]! & (0x80 >> (position % 8))) !== 0
}
