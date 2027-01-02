// What arrives is of a stranger: each property can be anything, or not be there.

export type Json = unknown
export type Thing = Record<string, Json>

export const isThing = (value: Json): value is Thing =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

/** In JSON-LD, a list of one can be only that one. */
export function listOf(value: Json): Json[] {
  if (value === undefined || value === null) return []
  return Array.isArray(value) ? value : [value]
}

export const thingsOf = (value: Json): Thing[] => listOf(value).filter(isThing)

export const hasType = (thing: Thing, ...types: string[]): boolean =>
  listOf(thing['type']).some((type) => types.includes(type as string))

/** The first one, if it is a text or a number. */
export function plainText(value: Json): string | undefined {
  const [first] = listOf(value)
  return typeof first === 'number' || (typeof first === 'string' && first.trim() !== '')
    ? String(first)
    : undefined
}
