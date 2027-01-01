import { readFile } from 'node:fs/promises'
import { escape, namespaces, zip } from '../../../scripts/word_package.ts'
import { describeMistake } from '../src/messages.ts'
import type { WordConfig } from '../src/word/config.ts'
import { readProgrammeFromWord } from '../src/word/read-word.ts'
import { readTables } from '../src/word/tables.ts'
import { mistakesOf } from './programme-support.ts'

const examples = new URL('../../../examples/', import.meta.url)
export const wordExample = await readFile(new URL('programme.docx', examples))
export const wordTemplate = await readFile(new URL('programme-template.docx', examples))

/** A document with what goes inside its body. */
export const wordWith = (body: string, part = 'word/document.xml'): Buffer =>
  zip({
    '_rels/.rels': `<Relationships><Relationship Id="1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="/${part}"/></Relationships>`,
    [part]: `<?xml version="1.0" encoding="UTF-8"?><w:document ${namespaces}><w:body>${body}</w:body></w:document>`,
  })

export const paragraph = (text: string): string => `<w:p><w:r><w:t>${escape(text)}</w:t></w:r></w:p>`
export const cell = (content: string): string => `<w:tc>${content}</w:tc>`
export const row = (...cells: string[]): string => `<w:tr>${cells.join('')}</w:tr>`
export const table = (...rows: string[]): string => `<w:tbl>${rows.join('')}</w:tbl>`

/** The tables as a person sees them, with the text of each cell. */
type Cells = string[][]

/** The example in Word, to change something of it: its tables, and nothing else of what it has. */
export class WordDraft {
  readonly tables: Cells[] = readTables(wordExample).map((rows) =>
    rows.map((cells) => cells.map((one, index) => (index === 0 ? (one[0] ?? '') : one.join(' ')))),
  )

  /** `table('Microcredencial', 1)` is the second one. */
  table(name: string, position = 0): Cells {
    const found = this.tables.filter((one) => one[0]?.[0] === name)[position]
    if (!found) throw new Error(`There is no table ${name}`)
    return found
  }

  /** The row that starts with a text, to change any of its cells. */
  row(name: string, start: string, position = 0): string[] {
    const found = this.table(name, position).find((cells, index) => index > 0 && cells[0] === start)
    if (!found) throw new Error(`There is no row ${start} in ${name}`)
    return found
  }

  /** Write in the first column of the answers, or in another one. */
  set(name: string, start: string, value: string, { position = 0, column = 1 } = {}): this {
    this.row(name, start, position)[column] = value
    return this
  }

  get document(): Buffer {
    const rowsOf = (cells: Cells): string[] =>
      cells.map((texts) => row(...texts.map((text) => cell(paragraph(text)))))
    return wordWith(this.tables.map((cells) => table(...rowsOf(cells))).join(paragraph('')))
  }

  read(options?: WordConfig): ReturnType<typeof readProgrammeFromWord> {
    return readProgrammeFromWord(this.document, options)
  }

  /** What is said of it. */
  mistakes(options?: WordConfig): string[] {
    return mistakesOf(() => this.read(options)).map(describeMistake)
  }
}
