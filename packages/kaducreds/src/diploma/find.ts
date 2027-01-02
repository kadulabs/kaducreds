import { briefly, formatsOf } from '../reading/formats.ts'
import { type Json, type Thing, hasType, isThing, thingsOf } from '../reading/json.ts'
import { Reader, type Value } from '../reading/reader.ts'
import type { LabelledNote } from './diploma.ts'

/**
 * What a credential says in one place, such as `credentialSubject.hasClaim.awardedBy.awardingDate`, written for people. Where there
 * are many things, it is the first one or, with a number, as in `hasClaim.1.title`, the one in that place, starting with 0.
 */
export function findIn(credential: Thing, path: string, language: string): string | undefined {
  const reader = new Reader(credential, language)
  const formats = formatsOf(language === 'en' ? 'en-GB' : language)
  const nameOf = (value: Value): string | undefined =>
    value.kind === 'group'
      ? value.name?.text
      : value.kind === 'outcome'
        ? value.name.text
        : briefly(value, formats)

  let value: Json = credential
  for (const step of path.split('.')) {
    if (/^\d+$/.test(step) && Array.isArray(value)) value = value[Number(step)]
    else {
      const [thing] = reader.find(value)
      value = thing?.[step]
    }
  }
  const texts = reader.values(value).flatMap((one) => nameOf(one) ?? [])
  return texts.length > 0 ? texts.join(', ') : undefined
}

/** The notes that say what they are about, except the ones of each part of a degree, that are in their own credentials. */
export function notesIn(credential: Thing, language: string): LabelledNote[] {
  const reader = new Reader(credential, language)
  const visit = (value: Json): LabelledNote[] => {
    if (Array.isArray(value)) return value.flatMap(visit)
    if (!isThing(value)) return []
    const [subject] = hasType(value, 'Note') ? thingsOf(value['subject']) : []
    const [label] = reader.texts(subject?.['prefLabel'])
    const [said] = reader.texts(value['noteLiteral'])
    if (label && said) {
      const names = Object.values(subject!['prefLabel'] as Thing).flat()
      return [{ label: label.text, value: said.text, names: names.map(String) }]
    }
    return Object.entries(value).flatMap(([name, inside]) => (name === 'hasPart' ? [] : visit(inside)))
  }
  const notes = visit(credential)
  // The same one can be in what was obtained and in what anybody obtains.
  return [...new Map(notes.map((one) => [JSON.stringify([one.label, one.value]), one])).values()]
}
