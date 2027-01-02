import { type SKRSContext2D, createCanvas } from '@napi-rs/canvas'
import { expect } from 'vitest'
import { contentOf } from '../src/diploma/content.ts'
import type { DiplomaContent } from '../src/diploma/diploma.ts'
import { PAGE, drawDiploma } from '../src/diploma/draw.ts'
import { type Size, contrast } from '../src/diploma/sheet.ts'
import type { Institution } from '../src/institution.ts'
import { buildCredentials } from '../src/issue/build-credential.ts'
import type { Language } from '../src/languages.ts'
import { readGrades } from '../src/programme/read-grades.ts'
import { readProgramme } from '../src/programme/read-programme.ts'
import { gradesText, programmeText } from './programme-support.ts'

// A diploma, and where each thing of it is drawn.

export const university: Institution = {
  name: { es: 'Universidad de Ejemplo', en: 'Example University' },
  taxId: 'Q0000000J',
  country: 'ES',
  address: 'Plaza Mayor, 1, 28000 Madrid',
  website: 'https://example.org',
  quality: { name: 'Sistema de garantía de calidad', website: 'https://example.org/calidad' },
}
const programme = readProgramme(programmeText)
const credentials = new Map(
  buildCredentials(readGrades(gradesText, programme)[1]!, {
    institution: university,
    programme,
    now: new Date('2026-07-05T10:00:00Z'),
  }).map(({ code, credential }) => [code, credential]),
)
export const diplomaOf = (code: string, language: Language = 'es', image: Partial<Institution> = {}) =>
  contentOf(credentials.get(code)!, language, { ...university, ...image })

export const svg = (width: number, height: number): Uint8Array =>
  Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect width="100%" height="100%" fill="#00ff00"/></svg>`,
  )

export interface Box {
  left: number
  right: number
  top: number
  bottom: number
}
export interface Drawn extends Box {
  text: string
  color: string
  /** What there was at its left before drawing it. */
  behind: string
}
export interface Page extends Size {
  texts: Drawn[]
  pictures: (Box & { behind: string })[]
  colourAt: (x: number, y: number) => string
}

const PORTRAIT: Size = { width: PAGE.height, height: PAGE.width }
export const SHAPES = [
  ['landscape', PAGE],
  ['portrait', PORTRAIT],
] as const

/** Draw it, and write down where each text is. The initial is not one of them: it is part of the drawing. `size` is the one of the pages after the cover. */
export async function record(content: DiplomaContent, size: Size = PAGE): Promise<Page[]> {
  const pages: Page[] = []
  const newPage = (shape: Size): SKRSContext2D => {
    const context = createCanvas(shape.width, shape.height).getContext('2d')
    const colourAt = (x: number, y: number): string => {
      const { data } = context.getImageData(Math.floor(x), Math.floor(y), 1, 1)
      return `#${Buffer.from(data.slice(0, 3)).toString('hex')}`
    }
    const page: Page = { ...shape, texts: [], pictures: [], colourAt }
    pages.push(page)
    const { fillText, drawImage } = context
    context.fillText = (text, x, y) => {
      const isInitial = text.length === 1 && context.font.includes('serifBold')
      const box = context.measureText(text)
      const [left, right] = [x - box.actualBoundingBoxLeft, x + box.actualBoundingBoxRight]
      const [top, bottom] = [y - box.actualBoundingBoxAscent, y + box.actualBoundingBoxDescent]
      const color = String(context.fillStyle)
      const behind = colourAt(left - 3, (top + bottom) / 2)
      if (!isInitial) page.texts.push({ text, color, behind, left, right, top, bottom })
      fillText.call(context, text, x, y)
    }
    const draw = (...args: Parameters<SKRSContext2D['drawImage']>): void => {
      const [, left, top, width, height] = args as unknown as [unknown, number, number, number, number]
      const behind = colourAt(left + 1, top + 1)
      page.pictures.push({ left, top, right: left + width, bottom: top + height, behind })
      drawImage.apply(context, args)
    }
    context.drawImage = draw as typeof context.drawImage
    return context
  }
  await drawDiploma(content, newPage, { size })
  return pages
}

/** The lines of a large text are close: the foot of a `p` can be at the height of the top of a `b`, and nothing is covered. */
const CLOSE = 0.1
const overlap = (a: Box, b: Box): boolean => {
  const margin = CLOSE * Math.min(a.bottom - a.top, b.bottom - b.top)
  return a.left < b.right && b.left < a.right && a.top + margin < b.bottom && b.top + margin < a.bottom
}

/** What cannot happen in any diploma. */
export function expectReadable(pages: readonly Page[]): void {
  for (const { width, height, texts, pictures } of pages) {
    for (const text of texts) {
      expect(text.left, text.text).toBeGreaterThanOrEqual(0)
      expect(text.right, text.text).toBeLessThanOrEqual(width)
      expect(text.top, text.text).toBeGreaterThanOrEqual(0)
      expect(text.bottom, text.text).toBeLessThanOrEqual(height)
      expect(contrast(text.color, text.behind), text.text).toBeGreaterThanOrEqual(4.5)
    }
    const boxes = [...texts, ...pictures.map((box) => ({ ...box, text: 'a picture' }))]
    boxes.forEach((box, index) => {
      const covered = boxes.slice(index + 1).find((other) => overlap(box, other))
      expect(covered && [box.text, covered.text]).toBeUndefined()
    })
  }
}

/** Without spaces, because a long text is divided into lines, and an address, anywhere. */
export const squeeze = (text: string): string => text.replace(/\s/g, '')
export const written = (pages: readonly Page[]): string =>
  squeeze(pages.flatMap(({ texts }) => texts.map(({ text }) => text)).join(''))

/** All the texts of a diploma, also the ones of its sections. */
export function textsOf(value: unknown): string[] {
  if (typeof value === 'string') return [value]
  if (typeof value !== 'object' || value === null) return []
  return Object.values(value).flatMap(textsOf)
}
export function expectComplete(content: DiplomaContent, pages: readonly Page[]): void {
  const all = written(pages)
  const { title, student, kind, certifies, hasPassed, facts, notice, sections } = content
  const bare = sections.map((section) => ({ ...section, type: undefined }))
  const own = facts.map(({ label, value }) => ({ label, value }))
  for (const text of textsOf([title, student, kind, certifies, hasPassed, own, notice, bare]))
    expect(all).toContain(squeeze(text))
}

export const words = (count: number): string =>
  Array.from({ length: count }, (_, index) => `palabra${index}`).join(' ')
