import type { mistakeMessages } from '../mistake-messages.ts'

type Messages = typeof mistakeMessages
export type MistakeCode = keyof Messages
type DetailsOf<Code extends MistakeCode> = Parameters<Messages[Code]>[0]

/** Something wrong in the data of a programme or in the grades, that a person has to correct. */
export interface Mistake {
  /** It does not change between versions, so a program can look at it. */
  code: MistakeCode
  /** Of the file, starting with 1. */
  line?: number
  /** The field of the programme: `microcredentials[0].assessment`. */
  path?: string
  /** In a Word document, the table and the row: `Microcredencial COM-1, Nombre`. */
  cell?: string
  /** In which diplomas, by their identifiers, if it is not in all of them: `0002-COM-1`. */
  diplomas?: readonly string[]
  details: Readonly<Record<string, unknown>>
}

export type Place = Pick<Mistake, 'line' | 'path' | 'cell'>

export const mistake = <Code extends MistakeCode>(
  code: Code,
  place: Place,
  ...[details]: DetailsOf<Code> extends undefined ? [] : [DetailsOf<Code>]
): Mistake => ({ code, ...place, details: details ?? {} })

/** The one that is written almost the same, for who has mistyped it. */
export function closest(name: string, names: readonly string[]): string | undefined {
  const [best] = names
    .map((one) => ({ one, changes: changesBetween(name.toLowerCase(), one.toLowerCase()) }))
    .toSorted((a, b) => a.changes - b.changes)
  return best && best.changes <= Math.ceil(name.length / 3) ? best.one : undefined
}

/** The letters that have to be added, removed or changed (the distance of Levenshtein). */
function changesBetween(from: string, to: string): number {
  let previous = Array.from({ length: to.length + 1 }, (_, index) => index)
  for (let i = 1; i <= from.length; i++) {
    const current = [i]
    for (let j = 1; j <= to.length; j++)
      current.push(
        Math.min(
          previous[j]! + 1,
          current[j - 1]! + 1,
          previous[j - 1]! + (from[i - 1] === to[j - 1] ? 0 : 1),
        ),
      )
    previous = current
  }
  return previous[to.length]!
}
