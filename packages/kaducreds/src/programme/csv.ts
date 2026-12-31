import { type Mistake, mistake } from '../data/mistakes.ts'

export interface Row {
  /** In which it starts: a cell between quotes can have several lines. */
  line: number
  cells: string[]
}

/**
 * Read a file with separators, as a spreadsheet writes it: with `;` or `,`, and quotes in the cells that need them. The lines
 * that are empty or start with `#` do not count.
 */
export function readCsv(text: string): { rows: Row[] } | { mistake: Mistake } {
  const separator = separatorOf(text)
  const rows: Row[] = []
  let line = 1
  let row: Row = { line, cells: [] }
  let cell = ''
  let position = 0

  const endRow = (): void => {
    row.cells.push(cell.trim())
    if (row.cells.some((one) => one !== '')) rows.push(row)
    line++
    row = { line, cells: [] }
    cell = ''
  }
  while (position < text.length) {
    const letter = text[position]!
    if (letter === '#' && row.cells.length === 0 && cell.trim() === '') {
      const end = text.indexOf('\n', position)
      if (end < 0) return { rows }
      position = end
    } else if (letter === '"' && cell.trim() === '') {
      const quoted = readQuoted(text, position)
      if (!quoted) return { mistake: mistake('quote-open', { line }) }
      line += quoted.content.split('\n').length - 1
      cell = quoted.content
      position = quoted.end
    } else {
      if (letter === '\n') endRow()
      else if (letter === separator) {
        row.cells.push(cell.trim())
        cell = ''
      } else cell += letter
      position++
    }
  }
  endRow()
  return { rows }
}

/** Two quotes together are one that is part of the text. */
function readQuoted(text: string, start: number): { content: string; end: number } | undefined {
  for (let end = text.indexOf('"', start + 1); end >= 0; end = text.indexOf('"', end + 2))
    if (text[end + 1] !== '"')
      return { content: text.slice(start + 1, end).replaceAll('""', '"'), end: end + 1 }
  return undefined
}

/** The one of the first line that counts. Excel uses `;` where the comma is for the decimals, as in Spain. */
function separatorOf(text: string): string {
  const header = /^(?!\s*#)[^\n]*\S/m.exec(text)?.[0] ?? ''
  return ['\t', ';'].find((one) => header.includes(one)) ?? ','
}
