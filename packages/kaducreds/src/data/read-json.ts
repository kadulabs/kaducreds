import type { TSchema } from 'typebox'
import { Settings } from 'typebox/system'
import { Value } from 'typebox/value'
import { JsonError, type Places, escapePointer, placesOf, readablePath } from './json-lines.ts'
import { type Mistake, type Place, closest, mistake } from './mistakes.ts'

/** Where a value of the file is, from its JSON pointer. */
export type At = (pointer: string) => Place

/** Read a file and say everything that does not agree with its schema, or with what `review` looks for afterwards. */
export function readJson(
  text: string,
  schema: TSchema,
  review: (value: unknown, at: At) => Mistake[],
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
  const at: At = (pointer) => {
    const line = places.lines.get(pointer)
    const path = readablePath(pointer)
    return { ...(line && { line }), ...(path && { path }) }
  }
  const repeated = places.repeated.map(({ pointer, line }) =>
    mistake('field-repeated', { line, path: readablePath(pointer) }),
  )
  const structure = [...repeated, ...wrongValues(schema, value, at)]
  const mistakes = structure.length > 0 ? structure : review(value, at)
  return { value, mistakes: mistakes.toSorted((a, b) => (a.line ?? 0) - (b.line ?? 0)) }
}

const MOST_ERRORS = 1000

function wrongValues(root: TSchema, value: unknown, at: At): Mistake[] {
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
  return errors.flatMap((error): Mistake[] => {
    const { instancePath: pointer, schemaPath } = error
    const schema = schemaAt(root, pointer)
    // It is said once, for the whole text, and not for each thing that it could be.
    if (schemaPath.includes('/anyOf/')) return []
    switch (error.keyword) {
      case 'required':
        return error.params.requiredProperties.map((name) =>
          mistake('field-missing', at(pointer), {
            name,
            help: descriptionOf(schemaAt(root, `${pointer}/${name}`)),
          }),
        )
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
            // An element of a list is explained by its list.
            help: descriptionOf(schema) ?? descriptionOf(schemaAt(root, pointer.replace(/\/\d+$/, ''))),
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
