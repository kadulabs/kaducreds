import { useState } from 'react'
import { WORDS, usePageLanguage, useWords } from './language.tsx'
import { LANGUAGES, type PageLanguage } from './preferred-language.ts'

/** A logo so wide has the name inside. */
const WITH_NAME = 2.5
const EUROPASS = 'https://europa.eu/europass/digital-credentials/viewer/'

interface HeaderProps {
  institution: string | undefined
  logo: { forDark: boolean } | undefined
  onLanguage(language: PageLanguage): void
}

export function Header({ institution, logo, onLanguage }: HeaderProps) {
  const words = useWords()
  const current = usePageLanguage()
  const [hasName, setHasName] = useState(false)
  const kinds = [
    'identity__logo',
    hasName && 'identity__logo--alone',
    logo?.forDark && 'identity__logo--on-dark',
  ]
  return (
    <header className="site-header">
      <a className="identity" href="./">
        {logo && (
          <img
            className={kinds.filter(Boolean).join(' ')}
            src="./brand/logo"
            alt={hasName ? institution : ''}
            onLoad={({ currentTarget: { naturalWidth, naturalHeight } }) =>
              setHasName(naturalWidth / naturalHeight >= WITH_NAME)
            }
          />
        )}
        {!(logo && hasName) && <span>{institution ?? words.viewer}</span>}
      </a>
      <nav className="languages" aria-label={words.languageOfPage}>
        {LANGUAGES.map((language) => (
          <a
            key={language}
            href={`?lang=${language}`}
            lang={language}
            aria-current={language === current || undefined}
            onClick={(event) => {
              // What is open stays open.
              event.preventDefault()
              onLanguage(language)
            }}
          >
            {WORDS[language].name}
          </a>
        ))}
      </nav>
    </header>
  )
}

export function Footer() {
  const words = useWords()
  return (
    <footer className="site-footer">
      <p>
        {words.secondOpinion} <a href={EUROPASS}>{words.europass}</a>
      </p>
      <p>{words.madeWith}</p>
    </footer>
  )
}
