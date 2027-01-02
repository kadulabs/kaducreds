import { randomUUID } from 'node:crypto'
import { codePattern, isDay } from '../data/fields.ts'
import { type Mistake, closest, mistake } from '../data/mistakes.ts'
import { readTable } from '../data/table.ts'
import type { Row } from '../data/csv.ts'
import type { Credential } from '../elm/credential.ts'
import { type Problem, validateCredential } from '../elm/validate.ts'
import { KaducredsError } from '../errors.ts'
import type { Institution } from '../institution.ts'
import { startOf } from '../issue/elm.ts'
import { describeProblem } from '../problem-messages.ts'
import { prepareWith } from '../prepare.ts'
import { type Hole, changingIds, fill } from './holes.ts'
import { DATES, type Template } from './template.ts'

/** The credential of a person, with everything that is different from the others. */
export interface TemplateRecord {
  /** The one of the table: it gives a name to the files. */
  id: string
  credential: Credential
}

export interface TemplateRecords {
  records: TemplateRecord[]
  /** The columns that are not in the template. */
  unused: string[]
}

/**
 * Fill a template with each row of a table. All of them follow the European model: if something is wrong, an error `table-wrong`
 * with all its `mistakes`.
 */
export async function readRecords(
  content: Uint8Array | string,
  template: Template,
  { timeZone = 'Europe/Madrid' }: Pick<Institution, 'timeZone'> = {},
): Promise<TemplateRecords> {
  const table = readTable(content)
  if ('mistake' in table) return fail([table.mistake])
  const { header, rows } = table
  const unused = header.cells.filter((name) => !template.columns.some((column) => column.name === name))
  const inHeader = reviewHeader(header, template, unused)
  if (inHeader.length > 0) return fail(inHeader)

  const mistakes = [...table.mistakes]
  const ids = new Map<string, number>()
  const changing = changingIds(template.credential)
  const filled: (TemplateRecord & { line: number })[] = []
  for (const { line, cells } of rows) {
    const cell = (name: string): string => cells[header.cells.indexOf(name)]!
    const wrong = reviewRow(line, cell, template, ids)
    mistakes.push(...wrong)
    if (wrong.length > 0) continue
    const fresh = new Map(changing.map((id) => [id, id.replace(/[^:]*$/, randomUUID())]))
    const credential = fill(renamed(template.credential, fresh), valueIn(cell, timeZone)) as Credential
    filled.push({ id: cell('id'), line, credential })
  }
  // Only then, because it is slow, and what is wrong in the table is usually enough to know what happens.
  if (mistakes.length === 0) mistakes.push(...(await problemsOf(filled)))
  if (mistakes.length > 0) return fail(mistakes.toSorted((a, b) => (a.line ?? 0) - (b.line ?? 0)))
  return { records: filled.map(({ id, credential }) => ({ id, credential })), unused }
}

function fail(mistakes: Mistake[]): never {
  throw new KaducredsError('table-wrong', { mistakes })
}

function reviewHeader({ line, cells }: Row, { columns }: Template, unused: readonly string[]): Mistake[] {
  const repeated = cells.filter((name, index) => cells.indexOf(name) < index)
  return [
    ...columns
      .filter(({ name }) => !cells.includes(name))
      .map(({ name }) =>
        mistake('column-missing', { line }, { name, units: undefined, similar: closest(name, unused) }),
      ),
    ...repeated.map((name) => mistake('column-repeated', { line }, { name })),
  ]
}

function reviewRow(
  line: number,
  cell: (name: string) => string,
  { columns }: Template,
  ids: Map<string, number>,
): Mistake[] {
  const id = cell('id')
  const same = ids.get(id)
  if (id !== '' && same === undefined) ids.set(id, line)
  return [
    ...(id === '' || codePattern.test(id) ? [] : [mistake('id-wrong', { line })]),
    ...(same === undefined ? [] : [mistake('id-repeated', { line }, { line: same })]),
    ...columns.flatMap(({ name, optional, isDay: isDate }) => {
      const value = cell(name)
      if (value === '') return optional ? [] : [mistake('value-missing', { line }, { name })]
      return isDate && !isDay(value) ? [mistake('date-wrong', { line }, { value })] : []
    }),
  ]
}

/** What is written in a table, as the model wants it. */
const valueIn =
  (cell: (name: string) => string, timeZone: string) =>
  ({ name, alone }: Hole, property: string): string => {
    const value = cell(name)
    if (value !== '' && alone && DATES.includes(property)) return startOf(value, timeZone)
    return alone && ['point', 'value'].includes(property) ? value.replace(/^(\d+),(\d+)$/, '$1.$2') : value
  }

/** The same credential, with other identifiers, also where somebody speaks of them. */
function renamed(credential: Credential, names: ReadonlyMap<string, string>): Credential {
  if (names.size === 0) return credential
  const rename = (_: string, value: unknown) =>
    typeof value === 'string' ? (names.get(value) ?? value) : value
  return JSON.parse(JSON.stringify(credential, rename)) as Credential
}

/** What does not follow the European model. If it is in all the rows, it is of the template, and it is said once. */
async function problemsOf(filled: readonly (TemplateRecord & { line: number })[]): Promise<Mistake[]> {
  const found = new Map<string, { problem: Problem; lines: number[] }>()
  for (const { line, credential } of filled) {
    // Drawing the diploma is slow too, and nothing of it can be wrong.
    const { credential: complete } = await prepareWith(async () => [new Uint8Array(1)], credential)
    for (const problem of (await validateCredential(complete)).problems) {
      const text = describeProblem(problem)
      const known = found.get(text) ?? { problem, lines: [] }
      if (known.lines.at(-1) !== line) known.lines.push(line)
      found.set(text, known)
    }
  }
  return [...found.values()].flatMap(({ problem, lines }) =>
    lines.length > 1 && lines.length === filled.length
      ? [mistake('credential-wrong', {}, { problem, inAll: true })]
      : lines.map((line) => mistake('credential-wrong', { line }, { problem, inAll: false })),
  )
}
