import type { Part } from './document.ts'
import type { Field, Value } from './reader.ts'

// What is asked of the fields of a part by who arranges them.

const WEIGHT = /^\d+([.,]\d+)?\s?%$/

export const without = (fields: readonly Field[], ...names: string[]): Field[] =>
  fields.filter(({ name }) => !names.includes(name))

export const valuesOf = (fields: readonly Field[], name: string): Value[] =>
  fields.find((field) => field.name === name)?.values ?? []

/** Without the dates that are the one that is already said of the part. */
export const withoutDate = (fields: readonly Field[], date: string | undefined): Field[] =>
  fields.filter(
    ({ name, values: [value] }) =>
      !(['dateIssued', 'awardingDate'].includes(name) && value?.kind === 'date' && value.date === date),
  )

/** How much a test counts, if it is the only thing that is said of it, besides its grade. */
export function resultOf(
  test: Part,
  around: Part,
): { weight: string | undefined; others: readonly unknown[] } {
  const [scheme, ...schemes] = valuesOf(test.fields, 'gradingScheme')
  const name =
    scheme?.kind === 'group' ? scheme.name?.text : scheme?.kind === 'text' ? scheme.text : undefined
  const weight = schemes.length === 0 && name && WEIGHT.test(name) ? name : undefined
  const fields = withoutDate(without(test.fields, 'grade', ...(weight ? ['gradingScheme'] : [])), around.date)
  return { weight, others: [...fields, ...test.parts] }
}
