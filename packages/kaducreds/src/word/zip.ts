import { inflateRawSync } from 'node:zlib'

const END = 0x06054b50
const DIRECTORY_ENTRY = 0x02014b50
/** The end can have a comment behind it, of up to 64 kB. */
const LONGEST_END = 65_557
const SHORTEST_END = 22

/**
 * Get a file that is inside a ZIP. Node.js has the compression, but not the format. It fails with a `RangeError`, or with an
 * error of `zlib`, if the ZIP is broken or if what comes out is bigger than `maxBytes`.
 */
export function readZip(zip: Buffer, maxBytes: number): (name: string) => Buffer | undefined {
  let end = zip.length - SHORTEST_END
  const first = Math.max(0, zip.length - LONGEST_END)
  while (end >= first && zip.readUInt32LE(end) !== END) end--
  if (end < first) throw new RangeError('not a ZIP')
  const entries = new Map<string, number>()
  let position = zip.readUInt32LE(end + 16)
  for (let left = zip.readUInt16LE(end + 10); left > 0; left--) {
    if (zip.readUInt32LE(position) !== DIRECTORY_ENTRY) throw new RangeError('a broken ZIP')
    const nameEnd = position + 46 + zip.readUInt16LE(position + 28)
    entries.set(zip.toString('utf8', position + 46, nameEnd), position)
    position = nameEnd + zip.readUInt16LE(position + 30) + zip.readUInt16LE(position + 32)
  }
  return (name) => {
    const entry = entries.get(name)
    if (entry === undefined) return undefined
    const method = zip.readUInt16LE(entry + 10)
    const size = zip.readUInt32LE(entry + 20)
    const header = zip.readUInt32LE(entry + 42)
    const start = header + 30 + zip.readUInt16LE(header + 26) + zip.readUInt16LE(header + 28)
    const content = zip.subarray(start, start + size)
    if (content.length !== size) throw new RangeError('a cut ZIP')
    if (method === 0) return content
    if (method !== 8) throw new RangeError(`compression ${method}`)
    return inflateRawSync(content, { maxOutputLength: maxBytes })
  }
}
