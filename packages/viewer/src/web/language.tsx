import { createContext, useContext } from 'react'
import type { PageLanguage } from './preferred-language.ts'
import { en } from './words/en.ts'
import { es } from './words/es.ts'
import type { Words } from './words/es.ts'

export const WORDS: Readonly<Record<PageLanguage, Words>> = { es, en }

const Language = createContext<PageLanguage>('es')
export const LanguageProvider = Language.Provider
export const usePageLanguage = (): PageLanguage => useContext(Language)
export const useWords = (): Words => WORDS[useContext(Language)]
