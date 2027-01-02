import { createCanvas, loadImage } from '@napi-rs/canvas'
import type { Canvas, SKRSContext2D } from '@napi-rs/canvas'
import type { Logo } from '../institution.ts'
import type { DiplomaContent, Fact } from './diploma.ts'
import { drawMark } from './sheet.ts'
import type { Palette } from './sheet.ts'
import { baselineOf, chunk, display, drawText, heightOf, largest, paragraph } from './text.ts'
import type { Style } from './text.ts'

export interface LogoPicture {
  picture: Canvas
  forDark: boolean
  /** It has the name of the university inside. */
  wide: boolean
}

/** The base line of the initial and of the last line of text. */
const BASE = 1140
const MARK = { edge: 460, closing: 36, reach: 365, size: 840, base: BASE, lowest: 1190 }
const COLUMN = { left: 880, right: 1664, width: 784 }
const FACT_SIZES = [
  [33, 40],
  [30, 32],
  [27, 24],
] as const
const HEAD = { top: 96, height: 112 }

/** An SVG drawn directly in a PDF becomes a picture of 72 dpi, so it is drawn here first, large. */
export async function loadLogo({ image, forDark }: Logo): Promise<LogoPicture> {
  const drawing = await loadImage(image)
  const scale = 1400 / Math.max(drawing.width, drawing.height)
  const picture = createCanvas(drawing.width * scale, drawing.height * scale)
  picture.getContext('2d').drawImage(drawing, 0, 0, picture.width, picture.height)
  return { picture, forDark, wide: drawing.width / drawing.height >= 2.5 }
}

export function drawUsualCover(
  ctx: SKRSContext2D,
  content: DiplomaContent,
  palette: Palette,
  logo: LogoPicture | undefined,
) {
  drawMark(ctx, content, palette, MARK)
  drawInstitution(ctx, content.institution.name, palette, logo)
  const foot = layFoot(content, palette)
  const headIsEmpty = logo?.wide && logo.forDark
  drawSpeech(ctx, content, palette, headIsEmpty ? HEAD.top : HEAD.top + HEAD.height + 60, foot.top - 60)
  foot.draw(ctx)
}

function drawInstitution(ctx: SKRSContext2D, institution: string, { ink }: Palette, logo?: LogoPicture) {
  let x = COLUMN.left
  if (logo) {
    const { picture, forDark, wide } = logo
    const width = wide ? (forDark ? MARK.edge - 160 : 420) : 130
    const scale = Math.min(width / picture.width, HEAD.height / picture.height)
    const size = { width: picture.width * scale, height: picture.height * scale }
    const y = HEAD.top + (HEAD.height - size.height) / 2
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(picture, forDark ? 80 : x, y, size.width, size.height)
    if (wide) return
    if (!forDark) x += size.width + 28
  }
  const [name] = largest(logo ? 40 : 54, 24, HEAD.height, (size) => [
    display(institution, { face: 'serifBold', size, leading: size * 1.12, color: ink }, COLUMN.right - x),
  ])
  if (name) drawText(ctx, name, x, HEAD.top + (HEAD.height - name.height) / 2)
}

/** The sentence that the university says, «certifica que … ha superado …», as large as it fits. */
function drawSpeech(
  ctx: SKRSContext2D,
  content: DiplomaContent,
  palette: Palette,
  top: number,
  bottom: number,
) {
  const { ink, quiet, tone } = palette
  const { left, width } = COLUMN
  const link: Style = { face: 'serifItalic', size: 38, leading: 50, color: quiet }
  const kind: Style = { face: 'sansBold', size: 24, leading: 34, color: ink }
  // The first one leaves room for the sign of `Ñ`.
  const gaps = [16, 18, 8, 18, 0]
  const room = bottom - top - 60
  const blocks = largest(106, 24, room, (size) => [
    display(content.certifies, link, width),
    display(content.student, { face: 'serif', size, leading: size * 1.04, color: ink }, width),
    display(content.hasPassed, link, width),
    display(content.title, { face: 'serif', size: size * 0.68, leading: size * 0.76, color: tone }, width),
    display(content.kind, kind, width),
  ])
  let y = top + (room - heightOf(blocks)) / 2
  blocks.forEach((block, index) => {
    drawText(ctx, block, left, y)
    y += block.height + (gaps[index] ?? 0)
  })
}

/** The facts and the notice, from the bottom up. */
function layFoot(content: DiplomaContent, palette: Palette) {
  const style: Style = { face: 'sans', size: 17, leading: 25, color: palette.quiet }
  const notice = paragraph(content.notice, style, COLUMN.width)
  const noticeTop = BASE - baselineOf(style) - notice.height + style.leading
  const rows = layFacts(content.facts, palette)
  const top = Math.round(noticeTop - 48 - heightOf(rows))
  const draw = (ctx: SKRSContext2D) => {
    ctx.fillStyle = palette.rule
    ctx.fillRect(COLUMN.left, top, COLUMN.width, 2)
    let y = top + 24
    for (const { cells, height } of rows) {
      for (const { x, label, value } of cells) {
        drawText(ctx, label, x, y)
        drawText(ctx, value, x, y + label.height)
      }
      y += height
    }
    drawText(ctx, notice, COLUMN.left, noticeTop)
  }
  return { top, draw }
}

/** In one row or, if they don't fit although they are a little smaller, in two. */
function layFacts(facts: Fact[], palette: Palette) {
  const half = Math.ceil(facts.length / 2)
  for (const columns of [facts.length, half]) {
    for (const [size, gap] of FACT_SIZES) {
      const { rows, right } = layColumns(facts, palette, columns, size, gap, COLUMN.width)
      if (right <= COLUMN.right) return rows
    }
  }
  const [size, gap] = FACT_SIZES[2]
  return layColumns(facts, palette, half, size, gap, (COLUMN.width + gap) / half - gap).rows
}

function layColumns(
  facts: Fact[],
  { ink, quiet }: Palette,
  columns: number,
  size: number,
  gap: number,
  width: number,
) {
  const cells = facts.map((fact) => ({
    label: display(fact.label, { face: 'sans', size: 18, leading: 26, color: quiet }, width),
    value: display(fact.value, { face: 'serif', size, leading: size + 9, color: ink }, width),
    x: COLUMN.left,
  }))
  let right = COLUMN.left - gap
  for (let column = 0; column < columns; column++) {
    const inColumn = cells.filter((_, index) => index % columns === column)
    for (const cell of inColumn) cell.x = right + gap
    right += gap + Math.max(...inColumn.flatMap((cell) => [cell.label.width, cell.value.width]))
  }
  const rows = chunk(cells, columns).map((row) => ({
    cells: row,
    height: Math.max(...row.map((cell) => cell.label.height + cell.value.height)) + 18,
  }))
  return { rows, right }
}
