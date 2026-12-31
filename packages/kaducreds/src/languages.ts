/**
 * The languages of a credential. To add another one, write its words in `issue/words.ts`, and its names of the concepts with
 * `scripts/update_vocabularies.ts`.
 */
export const languages = ['es', 'en'] as const
export type Language = (typeof languages)[number]

/** In the main language, or one text for each language. */
export type Text = string | Partial<Record<Language, string>>
