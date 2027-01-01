import { findConcept, withoutAccents } from '../vocabularies.ts'
import type { Kind } from './template.ts'

// What a person writes in a cell, and what it means.

/** What is understood, or nothing. `wordOf` says how a word of the template is called in this document. */
export function readValue(
  kind: Kind,
  paragraphs: readonly string[],
  wordOf: (label: string) => string,
): unknown {
  const text = paragraphs.join(' ')
  switch (kind) {
    case 'text':
    case 'plain':
      return text
    case 'number':
      return numberFrom(text)
    case 'date':
      return dateFrom(text)
    case 'codes':
      return partsOf(paragraphs)
    case 'languages':
      // What is not known is left as it is, and the vocabulary says it afterwards.
      return partsOf(paragraphs).map(
        (one) => OTHER_NAMES[withoutAccents(one)] ?? findConcept('language', one) ?? one,
      )
    case 'fields-of-study':
      // The code can have its name behind, and the name can have commas.
      return text.match(/\b\d{2,4}\b/g) ?? undefined
    default: {
      const found = Object.keys(kind).find((label) => isSame(wordOf(label), text))
      return found === undefined ? undefined : kind[found]
    }
  }
}

/** Two labels are the same without looking at the accents, the capital letters or what is at the end: `Nombre:`. */
export const isSame = (one: string, other: string): boolean => plain(one) === plain(other)
const plain = (text: string): string => withoutAccents(text).replace(/[\s:.*]+$/, '')

const partsOf = (paragraphs: readonly string[]): string[] =>
  paragraphs
    .flatMap((one) => one.split(/[,;]| [ye] /))
    .map((one) => one.trim())
    .filter(Boolean)

const OTHER_NAMES: Readonly<Record<string, string>> = { castellano: 'es' }

/** `4,5`, `12 ECTS` or `40 %`. In `1.500` nobody knows if the point is for the thousands. */
function numberFrom(text: string): number | undefined {
  const [, whole, decimals] =
    /^(\d+)(?:[.,](\d+))?\s*(?:ects|créditos?(?: ects)?|h|horas?|semanas?|%)?$/i.exec(text) ?? []
  if (whole === undefined || /^\d{1,3}\.\d{3}\b/.test(text)) return undefined
  return Number(`${whole}.${decimals ?? 0}`)
}

const MONTHS =
  'enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre'.split(' ')

/** `6 de octubre de 2025`, `6/10/2025` or `2025-10-06`, as `2025-10-06`. */
function dateFrom(text: string): string | undefined {
  const byName = /^(\d{1,2}) (?:de )?([a-z]+) (?:de |del )?(\d{4})$/.exec(withoutAccents(text))
  const byNumbers = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(text)
  const byYear = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text)
  const [year, month, day] = byYear
    ? byYear.slice(1).map(Number)
    : byNumbers
      ? byNumbers.slice(1).map(Number).toReversed()
      : byName
        ? [Number(byName[3]), monthOf(byName[2]!), Number(byName[1])]
        : []
  if (!year || !month || !day) return undefined
  const date = new Date(Date.UTC(year, month - 1, day))
  // The 31st of June would be the 1st of July.
  return date.getUTCMonth() === month - 1 ? date.toISOString().slice(0, 10) : undefined
}
const monthOf = (name: string): number => MONTHS.indexOf(name.replace('setiembre', 'septiembre')) + 1
