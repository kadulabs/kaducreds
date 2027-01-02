import type { SKRSContext2D } from '@napi-rs/canvas'
import type { DiplomaContent, Section } from './diploma.ts'
import { drawMark } from './sheet.ts'
import type { Palette } from './sheet.ts'
import {
  baselineOf,
  blockOf,
  chunk,
  display,
  drawText,
  heightOf,
  largest,
  paragraph,
  widthOf,
} from './text.ts'
import type { Style, TextBlock } from './text.ts'

/** Something that is never divided between two pages. */
interface Piece {
  height: number
  draw: (ctx: SKRSContext2D, y: number) => void
}

interface Body {
  header?: Piece | undefined
  pieces: Piece[]
}

interface LaidSection {
  /** It is repeated in each page that the section takes. */
  opening: Piece
  /** The title is beside the content, which can be shorter. */
  titleHeight: number
  pieces: Piece[]
}

interface Column {
  header?: string
  align?: 'left' | 'right'
  /** The most that it can take. The columns without it share what the others leave. */
  most?: number
}

/** Texts one under the other. */
type Cell = [text: string, style: Style][]

type Styles = ReturnType<typeof stylesOf>

const MARK = { edge: 72, closing: 18, reach: 54, size: 132, base: 146, lowest: 168 }
const LEFT = 176
const BODY = 500
const RIGHT = 1664
const HEAD_TOP = 76
const TOP = 204
const BOTTOM = 1126
const FOOT_TOP = 1160
/** At its right there is the number of the page. */
const FOOT_WIDTH = 1240
const TITLE_WIDTH = 294
const HEADING_WIDTH = 270
const TEXT_WIDTH = 860
const COLUMN_GAP = 36
const ROW_SPACE = 13
const SECTION_GAP = 46
/** Taller rows are divided. Lines of 30 and of 26 end together here, so the division is not seen. */
const TALLEST = 390
const BLANK: Piece = { height: ROW_SPACE, draw() {} }

export function layDetailPages(content: DiplomaContent, palette: Palette): ((ctx: SKRSContext2D) => void)[] {
  const styles = stylesOf(palette)
  const pages = paginate(content.sections.map((section) => laySection(section, styles, palette)))
  return pages.map((pieces, index) => (ctx) => {
    drawFrame(ctx, content, palette, styles, content.pageOf(index + 2, pages.length + 1))
    for (const { piece, y } of pieces) piece.draw(ctx, y)
  })
}

function stylesOf({ ink, quiet, tone }: Palette) {
  return {
    title: { face: 'serif', size: 30, leading: 34, color: tone },
    name: { face: 'serif', size: 26, leading: 30, color: ink },
    total: { face: 'serifBold', size: 40, leading: 48, color: tone },
    strong: { face: 'sansBold', size: 20, leading: 30, color: ink },
    text: { face: 'sans', size: 20, leading: 30, color: ink },
    small: { face: 'sans', size: 17, leading: 26, color: ink },
    label: { face: 'sans', size: 17, leading: 26, color: quiet },
  } satisfies Record<string, Style>
}

function drawFrame(
  ctx: SKRSContext2D,
  content: DiplomaContent,
  palette: Palette,
  styles: Styles,
  pageOf: string,
) {
  drawMark(ctx, content, palette, MARK)
  let y = HEAD_TOP
  const head = largest(34, 12, TOP - HEAD_TOP - 24, (size) => [
    display(content.student, { face: 'serif', size, leading: size * 1.24, color: palette.ink }, RIGHT - LEFT),
    display(
      content.title,
      { face: 'serif', size: size * 0.7, leading: size * 0.88, color: palette.tone },
      RIGHT - LEFT,
    ),
  ])
  for (const block of head) {
    drawText(ctx, block, LEFT, y)
    y += block.height
  }
  drawText(ctx, paragraph(content.institution.name, styles.label, FOOT_WIDTH), LEFT, FOOT_TOP)
  drawText(ctx, blockOf([pageOf], styles.label), RIGHT, FOOT_TOP, 'right')
}

function paginate(sections: LaidSection[]) {
  const pages: { piece: Piece; y: number }[][] = []
  let y = Infinity
  const turn = () => {
    pages.push([])
    y = TOP
  }
  const put = (piece: Piece) => {
    pages.at(-1)?.push({ piece, y })
    y += piece.height
  }
  for (const { opening, titleHeight, pieces } of sections) {
    // A short section is not divided, and a long one starts with three rows at least.
    const whole = heightOf([opening, ...pieces])
    const start = whole < (BOTTOM - TOP) / 2 ? whole : heightOf([opening, ...pieces.slice(0, 3)])
    y += SECTION_GAP
    if (y + Math.max(start, titleHeight) > BOTTOM) turn()
    let titleBottom = y + titleHeight
    put(opening)
    pieces.forEach((piece, index) => {
      // The last row never goes alone to the next page.
      const together = index === pieces.length - 2 ? pieces.slice(index) : [piece]
      if (index > 0 && y + heightOf(together) > BOTTOM) {
        turn()
        titleBottom = y + titleHeight
        put(opening)
      }
      put(piece)
    })
    y = Math.max(y, titleBottom)
  }
  return pages
}

function laySection(section: Section, styles: Styles, palette: Palette): LaidSection {
  const { header, pieces } = layBody(section, styles, palette)
  const title = display(section.title, styles.title, TITLE_WIDTH)
  const opening: Piece = {
    height: header?.height ?? 0,
    draw(ctx, y) {
      ctx.fillStyle = palette.ink
      ctx.fillRect(LEFT, y, RIGHT - LEFT, 2)
      drawText(ctx, title, LEFT, y + ROW_SPACE)
      header?.draw(ctx, y)
    },
  }
  return { opening, titleHeight: title.height + 2 * ROW_SPACE, pieces }
}

function layBody(section: Section, styles: Styles, palette: Palette): Body {
  const { name, strong, text, small, label, total } = styles
  switch (section.type) {
    case 'facts': {
      const cells = section.facts.map((fact): Cell => [
        [fact.label, label],
        [fact.value, text],
      ])
      const columns = shareWidth([{}, {}, {}], [])
      const rows = chunk(cells, columns.length).flatMap((row) => layRow(row, columns))
      const texts = (section.texts ?? []).flatMap((each) => layText(each, styles))
      return { pieces: texts.length > 0 ? [...rows, BLANK, ...texts] : rows }
    }
    case 'texts': {
      return { header: BLANK, pieces: section.texts.flatMap((each) => layText(each, styles)) }
    }
    case 'outcomes': {
      const rows = section.outcomes.map((each): Cell[] => [
        // Without a code, the kind is beside the first line of the text, and not under an empty one.
        [...(each.code ? [[each.code, strong] as Cell[number]] : []), [each.kind, label]],
        [[each.text, text]],
        each.skills.map((skill) => [skill, small]),
      ])
      const hasSkills = section.outcomes.some(({ skills }) => skills.length > 0)
      const skills: Column = { ...(hasSkills && { header: section.skillsLabel }), most: 400 }
      return layTable([{ most: 190 }, {}, skills], rows, styles, palette)
    }
    case 'assessment': {
      const { part, weight, grade } = section.columns
      const columns: Column[] = [
        { header: part },
        { header: weight, most: 200, align: 'right' },
        { header: grade, most: 260, align: 'right' },
      ]
      const rows = section.parts.map((each): Cell[] => [
        [[each.text, text]],
        [[each.weight ?? '', text]],
        [[each.grade, name]],
      ])
      const { total: final } = section
      const last: Cell[] | undefined = final && [[[final.label, strong]], [], [[final.grade, total]]]
      return layTable(columns, rows, styles, palette, last)
    }
    case 'units': {
      const { unit, credits, date, grade } = section.columns
      const columns: Column[] = [
        { most: 120 },
        { header: unit },
        { header: credits, most: 160 },
        { header: date, most: 260 },
        { header: grade, most: 260, align: 'right' },
      ]
      const rows = section.units.map((each): Cell[] => [
        [[each.code, strong]],
        [[each.title, name]],
        [[each.credits, text]],
        [[each.date, text]],
        [[each.grade, name]],
      ])
      return layTable(columns, rows, styles, palette)
    }
  }
}

function layTable(
  columns: Column[],
  rows: Cell[][],
  { label }: Styles,
  palette: Palette,
  total?: Cell[],
): Body {
  const headers = columns.map(({ header }): Cell => (header ? [[header, label]] : []))
  const placed = shareWidth(columns, [headers, ...rows, total ?? []])
  const pieces = rows.flatMap((cells) => layRow(cells, placed, { color: palette.rule, width: 1 }))
  if (total) pieces.push(...layRow(total, placed, { color: palette.ink, width: 2 }))
  const [header] = layRow(headers, placed)
  return { header, pieces }
}

/** Each column is as wide as its longest text, up to its limit, and the ones without limit take the rest. */
function shareWidth(columns: Column[], rows: Cell[][]) {
  const natural = columns.map(({ most }, index) => {
    const widths = rows.flatMap((row) => row[index] ?? []).map(([text, style]) => widthOf(text, style))
    return most === undefined ? undefined : Math.min(most, Math.ceil(Math.max(0, ...widths)))
  })
  const taken = natural.reduce<number>((sum, width) => sum + (width ?? 0), COLUMN_GAP * (columns.length - 1))
  const rest = (RIGHT - BODY - taken) / natural.filter((width) => width === undefined).length
  let x = BODY
  return columns.map(({ align = 'left' }, index) => {
    const width = natural[index] ?? rest
    const column = { align, width, x: align === 'right' ? x + width : x }
    x += width + COLUMN_GAP
    return column
  })
}

interface Line {
  color: string
  width: number
}

function layRow(cells: Cell[], columns: ReturnType<typeof shareWidth>, line?: Line): Piece[] {
  const stacks = columns.map(({ align, width, x }, index) => {
    const blocks = (cells[index] ?? []).map(([text, style]) => paragraph(text, style, width))
    return { align, x, parts: divide(blocks) }
  })
  const count = Math.max(...stacks.map(({ parts }) => parts.length))
  return Array.from({ length: count }, (_, part) => {
    const above = part === 0 ? ROW_SPACE : 0
    const below = part === count - 1 ? ROW_SPACE : 0
    const own = stacks.map(({ align, x, parts }) => ({ align, x, blocks: parts[part] ?? [] }))
    return layPart(own, { above, below }, part === 0 ? line : undefined)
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
  line: Line | undefined,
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
    draw(ctx, y) {
      if (line) {
        ctx.fillStyle = line.color
        ctx.fillRect(BODY, y, RIGHT - BODY, line.width)
      }
      for (const { align, x, blocks, base: own } of stacks) {
        let top = y + space.above + base - own
        for (const block of blocks) {
          drawText(ctx, block, x, top, align)
          top += block.height
        }
      }
    },
  }
}

/** Line by line, so a long text can go on in the next page, but never with a line alone in one of them. */
function layText({ heading, text }: { heading?: string; text: string }, styles: Styles): Piece[] {
  const side = paragraph(heading ?? '', styles.strong, HEADING_WIDTH)
  const { lines } = paragraph(text, styles.text, TEXT_WIDTH)
  const x = heading === undefined ? BODY : RIGHT - TEXT_WIDTH
  const first = Math.max(2, side.lines.length)
  const last = Math.max(first, lines.length - 2)
  const middle = lines.slice(first, last).map((line) => [line])
  const groups = [lines.slice(0, first), ...middle, lines.slice(last)].filter((group) => group.length > 0)
  return groups.map((group, index) => {
    const block: TextBlock = blockOf(group, styles.text)
    const height = index === 0 ? Math.max(block.height, side.height) : block.height
    return {
      height: height + (index === groups.length - 1 ? 2 * ROW_SPACE : 0),
      draw(ctx, y) {
        if (index === 0) drawText(ctx, side, BODY, y)
        drawText(ctx, block, x, y)
      },
    }
  })
}
