import { escapePointer } from '../data/json-lines.ts'
import { type Json, isThing } from '../reading/json.ts'

// A hole is `{{name}}`, in any text of a credential, and what goes in it is in the column with that name. With `{{name?}}`, it
// can be empty.

const HOLE = /\{\{\s*([^{}]*?)\s*(\?)?\s*\}\}/g

export interface Hole {
  name: string
  optional: boolean
  /** The text is only that hole, and not some words with a hole in the middle. */
  alone: boolean
}

export const holesOf = (text: string): Hole[] =>
  Array.from(text.matchAll(HOLE), ([hole, name = '', mark]) => ({
    name,
    optional: mark !== undefined,
    alone: text.trim() === hole,
  }))

/** It wants to be a hole, and it is not. */
export const isBroken = (text: string): boolean =>
  holesOf(text).some(({ name }) => name === '') || /\{\{|\}\}/.test(text.replaceAll(HOLE, ''))

export const hasHoles = (value: Json): boolean => {
  if (typeof value === 'string') return holesOf(value).length > 0
  return typeof value === 'object' && value !== null && Object.values(value).some(hasHoles)
}

/** Without these ones, the thing that had them says nothing: a note without its text, or an identifier without its number. */
const ESSENTIAL = ['noteLiteral', 'notation', 'phoneNumber', 'contentURL', 'point', 'value']

/**
 * Put in each hole what `valueOf` says. If all the holes of a text are empty, the text disappears and, with it, the things that
 * only were there to say it.
 */
export function fill(value: Json, valueOf: (hole: Hole, property: string) => string, property = ''): Json {
  if (typeof value === 'string') {
    const holes = holesOf(value)
    if (holes.length === 0) return value
    const values = holes.map((hole) => valueOf(hole, property))
    if (values.every((one) => one === '')) return undefined
    let next = 0
    const filled = value.replaceAll(HOLE, () => values[next++]!)
    // What was around an empty one: `Ana  Muestra`.
    return values.includes('') ? filled.replaceAll(/ {2,}/g, ' ').trim() : filled
  }
  if (Array.isArray(value)) {
    const left = value.map((one) => fill(one, valueOf, property)).filter((one) => one !== undefined)
    return left.length === 0 && value.length > 0 ? undefined : left
  }
  if (!isThing(value)) return value
  const filled = Object.entries(value).map(([name, one]) => [name, fill(one, valueOf, name)] as const)
  const left = filled.filter(([, one]) => one !== undefined)
  if (left.length === filled.length) return Object.fromEntries(left)
  const isNothing =
    filled.some(([name, one]) => one === undefined && ESSENTIAL.includes(name)) ||
    left.every(([name]) => name === 'type' || name === 'id')
  return isNothing ? undefined : Object.fromEntries(left)
}

/** All the texts of a credential, with the property in which they are and their place in the file. */
export function* textsOf(
  value: Json,
  pointer: string,
  property = '',
): Generator<{ text: string; property: string; pointer: string }> {
  if (typeof value === 'string') yield { text: value, property, pointer }
  else if (Array.isArray(value))
    for (const [index, one] of value.entries()) yield* textsOf(one, `${pointer}/${index}`, property)
  else if (isThing(value))
    for (const [name, one] of Object.entries(value))
      yield* textsOf(one, `${pointer}/${escapePointer(name)}`, name)
}

/** The things that are different in each credential, and have an identifier that is only of their file. */
export const changingIds = (value: Json): string[] => {
  const inside = typeof value === 'object' && value !== null ? Object.values(value).flatMap(changingIds) : []
  const id = isThing(value) ? value['id'] : undefined
  return typeof id === 'string' && id.startsWith('urn:') && !hasHoles(id) && hasHoles(value)
    ? [id, ...inside]
    : inside
}
