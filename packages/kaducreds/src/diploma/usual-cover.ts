import type { SKRSContext2D } from '@napi-rs/canvas'
import type { DiplomaContent, Fact } from './diploma.ts'
import { drawLogo, fitLogo } from './logo.ts'
import type { LogoPicture } from './logo.ts'
import { PAGE } from './sheet.ts'
import type { Palette } from './sheet.ts'
import { baselineOf, chunk, display, drawText, fontOf, heightOf, largest, paragraph } from './text.ts'
import type { Style } from './text.ts'

/** The base line of the initial and of the last line of text. */
const BASE = 1140
const MARK = {
  /** Width of the field of colour. */
  edge: 460,
  /** Width of the band that closes the sheet of a whole programme at the other side. */
  closing: 36,
  /** The most that the initial takes at each side of the edge. */
  reach: 365,
  /** The largest size of the letter. */
  size: 840,
  /** Limit for the letters that go below the base line, such as `J` and `Q`. */
  lowest: 1190,
}
const COLUMN = { left: 880, right: 1664, width: 784 }
const FACT_SIZES = [
  [33, 40],
  [30, 32],
  [27, 24],
] as const
const HEAD = { top: 96, height: 112 }

export function drawUsualCover(
  ctx: SKRSContext2D,
  content: DiplomaContent,
  palette: Palette,
  logo: LogoPicture | undefined,
) {
  drawMark(ctx, content, palette)
  drawInstitution(ctx, content.institution.name, palette, logo)
  const foot = layFoot(content, palette)
  const headIsEmpty = logo?.wide && logo.forDark
  drawSpeech(ctx, content, palette, headIsEmpty ? HEAD.top : HEAD.top + HEAD.height + 60, foot.top - 60)
  foot.draw(ctx)
}

/** A field of colour and, across its edge, the initial of the student, which swaps colours with it. */
function drawMark(ctx: SKRSContext2D, content: DiplomaContent, palette: Palette) {
  const { edge, closing, reach, lowest } = MARK
  ctx.fillStyle = palette.field
  ctx.fillRect(0, 0, edge, PAGE.height)
  if (content.scope === 'programme') {
    ctx.fillStyle = palette.accent
    ctx.fillRect(PAGE.width - closing, 0, closing, PAGE.height)
  }
  const letter = [...content.student.trim().normalize('NFC')][0]?.toLocaleUpperCase(content.language) ?? ''
  ctx.textAlign = 'left'
  ctx.font = fontOf({ face: 'serifBold', size: 1000 })
  const box = ctx.measureText(letter)
  const [left, right] = [box.actualBoundingBoxLeft / 1000, box.actualBoundingBoxRight / 1000]
  const size = Math.min(MARK.size, (2 * reach) / (left + right))
  const x = edge + ((left - right) / 2) * size
  const y = Math.min(BASE, lowest - (box.actualBoundingBoxDescent / 1000) * size)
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

function drawInstitution(ctx: SKRSContext2D, institution: string, { ink }: Palette, logo?: LogoPicture) {
  let x = COLUMN.left
  if (logo) {
    const { forDark, wide } = logo
    const width = wide ? (forDark ? MARK.edge - 160 : 420) : 130
    const size = fitLogo(logo, { width, height: HEAD.height })
    drawLogo(ctx, logo, forDark ? 80 : x, HEAD.top + (HEAD.height - size.height) / 2, size)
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
