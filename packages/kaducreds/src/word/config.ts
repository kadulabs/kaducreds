import { type Static, Type } from 'typebox'
import { PlainText, object } from '../data/fields.ts'
import { escapePointer } from '../data/json-lines.ts'
import { type Mistake, closest, mistake } from '../data/mistakes.ts'
import type { Source } from '../data/read-json.ts'
import { templateWords } from './template.ts'

export const WordSchema = object('word', {
  /** How the words of the template are called in the document: `{ 'Créditos ECTS': 'Crèdits ECTS' }`. */
  labels: Type.Optional(Type.Record(Type.String(), PlainText)),
})
export type WordConfig = Static<typeof WordSchema>

/** A word that the template does not have would change nothing, and nobody would know why. */
export function reviewWord(config: unknown, { at }: Source): Mistake[] {
  const { labels = {} } = (config as { word?: WordConfig }).word ?? {}
  return Object.keys(labels)
    .filter((name) => !templateWords.has(name))
    .map((name) =>
      mistake('heading-unknown', at(`/word/labels/${escapePointer(name)}`), {
        name,
        similar: closest(name, [...templateWords]),
      }),
    )
}
