import { type TSchema, Type } from 'typebox'
import { type Text, languages } from '../languages.ts'
import { help } from './help.ts'

// The kinds of field that the data of a programme and the configuration have.

/** A code ends in the name of a file and in an address. */
export const codePattern = /^[A-Za-z0-9][A-Za-z0-9._-]*$/

/** One that exists, written as `2026-01-20`. */
export function isDay(value: string): boolean {
  const date = new Date(`${value}T00:00:00Z`)
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value) && value.length === 10
}

const strict = { additionalProperties: false }
export const Code = Type.String({ pattern: codePattern.source })
export const PlainText = Type.String({ pattern: '\\S' })
export const Web = Type.String({ pattern: '^https?://\\S+$' })
export const Day = Type.String({ format: 'date' })
export const Amount = Type.Number({ exclusiveMinimum: 0 })

const perLanguage = Object.fromEntries(languages.map((one) => [one, Type.Optional(PlainText)]))
export const TextSchema = Type.Unsafe<Text>(
  Type.Union([PlainText, Type.Object(perLanguage, { ...strict, minProperties: 1 })]),
)

/** An object that only has these fields, each one with its description. */
export function object<Fields extends Record<string, TSchema>>(
  group: keyof typeof help,
  fields: Fields,
  options: { description?: string; dependentRequired?: Record<string, string[]> } = {},
) {
  const descriptions: Readonly<Record<string, string>> = help[group]
  const described = Object.entries(fields).map(([name, schema]) => [
    name,
    withDescription(schema, descriptions[name]),
  ])
  return Type.Object(Object.fromEntries(described) as Fields, { ...strict, ...options })
}

/** `{ ...schema }` would forget that a field is optional: the library writes it in a property that is not enumerable. */
const withDescription = (schema: TSchema, description: string | undefined): TSchema =>
  Object.defineProperties(
    {},
    {
      ...Object.getOwnPropertyDescriptors(schema),
      ...(description && { description: { value: description, enumerable: true } }),
    },
  )
