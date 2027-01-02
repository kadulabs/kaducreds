import { useCallback, useEffect, useRef, useState } from 'react'
import type { CheckedCredential, Viewer } from '../api.ts'
import { type Problem, checkFile } from './check.ts'
import { Checking } from './checking.tsx'
import { Footer, Header } from './frame.tsx'
import { DropAnywhere, Home } from './home.tsx'
import { LanguageProvider, WORDS } from './language.tsx'
import { type PageLanguage, preferredLanguage } from './preferred-language.ts'
import { Result } from './result.tsx'
import { TONES } from './answer.ts'

type Screen =
  | { kind: 'home'; problem?: { problem: Problem; file: File }; isBack?: true }
  | { kind: 'checking'; file: File }
  | { kind: 'result'; file: File; checked: CheckedCredential; at: string }

export function App({ viewer }: { viewer: Viewer }) {
  const [language, setLanguage] = useState(() => preferredLanguage(location.search, navigator.languages))
  const [screen, setScreen] = useState<Screen>({ kind: 'home' })
  const running = useRef<AbortController>(undefined)
  const main = useRef<HTMLElement>(null)
  const words = WORDS[language]
  const institution = viewer.institution && inLanguage(viewer.institution.name, language)

  const open = useCallback((file: File): void => {
    running.current?.abort()
    const controller = new AbortController()
    running.current = controller
    setScreen({ kind: 'checking', file })
    void checkFile(file, controller.signal).then((outcome) => {
      if (outcome === 'cancelled' || controller.signal.aborted) return
      setScreen(
        'problem' in outcome
          ? { kind: 'home', problem: { problem: outcome.problem, file } }
          : { kind: 'result', file, ...outcome },
      )
    })
  }, [])
  const cancel = (): void => {
    running.current?.abort()
    setScreen({ kind: 'home', isBack: true })
  }
  // What is shown while it is checking goes away with the focus, and then Orca does not say the answer. This stays.
  useEffect(() => {
    if (screen.kind === 'checking') main.current?.focus()
  }, [screen])

  const title = {
    home: words.home.title,
    checking: words.checking.title,
    result: screen.kind === 'result' ? words.verdict[screen.checked.result] : '',
  }[screen.kind]
  useEffect(() => {
    document.documentElement.lang = language
    document.title = `${title} · ${institution ?? words.viewer}`
  }, [language, title, institution, words])

  const chooseLanguage = (chosen: PageLanguage): void => {
    // So that the address that somebody copies is in the language that they see.
    history.replaceState(null, '', `?lang=${chosen}`)
    setLanguage(chosen)
  }

  return (
    <LanguageProvider value={language}>
      <Header institution={institution} logo={viewer.institution?.logo} onLanguage={chooseLanguage} />
      <main
        className={screen.kind === 'result' ? `result result--${TONES[screen.checked.result]}` : 'result'}
        tabIndex={-1}
        ref={main}
        aria-labelledby={screen.kind === 'checking' ? 'checking' : undefined}
      >
        {screen.kind === 'home' && (
          <Home institution={institution} problem={screen.problem} isBack={screen.isBack} onOpen={open} />
        )}
        {screen.kind === 'checking' && <Checking file={screen.file} onCancel={cancel} />}
        {screen.kind === 'result' && (
          <Result
            // Another one starts from the beginning.
            key={screen.at}
            file={screen.file}
            checked={screen.checked}
            at={screen.at}
            institution={institution}
            onOpen={open}
          />
        )}
      </main>
      <Footer />
      <DropAnywhere onDrop={open} />
    </LanguageProvider>
  )
}

type Name = NonNullable<Viewer['institution']>['name']

const inLanguage = (name: Name, language: PageLanguage): string =>
  typeof name === 'string' ? name : (name[language] ?? Object.values(name)[0] ?? '')
