import { createHash, randomUUID } from 'node:crypto'
import type { Language, Text } from '../languages.ts'
import { type Concept, concept } from '../vocabularies.ts'

// The small pieces of a credential in the European Learning Model (ELM v3). Each one has an identifier.

export type LangString = Partial<Record<Language, string>>
export type Node<Type extends string, Properties extends object = object> = {
  id: string
  type: Type
} & Properties
export type Note = Node<
  'Note',
  {
    noteLiteral: LangString
    /** What it is about. */
    subject?: Node<'Concept', { prefLabel: LangString }>
  }
>

const lowerFirst = (text: string): string => text.charAt(0).toLowerCase() + text.slice(1)
const urn = (type: string, id: string): string => `urn:epass:${lowerFirst(type)}:${id}`

/** A piece that nobody else has to find. */
export const node = <const Type extends string, Properties extends object>(
  type: Type,
  properties: Properties,
  id: string = randomUUID(),
): Node<Type, Properties> => ({ id: urn(type, id), type, ...properties })

/**
 * An identifier that is always the same for the same thing, in any credential and on any day: the part of a programme that
 * was passed in December has to be the same one in the credential of the whole programme, that is issued in July.
 */
export function stableId(...parts: readonly string[]): string {
  const hash = createHash('sha256').update(JSON.stringify(parts)).digest('hex')
  // A UUID of version 8, the one for the identifiers that each program makes in its own way (RFC 9562).
  const variant = ((parseInt(hash.charAt(16), 16) & 0x3) | 0x8).toString(16)
  return [
    hash.slice(0, 8),
    hash.slice(8, 12),
    `8${hash.slice(13, 16)}`,
    `${variant}${hash.slice(17, 20)}`,
    hash.slice(20, 32),
  ].join('-')
}

export const credits = (points: number) =>
  node('CreditPoint', { framework: concept('education-credit', 'ects'), point: String(points) })

export const webPage = (contentURL: string) => node('WebResource', { contentURL })

/** 37.5 → `PT37H30M`. */
export function duration(hours: number): string {
  const minutes = Math.round(hours * 60)
  return `PT${Math.floor(minutes / 60)}H${minutes % 60 === 0 ? '' : `${minutes % 60}M`}`
}

/** The midnight with which a day starts: `2027-07-01` → `2027-07-01T00:00:00+02:00`, because in July it is summer time. */
export function startOf(day: string, timeZone: string): string {
  const offsetAt = (instant: Date): string => {
    const parts = new Intl.DateTimeFormat('en', { timeZone, timeZoneName: 'longOffset' }).formatToParts(
      instant,
    )
    return parts.find(({ type }) => type === 'timeZoneName')!.value.slice(3) || '+00:00'
  }
  // The first one can be of the other side of a change of time. The second one is already right.
  const first = offsetAt(new Date(`${day}T00:00:00Z`))
  return `${day}T00:00:00${offsetAt(new Date(`${day}T00:00:00${first}`))}`
}

export const escoSkill = (uri: string, prefLabel: LangString): Concept => ({
  id: uri,
  type: 'Concept',
  inScheme: { id: 'http://data.europa.eu/esco/concept-scheme/skills', type: 'ConceptScheme' },
  prefLabel,
})

/** Write texts in all the languages of a credential. */
export interface Writer {
  readonly languages: readonly Language[]
  /** A text of the data, or one of ours. */
  text(text: Text | ((language: Language) => string)): LangString
  note(text: Text | ((language: Language) => string)): Note
  /** A text of the data in one language. */
  read(text: Text, language: Language): string
}

/** `languages`, with the main one first. */
export function writerIn(languages: readonly Language[]): Writer {
  const [main] = languages as [Language]
  const read: Writer['read'] = (text, language) =>
    // The names of an organisation are not always translated.
    typeof text === 'string' ? text : (text[language] ?? text[main] ?? Object.values(text)[0] ?? '')
  const text: Writer['text'] = (one) =>
    Object.fromEntries(
      languages.map((language) => [
        language,
        typeof one === 'function' ? one(language) : read(one, language),
      ]),
    )
  return { languages, read, text, note: (one) => node('Note', { noteLiteral: text(one) }) }
}
