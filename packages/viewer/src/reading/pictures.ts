import { type Json, type Thing, plainText, thingsOf } from './json.ts'
import { languageOf } from './languages.ts'

/** The diploma, as a picture of each page. */
export interface Diploma {
  /** If it is not the one that was asked for. */
  language?: string
  pages: string[]
}

/** How the files of each type begin, in base64. What they say that they are can be a mistake. */
const BEGINNINGS: readonly (readonly [string, string])[] = [
  ['iVBORw0KGgo', 'image/png'],
  ['/9j/', 'image/jpeg'],
  ['PHN2Zy', 'image/svg+xml'],
  ['PD94bWwg', 'image/svg+xml'],
]

/** The address of a picture that is inside the credential. Never the one of another web: it would know who looks at it. */
export function pictureOf(media: Thing): string | undefined {
  const content = plainText(media['content'])?.replaceAll(/\s/g, '')
  if (!content || !/^[\w+/]+=*$/.test(content)) return undefined
  const type = BEGINNINGS.find(([beginning]) => content.startsWith(beginning))?.[1]
  return type && `data:${type};base64,${content}`
}

/** The diploma in the language, or the first one that there is. */
export function diplomaOf(display: Thing, language: string): Diploma | undefined {
  const diplomas = thingsOf(display['individualDisplay'])
    .map((one) => ({ language: languageOf(one['language']), pages: pagesOf(one['displayDetail']) }))
    .filter(({ pages }) => pages.length > 0)
  const chosen = diplomas.find((one) => one.language === language) ?? diplomas[0]
  if (!chosen) return undefined
  const isOther = chosen.language !== undefined && chosen.language !== language
  return { pages: chosen.pages, ...(isOther && { language: chosen.language! }) }
}

function pagesOf(details: Json): string[] {
  return thingsOf(details)
    .toSorted((one, other) => Number(one['page'] ?? 0) - Number(other['page'] ?? 0))
    .flatMap(({ image }) => thingsOf(image).flatMap((media) => pictureOf(media) ?? []))
}
