import type { DiplomaContent } from './diploma.ts'

export interface Size {
  width: number
  height: number
}

/** A4 landscape at 150 dpi. */
export const PAGE: Size = { width: 1754, height: 1240 }

export interface Palette {
  /** The colour of the university, as it is: only for areas and for the initial. */
  field: string
  /** What is drawn on `field`. */
  onField: string
  /** The same colour, darkened only as much as it needs to be read on white, or to have white on it. */
  tone: string
  /** The second colour, only for areas and lines. The same as `field`, if the university only has one. */
  accent: string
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

export function paletteOf({ color, secondaryColor, logo }: DiplomaContent['institution']): Palette {
  const tone = readable(color)
  const field = logo?.forDark ? tone : visible(color)
  return {
    field,
    onField: contrast(field, PAPER) > VISIBLE ? PAPER : INK,
    tone,
    accent: secondaryColor === color ? field : visible(secondaryColor),
    ink: INK,
    quiet: '#5e5e5e',
    rule: '#cfcfcf',
    paper: PAPER,
  }
}

/** WCAG 2 contrast between two colours, from 1 to 21. */
export function contrast(one: string, other: string): number {
  const [first, second] = [luminance(parse(one)), luminance(parse(other))]
  return (Math.max(first, second) + 0.05) / (Math.min(first, second) + 0.05)
}

const visible = (color: string): string => (contrast(color, PAPER) < PALE ? readable(color) : color)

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
