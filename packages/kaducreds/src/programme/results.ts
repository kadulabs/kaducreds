import type { Grades, Student } from './read-grades.ts'
import { DEFAULT_MINIMUM, type Programme, type Unit, unitsOf } from './schema.ts'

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
}

/** What a student has done in a programme. */
export interface StudentRecord {
  student: Student
  /** In the order of the programme. The parts that are not here have no grades yet. */
  results: UnitResult[]
  /** If they get the programme, or why not. */
  award: Award
}

export type Award =
  { awarded: true; date: string } | { awarded: false; unitsMissing: string[]; entryNotProven: boolean }

export function recordsOf(programme: Programme, grades: readonly Grades[]): StudentRecord[] {
  const units = unitsOf(programme)
  return [...Map.groupBy(grades, ({ student }) => student.id).values()].map((own) => {
    const results = units.flatMap((unit) => own.filter((one) => one.unit === unit).map(resultOf))
    const passed = results.filter((result) => result.passed)
    const unitsMissing = units
      .filter((unit) => !passed.some((result) => result.unit === unit))
      .map(({ code }) => code)
    const entryNotProven = programme.entryMustBeProven === true && !own.some(({ entryProven }) => entryProven)
    return {
      student: own[0]!.student,
      results,
      award:
        unitsMissing.length === 0 && !entryNotProven
          ? {
              awarded: true,
              date: passed
                .map(({ date }) => date)
                .toSorted()
                .at(-1)!,
            }
          : { awarded: false, unitsMissing, entryNotProven },
    }
  })
}

function resultOf({ unit, date, marks, requirementsNotMet }: Grades): UnitResult {
  const mark = finalMark(unit, marks)
  const { minimum = DEFAULT_MINIMUM } = unit.assessment
  const enough = typeof mark === 'number' ? mark >= Math.round(minimum * 100) : mark === 'pass'
  return { unit, passed: enough && requirementsNotMet.length === 0, mark, marks, requirementsNotMet, date }
}

/** The average, rounded to tenths, which is what the student sees and what is compared with the minimum. */
function finalMark({ assessment: { parts, scale } }: Unit, marks: ReadonlyMap<string, Mark>): Mark {
  if (scale === 'pass-fail') return parts.every(({ code }) => marks.get(code) === 'pass') ? 'pass' : 'fail'
  const sum = parts.reduce((total, { code, weight = 0 }) => total + Number(marks.get(code)) * weight, 0)
  return Math.round(sum / 1000) * 10
}
