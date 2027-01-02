import { crc32, deflateSync } from 'node:zlib'

// A PNG with a palette. It goes inside the credential, and it takes less than half of what one with all the colours does.

const MOST_COLOURS = 256

type Colour = readonly [number, number, number]

/** Of an image without transparent parts, with four bytes for each point. */
export const encodePng = (pixels: Uint8ClampedArray, width: number, height: number): Buffer =>
  write(reduce(pixels), width, height)

/** How different a point can be, on average, before somebody sees it. A photograph or a gradient is always above. */
const MOST_LOSS = 1

/** Only if with so few colours it is still seen the same. */
export function encodeFaithfulPng(
  pixels: Uint8ClampedArray,
  width: number,
  height: number,
): Buffer | undefined {
  const reduced = reduce(pixels)
  return reduced.loss > MOST_LOSS ? undefined : write(reduced, width, height)
}

function write({ palette, indexes }: Reduced, width: number, height: number): Buffer {
  // Each row starts with the number of its filter, and here none has any.
  const rows = Buffer.alloc((width + 1) * height)
  for (let row = 0; row < height; row++)
    rows.set(indexes.subarray(row * width, (row + 1) * width), row * (width + 1) + 1)
  const header = Buffer.alloc(13)
  header.writeUInt32BE(width, 0)
  header.writeUInt32BE(height, 4)
  // Eight bits for each point, that are an index of the palette.
  header.set([8, 3, 0, 0, 0], 8)
  return Buffer.concat([
    Buffer.from('89504e470d0a1a0a', 'hex'),
    chunk('IHDR', header),
    chunk('PLTE', Buffer.from(palette.flat())),
    chunk('IDAT', deflateSync(rows, { level: 8 })),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

function chunk(type: string, data: Buffer): Buffer {
  const content = Buffer.concat([Buffer.from(type, 'latin1'), data])
  const result = Buffer.alloc(content.length + 8)
  result.writeUInt32BE(data.length, 0)
  result.set(content, 4)
  result.writeUInt32BE(crc32(content), content.length + 4)
  return result
}

/** The colours that are almost the same count as one: five bits of each channel. */
const GROUPS = 1 << 15

interface Reduced {
  palette: Colour[]
  indexes: Uint8Array
  /** The average of the square of how different each point is. */
  loss: number
}

function reduce(pixels: Uint8ClampedArray): Reduced {
  const points = pixels.length / 4
  // Of each point, its group. Of each group, how many points it has and the sum of each channel. With typed arrays, because
  // a page has two million points.
  const groups = new Uint16Array(points)
  const counts = new Uint32Array(GROUPS)
  const reds = new Float64Array(GROUPS)
  const greens = new Float64Array(GROUPS)
  const blues = new Float64Array(GROUPS)
  for (let point = 0, at = 0; point < points; point++, at += 4) {
    const red = pixels[at]!
    const green = pixels[at + 1]!
    const blue = pixels[at + 2]!
    const group = ((red >> 3) << 10) | ((green >> 3) << 5) | (blue >> 3)
    groups[point] = group
    counts[group]!++
    reds[group]! += red
    greens[group]! += green
    blues[group]! += blue
  }
  const colours = Array.from(counts, (count, group) => ({
    group,
    count,
    colour: [reds, greens, blues].map((sum) => Math.round(sum[group]! / count)) as unknown as Colour,
    /** The one of the palette that is most like it, and how different they are. */
    index: 0,
    difference: Infinity,
  })).filter(({ count }) => count > 0)
  const palette: Colour[] = []
  let next = colours.reduce((most, one) => (one.count > most.count ? one : most))
  while (palette.length < MOST_COLOURS) {
    palette.push(next.colour)
    for (const one of colours) {
      const difference = differenceOf(one.colour, next.colour)
      if (difference < one.difference) Object.assign(one, { difference, index: palette.length - 1 })
    }
    // The one that would be seen worst: because it is different from all of them, or because there is a lot of it.
    next = colours.reduce((worst, one) => (costOf(one) > costOf(worst) ? one : worst))
    if (next.difference === 0) break
  }
  const indexOf = new Uint8Array(GROUPS)
  for (const { group, index } of colours) indexOf[group] = index
  const indexes = new Uint8Array(points)
  let loss = 0
  for (let point = 0, at = 0; point < points; point++, at += 4) {
    const index = indexOf[groups[point]!]!
    const colour = palette[index]!
    indexes[point] = index
    loss +=
      (pixels[at]! - colour[0]) ** 2 + (pixels[at + 1]! - colour[1]) ** 2 + (pixels[at + 2]! - colour[2]) ** 2
  }
  return { palette, indexes, loss: loss / points }
}

const differenceOf = (a: Colour, b: Colour): number =>
  (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2
const costOf = ({ count, difference }: { count: number; difference: number }): number => count * difference
