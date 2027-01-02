export const LANGUAGES = ['es', 'en'] as const
export type PageLanguage = (typeof LANGUAGES)[number]
/** Who reads one of these reads Spanish better than English. */
const NEAR_SPANISH = ['ast', 'ca', 'eu', 'gl', 'pt']

const isKnown = (language: string | undefined): language is PageLanguage =>
  LANGUAGES.includes(language as PageLanguage)

/** The one of the address, or the first one of the person that there is. */
export function preferredLanguage(search: string, languages: readonly string[]): PageLanguage {
  const asked = new URLSearchParams(search).get('lang') ?? undefined
  if (isKnown(asked)) return asked
  for (const tag of languages) {
    const [language] = tag.toLowerCase().split('-')
    if (isKnown(language)) return language
    if (NEAR_SPANISH.includes(language!)) return 'es'
  }
  return 'en'
}
