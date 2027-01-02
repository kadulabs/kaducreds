import type { Json, Thing } from '../reading/json.ts'
import { briefly, formatsOf } from '../reading/formats.ts'
import { Reader, type Value } from '../reading/reader.ts'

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
