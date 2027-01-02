import { readFile } from 'node:fs/promises'
import type { Mistake } from '../src/data/mistakes.ts'
import { KaducredsError } from '../src/errors.ts'
import type { StudentRecord } from '../src/programme/results.ts'
import { readGrades } from '../src/programme/read-grades.ts'
import { readProgramme } from '../src/programme/read-programme.ts'
import type { Programme } from '../src/programme/schema.ts'

const examples = new URL('../../../examples/', import.meta.url)
export const programmeText = await readFile(new URL('programme.json', examples), 'utf8')
/** A microcredential that is not part of any degree. */
export const standaloneText = await readFile(new URL('microcredential.json', examples), 'utf8')
export const standaloneGradesText = await readFile(new URL('microcredential-grades.csv', examples), 'utf8')
export const gradesText = await readFile(new URL('grades.csv', examples), 'utf8')

/** The example, that a test can change. */
export function programmeWith(change: (programme: Programme) => void): string {
  const programme = JSON.parse(programmeText) as Programme
  change(programme)
  return JSON.stringify(programme, null, 2)
}

/** Replace something that has to be there. If not, a test would check the example without any change. */
export function replaced(text: string, from: string, to: string): string {
  if (!text.includes(from)) throw new Error(`There is no ${from}`)
  return text.replace(from, () => to)
}

export function mistakesOf(read: () => unknown): Mistake[] {
  try {
    read()
  } catch (error) {
    const { mistakes } = (error instanceof KaducredsError ? error.details : {}) as { mistakes?: Mistake[] }
    if (mistakes) return mistakes
    throw error
  }
  return []
}

/** `12 weights-sum`: the line and the code, to compare all of them at once. */
export const summary = (mistakes: readonly Mistake[]): string[] =>
  mistakes.map(({ line, code }) => `${line ?? '-'} ${code}`)

/** The line of the file in which something is, as an editor counts them. */
export const lineOf = (text: string, part: string): number =>
  text.slice(0, text.indexOf(part)).split('\n').length

const HEADER = 'REGISTRO;id;givenName;familyName;email;unit;SE 1;SE 2;ASISTENCIA;date;entryProven'
/** The records of some rows of the example programme: `1;COM-1;7;8;SÍ;2025-12-04;` with the name already written. */
export function recordsWith(
  rows: readonly string[],
  programme = readProgramme(programmeText),
): StudentRecord[] {
  const lines = rows.map((row) =>
    row.replace(/^(?:(\d+);)?/, (_, id) => (id ? `-;${id};Inés;Muestra;;` : '-;')),
  )
  return readGrades([HEADER, ...lines].join('\n'), programme)
}
