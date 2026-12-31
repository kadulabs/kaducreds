import type { SKRSContext2D } from '@napi-rs/canvas'
import type { DiplomaContent } from './diploma.ts'
import { fontOf } from './text.ts'

/** A4 landscape at 150 dpi. */
export const PAGE = { width: 1754, height: 1240 }

export interface Palette {
  /** The colour of the university, as it is: only for areas and for the initial. */
  field: string
  /** What is drawn on `field`. */
  onField: string
  /** The same colour, darkened only as much as it needs to be read on white, or to have white on it. */
  tone: string
  ink: string
  quiet: string
  rule: string
  paper: string
}

type Rgb = [red: number, green: number, blue: number]

const PAPER = '#ffffff'
const INK = '#1c1c1c'
const READABLE = 4.5
/** Enough for a letter as large as the initial, which is not there to be read. */
const VISIBLE = 2
/** With less, the field of colour is lost in the paper. */
const PALE = 1.25

export function paletteOf(brand: string, darkField: boolean): Palette {
  const tone = readable(brand)
  const field = darkField || contrast(brand, PAPER) < PALE ? tone : brand
  const onField = contrast(field, PAPER) > VISIBLE ? PAPER : INK
  return { field, onField, tone, ink: INK, quiet: '#5e5e5e', rule: '#cfcfcf', paper: PAPER }
}

interface MarkSize {
  /** Width of the field of colour. */
  edge: number
  /** Width of the band that closes the sheet of a whole programme at the other side. */
  closing: number
  /** The most that the initial takes at each side of the edge. */
  reach: number
  /** The largest size of the letter. */
  size: number
  base: number
  /** Limit for the letters that go below the base line, such as `J` and `Q`. */
  lowest: number
}

/** A field of colour and, across its edge, the initial of the student, which swaps colours with it. */
export function drawMark(ctx: SKRSContext2D, content: DiplomaContent, palette: Palette, mark: MarkSize) {
  const { edge } = mark
  ctx.fillStyle = palette.field
  ctx.fillRect(0, 0, edge, PAGE.height)
  if (content.scope === 'programme') ctx.fillRect(PAGE.width - mark.closing, 0, mark.closing, PAGE.height)
  const letter = [...content.student.trim().normalize('NFC')][0]?.toLocaleUpperCase(content.language) ?? ''
  ctx.textAlign = 'left'
  ctx.font = fontOf({ face: 'serifBold', size: 1000 })
  const box = ctx.measureText(letter)
  const [left, right] = [box.actualBoundingBoxLeft / 1000, box.actualBoundingBoxRight / 1000]
  const size = Math.min(mark.size, (2 * mark.reach) / (left + right))
  const x = edge + ((left - right) / 2) * size
  const y = Math.min(mark.base, mark.lowest - (box.actualBoundingBoxDescent / 1000) * size)
  ctx.font = fontOf({ face: 'serifBold', size })
  const half = (from: number, to: number, color: string) => {
    ctx.save()
    ctx.beginPath()
    ctx.rect(from, 0, to - from, PAGE.height)
    ctx.clip()
    ctx.fillStyle = color
    ctx.fillText(letter, x, y)
    ctx.restore()
  }
  half(0, edge, palette.onField)
  half(edge, PAGE.width, palette.field)
}

/** WCAG 2 contrast between two colours, from 1 to 21. */
export function contrast(one: string, other: string): number {
  const [first, second] = [luminance(parse(one)), luminance(parse(other))]
  return (Math.max(first, second) + 0.05) / (Math.min(first, second) + 0.05)
}

function readable(color: string): string {
  const [red, green, blue] = parse(color)
  let tone = color
  for (let light = 0.99; contrast(tone, PAPER) < READABLE; light -= 0.01) {
    tone = format([red * light, green * light, blue * light])
  }
  return tone
}

function luminance([red, green, blue]: Rgb): number {
  return 0.2126 * linear(red) + 0.7152 * linear(green) + 0.0722 * linear(blue)
}

function linear(channel: number): number {
  const value = channel / 255
  return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
}

function parse(color: string): Rgb {
  const value = Number.parseInt(color.slice(1), 16)
  return [value >> 16, (value >> 8) & 255, value & 255]
}

function format(color: Rgb): string {
  return `#${color.map((channel) => Math.round(channel).toString(16).padStart(2, '0')).join('')}`
}
