import type { TSchema } from 'typebox'
import { Settings } from 'typebox/system'
import { Value } from 'typebox/value'
import { JsonError, type Places, escapePointer, placesOf, readablePath } from './json-lines.ts'
import { type Mistake, type Place, closest, mistake } from './mistakes.ts'

/** How to speak about a part of the data to who has written them. Each one is known by its JSON pointer. */
export interface Source {
  at(pointer: string): Place
  /** How it is called in the file. */
  nameOf(pointer: string): string
  /** What has to be written there. */
  helpOf(pointer: string): string | undefined
}
/** What a schema cannot say. */
export type Review = (value: unknown, source: Source) => Mistake[]

/** Read a file and say everything that does not agree with its schema, or with what `review` looks for afterwards. */
export function readJson(
  text: string,
  schema: TSchema,
  review: Review,
): { value: unknown; mistakes: Mistake[] } {
  let places: Places
  try {
    places = placesOf(text)
  } catch (error) {
    if (!(error instanceof JsonError)) throw error
    const { line, hint } = error
    const near = (text.split('\n')[line - 1] ?? '').trim().slice(0, 60)
    return { value: undefined, mistakes: [mistake('json-wrong', { line }, { hint, near })] }
  }
  const value: unknown = JSON.parse(text)
  const source: Source = {
    at: (pointer) => {
      const line = places.lines.get(pointer)
      const path = readablePath(pointer)
      return { ...(line && { line }), ...(path && { path }) }
    },
    nameOf: (pointer) => pointer.slice(pointer.lastIndexOf('/') + 1),
    helpOf: helpFrom(schema),
  }
  const repeated = places.repeated.map(({ pointer, line }) =>
    mistake('field-repeated', { line, path: readablePath(pointer) }),
  )
  const structure = [...repeated, ...wrongValues(schema, value, source)]
  const mistakes = structure.length > 0 ? structure : review(value, source)
  return { value, mistakes: mistakes.toSorted((a, b) => (a.line ?? 0) - (b.line ?? 0)) }
}

/** The description that the schema has. An element of a list is explained by its list. */
export const helpFrom =
  (schema: TSchema) =>
  (pointer: string): string | undefined =>
    descriptionOf(schemaAt(schema, pointer)) ?? descriptionOf(schemaAt(schema, pointer.replace(/\/\d+$/, '')))

const MOST_ERRORS = 1000

/** What does not agree with the schema. Of what is in `known`, it has already been said that it is wrong. */
export function wrongValues(
  root: TSchema,
  value: unknown,
  { at, nameOf, helpOf }: Source,
  known: ReadonlySet<string> = new Set(),
): Mistake[] {
  // Of the whole library, that only gives eight if nobody asks for more.
  const { maxErrors } = Settings.Get()
  Settings.Set({ maxErrors: MOST_ERRORS })
  const errors = (() => {
    try {
      return Value.Errors(root, value)
    } finally {
      Settings.Set({ maxErrors })
    }
  })()
  /** What a field needs is missing once, even if several ask for it. */
  const missing = new Set<string>()
  const sayMissing = (pointer: string, names: readonly string[]): Mistake[] =>
    names
      .map((name) => `${pointer}/${name}`)
      .filter((one) => !known.has(one) && !missing.has(one))
      .map((one) => {
        missing.add(one)
        return mistake('field-missing', at(pointer), { name: nameOf(one), help: helpOf(one) })
      })
  return errors.flatMap((error): Mistake[] => {
    const { instancePath: pointer, schemaPath } = error
    const schema = schemaAt(root, pointer)
    // It is said once, for the whole text, and not for each thing that it could be.
    if (schemaPath.includes('/anyOf/')) return []
    switch (error.keyword) {
      case 'required':
        return sayMissing(pointer, error.params.requiredProperties)
      case 'dependentRequired': {
        const there = Object.keys(Value.Pointer.Get(value, pointer) as object)
        return sayMissing(
          pointer,
          error.params.dependencies.filter((name) => !there.includes(name)),
        )
      }
      case 'additionalProperties':
        return error.params.additionalProperties.map((name) =>
          mistake('field-unknown', at(`${pointer}/${escapePointer(name)}`), {
            name,
            similar: closest(name, Object.keys(fieldsOf(schema))),
          }),
        )
      // The same as the previous one, said again by the property.
      case 'boolean':
        return []
      case 'anyOf':
        return [mistake('text-wrong', at(pointer), { value: Value.Pointer.Get(value, pointer) })]
      default:
        return [
          mistake('value-wrong', at(pointer), {
            value: Value.Pointer.Get(value, pointer),
            help: helpOf(pointer),
          }),
        ]
    }
  })
}

type Fields = Readonly<Record<string, TSchema>>
const fieldsOf = (schema: TSchema | undefined): Fields =>
  (schema as { properties?: Fields } | undefined)?.properties ?? {}
const descriptionOf = (schema: TSchema | undefined): string | undefined =>
  (schema as { description?: string } | undefined)?.description

/** The part of the schema that is for a part of the data. */
const schemaAt = (root: TSchema, pointer: string): TSchema | undefined =>
  pointer
    .split('/')
    .slice(1)
    .reduce<TSchema | undefined>(
      (schema, name) => fieldsOf(schema)[name] ?? (schema as { items?: TSchema } | undefined)?.items,
      root,
    )
