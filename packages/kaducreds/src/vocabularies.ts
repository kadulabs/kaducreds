import { readFileSync } from 'node:fs'
import type { Language } from './languages.ts'

// The concepts of the European Union, that a credential cites by their address. The file is written by
// `scripts/update_vocabularies.ts`, and not by hand.

export type Vocabulary =
  | 'accreditation'
  | 'country'
  | 'credential'
  | 'education-credit'
  | 'encoding'
  | 'eqf'
  | 'file-type'
  | 'isced-f'
  | 'language'
  | 'learning-assessment'
  | 'learning-setting'
  | 'skill-type'
  | 'supervision-verification'

interface Entry extends Partial<Record<Language, string>> {
  /** Ours: `in-person`, `es`. */
  name: string
  /** The last part of its address. */
  id: string
}

export interface Concept {
  id: string
  type: 'Concept'
  inScheme: { id: string; type: 'ConceptScheme' }
  notation?: string
  prefLabel: Partial<Record<Language, string>>
}

const file = JSON.parse(
  readFileSync(new URL('../resources/vocabularies.json', import.meta.url), 'utf8'),
) as Record<Vocabulary, Entry[]>
const vocabularies = new Map(
  Object.entries(file).map(([name, entries]) => [name, new Map(entries.map((entry) => [entry.name, entry]))]),
)

const SNB = 'http://data.europa.eu/snb'
const AUTHORITY = 'http://publications.europa.eu/resource/authority'
/** The other ones are of the European Learning Model. */
const FROM_THE_AUTHORITIES: readonly Vocabulary[] = ['country', 'file-type', 'language']

export const hasConcept = (vocabulary: Vocabulary, name: string): boolean =>
  vocabularies.get(vocabulary)?.has(name) ?? false

/** The name of a concept, from what a person writes: `es`, `Español` or `espanol`. */
export function findConcept(vocabulary: Vocabulary, text: string): string | undefined {
  const wanted = withoutAccents(text)
  return file[vocabulary].find(({ name, es = name, en = name }) =>
    [name, es, en].some((one) => withoutAccents(one) === wanted),
  )?.name
}

/** To compare what people write. */
export const withoutAccents = (text: string): string =>
  text
    .normalize('NFD')
    .replaceAll(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim()

export function concept(vocabulary: Vocabulary, name: string): Concept {
  const entry = vocabularies.get(vocabulary)?.get(name)
  if (!entry) throw new Error(`${vocabulary} does not have ${name}.`)
  const { name: _, id, ...prefLabel } = entry
  const fromTheAuthorities = FROM_THE_AUTHORITIES.includes(vocabulary)
  const start = `${fromTheAuthorities ? AUTHORITY : SNB}/${vocabulary}`
  return {
    id: `${start}/${id}`,
    type: 'Concept',
    inScheme: { id: fromTheAuthorities ? start : `${start}/25831c2`, type: 'ConceptScheme' },
    // The issuer of the Commission writes it like this.
    ...(fromTheAuthorities && { notation: vocabulary }),
    prefLabel,
  }
}
