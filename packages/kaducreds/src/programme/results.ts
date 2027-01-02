import type { Grades, Student } from './read-grades.ts'
import {
  DEFAULT_MINIMUM,
  type Degree,
  type Programme,
  type Unit,
  isDegree,
  ownColumnsOf,
  unitsOf,
} from './schema.ts'

/** In hundredths, from 0 to 1000, or with the scale that only has two values. */
export type Mark = number | 'pass' | 'fail'

export interface UnitResult {
  unit: Unit
  passed: boolean
  /** The final one. A number is already rounded to tenths. */
  mark: Mark
  /** The one of each part of the assessment. */
  marks: ReadonlyMap<string, Mark>
  requirementsNotMet: readonly string[]
  /** The day of the minutes: `2026-12-04`. */
  date: string
  /** What the grades say that is only of this student, by the name of its column. */
  ownData: ReadonlyMap<string, string>
}

/** What a student has done in a programme. */
export interface StudentRecord {
  student: Student
  /** In the order of the programme. The parts that are not here have no grades yet. */
  results: UnitResult[]
  /** If they get the degree, or why not. Nothing if the microcredentials are not part of any. */
  award: Award | undefined
  /** As the one of each part, of the degree. */
  ownData: ReadonlyMap<string, string>
}

export type Award =
  { awarded: true; date: string } | { awarded: false; unitsMissing: string[]; entryNotProven: boolean }

export function recordsOf(programme: Programme, grades: readonly Grades[]): StudentRecord[] {
  const units = unitsOf(programme)
  return [...Map.groupBy(grades, ({ student }) => student.id).values()].map((own) => {
    const results = units.flatMap((unit) => own.filter((one) => one.unit === unit).map(resultOf))
    const entryProven = own.some((one) => one.entryProven)
    return {
      student: own[0]!.student,
      results,
      award: isDegree(programme) ? awardOf(programme, results, entryProven) : undefined,
      ownData: dataOf(programme, own),
    }
  })
}

/** An empty text is that they do not have it. */
const dataOf = (owner: Programme | Unit, rows: readonly Grades[]): ReadonlyMap<string, string> =>
  new Map(
    ownColumnsOf(owner).flatMap((name) => {
      const text = rows.map(({ ownData }) => ownData.get(name)).find((one) => one)
      return text ? [[name, text]] : []
    }),
  )

function awardOf(degree: Degree, results: readonly UnitResult[], entryProven: boolean): Award {
  const passed = results.filter((result) => result.passed)
  const unitsMissing = unitsOf(degree)
    .filter((unit) => !passed.some((result) => result.unit === unit))
    .map(({ code }) => code)
  const entryNotProven = degree.entryMustBeProven === true && !entryProven
  if (unitsMissing.length > 0 || entryNotProven) return { awarded: false, unitsMissing, entryNotProven }
  const [last] = passed.map(({ date }) => date).toSorted((a, b) => b.localeCompare(a))
  return { awarded: true, date: last! }
}

function resultOf(grades: Grades): UnitResult {
  const { unit, date, marks, requirementsNotMet } = grades
  const mark = finalMark(unit, marks)
  const { minimum = DEFAULT_MINIMUM } = unit.assessment
  const enough = typeof mark === 'number' ? mark >= Math.round(minimum * 100) : mark === 'pass'
  const passed = enough && requirementsNotMet.length === 0
  return { unit, passed, mark, marks, requirementsNotMet, date, ownData: dataOf(unit, [grades]) }
}

/** The average, rounded to tenths, which is what the student sees and what is compared with the minimum. */
function finalMark({ assessment: { parts, scale } }: Unit, marks: ReadonlyMap<string, Mark>): Mark {
  if (scale === 'pass-fail') return parts.every(({ code }) => marks.get(code) === 'pass') ? 'pass' : 'fail'
  const sum = parts.reduce((total, { code, weight = 0 }) => total + Number(marks.get(code)) * weight, 0)
  return Math.round(sum / 1000) * 10
}
