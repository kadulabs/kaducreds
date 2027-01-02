import { describe, expect, test } from 'vitest'
import type { Section } from '../src/diploma/diploma.ts'
import { PAGE } from '../src/diploma/draw.ts'
import type { Size } from '../src/diploma/sheet.ts'
import { type Drawn, type Page, SHAPES, diplomaOf, expectReadable, record, words } from './diploma-support.ts'

// How the sections are shared out among the pages behind the cover.

const RULE = '#cfcfcf'
const MAIN = '#7b1e3a'
const SECOND = '#b07d2b'

interface Column {
  texts: Drawn[]
  /** How many lines there are between its rows. */
  lines: () => number
}

const isRow = ({ text }: Drawn): boolean => /^R-\d+$/.test(text)
const bottomOf = ({ texts }: Column): number => Math.max(...texts.map(({ bottom }) => bottom))

/** What there is in each column of a page, without its head and its foot. */
function columnsOf({ width, height, texts, colourAt }: Page): Column[] {
  const count = width > height ? 2 : 1
  return Array.from({ length: count }, (_, index) => {
    const [left, right] = [(index * width) / count, ((index + 1) * width) / count]
    const own = texts.filter((text) => text.top > 166 && text.bottom < height - 60)
    // At the right of the column, where the texts of these tests do not arrive.
    const edge = index === count - 1 ? width - 76 : right - 32
    return {
      texts: own.filter((text) => text.left >= left && text.left < right),
      lines: () =>
        Array.from({ length: height - 240 }, (__, y) => colourAt(edge, 166 + y)).filter(
          (colour) => colour === RULE,
        ).length,
    }
  }).filter((column) => column.texts.length > 0)
}

const pagesOf = async (sections: Section[], size: Size): Promise<Page[]> => {
  const content = diplomaOf('COM', 'es', { color: MAIN, secondaryColor: SECOND })
  const [, ...pages] = await record({ ...content, sections }, size)
  expectReadable(pages)
  return pages
}
const layOut = async (sections: Section[], size: Size): Promise<Column[][]> =>
  (await pagesOf(sections, size)).map(columnsOf)

/** A text of these lines, to start the next section lower. */
const filler = (lines: number): Section => ({
  type: 'texts',
  title: 'Antes',
  texts: Array.from({ length: lines }, () => ({ heading: 'Uno', text: 'Dos' })),
})
const table = (rows: number): Section => ({
  type: 'outcomes',
  title: 'Tabla',
  skillsLabel: 'ESCO',
  outcomes: Array.from({ length: rows }, (_, index) => ({
    code: `R-${index}`,
    kind: 'Capacidad',
    text: 'Una',
    skills: [],
  })),
})

describe.for(SHAPES)('In %s', ([, size]) => {
  test('A table that goes on in another column has its title again, and no row is alone', async () => {
    // It starts in each one of the last lines of a column, and in the next one.
    const [first, count] = size === PAGE ? [10, 16] : [22, 24]
    for (let before = first; before < first + 12; before += 1) {
      const columns = (await layOut([filler(before), table(count), filler(40)], size)).flat()
      const own = columns
        .map(({ texts }) => ({ texts, rows: texts.filter(isRow).length }))
        .filter(({ rows }) => rows > 0)
      expect(own.reduce((sum, { rows }) => sum + rows, 0)).toBe(count)
      for (const { texts } of own) expect(texts.some(({ text }) => text === 'Tabla')).toBe(true)
      expect(own[0]!.rows).toBeGreaterThanOrEqual(3)
      for (const { rows } of own.slice(1)) expect(rows, String(before)).toBeGreaterThanOrEqual(2)
    }
  })

  test('There is a line between two rows, and not above the first one of a column', async () => {
    const columns = (await layOut([table(50)], size)).flat()
    expect(columns.length).toBeGreaterThan(1)
    for (const { texts, lines } of columns) expect(lines()).toBe(texts.filter(isRow).length - 1)
  })

  test('A short table is not divided', async () => {
    for (let before = 0; before < 24; before += 3) {
      const columns = (await layOut([filler(before), table(6)], size)).flat()
      const own = columns.map(({ texts }) => texts.filter(isRow).length).filter((count) => count > 0)
      expect(own, String(before)).toEqual([6])
    }
  })

  test('No line of a text is alone', async () => {
    const texts = [180, 183, 186, 189].map((count) => ({ text: words(count) }))
    for (let before = 0; before < 12; before += 1) {
      const columns = (await layOut([filler(before), { type: 'texts', title: 'Textos', texts }], size)).flat()
      for (const column of columns) {
        const lines = column.texts.filter(({ text: line }) => line.startsWith('palabra'))
        for (const line of lines) {
          const distances = lines.filter((one) => one !== line).map(({ top }) => Math.abs(top - line.top))
          // The ones of the same text are all at the same distance, although it is divided in parts.
          expect(Math.min(...distances), `${before}: ${line.text}`).toBeLessThan(32)
        }
      }
    }
  })

  test('What is beside a text is not covered by the one below, and what has no name goes on', async () => {
    const texts = [
      {
        heading: 'Un nombre tan largo que necesita cuatro líneas para decirlo todo, hasta el final',
        text: 'Sí',
      },
      { heading: 'Corto', text: 'No' },
      { heading: '', text: 'Sigue' },
    ]
    const [[column]] = (await layOut([{ type: 'texts', title: 'Textos', texts }], size)) as [[Column]]
    expect(column.lines()).toBe(1)
  })

  test('Without a code, the kind of an outcome is beside its text', async () => {
    const outcomes = [{ code: '', kind: 'Capacidad', text: 'Contar', skills: [] }]
    const section: Section = { type: 'outcomes', title: 'Tabla', skillsLabel: 'ESCO', outcomes }
    const [[{ texts }]] = (await layOut([section], size)) as [[Column]]
    const [kind, text] = ['Capacidad', 'Contar'].map((one) => texts.find((each) => each.text === one)!)
    expect(Math.abs(kind!.top - text!.top)).toBeLessThan(6)
  })

  test('The titles have the main colour, and the line under them, the second one', async () => {
    const [page] = await pagesOf([filler(2), table(3)], size)
    for (const name of ['Antes', 'Tabla']) {
      const title = page!.texts.find(({ text }) => text === name)!
      expect(title.color).toBe(MAIN)
      const below = Array.from({ length: 24 }, (_, y) => page!.colourAt(title.right + 40, title.bottom + y))
      expect(below).toContain(SECOND)
    }
  })
})

test('In the last page, the two columns end at about the same height', async () => {
  for (const rows of [8, 15, 22, 40, 47]) {
    const pages = await layOut([table(rows)], PAGE)
    for (const columns of pages) {
      expect(columns, String(rows)).toHaveLength(2)
      const [left, right] = columns.map(bottomOf) as [number, number]
      // A row is as high as 70, and the last column can have one less, or two.
      expect(Math.abs(left - right), String(rows)).toBeLessThan(150)
    }
    // And the ones before are full.
    for (const [left] of pages.slice(0, -1)) expect(bottomOf(left!)).toBeGreaterThan(PAGE.height - 200)
  }
})
