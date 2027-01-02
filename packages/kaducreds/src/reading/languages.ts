import { type Json, type Thing, isThing, listOf, plainText, thingsOf } from './json.ts'

/** A text, and in which language it is if it is not the one that was asked for. */
export interface Written {
  text: string
  language?: string
}

const TAG = /^[a-z]{2,3}(-[a-z0-9]{2,8})*$/i
const WITHOUT_LANGUAGE = '@none'
const baseOf = (tag: string): string => tag.toLowerCase().split('-')[0]!

/** `{ "es": "Hola", "en": ["Hi", "Hello"] }` */
export function isTranslations(value: Json): value is Thing {
  if (!isThing(value) || 'id' in value || 'type' in value) return false
  const entries = Object.entries(value)
  return (
    entries.length > 0 &&
    entries.every(
      ([tag, texts]) =>
        (TAG.test(tag) || tag === WITHOUT_LANGUAGE) &&
        listOf(texts).every((text) => typeof text === 'string'),
    )
  )
}

/** In the language, or in the first one that there is: better another one than nothing. */
export function readTexts(value: Json, language: string): Written[] {
  if (Array.isArray(value)) return value.flatMap((one) => readTexts(one, language))
  if (!isTranslations(value)) {
    const text = plainText(value)
    return text === undefined ? [] : [{ text }]
  }
  const tags = Object.keys(value)
  const tag = tags.find((one) => one === language) ?? tags.find((one) => baseOf(one) === language) ?? tags[0]!
  const isOther = baseOf(tag) !== language && tag !== WITHOUT_LANGUAGE
  return listOf(value[tag]).flatMap((one) => {
    const text = plainText(one)
    return text === undefined ? [] : [{ text, ...(isOther && { language: tag }) }]
  })
}

/** `es`, of `http://publications.europa.eu/resource/authority/language/SPA`. */
export function languageOf(concept: Json): string | undefined {
  const [first] = listOf(concept)
  const code = plainText(isThing(first) ? first['id'] : first)
    ?.split('/')
    .pop()
  if (!code || !TAG.test(code)) return undefined
  return baseOf(Intl.getCanonicalLocales(code)[0]!)
}

/** In which languages it can be read, the main one first. The vocabularies do not count: they are always in many. */
export function languagesOf(credential: Thing): string[] {
  const found = new Set<string>()
  const add = (language: string | undefined): void => void (language && found.add(language))
  const visit = (value: Json): void => {
    if (Array.isArray(value)) value.forEach(visit)
    else if (isTranslations(value))
      for (const tag of Object.keys(value)) add(tag === WITHOUT_LANGUAGE ? undefined : baseOf(tag))
    else if (isThing(value))
      for (const [name, child] of Object.entries(value)) if (name !== 'prefLabel') visit(child)
  }

  const [display = {}] = thingsOf(credential['displayParameter'])
  add(languageOf(display['primaryLanguage']))
  for (const { language } of thingsOf(display['individualDisplay'])) add(languageOf(language))
  visit([display['title'], credential['credentialSubject']])
  return [...found]
}
