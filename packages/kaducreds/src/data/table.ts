import { type Row, readCsv } from './csv.ts'
import { type Mistake, mistake } from './mistakes.ts'

export interface Table {
  /** The names of the columns, and the line in which they are. */
  header: Row
  /** With a cell for each column. */
  rows: Row[]
  /** The rows that have more cells than columns, or less. The others can be read. */
  mistakes: Mistake[]
}

/** Read a table with its names in the first row, as a spreadsheet writes it. */
export function readTable(content: Uint8Array | string): Table | { mistake: Mistake } {
  const text = typeof content === 'string' ? content : decode(content)
  if (text === undefined) return { mistake: mistake('not-utf8', {}) }
  const file = readCsv(text.replace(/^\uFEFF/, ''))
  if ('mistake' in file) return file
  const [first, ...others] = file.rows
  if (!first || others.length === 0) return { mistake: mistake('grades-empty', {}) }

  const columns = first.cells.slice(0, first.cells.findLastIndex((name) => name !== '') + 1)
  const rows: Row[] = []
  const mistakes: Mistake[] = []
  for (const { line, cells } of others) {
    // A spreadsheet can add empty cells at the end.
    const written = Math.max(columns.length, cells.findLastIndex((cell) => cell !== '') + 1)
    if (written === columns.length && cells.length >= columns.length)
      rows.push({ line, cells: cells.slice(0, columns.length) })
    else mistakes.push(mistake('cells-count', { line }, { cells: cells.length, columns: columns.length }))
  }
  return { header: { line: first.line, cells: columns }, rows, mistakes }
}

function decode(content: Uint8Array): string | undefined {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(content)
  } catch {
    return undefined
  }
}
