import type { Row } from '../data/csv.ts'
import { codePattern, isDay } from '../data/fields.ts'
import { type Mistake, closest, mistake } from '../data/mistakes.ts'
import { readTable } from '../data/table.ts'
import { KaducredsError } from '../errors.ts'
import { type Column, requiredColumns, reservedColumns } from './columns.ts'
import { type Mark, type StudentRecord, recordsOf } from './results.ts'
import { type Programme, type Unit, ownColumnsOf, unitsOf } from './schema.ts'

/** What a row says of a student in a part of the programme, already checked. */
export interface Grades {
  /** Of the file. */
  line: number
  student: Student
  unit: Unit
  /** The day of the minutes. */
  date: string
  marks: ReadonlyMap<string, Mark>
  requirementsNotMet: string[]
  entryProven: boolean
  /** What is only of this student, by the name of its column. Empty, if the row says that they do not have it. */
  ownData: ReadonlyMap<string, string>
}

export interface Student {
  /** The one of the university: a number of record, for example. */
  id: string
  givenName: string
  familyName: string
  email?: string
}

/**
 * Read the grades of some students in a programme, and work out what each one has passed. If something is wrong, an error
 * `grades-wrong` with all its `mistakes`.
 */
export function readGrades(
  content: Uint8Array | string,
  programme: Programme,
  { now = new Date() }: { now?: Date } = {},
): StudentRecord[] {
  const table = readTable(content)
  if ('mistake' in table) return fail([table.mistake])
  const { header, rows } = table
  const inHeader = reviewHeader(header, rows, programme)
  if (inHeader.length > 0) return fail(inHeader)

  const mistakes = [...table.mistakes]
  const grades: Grades[] = []
  const today = lastDayIn(now)
  const earlier: Earlier = { students: new Map(), rows: new Map(), ownData: new Map() }
  for (const row of rows) {
    const read = readRow(row, header.cells, { programme, earlier, today })
    mistakes.push(...read.mistakes)
    if (read.grades) grades.push(read.grades)
  }
  const records = recordsOf(programme, grades)
  mistakes.push(...missingData(programme, records, grades, header))
  if (mistakes.length > 0) return fail(mistakes.toSorted((a, b) => a.line! - b.line!))
  return records
}

function fail(mistakes: Mistake[]): never {
  throw new KaducredsError('grades-wrong', { mistakes })
}

const codesOf = ({ assessment: { parts, requirements = [] } }: Unit): string[] =>
  [...parts, ...requirements].map(({ code }) => code)

function reviewHeader({ line, cells }: Row, rows: readonly Row[], programme: Programme): Mistake[] {
  const units = unitsOf(programme)
  const own = [programme, ...units].flatMap(ownColumnsOf)
  const known = [...reservedColumns, ...new Set([...units.flatMap(codesOf), ...own])]
  const missing = requiredColumns
    .filter((name) => !cells.includes(name))
    .map((name) => mistake('column-missing', { line }, { name, units: undefined }))
  const strange = cells.flatMap((name, index) => {
    if (cells.indexOf(name) < index) return [mistake('column-repeated', { line }, { name })]
    const similar = closest(
      name,
      known.filter((one) => !cells.includes(one)),
    )
    return known.includes(name) ? [] : [mistake('column-unknown', { line }, { name, similar })]
  })
  if (missing.length > 0) return [...missing, ...strange]
  // A column of a part that nobody has done yet is not needed.
  const done = new Set(rows.map((row) => row.cells[cells.indexOf('unit')]))
  const used = units.filter(({ code }) => done.has(code))
  const needed = [...new Set(used.flatMap(codesOf))]
    .filter((name) => !cells.includes(name))
    .map((name) =>
      mistake(
        'column-missing',
        { line },
        { name, units: used.filter((unit) => codesOf(unit).includes(name)).map(({ code }) => code) },
      ),
    )
  return [...needed, ...strange]
}

/** What a credential that is going to be issued would say of a student, and the grades do not. */
function missingData(
  programme: Programme,
  records: readonly StudentRecord[],
  grades: readonly Grades[],
  header: Row,
): Mistake[] {
  const rows = Map.groupBy(grades, ({ student }) => student.id)
  const missing = records.flatMap(({ student, results, award }) => {
    const own = rows.get(student.id)!
    const passed = results.filter((result) => result.passed).map(({ unit }) => unit)
    return [
      ...passed.flatMap((unit) =>
        columnsWithout(
          unit,
          own.filter((row) => row.unit === unit),
        ),
      ),
      ...(award?.awarded ? columnsWithout(programme, own) : []),
    ]
  })
  return [...Map.groupBy(missing, ({ name }) => name)].flatMap(([name, all]) => {
    if (header.cells.includes(name))
      return all.map(({ line }) => mistake('own-data-missing', { line }, { name }))
    const units = [...new Set(all.map(({ code }) => code))]
    return [mistake('column-missing', { line: header.line }, { name, units })]
  })
}

const columnsWithout = (owner: Programme | Unit, rows: readonly Grades[]) =>
  ownColumnsOf(owner)
    .filter((name) => !rows.some(({ ownData }) => ownData.has(name)))
    .map((name) => ({ name, code: owner.code!, line: rows.at(-1)!.line }))

/** What the previous rows say, to find what does not agree. */
interface Earlier {
  students: Map<string, { student: Student; line: number }>
  rows: Map<string, number>
  /** Of the degree, that any row of the student can say. */
  ownData: Map<string, { text: string; line: number }>
}

function readRow(
  { line, cells }: Row,
  columns: readonly string[],
  { programme, earlier, today }: { programme: Programme; earlier: Earlier; today: string },
): { mistakes: Mistake[]; grades?: Grades } {
  const units = unitsOf(programme)
  const ofDegree = ownColumnsOf(programme)
  const cell = (name: Column | (string & {})): string => cells[columns.indexOf(name)] ?? ''
  const mistakes: Mistake[] = []
  const check = (correct: boolean, wrong: () => Mistake): void => {
    if (!correct) mistakes.push(wrong())
  }
  const at = { line }

  for (const name of requiredColumns) check(cell(name) !== '', () => mistake('cell-empty', at, { name }))
  const [id, email, date, entryProven, code] = [
    cell('id'),
    cell('email'),
    cell('date'),
    cell('entryProven'),
    cell('unit'),
  ]
  check(id === '' || codePattern.test(id), () => mistake('id-wrong', at))
  check(email === '' || /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email), () => mistake('email-wrong', at))
  check(date === '' || isDay(date), () => mistake('date-wrong', at, { value: date }))
  check(!isDay(date) || date <= today, () => mistake('date-in-future', at))
  check(entryProven === '' || yesOrNo(entryProven) !== undefined, () =>
    mistake('yes-or-no', at, { name: 'entryProven', value: entryProven }),
  )
  const student = {
    id,
    givenName: cell('givenName'),
    familyName: cell('familyName'),
    ...(email && { email }),
  }
  mistakes.push(...reviewStudent(student, line, earlier))

  const unit = units.find((one) => one.code === code)
  if (!unit) {
    const codes = units.map((one) => one.code)
    check(code === '', () => mistake('unit-unknown', at, { value: code, codes }))
    return { mistakes }
  }
  const start = unit.start ?? programme.start
  check(!isDay(date) || date >= start, () => mistake('date-before-start', at, { unit: code, start }))
  const same = earlier.rows.get(`${id} ${code}`)
  if (same) mistakes.push(mistake('row-repeated', at, { unit: code, line: same }))
  else earlier.rows.set(`${id} ${code}`, line)

  const read = readMarks(
    unit,
    cell,
    columns.filter((name) => !ofDegree.includes(name)),
    line,
  )
  mistakes.push(...read.mistakes)
  const ownData = new Map(
    [...ofDegree, ...ownColumnsOf(unit)].flatMap((name) => {
      const text = cell(name)
      return text === '' ? [] : [[name, /^[-–—]$/.test(text) ? '' : text] as const]
    }),
  )
  for (const name of ofDegree.filter((one) => ownData.has(one))) {
    const [key, text] = [`${id} ${name}`, ownData.get(name)!]
    const first = earlier.ownData.get(key)
    if (!first) earlier.ownData.set(key, { text, line })
    else if (first.text !== text) mistakes.push(mistake('student-differs', at, { name, line: first.line }))
  }
  if (mistakes.length > 0) return { mistakes }
  const { marks, requirementsNotMet } = read
  return {
    mistakes,
    grades: {
      line,
      student,
      unit,
      date,
      marks,
      requirementsNotMet,
      entryProven: yesOrNo(entryProven) ?? false,
      ownData,
    },
  }
}

/** The same person is always written in the same way. If not, some of the credentials would have a wrong name. */
function reviewStudent(student: Student, line: number, { students }: Earlier): Mistake[] {
  if (student.id === '') return []
  const first = students.get(student.id)
  if (!first) {
    students.set(student.id, { student, line })
    return []
  }
  const names = ['givenName', 'familyName', 'email'] as const
  const mistakes = names
    // The address is not in all the rows.
    .filter((name) => student[name] && first.student[name] && student[name] !== first.student[name])
    .map((name) => mistake('student-differs', { line }, { name, line: first.line }))
  first.student.email ??= student.email!
  return mistakes
}

function readMarks(
  unit: Unit,
  cell: (name: string) => string,
  columns: readonly string[],
  line: number,
): { mistakes: Mistake[]; marks: Map<string, Mark>; requirementsNotMet: string[] } {
  const { parts, requirements = [], scale } = unit.assessment
  const mistakes: Mistake[] = []
  const marks = new Map<string, Mark>()
  for (const { code: name } of parts) {
    const value = cell(name)
    const mark = scale === '0-10' ? toHundredths(value) : passOrFail(value)
    if (mark !== undefined) marks.set(name, mark)
    else if (value === '') mistakes.push(mistake('mark-missing', { line }, { name }))
    else mistakes.push(mistake(scale === '0-10' ? 'mark-wrong' : 'pass-or-fail', { line }, { name, value }))
  }
  const requirementsNotMet: string[] = []
  for (const { code: name } of requirements) {
    const value = cell(name)
    const met = yesOrNo(value)
    if (value === '') mistakes.push(mistake('cell-empty', { line }, { name }))
    else if (met === undefined) mistakes.push(mistake('yes-or-no', { line }, { name, value }))
    if (met === false) requirementsNotMet.push(name)
  }
  const own = [...reservedColumns, ...codesOf(unit), ...ownColumnsOf(unit)]
  const others = columns.filter((name) => !own.includes(name) && cell(name) !== '')
  mistakes.push(...others.map((name) => mistake('cell-not-used', { line }, { name, unit: unit.code })))
  return { mistakes, marks, requirementsNotMet }
}

// ---- the values, as people write them -------------------------------------------------------------------------------

const yesOrNo = (value: string): boolean | undefined =>
  /^(s[ií]|yes)$/i.test(value) ? true : /^no$/i.test(value) ? false : undefined

const passOrFail = (value: string): Mark | undefined =>
  /^(apt[oa]|pass)$/i.test(value) ? 'pass' : /^(no apt[oa]|fail)$/i.test(value) ? 'fail' : undefined

/** `7,5` → 750. With whole numbers the average is exact. */
function toHundredths(value: string): number | undefined {
  const [, units, decimals = ''] = /^(\d{1,2})(?:[.,](\d{1,2}))?$/.exec(value) ?? []
  const hundredths = units === undefined ? NaN : Number(units) * 100 + Number(decimals.padEnd(2, '0'))
  return hundredths <= 1000 ? hundredths : undefined
}

/** Today, where the day starts first: 14 hours before than in UTC. */
const lastDayIn = (now: Date): string => new Date(now.getTime() + 14 * 3_600_000).toISOString().slice(0, 10)
