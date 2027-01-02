import type { SKRSContext2D } from '@napi-rs/canvas'
import { laySection, stylesOf } from './detail-sections.ts'
import type { LaidSection, Piece } from './detail-sections.ts'
import type { DiplomaContent } from './diploma.ts'
import { drawLogo, fitLogo } from './logo.ts'
import type { LogoPicture } from './logo.ts'
import type { Palette, Size } from './sheet.ts'
import { blockOf, display, drawText, heightOf, largest, paragraph } from './text.ts'
import type { Style, TextBlock } from './text.ts'

// The pages behind the cover, that can be any: of the university, they only take its two colours, its name and its logo.
// A landscape page has two columns, because a line as wide as the paper is hard to read. A portrait one has one.

interface Sheet {
  /** Where each column starts. */
  columns: number[]
  width: number
  top: number
  bottom: number
}

interface Placed {
  piece: Piece
  x: number
  y: number
  /** With the line that separates it from the one before. */
  hasLine: boolean
}

type Page = Placed[]

const MARGIN = 72
const COLUMN_GAP = 56
/** Across the top edge of the paper, one under the other. */
const BANDS = { field: 20, accent: 6 }
/** With long names it is taller, and its letters are only a little smaller. */
const HEAD = { top: 52, height: 84, below: 30 }
const LOGO = { width: 320, height: HEAD.height }
/** Around a logo that is made for a dark background. */
const PLATE = 16
const FOOT = { above: 22, below: 34 }
/** At the right of the foot. */
const PAGE_NUMBER = 240
/** Between sections, and above and below each row. The second ones, only when with them there is a page less. */
const SPACES = [
  { gap: 30, space: 9 },
  { gap: 22, space: 5 },
]

export function layDetailPages(
  content: DiplomaContent,
  palette: Palette,
  logo: LogoPicture | undefined,
  size: Size,
): ((ctx: SKRSContext2D) => void)[] {
  const styles = stylesOf(palette)
  const inner = size.width - 2 * MARGIN
  const half = (inner - COLUMN_GAP) / 2
  const head = layHead(content, palette, logo, half)
  const issuer = paragraph(content.institution.name, styles.issuer, inner - PAGE_NUMBER)
  const foot = size.height - FOOT.below - issuer.height
  const isPortrait = size.height > size.width
  const sheet: Sheet = {
    columns: isPortrait ? [MARGIN] : [MARGIN, MARGIN + half + COLUMN_GAP],
    width: isPortrait ? inner : half,
    top: HEAD.top + head.height + HEAD.below,
    bottom: foot - FOOT.above,
  }
  const pages = SPACES.map(({ gap, space }) => {
    const place = { width: sheet.width, space, styles, palette }
    const sections = content.sections.map((section) => laySection(section, place))
    return paginate(sections, sheet, gap)
  }).reduce((usual, tight) => (tight.length < usual.length ? tight : usual))
  return pages.map((page, index) => (ctx) => {
    drawBands(ctx, palette, size.width)
    head.draw(ctx, MARGIN, HEAD.top)
    for (const placed of page) drawPlaced(ctx, placed, sheet.width)
    drawText(ctx, issuer, MARGIN, foot)
    const number = blockOf([content.pageOf(index + 2, pages.length + 1)], styles.label)
    drawText(ctx, number, size.width - MARGIN, foot, 'right')
  })
}

function drawBands(ctx: SKRSContext2D, { field, accent }: Palette, width: number) {
  ctx.fillStyle = field
  ctx.fillRect(0, 0, width, BANDS.field)
  ctx.fillStyle = accent
  ctx.fillRect(0, BANDS.field, width, BANDS.accent)
}

function drawPlaced(ctx: SKRSContext2D, { piece, x, y, hasLine }: Placed, width: number) {
  if (hasLine && piece.line) {
    ctx.fillStyle = piece.line.color
    ctx.fillRect(x, y, width, piece.line.width)
  }
  piece.draw(ctx, x, y)
}

/** At the left, who issues it. At the right, who has it, and what it is. */
function layHead(
  { institution, student, title }: DiplomaContent,
  palette: Palette,
  logo: LogoPicture | undefined,
  half: number,
): Piece {
  const { ink, tone } = palette
  const issuer = layIssuer(institution.name, palette, logo, half)
  const holder = largest(32, 26, HEAD.height, (size) => [
    display(student, { face: 'sansBold', size, leading: size * 1.25, color: ink }, half),
    paragraph(title, { face: 'sans', size: size * 0.7, leading: size * 0.95, color: tone }, half),
  ])
  const height = Math.max(HEAD.height, issuer.height, heightOf(holder))
  return {
    height,
    draw(ctx, x, y) {
      issuer.draw(ctx, x, y + (height - issuer.height) / 2)
      let top = y + (height - heightOf(holder)) / 2
      for (const block of holder) {
        drawText(ctx, block, x + half + COLUMN_GAP, top)
        top += block.height
      }
    },
  }
}

/** The logo and, if it does not have it inside, the name. */
function layIssuer(
  institution: string,
  { ink, field }: Palette,
  logo: LogoPicture | undefined,
  width: number,
): Piece {
  const plate = logo?.forDark ? PLATE : 0
  const size = logo && fitLogo(logo, { ...LOGO, height: LOGO.height - plate })
  const left = size ? size.width + plate + 24 : 0
  const style = (px: number): Style => ({ face: 'sansBold', size: px, leading: px * 1.2, color: ink })
  const name: TextBlock[] = logo?.wide
    ? []
    : largest(logo ? 26 : 32, 20, HEAD.height, (px) => [display(institution, style(px), width - left)])
  const height = Math.max(size?.height ?? 0, heightOf(name))
  return {
    height,
    draw(ctx, x, y) {
      for (const block of name) drawText(ctx, block, x + left, y + (height - block.height) / 2)
      if (!logo || !size) return
      const top = y + (height - size.height) / 2
      if (plate > 0) {
        // It hangs from the band, that is of the same colour.
        ctx.fillStyle = field
        ctx.fillRect(x - plate, 0, size.width + 2 * plate, top + size.height + plate)
      }
      drawLogo(ctx, logo, x, top, size)
    },
  }
}

/** In as few pages as possible, and in the last one the columns end at about the same height. */
function paginate(sections: LaidSection[], sheet: Sheet, gap: number): Page[] {
  const pages = fill(sections, sheet, gap, { from: 1, bottom: sheet.bottom })
  if (sheet.columns.length === 1) return pages
  // With less, a short section would be divided.
  const least = Math.max(100, ...sections.filter((each) => isShort(each, sheet)).map(wholeOf))
  for (let bottom = sheet.top + least; bottom < sheet.bottom; bottom += 8) {
    const even = fill(sections, sheet, gap, { from: pages.length, bottom })
    if (even.length === pages.length) return even
  }
  return pages
}

const wholeOf = ({ opening, rows }: LaidSection): number => heightOf([opening, ...rows])

const isShort = (section: LaidSection, { top, bottom }: Sheet): boolean =>
  wholeOf(section) < (bottom - top) / 2

/** Column after column. From the page `last.from` on, they can end before. */
function fill(
  sections: LaidSection[],
  sheet: Sheet,
  gap: number,
  last: { from: number; bottom: number },
): Page[] {
  const { columns, top, bottom } = sheet
  const pages: Page[] = []
  let column = columns.length
  let y = Infinity
  let limit = bottom
  const turn = () => {
    column += 1
    if (column >= columns.length) {
      pages.push([])
      column = 0
    }
    limit = pages.length < last.from ? bottom : last.bottom
    y = top
  }
  const put = (piece: Piece, hasLine = false) => {
    pages.at(-1)?.push({ piece, x: columns[column]!, y, hasLine })
    y += piece.height
  }
  for (const section of sections) {
    const { opening, rows } = section
    // A short section is not divided, and a long one starts with three rows at least.
    const start = isShort(section, sheet) ? wholeOf(section) : heightOf([opening, ...rows.slice(0, 3)])
    y += gap
    if (y + start > limit) turn()
    put(opening)
    rows.forEach((row, index) => {
      // The last row never goes alone to the next column.
      const together = index === rows.length - 2 ? rows.slice(index) : [row]
      const goesOn = index > 0 && y + heightOf(together) > limit
      if (goesOn) {
        turn()
        put(opening)
      }
      put(row, index > 0 && !goesOn)
    })
  }
  return pages
}
