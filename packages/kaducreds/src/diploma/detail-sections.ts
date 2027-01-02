import type { SKRSContext2D } from '@napi-rs/canvas'
import type { Paragraph, Section } from './diploma.ts'
import type { Palette } from './sheet.ts'
import { baselineOf, blockOf, chunk, display, drawText, heightOf, paragraph, widthOf } from './text.ts'
import type { Style, TextBlock } from './text.ts'

/** Something that is never divided between two columns of the page. It is drawn from its left top corner. */
export interface Piece {
  height: number
  draw: (ctx: SKRSContext2D, x: number, y: number) => void
  /** Between it and the row before, if it is in the same column. */
  line?: Line | undefined
}

interface Line {
  color: string
  width: number
}

export interface LaidSection {
  /** The title and, in a table, the names of its columns. It is repeated in each column of the page that the section takes. */
  opening: Piece
  rows: Piece[]
}

/** What the sections need to know of the page. */
export interface Place {
  /** Of a column of the page. */
  width: number
  /** Above and below each row. */
  space: number
  styles: Styles
  palette: Palette
}

interface Field {
  header?: string
  align?: 'left' | 'right'
  /** The most that it can take. The ones without it share what the others leave. */
  most?: number
}

interface PlacedField {
  align: 'left' | 'right'
  width: number
  x: number
}

/** Texts one under the other. */
type Cell = [text: string, style: Style][]

type Styles = ReturnType<typeof stylesOf>

const FIELD_GAP = 24
const TITLE_LINE = 3
/** Three in a column of a landscape page, and four in a portrait one. */
const LEAST_FACT = 240
/** Taller rows are divided. Lines of 28 and of 24 end together here, so the division is not seen. */
const TALLEST = 336

export function stylesOf({ ink, quiet, tone }: Palette) {
  return {
    title: { face: 'sansBold', size: 25, leading: 32, color: tone },
    total: { face: 'sansBold', size: 32, leading: 40, color: tone },
    strong: { face: 'sansBold', size: 20, leading: 28, color: ink },
    text: { face: 'sans', size: 20, leading: 28, color: ink },
    small: { face: 'sans', size: 17, leading: 24, color: ink },
    label: { face: 'sans', size: 17, leading: 24, color: quiet },
    issuer: { face: 'sansBold', size: 17, leading: 24, color: ink },
  } satisfies Record<string, Style>
}

export function laySection(section: Section, place: Place): LaidSection {
  const { header, rows } = layBody(section, place)
  const title = layTitle(section.title, place)
  const opening: Piece = {
    height: title.height + (header?.height ?? 0),
    draw(ctx, x, y) {
      title.draw(ctx, x, y)
      header?.draw(ctx, x, y + title.height)
    },
  }
  return { opening, rows }
}

function layTitle(text: string, { width, styles, palette }: Place): Piece {
  const title = display(text, styles.title, width)
  const top = title.height + 6
  return {
    height: top + TITLE_LINE,
    draw(ctx, x, y) {
      drawText(ctx, title, x, y)
      ctx.fillStyle = palette.accent
      ctx.fillRect(x, y + top, width, TITLE_LINE)
    },
  }
}

interface Body {
  header?: Piece | undefined
  rows: Piece[]
}

function layBody(section: Section, place: Place): Body {
  const { strong, text, small, label, total } = place.styles
  switch (section.type) {
    case 'facts': {
      const cells = section.facts.map((fact): Cell => [
        [fact.label, label],
        [fact.value, text],
      ])
      return {
        rows: [...layFacts(cells, place), ...(section.texts ?? []).flatMap((each) => layText(each, place))],
      }
    }
    case 'texts':
      return { rows: section.texts.flatMap((each) => layText(each, place)) }
    case 'outcomes': {
      const rows = section.outcomes.map((each): Cell[] => [
        // Without a code, the kind is beside the first line of the text, and not under an empty one.
        [...(each.code ? [[each.code, strong] as Cell[number]] : []), [each.kind, label]],
        [[each.text, text]],
        each.skills.map((skill) => [skill, small]),
      ])
      const hasSkills = section.outcomes.some(({ skills }) => skills.length > 0)
      const skills: Field = {
        ...(hasSkills && { header: section.skillsLabel }),
        most: Math.min(275, place.width * 0.32),
      }
      return layTable([{ most: 170 }, {}, skills], rows, place)
    }
    case 'assessment': {
      const { part, weight, grade } = section.columns
      const fields: Field[] = [
        { header: part },
        { header: weight, most: 140, align: 'right' },
        { header: grade, most: 200, align: 'right' },
      ]
      const rows = section.parts.map((each): Cell[] => [
        [[each.text, text]],
        [[each.weight ?? '', text]],
        [[each.grade, strong]],
      ])
      const { total: final } = section
      const last: Cell[] | undefined = final && [[[final.label, strong]], [], [[final.grade, total]]]
      return layTable(fields, rows, place, last)
    }
    case 'units': {
      const { unit, credits, date, grade } = section.columns
      const fields: Field[] = [
        { most: 120 },
        { header: unit },
        { header: credits, most: 120 },
        { header: date, most: 190 },
        { header: grade, most: 200, align: 'right' },
      ]
      const rows = section.units.map((each): Cell[] => [
        [[each.code, text]],
        [[each.title, strong]],
        [[each.credits, text]],
        [[each.date, text]],
        [[each.grade, strong]],
      ])
      return layTable(fields, rows, place)
    }
  }
}

/** As many in each row as they fit. */
function layFacts(cells: Cell[], place: Place): Piece[] {
  const { width } = place
  const count = Math.floor((width + FIELD_GAP) / (LEAST_FACT + FIELD_GAP))
  const same = Array.from({ length: count }, (): Field => ({}))
  const fields = shareWidth(same, [], width)
  return chunk(cells, count).flatMap((row) => {
    const placed = fields.slice(0, row.length)
    // The last one of all has what is free at its right: it uses to be the longest.
    const last = placed.pop()!
    return layRow(row, [...placed, { ...last, width: width - last.x }], place)
  })
}

function layTable(fields: Field[], cells: Cell[][], place: Place, total?: Cell[]): Body {
  const { styles, palette } = place
  const names = fields.map(({ header }): Cell => (header ? [[header, styles.label]] : []))
  const placed = shareWidth(fields, [names, ...cells, total ?? []], place.width)
  const rows = cells.flatMap((row) => layRow(row, placed, place))
  if (total) rows.push(...layRow(total, placed, place, { color: palette.ink, width: 2 }))
  const hasNames = names.some((cell) => cell.length > 0)
  return { header: hasNames ? layNames(names, placed, place) : undefined, rows }
}

function layNames(names: Cell[], placed: PlacedField[], place: Place): Piece {
  const [row] = layRow(names, placed, place)
  const { height, draw } = row!
  return {
    height: height + 1,
    draw(ctx, x, y) {
      draw(ctx, x, y)
      ctx.fillStyle = place.palette.rule
      ctx.fillRect(x, y + height, place.width, 1)
    },
  }
}

/** Each field is as wide as its longest text, up to its limit, and the ones without limit take the rest. */
function shareWidth(fields: Field[], rows: Cell[][], total: number): PlacedField[] {
  const natural = fields.map(({ most }, index) => {
    const widths = rows.flatMap((row) => row[index] ?? []).map(([text, style]) => widthOf(text, style))
    return most === undefined ? undefined : Math.min(most, Math.ceil(Math.max(0, ...widths)))
  })
  const taken = natural.reduce<number>((sum, width) => sum + (width ?? 0), FIELD_GAP * (fields.length - 1))
  const rest = (total - taken) / natural.filter((width) => width === undefined).length
  let x = 0
  return fields.map(({ align = 'left' }, index) => {
    const width = natural[index] ?? rest
    const field = { align, width, x: align === 'right' ? x + width : x }
    x += width + FIELD_GAP
    return field
  })
}

function layRow(
  cells: Cell[],
  fields: PlacedField[],
  { space, palette }: Place,
  line: Line = { color: palette.rule, width: 1 },
): Piece[] {
  const stacks = fields.map(({ align, width, x }, index) => {
    const blocks = (cells[index] ?? []).map(([text, style]) => paragraph(text, style, width))
    return { align, x, parts: divide(blocks) }
  })
  const count = Math.max(...stacks.map(({ parts }) => parts.length))
  return Array.from({ length: count }, (_, part) => {
    const above = part === 0 ? space : 0
    const below = part === count - 1 ? space : 0
    const own = stacks.map(({ align, x, parts }) => ({ align, x, blocks: parts[part] ?? [] }))
    return { ...layPart(own, { above, below }), line: part === 0 ? line : undefined }
  })
}

/** Texts of a cell in parts that fit in a page. */
function divide(blocks: TextBlock[]): TextBlock[][] {
  if (heightOf(blocks) <= TALLEST) return [blocks]
  const parts: TextBlock[][] = []
  let part: TextBlock[] = []
  for (const block of blocks.flatMap(({ lines, style }) => lines.map((line) => blockOf([line], style)))) {
    if (heightOf([...part, block]) > TALLEST) {
      parts.push(part)
      part = []
    }
    part.push(block)
  }
  return [...parts, part]
}

function layPart(
  cells: { align: 'left' | 'right'; x: number; blocks: TextBlock[] }[],
  space: { above: number; below: number },
): Piece {
  const stacks = cells.map((cell) => ({
    ...cell,
    base: cell.blocks[0] ? baselineOf(cell.blocks[0].style) : 0,
  }))
  // The first lines of all the cells stand on the same base line, whatever their size.
  const base = Math.max(...stacks.map((stack) => stack.base))
  const tallest = Math.max(...stacks.map((stack) => base - stack.base + heightOf(stack.blocks)))
  return {
    // Without decimals: the lines between the rows are as thin as a pixel.
    height: Math.ceil(tallest) + space.above + space.below,
    draw(ctx, left, y) {
      for (const { align, x, blocks, base: own } of stacks) {
        let top = y + space.above + base - own
        for (const block of blocks) {
          drawText(ctx, block, left + x, top, align)
          top += block.height
        }
      }
    },
  }
}

/** Line by line, so a long text can go on in the next column, but never with a line alone in one of them. */
function layText({ heading, text }: Paragraph, { width, space, styles, palette }: Place): Piece[] {
  const left = heading === undefined ? 0 : Math.min(240, width * 0.27) + FIELD_GAP
  const side = paragraph(heading ?? '', styles.label, left - FIELD_GAP)
  const { lines } = paragraph(text, styles.text, width - left)
  const shift = baselineOf(styles.text) - baselineOf(styles.label)
  const first = Math.max(2, side.lines.length)
  const last = Math.max(first, lines.length - 2)
  const middle = lines.slice(first, last).map((line) => [line])
  const groups = [lines.slice(0, first), ...middle, lines.slice(last)].filter((group) => group.length > 0)
  return groups.map((group, index) => {
    const block: TextBlock = blockOf(group, styles.text)
    const isFirst = index === 0
    const above = isFirst ? space : 0
    const below = index === groups.length - 1 ? space : 0
    const tallest = isFirst ? Math.max(block.height, side.height + shift) : block.height
    return {
      height: Math.ceil(tallest) + above + below,
      // The one without a name goes on with the one before.
      line: isFirst && heading !== '' ? { color: palette.rule, width: 1 } : undefined,
      draw(ctx, x, y) {
        if (isFirst) drawText(ctx, side, x, y + above + shift)
        drawText(ctx, block, x + left, y + above)
      },
    }
  })
}
