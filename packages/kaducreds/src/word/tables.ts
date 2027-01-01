import { SaxesParser, type SaxesTagPlain } from '@rubensworks/saxes'
import { KaducredsError } from '../errors.ts'
import { readZip } from './zip.ts'

/**
 * The paragraphs of a cell, without the empty ones. Joined with the one over it, it has the same as that one. If it takes more
 * columns, the other ones are empty.
 */
export type Cell = readonly string[]
export type Table = readonly (readonly Cell[])[]

/** Some hundred times the longest programme. Without a limit, a small file could fill the memory. */
const MOST_BYTES = 64 * 1024 * 1024
/** The old `.doc`, and also a `.docx` with a password. */
const OLD_WORD = Buffer.from('d0cf11e0a1b11ae1', 'hex')

/** The tables of a Word document, in order. The ones that are inside a cell of another one, too. */
export function readTables(content: Uint8Array): Table[] {
  const file = Buffer.from(content.buffer, content.byteOffset, content.byteLength)
  if (file.subarray(0, OLD_WORD.length).equals(OLD_WORD))
    throw new KaducredsError('word-not-readable', { why: 'old-or-encrypted' })
  let xml: string | undefined
  try {
    const open = readZip(file, MOST_BYTES)
    xml = open(mainPart(open('_rels/.rels')?.toString('utf8')))?.toString('utf8')
  } catch {
    throw new KaducredsError('word-not-readable', { why: 'broken' })
  }
  if (xml === undefined) throw new KaducredsError('word-not-readable', { why: 'another-kind' })
  try {
    return tablesOf(xml)
  } catch {
    throw new KaducredsError('word-not-readable', { why: 'broken' })
  }
}

/** Almost always it is called like this, but it is the document who says it. */
function mainPart(relations = ''): string {
  let target = 'word/document.xml'
  parse(relations, {
    open: ({ name, attributes }) => {
      if (name === 'Relationship' && attributes['Type']?.endsWith('/officeDocument'))
        target = attributes['Target']?.replace(/^\//, '') ?? target
    },
  })
  return target
}

interface Events {
  open?(tag: SaxesTagPlain): void
  close?(tag: SaxesTagPlain): void
  text?(text: string): void
}
function parse(xml: string, { open, close, text }: Events): void {
  if (!xml) return
  const parser = new SaxesParser()
  // Without this, an XML that is wrong would be read until the mistake, as if it ended there.
  parser.on('error', (error) => {
    throw error
  })
  if (open) parser.on('opentag', open)
  if (close) parser.on('closetag', close)
  if (text) parser.on('text', text)
  parser.write(xml).close()
}

/** What is not the text of the document: what has been deleted, its older version, and the drawings. */
const LEFT_OUT = ['w:del', 'w:moveFrom', 'mc:Fallback', 'w:drawing', 'w:pict', 'w:object']

interface OpenCell {
  paragraphs: string[]
  columns: number
  /** It is joined with the one over it. */
  continues: boolean
}
interface OpenTable {
  rows: Cell[][]
  row: Cell[]
  rowDeleted: boolean
  cell: OpenCell | undefined
}

function tablesOf(xml: string): Table[] {
  const tables: OpenTable[] = []
  const inside: OpenTable[] = []
  /** For each content control, if it only has the text that says what to write there. */
  const controls: boolean[] = []
  let leftOut = 0
  let paragraph: string | undefined
  let reading = false
  const add = (text: string): void => {
    if (paragraph !== undefined && !controls.includes(true)) paragraph += text
  }

  parse(xml, {
    open: ({ name, attributes }) => {
      if (leftOut > 0 || LEFT_OUT.includes(name)) {
        // A row that has been deleted is marked like this, without anything inside.
        if (name === 'w:del' && leftOut === 0 && paragraph === undefined) {
          const table = inside.at(-1)
          if (table && !table.cell) table.rowDeleted = true
        }
        leftOut++
        return
      }
      const table = inside.at(-1)
      switch (name) {
        case 'w:tbl': {
          const opened: OpenTable = { rows: [], row: [], rowDeleted: false, cell: undefined }
          tables.push(opened)
          inside.push(opened)
          break
        }
        case 'w:tr':
          if (table) Object.assign(table, { row: [], rowDeleted: false })
          break
        case 'w:tc':
          if (table) table.cell = { paragraphs: [], columns: 1, continues: false }
          break
        case 'w:gridSpan':
          if (table?.cell) table.cell.columns = Math.min(Number(attributes['w:val']) || 1, 100)
          break
        case 'w:vMerge':
          if (table?.cell) table.cell.continues = attributes['w:val'] !== 'restart'
          break
        case 'w:sdt':
          controls.push(false)
          break
        case 'w:showingPlcHdr':
          if (controls.length > 0 && attributes['w:val'] !== '0' && attributes['w:val'] !== 'false')
            controls[controls.length - 1] = true
          break
        case 'w:p':
          paragraph = ''
          break
        case 'w:t':
          reading = true
          break
        case 'w:tab':
        case 'w:br':
        case 'w:cr':
          add(' ')
          break
        case 'w:noBreakHyphen':
          add('-')
          break
      }
    },
    text: (text) => {
      if (reading && leftOut === 0) add(text)
    },
    close: ({ name }) => {
      if (leftOut > 0) {
        leftOut--
        return
      }
      const table = inside.at(-1)
      switch (name) {
        case 'w:tbl':
          inside.pop()
          break
        case 'w:tr':
          if (table && !table.rowDeleted) table.rows.push(table.row)
          break
        case 'w:tc':
          if (table?.cell) {
            const { paragraphs, columns, continues } = table.cell
            const over = table.rows.at(-1)?.[table.row.length]
            table.row.push(continues && over ? over : paragraphs)
            for (let extra = 1; extra < columns; extra++) table.row.push([])
            table.cell = undefined
          }
          break
        case 'w:sdt':
          controls.pop()
          break
        case 'w:p': {
          const text = cleaned(paragraph ?? '')
          if (text) table?.cell?.paragraphs.push(text)
          paragraph = undefined
          break
        }
        case 'w:t':
          reading = false
          break
      }
    },
  })
  return tables.map(({ rows }) => rows)
}

/** One space between the words, whatever they are in the document, and without the marks that are not seen. */
const cleaned = (text: string): string =>
  text
    .replaceAll(/[\u00ad\u200b-\u200f\u2060]/g, '')
    .replaceAll(/\s+/g, ' ')
    .trim()
