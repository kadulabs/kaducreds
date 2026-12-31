import { fileURLToPath } from 'node:url'
import { createCanvas, GlobalFonts } from '@napi-rs/canvas'
import type { SKRSContext2D } from '@napi-rs/canvas'

export type Face = keyof typeof FILES

export interface Style {
  face: Face
  size: number
  /** Distance between lines. */
  leading: number
  color: string
}

/** A text already divided into lines. `y` is always the top of its first line box. */
export interface TextBlock {
  lines: string[]
  style: Style
  width: number
  height: number
  /** There is a word that didn't fit in a line. */
  divided: boolean
}

// One name for each file: it can never be mistaken for a font of the computer, nor made bold artificially.
const FILES = {
  serif: 'IbarraRealNova-SemiBold.ttf',
  serifBold: 'IbarraRealNova-Bold.ttf',
  serifItalic: 'IbarraRealNova-Italic.ttf',
  sans: 'PublicSans-Regular.ttf',
  sansBold: 'PublicSans-SemiBold.ttf',
}
const familyOf = (face: Face) => `Diploma ${face}`

for (const [face, file] of Object.entries(FILES)) {
  const path = fileURLToPath(new URL(`../../resources/fonts/${file}`, import.meta.url))
  if (!GlobalFonts.registerFromPath(path, familyOf(face as Face))) throw new Error(`Font not found: ${path}`)
}

// A no-break space is not a place to divide a line, so `\s` can't be used here.
const SPACES = /[ \n\t]+/
const BREAKS = /(?<!(?:^|[ \n\t])\p{Ll}{1,3})[ \n\t]+/u

// Any space between letters turns the ligatures off. In the text of a PDF, `fi` would be one strange letter:
// a copied web address would not work, and a name would not be found.
const NO_LIGATURES = '0.001px'

const ruler = createCanvas(1, 1).getContext('2d')
ruler.letterSpacing = NO_LIGATURES

export function fontOf(style: Pick<Style, 'face' | 'size'>): string {
  // The second one has the letters that the first one doesn't, such as the ones of a Vietnamese name. Without it, they would
  // come from the computer, if it has them.
  return `${style.size}px "${familyOf(style.face)}", "${familyOf('sans')}"`
}

export function widthOf(text: string, style: Style): number {
  ruler.font = fontOf(style)
  return ruler.measureText(text).width
}

/** Running text: full lines, but never a word alone in the last one if it can be avoided. */
export function paragraph(text: string, style: Style, width: number): TextBlock {
  const full = wrap(piecesOf(text, SPACES, style, width), style, width)
  for (let limit = width; limit > width * 0.8; limit *= 0.98) {
    const lines = wrap(piecesOf(text, SPACES, style, limit), style, limit)
    if (lines.length > full.length) break
    if (!hasWidow(lines)) return blockOf(lines, style)
  }
  return blockOf(full, style)
}

/** Names and titles: the last line is not a short one, and none of them ends in «de», «la», «of»… */
export function display(text: string, style: Style, width: number): TextBlock {
  const down = (limit: number) => wrap(piecesOf(text, BREAKS, style, limit), style, limit)
  // From the end to the start, so the short line is the first one: «Ana / García de la Torre».
  const up = (limit: number) =>
    wrap(piecesOf(text, BREAKS, style, limit).toReversed(), style, limit, before).toReversed()
  const full = down(width)
  const divided = clean(text)
    .split(SPACES)
    .some((word) => widthOf(word, style) > width)
  for (let limit = width; down(limit).length === full.length && limit > 0; limit *= 0.97) {
    const lines = [down(limit), up(limit)].find((each) => endsWell(each, style))
    if (lines) return blockOf(lines, style, divided)
  }
  return blockOf(full, style, divided)
}

function endsWell(lines: string[], style: Style): boolean {
  const last = lines.at(-1) ?? ''
  return !hasWidow(lines) && widthOf(last, style) >= 0.45 * blockOf(lines, style).width
}

/** The first size that fits in the height, or one a little smaller if the lines end better with it. */
export function largest(
  from: number,
  to: number,
  height: number,
  lay: (size: number) => TextBlock[],
): TextBlock[] {
  let first: TextBlock[] | undefined
  let last = to
  for (let size = from; size >= last; size -= 2) {
    const blocks = lay(size)
    if (size > to && (heightOf(blocks) > height || blocks.some((block) => block.divided))) continue
    if (blocks.every((block) => endsWell(block.lines, block.style))) return blocks
    first ??= blocks
    last = Math.max(last, size * 0.85)
  }
  return first ?? lay(to)
}

/** From the top of a line to the foot of its letters, with the capitals in the middle of the line. */
export function baselineOf(style: Style): number {
  ruler.font = fontOf(style)
  return (style.leading + ruler.measureText('H').actualBoundingBoxAscent) / 2
}

export function drawText(
  ctx: SKRSContext2D,
  { lines, style }: TextBlock,
  x: number,
  y: number,
  align: 'left' | 'right' = 'left',
) {
  ctx.font = fontOf(style)
  ctx.letterSpacing = NO_LIGATURES
  ctx.fillStyle = style.color
  ctx.textAlign = align
  const baseline = y + baselineOf(style)
  lines.forEach((line, index) => {
    // Large letters have a visible space at their left: without it, they align with the small text.
    const bearing = align === 'left' && style.size > 40 ? ctx.measureText(line).actualBoundingBoxLeft : 0
    ctx.fillText(line, x + bearing, baseline + index * style.leading)
  })
}

export function blockOf(lines: string[], style: Style, divided = false): TextBlock {
  const width = Math.max(0, ...lines.map((line) => widthOf(line, style)))
  return { lines, style, width, height: lines.length * style.leading, divided }
}

export function heightOf(stack: { height: number }[]): number {
  return stack.reduce((sum, { height }) => sum + height, 0)
}

export function chunk<T>(all: T[], size: number): T[][] {
  return all.flatMap((_, index) => (index % size === 0 ? [all.slice(index, index + size)] : []))
}

function clean(text: string): string {
  return (
    text
      .trim()
      .normalize('NFC')
      // The fonts don't have these ones, and for a reader they are the same.
      .replace(/ŀ/g, 'l·')
      .replace(/Ŀ/g, 'L·')
      .replace(/\u202f/g, '\u00a0')
      .replace(/[\u2010\u2011]/g, '-')
      // «80 %» is not divided.
      .replace(/(?<=\d) (?=%)/g, '\u00a0')
  )
}

function hasWidow(lines: string[]): boolean {
  return !lines.at(-1)?.includes(' ') && lines.some((line) => line.includes(' '))
}

const after = (line: string, word: string) => `${line} ${word}`
const before = (line: string, word: string) => `${word} ${line}`

function wrap(words: string[], style: Style, width: number, join = after): string[] {
  const lines: string[] = []
  let line = ''
  for (const word of words) {
    const longer = line ? join(line, word) : word
    if (line && widthOf(longer, style) > width) {
      lines.push(line)
      line = word
    } else {
      line = longer
    }
  }
  return [...lines, line]
}

function piecesOf(text: string, separator: RegExp, style: Style, width: number): string[] {
  return clean(text)
    .split(separator)
    .flatMap((word) => divide(word, style, width))
}

/** A word wider than a line, such as a web address, is divided at a sign or, without them, anywhere. */
function divide(word: string, style: Style, width: number): string[] {
  if (widthOf(word, style) <= width) return [word]
  if (word.includes(' ')) return word.split(' ').flatMap((each) => divide(each, style, width))
  const isWide = (bit: string) => widthOf(bit, style) > width
  const bits = word.split(/(?<=[-/._])/).flatMap((bit) => (isWide(bit) ? [...bit] : [bit]))
  const parts: string[] = []
  let part = ''
  for (const bit of bits) {
    if (part && isWide(part + bit)) {
      parts.push(part)
      part = ''
    }
    part += bit
  }
  return [...parts, part]
}
